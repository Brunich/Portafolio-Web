import './casa-preview.css';

export default function CasaPreview({lang}: {lang:'es'|'en'}) {
 return <figure className="cap">
  <img src="/media/android/casa-residentes.webp" width="1271" height="715" alt={lang==='es'?'Panel de enfermería de La Casa del Ángel con residentes ficticios':'La Casa del Ángel nursing dashboard with fictional residents'}/>
 </figure>;
}
