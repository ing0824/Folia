// Modified by the Folia project, 2026-12-31. See CHANGES.
import multer from 'multer';
import {validateProject} from '../middleware/validateProject.js';
import {enumerate,storeFile} from '../services/attachmentStore.js';
import {randomUUID} from 'node:crypto';

import {assertAccess} from '../services/projectAccess.js';
const generated=new Map();
export function priorTurn(project,g,ref){
 const item=generated.get(ref);
 if(!item||item.project!==project.id||item.revision!==g.revision||item.provider!==g.provider)throw Error();
 return item.question+'\n'+item.answer;
}
export function discard(revision){for(const [ref,item] of generated)if(item.revision===revision)generated.delete(ref)}
export function rememberReply(project,answer,question,grant){
 const id=randomUUID();
 if(generated.size>=50)generated.delete(generated.keys().next().value);
 generated.set(id,{project:project.id,answer,question,revision:grant.revision,provider:grant.provider});
 setTimeout(()=>generated.delete(id),3600000).unref();
 return id;
}
const receive=multer({storage:multer.memoryStorage(),preservePath:true,limits:{files:6,fields:0,fileSize:12*1024*1024,parts:8}}).array('files',6);
export function attachmentRoutes(router){
 router.get('/:id/materials',validateProject,(req,res)=>{
  try{res.json({data:enumerate(req.project)})}
  catch{res.status(409).json({message:'AI folder unavailable. Check for links or a naming conflict.'})}
 });
 router.post('/:id/materials',validateProject,(req,res)=>{
  receive(req,res,err=>{
   if(err||!req.files?.length)return res.status(400).json({message:'Select 1–6 supported files, up to 12 MiB each.'});
   const added=[];let refused=0;
   for(const f of req.files){
    try{
     const name=decodeURIComponent(f.originalname);
     added.push(storeFile(req.project,name,f.buffer))
    }catch{refused++}
   }
   res.json({data:{added,refused}})
  })
 });
 router.post('/:id/save-reply',validateProject,(req,res)=>{
  const {ref,explicit}=req.body,record=generated.get(ref);
  try{priorTurn(req.project,assertAccess(req.project,req.body),ref)}catch{return res.sendStatus(403)}
  if(explicit!==true||!record||record.project!==req.project.id)return res.sendStatus(403);
  try{res.json({data:storeFile(req.project,'Reply.md',Buffer.from(record.answer,'utf8'))})}
  catch{res.status(409).json({message:'Cannot safely save this reply in AI/.'})}
 });
}
