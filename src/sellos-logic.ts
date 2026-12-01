// Sellito: reglas del sello, datos de ejemplo y cuentas del panel del dueño, sin interfaz.
// No importa nada del proyecto para que las pruebas con node lo carguen solo.
export const SCHEMA = 1;
export const STORE_KEY = 'sellito:v1';
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const CODE_STEP = 30_000; // el código del cajero cambia cada 30 s
// Sin tope bajo: separar «nuevo» de «volvió» necesita la primera visita de cada cliente.
export const EV_CAP = 2500;
export const MAX_FAILS = 3;
export const LOCK_MS = 60_000;
export const WINDOWS = [2, 4, 6, 12, 24];
export const GOALS = [6, 12] as const;
// Opciones de color de la tarjeta: la tinta se calcula sola para que siempre se lea.
export const SWATCHES = ['7a4a2a', 'e3a26f', 'd98b95', '8fae8b', '8a3a45', '4f6d8a'];

export type Config = { name: string; color: string; goal: number; prize: string; windowH: number };
export const DEFAULT_CONFIG: Config = { name: 'El Cerro', color: '7a4a2a', goal: 8, prize: 'Postre de la casa', windowH: 6 };

export type Customer = { id: string; name: string; stamps: number; goal: number; lastAt: number | null; visits: number; filled: number; rewards: number; since: number; asked: boolean };
export type Reason = 'ventana' | 'codigo' | 'bloqueo' | 'llena' | 'pedido';
export type Ev = { id: string; at: number; kind: 'sello' | 'rechazo' | 'llena' | 'canje-pedido' | 'canje'; cust: string; name: string; n?: number; full?: boolean; why?: Reason };
export type Store = { v: 1; seedAt: number; offset: number; config: Config; customers: Customer[]; events: Ev[]; fails: number[]; seq: number; selected: string };
export type Verdict = { ok: true } | { ok: false; why: Reason; waitMs?: number };

// ---------- Configuración y color ----------
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
export const cleanHex = (s: unknown) => { const h = String(s ?? '').replace(/[^0-9a-f]/gi, '').toLowerCase(); return h.length === 6 ? h : ''; };

export function normalizeConfig(raw?: Partial<Config> | null): Config {
 const r = raw ?? {};
 const goal = Math.round(Number(r.goal));
 const w = Number(r.windowH);
 return {
  name: String(r.name ?? '').trim().slice(0, 28) || DEFAULT_CONFIG.name,
  color: cleanHex(r.color) || DEFAULT_CONFIG.color,
  goal: Number.isFinite(goal) ? clamp(goal, GOALS[0], GOALS[1]) : DEFAULT_CONFIG.goal,
  prize: String(r.prize ?? '').trim().slice(0, 32) || DEFAULT_CONFIG.prize,
  windowH: WINDOWS.includes(w) ? w : DEFAULT_CONFIG.windowH,
 };
}

const lin = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export const luminance = (hex: string) => { const n = parseInt(hex, 16); return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
export const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// Tinta del texto sobre el color de la tarjeta: la crema de la marca si alcanza AA; si no, negro o blanco.
export function inkFor(bg: string) {
 for (const ink of ['f6ebdd', '120b09', 'ffffff', '000000']) if (contrast(bg, ink) >= 4.5) return ink;
 return contrast(bg, 'ffffff') >= contrast(bg, '000000') ? 'ffffff' : '000000';
}

// Columnas de la rejilla de sellos para que ninguna fila quede coja.
export const stampCols = (goal: number) => goal <= 6 ? 3 : goal <= 8 ? 4 : goal <= 10 ? 5 : 6;
export const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'N';

// ---------- Código rotativo del cajero ----------
function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export const stepOf = (now: number) => Math.floor(now / CODE_STEP);
export const codeAt = (secret: string, step: number) => String(hash(`${secret}|${step}`) % 10000).padStart(4, '0');
export const currentCode = (secret: string, now: number) => codeAt(secret, stepOf(now));
// Se acepta también el código anterior: da tiempo de teclearlo si cambió justo al escribir.
export const codeOk = (secret: string, input: string, now: number) => /^\d{4}$/.test(input) && (input === codeAt(secret, stepOf(now)) || input === codeAt(secret, stepOf(now) - 1));
export const codeLeftMs = (now: number) => CODE_STEP - (now % CODE_STEP);

// ---------- Reglas de un sello ----------
export const recentFails = (fails: number[], now: number) => fails.filter(t => now - t < LOCK_MS && t <= now);
export const lockLeftMs = (fails: number[], now: number) => { const r = recentFails(fails, now); return r.length >= MAX_FAILS ? Math.min(...r) + LOCK_MS - now : 0; };

export function canStamp(c: Customer, now: number, cfg: Config): Verdict {
 if (c.stamps >= c.goal) return { ok: false, why: c.asked ? 'pedido' : 'llena' };
 if (c.lastAt !== null && now - c.lastAt < cfg.windowH * HOUR) return { ok: false, why: 'ventana', waitMs: c.lastAt + cfg.windowH * HOUR - now };
 return { ok: true };
}

export function newStore(realNow: number): Store {
 const seed = seedHistory(realNow);
 return { v: SCHEMA, seedAt: realNow, offset: 0, config: { ...DEFAULT_CONFIG }, customers: seed.customers, events: seed.events, fails: [], seq: 0, selected: seed.customers[0].id };
}

// Lo guardado en el navegador puede venir de otra versión o estar roto: en ese caso se arranca de cero.
export function parseStore(raw: string | null, realNow: number): Store {
 try {
  const s = JSON.parse(raw ?? '');
  const okC = (c: Customer) => c && typeof c.id === 'string' && typeof c.stamps === 'number' && typeof c.goal === 'number' && typeof c.visits === 'number';
  const okE = (e: Ev) => e && typeof e.id === 'string' && typeof e.at === 'number' && typeof e.kind === 'string';
  if (s?.v === SCHEMA && Array.isArray(s.customers) && s.customers.length && s.customers.every(okC) && Array.isArray(s.events) && s.events.every(okE) && Number.isFinite(s.seedAt) && Number.isFinite(s.offset)) {
   const customers: Customer[] = s.customers;
   return { v: SCHEMA, seedAt: s.seedAt, offset: Math.max(0, s.offset), config: normalizeConfig(s.config), customers, events: s.events.slice(-EV_CAP), fails: Array.isArray(s.fails) ? s.fails.filter((t: unknown) => typeof t === 'number') : [], seq: Number(s.seq) || 0, selected: customers.some(c => c.id === s.selected) ? s.selected : customers[0].id };
  }
 } catch { /* sin datos o ilegibles */ }
 return newStore(realNow);
}

const withEvent = (s: Store, e: Omit<Ev, 'id'>): Store => ({ ...s, seq: s.seq + 1, events: [...s.events, { ...e, id: `e${s.seq + 1}` }].slice(-EV_CAP) });
const put = (s: Store, c: Customer): Store => ({ ...s, customers: s.customers.map(x => x.id === c.id ? c : x) });
const find = (s: Store, id: string) => s.customers.find(c => c.id === id);

// El cliente acerca el celular: si ya hay sello reciente o la tarjeta está llena ni siquiera se le pide el código.
export function tapChip(s: Store, id: string, now: number): { store: Store; verdict: Verdict } {
 const c = find(s, id);
 if (!c) return { store: s, verdict: { ok: false, why: 'llena' } };
 const verdict = canStamp(c, now, s.config);
 if (verdict.ok) return { store: s, verdict };
 return { store: withEvent(s, { at: now, kind: 'rechazo', cust: c.id, name: c.name, why: verdict.why }), verdict };
}

export type CodeResult = { result: 'ok' | Reason; store: Store; left?: number; waitMs?: number };
export function enterCode(s: Store, id: string, input: string, now: number): CodeResult {
 const c = find(s, id);
 if (!c) return { result: 'llena', store: s };
 const lock = lockLeftMs(s.fails, now);
 const reject = (why: Reason, fails = s.fails) => withEvent({ ...s, fails }, { at: now, kind: 'rechazo', cust: c.id, name: c.name, why });
 if (lock > 0) return { result: 'bloqueo', store: reject('bloqueo'), waitMs: lock };
 const v = canStamp(c, now, s.config);
 if (!v.ok) return { result: v.why, store: reject(v.why), waitMs: v.waitMs };
 if (!codeOk(s.config.name, input, now)) {
  const fails = [...recentFails(s.fails, now), now];
  return { result: 'codigo', store: reject('codigo', fails), left: Math.max(0, MAX_FAILS - fails.length) };
 }
 const n = c.stamps + 1, full = n >= c.goal;
 const next: Customer = { ...c, stamps: n, lastAt: now, visits: c.visits + 1, filled: c.filled + (full ? 1 : 0) };
 return { result: 'ok', store: withEvent({ ...put(s, next), fails: [] }, { at: now, kind: 'sello', cust: c.id, name: c.name, n, full }) };
}

// Canje: el cliente lo pide con la tarjeta llena y el cajero lo confirma; recién entonces empieza una tarjeta nueva.
export function requestRedeem(s: Store, id: string, now: number): Store {
 const c = find(s, id);
 if (!c || c.stamps < c.goal || c.asked) return s;
 return withEvent(put(s, { ...c, asked: true }), { at: now, kind: 'canje-pedido', cust: c.id, name: c.name });
}
export function confirmRedeem(s: Store, id: string, now: number): Store {
 const c = find(s, id);
 if (!c || c.stamps < c.goal || !c.asked) return s;
 return withEvent(put(s, { ...c, stamps: 0, goal: s.config.goal, asked: false, rewards: c.rewards + 1 }), { at: now, kind: 'canje', cust: c.id, name: c.name });
}

// Guardar la configuración: las tarjetas en curso toman la meta nueva; las que ya estaban llenas no cambian.
export function applyConfig(s: Store, raw: Partial<Config>, now: number): Store {
 const config = normalizeConfig(raw);
 let out: Store = { ...s, config };
 for (const c of s.customers) {
  if (c.stamps >= c.goal) continue;
  const stamps = Math.min(c.stamps, config.goal), full = stamps >= config.goal;
  out = put(out, { ...c, goal: config.goal, stamps, filled: c.filled + (full ? 1 : 0) });
  if (full) out = withEvent(out, { at: now, kind: 'llena', cust: c.id, name: c.name });
 }
 return out;
}

const FIRST = ['Ana', 'Beto', 'Carla', 'Dani', 'Elena', 'Fer', 'Gael', 'Hugo', 'Inés', 'Joel', 'Karla', 'Luis', 'Maru', 'Nico', 'Omar', 'Paola', 'Rafa', 'Sofía', 'Tomás', 'Valeria', 'Ximena', 'Yair', 'Zoe', 'Rocío'];
export function addCustomer(s: Store, now: number): Store {
 const id = `n${s.seq + 1}`;
 const c: Customer = { id, name: FIRST[(s.customers.length + 3) % FIRST.length], stamps: 0, goal: s.config.goal, lastAt: null, visits: 0, filled: 0, rewards: 0, since: now, asked: false };
 return { ...s, seq: s.seq + 1, customers: [...s.customers, c], selected: id };
}

// ---------- Fechas ----------
export const startOfDay = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const shiftDays = (ms: number, n: number) => { const d = new Date(ms); d.setDate(d.getDate() + n); return d.getTime(); };
// Cuántos días atrás cae un momento respecto a «hoy» (0 = hoy). Se redondea por si el día mide 23 o 25 h.
export const daysAgo = (at: number, now: number) => Math.round((startOfDay(now) - startOfDay(at)) / DAY);

// ---------- Datos de ejemplo ----------
function mulberry32(a: number) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// Un restaurante: pico a la hora de la comida y otro más chico en la cena.
const HOUR_W: [number, number][] = [[8, 3], [9, 5], [10, 3], [11, 3], [12, 6], [13, 12], [14, 16], [15, 10], [16, 4], [17, 4], [18, 6], [19, 8], [20, 11], [21, 7], [22, 2]];
const DOW_W = [0.85, 0.6, 0.7, 0.75, 0.8, 1, 0.95]; // domingo a sábado
const SURN = 'ABCDEFGHJLMPRSTV';

export function seedHistory(at: number): { events: Ev[]; customers: Customer[] } {
 const rand = mulberry32(20261116);
 const events: Ev[] = [];
 let n = 0;
 const push = (e: Omit<Ev, 'id'>) => { if (e.at <= at) events.push({ ...e, id: `s${n++}` }); };
 const today0 = startOfDay(at);
 const hourPick = () => { const total = HOUR_W.reduce((a, [, w]) => a + w, 0); let r = rand() * total; for (const [h, w] of HOUR_W) { r -= w; if (r <= 0) return h; } return 14; };
 const stamp = (day: number, h: number, m: number) => startOfDay(day) + h * HOUR + m * 60_000;
 const GOAL = DEFAULT_CONFIG.goal;

 for (let i = 0; i < 70; i++) {
  const id = `r${i}`, name = `${FIRST[i % FIRST.length]} ${SURN[(i * 7) % SURN.length]}.`;
  let day = shiftDays(today0, -(Math.floor(rand() ** 1.2 * 82) + 1));
  const gap = 4 + Math.floor(rand() * 10);
  let stamps = 0;
  while (day <= today0) {
   const dow = new Date(day).getDay();
   if (rand() > DOW_W[dow]) { day = shiftDays(day, 1); continue; }
   const t = stamp(day, hourPick(), Math.floor(rand() * 60));
   if (stamps >= GOAL) { push({ at: t, kind: 'canje-pedido', cust: id, name }); push({ at: t + (4 + Math.floor(rand() * 6)) * 60_000, kind: 'canje', cust: id, name }); stamps = 0; }
   else { stamps++; push({ at: t, kind: 'sello', cust: id, name, n: stamps, full: stamps >= GOAL }); }
   day = shiftDays(day, gap - 1 + Math.floor(rand() * 3));
  }
 }
 // Rechazos de las últimas cuatro semanas: sellos pedidos de más y códigos mal tecleados.
 for (let i = 0; i < 12; i++) {
  const r = rand(), why: Reason = r < 0.55 ? 'ventana' : r < 0.9 ? 'codigo' : 'llena', k = Math.floor(rand() * 70);
  push({ at: stamp(shiftDays(today0, -Math.floor(rand() * 28)), hourPick(), Math.floor(rand() * 60)), kind: 'rechazo', cust: `r${k}`, name: `${FIRST[k % FIRST.length]} ${SURN[(k * 7) % SURN.length]}.`, why });
 }
 // Dos clientes que se pueden usar en la demo: Mariana a dos sellos del premio y Diego con la tarjeta llena.
 const script = (id: string, name: string, ago: number[], h: number, m: number): Customer => {
  let last = 0;
  ago.forEach((a, i) => { last = stamp(shiftDays(today0, -a), h, m + i); push({ at: last, kind: 'sello', cust: id, name, n: i + 1, full: i + 1 >= GOAL }); });
  return { id, name, stamps: ago.length, goal: GOAL, lastAt: last, visits: ago.length, filled: ago.length >= GOAL ? 1 : 0, rewards: 0, since: stamp(shiftDays(today0, -ago[0]), h, m), asked: false };
 };
 const customers = [script('mariana', 'Mariana', [38, 31, 24, 17, 10, 3], 14, 12), script('diego', 'Diego', [58, 51, 44, 37, 30, 23, 16, 9], 20, 5)];
 events.sort((a, b) => a.at - b.at);
 return { events, customers };
}

// ---------- Cuentas del panel ----------
export const isVisit = (e: Ev) => e.kind === 'sello' || e.kind === 'canje';

export function visitsByDay(evs: Ev[], now: number, days = 28) {
 const t0 = startOfDay(now);
 const out = Array.from({ length: days }, (_, i) => ({ t: shiftDays(t0, i - (days - 1)), n: 0 }));
 for (const e of evs) { if (!isVisit(e)) continue; const a = daysAgo(e.at, now); if (a >= 0 && a < days) out[days - 1 - a].n++; }
 return out;
}

function firstVisits(evs: Ev[]) { const m = new Map<string, number>(); for (const e of evs) if (isVisit(e)) { const p = m.get(e.cust); if (p === undefined || e.at < p) m.set(e.cust, e.at); } return m; }

// Por semana: clientes que vinieron por primera vez (nuevos) y los que ya conocían el lugar (volvieron).
export function weekly(evs: Ev[], now: number, weeks = 4) {
 const days = weeks * 7, first = firstVisits(evs);
 const sets = Array.from({ length: weeks }, () => ({ nuevos: new Set<string>(), volvieron: new Set<string>() }));
 const t0 = startOfDay(now);
 for (const e of evs) {
  if (!isVisit(e)) continue;
  const a = daysAgo(e.at, now); if (a < 0 || a >= days) continue;
  const w = Math.floor((days - 1 - a) / 7), fa = daysAgo(first.get(e.cust) ?? e.at, now);
  (fa < days && Math.floor((days - 1 - fa) / 7) === w ? sets[w].nuevos : sets[w].volvieron).add(e.cust);
 }
 return sets.map((s, w) => ({ from: shiftDays(t0, -(days - 1) + w * 7), to: shiftDays(t0, -(days - 1) + w * 7 + 6), nuevos: s.nuevos.size, volvieron: s.volvieron.size }));
}

// Clientes distintos de la ventana: sin contar dos veces al que vino varias semanas.
export function customersIn(evs: Ev[], now: number, days = 28) {
 const first = firstVisits(evs), seen = new Set<string>();
 let nuevos = 0, volvieron = 0;
 for (const e of evs) {
  if (!isVisit(e)) continue;
  const a = daysAgo(e.at, now); if (a < 0 || a >= days || seen.has(e.cust)) continue;
  seen.add(e.cust);
  if (daysAgo(first.get(e.cust) ?? e.at, now) < days) nuevos++; else volvieron++;
 }
 return { nuevos, volvieron, total: nuevos + volvieron };
}

export function hoursHist(evs: Ev[], now: number, days = 28) {
 const h = Array<number>(24).fill(0);
 for (const e of evs) { if (!isVisit(e)) continue; const a = daysAgo(e.at, now); if (a >= 0 && a < days) h[new Date(e.at).getHours()]++; }
 return h;
}
export function peakHour(h: number[]) {
 const total = h.reduce((a, b) => a + b, 0);
 let p = 0; h.forEach((v, i) => { if (v > h[p]) p = i; });
 return { hour: p, count: h[p], share: total ? h[p] / total : 0 };
}

export function cardStats(evs: Ev[]) {
 let filled = 0, delivered = 0, asked = 0;
 for (const e of evs) {
  if (e.kind === 'llena' || (e.kind === 'sello' && e.full)) filled++;
  else if (e.kind === 'canje') delivered++;
  else if (e.kind === 'canje-pedido') asked++;
 }
 return { filled, delivered, pending: Math.max(0, filled - delivered), waiting: Math.max(0, asked - delivered) };
}

export function rejectsIn(evs: Ev[], now: number, days = 28) {
 const out: Record<Reason, number> = { ventana: 0, codigo: 0, bloqueo: 0, llena: 0, pedido: 0 };
 for (const e of evs) if (e.kind === 'rechazo' && e.why) { const a = daysAgo(e.at, now); if (a >= 0 && a < days) out[e.why]++; }
 return out;
}
