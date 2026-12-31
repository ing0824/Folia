// Modified by the Folia project, 2026-12-31. See CHANGES.
import {checkedSeconds} from '../../../shared/constants.js';
import {randomUUID} from 'node:crypto';
import {jobs,pendingCompile} from '../services/jobs.js';
// Folia 1.4 • 2026-12-30
import {detect} from '../services/autoEngine.js';
import express from 'express';
import db from '../db/database.js';
import { compileProject, discoverCompileScopes, stopCompile } from '../services/compiler.js';
import { validateProject } from '../middleware/validateProject.js';
import { compileLimiter } from '../middleware/rateLimiter.js';
import { isSafeTexPath } from './projects.js';
import { tryProjectCheckpoint } from '../services/historyService.js';
import { findMissingFiles } from '../services/texPackages.js';
import { ensureTexOnPath } from '../services/texToolchain.js';
import { scheduleProjectSync } from '../services/syncService.js';
import { chooseMainFile } from '../services/projectImport.js';
import { projectPath } from '../config/paths.js';

const router = express.Router();
// Clients poll short requests. No response stream stays idle for minutes.
router.get('/:id/jobs/:job',validateProject,(req,res)=>{
 const job=jobs.get(req.params.job)
 if(!job||job.id!==req.project.id)return res.status(404).json({message:'Compile status expired. Recompile to retry.'})
 res.set('Cache-Control','no-store')
 if(!job.result)return res.status(202).json({pending:true})
 return res.status(job.status).json(job.result)
})


/**
 * POST /api/compile  { projectId, file?, draft?, scope?, clean? }
 *
 * Returns compile metadata only — the PDF itself is streamed separately
 * from GET /api/projects/:id/pdf (binary beats base64-in-JSON by ~33%
 * and avoids blocking the browser main thread on decode).
 */
router.post('/', compileLimiter, validateProject, async (req, res, next) => {
  const project = req.project;
  let file = req.body.file || project.main_file;
  if (!file) {
    // No main document (it was deleted): pick the project's best .tex file,
    // as deleting the main file does, instead of a made-up main.tex.
    file = chooseMainFile(projectPath(project.id));
    if (!file) {
      return res.status(400).json({
        error: true,
        message: 'This project has no main document. Add a .tex file, or choose one in Project settings.',
      });
    }
    db.prepare("UPDATE projects SET main_file = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(file, project.id);
  }
  const draft = req.body.draft === true;
  const clean = req.body.clean === true;
  const scope = typeof req.body.scope === 'string' ? req.body.scope : null;
  if (!isSafeTexPath(project.id, file)) {
    return res.status(400).json({ error: true, message: 'Invalid file path' });
  }
  let seconds;
  try { seconds=checkedSeconds(req.body.seconds) }
  catch(e){return res.status(400).json({message:e.message})}
  const started = Date.now();
  ensureTexOnPath(); // picks up a TeX installed since the server started

  let job=null
  if(req.body.background===true){
    const token=randomUUID()
    job={id:project.id,status:200,result:null,stopped:false}
    jobs.set(token,job)
    res.set('Cache-Control','no-store').status(202).json({job:token,seconds})
    job.finish=(payload,status=200)=>{
      job.status=status;job.result=payload
      setTimeout(()=>jobs.delete(token),90000).unref()
    }
  }
  function answer(data){if(job)job.finish(data);else res.json(data)}
  try {
    // A history problem must never stop a compile.
    await tryProjectCheckpoint(project.id, {
      trigger: 'compile',
      message: draft ? 'Checkpoint before Draft compile' : 'Checkpoint before compile',
    });
    if(job?.stopped)return answer({data:{cancelled:true,success:false,file}})
    const decision=detect(project.id,file,project.compiler);
    const result = await compileProject(project.id,file,decision.engine,{draft,scope,clean,cjkClass:decision.inject,seconds});
    const durationMs = Date.now() - started;
    if (result.success && !draft && !result.scope) scheduleProjectSync(project.id);

    if (!result.superseded && !result.cancelled) {
      try {
        db.prepare(
          'INSERT INTO compile_history (project_id, status, duration_ms, log_excerpt) VALUES (?, ?, ?, ?)',
        ).run(project.id, result.success ? 'success' : 'error', durationMs, (result.log || '').slice(0, 5000));
      } catch { /* history is best-effort */ }
    }

    answer({
      data: {
        seconds,
        engine:decision.engine, autoReason:decision.reason, cjkAdapter:decision.inject,
        file,
        success: result.success,
        superseded: result.superseded || false,
        cancelled: result.cancelled || false,
        timedOut: result.timedOut || false,
        draft,
        clean,
        scope: result.scope || null,
        scopeWarnings: result.scopeWarnings || [],
        hasPdf: !!result.pdfFile,
        durationMs,
        parsedLog: result.parsedLog,
        // Package files the compile could not find; the editor offers to install them
        missingFiles: findMissingFiles(result.log || ''),
        log: (result.log||'').slice(-32000),
      },
    });
  } catch (error) {
    if(job)job.finish({message:'Compile failed. Check the main file and installed TeX engine, then retry.'},error.status===400?400:500)
    else next(error);
  }
});

/** POST /api/compile/:id/stop: the Stop button. */
router.post('/:id/stop', validateProject, (req, res) => {
  const waiting=pendingCompile(req.project.id)
  for(const job of jobs.values())if(job.id===req.project.id&&!job.result)job.stopped=true
  res.json({data:{stopped:stopCompile(req.project.id)||waiting}})
});

/** GET /api/compile/:id/scopes?file=main.tex */
router.get('/:id/scopes', validateProject, (req, res, next) => {
  const file = String(req.query.file || req.project.main_file || 'main.tex');
  if (!isSafeTexPath(req.project.id, file)) {
    return res.status(400).json({ error: true, message: 'Invalid file path' });
  }
  try {
    res.json({ data: discoverCompileScopes(req.project.id, file) });
  } catch (error) {
    next(error);
  }
});

export default router;
