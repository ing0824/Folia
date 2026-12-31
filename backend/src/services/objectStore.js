// Modified by the Folia project, 2026-12-31. See CHANGES.
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import fs from 'fs';
import path from 'path';
import { objectStoreDir } from '../config/paths.js';

const DRIVER = 'filesystem';

function safeObjectPath(key) {
  if (typeof key !== 'string' || !key || key.includes('\\') || key.startsWith('/')) {
    throw new Error('Invalid object key');
  }
  const target = path.resolve(objectStoreDir, key);
  if (!target.startsWith(`${path.resolve(objectStoreDir)}${path.sep}`)) {
    throw new Error('Invalid object key');
  }
  return target;
}

class FilesystemObjectStore {
  async putFile(key, sourcePath) {
    const target = safeObjectPath(key);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const temporary = `${target}.${process.pid}.${Date.now()}.tmp`;
    fs.copyFileSync(sourcePath, temporary);
    fs.renameSync(temporary, target);
    return { driver: 'filesystem', key, size: fs.statSync(target).size };
  }

  async putJson(key, value) {
    const target = safeObjectPath(key);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const temporary = `${target}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(value, null, 2), 'utf8');
    fs.renameSync(temporary, target);
    return { driver: 'filesystem', key, size: fs.statSync(target).size };
  }

  async deleteObject(key) {
    const target = safeObjectPath(key);
    fs.rmSync(target, { force: true });
    const root = path.resolve(objectStoreDir);
    let directory = path.dirname(target);
    while (directory !== root && directory.startsWith(`${root}${path.sep}`)) {
      try {
        fs.rmdirSync(directory);
        directory = path.dirname(directory);
      } catch {
        break;
      }
    }
  }
}


const store = new FilesystemObjectStore();
export function getObjectStore() { return store; }
export function getObjectStoreStatus() { return {driver: DRIVER, configured:true}; }
