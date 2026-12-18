import {useLayoutEffect, useRef, useState, type PointerEvent, type MouseEvent} from 'react';

type Point = {x:number; y:number};
const fit = {x:0,y:0,scale:1};
const distance = (a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const midpoint = (a:Point,b:Point)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});

export function usePhotoZoom(src:string|undefined, move:(step:number)=>void) {
 const [zoom,setZoom]=useState(false);
 const stage=useRef<HTMLDivElement>(null);
 const image=useRef<HTMLImageElement>(null);
 const view=useRef(fit);
 const fingers=useRef(new Map<number,Point>()).current;
 const swipe=useRef<Point|null>(null);
 const dragged=useRef(false);

 function apply(scale:number,x:number,y:number) {
  const box=stage.current, img=image.current;
  if(!box || !img) return;
  const limit=(value:number,size:number)=>{
   const bound=Math.max(0,size/2);
   return Math.max(-bound,Math.min(bound,value));
  };
  const next=scale<=1 ? fit : {
   scale,x:limit(x,img.offsetWidth*scale-box.clientWidth),y:limit(y,img.offsetHeight*scale-box.clientHeight)
  };
  if((view.current.scale>1)!==(next.scale>1)) setZoom(next.scale>1);
  view.current=next;
  img.style.transform=next.scale===1?'':`translate3d(${next.x}px,${next.y}px,0) scale(${next.scale})`;
 }
 useLayoutEffect(()=>{
  fingers.clear();
  swipe.current=null;
  view.current=fit;
  setZoom(false);
  const box=stage.current;
  if(!box) return;
  const resize=new ResizeObserver(()=>apply(1,0,0));
  resize.observe(box);
  return ()=>resize.disconnect();
 },[src,fingers]);

 // Keep the same image point under the midpoint as the fingers move apart.
 function focus(from:Point,to:Point,scale:number) {
  const rect=stage.current!.getBoundingClientRect(), prev=view.current;
  const ratio=scale/prev.scale;
  const axis=(start:number,end:number,center:number,offset:number)=>
   end-center-(start-center-offset)*ratio;
  apply(scale,axis(from.x,to.x,rect.left+rect.width/2,prev.x),
              axis(from.y,to.y,rect.top+rect.height/2,prev.y));
 }
 const point=(e:PointerEvent|MouseEvent)=>({x:e.clientX,y:e.clientY});
 function down(e:PointerEvent<HTMLButtonElement>){
  if(e.button!==0 || fingers.size>=2) return;
  e.currentTarget.setPointerCapture(e.pointerId);
  const p=point(e);
  fingers.set(e.pointerId,p);
  dragged.current=fingers.size>1;
  swipe.current=fingers.size===1 && view.current.scale===1 ? p : null;
 }
 function drag(e:PointerEvent<HTMLButtonElement>){
  const prev=fingers.get(e.pointerId);
  if(!prev) return;
  const next=point(e), v=view.current;
  fingers.set(e.pointerId,next);
  if(fingers.size===2){
   const other=[...fingers].find(([id])=>id!==e.pointerId)![1];
   const scale=v.scale*distance(next,other)/Math.max(1,distance(prev,other));
   focus(midpoint(prev,other),midpoint(next,other),Math.max(1,Math.min(6,scale)));
  }else if(v.scale>1){
   if(distance(prev,next)>0) dragged.current=true;
   apply(v.scale,v.x+next.x-prev.x,v.y+next.y-prev.y);
  }else if(swipe.current && distance(swipe.current,next)>8) dragged.current=true;
 }
 function end(e:PointerEvent<HTMLButtonElement>){
  if(!fingers.delete(e.pointerId)) return;
  const start=swipe.current;
  swipe.current=null;
  if(!start || e.type!=='pointerup') return;
  const dx=e.clientX-start.x, dy=e.clientY-start.y;
  if(Math.abs(dx)>42 && Math.abs(dx)>Math.abs(dy)){
   dragged.current=true;
   move(dx<0?1:-1);
  }
 }
 function toggle(){apply(view.current.scale>1?1:2.5,0,0)}
 function click(e:MouseEvent<HTMLButtonElement>){
  if(e.detail && dragged.current) return;
  if(!e.detail || view.current.scale>1) toggle();
  else focus(point(e),point(e),2.5);
 }
 return {stage,image,zoom,toggle,gestures:{
  onPointerDown:down,onPointerMove:drag,onPointerUp:end,onPointerCancel:end,onLostPointerCapture:end,onClick:click
 }};
}
