import { useEffect, useState } from 'react';

// Portada por zonas: cada muesca de la rueda (o flecha/Av Pág) lleva a la zona siguiente con una animación;
// varias seguidas se suman y el viaje se acelera hasta la parada que tocan.
// Si una zona es más alta que la pantalla, primero se recorre por dentro y luego se pasa a la siguiente.
// Sólo en escritorio con ratón y sin «reducir movimiento»; en celular el scroll sigue normal.
const TOP = 74;
const still = () => document.documentElement.dataset.motion === 'paused' || matchMedia('(prefers-reduced-motion: reduce)').matches;
export const zoneList = () => [...document.querySelectorAll<HTMLElement>('main [data-zone]')];

// El viaje es un resorte con amortiguamiento crítico: si llega otra muesca a medio camino, el destino se
// alarga y la velocidad se conserva, así varias muescas seguidas aceleran sin saltos ni frenazos.
const W = 13; // rigidez: una parada tarda ~0,5 s en verse llegada, como el paso anterior
let target = 0, pos = 0, vel = 0, frame = 0, lastSet = 0;
let waiting: (() => void)[] = [];
const maxY = () => document.documentElement.scrollHeight - innerHeight;
const settle = () => { frame = 0; const w = waiting; waiting = []; w.forEach(f => f()); };
function tick(prev: number) {
 frame = requestAnimationFrame(now => {
  // Si otra cosa movió la página (barra, teclado del sistema), se suelta el control.
  if (Math.abs(scrollY - lastSet) > 3) { vel = 0; settle(); return; }
  let dt = Math.min(.05, (now - prev) / 1000);
  while (dt > 0) { const h = Math.min(dt, 1 / 120); vel += (W * W * (target - pos) - 2 * W * vel) * h; pos += vel * h; dt -= h; }
  if (Math.abs(target - pos) < .5 && Math.abs(vel) < 8) { pos = target; scrollTo({ top: pos, behavior: 'instant' }); lastSet = scrollY; settle(); return; }
  scrollTo({ top: pos, behavior: 'instant' }); lastSet = scrollY;
  tick(now);
 });
}
export const moving = () => frame !== 0;
export const heading = () => (frame ? target : scrollY);
let chimed = 0;
export function glide(y: number): Promise<void> {
 const to = Math.max(0, Math.min(maxY(), Math.round(y)));
 if (still()) { scrollTo({ top: to, behavior: 'instant' }); return Promise.resolve(); }
 const dist = to - heading(), now = performance.now();
 // Un solo tono por ráfaga corta: con muescas seguidas no se encima el sonido.
 if (Math.abs(dist) > 40 && now - chimed > 90) { chimed = now; window.dispatchEvent(new CustomEvent('portfolio-step', { detail: dist })); }
 if (!frame) { pos = scrollY; vel = 0; lastSet = scrollY; }
 target = to;
 const done = new Promise<void>(r => waiting.push(r));
 if (!frame) tick(now);
 return done;
}
export const glideTo = (el: Element | null) => el && glide(el.getBoundingClientRect().top + scrollY - TOP);

function currentIndex(zs: HTMLElement[]) {
 let c = 0;
 zs.forEach((z, i) => { if (z.getBoundingClientRect().top <= TOP + innerHeight * .35) c = i; });
 return c;
}

// Siguiente parada contando desde «y» (el destino en curso, no donde va la animación): así cada muesca suma una.
function stopFrom(y: number, dir: 1 | -1): number {
 const zs = zoneList(); if (!zs.length) return y;
 const top = zs.map(z => z.getBoundingClientRect().top + scrollY), bottom = zs.map(z => z.getBoundingClientRect().bottom + scrollY);
 const view = innerHeight - TOP;
 let i = 0; top.forEach((t, n) => { if (t - y <= TOP + innerHeight * .35) i = n; });
 // Una zona puede contener otras (Game dev): termina donde empieza la siguiente, no en su borde.
 const end = (n: number) => Math.min(bottom[n], top[n + 1] ?? Infinity);
 if (dir > 0) {
  const rest = end(i) - y - innerHeight;
  if (rest > 8) return y + Math.min(rest, view * .85);
  return top[i + 1] !== undefined ? top[i + 1] - TOP : maxY();
 }
 const over = TOP - (top[i] - y);
 if (over > 8) return y - Math.min(over, view * .85);
 return i > 0 ? Math.max(top[i - 1] - TOP, end(i - 1) - innerHeight) : 0;
}

function step(dir: 1 | -1) {
 const from = heading(), to = Math.max(0, Math.min(maxY(), stopFrom(from, dir)));
 // Tope de adelanto: muchas muescas de golpe llegan rápido, pero sin saltarse media página de una vez.
 const lejos = (innerHeight - TOP) * 6;
 const final = dir > 0 ? Math.min(to, scrollY + lejos) : Math.max(to, scrollY - lejos);
 if (Math.abs(final - from) > 2) void glide(final);
}

export function usePaging(on: boolean, key: string) {
 const [query] = useState(() => matchMedia('(min-width: 981px) and (min-height: 600px) and (pointer: fine) and (prefers-reduced-motion: no-preference)'));
 const [desktop,setDesktop] = useState(query.matches);
 const paged = on && desktop;
 useEffect(() => {
  const update = () => setDesktop(query.matches);
  update();
  query.addEventListener('change',update);
  return () => query.removeEventListener('change',update);
 }, [query]);

 useEffect(() => {
  if (!paged) return;
  const root = document.documentElement;
  root.classList.add('paged');
  // Rueda de ratón: cada muesca llega como un evento grande y del mismo tamaño, y cada una cuenta.
  // Trackpad: muchos eventos chicos o que van cambiando; un gesto entero (hasta 150 ms de calma) vale una parada.
  let last = 0, prevAbs = 0;
  const onWheel = (e: WheelEvent) => {
   const now = performance.now(), gap = now - last; last = now;
   if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
   if ((e.target as Element).closest?.('.dw-tablewrap,textarea,select,dialog,[data-free-wheel]')) return;
   e.preventDefault();
   const abs = Math.abs(e.deltaY), parejo = Math.abs(abs - prevAbs) < 1; prevAbs = abs;
   const muesca = e.deltaMode !== 0 || (abs >= 50 && (parejo || gap > 90));
   if (abs < 3 || !(muesca || gap > 150)) return;
   step(e.deltaY > 0 ? 1 : -1);
  };
  const onKey = (e: KeyboardEvent) => {
   if (e.altKey || e.ctrlKey || e.metaKey) return;
   const t = e.target as Element;
   if (t.closest?.('input,textarea,select,[role=slider],[contenteditable],dialog')) return;
   const down = e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey);
   const up = e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey);
   if (!down && !up) return;
   if (e.key === ' ' && t.closest?.('button,a,summary')) return;
   e.preventDefault(); step(down ? 1 : -1);
  };
  addEventListener('wheel', onWheel, { passive: false }); addEventListener('keydown', onKey);
  return () => { root.classList.remove('paged'); removeEventListener('wheel', onWheel); removeEventListener('keydown', onKey); };
 }, [paged, key]);

 // La zona que ocupa la pantalla queda marcada con `zone-in`; las pruebas la leen para saber dónde va.
 useEffect(() => {
  if (!paged) return;
  let frame = 0, prev = -1;
  const read = () => {
   frame = 0;
   const zs = zoneList(), i = currentIndex(zs);
   if (i === prev) return;
   prev = i;
   zs.forEach((z, n) => z.classList.toggle('zone-in', n === i));
  };
  const onScroll = () => { if (!frame) frame = requestAnimationFrame(read); };
  const t = setTimeout(read, 50);
  addEventListener('scroll', onScroll, { passive: true });
  return () => { clearTimeout(t); removeEventListener('scroll', onScroll); cancelAnimationFrame(frame); zoneList().forEach(z => z.classList.remove('zone-in')); };
 }, [paged, key]);
}
