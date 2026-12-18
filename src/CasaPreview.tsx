import './casa-preview.css';

export default function CasaPreview({lang}: {lang:'es'|'en'}) {
 const es=lang==='es';
 return <figure className="cap">
  <div className="phones">
   <img src="/media/android/casa-direccion.webp" width="451" height="730" alt={es?'Inicio de Dirección':'Management dashboard'}/>
   <img src="/media/android/casa-menu-direccion.webp" width="383" height="863" alt={es?'Menú de Dirección':'Management menu'}/>
  </div>
 </figure>;
}
