// Modified by the Folia project, 2026-12-31. See CHANGES.
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import '@fontsource/noto-sans/latin-400.css';
import '@fontsource/noto-sans/latin-400-italic.css';
import '@fontsource/noto-sans/latin-500.css';
import '@fontsource/noto-sans/latin-500-italic.css';
import '@fontsource/noto-sans/latin-600.css';
import '@fontsource/noto-sans/latin-600-italic.css';
import '@fontsource/dm-mono/latin-400.css';
import '@fontsource/dm-mono/latin-400-italic.css';
import '@fontsource/dm-mono/latin-500.css';
import '@fontsource/dm-mono/latin-500-italic.css';
import './index.css';
import './ol.css';
import './deskFeel.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// WKWebView passes Files to the document containing the pointer. Let only the active editor's marked destinations see them.
for(const name of ['dragenter','dragover','drop'])window.addEventListener(name,e=>{
 if(window===parent)return;
 const dt=e.dataTransfer;
 if(!dt)return;
 const types=Array.from(dt.types||[]);
 if(types.includes('application/x-folia-tree'))return;
 if(!types.includes('Files')&&!dt.files?.length&&!types.includes('text/uri-list'))return;
 const zone=e.target?.closest?.('[data-file-zone]');
 const active=window!==parent&&window.frameElement?.getAttribute('aria-hidden')==='false'&&/^\/app\/editor\//.test(location.pathname);
 if(active&&zone&&zone.getClientRects().length){
   if(name!=='drop'){e.preventDefault();dt.dropEffect='copy'}
   return
 }
 e.preventDefault();e.stopImmediatePropagation();
 if(name!=='drop')dt.dropEffect='none'
},true)
