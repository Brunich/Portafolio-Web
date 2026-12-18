import {useSyncExternalStore} from 'react';

const portrait = window.matchMedia('(max-width:760px) and (orientation:portrait)');
function subscribe(update:()=>void){
 portrait.addEventListener('change',update);
 return ()=>portrait.removeEventListener('change',update);
}
export function usePortraitPhotos(){
 return useSyncExternalStore(subscribe,()=>portrait.matches);
}

const variants=new Set(['casa-residentes','vibe-explorador','vibe-red']);
export function imagePath(id:string,file:string,mobile:boolean){
 const key=id+'-'+file;
 return '/media/android/'+(mobile && variants.has(key)?'mobile/':'')+key+'.webp';
}
