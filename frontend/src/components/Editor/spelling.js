// Modified by the Folia project, 2026-12-31. See CHANGES.
/* Folia local edition · modified 2026-12-30 */
// Folia 2026-12-30. Check visible English prose, never send TeX documents to a remote service.
import {Decoration, ViewPlugin} from '@codemirror/view';
import api from '../../services/api.js';
export const localSpelling=ViewPlugin.fromClass(class{
  constructor(view){this.view=view; this.decorations=Decoration.none;this.seq=0;this.start();}
  update(update){
    if(update.docChanged || update.viewportChanged){
      this.decorations=Decoration.none;
      this.start();
    }
  }
  start(){
    clearTimeout(this.timer);
    const seq=++this.seq;
    this.timer=setTimeout(async()=>{
      const {doc}=this.view.state;
      const ranges=[],seen=new Set();
      for(const {from,to} of this.view.visibleRanges){
        for(let n=doc.lineAt(from).number;n<=doc.lineAt(to).number;n++){
          if(seen.has(n))continue;seen.add(n);
          const line=doc.line(n);
          const raw=line.text.replace(/%.*$|\\(?:[a-zA-Z]+)\*?(?:\[[^\]]*\])?(?:\{[^{}]*\})?|\$[^$]*\$|https?:\/\/\S+/g,v=>' '.repeat(v.length));
          for(const m of raw.matchAll(/\b[A-Za-z]{4,48}\b/g)){
            if(!/^[a-z]+$/.test(m[0]))continue;
            const a=line.from+m.index;
            ranges.push([a,a+m[0].length,m[0]]);
          }
        }
      }
      if(!ranges.length)return;
      try{
        const words=[...new Set(ranges.map(r=>r[2]))].slice(0,2000);
        const {data}=await api.post('/spelling',{words});
        if(this.seq!==seq || this.view.state.doc!==doc)return;
        const misses=new Set(data.data);
        const mark=Decoration.mark({class:'ol-typo',attributes:{title:'Not in the local English dictionary'}});
        this.decorations=Decoration.set(ranges.filter(r=>misses.has(r[2])).map(([a,b])=>mark.range(a,b)),true);
        this.view.dispatch({});
      }catch{if(this.seq===seq)window.dispatchEvent(new CustomEvent('ol:no-dictionary'));}
    },350);
  }
  destroy(){clearTimeout(this.timer);this.seq++;}
},{decorations:v=>v.decorations});
