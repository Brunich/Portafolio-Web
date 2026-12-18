import {usePortraitPhotos} from './mobile-photos';
import './casa-preview.css';

export default function CasaPreview({lang}: {lang:'es'|'en'}) {
 if(usePortraitPhotos()) return <figure className="cap">
  <div className="phones">
   <img src="/media/android/mobile/casa-residentes.webp" width="381" height="825" alt={lang==='es'?'Enfermería en el portal de simulación':'Nursing simulation portal'}/>
   <img src="/media/android/casa-acceso.webp" width="824" height="1768" alt={lang==='es'?'Acceso al portal':'Portal sign-in'}/>
  </div>
 </figure>;
 return <figure className="cap">
  <img src="/media/android/casa-residentes.webp" width="1271" height="715" alt={lang==='es'?'Panel de enfermería de La Casa del Ángel con residentes ficticios':'La Casa del Ángel nursing dashboard with fictional residents'}/>
 </figure>;
}
