// Modified by the Folia project, 2026-12-31. See CHANGES.
/* Folia local edition • modified 2026-12-30 • see CHANGES */
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/** A folder name that is valid on Windows, macOS and Linux. */
export function folderNameFor(projectName) {
  let name = String(projectName || '')
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
    .slice(0, 80)
    .trim();
  if (!name || name.startsWith('.')) name = `Project ${name}`.trim();
  if (RESERVED.test(name)) name = `${name} project`;
  return name || 'Untitled project';
}
export function scheduleProjectSync() {}
