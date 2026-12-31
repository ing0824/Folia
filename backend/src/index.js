// Modified by the Folia project, 2026-12-31. See CHANGES.
import {recoverMoves} from './services/moveProject.js';
/* Folia 1.3 • modified 2026-12-30 • see CHANGES */
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import fs from 'node:fs';
import {stopAllCompiles} from './services/compiler.js';
import app from './app.js';
import { WebSocketServer } from 'ws';
import http from 'http';
import { handleAutoSave } from './websocket/autoSaveHandler.js';
import db from './db/database.js';
import { ensureProjectHistory } from './services/historyService.js';
import { isLocalHostHeader } from './middleware/localAction.js';

const HOST = '127.0.0.1';
const PORT = process.env.PORT==='20952'?20952:process.env.PORT==='20953'?20953:20951;
const host = HOST + ':' + PORT;
const origin = 'http://' + host;
const secret = Buffer.alloc(32);
let read = 0;
while (read < 32) {
  const n = fs.readSync(0, secret, read, 32 - read, null);
  if (!n) process.exit(1);
  read += n;
}
const ticket = 'olSession=' + secret.toString('hex');
function allowed(req) {
  const headers = req.headers;
  return headers.host === host && (!headers.origin || headers.origin === origin)
    && (headers.cookie || '').split(';').some(pair => pair.trim() === ticket);
}
const server = http.createServer((req,res) => {
  if (!allowed(req)) { res.writeHead(403); res.end(); return; }
  req.nativeSelection = req.headers['x-folia-native']===secret.toString('hex');
  delete req.headers['x-folia-native'];
  app(req,res);
});
const wss = new WebSocketServer({
  server, path: '/ws', maxPayload: 12 * 1024 * 1024,
  verifyClient: ({req}) => allowed(req) && req.headers.origin === origin,
});
process.stdin.resume();
process.stdin.on('end', () => { stopAllCompiles(); process.exit(0); });
// A socket error (a malformed frame, a dropped connection) closes that socket;
// without a listener it would be thrown and stop the whole server.
wss.on('error', (error) => console.error('[ws server]', error.message));

wss.on('connection', (ws) => {
  ws.on('error', (error) => console.error('[ws]', error.message));
  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);
      if (data.type === 'save') {
        handleAutoSave(data, ws);
      }
    } catch (err) {
      console.error('WS Payload Error:', err);
    }
  });
});

// A promise that fails with nobody waiting for it is logged, not fatal: one
// failed background task (a checkpoint, a sync) must not stop every save.
process.on('unhandledRejection', (reason) => {
  console.error('[unhandled rejection]', reason instanceof Error ? reason.stack : reason);
});

async function start() {
  recoverMoves();
  server.listen(PORT, HOST, () => {
    console.log('READY');
    console.log(`WebSocket auto-save active on ws://${HOST}:${PORT}/ws`);
    // Initialise local history only on demand, never enumerate unrelated project files.
  });
}

start().catch((error) => {
  console.error('Folia startup failed:', error);
  process.exitCode = 1;
});
