// Modified by the Folia project, 2026-12-31. See CHANGES.
import {reserved,canon,directTex} from '../security/libraryPolicy.js';
/* Folia local edition · modified 2026-12-30 */
// Folia 1.3 • 2026-12-30. No arbitrary source paths from the renderer.
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import db from '../db/database.js';
import { customProjectFolders } from '../config/paths.js';
import { rootPath, directory, validateParentFolder, contains, safeName, plainDir } from '../services/projectLocation.js';
import { importDirectory } from '../services/projectImport.js';
import { openLibraryFolder } from '../services/openPath.js';
const router=express.Router();
const route=fn=>(req,res,next)=>Promise.resolve().then(()=>fn(req,res)).catch(e=>{
  res.status(e.status||400).json({message:['EACCES','EPERM'].includes(e.code)?'macOS has not allowed access to Documents. Allow Folia access to Documents to continue.':e.message});
});
function owner(folder) {
  return customProjectFolders().find(([,p])=>contains(p,folder));
}
function browse(rel){
  const root=rootPath(),here=validateParentFolder(rel);
  if(owner(here))throw Error('This project is already registered. Open it from Projects.');
  const folders=fs.readdirSync(here,{withFileTypes:true})
    .filter(d=>!reserved(d.name)&&d.isDirectory()&&!d.isSymbolicLink()&&!d.name.startsWith('.')&&!/\.(?:app|bundle|photoslibrary|framework)$/i.test(d.name))
    .flatMap(d=>{
      const p=path.join(here,d.name),id=owner(p)?.[0];
      if(id&&!db.prepare('SELECT id FROM projects WHERE id=? AND is_archived=0').get(id))return [];
      try{return [{name:d.name,relative:path.relative(root,p),project:id||(directTex(p)?'unregistered':null)}]}catch{return []}
    })
    .sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
  return {root,path:here,relative:path.relative(root,here),parent:here===root?null:path.relative(root,path.dirname(here)),folders};
}

// Read names only. Registered roots (including archived) and folders holding TeX are leaves.
function indexLibrary(){
 const root=rootPath(),registered=new Map(customProjectFolders().map(([id,p])=>[canon(p),id]));
 const folders=[],found=[];let budget=6000,partial=false;
 function walk(dir,depth){
   if(depth>32||--budget<0){partial=true;return}
   let entries;
   try{entries=fs.readdirSync(plainDir(dir),{withFileTypes:true})}catch{partial=true;return}
   const relative=path.relative(root,dir).normalize('NFC');
   if(depth){
     const tex=entries.filter(d=>d.isFile()&&!reserved(d.name)&&/\.tex$/i.test(d.name))
      .sort((a,b)=>Number(/^main\.tex$/i.test(b.name))-Number(/^main\.tex$/i.test(a.name))||a.name.localeCompare(b.name))[0];
     if(tex){
       if(!customProjectFolders().some(([,p])=>contains(dir,p))){
        try{found.push({id:'disk:'+relative,unregistered:true,relative,location:dir,name:path.basename(relative),
          parentFolder:relative.split('/').slice(0,-1).join('/'),compiler:'auto',main_file:tex.name,
          updated_at:fs.statSync(dir).mtime.toISOString()})}catch{partial=true}
       }
       return;
     }
     folders.push(relative);
   }
   for(const d of entries){
     if(!d.isDirectory()||d.isSymbolicLink()||reserved(d.name))continue;
     const abs=path.join(dir,d.name);
     if(!registered.has(canon(abs)))walk(abs,depth+1);
     if(budget<=0){partial=true;break}
   }
 }
 walk(root,0);
 return {folders,found,partial};
}
router.get('/tree',route((req,res)=>res.json({data:indexLibrary()})));

router.get('/',route((req,res)=>res.json({data:browse(req.query.path||'')})));
router.post('/new',route((req,res)=>{
  const parent=validateParentFolder(req.body.parent),sub=path.join(parent,safeName(req.body.name));
  if(customProjectFolders().some(([,loc])=>contains(sub,loc)))throw Error('Folder reserved by another project.');
  fs.mkdirSync(sub,{mode:0o700});res.json({data:browse(path.relative(rootPath(),sub))});
}));
router.post('/open',route(async(req,res)=>{
  const dir=directory(req.body.path);
  const match=owner(dir);
  if(match){
    if(canon(match[1])!==canon(dir))throw Error('Open a project at its root.');
    const project=db.prepare('SELECT * FROM projects WHERE id=? AND is_archived=0').get(match[0]);
    if(!project)throw Error('Restore this project from Trash first.');
    return res.json({data:project});
  }
  if(dir===rootPath()||customProjectFolders().some(([,p])=>contains(dir,p)))throw Error('Select one project, not a parent of other projects.');
  const main=directTex(dir);
  if(!main)throw Error('No main TeX document found. Choose a project folder.');
  const file=path.join(dir,main);
  if(!contains(dir,fs.realpathSync.native(file))||fs.lstatSync(file).isSymbolicLink()||fs.lstatSync(file).nlink>1)throw Error('Source must be inside this folder.');
  // Only explicitly opened, already existing managed roots may be adopted.
  if(path.dirname(file)!==dir)throw Error('Open the folder containing the main TeX file directly.');
  const result=await openLibraryFolder(dir,main);
  res.json({data:result.project});
}));
router.post('/copy',route(async(req,res)=>{
  if(!req.nativeSelection)throw Object.assign(Error('Choose an external source using the macOS folder picker.'),{status:403});
  const source=plainDir(req.body.source);
  if(contains(source,rootPath())||contains(rootPath(),source))throw Error('For folders inside the library use Open folder.');
  if(reserved(path.basename(source))||source.split(path.sep).some(n=>canon(n)==='foliasource'))throw Error('Protected folder.');
  validateParentFolder(req.body.location);
  const result=await importDirectory(source,req.body.location);
  res.json({data:result.project,skipped:result.skipped,otherFiles:result.otherFiles});
}));
export default router;
