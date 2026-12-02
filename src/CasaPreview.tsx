import './casa-preview.css';

// Portada de La Casa del Ángel: una captura de la página real en su modo oscuro (el de su botón «Modo oscuro»).
// En computadora, el inicio con titular y terraza capturado a 1024 px para que la letra no quede diminuta.
// En celular, la captura móvil del sitio a tamaño real: el titular y, después, la terraza.
export default function CasaPreview({ lang }: { lang: 'es' | 'en' }) {
 const es = lang === 'es';
 const movil = (n: string) => `/media/casa-hero-movil${n}-780.webp 780w, /media/casa-hero-movil${n}-1170.webp 1170w`;
 return <figure className="cap">
  <figcaption aria-hidden="true">la-casa-del-angel.vercel.app</figcaption>
  <div className="cap-stage">
   <picture>
    <source media="(max-width:760px)" srcSet={movil('')} sizes="100vw"/>
    <img src="/media/casa-hero-1280.webp" srcSet="/media/casa-hero-1280.webp 1280w, /media/casa-hero-2048.webp 2048w" sizes="(max-width:980px) 90vw, 1010px" width="2048" height="1500" alt={es ? 'Inicio de la página de La Casa del Ángel: «Sentirse en casa. Saberse cuidado.» y la terraza' : 'Home of the La Casa del Ángel website: “Sentirse en casa. Saberse cuidado.” and the terrace'} loading="lazy" decoding="async"/>
   </picture>
   <picture className="cap-b" aria-hidden="true">
    <img src="/media/casa-hero-movil-foto-780.webp" srcSet={movil('-foto')} sizes="100vw" width="1170" height="879" alt="" loading="lazy" decoding="async"/>
   </picture>
  </div>
 </figure>;
}
