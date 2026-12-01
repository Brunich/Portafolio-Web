import './casa-preview.css';

// Portada de La Casa del Ángel: capturas de la página real en su modo oscuro (el que trae su botón «Modo oscuro»).
// Cada una va en dos tamaños (srcset) para que en pantallas de 2× y 3× no se reescale.
// `live`: en el inicio la computadora y el celular se asoman por abajo y la página corre sola; en las tarjetas, sólo la portada.
export default function CasaPreview({ lang, live = false }: { lang: 'es' | 'en'; live?: boolean }) {
 const es = lang === 'es';
 return <div className={`cap${live ? ' cap-live' : ''}`}>
  <div className="cap-web"><span className="cap-dots" aria-hidden="true"><i/><i/><i/><b>la-casa-del-angel.vercel.app</b></span><img src="/media/casa-angel-web-portada-1440.webp" srcSet="/media/casa-angel-web-portada-1440.webp 1440w, /media/casa-angel-web-portada.webp 2880w" sizes={live ? '(max-width:760px) 90vw, 520px' : '(max-width:980px) 90vw, 640px'} width="2880" height="3200" alt={es ? 'Página de La Casa del Ángel en computadora' : 'La Casa del Ángel website on desktop'} loading="lazy" decoding="async"/></div>
  <div className="cap-phone"><img src="/media/casa-angel-movil-portada-780.webp" srcSet="/media/casa-angel-movil-portada-780.webp 780w, /media/casa-angel-movil-portada.webp 1170w" sizes="(max-width:760px) 30vw, 160px" width="1170" height="3180" alt={es ? 'La misma página en el celular' : 'The same page on a phone'} loading="lazy" decoding="async"/></div>
 </div>;
}
