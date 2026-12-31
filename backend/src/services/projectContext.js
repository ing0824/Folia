// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia Project Chat • local read-only context. No provider or shell access.
import {retrieve} from './localSearch.js';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {projectPath} from '../config/paths.js';
import {TEXT_EXTENSIONS,IMAGE_EXTENSIONS} from '../../../shared/constants.js';
import {reserved} from '../security/libraryPolicy.js';

const hash=s=>createHash('sha256').update(s).digest('hex');
const perFile=1024*1024, total=1024*1024, maxFiles=20;
const privateName=/(?:password|passwd|passphrase|bearer|session|cookie|secret|credential|token|api[._-]?key|oauth|keychain|id_ed25519|id_rsa|private[._-]?key|\.pem\b|\.key\b)/i;
const privateText=/-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:sk-(?:proj-)?|gh[pousr]_|AKIA|AIza)[\w-]{14,}|(?:password|passwd|authorization|api[_-]?key|access[_-]?token|client[_-]?secret|bearer|cookie)\s*[:= ]\s*\S{4,}|\/Users\/[^/\s]+\/|\/home\/[^/\s]+\//i;
export function blockedText(text){return privateText.test(text)||text.includes('\0')}
const protect=n=>reserved(n)||n.length>160||/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(n)||privateName.test(n)||/^(?:builds?|build[-_].*|_build|_output|dist|out|output|target|_region_|auto|_minted.*|cache|history|backup[s]?|logs?|aux|repositories|state|objects?|tmp|temp|\.git|__.*)$/i.test(n);
export const sensitive=protect;
const canon=s=>s.normalize('NFC');
function real(file){
 if(canon(fs.realpathSync.native(file))!==canon(file))throw Error('noncanonical');
 return fs.lstatSync(file);
}
const stamp=s=>[s.dev,s.ino,s.ctimeMs,s.size].join(':');
function readFile(file,st,binary=false){
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
 try{
  const now=fs.fstatSync(fd);
  if(!now.isFile()||now.nlink!==1||stamp(now)!==stamp(st)||stamp(real(file))!==stamp(now)||now.size>(binary?8388608:perFile))throw Error('changed');
  const b=Buffer.alloc(st.size+1);
  if(fs.readSync(fd,b,0,b.length,0)!==st.size||stamp(fs.fstatSync(fd))!==stamp(st))throw Error('changed');
  if(binary)return b.subarray(0,st.size);
  return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(b.subarray(0,st.size));
 }finally{fs.closeSync(fd)}
}
export function pdfText(file,st){
 try{
  const helper=path.join(path.dirname(process.execPath),'folia-pdftext');
  const proc=spawnSync(helper,[],{input:readFile(file,st,true),timeout:3200,maxBuffer:1100000,env:{PATH:'/usr/bin:/bin'}});
  if(proc.status!==0)return null;
  const result=JSON.parse(proc.stdout.toString('utf8'));
  if(!result.text||blockedText(result.text))return null;
  return result;
 }catch{return null}
}
export function context(project,selection,others=[],question=null,options={}){
 const {grant,catalog=false,active='',diagnostics=[]}=options;
 if(!catalog&&(!grant||grant.mode==='ask'))throw Error('No file grant');
 const paths=grant?.mode==='some'?new Set(grant.files):null;
 const allow=name=>!paths||paths.has(name);
 const listing=question&&/所有文件|全部文件|哪些文件|文件列表|目录结构|项目结构|all files|which files/i.test(question);
 let pdfBudget=3;
 const root=projectPath(project.id), base=process.env.OPENLEAF_LIBRARY;
 if(!base||!project.location||root!==project.location||!real(root).isDirectory()||!real(base).isDirectory())throw Error('Unavailable project');
 const relative=path.relative(base,root);
 if(!relative||relative.split(path.sep).some(protect)||path.isAbsolute(relative))throw Error('Outside library');
 const roots=others.map(s=>canon(path.resolve(s)).toLowerCase());
 if(roots.some(p=>canon(root).toLowerCase()===p||canon(root).toLowerCase().startsWith(p+'/')))throw Error('Nested project');
 const entries=new Map(), texts=new Map(), missing=new Set();
 let inspected=0,omitted=0,truncated=false,read=0;
 function walk(dir,prefix='',depth=0){
  if(grant?.mode==='none')return;
  if(depth>8||inspected>=500){truncated=true;return}
  if(!real(dir).isDirectory())throw Error('Changed folder');
  const stream=fs.opendirSync(dir);
  try{
   for(let e;(e=stream.readSync());){
    if(++inspected>500){truncated=true;break}
    if(depth===0&&e.name.toLowerCase()==="ai")continue;
    if(protect(e.name)||e.isSymbolicLink()){omitted++;continue}
    const file=path.join(dir,e.name),name=canon(prefix+e.name);
    if(roots.includes(canon(file).toLowerCase())||name.length>350){omitted++;continue}
    if(e.isDirectory()){
     if(!paths||[...paths].some(n=>n.startsWith(name+'/')))walk(file,name+'/',depth+1);
     continue;
    }
    if(!allow(name))continue;
    const extension=path.extname(name).toLowerCase();
    if(!e.isFile()||(!TEXT_EXTENSIONS.includes(extension)&&!IMAGE_EXTENSIONS.includes(extension))||entries.has(name)){omitted++;continue}
    const stat=real(file);
    if(!stat.isFile()||stat.nlink!==1){omitted++;continue}
    if(/(?:^|\/)(?:texput|missfont|.*(?:\.synctex|\.run\.xml|-eps-converted-to|\.aux|\.log|\.bbl|\.fls|\.out|\.blg|\.toc|\.fdb_latexmk))\.[^.]+$/i.test(name)||name.toLowerCase()===canon(project.main_file||'main.tex').toLowerCase().replace(/\.tex$/,'.pdf')){omitted++;continue}
    let asset=IMAGE_EXTENSIONS.includes(extension),pdf=false,partial=false,detail='';
    let reason='',text;
    if(!catalog&&asset&&extension==='.pdf'&&question&&(listing||/pdf|图表|插图|文档内容/i.test(question))){
     if(stat.size>8388608)detail='PDF over 8 MiB';
     else if(pdfBudget--<=0)detail='PDF scan limit reached';
     else{
      const extracted=pdfText(file,stat);
      if(extracted){texts.set(name,extracted.text);asset=false;pdf=true;partial=extracted.partial;}
      else detail='No extractable safe PDF text';
     }
    }
    if(!catalog&&!asset&&!pdf){
     if(stat.size>perFile)reason='Over 1 MiB';
     else if(read+stat.size>4*1024*1024)reason='Scan budget reached';
     else try{
       read+=stat.size;text=readFile(file,stat);
       if(blockedText(text)){omitted++;continue}
       texts.set(name,text.replace(/\r\n?/g,'\n'));
     }catch{reason='Unreadable or changed'}
    }
    entries.set(name,{name,size:stat.size,asset,pdf,partial,detail,reason,version:hash(stamp(stat))})
   }
  }finally{stream.closeSync()}
 }
 walk(root);
 const suggested=new Set();
 function follow(name){
  if(suggested.has(name))return;
  suggested.add(name);
  const row=entries.get(name);if(!row){if(allow(name))missing.add(name);return}
  if(row.reason||row.asset)return;
  const text=texts.get(name).replace(/(^|[^\\])%[^\n]*/g,'$1');
  for(const m of text.matchAll(/\\(includegraphics\*?|input|include|addbibresource|bibliography)\s*(?:\[[^\]]{0,500}\]\s*)?\{([^{}\n]{1,400})\}/g)){
   for(let ref of m[2].split(',')){
    ref=canon(ref.trim().replace(/^\.\//,''));
    if(!ref||ref.includes('\\')||ref.split('/').some(protect)){omitted++;continue}
    const options=path.extname(ref)?['']:m[1].startsWith('includegraphics')?['.png','.jpg','.jpeg','.pdf']:m[1].includes('bib')?['.bib']:['.tex'];
    const names=[ref,path.posix.join(path.posix.dirname(name),ref)].flatMap(r=>options.map(x=>r+x));
    follow(names.find(k=>entries.has(k))||names[0])
   }
  }
 }
 const main=canon(project.main_file||'main.tex');
 if(!catalog&&grant?.mode!=='none'&&allow(main)&&!main.split('/').some(protect))follow(main);
 const rows=[...entries.values()].sort((a,b)=>a.name.localeCompare(b.name));
 const version=hash(JSON.stringify([project.id,relative,real(root).ino,main,grant?.revision,rows.map(f=>[f.name,f.version]),omitted,truncated]));
 const index={id:project.id,root:canon(relative),main:grant?.mode==='none'||!allow(main)?'':main,version,files:rows.map(({version,...r})=>({...r,included:!r.reason,linked:suggested.has(r.name)&&!r.reason})),missing:[...missing].slice(0,25),missingCount:missing.size,omitted,truncated};
 if(question!==null){
  if(!Array.isArray(selection)||selection.length||typeof question!=='string'||!question.trim()||question.length>50000||blockedText(question))throw Error('Invalid question');
  return {...index,...retrieve(index,texts,question,{active,diagnostics})};
 }
 if(selection===undefined)return index;
 if(!Array.isArray(selection)||selection.length>maxFiles||new Set(selection).size!==selection.length)throw Error('Bad selection');
 let size=0;
 const items=selection.map(name=>{
  const row=entries.get(name);
  if(!row||row.reason||(!row.asset&&(size+=row.size)>total))throw Error('Review selection');
  return row.asset?{path:name,bytes:row.size,contents:'Metadata only. Image or PDF not read.'}:{path:name,source:texts.get(name)};
 });
 return {...index,items,size};
}
