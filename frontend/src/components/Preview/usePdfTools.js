// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.4 • pointer anchor reprojected after canvas resize.
import {useEffect,useLayoutEffect,useRef} from 'react';
export function usePdfTools({scrollerRef,scale,pages,setScale,setFitMode,onPick}){
 const target=useRef(null),last=useRef({}),gesture=useRef(null);
 last.current={scale,pages,onPick};
 const zoom=(value,x,y)=>{
  const s=scrollerRef.current;if(!s)return;
  const bounds=s.getBoundingClientRect();
  x??=bounds.left+s.clientWidth/2;y??=bounds.top+s.clientHeight/2;
  const page=[...s.querySelectorAll('[data-page]')].find(p=>p.getBoundingClientRect().bottom>=y);
  if(page){
   const r=page.getBoundingClientRect();
   target.current={page,rx:(x-r.left)/r.width,ry:(y-r.top)/r.height,x,y};
  }
  setFitMode(null);setScale(Math.min(3,Math.max(.1,value)));
 };
 useLayoutEffect(()=>{
  const t=target.current,s=scrollerRef.current;target.current=null;
  if(!s||!t?.page?.isConnected)return;
  const r=t.page.getBoundingClientRect();
  s.scrollLeft+=r.left+r.width*t.rx-t.x;
  s.scrollTop+=r.top+r.height*t.ry-t.y;
 },[scale]);
 useEffect(()=>{
  const s=scrollerRef.current;if(!s)return;
  let frame=0,acc=1,delay=0;
  function wheel(e){
   if(!e.ctrlKey)return;
   e.preventDefault();e.stopPropagation();
   const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?s.clientHeight:1);
   acc*=Math.exp(-Math.max(-100,Math.min(100,pixels))*.0027);
   if(!frame)frame=requestAnimationFrame(()=>{frame=0;zoom(last.current.scale*acc,e.clientX,e.clientY);acc=1});
  }
  function key(e){
   if(!e.ctrlKey||e.target.closest('input,textarea,[contenteditable=true]'))return;
   const plus=['=','+'].includes(e.key)||['NumpadAdd','Equal'].includes(e.code);
   const minus=e.key==='-'||['Minus','NumpadSubtract'].includes(e.code);
   const reset=e.key==='0'||['Digit0','Numpad0'].includes(e.code);
   if(!plus&&!minus&&!reset)return;
   e.preventDefault();e.stopPropagation();zoom(reset?1:last.current.scale*(plus?1.12:1/1.12));
  }
  function down(e){
   clearTimeout(delay);
   if(e.button!==0)return;
   gesture.current={x:e.clientX,y:e.clientY};
   if(!e.target.closest('input,button,a'))s.focus({preventScroll:true});
  }
  function up(e){
   const g=gesture.current;gesture.current=null;
   if(!g||Math.hypot(g.x-e.clientX,g.y-e.clientY)<4)return;
   clearTimeout(delay);delay=setTimeout(()=>{
    const sel=window.getSelection();
    if(!sel?.rangeCount||sel.isCollapsed||!s.contains(sel.anchorNode)||!s.contains(sel.focusNode))return;
    const range=sel.getRangeAt(0),text=sel.toString().trim().slice(0,10000);
    if(!text)return;
    const rects=[...range.getClientRects()].filter(r=>r.width>1&&r.height>1&&r.height<160);
    const entries=[...s.querySelectorAll('[data-page]')].map(el=>({num:Number(el.dataset.page),r:el.getBoundingClientRect()}));
    const points=[];
    for(const p of [0,.25,.5,.75,1]){
      const box=rects[Math.round(p*(rects.length-1))];if(!box)continue;
      const x=box.left+box.width*(.15+p*.7),y=box.top+box.height*.6;
      const page=entries.find(({r})=>r.left<=x&&x<=r.right&&r.top<=y&&y<=r.bottom);
      if(!page)continue;
      const obj=last.current.pages[page.num-1],viewport=obj.getViewport({scale:1});
      const point={page:page.num,x:(x-page.r.left)*viewport.width/page.r.width,y:(y-page.r.top)*viewport.height/page.r.height};
      if(obj.rotate)Object.assign(point,{rotation:obj.rotate,pw:obj.view[2]-obj.view[0],ph:obj.view[3]-obj.view[1]});
      if(!points.some(a=>a.page===point.page&&Math.abs(a.y-point.y)<1&&Math.abs(a.x-point.x)<2))points.push(point);
    }
    if(points.length)last.current.onPick?.({points,text});
   },65);
  }
  s.addEventListener('wheel',wheel,{passive:false});s.addEventListener('keydown',key,true);
  s.addEventListener('pointerdown',down,true);window.addEventListener('pointerup',up,true);
  return()=>{s.removeEventListener('wheel',wheel);s.removeEventListener('keydown',key,true);s.removeEventListener('pointerdown',down,true);window.removeEventListener('pointerup',up,true);clearTimeout(delay);cancelAnimationFrame(frame)};
 },[pages]);
 return zoom;
}
