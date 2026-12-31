// Modified by the Folia project, 2026-12-31. See CHANGES.
import {reserved,directTex} from '../security/libraryPolicy.js';
// Folia 1.4 • 2026-12-30
/* Folia local edition · modified 2026-12-30 */
// Folia 1.3, 2026-12-30. The root is passed by the native host, never by the browser.
import fs from 'node:fs';
import path from 'node:path';
import { dataDir, registerProjectLocation, customProjectFolders } from '../config/paths.js';
import { folderNameFor } from './syncService.js';

export const libraryRoot = path.resolve(process.env.OPENLEAF_LIBRARY || path.join(dataDir,'Documents','Folia'));
function refuse(message,status=400){throw Object.assign(new Error(message),{status});}
const key=p=>p.normalize('NFC').toLowerCase();
export const contains=(parent,child)=>key(child)===key(parent)||key(child).startsWith(key(parent)+path.sep);
export function plainDir(folder){
  const real=fs.realpathSync.native(folder);
  if(key(real)!==key(path.resolve(folder))||!fs.lstatSync(folder).isDirectory()) refuse('Please select a real folder, not a link.');
  return folder;
}
export function rootPath(){
  if(!fs.existsSync(libraryRoot)){
    if(!process.env.OPENLEAF_LIBRARY) fs.mkdirSync(path.dirname(libraryRoot),{recursive:true});
    plainDir(path.dirname(libraryRoot));
    try{fs.mkdirSync(libraryRoot,{mode:0o700});}catch(err){if(err.code!=='EEXIST')throw err;}
  }
  return plainDir(libraryRoot);
}
export function safeName(name){
  const text=String(name??'').normalize('NFC').trim();
  if(reserved(text)||text.startsWith('.')||/[\/\\:\x00-\x1f]/.test(text)||Buffer.byteLength(text)>220)refuse('Choose a shorter name without slashes, colons or a leading dot.');
  return text;
}
export function directory(input=''){
  const root=rootPath(), value=input??'';
  if(typeof value!=='string'||path.isAbsolute(value))refuse('Invalid folder path.');
  let folder=root;
  if(value==='')return root;
  for(const step of value.split('/')){
    if(reserved(step))refuse('Choose a regular folder inside Folia.');
    if(folder!==root && (customProjectFolders().some(([,p])=>contains(p,folder))||directTex(folder)))
      refuse('Do not enter a manuscript as a category.');
    folder=plainDir(path.join(folder,step));
    if(!contains(root,folder))refuse('Outside the library.');
  }
  return folder;
}
export function validateParentFolder(input){
  const folder=directory(input);
  if(folder!==libraryRoot&&(customProjectFolders().some(([,project])=>contains(project,folder))||directTex(folder)))
    refuse('Choose a folder outside any manuscript.');
  return folder;
}
export function createProjectFolder(parentInput,projectName){
  const parent=validateParentFolder(parentInput);
  const name=safeName(folderNameFor(projectName));
  for(let i=1;i<=1000;i++){
    const folder=path.join(parent,i===1?name:name+' ('+i+')');
    if(customProjectFolders().some(([,f])=>contains(folder,f)))continue;
    try{fs.mkdirSync(folder,{mode:0o700});return folder}
    catch(err){if(err.code!=='EEXIST')throw err;}
  }
  refuse('Too many folders of the same name.');
}
// On failure a non-empty folder stays intact for recovery, even if something else wrote there.
export function discardProjectFolder(id,folder){
  registerProjectLocation(id,null);
  if(folder)try{fs.rmdirSync(folder)}catch{}
}
export function renameManaged(db,project,name){
  if(!name||name===project.name)return;
  const old=project.location;
  if(!old||!contains(rootPath(),old)||key(old)===key(libraryRoot))refuse('The existing folder must be in the managed library.');
  plainDir(old);
  const next=path.join(path.dirname(old),safeName(name));
  if(old===next)return;
  if(key(old)===key(next))refuse('Use a temporary name for a case-only rename.');
  if(customProjectFolders().some(([id,f])=>id!==project.id&&contains(next,f)))refuse('That folder is already in the library.',409);
  // Reserve the name exclusively. Never replace a pre-existing directory.
  try{fs.mkdirSync(next,{mode:0o700})}catch(e){if(e.code==='EEXIST')refuse('A folder already has this name. Nothing was replaced.',409);throw e;}
  try{fs.renameSync(old,next)}catch(e){try{fs.rmdirSync(next)}catch{}throw e;}
  try{
    db.prepare('UPDATE projects SET location=?, name=? WHERE id=?').run(next,name,project.id);
    registerProjectLocation(project.id,next);
  }catch(e){
    try{fs.mkdirSync(old,{mode:0o700});fs.renameSync(next,old)}catch{}
    throw e;
  }
}

