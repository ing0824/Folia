// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.4 • 2026-12-30
/* Folia local edition · modified 2026-12-30 */
// Folia 1.3 • 2026-12-30. Fail closed on account, cost and capability uncertainty.
export const agySettings = Object.freeze({
  useG1Credits:false,modelProvider:'',allowNonWorkspaceAccess:false,
  toolPermission:'request-review',enableTerminalSandbox:true,historySize:0,
  permissions:{allow:[],ask:[],deny:['read_file','write_file','read_url','execute_url','download_url','command','mcp'].map(action=>action+'(*)')},
});
export const levels=['low','medium','high'];
export function codexDecision(limits,confirmed=false) {
  const main=limits?.rateLimits;
  if(!main)return 'Quota status unavailable. No content sent.';
  if(limits.ordinaryUsageAllowed===false||main.rateLimitReachedType||main.spendControlReached)return 'Included usage is unavailable. Stopped without using credits.';
  if(limits.ordinaryUsageAllowed!==true)return 'Included usage cannot be confirmed. No content sent.';
  if(!['plus','pro','prolite'].includes(main.planType))return 'A supported personal subscription could not be confirmed.';
  if(!main.credits||main.credits.hasCredits!==false||main.credits.unlimited!==false)return 'Credit fallback cannot be excluded. No content sent.';
  if(!confirmed)return 'ChatGPT connected. Confirm that automatic reload is off before use.';
  if(main.credits.balance!=null && Number(main.credits.balance)!==0)return 'Balance not empty. No content sent.';
  if(!main.primary||![main.primary,main.secondary].filter(Boolean).every(w=>Number.isFinite(w.usedPercent)&&w.usedPercent<95))return 'Low or unverified included quota. No content sent.';
  if(Object.values(limits.rateLimitsByLimitId||{}).some(r=>r?.credits?.hasCredits||r?.credits?.unlimited))return 'Another credit pool was reported. No content sent.';
  return null;
}
export function geminiDecision(usage) {
  if(!usage||typeof usage!=='object')return 'Google sign-in or quota verification is required.';
  // Only a verified, explicitly personal OAuth response can pass. Never derive
  // identity from an email address or infer included usage from a model name.
  const plan=String(usage.plan??usage.subscription_tier??'').trim().toLowerCase();
  const auth=String(usage.auth_type??'').toLowerCase();
  if(!['google ai pro','google ai ultra'].includes(plan)||!['google_oauth','google_account'].includes(auth))return 'Unable to verify Google personal subscription and OAuth. No content sent.';
  if(usage.useG1Credits!==false||usage.overages_enabled!==false)return 'AI credit overages could not be ruled out. Sending is blocked.';
  if(usage.quota_exhausted!==false)return 'Included quota unavailable. No credit fallback.';
  return null;
}
export function parseAgy(event){
  if(event.event==='step_update'){
    const step=event.step_update;
    if(['user_input','thinking','status'].includes(step?.step_type))return {};
    if(step?.step_type==='agent_response')return {delta:typeof step.text_delta==='string'?step.text_delta:''};
    throw Error('Unexpected tool or agent action. Stopped.');
  }
  if(event.event==='result'){
    if(!['SUCCESS','OK'].includes(event.result?.status))throw Error('The provider stopped, rejected authorization or reached its quota. No retry.');
    return {final:event.result.response};
  }
  if(event.event==='error')throw Error('Provider refused the request. No retry.');
  return {};
}
export function securityEnv(home,tmp){
  return {HOME:home,PATH:'/usr/bin:/bin:/usr/sbin:/sbin',TMPDIR:tmp,LANG:'en_US.UTF-8',NO_COLOR:'1',CI:'1'};
}
