// Modified by the Folia project, 2026-12-31. See CHANGES.
import {pendingCompile} from './jobs.js';
// Folia 1.5 · a synchronous, same-volume move with a durable intent and identity check.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import db from '../db/database.js';
import {buildPath,projectPath,registerProjectLocation,customProjectFolders} from '../config/paths.js';
import {rootPath,contains,validateParentFolder,directory} from './projectLocation.js';
import {relativeFolder,canon,visibleProject} from '../security/libraryPolicy.js';
import {compileInProgress} from './compiler.js';
import {historyInProgress} from './historyService.js';

const busy=new Map();
export function trackLibraryWork(req,res,next){
 const id=req.path.match(/^\/projects\/([a-z0-9-]+)(?:\/|$)/i)?.[1]||req.body?.projectId;
 if(id&&req.method!=='GET'&&!req.path.endsWith('/move')){
   busy.set(id,(busy.get(id)||0)+1);
   const finish=()=>{if(busy.get(id)>1)busy.set(id,busy.get(id)-1);else busy.delete(id)};
   res.once('finish',finish);
   res.once('close',()=>{if(!res.writableFinished)setTimeout(finish,30000).unref()});
 }
 next();
}
function refuse(message){throw Object.assign(Error(message),{status:409})}
function lookup(p){
 try{return fs.lstatSync(p,{bigint:true})}catch(e){if(e.code==='ENOENT')return null;throw e}
}
const same=(p,m)=>{const st=lookup(p);return st?.isDirectory()&&String(st.dev)===m.dev&&String(st.ino)===m.ino};
function exclusive(m,back=false){
 const root=rootPath();
 const [src,dst]=back?[m.dst,m.src]:[m.src,m.dst];
 const base=path.basename(src);
 const args=[root,path.relative(root,path.dirname(src)),path.relative(root,path.dirname(dst)),base,m.dev,m.ino];
 const proc=spawnSync(path.join(path.dirname(process.execPath),'folia-move'),args,{stdio:'ignore',timeout:5000});
 if(proc.status===0)return;
 if(proc.status===7)refuse('A folder with this name already exists. Nothing was replaced.');
 if(proc.status===5)refuse('Cross-volume moves are not supported.');
 refuse('The folder is busy, changed, linked or unavailable. Check it in Finder.');
}
function forget(id){db.prepare('DELETE FROM folia_moves WHERE id=?').run(id)}
function commit(m){
 db.transaction(()=>{
  const result=db.prepare('UPDATE projects SET location=? WHERE id=? AND location=? AND is_archived=0').run(m.dst,m.id,m.src);
  if(result.changes!==1)refuse('The project index changed during this move.');
  forget(m.id);
 })();
 registerProjectLocation(m.id,m.dst);
 try{fs.writeFileSync(path.join(buildPath(m.id),'.moved'),'rebuild',{flag:'wx'})}catch{}
}
export function recoverMoves(){
 if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='folia_moves'").get())return;
 for(const m of db.prepare('SELECT * FROM folia_moves').all()){
  try{
   if(same(m.src,m)){forget(m.id);continue}
   if(!lookup(m.src)&&same(m.dst,m)&&relativeFolder(rootPath(),m.dst)&&visibleProject(m.dst))commit(m);
   else console.error('Ambiguous interrupted move. No files changed.');
  }catch{console.error('Pending folder move needs attention. No files changed.')}
 }
}
export function moveProject(project,input){
 const id=project.id;
 if(!input?.source||typeof input.location!=='string'||input.source!==project.location)refuse('The source has changed. Refresh the library.');
 if(busy.has(id)||pendingCompile(id)||compileInProgress(id)||historyInProgress(id))refuse('A save, build or history task is running. Wait for it to finish.');
 const root=rootPath(),src=projectPath(id),rel=relativeFolder(root,src);
 if(!rel||!visibleProject(src))refuse('Only managed manuscript folders can be moved.');
 directory(rel);
 const parent=validateParentFolder(input.location),dst=path.join(parent,path.basename(src));
 if(canon(parent)===canon(path.dirname(src)))refuse('This manuscript is already here.');
 if(contains(src,parent)||lookup(dst)||customProjectFolders().some(([k,d])=>k!==id&&(contains(src,d)||contains(dst,d))))
   refuse('The destination exists or another manuscript overlaps this path. No folders were merged.');
 const st=lookup(src);
 if(!st?.isDirectory()||st.dev!==lookup(parent)?.dev)refuse('Choose a real folder on the same volume.');
 let count=0;
 const inspect=(dir,level)=>{
   if(level>64)refuse('The project is too deeply nested for a safe move.');
   for(const item of fs.readdirSync(dir,{withFileTypes:true})){
    const file=path.join(dir,item.name),stat=lookup(file);
    if(++count>30000||!stat||stat.dev!==st.dev||stat.isSymbolicLink()||(!stat.isDirectory()&&(!stat.isFile()||stat.nlink>1)))
      refuse('Move stopped. Check for links, mounted folders or special files.');
    if(item.isDirectory())inspect(file,level+1);
   }
 };
 inspect(src,0);
 const m={id,src:project.location,dst,dev:String(st.dev),ino:String(st.ino)};
 db.exec('CREATE TABLE IF NOT EXISTS folia_moves (id TEXT PRIMARY KEY, src TEXT, dst TEXT, dev TEXT, ino TEXT)');
 db.prepare('INSERT INTO folia_moves (id,src,dst,dev,ino) VALUES (@id,@src,@dst,@dev,@ino)').run(m);
 try{
   exclusive(m);
   if(!same(dst,m)||lookup(src))refuse('The folder changed during this move.');
   commit(m);
 }catch(e){
   if(!lookup(src)&&same(dst,m)){
     try{exclusive(m,true)}catch{refuse('Move interrupted. Reopen Folia to reconcile paths. Do not edit either folder.')}
   }
   if(same(src,m))forget(id);
   throw e;
 }
 return {id,location:dst};
}
