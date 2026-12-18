import { useEffect, useState } from 'react';

// Portada por zonas: cada gesto de la rueda (o flecha/Av Pág) lleva a la zona siguiente con una animación.
// Si una zona es más alta que la pantalla, primero se recorre por dentro y luego se pasa a la siguiente.
// Sólo en escritorio con ratón y sin «reducir movimiento»; en celular el scroll sigue normal.
const TOP = 74;
const still = () => document.documentElement.dataset.motion === 'paused' || matchMedia('(prefers-reduced-motion: reduce)').matches;
export const zoneList = () => [...document.querySelectorAll<HTMLElement>('main [data-zone]')];

let gliding: Promise<void> | null = null;
export function glide(y: number): Promise<void> {
 const max = document.documentElement.scrollHeight - innerHeight;
 const to = Math.max(0, Math.min(max, Math.round(y)));
 if (still()) { scrollTo({ top: to, behavior: 'instant' }); return Promise.resolve(); }
 const from = scrollY, dist = to - from, start = performance.now(), ms = Math.min(625, 255 + Math.abs(dist) * .24);
 if(Math.abs(dist)>40) window.dispatchEvent(new CustomEvent('portfolio-step',{detail:dist}));
 gliding = new Promise(done => {
  const step = (now: number) => {
   const t = Math.min(1, (now - start) / ms), e = (1 - Math.cos(Math.PI * t)) / 2;
   scrollTo({ top: from + dist * e, behavior: 'instant' });
   if (t < 1) requestAnimationFrame(step); else done();
  };
  requestAnimationFrame(step);
 });
 return gliding;
}
export const glideTo = (el: Element | null) => el && glide(el.getBoundingClientRect().top + scrollY - TOP);

function currentIndex(zs: HTMLElement[]) {
 let c = 0;
 zs.forEach((z, i) => { if (z.getBoundingClientRect().top <= TOP + innerHeight * .35) c = i; });
 return c;
}

async function step(dir: 1 | -1) {
 const zs = zoneList(); if (!zs.length) return;
 const i = currentIndex(zs), r = zs[i].getBoundingClientRect(), view = innerHeight - TOP;
 // Una zona puede contener otras (Game dev): termina donde empieza la siguiente, no en su borde.
 const end = (n: number) => Math.min(zs[n].getBoundingClientRect().bottom, zs[n + 1]?.getBoundingClientRect().top ?? Infinity);
 let target: number | null = null;
 if (dir > 0) {
  const rest = end(i) - innerHeight;
  if (rest > 8) target = scrollY + Math.min(rest, view * .85);
  else if (zs[i + 1]) target = zs[i + 1].getBoundingClientRect().top + scrollY - TOP;
  else target = document.documentElement.scrollHeight;
 } else {
  const over = TOP - r.top;
  if (over > 8) target = scrollY - Math.min(over, view * .85);
  else if (zs[i - 1]) { const p = zs[i - 1].getBoundingClientRect(); target = scrollY + Math.max(p.top - TOP, end(i - 1) - innerHeight); }
  else target = 0;
 }
 if (Math.abs(target - scrollY) > 2) await glide(target);
}

export function usePaging(on: boolean, key: string) {
 const [desktop,setDesktop] = useState(false);
 const paged = on && desktop;
 useEffect(() => {
  const query = matchMedia('(min-width: 981px) and (min-height: 600px) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const update = () => setDesktop(query.matches);
  update();
  query.addEventListener('change',update);
  return () => query.removeEventListener('change',update);
 }, []);

 useEffect(() => {
  if (!paged) return;
  const root = document.documentElement;
  root.classList.add('paged');
  let busy = false, cooldown = false, last = 0;
  const run = async (dir: 1 | -1) => { busy = true; await step(dir); cooldown = true; busy = false; };
  const onWheel = (e: WheelEvent) => {
   const now = performance.now(), gap = now - last; last = now;
   if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
   if ((e.target as Element).closest?.('.dw-tablewrap,textarea,select,dialog,[data-free-wheel]')) return;
   e.preventDefault();
   if (busy) return;
   if (cooldown && gap < 150) return; // inercia del trackpad: se espera a que el gesto termine
   cooldown = false;
   if (Math.abs(e.deltaY) >= 3) void run(e.deltaY > 0 ? 1 : -1);
  };
  const onKey = (e: KeyboardEvent) => {
   if (e.altKey || e.ctrlKey || e.metaKey) return;
   const t = e.target as Element;
   if (t.closest?.('input,textarea,select,[role=slider],[contenteditable],dialog')) return;
   const down = e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey);
   const up = e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey);
   if (!down && !up) return;
   if (e.key === ' ' && t.closest?.('button,a,summary')) return;
   e.preventDefault(); if (!busy) void run(down ? 1 : -1);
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
