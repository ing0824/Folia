// Modified by the Folia project, 2026-12-31. See CHANGES.
import {visibleProject} from '../security/libraryPolicy.js';
/* Folia 1.3 • modified 2026-12-30 • see CHANGES */
import fs from 'fs';
import db from '../db/database.js';
import { projectPath } from '../config/paths.js';

export const PROJECT_FOLDER_MISSING = 'The folder of this project cannot be found. It was moved, renamed or deleted, '
  + 'or its drive is not connected. Put the folder back and open the project again, or delete the project from the list.';

/** True when the project's folder is on disk. */
export function projectFolderExists(projectId) {
  try { return fs.statSync(projectPath(projectId)).isDirectory(); } catch { return false; }
}

/**
 * The project is in Folia's list. Attaches it to req.project. For the few
 * actions that make sense without its folder (removing it from the list).
 */
export function validateProjectRecord(req, res, next) {
  const projectId = req.params.id || req.body?.projectId;
  if (!projectId || typeof projectId !== 'string') {
    return res.status(400).json({ error: true, message: 'Project ID is required' });
  }

  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId);
  if (!project||!visibleProject(project.location)) return res.status(404).json({ error: true, message: 'Project not found' });

  req.project = project;
  next();
}

/**
 * The project is in Folia's list and its folder is on disk. Without the
 * folder nothing can be read, and a save would quietly create a new folder
 * holding that one file.
 */
export function validateProject(req, res, next) {
  validateProjectRecord(req, res, () => {
    if (req.project.is_archived) return res.status(410).json({message:'Restore this project from Trash first.'});
    if (!projectFolderExists(req.project.id)) {
      return res.status(410).json({ error: true, code: 'PROJECT_FOLDER_MISSING', message: PROJECT_FOLDER_MISSING });
    }
    next();
  });
}
