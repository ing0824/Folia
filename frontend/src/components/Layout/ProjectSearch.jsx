// Modified by the Folia project, 2026-12-31. See CHANGES.
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import React,{useState,useEffect} from 'react';
import api from '../../services/api.js';
import {projectFileUrl} from '../../services/files.js';
export default function ProjectSearch({id,active,content,jump}){
  const [q,setQ]=useState(''),[rows,setRows]=useState([]),[status,setStatus]=useState(''),[exact,caseSensitive]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    const run=async()=>{
      setRows([]);setStatus('');
      if(!q.trim())return;
      setStatus('Searching…');
      try{
        const walk=nodes=>nodes.flatMap(n=>n.type==='folder'?walk(n.children||[]):[n.path]);
        const files=walk((await api.get('/projects/'+id+'/files',{signal})).data.data)
          .filter(f=>/\.(tex|bib|sty|cls|txt|md|ltx|bst|bbl|cfg|def|bbx|cbx|dtx|ins|clo|ldf|ist|tikz|pgf|csv|tsv|lua|dat|xmpdata|pdf_tex)$/i.test(f));
        let missed=0;
        const found=[],norm=t=>exact?t:t.toLowerCase(),needle=norm(q);
        for(const file of files){
          if(signal.aborted)return;
          let text;
          try{text=file===active?content:(await api.get(projectFileUrl(id,file),{signal})).data.data;}
          catch{missed++; continue;}
          if(typeof text!=='string'){missed++;continue;}
          const lines=text.split('\n');
          for(let i=0;i<lines.length;i++){
            const idx=norm(lines[i]).indexOf(needle);
            if(idx<0)continue;
            found.push({file,line:i+1,excerpt:lines[i].slice(Math.max(0,idx-32),idx+70)});
            if(found.length===500)break;
          }
          if(found.length===500)break;
        }
        if(!signal.aborted){setRows(found);setStatus((found.length===500?'First 500':found.length)+' matching lines'+(missed?' · '+missed+' skipped':''));}
      }catch{if(!signal.aborted)setStatus('Could not read project files.');}
    };
    const timer=setTimeout(run,220);
    return()=>{clearTimeout(timer);controller.abort()};
  },[q,id,active,content,exact]);
  return <div className="ol-search"><b>Project search</b><input autoFocus aria-label="Search all files" placeholder="Search all files" value={q} onChange={e=>setQ(e.target.value)}/>
    <label className="flex items-center gap-2"><input style={{width:15}} type="checkbox" checked={exact} onChange={e=>caseSensitive(e.target.checked)}/>Match case</label>
    <div role="status" className="text-muted text-xs my-2">{status}</div>
    {rows.map(r=><button key={r.file+':'+r.line} onClick={()=>jump(r.file,r.line)}><strong>{r.file} · {r.line}</strong><br/>{r.excerpt}</button>)}</div>
}
