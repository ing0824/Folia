// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.4 • 2026-12-30
/* OpenLeaf • modified 2026-12-30 • offline build */
/**
 * Shared constants between frontend and backend.
 * Import in both: import { MAX_TEXT_FILE_SIZE } from '../../shared/constants.js';
 */

// File size limits (bytes)
export const MAX_TEXT_FILE_SIZE = 1 * 1024 * 1024;    // 1 MB
export const MAX_IMAGE_FILE_SIZE = 10 * 1024 * 1024;  // 10 MB

// Compilation
export const DEFAULT_SECONDS = 120;
export const MAX_SECONDS = 1800;
export function checkedSeconds(seconds = DEFAULT_SECONDS) {
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > MAX_SECONDS)
    throw new RangeError('Compile limit must be an integer between 1 and 1800 seconds.');
  return seconds;
}
export const MAX_CONCURRENT_COMPILES = 2;
export const COMPILE_LOG_MAX_LENGTH = 5000;  // chars stored in DB

// Supported compilers
export const COMPILERS = ['auto','pdflatex', 'xelatex', 'lualatex'];
export const DEFAULT_COMPILER = 'auto';

// File types
export const TEXT_EXTENSIONS = ['.tex', '.bib', '.cls', '.sty', '.bst', '.txt', '.md'];
export const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.pdf', '.eps'];
export const ALLOWED_EXTENSIONS = [...TEXT_EXTENSIONS, ...IMAGE_EXTENSIONS];

// Auto-save
export const AUTOSAVE_DEBOUNCE_MS = 1500;

// WebSocket message types
export const WS_TYPES = {
  SAVE: 'save',
  SAVED: 'saved',
  ERROR: 'error',
  PING: 'ping',
  PONG: 'pong',
};

// Project templates
export const TEMPLATES = [
  { id: 'article', name: 'Article', description: 'Standard LaTeX article' },
  { id: 'report', name: 'Report', description: 'Multi-chapter report' },
  { id: 'beamer', name: 'Beamer Presentation', description: 'Slide deck' },
  { id: 'thesis', name: 'Thesis', description: 'Graduate thesis template' },
  { id: 'letter', name: 'Letter', description: 'Formal letter' },
  { id: 'blank', name: 'Blank', description: 'Empty document to build your own' },
];
