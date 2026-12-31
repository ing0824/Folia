// Modified by the Folia project, 2026-12-31. See CHANGES.
import React,{useState,useMemo} from 'react';
import MarkdownIt from 'markdown-it';
import katex from 'katex';
import {Copy,Check} from 'lucide-react';
import './projectChat.css';

const md=new MarkdownIt({html:false,linkify:false,typographer:false,maxNesting:16,breaks:true});
md.disable(['image','link','autolink','reference','table','html_block','html_inline']);
const texDelimiters=[['$$','$$'],['\\[','\\]'],['\\(','\\)'],['$','$']];
md.inline.ruler.before('escape','local_math',(state,silent)=>{
 const {src,pos,posMax}=state;
 const pair=texDelimiters.find(([start])=>src.startsWith(start,pos));
 if(!pair)return false;
 const [open,close]=pair;
 const display=open==='$$'||open==='\\[';
 const first=pos+open.length;
 if(open==='$'&&/\s/.test(src[first]))return false;
 let end=first;
 while(end<posMax&&end-first<=2048){
  if(!display&&src[end]==='\n')break;
  if(src.startsWith(close,end)){
   if(first===end||open==='$'&&(/\s/.test(src[end-1])||/\d/.test(src[end+1])))break;
   if(!silent){
    const t=state.push('local_math','',0);
    t.content=src.slice(first,end);t.meta={display,raw:src.slice(pos,end+close.length)}
   }
   state.pos=end+close.length;return true;
  }
  end+=src[end]==='\\'?2:1;
 }
 // Keep incomplete delimiters visible during streaming.
 if(!silent)state.pending+=open;
 state.pos=first;return true;
});
export function CopyText({text,label}){
 const [state,update]=useState('');
 return <button className="copy-raw" onClick={async()=>{
  try{await navigator.clipboard.writeText(text);update('Copied')}catch{update('Select text')}
  setTimeout(()=>update(''),1500);
 }}>{state==='Copied'?<Check size={13}/>:<Copy size={13}/>}{state||label}</button>
}
// Convert only the renderer's presentation MathML to React nodes.
// Raw provider markup, annotations, links, CSS and events are never inserted.
const safeTags=new Set('math mrow mi mo mn mtext mfrac msqrt mroot msup msub msubsup mover munder munderover mspace mstyle mpadded mphantom menclose mtable mtr mtd mmultiscripts mprescripts none'.split(' '));
const safeAttrs=new Set('display displaystyle mathvariant stretchy fence separator accent accentunder largeop movablelimits linethickness mathsize lspace rspace width height depth columnalign columnspacing rowspacing rowalign scriptlevel notation'.split(' '));
function present(n,k){
 if(n.nodeType===3)return n.nodeValue;
 if(n.localName==='annotation')return null;
 const kids=Array.from(n.childNodes).map(present);
 if(!safeTags.has(n.localName))return <React.Fragment key={k}>{kids}</React.Fragment>;
 const props={key:k};
 for(const a of n.attributes)if(safeAttrs.has(a.name)&&/^[a-z0-9 .%-]{1,80}$/i.test(a.value))props[a.name]=a.value;
 return React.createElement(n.localName,props,kids)
}
function MathText({t}){
 const {raw,display}=t.meta;
 try{
  if(/\\(?:href|url|includegraphics|html\w*|class|style|def|gdef|newcommand|renewcommand|let|require|input|write|read|openout|csname)\b/i.test(t.content))throw Error();
  const markup=katex.renderToString(t.content,{displayMode:display,output:'mathml',strict:'error',throwOnError:true,trust:false,maxExpand:120,maxSize:8});
  if(markup.length>50000)throw Error();
  const xml=new DOMParser().parseFromString(markup,'application/xml');
  const formula=xml.querySelector('math');
  if(!formula||xml.querySelector('parsererror'))throw Error();
  return <span className={display?'math-block':'math-run'} title={raw}>{present(formula,0)}</span>
 }catch{return <code className="bad-math" title="Formula shown as source">{raw}</code>}
}
function code(t,key){
 return <div key={key} className="answer-code"><div><span>{t.info.trim().split(/\s/)[0].slice(0,22)||'Code'}</span><CopyText text={t.content} label="Copy code"/></div><pre><code>{t.content}</code></pre></div>
}
const blockTags=new Set(['p','h1','h2','h3','h4','h5','h6','ul','ol','li','em','strong','s','blockquote']);
function format(tokens,budget){
 const root=[],stack=[root];
 for(const t of tokens){
  const out=stack[stack.length-1],key=out.length;
  if(t.nesting===-1){if(stack.length>1)stack.pop();continue}
  if(t.nesting===1){
   const kids=[];
   const tag=t.hidden||!blockTags.has(t.tag)?React.Fragment:t.tag;
   out.push(React.createElement(tag,{key},kids));stack.push(kids);
  }else if(t.type==='inline')out.push(<React.Fragment key={key}>{format(t.children,budget)}</React.Fragment>);
  else if(t.type==='code_inline')out.push(<code key={key}>{t.content}</code>);
  else if(t.type==='fence'||t.type==='code_block')out.push(code(t,key));
  else if(t.type==='local_math')out.push(++budget.count<=80?<MathText key={key} t={t}/>:t.meta.raw);
  else if(t.type.endsWith('break'))out.push(<br key={key}/>);
  else if(t.type==='hr')out.push(<hr key={key}/>);
  else out.push(t.content)
 }
 return root;
}
export default function Answer({raw,partial=false}){
 const nodes=useMemo(()=>{
  try{if(raw.length<=64000)return format(md.parse(raw,{}),{count:0})}catch{}
  return <pre>{raw}</pre>
 },[raw]);
 return <div className="answer-body" aria-busy={partial}>{nodes}{!partial&&<CopyText text={raw} label="Copy source"/>}</div>
}
