// Modified by the Folia project, 2026-12-31. See CHANGES.
import {managedAI,isAIPath} from '../config/aiFolder.js';
import {moveProject} from '../services/moveProject.js';
import {relativeFolder,visibleProject,reserved} from '../security/libraryPolicy.js';
// Folia 1.4 • 2026-12-30
/* Folia 1.3 • modified 2026-12-30 • see CHANGES */
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import express from 'express';
import db from '../db/database.js';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import path from 'path';
import { copyTemplate } from '../services/templateService.js';
import { createProjectZip, exportFolderName } from '../services/exportService.js';
import { getOutputPdfPath, cleanBuild, stopCompile } from '../services/compiler.js';
import { scheduleProjectSync } from '../services/syncService.js';
import { projectPath, resolveInProject, hasCustomLocation, registerProjectLocation } from '../config/paths.js';
import { createProjectFolder, discardProjectFolder,renameManaged, rootPath } from '../services/projectLocation.js';
import { validateProject, validateProjectRecord } from '../middleware/validateProject.js';
import { TEMPLATES, COMPILERS } from '../../../shared/constants.js';
import { ensureProjectHistory, removeProjectHistory } from '../services/historyService.js';
import multer from 'multer';
import { uploadQuarantineDir } from '../config/paths.js';
import { FILE_LIMITS, formatLimit, isIgnoredBuildArtifact, uploadedFileName } from '../security/filePolicy.js';
import { requireLocalAction } from '../middleware/localAction.js';
import { importUpload } from '../services/projectImport.js';
import { openTexFile } from '../services/openPath.js';

/**
 * A compile target / main_file must stay inside the project and must not
 * look like a CLI flag (it is passed to latexmk's argv).
 */
export function isSafeTexPath(projectId, file) {
  if (typeof file !== 'string' || !file || file.startsWith('-')) return false;
  return resolveInProject(projectId, file) !== null;
}

const router = express.Router();

// A download name for the project: an ASCII fallback plus the real name
// (RFC 5987), so non-English project names download under their own name.
const attachment = (name, extension) => {
  const base = exportFolderName(name);
  const ascii = base.normalize('NFKD').replace(/[^ -~]/g, '').replace(/[\\"%;]/g, '').trim() || 'project';
  return `attachment; filename="${ascii}${extension}"; filename*=UTF-8''${encodeURIComponent(base + extension).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
};

// GET /api/projects - all non-archived projects
router.get('/', (req, res, next) => {
  try {
    const projects = db.prepare('SELECT * FROM projects WHERE is_archived = ? ORDER BY updated_at DESC').all(req.query.trash==='1'?1:0);
    res.json({data:projects.filter(p=>visibleProject(p.location)).map(p=>{
      const rel=p.location&&relativeFolder(rootPath(),p.location);
      return {...p,parentFolder:rel?rel.split('/').slice(0,-1).join('/'):'',folderName:rel?.split('/').pop()||p.name};
    })});
  } catch (error) {
    next(error);
  }
});

// GET /api/projects/:id - single project
router.get('/:id', validateProject, (req, res) => {
  res.json({ data: req.project });
});

// A folder chosen by the user is outside Folia's data directory, so only
// Folia's own page may ask for one.
const localWhenLocation = (req, res, next) => (
  req.body?.location ? requireLocalAction(req, res, next) : next()
);

// POST /api/projects - create from template, optionally in a chosen folder
router.post('/', localWhenLocation, async (req, res, next) => {
  const { name, template, compiler, location } = req.body;
  const nameError = projectNameError(name);
  if (nameError) {
    return res.status(400).json({ error: true, message: nameError });
  }

  const id = uuidv4();
  const selectedTemplate = template || 'article';
  const selectedCompiler = compiler || 'auto';

  if (!TEMPLATES.some((t) => t.id === selectedTemplate)) {
    return res.status(400).json({ error: true, message: 'Unknown template' });
  }
  if (!COMPILERS.includes(selectedCompiler)) {
    return res.status(400).json({ error: true, message: 'Unknown compiler' });
  }

  let folder = null;
  try {
    folder = createProjectFolder(location, name.trim());
  } catch (error) {
    return error.status ? res.status(error.status).json({ error: true, message: error.message }) : next(error);
  }

  try {
    db.prepare('INSERT INTO projects (id, name, compiler, location) VALUES (?, ?, ?, ?)')
      .run(id, name.trim(), selectedCompiler, folder);
    if (folder) registerProjectLocation(id, folder);

    const projDir = projectPath(id);
    fs.mkdirSync(projDir, { recursive: true });

    const copiedFiles = copyTemplate(id, selectedTemplate);

    const insertFile = db.prepare(
      'INSERT INTO files (id, project_id, path, type, size_bytes) VALUES (?, ?, ?, ?, ?)',
    );
    for (const file of copiedFiles) {
      const stats = fs.statSync(path.join(projDir, file.path));
      insertFile.run(uuidv4(), id, file.path, file.type, stats.size);
    }

    // History is part of project creation, not an optional add-on.
    await ensureProjectHistory(id);

    const newProject = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
    res.status(201).json({ data: newProject });
  } catch (error) {
    try {
      db.prepare('DELETE FROM files WHERE project_id = ?').run(id);
      db.prepare('DELETE FROM projects WHERE id = ?').run(id);
      if (folder) discardProjectFolder(id, folder);

      await removeProjectHistory(id);
    } catch { /* preserve the original creation error */ }
    next(error);
  }
});

// POST /api/projects/import/upload - new project from a .zip or one .tex file
const importArchive = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, uploadQuarantineDir),
    filename: (_req, _file, callback) => callback(null, uuidv4()),
  }),
  // The archive is streamed to disk and read in pieces, never held whole.
  limits: { fileSize: FILE_LIMITS.maxArchiveBytes, files: 1, fields: 5 },
}).single('file');

const importReply = (res, result) => {
  scheduleProjectSync(result.project.id);
  res.status(201).json({
    data: result.project,
    imported: result.imported,
    skipped: result.skipped,
    otherFiles: result.otherFiles,
    mainFile: result.mainFile,
    compiler: result.compiler,
    source: result.source,
  });
};

const importFailure = (res, next, error) => {
  if (error.status && error.status < 500 || error.status === 502 || error.status === 503 || error.status === 504) {
    return res.status(error.status).json({ error: true, message: error.message, skipped: error.skipped });
  }
  return next(error);
};

router.post('/import/upload', requireLocalAction, (req, res, next) => {
  importArchive(req, res, async (uploadError) => {
    const stored = req.file?.path;
    try {
      if (uploadError) {
        const tooBig = uploadError.code === 'LIMIT_FILE_SIZE';
        return res.status(tooBig ? 413 : 400).json({
          error: true,
          message: tooBig
            ? `The file is larger than ${formatLimit(FILE_LIMITS.maxArchiveBytes)}, the most Folia can import in one archive.`
            : `Upload rejected: ${uploadError.message}`,
        });
      }
      if (!req.file) return res.status(400).json({ error: true, message: 'Choose a .zip file to upload.' });
      const result = await importUpload({
        fileName: uploadedFileName(req.file.originalname),
        filePath: stored,
        name: req.body.name,
        compiler: req.body.compiler,
        location: req.body.location,
      });
      return importReply(res, result);
    } catch (error) {
      return importFailure(res, next, error);
    } finally {
      if (stored) fs.rm(stored, { force: true }, () => {});
    }
  });
});

// PUT /api/projects/:id - update name/description/compiler/main_file
const MAX_PROJECT_NAME = 200;
const MAX_PROJECT_DESCRIPTION = 2000;
const projectNameError = (name) => {
  if (typeof name !== 'string' || !name.trim()) return 'Project name is required';
  if (name.trim().length > MAX_PROJECT_NAME) return `Project name must be at most ${MAX_PROJECT_NAME} characters`;
  // A name is one line: it is shown in lists, titles and file names.
  if (/[\u0000-\u001f\u007f]/.test(name.trim())) return 'Project name cannot contain line breaks or tabs';
  return null;
};

router.put('/:id', validateProject, (req, res, next) => {
  const { description, compiler, main_file } = req.body;
  let { name } = req.body;
  if (description != null && typeof description !== 'string') {
    return res.status(400).json({ error: true, message: 'The description must be text.' });
  }
  if (description != null && description.length > MAX_PROJECT_DESCRIPTION) {
    return res.status(400).json({ error: true, message: `The description must be at most ${MAX_PROJECT_DESCRIPTION} characters.` });
  }
  if (main_file != null && typeof main_file !== 'string') {
    return res.status(400).json({ error: true, message: 'The main document must be a file path.' });
  }
  if (name != null) {
    const nameError = projectNameError(name);
    if (nameError) return res.status(400).json({ error: true, message: nameError });
    name = name.trim();
  }
  if (compiler != null && !COMPILERS.includes(compiler)) {
    return res.status(400).json({ error: true, message: 'Unknown compiler' });
  }
  // The main document must be an existing .tex file (not a folder, not gone).
  const mainFileExists = () => {
    try { return fs.statSync(resolveInProject(req.project.id, main_file)).isFile(); } catch { return false; }
  };
  if (main_file != null && (!isSafeTexPath(req.project.id, main_file)
      || !/\.tex$/i.test(main_file) || !mainFileExists())) {
    return res.status(400).json({ error: true, message: 'The main document must be an existing .tex file in this project.' });
  }
  try {
    renameManaged(db,req.project,name);
    db.prepare(`
      UPDATE projects SET
        name = COALESCE(?, name),
        description = COALESCE(?, description),
        compiler = COALESCE(?, compiler),
        main_file = COALESCE(?, main_file),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(name ?? null, description ?? null, compiler ?? null, main_file ?? null, req.project.id);

    scheduleProjectSync(req.project.id);
    res.json({ data: db.prepare('SELECT * FROM projects WHERE id = ?').get(req.project.id) });
  } catch (error) {
    next(error);
  }
});

// A project in Trash retains its directory, version history, ID and metadata.
router.delete('/:id',validateProjectRecord,(req,res)=>{
  const id=req.project.id;
  stopCompile(id);
  db.prepare('UPDATE projects SET is_archived=1 WHERE id=?').run(id);
  res.json({data:{id,archived:true}});
});
router.post('/:id/restore',validateProjectRecord,(req,res)=>{
  const p=req.project;
  if(!p.location || !fs.existsSync(p.location))return res.status(410).json({message:'Restore the missing folder first.'});
  db.prepare('UPDATE projects SET is_archived=0 WHERE id=?').run(p.id);
  res.json({data:{...p,is_archived:0}});
});

router.post('/:id/move',requireLocalAction,validateProject,(req,res)=>{
  try{res.json({data:moveProject(req.project,req.body)})}
  catch(e){res.status(e.status||409).json({message:e.status?e.message:'Cannot move this folder. Verify its location and permissions.'})}
});

// POST /api/projects/:id/duplicate
router.post('/:id/duplicate', validateProject, async (req, res, next) => {
  const project = req.project;
  const newId = uuidv4();
  let copyFolder;

  try {
    // The copy keeps the description, and its name stays within the limit.
    const parent=project.location?relativeFolder(rootPath(),path.dirname(project.location)):null;
    copyFolder=createProjectFolder(req.body?.location??parent??'',project.name.slice(0,170)+' (Copy)');
    registerProjectLocation(newId,copyFolder);
    db.prepare('INSERT INTO projects (id, name, description, compiler, main_file, user_id, location) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      newId, `${project.name.slice(0, 193)} (Copy)`, project.description || '', project.compiler, project.main_file, project.user_id, copyFolder,
    );

    // Project files only: a folder opened from disk may also hold a Git
    // repository, node_modules, build files and links.
    const sourceRoot = projectPath(project.id);
    fs.cpSync(sourceRoot, projectPath(newId), {
      recursive: true,
      filter: (source) => {
        if (source === sourceRoot) return true;
        const name = path.basename(source);
        if(path.dirname(source)===sourceRoot&&isAIPath(sourceRoot,name))return false;
        if (reserved(name) || name.endsWith('.texowl-tmp')) return false;
        try {
          const stat = fs.lstatSync(source);
          if (stat.isSymbolicLink()||stat.isFile()&&stat.nlink>1) return false;
          return stat.isDirectory() || !isIgnoredBuildArtifact(name);
        } catch { return false; }
      },
    });

    const files = db.prepare('SELECT * FROM files WHERE project_id = ?').all(project.id);
    const insertFile = db.prepare('INSERT INTO files (id, project_id, path, type, size_bytes) VALUES (?, ?, ?, ?, ?)');
    for (const f of files) {
      insertFile.run(uuidv4(), newId, f.path, f.type, f.size_bytes);
    }

    // A duplicate starts an independent history rather than sharing refs.
    await ensureProjectHistory(newId);

    res.json({ data: { id: newId }, message: 'Project duplicated successfully' });
  } catch (error) {
    try {
      db.prepare('DELETE FROM files WHERE project_id = ?').run(newId);
      db.prepare('DELETE FROM projects WHERE id = ?').run(newId);
      if(copyFolder)discardProjectFolder(newId,copyFolder);
      await removeProjectHistory(newId);
    } catch { /* preserve the original duplication error */ }
    next(error);
  }
});

// GET /api/projects/:id/zip - download project source as ZIP, streamed as it
// is built so a large project is never held in memory.
router.get('/:id/zip', validateProject, (req, res, next) => {
  let archive;
  try {
    archive = createProjectZip(req.project.id, req.project.name);
  } catch (error) {
    return next(error);
  }
  let failed = false;
  archive.on('error', (error) => {
    if (failed) return;
    failed = true;
    archive.unpipe(res);
    // Once part of the zip has gone out, the status cannot change: cut the
    // connection so the download fails instead of ending as a broken file.
    if (res.headersSent) {
      console.error('[zip export]', error.message);
      res.destroy();
    } else {
      next(error);
    }
  });
  // The user cancelled the download: stop reading the project.
  res.on('close', () => { if (!res.writableFinished) archive.abort(); });
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', attachment(req.project.name, '.zip'));
  archive.pipe(res);
  // Failures arrive through the 'error' listener above.
  archive.finalize().catch(() => {});
});

/**
 * GET /api/projects/:id/pdf - stream the compiled PDF (binary).
 * Inline by default (the in-app viewer fetches this as ArrayBuffer);
 * pass ?download=1 for a save-as download.
 */
router.get('/:id/pdf', validateProject, (req, res) => {
  let target = req.project.main_file || 'main.tex';
  if (req.query.file) {
    if (!isSafeTexPath(req.project.id, String(req.query.file))) {
      return res.status(400).json({ error: true, message: 'Invalid file path' });
    }
    target = String(req.query.file);
  }
  const draft = req.query.draft === '1';
  const scope = typeof req.query.scope === 'string' && req.query.scope ? req.query.scope : null;
  const pdfPath = getOutputPdfPath(req.project.id, target, { draft, scope });
  if (!pdfPath) {
    // The viewer asks with ?optional=1: "no PDF yet" is normal there, not an error.
    if (req.query.optional === '1') return res.status(204).end();
    // "Download compiled PDF" and "Open PDF separately" open this address in
    // a browser tab: answer a person in words, not in JSON.
    if (req.accepts(['json', 'html']) === 'html') {
      return res.status(404).type('html').send('<!doctype html><html lang="en"><head><meta charset="utf-8">'
        + '<meta name="color-scheme" content="light dark"><title>No PDF yet</title></head>'
        + '<body><h1>No PDF yet</h1><p>This project has not been compiled. Compile it in Folia, then try again.</p></body></html>');
    }
    return res.status(404).json({ error: true, message: 'PDF not found. Please compile the project first.' });
  }

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Cache-Control', 'no-store'); // always the latest compile
  if (req.query.download) {
    res.setHeader('Content-Disposition', attachment(req.project.name, '.pdf'));
  }
  fs.createReadStream(pdfPath).pipe(res);
});

export default router;
