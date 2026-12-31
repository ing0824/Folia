// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.4 · 2026-12-30. Resolve only actual local dependencies. Never rewrite TeX.
import fs from 'node:fs';
import path from 'node:path';
import {whichTool} from './texToolchain.js';
import {resolveInProject} from '../config/paths.js';
export function detect(project,file,requested){
  const manual=['pdflatex','xelatex','lualatex'].includes(requested);
  if(manual)return {engine:requested,reason:'Manual choice',inject:null};
  const visited=new Set();let main='',source='',magic='';
  function walk(rel,depth){
    if(depth>20||visited.size>=300||visited.has(rel))return;
    const abs=resolveInProject(project,rel);if(!abs)return;
    let body;
    try{const s=fs.lstatSync(abs);if(!s.isFile()||s.size>3000000||source.length>10000000)return;body=fs.readFileSync(abs,'utf8')}catch{return}
    visited.add(rel);
    if(!main&&depth===0){magic=body.slice(0,4000).match(/^[ \t]*%\s*!?\s*tex\s+(?:ts-)?program\s*=\s*(xelatex|lualatex|pdflatex)\b/im)?.[1]?.toLowerCase()||''}
    const cleaned=body.replace(/(?<!\\)%[^\n]*/g,'').replace(/\\begin\{(?:verbatim|lstlisting|minted)\}[\s\S]*?\\end\{(?:verbatim|lstlisting|minted)\}/g,'');
    if(!depth)main=cleaned;
    source+='\n'+cleaned;
    if(rel.endsWith('.bib'))return;
    const input=/\\(input|include|subfile|bibliography|addbibresource|usepackage|RequirePackage|documentclass|import|subimport)\s*(?:\[[^\]]*\]\s*)?\{([^{}]+)\}/g;
    for(const match of cleaned.matchAll(input)){
      const kind=match[1];
      const ext=kind==='documentclass'?'.cls':/package/i.test(kind)?'.sty':/bib/.test(kind)?'.bib':'.tex';
      const suffix=kind.endsWith('import')?cleaned.slice(match.index+match[0].length).match(/^\s*\{([^{}]+)\}/)?.[1]||'':'';
      for(let raw of match[2].split(',')){
        raw=raw.trim()+suffix;if(!raw||/[\\#$]/.test(raw)||path.isAbsolute(raw))continue;
        if(!raw.endsWith(ext))raw+=ext;
        for(const check of [path.normalize(raw),path.join(path.dirname(rel),raw)]){
          const p=resolveInProject(project,check);
          if(p&&fs.existsSync(p)){walk(check,depth+1);break}
        }
      }
    }
  }
  walk(file,0);
  const han=/\p{Script=Han}/u.test(source);
  const cjk=/\\(?:documentclass|usepackage|RequirePackage)\s*(?:\[[^\]]*\])?\s*\{[^}]*\b(?:ctex\w*|xeCJK|luatexja\w*|CJKutf8|CJK)\b/i.test(source);
  const needs=han||cjk||/\\(?:setmainfont|setCJKmainfont)\b|\b(?:fontspec|unicode-math)\b/.test(source);
  const lua=/\\directlua|\\latelua|\b(?:luatexja|luacode|luatexbase)\b/.test(source);
  const engine=magic||(lua?'lualatex':needs?(whichTool('xelatex')?'xelatex':'lualatex'):'pdflatex');
  if(!whichTool(engine))throw Object.assign(Error('Missing '+engine+' on this computer. Install the requested TeX engine or change Compiler.'),{status:400});
  const klass=main.match(/\\documentclass\s*(?:\[[^\]]*\])?\s*\{(article|book|report)\}/)?.[1];
  const inject=han&&!cjk&&klass&&engine!=='pdflatex'?klass:null;
  return {engine,inject,reason:magic?'TeX program declaration':lua?'Lua syntax':needs?'Unicode / CJK dependencies':'Standard LaTeX',dependencies:visited.size};
}
