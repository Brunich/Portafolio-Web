import {useEffect, useState, type RefObject} from 'react';

// Start downloading before the section enters the viewport, then keep it ready.
export function useNearScreen(ref:RefObject<Element|null>){
 const [near,setNear]=useState(false);
 useEffect(()=>{
  const node=ref.current;
  if(!node) return;
  const observer=new IntersectionObserver(([entry])=>{
   if(!entry.isIntersecting) return;
   setNear(true);
   observer.disconnect();
  },{rootMargin:'360px'});
  observer.observe(node);
  return ()=>observer.disconnect();
 },[ref]);
 return near;
}
