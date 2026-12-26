import type {Lang} from './content';
import './vibe-preview.css';

export default function VibePreview({lang}:{lang:Lang}) {
 return <div className="vibe-preview">
  <div className="phones">
   <img loading="lazy" src="/media/android/mobile/vibe-explorador.webp" srcSet="/media/android/mobile/vibe-explorador-540.webp 540w, /media/android/mobile/vibe-explorador.webp 824w" sizes="(max-width:760px) 45vw, 300px" alt="" width="824" height="1768"/>
   <img loading="lazy" src="/media/android/mobile/vibe-red.webp" srcSet="/media/android/mobile/vibe-red-540.webp 540w, /media/android/mobile/vibe-red.webp 824w" sizes="(max-width:760px) 45vw, 300px" alt="" width="824" height="1948"/>
  </div>
  <div className="vibe-window">
   <div aria-hidden="true"><i/><i/><i/><span>VibeMap</span></div>
   <img loading="lazy" src="/media/android/vibe-explorador.webp" srcSet="/media/android/vibe-explorador-1280.webp 1280w, /media/android/vibe-explorador.webp 2016w" sizes="(max-width:760px) 90vw, 680px" width="2016" height="1188" alt={lang==='es'?'Explorador de archivos y funciones de VibeMap':'VibeMap file and function explorer'}/>
  </div>
 </div>;
}
