import { CardFace, NfcSticker, Phone } from './Stamp';
import type { Biz } from './Stamp';
import './loyalty-demo.css';

// Portada de la tarjeta de proyecto: barra de concreto de El Cerro, el sticker pegado y el celular que se acerca.
// Al tocar vibra, salen las ondas y cae el quinto sello de 8. Anima una vez y se queda quieta.

// Cerro de la Silla: las dos cumbres con la silla en medio, no una montaña cualquiera.
const SILLA = 'M22 64 C27 61 31 56 35 52 L38.5 53.5 C42 47 44.5 41 47.5 37.5 C50 41 52 46 54.5 49 C57 47 59.5 41.5 63 32 C66 37.5 69.5 46 73 51 C75 55 77.5 60 80 64 Z';
const Silla = () => <path d={SILLA}/>;
const Logo = () => <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="3"/><path d={SILLA} fill="currentColor" transform="translate(0 2)"/><path d="M20 70 H80" stroke="currentColor" strokeWidth="2"/></svg>;

export default function ClubPreview({ lang }: { lang: 'es' | 'en' }) {
 const es = lang === 'es';
 const biz: Biz = { name: 'El Cerro', goal: 8, prize: es ? 'Postre de la casa' : 'House dessert', color: '8c2f1d', review: '', wa: '' };
 return <div className="cp-fit" aria-hidden="true"><div className="cp">
  <div className="cp-cup"><i/></div>
  <div className="cp-tag"><i/><i/><i/><NfcSticker/></div>
  <div className="cp-hand"><Phone>
   <CardFace biz={biz} stamps={5} fresh={4} lang={lang} paper="kraft" mark={<Silla/>} logo={<Logo/>}/>
   <p className="ph-note">{es ? 'Sello de hoy listo. Faltan 3.' : 'Today’s stamp is in. 3 to go.'}</p>
  </Phone></div>
 </div></div>;
}
