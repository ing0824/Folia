// Modified by the Folia project, 2026-12-31. See CHANGES.
import {eligibleModels,defaultModel} from './providerMenu.js'
export const blocked=(phase,reason)=>({connected:false,ready:false,phase,reason,models:[]})
export function normalizeCheck(value,provider,confirmed){
 if(!value||typeof value.ready!=='boolean'||typeof value.connected!=='boolean'||!Array.isArray(value.models))
    return blocked('response/invalid','The local status response is incomplete. Check the app instance and retry.')
 if(!value.ready){
   const phase=/^cli\/(timeout|unavailable|response)$/.test(value.phase)?value.phase:
     value.connected?'policy/blocked':'client/unverified'
   return {...blocked(phase,typeof value.reason==='string'?value.reason:'No verified subscription.'),connected:value.connected}
 }
 if(provider==='codex'&&(!confirmed||value.included!==true||value.creditsPossible!==false))
   return {...blocked('policy/recheck','Confirm your personal account and automatic reload settings. Check again.'),connected:value.connected}
 const models=eligibleModels(value)
 if(!models.length)return blocked('models/unavailable','No eligible model and reasoning option were returned.')
 return {connected:true,ready:true,phase:'verified',models,reason:'Plan allowance verified. Enter sends directly. Shift+Enter adds a line.'}
}
export function describeFailure(e){
 const status=Number(e?.response?.status)
 if(e?.code==='ECONNABORTED'||e?.code==='ETIMEDOUT')return blocked('service/timeout','The local check timed out. Retry when the client responds.')
 if(status===403||status===401)return blocked('session/http-'+status,'This app instance refused the check. Verify the window and reopen Folia if necessary.')
 if(status===429)return blocked('service/http-429','Check limit reached. Wait before trying again.')
 if(Number.isInteger(status)&&status>=400&&status<=599)return blocked('service/http-'+status,'The local service declined the check. Retry manually.')
 return blocked('service/unreachable','The local service did not reply. Check Folia and retry.')
}
export async function requestCheck(api,provider,confirmed,signal,previous,projectId){
 try{
  const res=await api.post('/assistant/check',{provider,projectId,noAutoReload:confirmed===true},{signal,timeout:52000})
  if(signal.aborted)return null
  const status=normalizeCheck(res?.data?.data,provider,confirmed)
  return {status,access:res.data.data?.access,choice:defaultModel(status.models,previous)}
 }catch(e){return signal.aborted?null:{status:describeFailure(e)}}
}
