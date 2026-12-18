import type {Lang} from './content';
import './vibe-preview.css';

export default function VibePreview({lang}:{lang:Lang}) {
 return <div className="vibe-preview">
  <div className="phones">
   <img loading="lazy" src="/media/android/mobile/vibe-explorador.webp" alt="" width="824" height="1768"/>
   <img loading="lazy" src="/media/android/mobile/vibe-red.webp" alt="" width="824" height="1948"/>
  </div>
  <div className="vibe-window">
   <div aria-hidden="true"><i/><i/><i/><span>VibeMap</span></div>
   <img loading="lazy" src="/media/android/vibe-explorador.webp" width="2016" height="1188" alt={lang==='es'?'Explorador de archivos y funciones de VibeMap':'VibeMap file and function explorer'}/>
  </div>
 </div>;
}
