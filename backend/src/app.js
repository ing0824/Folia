// Modified by the Folia project, 2026-12-31. See CHANGES.
import {trackLibraryWork} from './services/moveProject.js';
// Folia 1.4 • 2026-12-30
/* Folia 1.3 • modified 2026-12-30 • see CHANGES */
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import assistantRouter from './routes/assistant.js';
import library from './routes/library.js';
import express from 'express';
import {unknownEnglishWords} from './services/openLeafSpelling.js';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import db from './db/database.js';
import { historyEvents } from './services/historyService.js';

import projectsRouter from './routes/projects.js';
import filesRouter from './routes/files.js';
import compileRouter from './routes/compile.js';
import templatesRouter from './routes/templates.js';
import synctexRouter from './routes/synctex.js';
import historyRouter from './routes/history.js';
import { errorHandler } from './middleware/errorHandler.js';
import { guardWrites, requireLocalHost } from './middleware/localAction.js';
import { runDoctor } from './services/doctor.js';
import { ensureTexOnPath } from './services/texToolchain.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


// A TeX installed while no terminal was restarted is not on PATH yet
ensureTexOnPath();

const app = express();

// Middleware
// First of all: only requests addressed to this computer (DNS rebinding).
app.use(requireLocalHost);
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('Content-Security-Policy', [
    "default-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-src 'self'; frame-ancestors 'self'",
    "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data: blob:", "worker-src 'self' blob:", "img-src 'self' blob: data:",
     "connect-src 'self' blob: ws://"+req.headers.host
  ].join('; '));
  next();
});
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));
if (process.env.NODE_ENV !== 'production') app.use(morgan('dev'));
// Text files may be 2 MB; escaping in JSON (backslashes, newlines) makes the
// request body larger than the file, so the body limit has room to spare.
app.use(express.json({ limit: '3mb' }));
app.use(express.urlencoded({ extended: true }));

// Every request that changes something must come from Folia's own page
// (X-TexOwl header, local Origin). Otherwise any web site could create,
// edit or delete projects with a plain form post while Folia is running.
app.use('/api', guardWrites);
app.use('/api',trackLibraryWork);

// Routes
app.post('/api/spelling',(req,res)=>{
  const list=req.body?.words;
  if(!Array.isArray(list)||list.length>2000||list.some(w=>typeof w!=='string'||w.length>48))return res.sendStatus(400);
  try {res.json({data:unknownEnglishWords(list)});} catch {res.sendStatus(503);}
});
app.use('/api/library',library);
app.use('/api/assistant',assistantRouter);
app.use('/api/projects', projectsRouter);
app.use('/api/projects/:id/files', filesRouter);
app.use('/api/projects/:id/history', historyRouter);
app.use('/api/projects/:id/synctex', synctexRouter);
app.use('/api/compile', compileRouter);
app.use('/api/templates', templatesRouter);



// A project's "last modified" follows its content: every edit, upload, rename,
// delete, restore or import passes through the history service.
const touchProject = db.prepare('UPDATE projects SET updated_at = CURRENT_TIMESTAMP WHERE id = ?');
const touch = (projectId) => { try { touchProject.run(projectId); } catch { /* project just deleted */ } };
historyEvents.on('changed', touch);
historyEvents.on('checkpoint', touch);

// Environment doctor — the UI uses this to explain toolchain problems
app.get('/api/doctor', async (req, res, next) => {
  try {
    res.json({ data: await runDoctor() });
  } catch (err) {
    next(err);
  }
});

// Healthcheck
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Folia backend is running' });
});

// An unknown API address is "not found" in JSON. Without this the
// catch-all below answers it with the app's page and status 200, which the
// editor then takes for data.
app.use('/api', (req, res) => {
  res.status(404).json({ error: true, message: 'Not found' });
});

// Serve built frontend when present (production / packaged mode)
const frontendDist = path.join(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res) => {
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// Global error handler (must be last)
app.use(errorHandler);

export default app;
