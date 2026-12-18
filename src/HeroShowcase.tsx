import {projectNames} from './project-names';
import {previewFile, useGallery} from './gallery-context';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowRight } from '@phosphor-icons/react';
import ClubPreview from './ClubPreview';
import VibePreview from './VibePreview';
import CasaPreview from './CasaPreview';
import './hero-showcase.css';

// Vistas previas que se animan una sola vez: al llegar a la pantalla corren hasta `ms` y se quedan ahí.
// Con `instant` (o la pausa global) saltan directo a ese cuadro: así el hero nunca se mueve solo.
export function Hold({ ms, instant = false, className, children }: { ms: number; instant?: boolean; className?: string; children: ReactNode }) {
 const ref = useRef<HTMLDivElement>(null);
 useEffect(() => {
  const el = ref.current;
  if (!ms || !el?.getAnimations) return;
  const freeze = (t: number) => el.getAnimations({ subtree: true }).forEach(a => { a.currentTime = t; a.pause(); });
  const still = document.documentElement.dataset.motion === 'paused' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (instant || still) { freeze(ms); return; }
  freeze(0);
  let timer = 0;
  const io = new IntersectionObserver(([e]) => {
   if (!e.isIntersecting) return;
   io.disconnect();
   el.getAnimations({ subtree: true }).forEach(a => a.play());
   timer = window.setTimeout(() => freeze(ms), ms);
  }, { threshold: .5 });
  io.observe(el);
  return () => { io.disconnect(); clearTimeout(timer); };
 }, [ms, instant]);
 return <div ref={ref} className={className}>{children}</div>;
}

// Con movimiento reducido las vistas se quedan en su cuadro final; si no, corren en bucle (la pausa global la respeta cada vista).
function Live({ ms, children }: { ms: number; children: ReactNode }) {
 const ref = useRef<HTMLDivElement>(null);
 useEffect(() => {
  const el = ref.current;
  if (ms && el?.getAnimations && matchMedia('(prefers-reduced-motion: reduce)').matches) el.getAnimations({ subtree: true }).forEach(a => { a.currentTime = ms; a.pause(); });
 }, [ms]);
 return <div ref={ref} className="hx-frame">{children}</div>;
}

const ACCESS = [
 { id: 'casa', slug: 'la-casa-del-angel', title: {es:'La Casa del Ángel',en:'La Casa del Ángel'}, line: ['Portal de residentes en Celaya.', 'Resident portal in Celaya.'], hold: 0 },
 { id: 'club', slug: 'club-nfc', title: projectNames.club, line: ['Lealtad y menú digital con NFC.', 'Digital menu and NFC rewards.'], hold: 0 },
 { id: 'vibe', slug: 'vibemap', title: {es:'VibeMap',en:'VibeMap'}, line: ['Mapa interactivo de un proyecto de código.', 'Interactive map of a codebase.'], hold: 0 },
];
export default function HeroAccess({ lang }: { lang: 'es' | 'en' }) {
 const es = lang === 'es', L = es ? 0 : 1;
 const [on, setOn] = useState(0);
 const [visited,setVisited]=useState([0]);
 function select(i:number){
  setOn(i);
  setVisited(prev=>prev.includes(i)?prev:[...prev,i]);
 }
 const a = ACCESS[on];
 const open = useGallery();
 return <div className="hx">
  {/* Cada vista se monta al seleccionarla y permanece disponible para las transiciones. */}
  <button type="button" className={`hx-view media-${a.id}`} onClick={e=>open(a.id,previewFile(e.currentTarget,a.id,e.clientX,e.clientY))} aria-label={`${a.title[lang]} · ${es ? "Ver fotos" : "View photos"}`}>
   {ACCESS.map((x, i) => visited.includes(i) && <div key={x.id + lang} className={`hx-slide media-${x.id}${i === on ? ' on' : ''}`}>
    <Live ms={x.hold}>{x.id === 'casa' ? <CasaPreview lang={lang}/> : x.id === 'club' ? <ClubPreview lang={lang}/> : <VibePreview lang={lang}/>}</Live>
   </div>)}
  </button>
  {/* Móvil: no hay lista con ratón; tres botones eligen la vista y debajo van su ficha */}
  <p className="hx-label" aria-hidden="true">{es ? 'Proyectos destacados' : 'Featured projects'}</p>
  <div className="hx-tabs" role="group" aria-label={es ? 'Elegir app' : 'Choose an app'}>
   {ACCESS.map((x, i) => <button key={x.id} type="button" aria-pressed={i === on} onClick={() => select(i)}>{x.title[lang]}</button>)}
  </div>
  <div className="hx-sel">
   <p>{a.line[L]}</p>
   <a className="button primary" href={`/proyectos/${a.slug}`} data-title={a.title[lang]}>{es ? 'Ver proyecto' : 'View project'}<ArrowRight size={16}/></a>
  </div>
  <ul className="hx-list" aria-label={es ? 'Apps para probar' : 'Apps to try'}>
   {ACCESS.map((x, i) => <li key={x.id} className={i === on ? 'on' : undefined} onMouseEnter={() => select(i)} onFocus={() => select(i)}>
    <a className="hx-open" href={`/proyectos/${x.slug}`} data-title={x.title[lang]}>
     <span className="hx-name">{x.title[lang]}</span>
     <span className="hx-line">{x.line[L]}</span>
     <span className="hx-go">{es ? 'Ver proyecto' : 'View project'}<ArrowRight size={16} aria-hidden="true"/></span>
    </a>
   </li>)}
  </ul>
 </div>;
}
