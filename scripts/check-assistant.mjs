// Modified by the Folia project, 2026-12-31. Offline regression checks only.
import fs from 'node:fs';
import {once} from 'node:events';
import {spawn,execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {setTimeout as pause} from 'node:timers/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {intent} from '../shared/contextIntent.js';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
// Run only an isolated copy, with the provider module replaced before Node starts.
// Nothing in the application bundle or the working checkout is modified.
if(!process.argv[2]?.endsWith('.app'))throw Error('Pass the path to the built Folia Local.app');
const qa=path.resolve(process.argv[2],'Contents');
const source=path.resolve(qa,'Resources/app');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'folia-chat-test-'));
const data=path.join(root,'State'),library=path.join(root,'Library');
fs.mkdirSync(library,{recursive:true});fs.mkdirSync(data);
const serverDir=path.join(root,'backend');
fs.cpSync(path.join(source,'backend/src'),path.join(serverDir,'src'),{recursive:true});
for(const folder of ['shared','backend/templates','backend/package.json','backend/node_modules']){
 fs.symlinkSync(path.join(source,folder),path.join(root,folder));
}
const mock=fileURLToPath(new URL('./fixtures/offline-provider.mjs',import.meta.url));
fs.copyFileSync(mock,path.join(serverDir,'src/services/officialAI.js'));
const secret=randomBytes(32),origin='http://127.0.0.1:20953';
const service=spawn(path.join(qa,'MacOS/folia-node'),[path.join(serverDir,'src/index.js')],{
 cwd:data,env:{NODE_ENV:'production',DATA_DIR:data,OPENLEAF_LIBRARY:library,HOME:data,TMPDIR:root,
 HOST:'127.0.0.1',PORT:'20953',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',
 PATH:'/Library/TeX/texbin:/usr/bin:/bin:/usr/sbin:/sbin'},stdio:['pipe','pipe','inherit']});
const headers={origin,'X-TexOwl':'1',cookie:'olSession='+secret.toString('hex')};
const record=path.join(data,'mock.jsonl');
async function api(url,b,expected,method=b?'POST':'GET'){
 const form=b instanceof FormData;
 const resp=await fetch(origin+'/api/'+url,{method,headers:form?headers:{...headers,'Content-Type':'application/json'},body:b?form?b:JSON.stringify(b):undefined});
 const result=await resp.text();
 if(expected){assert.equal(resp.status,expected,url+' '+result.slice(0,100));return}
 if(!resp.ok)throw Error(url+' '+resp.status+' '+result.slice(0,150));
 if(url.endsWith('/send'))return result.trim().split('\n').map(s=>JSON.parse(s)).at(-1);
 return JSON.parse(result).data
}
const pass=(t,v=true)=>{assert(v,t);console.log('PASS',t)};
const route=(p,s)=>'assistant/'+p.id+'/'+s;
const connect=async(p,provider='gemini',confirmed=true)=>(await api('assistant/check',{projectId:p.id,provider,noAutoReload:confirmed})).access;
const set=(p,g,mode,files=[])=>api(route(p,'permission'),{provider:g.provider,revision:g.revision,action:'set',explicit:true,mode,files});
const index=(p,g)=>api(route(p,'index'),{provider:g.provider,revision:g.revision});
async function prepare(p,g,question,extra={}){
 const idx=await index(p,g);
 const base={provider:g.provider,revision:g.revision,scope:intent(question),version:idx.version,files:[],question,active:p.main_file,...extra};
 const view=await api(route(p,'review'),base);
 return {...base,...view,model:'test-double',effort:'low',explicit:true,noAutoReload:true};
}
const send=(p,b,code)=>api(route(p,'send'),b,code);
const log=()=>fs.existsSync(record)?fs.readFileSync(record,'utf8').trim().split('\n').map(j=>JSON.parse(j).message):[];
try{
 const ready=Promise.race([once(service.stdout,'data'),once(service,'exit')]);service.stdin.write(secret);
 assert.ok((await ready)[0]?.toString().startsWith('READY'));
 const create=name=>api('projects',{name,template:'article',compiler:'auto'});
 const a=await create('Lab A'), b=await create('Lab B');
 const ca='Calibration '+randomBytes(5).toString('hex'),cb='Other '+randomBytes(5).toString('hex');
 for(const [p,phrase] of [[a,ca],[b,cb]]){
  fs.mkdirSync(p.location+'/sections');fs.mkdirSync(p.location+'/references');
  fs.writeFileSync(p.location+'/main.tex','\\documentclass{article}\n\\begin{document}\n\\input{sections/new}\n\\end{document}\n');
  fs.writeFileSync(p.location+'/sections/appendix.tex','\\section{Appendix}\nCalibration interval: two days.');
  fs.writeFileSync(p.location+'/references/sources.bib','@misc{marker,\n title={Fictional study},\n year={2026}\n}\n');
  fs.writeFileSync(p.location+'/sections/new.tex','\\section{Details}\n'+phrase+'\nLast sentence for checking full reads.');
 }
 const src=fs.readFileSync(a.location+'/main.tex','utf8');
 await api(route(a,'index'),{provider:'gemini'},409);
 await api(route(a,'permission'),{provider:'gemini',action:'set',explicit:true,mode:'all'},403);
 pass('cannot grant before ready');
 const g=await connect(a);
 pass('first connection does not grant',g.mode==='ask');
 await api(route(a,'index'),g,409);
 const none=await set(a,g,'none');
 const bare=await prepare(a,none,'能看见所有文件吗');
 const reply0=await send(a,bare);
 pass('denied sends plain question only',!log().at(-1).includes('main.tex')&&!log().at(-1).includes('Sandbox')&&!log().at(-1).includes(ca)&&!bare.sources.length);
 await assert.rejects(()=>prepare(a,none,'只看当前文件',{files:['main.tex'],extra:{file:'main.tex',text:src,from:0,to:src.length}}));
 const partial=await set(a,none,'some',['sections/new.tex']);
 pass('partial index restricts file list',(await index(a,partial)).files.length===1);
 const part=await prepare(a,partial,'请看所有文件并说明内容。');await send(a,part);
 pass('partial includes randomized body, not sibling',log().at(-1).includes(ca)&&!log().at(-1).includes(cb)&&!log().at(-1).includes('main.tex'));
 await assert.rejects(()=>prepare(a,partial,'只看当前文件',{files:['main.tex'],extra:{file:'main.tex',text:src,from:0,to:src.length}}));
 await assert.rejects(()=>prepare(a,partial,'检查上轮',{previous:reply0.saveRef}));
 await api(route(a,'index'),{...partial,provider:'codex'},409);
 await api(route(b,'index'),partial,409);
 pass('no access across provider, project, or old turns');
 const deniedCodex=await connect(a,'codex',false);pass('failed subscription produces no grant',!deniedCodex);
 const provider2=await connect(a,'codex');pass('new provider always asks',provider2.mode==='ask');
 const gb=await set(b,await connect(b),'all');
 const other=await prepare(b,gb,'请阅读 sections/new.tex 全文');await send(b,other);
 pass('same path in another manuscript supplies the correct bytes',log().at(-1).includes(cb)&&!log().at(-1).includes(ca));
 const full=await set(a,partial,'all');
 const request=await prepare(a,full,'请读取 sections/new.tex 全文');const answer=await send(a,request);
 pass('named child read complete',log().at(-1).includes(fs.readFileSync(a.location+'/sections/new.tex','utf8')));
 for(const [q,n] of [['通读主文件全文','main.tex'],['阅读未引用附录全文','sections/appendix.tex'],['请阅读 references/sources.bib 全文','references/sources.bib']]){
  const r=await prepare(a,full,q);await send(a,r);pass(q,log().at(-1).includes(fs.readFileSync(a.location+'/'+n,'utf8')))
 }
 const err=await prepare(a,full,'帮忙查看编译报错',{extra:{errors:[{file:'sections/new.tex',line:2,message:'Undefined command'}]}});
 await send(a,err);pass('diagnostic with source body',log().at(-1).includes('Undefined command')&&log().at(-1).includes(ca));
 const cut=await prepare(a,full,'只看我选中的这段',{files:['main.tex'],extra:{file:'main.tex',from:0,to:14,text:src.slice(0,14)}});
 pass('selection stays narrow',cut.message.endsWith(src.slice(0,14))&&!cut.message.includes('begin{document}'));
 // Exercise the actual attachment helper and ZIP exclusion with temporary files only.
 const upload=new FormData();
 const note='Synthetic attachment '+randomBytes(7).toString('hex');
 upload.append('files',new Blob([note]),encodeURIComponent('工作 notes.txt'));
 const files=await api(route(a,'materials'),upload);
 assert.equal(files.refused,0);
 const entry=files.added[0];
 pass('attachment stored without implicit inclusion',
   fs.readFileSync(path.join(a.location,'AI',entry.name),'utf8')===note &&
   !(await prepare(a,full,'What is the title?')).message.includes(note));
 const reuse=await prepare(a,full,'Review my note',{materials:[entry]});
 pass('explicit material inclusion',reuse.message.includes(note));
 await assert.rejects(()=>prepare(b,gb,'Review my note',{materials:[entry]}));
 const result=await api(route(a,'save-reply'),{...full,ref:answer.saveRef,explicit:true});
 pass('explicit save of reply',result.name.endsWith('.md')&&fs.readFileSync(path.join(a.location,'AI',result.name),'utf8')===answer.answer);
 const zipFile=path.join(root,'export.zip');
 const archive=await fetch(origin+'/api/projects/'+a.id+'/zip',{headers});
 assert(archive.ok);
 fs.writeFileSync(zipFile,Buffer.from(await archive.arrayBuffer()));
 const contents=execFileSync('/usr/bin/unzip',['-Z1',zipFile],{encoding:'utf8'});
 pass('project archive excludes AI materials',contents.includes('main.tex')&&!contents.includes('/AI/'));
 const prior=await prepare(a,full,'继续解释',{previous:answer.saveRef});
 pass('explicit earlier turn is in scope',prior.message.includes('Previous turn'));
 const revoked=await set(a,full,'none');
 await send(a,prior,409);
 await api(route(a,'save-reply'),{...revoked,ref:answer.saveRef,explicit:true},403);
 await assert.rejects(()=>prepare(a,revoked,'test',{previous:answer.saveRef}));
 pass('revoked text, cached answers and stale revision blocked');
 const again=await set(a,revoked,'all');
 const inflight=await prepare(a,again,'慢速 请查找引用');const response=send(a,inflight);
 await pause(12);const none2=await set(a,again,'none');assert((await response).error);
 pass('revoke interrupts active turn');
 const next=await set(a,none2,'all');
 const fresh=await prepare(a,next,'阅读 sections/new.tex 全文');
 fs.appendFileSync(a.location+'/sections/new.tex','\nupdated');
 await send(a,fresh,409);pass('stale snapshot rejected');
 fs.writeFileSync(a.location+'/.hidden.tex','Hidden17');
 fs.writeFileSync(a.location+'/private-key.txt','TEST');
 fs.symlinkSync(b.location,a.location+'/shortcut');
 const list=await index(a,next);
 pass('secrets, hidden files and sibling symlinks excluded',!list.files.some(f=>/hidden|private-key|shortcut/.test(f.name)));
 const committed=await prepare(a,next,'阅读所有文件');
 await api('projects/'+a.id,{name:'Changed Name'},undefined,'PUT');
 await send(a,committed,409);pass('renaming root invalidates access');
 pass('no extra model rounds',log().length===8);
 console.log('Temporary synthetic library:',root);
}finally{
 if(service.exitCode===null&&service.signalCode===null){const exited=once(service,'exit');service.stdin.end();await exited}
}
