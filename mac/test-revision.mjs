// Modified by the Folia project, 2026-12-31. See CHANGES.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {safeRepair,decideRound} from '../frontend/src/components/Editor/repairRules.js';
import {mapSource} from '../frontend/src/components/Editor/sourceSelection.js';
import {codexDecision} from '../backend/src/services/providerPolicy.js';
import {detect} from '../backend/src/services/autoEngine.js';
import {registerProjectLocation} from '../backend/src/config/paths.js';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
const body='main.tex',err={file:body,line:2,message:'Undefined control sequence.'};
const line=t=>safeRepair('first\n'+t+'\nthird',err,body);
test('range: split line word and Unicode',()=>{
 const text='Title\nA ﬁle demon-\nstration 中文.\nEnd',strings=text.split('\n');
 let from=0;const all=strings.map((s,n)=>{const l={number:n+1,from,to:from+s.length};from+=s.length+1;return l;});
 const doc={lines:4,line:i=>all[i-1],lineAt:p=>all.find(a=>a.to>=p),sliceString:(i,j)=>text.slice(i,j)};
 const hit=mapSource(doc,{text:'file demonstration 中文',lines:[2,3]});
 assert.equal(text.slice(hit.from,hit.to),'ﬁle demon-\nstration 中文');assert.ok(!hit.approx);
 assert.ok(mapSource(doc,{text:'∑ x = 3',lines:[2]}).approx)
});
test('command-only correction and reversal',()=>{const a=line('\\texbtf{Demo}');assert.equal(a.after,'\\textbf{Demo}');assert.equal(a.updated.replace(a.next,a.prior),a.expected)});
for(const [i,t] of ['\\texbtf{Result 45}','\\texbtf{See \\cite{a}}','\\texbtf{a} $x$','\\texbtf{foo} \\label{a}','\\input{a}','\\usepakage{untrusted}','\\newcommand{\\texbtf}{x}'].entries())test('protected text '+i,()=>assert.equal(line(t),null));
test('only active file accepted',()=>assert.equal(safeRepair('x\n\\texbtf{No}',err,'other.tex'),null));
test('repeat error stops',()=>assert.match(decideRound([err],[err],1,3),/Repeated/));
test('new error stops',()=>assert.match(decideRound([err],[{...err,line:4}],1,3),/New error/));
test('cancellation wins',()=>assert.equal(decideRound([err],[],1,2,true),'Cancelled'));
test('budget stops',()=>{const more={...err,line:3};assert.match(decideRound([err,more],[more],1,1),/limit/);assert.equal(decideRound([err,more],[more],1,2),'continue')});
test('quota, credits and missing reload confirmation stop',()=>{
 const s={ordinaryUsageAllowed:true,rateLimits:{planType:'plus',credits:{unlimited:false,hasCredits:false,balance:'0'},primary:{usedPercent:12}}};
 assert.ok(codexDecision(s,false));assert.equal(codexDecision(s,true),null);
 s.rateLimits.primary.usedPercent=99;assert.ok(codexDecision(s,true));s.rateLimits.primary.usedPercent=3;s.rateLimits.credits.hasCredits=true;assert.ok(codexDecision(s,true));
});
test('Auto ignores unrelated Chinese and follows referenced TeX and bibliography; manual overrides declaration',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'folia-engine-'));
 const write=(n,t)=>fs.writeFileSync(path.join(root,n),t);registerProjectLocation('sample-engine',fs.realpathSync(root));
 const choose=()=>detect('sample-engine','main.tex','auto');
 write('cn.tex','测试');write('bib.bib','中文');write('main.tex','\\documentclass{article}\n% 中文');
 assert.equal(choose().engine,'pdflatex');write('main.tex','\\documentclass{article}\n\\input{cn}');assert.equal(choose().engine,'xelatex');
 write('main.tex','\\documentclass{article}\n\\bibliography{bib}');assert.equal(choose().engine,'xelatex');
 write('main.tex','%!TEX program = lualatex\n\\documentclass{article}');assert.equal(choose().engine,'lualatex');
 assert.equal(detect('sample-engine','main.tex','pdflatex').engine,'pdflatex');
 write('main.tex','\\documentclass{ctexart}');assert.equal(choose().engine,'xelatex');assert.equal(choose().inject,null);
 write('main.tex','\\documentclass{article}\n\\usepackage{xeCJK}');assert.equal(choose().engine,'xelatex');
 write('main.tex','\\documentclass{article}\n\\usepackage{fontspec}');assert.equal(choose().engine,'xelatex');
 fs.rmSync(root,{recursive:true});
});
