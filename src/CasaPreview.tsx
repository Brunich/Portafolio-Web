import './casa-preview.css';

// Portada de La Casa del Ángel: la página real, sólo su portada, sin la franja verde de abajo.
export default function CasaPreview({ lang }: { lang: 'es' | 'en' }) {
 const es = lang === 'es';
 return <div className="cap">
  <div className="cap-web"><span className="cap-dots" aria-hidden="true"><i/><i/><i/><b>la-casa-del-angel.vercel.app</b></span><img src="/media/casa-angel-web-portada.webp" width="1640" height="1820" alt={es ? 'Página de La Casa del Ángel en computadora' : 'La Casa del Ángel website on desktop'} loading="lazy"/></div>
  <div className="cap-phone"><img src="/media/casa-angel-movil-portada.webp" width="780" height="1646" alt={es ? 'La misma página en el celular' : 'The same page on a phone'} loading="lazy"/></div>
 </div>;
}
