// Modified by the Folia project, 2026-12-31. See CHANGES.
export function matchingProjects(items,query) {
  const needle=query.normalize().trim().toLocaleLowerCase()
  return items.filter(p=>[p.name,p.description,p.main_file,p.parentFolder,p.folderName].join(' ').normalize().toLocaleLowerCase().includes(needle))
    .sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at)))
}
export function quickAction(key,items,index,composing=false){
  if(composing)return null
  if(key==='Escape')return {close:true}
  const n=items.length
  if(!n)return null
  if(key==='Enter')return {project:items[index]||items[0]}
  if(key==='ArrowDown'||key==='ArrowUp')return {index:(index+n+(key==='ArrowDown'?1:-1))%n}
  return null
}
