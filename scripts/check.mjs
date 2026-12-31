// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia project, 2026-12-31 · isolated public-source acceptance tests.
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawn,execFileSync} from 'node:child_process'
import {setTimeout as pause} from 'node:timers/promises'
import assert from 'node:assert/strict'
const root=fileURLToPath(new URL('../',import.meta.url))
const app=process.argv.find(arg=>arg.endsWith('.app'))
const long=process.argv.includes('--long')
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'folia-check-'))
const src=app?path.resolve(app,'Contents/Resources/app'):root
const endpoint='http://127.0.0.1:20953'
const secret=randomBytes(32)
const service=spawn(app?path.resolve(app,'Contents/MacOS/folia-node'):process.execPath,[path.join(src,'backend/src/index.js')],{cwd:tmp,
 env:{HOME:tmp,PATH:'/Library/TeX/texbin:/usr/bin:/bin:/usr/sbin:/sbin',TMPDIR:tmp,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',HOST:'127.0.0.1',PORT:'20953',NODE_ENV:'production',OPENLEAF_LIBRARY:path.join(tmp,'manuscripts'),DATA_DIR:tmp,LANG:'en_US.UTF-8'},stdio:['pipe','pipe','inherit']})
const headers={'X-TexOwl':'1',origin:endpoint,cookie:'olSession='+secret.toString('hex')}
async function call(route,input,method=input?'POST':'GET'){
 const form=input instanceof FormData
 const result=await fetch(endpoint+'/api/'+route,{method,headers:form?headers:{...headers,'Content-Type':'application/json'},body:form?input:input?JSON.stringify(input):undefined})
 if(!result.ok)throw Error(route+' '+result.status+' '+(await result.text()).slice(0,140))
 if(!result.headers.get('content-type')?.includes('application/json'))return Buffer.from(await result.arrayBuffer())
 const obj=await result.json()
 return obj.data??obj
}
const start=(p,seconds)=>call('compile',{projectId:p.id,seconds,background:true,clean:true})
async function wait(p,job){
 const until=Date.now()+390000
 do{
  const r=await call('compile/'+p.id+'/jobs/'+job)
  if(!r.pending)return r
  await pause(350)
 }while(Date.now()<until)
 throw Error('No terminal response before test deadline')
}
async function upload(file,name,compiler='auto'){
 const form=new FormData()
 form.set('name',name);form.set('file',new Blob([fs.readFileSync(file)]),path.basename(file));form.set('compiler',compiler)
 return call('projects/import/upload',form)
}
const assertPass=(msg,value)=>{assert.ok(value,msg);console.log('PASS',msg)}
try{
 const ready=Promise.race([once(service.stdout,'data'),once(service,'exit')])
 service.stdin.write(secret)
 assertPass('loopback server started',(await ready)[0]?.toString().startsWith('READY'))
 assertPass('no anonymous access',(await fetch(endpoint+'/api/health')).status===403)
 for(const language of ['english','chinese']){
  const artifact=path.join(tmp,language+'.zip')
  const folder=path.join(root,'examples',language)
  execFileSync('/usr/bin/zip',['-X','-q',artifact,'main.tex'],{cwd:folder})
  const p=await upload(artifact,language)
  assertPass('trusted source ZIP imported, original intact',fs.readFileSync(path.join(p.location,'main.tex')).equals(fs.readFileSync(path.join(folder,'main.tex'))))
  const token=await start(p)
  assert.equal(token.seconds,120)
  const r=await wait(p,token.job)
  if(!r.success)console.log(r.parsedLog?.slice(0,2))
  assertPass(language+' default 120 s; '+r.engine,r.success&&r.hasPdf&&r.engine===(language==='english'?'pdflatex':'xelatex'))
  const api='projects/'+p.id
  assertPass('PDF export', (await call(api+'/pdf')).subarray(0,4).toString()==='%PDF')
  const line=fs.readFileSync(path.join(folder,'main.tex'),'utf8').split('\n').findIndex(s=>s.includes('\\section*{'))+2
  assert.ok(line>2)
  const v=await call(api+'/synctex/view?file=main.tex&line='+line)
  assertPass('forward SyncTeX',v.page===1)
  const inverse=await call(api+'/synctex/edit?page=1&x='+v.x+'&y='+v.y)
  assertPass('inverse SyncTeX',inverse.file==='main.tex'&&Math.abs(inverse.line-line)<5)
  const name='main.tex'
  const original=fs.readFileSync(path.join(folder,name),'utf8')
  const revised=original+'\n% Round-trip save test\n'
  await call(api+'/files/'+name,{content:revised},'PUT')
  assertPass('saved text reached disk',fs.readFileSync(path.join(p.location,name),'utf8')===revised)
  await call(api+'/files/'+name,{content:original},'PUT')
  const zip=path.join(tmp,'export.zip')
  fs.writeFileSync(zip,await call(api+'/zip'))
  const copy=await upload(zip,language+' round trip')
  assertPass('ZIP round trip',copy.id!==p.id&&fs.readFileSync(path.join(copy.location,'main.tex')).equals(fs.readFileSync(path.join(folder,'main.tex'))))
 }
 const file=path.join(tmp,'delay.tex')
 const write=n=>String.raw`\documentclass{article}
\begin{document}
\directlua{os.sleep(${n})}
Test complete.
\end{document}`
 fs.writeFileSync(file,write(6))
 const paper=await upload(file,'Clock','lualatex')
 for(const bad of [0,1801,'120',1.5])await assert.rejects(()=>start(paper,bad),/400/)
 console.log('PASS invalid limits rejected')
 const timed=await wait(paper,(await start(paper,1)).job)
 assertPass('1 second timeout with actionable log',timed.timedOut&&!timed.success&&timed.parsedLog.some(l=>l.message.includes('Recompile')))
 const pending=await start(paper,120)
 await pause(650)
 const {stopped}=await call('compile/'+paper.id+'/stop',{})
 const stoppedJob=await wait(paper,pending.job)
 assertPass('stop active TeX process group',stopped&&stoppedJob.cancelled)
 await call('projects/'+paper.id+'/files/delay.tex',{content:write(long?123:0)},'PUT')
 const t=Date.now()
 const retried=await wait(paper,(await start(paper,300)).job)
 console.log('Retry duration',retried.durationMs,'ms',retried.engine)
 if(!retried.success)console.log(retried.parsedLog?.slice(0,2))
 assertPass('retry produced PDF',retried.success&&retried.hasPdf&&!retried.timedOut)
 if(long)assertPass('real LuaLaTeX job exceeded two minutes under 300 s limit',retried.durationMs>120000&&Date.now()-t>=120000)
}finally{
 if(service.exitCode===null&&service.signalCode===null){const closed=once(service,'exit');service.stdin.end();await closed}
 console.log('Test library retained under',tmp)
}
