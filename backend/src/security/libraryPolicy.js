// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.5.0 · managed-library boundaries. No desktop settings in source.
import path from 'node:path';
import fs from 'node:fs';
export const canon=s=>s.normalize('NFC').toLowerCase();
export function reserved(name){
 const part=canon(name).trim();
 return !part||part.startsWith('.')||/[\\/\0:]/.test(part)||
 /^(foliasource|trash|recycle bin|recycler|\$recycle\.bin|system volume information|node_modules|__macosx|__pycache__|回收站|废纸篓|資源回收筒)$/.test(part)||
 /\.(?:app|bundle|photoslibrary|framework|xcodeproj|xcworkspace|pkg|rtfd)$/.test(part);
}
export function relativeFolder(root,folder){
 const rel=path.relative(root,folder);
 if(path.isAbsolute(rel)||rel==='..'||rel.startsWith('../'))return null;
 return rel.normalize('NFC');
}
export function visibleProject(folder){
 const root=process.env.OPENLEAF_LIBRARY;
 if(!root||!folder)return true;
 const rel=relativeFolder(root,folder);
 if(rel===null)return true; // legacy records outside this root retain their own access policy
 if(!rel||rel.split('/').some(reserved))return false;
 try{
  if(!fs.existsSync(folder))return true;
  return canon(fs.realpathSync.native(folder))===canon(path.resolve(folder))&&!fs.lstatSync(folder).isSymbolicLink();
 }catch{return false}
}
export function directTex(dir){
 return fs.readdirSync(dir,{withFileTypes:true}).filter(d=>d.isFile()&&!d.name.startsWith('.')&&/\.tex$/i.test(d.name))
 .map(d=>d.name).sort((a,b)=>Number(/^main\.tex$/i.test(b))-Number(/^main\.tex$/i.test(a))||a.localeCompare(b))[0];
}
