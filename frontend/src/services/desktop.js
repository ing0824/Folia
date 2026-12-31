// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.4 • 2026-12-30
/* Folia local edition • modified 2026-12-30 • see CHANGES */
let reportDownloadError = null;

/** Who shows a failed download; the dialog provider registers itself. */
export function onDownloadError(handler) {
  reportDownloadError = handler;
  return () => {
    if (reportDownloadError === handler) reportDownloadError = null;
  };
}


export async function downloadFile(url) {
  const parsed = new URL(url,location.href);
  if (parsed.origin !== location.origin || !parsed.pathname.startsWith('/api/projects/')) return;
  const path=parsed.pathname+parsed.search;
  const id=parsed.pathname.split('/')[3];
  try{
    const {default:api}=await import('./api.js');
    const name=(await api.get('/projects/'+id)).data.data.name;
    if(parent!==window)parent.postMessage({folio:'save',name,path},location.origin);
    else window.webkit.messageHandlers.exportFile.postMessage({path,name});
  }catch{reportDownloadError?.('Cannot read the project name. Please retry.')}
}
