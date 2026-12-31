// Modified by the Folia project, 2026-12-31. See CHANGES.
export function eligibleModels(state){
 if(!state?.ready||!state.connected||!Array.isArray(state.models))return []
 const seen=new Set()
 return state.models.flatMap(m=>{
  if(typeof m?.id!=='string'||!m.id.trim()||seen.has(m.id)||!Array.isArray(m.efforts))return []
  const efforts=['low','medium','high'].filter(e=>m.efforts.includes(e))
  if(!efforts.length)return []
  seen.add(m.id)
  return [{id:m.id,efforts}]
 })
}
export function defaultModel(options,previous){
 return options.find(m=>m.id===previous)||options.find(m=>/mini|lite/i.test(m.id)&&m.efforts.includes('low'))||options.find(m=>m.efforts.includes('low'))||options[0]
}
