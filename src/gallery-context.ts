import {createContext, useContext} from 'react';

export const GalleryContext = createContext<((project: string, file?: string) => void) | null>(null);
export function useGallery() {
 const open = useContext(GalleryContext);
 if (!open) throw new Error('Missing gallery provider');
 return open;
}

export function previewFile(button: HTMLButtonElement, id: string, x:number, y:number) {
 const prefix = '/media/android/' + id + '-';
 for (const img of button.querySelectorAll('img')) {
  const src=img.getAttribute('src')?.replace('/android/mobile/','/android/');
  if (!src?.startsWith(prefix)) continue;
  const box=img.getBoundingClientRect();
  if (box.width && x>=box.left && x<=box.right && y>=box.top && y<=box.bottom)
   return src.slice(prefix.length,-5);
 }
}
