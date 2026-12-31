// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.3 • offline fixtures. No provider communication, prompts or credentials.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {agySettings,codexDecision,geminiDecision,parseAgy,securityEnv} from '../backend/src/services/providerPolicy.js';
const plan={ordinaryUsageAllowed:true,rateLimits:{planType:'plus',credits:{unlimited:false,hasCredits:false}}};
test('Codex: zero balance is not an overage control',()=>assert.match(codexDecision(plan),/automatic reload/));
test('Codex: quota exhaustion blocks sending',()=>assert.match(codexDecision({...plan,ordinaryUsageAllowed:false}),/Stopped/));
test('Codex: absent quota rejected',()=>assert.ok(codexDecision(null)));
test('Codex: credit pool blocked',()=>assert.match(codexDecision({...plan,rateLimits:{planType:'plus',credits:{hasCredits:true}}}),/fallback/));
test('Google: unknown status blocked',()=>assert.ok(geminiDecision({})));
test('Google: business account blocked',()=>assert.ok(geminiDecision({plan:'Enterprise',auth_type:'google_oauth'})));
test('Google: credit fallback blocked',()=>assert.ok(geminiDecision({plan:'Google AI Pro',auth_type:'google_oauth',useG1Credits:true})));
test('Google: quota exhaustion blocked',()=>assert.ok(geminiDecision({plan:'Google AI Ultra',auth_type:'google_oauth',useG1Credits:false,overages_enabled:false,quota_exhausted:true})));
test('Google: no credentials or provider overrides in process environment',()=>{assert.deepEqual(Object.keys(securityEnv('/private-profile','/tmp/test')).sort(),['CI','HOME','LANG','NO_COLOR','PATH','TMPDIR']);});
test('Google: session overrides disallow credits and tool actions',()=>{assert.equal(agySettings.useG1Credits,false);assert.equal(agySettings.permissions.deny.length,7);assert.ok(agySettings.permissions.deny.includes('mcp(*)'));assert.ok(agySettings.permissions.deny.includes('command(*)'));});
test('Synthetic Google NDJSON deltas assemble a response',()=>{const lines=['sample',' reply'].map(text_delta=>({event:'step_update',step_update:{step_type:'agent_response',text_delta}}));assert.equal(lines.map(l=>parseAgy(l).delta).join(''),'sample reply');});
test('Synthetic tool requests rejected',()=>assert.throws(()=>parseAgy({event:'step_update',step_update:{step_type:'run_command'}})));
test('Synthetic quota errors stop without retry',()=>assert.throws(()=>parseAgy({event:'result',result:{status:'ERROR'}})));
test('Synthetic cancellation closes the reader without applying text',async()=>{const ctl=new AbortController();let applied=false;const r=new ReadableStream({start(c){ctl.signal.addEventListener('abort',()=>c.error(Error('cancelled')))}}).getReader();const p=r.read().then(()=>applied=true);ctl.abort();await assert.rejects(p);assert.equal(applied,false)});


import {findOfficialClient} from '../backend/src/services/providerPaths.js';
test('client discovery rejects relative overrides without falling back',()=>{
 assert.equal(findOfficialClient('codex',{FOLIA_CODEX_BIN:'./codex'}),null);
 assert.equal(findOfficialClient('agy',{FOLIA_AGY_BIN:'bin/agy'}),null);
 assert.equal(findOfficialClient('unknown',{}),null);
});
