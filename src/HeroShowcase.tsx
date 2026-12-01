import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, WhatsappLogo } from '@phosphor-icons/react';
import { BRANDS, loadFonts } from './AppShell';
import PlantaPreview from './PlantaPreview';
import TurnoPreview from './TurnoPreview';
import CasaPreview from './CasaPreview';
import './hero-showcase.css';

// Vistas previas que se animan una sola vez: al llegar a la pantalla corren hasta `ms` y se quedan ahí.
// Con `instant` (o la pausa global) saltan directo a ese cuadro: así el hero nunca se mueve solo.
export function Hold({ ms, instant = false, className, children }: { ms: number; instant?: boolean; className?: string; children: ReactNode }) {
 const ref = useRef<HTMLDivElement>(null);
 useEffect(() => {
  const el = ref.current;
  if (!el?.getAnimations) return;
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

// Íconos de línea para cada proyecto: el símbolo NFC clásico, una gráfica y un medidor.
export function ProjectIcon({ kind }: { kind: string }) {
 const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
 return <svg className="hs-icon" viewBox="0 0 24 24" aria-hidden="true">
  {kind === 'nfc' && <><rect x="3" y="3" width="18" height="18" rx="5" {...p}/><path d="M8.5 16.5V7.5l7 9V7.5" {...p}/><path d="M6 9.5a4 4 0 0 0 0 5M18 9.5a4 4 0 0 1 0 5" {...p} opacity=".55"/></>}
  {kind === 'chart' && <><rect x="3" y="3" width="18" height="18" rx="5" {...p}/><path d="M7.5 16v-3M12 16V8M16.5 16v-5.5" {...p}/><path d="M7 7.5h2" {...p} opacity=".55"/></>}
  {kind === 'planta' && <><path d="M4.5 16.5a7.5 7.5 0 0 1 15 0" {...p}/><path d="M12 16.5l3.5-4.5" {...p}/><path d="M4 20h16" {...p} opacity=".55"/></>}
 </svg>;
}

// El celular baja sobre el chip, salen las ondas y en su pantalla cae el sello del día (ficha de NFC).
export function NfcTap({ lang }: { lang: 'es' | 'en' }) {
 const es = lang === 'es';
 return <div className="nt" aria-hidden="true">
  <div className="nt-tag"><ProjectIcon kind="nfc"/><span>NFC</span></div>
  <span className="nt-wave"/><span className="nt-wave w2"/><span className="nt-wave w3"/>
  <div className="nt-phone">
   <i className="nt-notch"/>
   <div className="nt-screen">
    <div className="nt-wa"><WhatsappLogo size={15} weight="fill"/><span><b>WhatsApp</b>{es ? '¿Cómo estuvo la comida? Califícanos' : 'How was the food? Rate us'}</span></div>
    <small>{es ? 'Café Aurora' : 'Aurora Café'}</small>
    <div className="nt-stamps">{Array.from({ length: 6 }, (_, i) => <b key={i} className={i < 3 ? 'on' : i === 3 ? 'new' : ''}/>)}</div>
    <strong>{es ? '+1 sello' : '+1 stamp'}</strong>
    <em>{es ? 'Te faltan 2 para tu café' : '2 more for your coffee'}</em>
   </div>
  </div>
 </div>;
}

// Con movimiento reducido las vistas se quedan en su cuadro final; si no, corren en bucle (la pausa global la respeta cada vista).
function Live({ ms, children }: { ms: number; children: ReactNode }) {
 const ref = useRef<HTMLDivElement>(null);
 useEffect(() => {
  const el = ref.current;
  if (el?.getAnimations && matchMedia('(prefers-reduced-motion: reduce)').matches) el.getAnimations({ subtree: true }).forEach(a => { a.currentTime = ms; a.pause(); });
 }, [ms]);
 return <div ref={ref} className="hx-frame">{children}</div>;
}

// Tres accesos del hero: cada fila abre la app y la flecha de al lado, su ficha.
// Pasar el ratón, enfocar una fila o tocar su nombre (en el celular) cambia la vista grande; nada rota solo.
// `brand`: la paleta de la app, para que la vista se vea como ella y no como el portafolio.
type Access = { id: string; slug: string; title: [string, string]; line: [string, string]; href: string; external?: boolean; hold: number; brand?: string; view: (lang: 'es' | 'en') => ReactNode };
const ACCESS: Access[] = [
 { id: 'planta', slug: 'planta', title: ['Línea', 'Línea'], line: ['Reportes de turno y OEE por línea.', 'Shift reports and OEE per line.'], href: '/proyectos/planta/app', hold: 3000, brand: 'planta', view: l => <PlantaPreview lang={l}/> },
 { id: 'turno', slug: 'entrega-de-turno', title: ['Relevo', 'Relevo'], line: ['Incidencias de calidad entre turnos.', 'Quality incidents across shifts.'], href: '/proyectos/entrega-de-turno/app', hold: 4500, brand: 'turno', view: l => <TurnoPreview lang={l}/> },
 { id: 'casa', slug: 'la-casa-del-angel', title: ['La Casa del Ángel', 'La Casa del Ángel'], line: ['Página y portal de una residencia en Celaya.', 'Website and portal for a care home in Celaya.'], href: 'https://la-casa-del-angel.vercel.app', external: true, hold: 0, view: l => <CasaPreview lang={l} live/> },
];

export default function HeroAccess({ lang }: { lang: 'es' | 'en' }) {
 const es = lang === 'es', L = es ? 0 : 1;
 const [on, setOn] = useState(0);
 const a = ACCESS[on];
 useEffect(() => { if (a.brand) loadFonts(a.brand); }, [a.brand]);
 const rel = (x: Access) => x.external ? 'noopener noreferrer' : 'noopener';
 return <div className="hx">
  {/* Las tres vistas están montadas a la vez: al cambiar de ficha se cruzan (opacidad y un corrimiento corto) en vez de saltar */}
  <a className={`hx-view media-${a.id}`} href={a.href} tabIndex={-1} aria-hidden="true" target="_blank" rel={rel(a)}>
   {ACCESS.map((x, i) => {
    const b = x.brand ? BRANDS[x.brand] : null;
    return <div key={x.id + lang} className={`hx-slide${b ? ` ax-${x.brand}` : ''}${i === on ? ' on' : ''}`}>
     {b && <div className="hx-chrome" style={{ background: b.bar, color: b.ink }}><b.icon size={16} weight="bold"/><strong>{b.name}</strong><span>{es ? b.es : b.en}</span></div>}
     <div className={b ? 'hx-body' : 'hx-body flush'}><Live ms={x.hold}>{x.view(lang)}</Live></div>
    </div>;
   })}
   <span className="sr-only">{es ? '(se abre en otra pestaña)' : '(opens in a new tab)'}</span>
  </a>
  {/* Móvil: no hay lista con ratón; tres botones eligen la vista y debajo van sus dos accesos */}
  <p className="hx-label" aria-hidden="true">{es ? 'Pruébalas' : 'Try them'}</p>
  <div className="hx-tabs" role="group" aria-label={es ? 'Elegir app' : 'Choose an app'}>
   {ACCESS.map((x, i) => <button key={x.id} type="button" aria-pressed={i === on} onClick={() => setOn(i)}>{x.title[L]}</button>)}
  </div>
  <div className="hx-sel">
   <p>{a.line[L]}</p>
   <div><a className="button primary" href={a.href} target="_blank" rel={rel(a)}>{a.external ? (es ? 'Abrir la página' : 'Open the website') : (es ? 'Abrir la app' : 'Open the app')}<ArrowUpRight size={16} aria-hidden="true"/><span className="sr-only">{es ? '(se abre en otra pestaña)' : '(opens in a new tab)'}</span></a>
    <a className="button" href={`/proyectos/${a.slug}`} data-title={a.title[L]}>{es ? 'Ficha' : 'Page'}<ArrowRight size={16} aria-hidden="true"/></a></div>
  </div>
  <ul className="hx-list" aria-label={es ? 'Apps para probar' : 'Apps to try'}>
   {ACCESS.map((x, i) => <li key={x.id} className={i === on ? 'on' : undefined} onMouseEnter={() => setOn(i)} onFocus={() => setOn(i)}>
    <a className="hx-open" href={x.href} target="_blank" rel={rel(x)}>
     <span className="hx-name">{x.title[L]}</span>
     <span className="hx-line">{x.line[L]}</span>
     <span className="hx-go">{x.external ? (es ? 'Abrir la página' : 'Open the website') : (es ? 'Abrir la app' : 'Open the app')}<ArrowUpRight size={16} aria-hidden="true"/><span className="sr-only">{es ? '(se abre en otra pestaña)' : '(opens in a new tab)'}</span></span>
    </a>
    <a className="hx-page" href={`/proyectos/${x.slug}`} data-title={x.title[L]} aria-label={`${x.title[L]}: ${es ? 'ficha del proyecto' : 'project page'}`}><span aria-hidden="true">{es ? 'Ficha' : 'Page'}</span><ArrowRight size={16} aria-hidden="true"/></a>
   </li>)}
  </ul>
 </div>;
}
