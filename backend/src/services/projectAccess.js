// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.8 · session-scoped, provider-specific read grants. Never stored with manuscripts.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import db from '../db/database.js';
import {projectPath} from '../config/paths.js';
import {context} from './projectContext.js';
import {enumerate} from './attachmentStore.js';

import {discard} from '../routes/attachmentRoutes.js';
const access=new Map(), tickets=new Map(), active=new Map();
const key=(id,p)=>id+'|'+p;
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function binding(project,provider){
 if(!['codex','gemini'].includes(provider))throw Error('Provider');
 const latest=db.prepare('SELECT * FROM projects WHERE id=? AND is_archived=0').get(project.id);
 if(!latest||!latest.location||!process.env.OPENLEAF_LIBRARY)throw Error('Unavailable');
 const dir=projectPath(latest.id), st=fs.lstatSync(dir,{bigint:true});
 if(dir!==latest.location||!st.isDirectory()||fs.realpathSync.native(dir).normalize('NFC')!==dir.normalize('NFC'))throw Error('Folder');
 return digest([latest.id,latest.name,dir,String(st.dev),String(st.ino),String(st.birthtimeNs),provider]);
}
function drop(k){
 const old=access.get(k);if(old)discard(old.revision);
 active.get(k)?.abort();
 active.delete(k);access.delete(k);
}
export function beginCheck(project,provider){
 const k=key(project.id,provider);
 const ticket={binding:binding(project,provider)};
 tickets.set(k,ticket);
 return ()=>{
  if(tickets.get(k)!==ticket||ticket.binding!==binding(project,provider))throw Error('Stale');
  tickets.delete(k);
  const prior=access.get(k);
  if(prior?.binding===ticket.binding)return describe(prior);
  drop(k);
  const entry={provider,binding:ticket.binding,mode:'ask',files:[],revision:randomUUID()};
  access.set(k,entry);return describe(entry);
 };
}
export function describe({mode,revision,files,provider}){return {mode,revision,files,provider}}
export function assertAccess(project,body,allowAsk=false){
 const k=key(project.id,body.provider),g=access.get(k);
 if(!g||body.revision!==g.revision)throw Error('Stale permission');
 let valid=false;
 try{valid=g.binding===binding(project,body.provider)}finally{if(!valid)drop(k)}
 if(!valid||!allowAsk&&g.mode==='ask')throw Error('Permission');
 return g;
}
export function otherRoots(p){
 return db.prepare('SELECT location FROM projects WHERE id<>? AND location IS NOT NULL').all(p.id).map(x=>x.location)
}
function inventory(p){
 const info=context(p,undefined,otherRoots(p),null,{catalog:true});
 let stored=[];
 try{stored=enumerate(p).map(f=>({name:'AI/'+f.name,size:f.size,asset:f.kind==='Name + size',reason:f.kind==='Too large'?'Too large':''}))}catch{}
 return {root:info.root,files:[...info.files,...stored],truncated:info.truncated,omitted:info.omitted};
}
export function installAccessRoutes(router,validateProject){
 router.post('/:id/permission',validateProject,(req,res)=>{
  const p=req.project,b=req.body;
  try{
   const g=assertAccess(p,b,true);
   if(b.action==='list')return res.json({data:inventory(p)});
   if(b.action==='status')return res.json({data:describe(g)});
   if(b.action!=='set'||b.explicit!==true||!['all','some','none'].includes(b.mode))throw Error();
   let files=[];
   if(b.mode==='some'){
    if(!Array.isArray(b.files)||!b.files.length||b.files.length>500)throw Error();
    const valid=new Set(inventory(p).files.filter(f=>!f.reason).map(f=>f.name));
    files=[...new Set(b.files)];
    if(!files.every(f=>valid.has(f)))throw Error();
   }
   const k=key(p.id,g.provider);
   drop(k);
   const next={...g,mode:b.mode,files,revision:randomUUID()};
   access.set(k,next);
   res.json({data:describe(next)});
  }catch{res.status(403).json({message:'Access changed. Reconnect to choose permissions.'})}
 });
}
export function watchGrant(project,g,control){
 const k=key(project.id,g.provider);
 if(active.has(k))throw Error('Already sending');
 active.set(k,control);
 return ()=>{if(active.get(k)===control)active.delete(k)};
}
export function permits(g,file){
 return g.mode==='all'||g.mode==='some'&&g.files.includes(file)
}
