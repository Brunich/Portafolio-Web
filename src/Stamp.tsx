import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import qrcode from 'qrcode-generator';
import { ArrowUpRight } from '@phosphor-icons/react';
// La tarjeta va impresa con serifa: la misma que ya usa la app de Sellito
import '@fontsource-variable/source-serif-4/opsz.css';
import '@fontsource-variable/source-serif-4/opsz-italic.css';
import './stamp.css';

// Tarjeta de sellos real: un chip NFC (o un QR) abre /sello con los datos del negocio en el enlace.
// El sello se guarda en el celular del cliente: uno al día, y al llenar la tarjeta se canjea el premio.
import { COLORS, bizFrom, pinHash, slug, today, initials, emptyCard, applyVisit } from './stamp-logic';
import type { Biz, Card, VisitStatus } from './stamp-logic';
export { COLORS, bizFrom, bizLink, pinHash } from './stamp-logic';
export type { Biz } from './stamp-logic';
import { bizLink } from './stamp-logic';
import { chipFor, linkBytes, isLocalLink } from './chip';
import { stampCols } from './sellos-logic';
type Lang = 'es' | 'en';

export function Qr({ text, label }: { text: string; label: string }) {
 const svg = useMemo(() => { const qr = qrcode(0, 'M'); qr.addData(text); qr.make(); return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }, [text]);
 return <div className="st-qr" role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: svg }}/>;
}

const read = (key: string): Card => { try { const c = JSON.parse(localStorage.getItem(key) ?? ''); if (typeof c.stamps === 'number') return c; } catch { /* tarjeta nueva */ } return emptyCard(); };
const write = (key: string, c: Card) => { try { localStorage.setItem(key, JSON.stringify(c)); } catch { /* sin almacenamiento: la tarjeta vive sólo en esta visita */ } };
// El sello se aplica una sola vez por carga de página (React en modo estricto monta dos veces).
const visits = new Map<string, { card: Card; status: VisitStatus }>();
function visit(key: string, goal: number) {
 if (!visits.has(key)) {
  const r = applyVisit(read(key), goal, today());
  if (r.status === 'new' || (r.status === 'full' && r.card.last === today() && r.card.visits > 0)) write(key, r.card);
  visits.set(key, r);
 }
 return visits.get(key)!;
}

// Cada golpe del sello cae distinto: giro, corrimiento y cuánta tinta dejó.
const HAND: [number, number, number, number][] = [[-7, 1, -1, .9], [5, -1, 1, .8], [-3, 2, 0, .86], [9, 0, 2, .78], [-10, -2, 1, .92], [4, 1, -2, .83], [-5, -1, 0, .88], [7, 2, 1, .8], [-8, 0, -1, .9], [3, -2, 2, .84], [-4, 1, 1, .87], [6, -1, -1, .81]];
const PAPER = { marfil: 'f3ebdc', kraft: 'c9a377' };
const lum = (h: string) => { const c = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
// El texto impreso usa el color de la marca, oscurecido hasta leerse bien sobre el papel; los sellos van con el color puro.
export function printInk(hex: string, paper: string) {
 let c = hex;
 for (let k = 0; k < 12 && ratio(c, paper) < 4.8; k++) c = [0, 2, 4].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * .82).toString(16).padStart(2, '0')).join('');
 return c;
}
type Art = 'cup' | 'cake';
const artFor = (prize: string): Art => /postre|pastel|pan\b|galleta|pay\b|brownie|dessert|cake|cookie|pie\b/i.test(prize) ? 'cake' : 'cup';
// Dibujos del premio a trazo, como los imprimiría la cafetería; nada de iconos de librería.
function PrizeArt({ art }: { art: Art }) {
 return art === 'cake'
  ? <g><path d="M27 63 L71 49 L71 66 L27 76 Z"/><path d="M27 63 L71 49 C67 41 56 38 47 40 Z"/><path d="M27 69.5 L71 57.5"/><circle cx="52" cy="33.5" r="4.2"/><path d="M53.5 29.6 C55 25.5 58 24 60.5 23.5"/></g>
  : <g><path d="M27 41 C27 41 28.3 62 33.5 67 C36.8 70.2 56.5 70.2 59.8 67 C64.8 62 65.6 41 65.6 41"/><path d="M26.2 41 C34 37.6 58.4 37.6 66.4 41 C58.6 44 34 44 26.2 41 Z"/><path d="M64.8 46.4 C74.6 44.8 75.6 58 62.4 59.6"/><path d="M20 74.6 C33 79.4 60 79.4 73 74.6"/><path d="M40.6 32.5 C37.4 28.4 43.4 25.6 40.4 20.4"/><path d="M51.6 32.6 C48.4 28 54.4 25.2 51.4 19.8"/></g>;
}
// Filtros de tinta de sello de goma: borde mordido y densidad pareja sólo a medias. Tres semillas para que no se repitan.
function InkDefs({ id }: { id: string }) {
 return <svg className="st-defs" aria-hidden="true" focusable="false"><defs>{[3, 11, 29].map((seed, k) => <filter key={seed} id={`${id}-${k}`} x="-15%" y="-15%" width="130%" height="130%">
  <feTurbulence type="fractalNoise" baseFrequency=".6" numOctaves="2" seed={seed} result="edge"/>
  <feDisplacementMap in="SourceGraphic" in2="edge" scale="1.3" xChannelSelector="R" yChannelSelector="G" result="bitten"/>
  <feTurbulence type="fractalNoise" baseFrequency=".07" numOctaves="3" seed={seed + 5} result="blot"/>
  <feColorMatrix in="blot" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.9 0 0 0 -.08" result="blotA"/>
  <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="1" seed={seed + 9} result="dust"/>
  <feColorMatrix in="dust" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -7 0 0 0 5.4" result="dustA"/>
  <feComposite in="blotA" in2="dustA" operator="arithmetic" k1="1" result="mask"/>
  <feComposite in="bitten" in2="mask" operator="in"/>
 </filter>)}
 {/* Las letras sólo llevan la densidad dispareja, sin desplazar: si se muerden, «CA» se lee «GA» */}
 {[3, 11, 29].map((seed, k) => <filter key={`t${seed}`} id={`${id}-${k}t`} x="-15%" y="-15%" width="130%" height="130%">
  <feTurbulence type="fractalNoise" baseFrequency=".07" numOctaves="3" seed={seed + 5} result="blot"/>
  <feColorMatrix in="blot" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.9 0 0 0 .05" result="mask"/>
  <feComposite in="SourceGraphic" in2="mask" operator="in"/>
 </filter>)}</defs></svg>;
}
// Sello: doble aro con el nombre alrededor y la marca al centro.
function InkMark({ name, mark, filter, n }: { name: string; mark: ReactNode; filter: string; n: number }) {
 const pid = `${filter}-arc${n}`;
 const ring = `${name.toUpperCase().slice(0, 16)} · ${name.toUpperCase().slice(0, 16)} · `;
 return <g fill="currentColor">
  <g filter={`url(#${filter})`}>
   <circle cx="50" cy="50" r="45" fill="none" stroke="currentColor" strokeWidth="4"/>
   <circle cx="50" cy="50" r="31" fill="none" stroke="currentColor" strokeWidth="1.8"/>
  </g>
  <path id={pid} d="M50 12 a38 38 0 1 1 -.1 0" fill="none"/>
  <g filter={`url(#${filter}t)`}>
   <text className="st-arc"><textPath href={`#${pid}`} textLength="232" lengthAdjust="spacingAndGlyphs">{ring}</textPath></text>
   {mark}
  </g>
 </g>;
}
const Initials = ({ name }: { name: string }) => <text className="st-ini" x="50" y="50" textAnchor="middle" dominantBaseline="central">{initials(name)}</text>;

export function CardFace({ biz, stamps, fresh, lang, paper = 'marfil', mark, logo }: { biz: Biz; stamps: number; fresh?: number; lang: Lang; paper?: keyof typeof PAPER; mark?: ReactNode; logo?: ReactNode }) {
 const es = lang === 'es';
 const fid = `ink${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
 const center = mark ?? <Initials name={biz.name}/>;
 return <div className={`st-card ${paper}`} style={{ ['--brand' as string]: `#${biz.color}`, ['--print' as string]: `#${printInk(biz.color, PAPER[paper])}` }}>
  <InkDefs id={fid}/>
  <div className="st-card-top">
   <span className="st-logo" aria-hidden="true">{logo ?? <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="3"/><circle cx="50" cy="50" r="39" fill="none" stroke="currentColor" strokeWidth="1.2"/><Initials name={biz.name}/></svg>}</span>
   <div><strong>{biz.name}</strong><small>{es ? 'Tarjeta de sellos' : 'Stamp card'}</small></div>
   <b className="st-count">{stamps}<span>/{biz.goal}</span></b>
  </div>
  <div className="st-stamps" role="img" aria-label={es ? `${stamps} de ${biz.goal} sellos` : `${stamps} of ${biz.goal} stamps`} style={{ ['--n' as string]: stampCols(biz.goal) }}>
   {Array.from({ length: biz.goal }, (_, i) => {
    const [r, x, y, o] = HAND[i % HAND.length], prize = i === biz.goal - 1;
    return <span key={i} className={`${i < stamps ? 'on' : ''}${i === fresh ? ' fresh' : ''}${prize ? ' prize' : ''}`} style={{ ['--i' as string]: i }}>
     <svg className="st-slot" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="44"/>{prize ? <><circle cx="50" cy="50" r="39"/><PrizeArt art={artFor(biz.prize)}/></> : <text x="50" y="50" textAnchor="middle" dominantBaseline="central">{i + 1}</text>}
     </svg>
     {i < stamps && <svg className="st-ink" viewBox="0 0 100 100" aria-hidden="true" style={{ ['--r' as string]: `${r}deg`, ['--x' as string]: `${x}%`, ['--y' as string]: `${y}%`, ['--o' as string]: o }}><InkMark name={biz.name} mark={center} filter={`${fid}-${i % 3}`} n={i}/></svg>}
    </span>;
   })}
  </div>
  <p className="st-prize">{es ? 'Al llenarla' : 'When full'}: <b>{biz.prize}</b></p>
 </div>;
}

// Bobina del sticker NTAG213: espiral cuadrada con esquinas redondas que salta de vuelta en vuelta por el lado izquierdo.
const COIL = (() => {
 const L = 19, T = 19, R = 81, B = 81, p = 2.9, n = 8, yS = 44, g = 5;
 let d = '';
 for (let k = 0; k < n; k++) {
  const x0 = L + k * p, y0 = T + k * p, x1 = R - k * p, y1 = B - k * p, r = Math.max(1.6, 7 - k * .7);
  d += `${k ? 'L' : 'M'}${x0} ${yS}L${x0} ${y0 + r}Q${x0} ${y0} ${x0 + r} ${y0}L${x1 - r} ${y0}Q${x1} ${y0} ${x1} ${y0 + r}L${x1} ${y1 - r}Q${x1} ${y1} ${x1 - r} ${y1}L${x0 + r} ${y1}Q${x0} ${y1} ${x0} ${y1 - r}L${x0} ${yS + g}`;
  if (k < n - 1) d += `L${x0 + p} ${yS}`;
 }
 return { d, inner: L + (n - 1) * p, yS, g };
})();
export function NfcSticker({ className }: { className?: string }) {
 const { d, inner, yS, g } = COIL;
 return <svg className={`nfc-sticker${className ? ` ${className}` : ''}`} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
  <circle cx="50" cy="50" r="49" className="nfc-pet"/>
  <path d={d} className="nfc-coil-under"/>
  <path d={d} className="nfc-coil"/>
  <path d={`M${inner} ${yS + g + 1.6}L13 ${yS + g + 1.6}`} className="nfc-bridge"/>
  <path d={`M20 ${yS}L13.5 ${yS}`} className="nfc-coil"/>
  <rect x="8.6" y={yS - 3.4} width="6.4" height="10.8" rx=".8" className="nfc-die"/>
  <path d="M17 13 C30 5 52 3 68 9" className="nfc-sheen"/>
  <circle cx="50" cy="50" r="48.6" className="nfc-edge"/>
 </svg>;
}

export function StampPage({ lang }: { lang: Lang }) {
 const es = lang === 'es';
 const biz = useMemo(() => bizFrom(location.search), []);
 const key = `sello:${slug(biz.name)}`;
 const first = visit(key, biz.goal);
 const [card, setCard] = useState(first.card);
 const [status, setStatus] = useState(first.status);
 const [confirm, setConfirm] = useState(false);
 const [pin, setPin] = useState('');
 const [pinErr, setPinErr] = useState(false);
 const demo = new URLSearchParams(location.search).has('demo');
 useEffect(() => { document.title = `${biz.name} · ${es ? 'tus sellos' : 'your stamps'}`; }, [biz.name, es]);
 const left = biz.goal - card.stamps;

 async function redeem() {
  if (biz.pin && await pinHash(biz.name, pin) !== biz.pin) { setPinErr(true); return; }
  const c = { ...card, stamps: 0, rewards: card.rewards + 1 }; write(key, c); setCard(c); setStatus('today'); setConfirm(false); setPin(''); setPinErr(false);
 }
 function another() { // sólo en la demo del portafolio: simula la visita de otro día
  if (card.stamps >= biz.goal) return;
  const c = { ...card, stamps: card.stamps + 1, visits: card.visits + 1, last: today() }; write(key, c); setCard(c); setStatus(c.stamps >= biz.goal ? 'full' : 'new');
 }

 return <main className="st-page" style={{ ['--c' as string]: `#${biz.color}` }}>
  <CardFace biz={biz} stamps={card.stamps} fresh={status !== 'today' ? card.stamps - 1 : undefined} lang={lang} key={card.stamps}/>
  <section className="st-msg" aria-live="polite">
   {status === 'new' && <><h1>{card.visits === 1 ? (es ? `¡Bienvenido a ${biz.name}!` : `Welcome to ${biz.name}!`) : (es ? '¡Sello de hoy listo!' : 'Today’s stamp is in!')}</h1>{card.visits === 1 && <p>{es ? 'Tu primer sello ya está. Vuelve otro día y suma el siguiente.' : 'Your first stamp is in. Come back another day for the next one.'}</p>}<p>{es ? `Te ${left === 1 ? 'falta 1' : `faltan ${left}`} para: ${biz.prize}.` : `${left} more for: ${biz.prize}.`}</p></>}
   {status === 'today' && <><h1>{card.stamps ? (es ? 'Ya tienes el sello de hoy.' : 'You already have today’s stamp.') : (es ? 'Tarjeta canjeada.' : 'Card redeemed.')}</h1><p>{es ? 'Uno por día: vuelve pronto por el siguiente.' : 'One a day: come back soon for the next one.'}</p></>}
   {status === 'full' && !confirm && <><h1>{es ? '¡Tarjeta completa!' : 'Card complete!'}</h1><p>{es ? `Tu premio: ${biz.prize}. Enséñale esta pantalla a quien te atiende.` : `Your reward: ${biz.prize}. Show this screen to the staff.`}</p><button className="st-btn" onClick={() => setConfirm(true)}>{es ? 'Canjear premio' : 'Redeem reward'}</button></>}
   {status === 'full' && confirm && <><h1>{es ? '¿Ya te lo dieron?' : 'Did you get it?'}</h1><p>{biz.pin ? (es ? 'Quien te atiende escribe el PIN del negocio para canjearlo.' : 'The staff types the business PIN to redeem it.') : (es ? 'Que lo confirme alguien del negocio: la tarjeta vuelve a empezar.' : 'Let the staff confirm it: the card starts over.')}</p>{biz.pin && <input className="st-pin" value={pin} inputMode="numeric" maxLength={6} autoComplete="off" aria-label="PIN" placeholder="PIN" onChange={e => { setPin(e.target.value.replace(/\D/g, '')); setPinErr(false); }}/>}{pinErr && <p className="st-err">{es ? 'PIN incorrecto.' : 'Wrong PIN.'}</p>}<div className="st-row"><button className="st-btn" onClick={() => void redeem()}>{es ? 'Sí, canjeado' : 'Yes, redeemed'}</button><button className="st-btn ghost" onClick={() => setConfirm(false)}>{es ? 'Todavía no' : 'Not yet'}</button></div></>}
  </section>
  {(biz.review || biz.wa) && <nav className="st-links">
   {biz.review && <a className="st-btn ghost" href={biz.review} target="_blank" rel="noreferrer">{es ? '¿Te gustó? Deja una reseña' : 'Liked it? Leave a review'}</a>}
   {biz.wa && <a className="st-btn ghost" href={`https://wa.me/${biz.wa}`} target="_blank" rel="noreferrer">{es ? `Escribirle a ${biz.name}` : `Message ${biz.name}`}</a>}
  </nav>}
  {demo && <button className="st-demo" onClick={another} disabled={card.stamps >= biz.goal}>{es ? 'Demo: simular la visita de otro día' : 'Demo: simulate another day’s visit'}</button>}
  <footer className="st-foot">{es ? `${card.visits} ${card.visits === 1 ? 'visita' : 'visitas'}${card.rewards ? ` · ${card.rewards} ${card.rewards === 1 ? 'premio' : 'premios'}` : ''} · tus sellos viven en este celular` : `${card.visits} visit${card.visits === 1 ? '' : 's'}${card.rewards ? ` · ${card.rewards} reward${card.rewards === 1 ? '' : 's'}` : ''} · your stamps live on this phone`}<a href="/proyectos/club-nfc" data-title={es ? 'NFC para negocios' : 'NFC for businesses'}>{es ? 'Hecho por Bruno Salas' : 'Made by Bruno Salas'}</a></footer>
 </main>;
}

// Celular visto desde arriba: marco de metal, cámara perforada y la pantalla; el borde inferior lo corta la escena.
export function Phone({ children, className }: { children: ReactNode; className?: string }) {
 return <div className={`ph${className ? ` ${className}` : ''}`}><div className="ph-screen">{children}</div></div>;
}

// El gesto en pequeño sobre el armador: el celular toma vuelo, toca el sticker, vibra, salen las ondas de la bobina y cae el sello.
// Anima una vez; sin movimiento (o en pausa) queda ya en su estado final.
function Gesture({ biz, lang }: { biz: Biz; lang: Lang }) {
 const done = Math.min(3, biz.goal);
 // Al cambiar un campo (y dejar de teclear) el gesto se repite con la tarjeta ya actualizada; la primera vez corre sola.
 const [run, setRun] = useState(0);
 const first = useRef(true);
 useEffect(() => {
  if (first.current) { first.current = false; return; }
  const id = setTimeout(() => setRun(r => r + 1), 700);
  return () => clearTimeout(id);
 }, [biz.name, biz.goal, biz.color, biz.prize]);
 const es = lang === 'es', left = biz.goal - done;
 return <div className="sg" key={run}>
  <div className="sg-tag" aria-hidden="true"><i/><i/><i/><NfcSticker/></div>
  <div className="sg-hand"><Phone>
   <CardFace biz={biz} stamps={done} fresh={done - 1} lang={lang}/>
   <p className="ph-note">{es ? `Sello de hoy listo. Faltan ${left} para el premio.` : `Today’s stamp is in. ${left} more for the reward.`}</p>
  </Phone></div>
 </div>;
}
export function NfcSetup({ lang }: { lang: Lang }) {
 const es = lang === 'es';
 const [biz, setBiz] = useState<Biz>({ name: 'Café Aurora', goal: 8, prize: es ? 'Un café de la casa' : 'A free coffee', color: COLORS[0], review: '', wa: '' });
 const [copied, setCopied] = useState(false);
 const [nfc, setNfc] = useState<'idle' | 'wait' | 'ok' | 'error'>('idle');
 const [check, setCheck] = useState<'idle' | 'wait' | 'same' | 'other' | 'error'>('idle');
 const [found, setFound] = useState('');
 const [pin, setPin] = useState('');
 useEffect(() => { let alive = true; if (/^\d{4,6}$/.test(pin)) void pinHash(biz.name, pin).then(h => { if (alive) setBiz(b => b.pin === h ? b : { ...b, pin: h }); }); else setBiz(b => b.pin ? { ...b, pin: undefined } : b); return () => { alive = false; }; }, [pin, biz.name]);
 const link = bizLink(biz), bytes = linkBytes(link), chip = chipFor(bytes);
 const canWrite = typeof window !== 'undefined' && 'NDEFReader' in window;
 const set = (p: Partial<Biz>) => { setBiz(b => ({ ...b, ...p })); setCopied(false); setNfc('idle'); setCheck('idle'); };

 async function writeChip() {
  try {
   setNfc('wait');
   const Reader = (window as unknown as { NDEFReader: new () => { write: (m: unknown) => Promise<void> } }).NDEFReader;
   await new Reader().write({ records: [{ recordType: 'url', data: link }] });
   setNfc('ok');
  } catch { setNfc('error'); }
 }
 // Comprobar: lee el chip y compara su enlace con el que armaste.
 async function checkChip() {
  try {
   setCheck('wait');
   type Rec = { recordType: string; data?: DataView };
   const Reader = (window as unknown as { NDEFReader: new () => { scan: (o?: { signal?: AbortSignal }) => Promise<void>; onreading: ((e: { message: { records: Rec[] } }) => void) | null } }).NDEFReader;
   const reader = new Reader(), stop = new AbortController();
   reader.onreading = e => {
    const rec = e.message.records.find(x => x.recordType === 'url');
    const url = rec?.data ? new TextDecoder().decode(rec.data) : '';
    setFound(url); setCheck(url === link ? 'same' : 'other'); stop.abort();
   };
   await reader.scan({ signal: stop.signal });
  } catch { setCheck('error'); }
 }
 async function copy() { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(false); } }

 return <div className="st-setup">
  <form className="st-form" onSubmit={e => e.preventDefault()}>
   <label>{es ? 'Nombre del negocio' : 'Business name'}<input value={biz.name} maxLength={28} onChange={e => set({ name: e.target.value })}/></label>
   <div className="st-two">
    <label>{es ? 'Sellos para el premio' : 'Stamps for the reward'}<select value={biz.goal} onChange={e => set({ goal: Number(e.target.value) })}>{[5, 6, 8, 10].map(n => <option key={n}>{n}</option>)}</select></label>
    <label>{es ? 'Premio' : 'Reward'}<input value={biz.prize} maxLength={32} onChange={e => set({ prize: e.target.value })}/></label>
   </div>
   <fieldset><legend>{es ? 'Color' : 'Color'}</legend>{COLORS.map(c => <button type="button" key={c} aria-label={`#${c}`} aria-pressed={biz.color === c} style={{ background: `#${c}` }} onClick={() => set({ color: c })}/>)}</fieldset>
   <label>{es ? 'Enlace para reseñas (opcional)' : 'Review link (optional)'}<input value={biz.review} placeholder="https://g.page/r/…/review" onChange={e => set({ review: e.target.value.trim() })}/></label>
   <label>{es ? 'PIN para canjear el premio (opcional, 4 a 6 números)' : 'PIN to redeem the reward (optional, 4–6 digits)'}<input value={pin} inputMode="numeric" maxLength={6} autoComplete="off" placeholder="2468" onChange={e => { setPin(e.target.value.replace(/\D/g, '')); setCopied(false); setNfc('idle'); }}/></label>
   <label>{es ? 'WhatsApp del negocio (opcional)' : 'Business WhatsApp (optional)'}<input value={biz.wa} inputMode="tel" placeholder="52 81 1234 5678" onChange={e => set({ wa: e.target.value })}/></label>
  </form>
  <div className="st-out">
   <Gesture biz={biz} lang={lang}/>
   <div className="st-linkbox"><input readOnly value={link} aria-label={es ? 'Enlace del chip' : 'Chip link'} onFocus={e => e.target.select()}/><button className="st-btn" onClick={copy}>{copied ? (es ? 'Copiado' : 'Copied') : (es ? 'Copiar' : 'Copy')}</button></div>
   <p className={`st-chip${chip ? '' : ' no'}`}>{chip ? (es ? `Cabe en un chip ${chip} (${bytes} de ${chip === 'NTAG213' ? 132 : chip === 'NTAG215' ? 492 : 868} bytes).` : `Fits an ${chip} chip (${bytes} of ${chip === 'NTAG213' ? 132 : chip === 'NTAG215' ? 492 : 868} bytes).`) : (es ? `Mide ${bytes} bytes: no cabe en un chip. Acorta nombre o premio.` : `${bytes} bytes: too big for a chip. Shorten name or reward.`)}</p>
   {isLocalLink(link) && <p className="st-chip no">{es ? 'Copia local: este enlace no abriría en otro celular.' : 'Local copy: this link would not open on another phone.'}</p>}
   <div className="st-actions">
    {canWrite ? <button className="st-btn" onClick={writeChip} disabled={nfc === 'wait' || !chip}>{nfc === 'wait' ? (es ? 'Acerca el chip al celular…' : 'Hold the chip to the phone…') : (es ? 'Grabar en el chip' : 'Write to the chip')}</button>
     : <p className="st-hint">{es ? 'Grabar: Chrome en Android, o NFC Tools en iPhone.' : 'To write: Chrome on Android, or NFC Tools on iPhone.'}</p>}
    {canWrite && <button className="st-btn ghost" onClick={checkChip} disabled={check === 'wait'}>{check === 'wait' ? (es ? 'Acerca el chip para leerlo…' : 'Hold the chip to read it…') : (es ? '¿Quedó bien grabado?' : 'Was it written right?')}</button>}
    {check === 'same' && <p className="st-ok">{es ? 'El chip tiene exactamente este enlace.' : 'The chip holds exactly this link.'}</p>}
    {check === 'other' && <p className="st-err">{es ? `El chip tiene otro enlace${found ? `: ${found.slice(0, 60)}…` : ' o está vacío'}. Vuelve a grabarlo.` : `The chip holds a different link${found ? `: ${found.slice(0, 60)}…` : ' or is empty'}. Write it again.`}</p>}
    {check === 'error' && <p className="st-err">{es ? 'No se pudo leer. Prende el NFC y acerca el chip a la parte de atrás del celular.' : 'Could not read it. Turn NFC on and hold the chip to the back of the phone.'}</p>}
    {nfc === 'ok' && <p className="st-ok">{es ? 'Listo: acerca un celular al chip para probarlo.' : 'Done: tap a phone on the chip to try it.'}</p>}
    {nfc === 'error' && <p className="st-err">{es ? 'No se pudo grabar. Revisa que el NFC esté prendido y vuelve a intentarlo.' : 'Could not write it. Check NFC is on and try again.'}</p>}
    {/* Va en otra pestaña: el armador no guarda nada y el enlace sólo lleva la huella del PIN, así que al volver se perdería lo capturado */}
    <a className="st-btn ghost" href={`${link}&demo`} target="_blank" rel="noopener noreferrer">{es ? 'Abrir como cliente' : 'Open as a customer'}<ArrowUpRight size={16} aria-hidden="true"/><span className="sr-only">{es ? '(se abre en otra pestaña)' : '(opens in a new tab)'}</span></a>
   </div>
   <div className="st-print"><Qr text={link} label={es ? 'QR del enlace' : 'Link QR code'}/><p>{es ? 'El mismo enlace en QR, para los celulares sin NFC. Imprímelo junto al chip.' : 'The same link as a QR, for phones without NFC. Print it next to the chip.'}</p></div>
  </div>
 </div>;
}