// Modified by the Folia project, 2026-12-31. See CHANGES.
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import {Decoration,ViewPlugin,EditorView} from '@codemirror/view';
import {foldService} from '@codemirror/language';
const headings=/^\s*\\(chapter|(?:sub){0,2}section)\*?\{/;
const depth=l=>l.match(headings)?.[1].length;
export const structuralFold=foldService.of(({doc},start,end)=>{
  const first=doc.lineAt(start);
  const level=depth(first.text),env=first.text.match(/^\s*\\begin\{([^}]+)\}/)?.[1];
  if(!level&&!env)return null;
  let count=1;
  for(let i=first.number+1;i<=doc.lines;i++){
    const l=doc.line(i);
    if(level && (depth(l.text)<=level || l.text.includes('\\end{document}')))return l.from-1>end?{from:end,to:l.from-1}:null;
    if(env){
      if(l.text.includes('\\begin{'+env+'}'))count++;
      if(l.text.includes('\\end{'+env+'}')&&--count===0)return {from:end,to:l.to};
    }
  }
  return level&&end<doc.length?{from:end,to:doc.length}:null;
});
function visualRanges(view){
  const {doc,selection}=view.state, ranges=[];
  for(const segment of view.visibleRanges){
    for(let n=doc.lineAt(segment.from).number;n<=doc.lineAt(segment.to).number;n++){
      const line=doc.line(n);
      if(selection.ranges.some(r=>r.from<=line.to&&r.to>=line.from))continue;
      for(const m of line.text.matchAll(/\\(chapter|(?:sub){0,2}section|textbf|textit|emph)\*?\{([^{}\\]+)\}/g)){
        const a=line.from+m.index,b=a+m[0].length,h=b-1-m[2].length;
        const type=m[1]==='textbf'?'bold':/emph|textit/.test(m[1])?'italic':'heading';
        ranges.push(Decoration.replace({}).range(a,h),Decoration.mark({class:'ol-v-'+type}).range(h,b-1),Decoration.replace({}).range(b-1,b));
      }
    }
  }
  return Decoration.set(ranges,true);
}
export const visualMode=[ViewPlugin.fromClass(class{
  constructor(view){this.items=visualRanges(view)}
  update(u){if(u.docChanged||u.selectionSet||u.viewportChanged)this.items=visualRanges(u.view)}
},{decorations:v=>v.items}), EditorView.theme({
  '.cm-content':{fontFamily:'Georgia, serif !important',fontSize:'1.12em',lineHeight:'1.6'},
  '.ol-v-heading':{fontWeight:'700',fontSize:'1.25em'},'.ol-v-bold':{fontWeight:'700'},'.ol-v-italic':{fontStyle:'italic'}
})];
