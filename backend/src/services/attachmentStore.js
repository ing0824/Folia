// Modified by the Folia project, 2026-12-31. See CHANGES.
import {managedAI} from '../config/aiFolder.js';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {projectPath} from '../config/paths.js';
import {blockedText,sensitive} from './projectContext.js';
const text=/\.(?:tex|bib|sty|cls|bst|txt|md|csv|tsv)$/i;
const allowed=/\.(?:zip|png|jpeg|jpg|gif|webp|bmp|tiff?|pdf|docx?|xlsx?|pptx?|rtf|odt)$/i;
const hash=v=>createHash('sha256').update(v).digest('hex');
function valid(name){
 return typeof name==='string'&&name===name.trim()&&name.length<165&&Buffer.byteLength(name)<224&&!sensitive(name)&&!/[\\/:]/.test(name)&&(text.test(name)||allowed.test(name));
}
function location(project){
 const root=projectPath(project.id);
 if(!project.location||root!==project.location||!fs.lstatSync(root).isDirectory()||!process.env.OPENLEAF_LIBRARY)throw Error();
 const dir=path.join(root,'AI');
 const entry=fs.readdirSync(root).filter(n=>n.toLowerCase()==='ai');
 if(entry.length&&(!managedAI(root)||entry.length!==1||entry[0]!=='AI'||!fs.lstatSync(dir).isDirectory()||fs.realpathSync.native(dir).normalize('NFC')!==dir.normalize('NFC')))throw Error();
 return {root,dir,present:entry.length>0};
}
export function enumerate(p){
 const {dir,present}=location(p);
 if(!present)return [];
 const rows=[];
 for(const e of fs.readdirSync(dir,{withFileTypes:true})){
  if(!e.isFile()||!valid(e.name))continue;
  const name=e.name.normalize('NFC'),s=fs.lstatSync(path.join(dir,e.name));
  if(s.nlink!==1||!s.isFile())continue;
  rows.push({name,size:s.size,kind:text.test(name)?s.size>24576?'Too large':'Text':'Name + size',version:hash([p.id,name,s.ino,s.size,s.ctimeMs].join(':'))});
 }
 return rows;
}
function decode(buf){
 const value=new TextDecoder('utf8',{fatal:true}).decode(buf);
 if(blockedText(value))throw Error();
 return value;
}
export function storeFile(project,name,bytes){
 name=name.normalize('NFC');
 if(!valid(name)||!bytes.length||bytes.length>12*1024*1024)throw Error();
 if(text.test(name))decode(bytes);
 const {root}=location(project),stat=fs.lstatSync(root,{bigint:true});
 const binary=path.join(path.dirname(process.execPath),'folia-attach');
 const ext=path.extname(name),stem=name.slice(0,-ext.length);
 for(let i=0;i<100;i++){
  const final=i?stem+' ('+(i+1)+')'+ext:name;
  if(!valid(final))throw Error();
  const result=spawnSync(binary,[root,final,String(stat.ino),String(stat.dev)],{input:bytes,timeout:15000});
  if(result.status===5)continue;
  if(result.status!==0)throw Error();
  const entry=enumerate(project).find(f=>f.name===final);
  if(!entry)throw Error();
  return entry;
 }
 throw Error();
}
export function attached(p,selected){
 if(!Array.isArray(selected)||selected.length>6||new Set(selected.map(f=>f.name)).size!==selected.length)throw Error();
 if(!selected.length)return [];
 const {dir}=location(p),list=enumerate(p);
 return selected.map(ref=>{
  const row=list.find(r=>r.name===ref.name&&r.version===ref.version);
  if(!row||row.kind==='Too large')throw Error();
  const result={path:'AI/'+row.name,bytes:row.size,why:'Attachment'};
  if(row.kind!=='Text')return {...result,contents:'Metadata only. Not opened or extracted.'};
  const file=path.join(dir,row.name);
  const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  try{
   const st=fs.fstatSync(fd);
   if(!st.isFile()||st.nlink!==1||st.size!==row.size||hash([p.id,row.name,st.ino,st.size,st.ctimeMs].join(':'))!==row.version)throw Error();
   const b=Buffer.alloc(st.size+1);
   if(fs.readSync(fd,b,0,b.length,0)!==st.size||fs.fstatSync(fd).ctimeMs!==st.ctimeMs)throw Error();
   return {...result,source:decode(b.subarray(0,st.size)),start:1,end:1+b.subarray(0,st.size).filter(c=>c===10).length};
  }finally{fs.closeSync(fd)}
 })
}
