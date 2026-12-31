// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.4 • 2026-12-30
// Folia 1.3 • 2026-12-30. Explicit, same-session requests only.
import express from 'express';
import {checkProvider,streamReply} from '../services/officialAI.js';
import projectChat from './projectChat.js';
import {validateProject} from '../middleware/validateProject.js';
import {beginCheck,assertAccess,permits,otherRoots,watchGrant} from '../services/projectAccess.js';
import {context,blockedText} from '../services/projectContext.js';
import {safeRepair} from '../../../shared/safeRepair.js';
const router=express.Router();
router.use(projectChat);
function monitor(res){
  const stop=new AbortController();
  res.once('close',()=>stop.abort());
  return stop.signal;
}
router.post('/check',validateProject,async(req,res)=>{
  try{
    const complete=beginCheck(req.project,req.body.provider);
    const signal=monitor(res);
    const state=await checkProvider(req.body.provider,signal,req.body.noAutoReload===true);
    if(res.destroyed||signal.aborted)return;
    if(state.ready&&state.connected&&state.models?.length&&(req.body.provider!=='codex'||req.body.noAutoReload===true&&state.included===true&&state.creditsPossible===false))state.access=complete();
    if(state.ready&&!state.access)return res.status(403).json({message:'Project connection not verified.'});
    res.json({data:state});
  }catch{if(!res.destroyed)res.status(409).json({message:'Project changed. Reconnect.'})}
});
// Only the explicit repair approval flow may use this route. Never forward arbitrary text.
router.post('/send',validateProject,async(req,res)=>{
 const b=req.body;
 if(b.explicit!==true||!(b.provider==='gemini'||b.provider==='codex'&&b.noAutoReload===true))return res.sendStatus(403);
 const control=new AbortController();res.once('close',()=>control.abort());
 function validate(){
  const grant=assertAccess(req.project,b);
  if(!permits(grant,b.file)||!b.error||blockedText(b.message))throw Error();
  const file=context(req.project,[b.file],otherRoots(req.project),null,{grant}).items[0];
  const patch=safeRepair(file.source,b.error,b.file);
  if(!patch||patch.prompt!==b.message||b.error.file!==b.file)throw Error();
  return grant;
 }
 let release;
 try{release=watchGrant(req.project,validate(),control)}catch{return res.sendStatus(403)}
 res.type('application/x-ndjson');res.flushHeaders();
 try{
  const answer=await streamReply(b,control.signal,()=>{},validate);
  if(!control.signal.aborted)res.end(JSON.stringify({answer})+'\n');
 }catch{if(!res.destroyed)res.end(JSON.stringify({error:'Repair verification stopped.'})+'\n')}
 finally{release()}
});
export default router;
