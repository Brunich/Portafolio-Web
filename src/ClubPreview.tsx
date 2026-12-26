import {useNearScreen} from './useNearScreen';
import {useEffect, useRef} from 'react';
import { ContactlessPayment, WhatsappLogo } from '@phosphor-icons/react';
import './loyalty-demo.css';

export default function ClubPreview({lang}: {lang:'es'|'en'}) {
 const es = lang === 'es';
 const frame=useRef<HTMLDivElement>(null);
 const near=useNearScreen(frame);
 useEffect(()=>{
  const el=frame.current;
  if(!el) return;
  const observer=new IntersectionObserver(([entry])=>{
   el.classList.toggle('in-view',entry.intersectionRatio>=.35);
  },{threshold:[0,.35]});
  observer.observe(el);
  return ()=>observer.disconnect();
 },[]);
 return <div ref={frame} className="nt" aria-hidden="true">
  <div className="nt-scene">
   <div className="nt-tag">
    <ContactlessPayment weight="regular"/>
    <strong>NFC</strong>
    <span>{es?'Acerca tu celular':'Tap your phone'}</span>
   </div>
   <i className="nt-wave"/><i className="nt-wave second"/>
   <div className="nt-phone">
    {near && <>
     <img src={`/media/nfc-${lang}-5.webp`} srcSet={`/media/nfc-${lang}-5-540.webp 540w, /media/nfc-${lang}-5.webp 780w`} sizes="(max-width:760px) 45vw, 300px" width="780" height="1560" alt=""/>
     <img className="nt-after" src={es?'/media/android/club-tarjeta.webp':'/media/nfc-en-6.webp'} srcSet={es?'/media/android/club-tarjeta-540.webp 540w, /media/android/club-tarjeta.webp 780w':'/media/nfc-en-6-540.webp 540w, /media/nfc-en-6.webp 780w'} sizes="(max-width:760px) 45vw, 300px" width="780" height="1560" alt=""/>
    </>}
    <div className="nt-wa">
     <WhatsappLogo weight="fill"/>
     <div><b>El Cerro</b><span>{es?'¿Cómo estuvo la comida? Califícanos.':'How was your meal? Leave a review.'}</span></div>
    </div>
   </div>
  </div>
 </div>;
}
