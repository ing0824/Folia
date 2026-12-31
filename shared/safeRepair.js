// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.4 · conservative, token-only fixes. The model can only approve a prevalidated edit.
const corrections=new Map(Object.entries({
 textbff:'textbf',texbtf:'textbf',texbf:'textbf',textittt:'textit',textti:'textit',textiit:'textit',
 emphh:'emph',emhp:'emph',emphs:'emph',textrmm:'textrm',textttt:'texttt',underlien:'underline',
 usepakage:'usepackage',usepackge:'usepackage',usepackgae:'usepackage'
}));
const allowedPackages=new Set(['amsmath','amssymb','booktabs','graphicx','mathtools','xcolor']);
export const fingerprint=err=>[err.file,err.line,err.message].join('|');
export function safeRepair(text,error,file){
 if(!error?.file||file!==error.file||!file.endsWith('.tex')||!Number.isInteger(Number(error.line)))return null;
 const line=Number(error.line),lines=text.split('\n'),raw=lines[line-1];
 if(!raw||raw.length>480||!/undefined control sequence|unknown command/i.test(error.message))return null;
 if(/(?:cite|label|ref|includegraphics|caption|section|begin|end|bibliography|input|write|def|command|href|url|\\verb|\\csname|\\catcode|\\let|\\if|\\loop)|[\d$%&]/i.test(raw))return null;
 const before=lines.slice(0,line-1).join('\n');
 if((before.match(/\\begin\{(?:verbatim\*?|lstlisting|minted|equation\*?|align\*?|table\*?|figure\*?)\}/g)||[]).length!==(before.match(/\\end\{(?:verbatim\*?|lstlisting|minted|equation\*?|align\*?|table\*?|figure\*?)\}/g)||[]).length)return null;
 const matches=[...raw.matchAll(/\\([a-zA-Z]+)\{([^{}\\]*)\}/g)].filter(m=>corrections.has(m[1]));
 if(matches.length!==1||raw.match(/\\/g)?.length!==1)return null;
 const [m]=matches,cmd=corrections.get(m[1]);
 if(cmd==='usepackage'&&(!allowedPackages.has(m[2])||raw.trim()!==m[0]))return null;
 if(!cmd||!m[2].trim())return null;
 const from=before.length+(line===1?0:1)+m.index;
 const prior='\\'+m[1],next='\\'+cmd;
 return {file,line,from,to:from+prior.length,prior,next,before:raw,after:raw.slice(0,m.index)+next+raw.slice(m.index+prior.length),expected:text,updated:text.slice(0,from)+next+text.slice(from+prior.length),
   prompt:'Check only this LaTeX typo. Return exactly APPROVE or REJECT. Do not run any tool.\nError: '+String(error.message).slice(0,200)+'\nLine '+line+': '+raw+'\nProposed command: '+prior+' → '+next};
}
export function decideRound(previous,next,round,budget,stopped=false){
 if(stopped)return 'Cancelled';
 if(!next.length)return 'Compiled successfully';
 const old=new Set(previous.map(fingerprint));
 if(next.some(e=>!old.has(fingerprint(e))))return 'New error · stopped';
 if(next.some(e=>fingerprint(e)===fingerprint(previous[0])))return 'Repeated error · stopped';
 if(round>=budget)return 'Round limit reached';
 return 'continue';
}
