// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia project • 2026-12-31 • collect notices from the actual installed tree.
import fs from 'node:fs'
import path from 'node:path'
const dir=process.argv[2]
if(!dir)throw Error('Specify a new output folder')
fs.mkdirSync(dir,{recursive:true})
const list=[]
for(const group of ['backend','frontend']){
 const lock=JSON.parse(fs.readFileSync(group+'/package-lock.json','utf8'))
 for(const [name,p] of Object.entries(lock.packages)){
  if(!name||!fs.existsSync(group+'/'+name+'/package.json'))continue
  const folder=group+'/'+name
  const pkg=JSON.parse(fs.readFileSync(folder+'/package.json','utf8'))
  const notices=fs.readdirSync(folder,{withFileTypes:true}).filter(f=>f.isFile()&&/^(licen[cs]e|copying|notice|copyright)(\.|-|$)/i.test(f.name))
  if(!notices.length){
    for(const f of fs.readdirSync(folder))if(/^readme(\.|$)/i.test(f)&&/license|copyright/i.test(fs.readFileSync(path.join(folder,f),'utf8')))notices.push({name:f})
  }
  const license=p.license||pkg.license||(['busboy','streamsearch'].includes(pkg.name)?'MIT (see LICENSE)':'UNKNOWN')
  const parent=({'@rollup/rollup-darwin-arm64':'rollup','@esbuild/darwin-arm64':'esbuild','@napi-rs/canvas-darwin-arm64':'@napi-rs/canvas'})[pkg.name]
  let inherited=0
  const dest=path.join(dir,group,name.replaceAll('/','__'))
  fs.mkdirSync(dest,{recursive:true})
  if(parent&&!notices.length){
    const base=path.join(group,'node_modules',parent)
    const parentMeta=JSON.parse(fs.readFileSync(path.join(base,'package.json'),'utf8'))
    if(parentMeta.version===pkg.version && parentMeta.license===license){
      for(const file of fs.readdirSync(base).filter(n=>/^licen[sc]e(\.|-|$)/i.test(n))){
        fs.copyFileSync(path.join(base,file),path.join(dest,'parent-'+file))
        inherited++
      }
    }
  }
  list.push([group,name,p.version,license,notices.length,inherited].join('\t'))
  for(const f of notices)fs.copyFileSync(path.join(folder,f.name),path.join(dest,f.name))
 }
}
fs.writeFileSync(path.join(dir,'installed.tsv'),'group\tpackage\tversion\tlicense\tfiles\tparent_notices\n'+list.sort().join('\n')+'\n')

