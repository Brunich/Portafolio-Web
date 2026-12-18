// Planta: cruza el reporte de producción, el de calidad y el de paros de un turno;
// marca lo que no cuadra y calcula el OEE de cada línea (disponibilidad × rendimiento × calidad).
export type Grid = { headers: string[]; rows: string[][] };
export type FileKind = 'prod' | 'qual' | 'stops';
import { parseDate } from './dates.ts';
import { parseCsv } from './csv.ts';

export type Field = 'fecha' | 'turno' | 'linea' | 'lote' | 'plan' | 'prod' | 'prog' | 'ciclo' | 'rev' | 'rej' | 'defecto' | 'min' | 'causa';

const fold = (s: string) => s.toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
const SYN: Record<Field, string[]> = {
 fecha: ['fecha', 'dia', 'date'], turno: ['turno', 'shift'], linea: ['linea', 'line'], lote: ['lote', 'batch', 'lot'],
 plan: ['plan', 'meta', 'objetivo', 'target'], prod: ['producidas', 'produccion', 'produced', 'real', 'fabricadas'],
 prog: ['programad', 'scheduled', 'disponible'], ciclo: ['ciclo', 'cycle'],
 rev: ['revisadas', 'inspeccionadas', 'inspected', 'revision'], rej: ['rechaz', 'defectuosas', 'scrap', 'rejected'],
 defecto: ['defecto', 'defect'], min: ['minutos', 'duracion', 'minutes', 'min'], causa: ['causa', 'motivo', 'razon', 'reason'],
};
export const NEEDS: Record<FileKind, Field[]> = {
 prod: ['fecha', 'turno', 'linea', 'lote', 'plan', 'prod', 'prog', 'ciclo'],
 qual: ['fecha', 'turno', 'linea', 'lote', 'rev', 'rej'],
 stops: ['fecha', 'turno', 'linea', 'min', 'causa'],
};
const OPTIONAL: Partial<Record<FileKind, Field[]>> = { qual: ['defecto'] };
export const fieldsOf = (kind: FileKind): Field[] => [...NEEDS[kind], ...(OPTIONAL[kind] ?? [])];

// Qué columna del archivo corresponde a cada dato (por nombre, sin importar acentos ni mayúsculas).
// Lo que el supervisor eligió a mano (`over`) manda sobre lo que se adivina por el nombre.
export type ColumnMap = Partial<Record<Field, number>>;
export function mapColumns(kind: FileKind, headers: string[], over: ColumnMap = {}) {
 const h = headers.map(fold), map: ColumnMap = {}, used = new Set<number>();
 for (const [f, i] of Object.entries(over) as [Field, number][]) if (i >= 0 && i < headers.length && !used.has(i)) { map[f] = i; used.add(i); }
 for (const f of [...NEEDS[kind], ...(OPTIONAL[kind] ?? [])]) {
  if (map[f] !== undefined) continue;
  const exact = h.findIndex((x,j) => !used.has(j) && SYN[f].includes(x));
  const i = exact >= 0 ? exact : h.findIndex((x, j) => !used.has(j) && SYN[f].some(s => x.includes(s)));
  if (i >= 0) { map[f] = i; used.add(i); }
 }
 return { map, missing: NEEDS[kind].filter(f => map[f] === undefined) };
}

// Los Excel de planta casi nunca empiezan en la fila 1: traen el título, la fecha de impresión
// y al final una fila de totales. Se busca el encabezado de verdad y se quitan los totales para no contarlos dos veces.
export type Fit = { grid: Grid; titleRows: number; totalRows: number };
const isTotal = (r: string[]) => /^(gran\s+)?(sub)?totale?s?\b|^suma\b|^total\b/i.test((r.find(v => v.trim()) ?? '').trim());
export function fitGrid(kind: FileKind, g: Grid): Fit {
 const all = [g.headers, ...g.rows];
 let best = 0, score = -1;
 all.slice(0, 15).forEach((r, i) => { const n = NEEDS[kind].length - mapColumns(kind, r).missing.length; if (n > score) { score = n; best = i; } });
 const headers = all[best].map((h, j) => h.trim() || `Columna ${j + 1}`), body = all.slice(best + 1), rows = body.filter(r => !isTotal(r));
 return { grid: { headers, rows }, titleRows: best, totalRows: body.length - rows.length };
}

// Mixed-language reports contain either decimal commas or grouped thousands.
const num = (v: string | undefined) => {
 let value = (v ?? '').trim();
 if (!value) return NaN;
 if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(value)) value = value.replaceAll(',','');
 else if (/^\d{1,3}(\.\d{3})+,\d+$/.test(value)) value = value.replaceAll('.','').replace(',','.');
 else value = value.replace(',','.');
 return /^(?:\d+\.?\d*|\.\d+)$/.test(value) && Number.isFinite(Number(value)) ? Number(value) : NaN;
};

export function invalidCell(kind:FileKind,grid:Grid,map:ColumnMap) {
 for (let i=0;i<grid.rows.length;i++) {
  const row=grid.rows[i];
  if(!row.some(v=>v.trim()))continue;
  for(const field of NEEDS[kind]){
   if(field==='causa')continue; // Missing reason is handled as an exception.
   const value=row[map[field]!]??'';
   if(!value.trim())return {index:i,field};
   if(field==='fecha'&&!parseDate(value))return {index:i,field};
   if(['fecha','turno','linea','lote'].includes(field))continue;
   const n=num(value);
   if(!Number.isFinite(n)||(['ciclo','prog'].includes(field)&&n===0)||(['plan','prod','rev','rej'].includes(field)&&!Number.isSafeInteger(n)))return {index:i,field};
   if(field==='rej'&&n>num(row[map.rev!]))return {index:i,field};
  }
 }
 return null;
}
const iso = (v: string) => parseDate(v)?.iso ?? v.trim().slice(0, 10);
// El turno nocturno cruza la medianoche: calidad puede anotar el lote con el día siguiente.
const dayBefore = (d: string) => { const t = Date.parse(`${d}T12:00:00Z`); return Number.isNaN(t) ? d : new Date(t - 864e5).toISOString().slice(0, 10); };
const shift = (v: string) => { const f = fold(v); return f.startsWith('mat') || f === '1' || f.startsWith('mor') ? 'Matutino' : f.startsWith('ves') || f === '2' || f.startsWith('eve') ? 'Vespertino' : f.startsWith('noc') || f === '3' || f.startsWith('nig') ? 'Nocturno' : v.trim(); };
const ORDER = ['Matutino', 'Vespertino', 'Nocturno'];
// Cada área escribe la línea a su modo: «Línea 1», «Linea 01», «L-1», «line 1» y «1» son la misma L1.
// Lo que no tiene forma de número de línea («Pintura A») se queda como venía, en mayúsculas.
export const lineName = (v: string) => {
 const f = v.trim().toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '');
 const m = f.match(/^(?:linea|line|lin|ln|l)?\s*[-#.:]?\s*0*(\d+)\s*([a-z]?)$/);
 return m ? `L${m[1]}${m[2].toUpperCase()}` : v.trim().toUpperCase();
};
// Lotes: «Lote 4415», «Lote: 4415», «#4415» y «004415» se cruzan con «4415». Los ceros se quitan sólo para cruzar.
export const lotLabel = (v: string) => v.trim().replace(/^(?:lote|lot|batch|no\.?|n[uú]m\.?)\s*[:#.-]?\s*|^#\s*/i, '').trim();
export const lotKey = (v: string) => { const s = lotLabel(v).toUpperCase().replace(/[\s-]+/g, ''); return /^\d+$/.test(s) ? s.replace(/^0+(?=\d)/, '') : s; };

export type Lot = { key: string; fecha: string; turno: string; linea: string; lote: string; plan: number; prod: number; prog: number; ciclo: number; rev?: number; rej?: number; defecto?: string };
export type Stop = { fecha: string; turno: string; linea: string; min: number; causa: string };
export type Exception = { rule: string; severity: 'alta' | 'media'; text: [string, string]; where: string; linea: string; lote: string; fecha: string; turno: string };
export type LineOee = { linea: string; prog: number; stops: number; run: number; ideal: number; prod: number; rej: number; A: number; R: number; Q: number; oee: number; lossStops: number; lossSpeed: number; lossQuality: number };
export type ShiftSum = { turno: string; plan: number; prod: number; rev: number; rej: number; stops: number; lots: number };
export type Result = { shifts: ShiftSum[]; lots: Lot[]; orphans: { fecha: string; turno: string; linea: string; lote: string; rev: number; rej: number }[]; stops: Stop[]; exceptions: Exception[]; lines: LineOee[]; total: { A: number; R: number; Q: number; oee: number }; pareto: [string, number][]; hasStops: boolean };

// OEE de una línea con sus lotes y paros: disponibilidad × rendimiento × calidad, y en qué se perdió el tiempo.
// Sin reporte de paros no se sabe cuánto estuvo parada: D y R quedan sin calcular (NaN), no en 100 %.
// El OEE sí sale, porque no depende de los paros: piezas buenas × ciclo ideal ÷ tiempo programado.
function lineOee(linea: string, lots: Lot[], stopList: Stop[], hasStops = true): LineOee {
 const ls = lots.filter(l => l.linea === linea && !Number.isNaN(l.prod) && !Number.isNaN(l.prog));
 const prog = ls.reduce((s, l) => s + l.prog, 0), stopsMin = stopList.filter(s => s.linea === linea).reduce((s, x) => s + x.min, 0);
 const run = Math.max(0, prog - stopsMin), ideal = ls.reduce((s, l) => s + (l.ciclo || 0) * l.prod / 60, 0);
 const prodSum = ls.reduce((s, l) => s + l.prod, 0), rej = ls.reduce((s, l) => s + (l.rej ?? 0), 0);
 const A = prog ? run / prog : 0, R = run ? Math.min(1, ideal / run) : 0, Q = prodSum ? (prodSum - rej) / prodSum : 0;
 const avgCycle = prodSum ? ideal / prodSum : 0;
 if (!hasStops) return { linea, prog, stops: NaN, run: NaN, ideal, prod: prodSum, rej, A: NaN, R: NaN, Q, oee: A * R * Q, lossStops: NaN, lossSpeed: Math.max(0, prog - ideal), lossQuality: rej * avgCycle };
 return { linea, prog, stops: stopsMin, run, ideal, prod: prodSum, rej, A, R, Q, oee: A * R * Q, lossStops: stopsMin, lossSpeed: Math.max(0, run - ideal), lossQuality: rej * avgCycle };
}
function totalOf(lines: LineOee[], hasStops = true) {
 const T = lines.reduce((t, l) => ({ prog: t.prog + l.prog, run: t.run + (hasStops ? l.run : l.prog), ideal: t.ideal + l.ideal, prod: t.prod + l.prod, rej: t.rej + l.rej }), { prog: 0, run: 0, ideal: 0, prod: 0, rej: 0 });
 const A = T.prog ? T.run / T.prog : 0, R = T.run ? Math.min(1, T.ideal / T.run) : 0, Q = T.prod ? (T.prod - T.rej) / T.prod : 0;
 return { A: hasStops ? A : NaN, R: hasStops ? R : NaN, Q, oee: A * R * Q };
}

export function consolidate(prod: Grid, qual: Grid, stops: Grid | null, rejectLimit = 0.03, over: Partial<Record<FileKind, ColumnMap>> = {}): Result {
 const P = mapColumns('prod', prod.headers, over.prod).map, Qm = mapColumns('qual', qual.headers, over.qual).map, S = stops ? mapColumns('stops', stops.headers, over.stops).map : null;
 const get = (r: string[], m: ColumnMap, f: Field) => (m[f] === undefined ? '' : r[m[f]!] ?? '');
 const keyOf = (fecha: string, turno: string, linea: string, lote: string) => `${iso(fecha)}|${shift(turno)}|${lineName(linea)}|${lotKey(lote)}`;
 const lots: Lot[] = prod.rows.filter(r => r.some(v => v.trim())).map(r => ({
  key: keyOf(get(r, P, 'fecha'), get(r, P, 'turno'), get(r, P, 'linea'), get(r, P, 'lote')),
  fecha: iso(get(r, P, 'fecha')), turno: shift(get(r, P, 'turno')), linea: lineName(get(r, P, 'linea')), lote: lotLabel(get(r, P, 'lote')),
  plan: num(get(r, P, 'plan')), prod: num(get(r, P, 'prod')), prog: num(get(r, P, 'prog')), ciclo: num(get(r, P, 'ciclo')),
 }));
 const byKey = new Map(lots.map(l => [l.key, l]));
 const orphans: Result['orphans'] = [];
 qual.rows.filter(r => r.some(v => v.trim())).forEach(r => {
  const k = keyOf(get(r, Qm, 'fecha'), get(r, Qm, 'turno'), get(r, Qm, 'linea'), get(r, Qm, 'lote'));
  const rev = num(get(r, Qm, 'rev')), rej = num(get(r, Qm, 'rej'));
  let lot = byKey.get(k);
  if (!lot && shift(get(r, Qm, 'turno')) === 'Nocturno') lot = byKey.get(keyOf(dayBefore(iso(get(r, Qm, 'fecha'))), get(r, Qm, 'turno'), get(r, Qm, 'linea'), get(r, Qm, 'lote')));
  if (lot) { lot.rev = (lot.rev ?? 0) + rev; lot.rej = (lot.rej ?? 0) + rej; lot.defecto = get(r, Qm, 'defecto').trim() || lot.defecto; }
  else orphans.push({ fecha: iso(get(r, Qm, 'fecha')), turno: shift(get(r, Qm, 'turno')), linea: lineName(get(r, Qm, 'linea')), lote: lotLabel(get(r, Qm, 'lote')), rev, rej });
 });
 const stopList: Stop[] = stops && S ? stops.rows.filter(r => r.some(v => v.trim())).map(r => ({ fecha: iso(get(r, S, 'fecha')), turno: shift(get(r, S, 'turno')), linea: lineName(get(r, S, 'linea')), min: num(get(r, S, 'min')) || 0, causa: get(r, S, 'causa').trim() })) : [];

 const ex: Exception[] = [];
 // Además del texto, cada excepción lleva línea y lote sueltos: así se puede mandar a Relevo como folio.
 const at = (l: { fecha: string; turno: string; linea: string; lote?: string }) => ({ where: `${l.linea} · ${l.fecha} · ${l.turno}${l.lote !== undefined ? ` · lote ${l.lote}` : ''}`, linea: l.linea, lote: l.lote ?? '', fecha: l.fecha, turno: l.turno });
 // Un lote capturado dos veces infla la producción; se avisa una vez por lote.
 const twice = new Set<string>(), seen = new Set<string>();
 lots.forEach(l => { if (!seen.has(l.key)) { seen.add(l.key); return; } if (!twice.has(l.key)) { twice.add(l.key); ex.push({ rule: 'duplicado', severity: 'media', text: ['El mismo lote aparece dos veces en producción', 'The same batch appears twice in production'], ...at(l) }); } });
 lots.forEach(l => {
  if (l.rev === undefined) ex.push({ rule: 'sin-inspeccion', severity: 'alta', text: ['Lote producido sin inspección de calidad', 'Batch produced without quality inspection'], ...at(l) });
  else {
   if (l.rev > l.prod) ex.push({ rule: 'revisadas', severity: 'alta', text: [`Se revisaron ${l.rev} piezas de ${l.prod} producidas`, `${l.rev} parts inspected out of ${l.prod} produced`], ...at(l) });
   const rate = l.rej! / (l.rev || 1);
   if (rate > rejectLimit) ex.push({ rule: 'rechazo', severity: rate > rejectLimit * 2 ? 'alta' : 'media', text: [`Rechazo de ${(rate * 100).toFixed(1)} %${l.defecto ? ` · ${l.defecto}` : ''}`, `${(rate * 100).toFixed(1)}% rejected${l.defecto ? ` · ${l.defecto}` : ''}`], ...at(l) });
  }
  if (l.plan > 0 && l.prod / l.plan < 0.9) ex.push({ rule: 'plan', severity: l.prod / l.plan < 0.8 ? 'alta' : 'media', text: [`Cumplimiento de plan de ${Math.round(l.prod / l.plan * 100)} % (${l.prod} de ${l.plan})`, `${Math.round(l.prod / l.plan * 100)}% of plan (${l.prod} of ${l.plan})`], ...at(l) });
  if ([l.plan, l.prod, l.prog, l.ciclo].some(Number.isNaN)) ex.push({ rule: 'dato', severity: 'media', text: ['Valor vacío o no numérico en producción', 'Blank or non-numeric value in production'], ...at(l) });
 });
 orphans.forEach(o => ex.push({ rule: 'sin-produccion', severity: 'alta', text: ['Lote inspeccionado que no existe en producción', 'Inspected batch not found in production'], ...at(o) }));
 stopList.forEach(s => { if (!s.causa && s.min >= 30) ex.push({ rule: 'paro', severity: 'media', text: [`Detención de ${s.min} min sin causa registrada`, `${s.min}-min stop with no cause`], ...at(s) }); });

 const hasStops = !!(stops && S);
 const names = [...new Set(lots.map(l => l.linea))].sort();
 const lines: LineOee[] = names.map(linea => lineOee(linea, lots, stopList, hasStops));
 const total = totalOf(lines, hasStops);
 const causes = new Map<string, number>(); stopList.forEach(s => causes.set(s.causa || 'Sin causa', (causes.get(s.causa || 'Sin causa') ?? 0) + s.min));
 const shifts: ShiftSum[] = [...new Set(lots.map(l => l.turno))].map(turno => {
  const ls = lots.filter(l => l.turno === turno), sum = (f: (l: Lot) => number) => ls.reduce((a, l) => a + (Number.isNaN(f(l)) ? 0 : f(l)), 0);
  return { turno, plan: sum(l => l.plan), prod: sum(l => l.prod), rev: sum(l => l.rev ?? 0), rej: sum(l => l.rej ?? 0), stops: hasStops ? stopList.filter(x => x.turno === turno).reduce((a, x) => a + x.min, 0) : NaN, lots: ls.length };
 }).sort((a, b) => ORDER.indexOf(a.turno) - ORDER.indexOf(b.turno));
 return { shifts, lots, orphans, stops: stopList, exceptions: ex.sort((a, b) => (a.severity === 'alta' ? 0 : 1) - (b.severity === 'alta' ? 0 : 1)), lines, total, pareto: [...causes].sort((a, b) => b[1] - a[1]), hasStops };
}

// Histórico: por cada fecha, turno y línea se guardan minutos y piezas, no porcentajes.
// Así el OEE de una semana sale de sumar minutos, no de promediar porcentajes de turnos distintos.
// `noStops`: el turno se guardó sin reporte de paros; su OEE vale, pero no se puede partir en D y R.
export type ShiftRec = { fecha: string; turno: string; linea: string; prog: number; stops: number; ideal: number; prod: number; rej: number; plan: number; lots: number; demo?: true; noStops?: true };
export type StopRec = { fecha: string; turno: string; linea: string; causa: string; min: number; demo?: true };
export type History = { shifts: ShiftRec[]; stops: StopRec[] };
export const turnKey = (r: { fecha: string; turno: string; linea: string }) => `${r.fecha}|${r.turno}|${r.linea}`;
const turnRank = (t: string) => { const i = ORDER.indexOf(t); return i < 0 ? 9 : i; };
const byTurn = (a: { fecha: string; turno: string; linea: string }, b: { fecha: string; turno: string; linea: string }) => a.fecha.localeCompare(b.fecha) || turnRank(a.turno) - turnRank(b.turno) || a.linea.localeCompare(b.linea);
const r2 = (n: number) => Math.round(n * 100) / 100;

export function toHistory(r: Result, demo = false): History {
 const m = new Map<string, ShiftRec>();
 r.lots.forEach(l => {
  if (!l.fecha || Number.isNaN(l.prod) || Number.isNaN(l.prog)) return;
  const k = turnKey(l), x = m.get(k) ?? { fecha: l.fecha, turno: l.turno, linea: l.linea, prog: 0, stops: 0, ideal: 0, prod: 0, rej: 0, plan: 0, lots: 0, ...(demo ? { demo: true as const } : {}), ...(r.hasStops === false ? { noStops: true as const } : {}) };
  x.prog += l.prog; x.ideal = r2(x.ideal + (l.ciclo || 0) * l.prod / 60); x.prod += l.prod; x.rej += l.rej ?? 0; x.plan += Number.isNaN(l.plan) ? 0 : l.plan; x.lots++;
  m.set(k, x);
 });
 const stops: StopRec[] = r.stops.filter(s => s.fecha && s.min > 0).map(s => ({ fecha: s.fecha, turno: s.turno, linea: s.linea, causa: s.causa, min: s.min, ...(demo ? { demo: true as const } : {}) }));
 stops.forEach(s => { const x = m.get(turnKey(s)); if (x) x.stops += s.min; });
 return { shifts: [...m.values()].sort(byTurn), stops: stops.sort(byTurn) };
}

const isDemo = (h: History) => h.shifts.some(s => s.demo) || h.stops.some(s => s.demo);
const hasOwn = (h: History) => h.shifts.some(s => !s.demo) || h.stops.some(s => !s.demo);
export const demoOnly = (h: History) => isDemo(h) && !hasOwn(h);

// Guardar un turno reemplaza lo que ya había de esa fecha, turno y línea (se corrigió un archivo).
// El ejemplo nunca se mezcla con turnos reales: el primero que se guarda lo quita.
export function saveTurns(h: History, add: History, keepDays = 180): History {
 const addDemo = isDemo(add);
 if (addDemo && hasOwn(h)) return h;
 const base: History = addDemo ? h : { shifts: h.shifts.filter(s => !s.demo), stops: h.stops.filter(s => !s.demo) };
 const keys = new Set([...add.shifts, ...add.stops].map(turnKey));
 const shifts = [...base.shifts.filter(s => !keys.has(turnKey(s))), ...add.shifts].sort(byTurn);
 const stops = [...base.stops.filter(s => !keys.has(turnKey(s))), ...add.stops].sort(byTurn);
 const days = [...new Set(shifts.map(s => s.fecha))].sort(), cut = days[days.length - keepDays] ?? '';
 return { shifts: shifts.filter(s => s.fecha >= cut), stops: stops.filter(s => s.fecha >= cut) };
}
export function dropTurn(h: History, fecha: string, turno: string): History {
 return { shifts: h.shifts.filter(s => s.fecha !== fecha || s.turno !== turno), stops: h.stops.filter(s => s.fecha !== fecha || s.turno !== turno) };
}
// Qué fechas del reporte en pantalla todavía no están guardadas tal cual.
export function unsavedDays(h: History, cur: History): Set<string> {
 const saved = new Map(h.shifts.map(s => [turnKey(s), s]));
 return new Set(cur.shifts.filter(c => { const s = saved.get(turnKey(c)); return !s || s.prod !== c.prod || s.stops !== c.stops || s.rej !== c.rej || s.prog !== c.prog; }).map(c => c.fecha));
}

export type Oee = { A: number; R: number; Q: number; oee: number };
export function oeeOf(xs: ShiftRec[]): Oee & { prog: number; stops: number; prod: number; rej: number } {
 const T = xs.reduce((t, s) => ({ prog: t.prog + s.prog, stops: t.stops + s.stops, run: t.run + Math.max(0, s.prog - s.stops), ideal: t.ideal + s.ideal, prod: t.prod + s.prod, rej: t.rej + s.rej }), { prog: 0, stops: 0, run: 0, ideal: 0, prod: 0, rej: 0 });
 const A = T.prog ? T.run / T.prog : 0, R = T.run ? Math.min(1, T.ideal / T.run) : 0, Q = T.prod ? (T.prod - T.rej) / T.prod : 0;
 // Con un solo turno sin paros en el grupo ya no se sabe cuánto fue parada y cuánto lentitud.
 const blind = xs.some(s => s.noStops);
 return { A: blind ? NaN : A, R: blind ? NaN : R, Q, oee: A * R * Q, prog: T.prog, stops: blind ? NaN : T.stops, prod: T.prod, rej: T.rej };
}

// Semana de lunes a domingo, nombrada por su lunes.
export const mondayOf = (d: string) => { const t = Date.parse(`${d}T12:00:00Z`); if (Number.isNaN(t)) return d; return new Date(t - ((new Date(t).getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); };
export const addDays = (d: string, n: number) => { const t = Date.parse(`${d}T12:00:00Z`); return Number.isNaN(t) ? d : new Date(t + n * 864e5).toISOString().slice(0, 10); };
export type TrendPoint = Oee & { key: string; from: string; to: string; prod: number; stops: number; turns: number };
export function trend(shifts: ShiftRec[], by: 'day' | 'week' = 'day', linea?: string): TrendPoint[] {
 const g = new Map<string, ShiftRec[]>();
 shifts.filter(s => !linea || s.linea === linea).forEach(s => { const k = by === 'week' ? mondayOf(s.fecha) : s.fecha; g.set(k, [...(g.get(k) ?? []), s]); });
 return [...g].sort((a, b) => a[0].localeCompare(b[0])).map(([key, xs]) => {
  const days = xs.map(x => x.fecha).sort(), o = oeeOf(xs);
  return { key, from: days[0], to: days[days.length - 1], A: o.A, R: o.R, Q: o.Q, oee: o.oee, prod: o.prod, stops: o.stops, turns: new Set(xs.map(x => `${x.fecha}|${x.turno}`)).size };
 });
}

// Pareto de detenciones: minutos por causa, % acumulado y cuántas piezas se dejaron de hacer
// (minutos ÷ ciclo ideal de la línea donde pasó el paro).
export type ParetoRow = { causa: string; min: number; n: number; pcs: number; share: number; cum: number; lines: string[] };
export const NO_CAUSE = 'Sin causa';
export function stopPareto(h: History, f: { linea?: string; from?: string; to?: string } = {}): ParetoRow[] {
 const inRange = (x: { fecha: string; linea: string }) => (!f.linea || x.linea === f.linea) && (!f.from || x.fecha >= f.from) && (!f.to || x.fecha <= f.to);
 const perPiece = (linea: string) => {
  const pick = (xs: ShiftRec[]) => { const ideal = xs.reduce((a, s) => a + s.ideal, 0), prod = xs.reduce((a, s) => a + s.prod, 0); return prod && ideal ? ideal / prod : 0; };
  return pick(h.shifts.filter(s => s.linea === linea && inRange(s))) || pick(h.shifts.filter(s => s.linea === linea)) || 1;
 };
 const cyc = new Map<string, number>(), m = new Map<string, { min: number; n: number; pcs: number; lines: Set<string> }>();
 h.stops.filter(inRange).forEach(s => {
  if (!cyc.has(s.linea)) cyc.set(s.linea, perPiece(s.linea));
  const k = s.causa.trim() || NO_CAUSE, x = m.get(k) ?? { min: 0, n: 0, pcs: 0, lines: new Set<string>() };
  x.min += s.min; x.n++; x.pcs += s.min / cyc.get(s.linea)!; x.lines.add(s.linea); m.set(k, x);
 });
 const total = [...m.values()].reduce((a, x) => a + x.min, 0) || 1;
 let cum = 0;
 return [...m].sort((a, b) => b[1].min - a[1].min || a[0].localeCompare(b[0])).map(([causa, x]) => { cum += x.min; return { causa, min: x.min, n: x.n, pcs: Math.round(x.pcs), share: x.min / total, cum: cum / total, lines: [...x.lines].sort() }; });
}
// Las pocas causas que se comen el 80 % del tiempo: la que cruza el 80 % también cuenta.
export const vitalFew = (rows: ParetoRow[]) => { const i = rows.findIndex(r => r.cum >= 0.8 - 1e-9); return i < 0 ? rows.length : i + 1; };

// Columnas recordadas: por la firma de los encabezados y, si cambia el orden, por el nombre del archivo.
// Se guardan nombres de encabezado, no posiciones, para que sobrevivan a una columna nueva.
export type MapMemory = Record<string, { names: Partial<Record<Field, string>>; at: number }>;
export const headerSig = (kind: FileKind, headers: string[]) => `firma:${kind}:${headers.map(fold).join('|')}`;
const fileKey = (kind: FileKind, file: string) => `archivo:${kind}:${fold(file.replace(/\.\w+$/, ''))}`;
export function rememberMap(mem: MapMemory, kind: FileKind, file: string, headers: string[], over: ColumnMap, at = Date.now(), max = 40): MapMemory {
 const next = { ...mem }, keys = [headerSig(kind, headers), fileKey(kind, file)];
 const names: Partial<Record<Field, string>> = {};
 (Object.entries(over) as [Field, number][]).forEach(([f, i]) => { if (headers[i] !== undefined) names[f] = fold(headers[i]); });
 keys.forEach(k => { if (Object.keys(names).length) next[k] = { names, at }; else delete next[k]; });
 return Object.fromEntries(Object.entries(next).sort((a, b) => b[1].at - a[1].at).slice(0, max));
}
export function recallMap(mem: MapMemory, kind: FileKind, file: string, headers: string[]): { over: ColumnMap; by: 'firma' | 'archivo' } | null {
 const h = headers.map(fold);
 for (const [k, by] of [[headerSig(kind, headers), 'firma'], [fileKey(kind, file), 'archivo']] as const) {
  const hit = mem[k]; if (!hit) continue;
  const over: ColumnMap = {};
  (Object.entries(hit.names) as [Field, string][]).forEach(([f, n]) => { const i = h.indexOf(n); if (i >= 0) over[f] = i; });
  if (Object.keys(over).length) return { over, by };
 }
 return null;
}

// Lo que se hizo con cada excepción: resuelta con nota y/o mandada a Relevo con su folio.
export type Act = { ok?: boolean; note?: string; folio?: string; at: number };
export const exId = (e: { rule: string; where: string; text: [string, string] }) => `${e.rule}|${e.where}|${e.text[0]}`;
// Texto de una excepción para mostrar en inglés: el turno, "lote" y los defectos del ejemplo vienen en español dentro del dato.
// Sólo se traduce lo conocido; un defecto de un archivo propio se deja tal cual lo escribió el usuario.
const SHIFT_EN_X: Record<string, string> = { Matutino: 'Morning', Vespertino: 'Evening', Nocturno: 'Night' };
const DEFECT_EN: Record<string, string> = { 'Burbuja en cofre': 'Bubble on hood', 'Burbuja en pintura de cofre': 'Bubble in hood paint', 'Burbuja en pintura del cofre': 'Bubble in hood paint', 'Burbuja en techo': 'Bubble on roof', 'Diferencia de tono': 'Color mismatch', Escurrimiento: 'Paint run', 'Fuga en sello de parabrisas': 'Windshield seal leak', 'Fuga en sello de puerta': 'Door seal leak', 'Holgura en cofre': 'Hood gap', 'Holgura en puerta': 'Door gap', 'Rayón en caja': 'Scratch on bed', 'Rayón en puerta': 'Scratch on door', 'Rayón en puerta trasera': 'Scratch on rear door', 'Soldadura incompleta': 'Incomplete weld', 'Torque fuera de rango': 'Torque out of range' };
export function exShow(e: Exception, es: boolean): { text: string; where: string } {
 if (es) return { text: e.text[0], where: e.where };
 let text = e.text[1];
 for (const [k, v] of Object.entries(DEFECT_EN)) text = text.replace(' · ' + k, ' · ' + v);
 return { text, where: [e.linea, e.fecha, SHIFT_EN_X[e.turno] ?? e.turno, ...(e.lote ? ['batch ' + e.lote] : [])].join(' · ') };
}
// Excepción → incidencia de Relevo. Relevo pide lote de 3 caracteres o más; un paro no tiene lote.
export function exToFolio(e: Exception, note = '') {
 const sev: 'Mayor' | 'Menor' = e.severity === 'alta' ? 'Mayor' : 'Menor';
 return { line: e.linea, lot: e.lote.trim().length >= 3 ? e.lote.trim() : 'paro', defect: e.text[0], sev, note: note.trim() || `Desde Línea: ${e.fecha} · ${e.turno}` };
}

// Todo lo que Planta deja en el navegador, con versión para poder migrar.
export const STORE_KEY = 'bruno-linea-v2', OLD_KEY = 'bruno-linea-v1';
export type Store = { v: 2; goals: Record<string, number>; acts: Record<string, Act>; maps: MapMemory; hist: History };
const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : {});
const okRec = (s: unknown): s is ShiftRec => { const o = obj(s); return typeof o.fecha === 'string' && typeof o.linea === 'string' && typeof o.prog === 'number' && typeof o.prod === 'number'; };
const okStop = (s: unknown): s is StopRec => { const o = obj(s); return typeof o.fecha === 'string' && typeof o.linea === 'string' && typeof o.min === 'number'; };
export function readStore(cur: unknown, old?: unknown): Store {
 const v = obj(cur);
 if (v.v === 2) {
  const h = obj(v.hist);
  return { v: 2, goals: obj(v.goals) as Store['goals'], acts: obj(v.acts) as Store['acts'], maps: obj(v.maps) as MapMemory,
   hist: { shifts: Array.isArray(h.shifts) ? h.shifts.filter(okRec) : [], stops: Array.isArray(h.stops) ? h.stops.filter(okStop).map(s => ({ ...s, causa: String(s.causa ?? '') })) : [] } };
 }
 // v1 guardaba metas, revisadas y un historial en porcentajes que no se puede volver a sumar: se quedan metas y revisadas.
 const o = obj(old), acts: Store['acts'] = {};
 if (Array.isArray(o.seen)) o.seen.forEach(id => { if (typeof id === 'string') acts[id] = { ok: true, at: 0 }; });
 return { v: 2, goals: obj(o.goals) as Store['goals'], acts, maps: {}, hist: sampleHistory() };
}

// Rechazos por defecto (Pareto de calidad): cuántas piezas malas deja cada defecto, de mayor a menor.
export function defectPareto(r: Result): [string, number][] {
 const m = new Map<string, number>();
 r.lots.forEach(l => { if (l.rej) m.set(l.defecto?.trim() || '(sin defecto registrado)', (m.get(l.defecto?.trim() || '(sin defecto registrado)') ?? 0) + l.rej); });
 return [...m].sort((a, b) => b[1] - a[1]);
}

export function summaryText(r: Result, es: boolean) {
 const pct = (n: number) => Number.isFinite(n) ? `${(n * 100).toFixed(1)} %` : '—';
 return [
  es ? `Reporte de planta · OEE ${pct(r.total.oee)}` : `Plant report · OEE ${pct(r.total.oee)}`,
  r.hasStops === false ? (es ? 'Sin reporte de paros: disponibilidad no calculada.' : 'No downtime report: availability not computed.') : '',
  ...r.lines.map(l => `${l.linea}: OEE ${pct(l.oee)} (D ${pct(l.A)} · R ${pct(l.R)} · C ${pct(l.Q)})`),
  es ? `${r.exceptions.length} excepciones:` : `${r.exceptions.length} exceptions:`,
  ...r.exceptions.slice(0, 8).map(e => `• ${e.text[es ? 0 : 1]} — ${e.where}`),
  r.pareto[0] ? (es ? `Detención principal: ${r.pareto[0][0]} (${r.pareto[0][1]} min)` : `Top stop: ${r.pareto[0][0]} (${r.pareto[0][1]} min)`) : '',
 ].filter(Boolean).join('\n');
}

// Ejemplo sintético: la misma planta del analizador y de Relevo, dos días y tres turnos por línea.
// Lote = fecha + turno + línea en todas las apps (4411 es el 9 de marzo, matutino, L1; van de 9 en 9 por día).
// Los folios de Relevo (INC-221, 226, 229, 231, 232) usan estos lotes con la misma línea y el mismo defecto.
const H = 'fecha,turno,linea,lote,modelo,plan_piezas,piezas_producidas,min_programados,ciclo_ideal_seg';
const PROD: [string, string, string, string, string, number, number][] = [
 ['2026-03-09', 'Matutino', 'L1', '4411', 'M-21 Sedán', 400, 392], ['2026-03-09', 'Matutino', 'L2', '4412', 'M-34 SUV', 330, 318], ['2026-03-09', 'Matutino', 'L3', '4413', 'M-40 Pickup', 300, 291],
 ['2026-03-09', 'Vespertino', 'L1', '4414', 'M-21 Sedán', 400, 377], ['2026-03-09', 'Vespertino', 'L2', '4415', 'M-34 SUV', 330, 262], ['2026-03-09', 'Vespertino', 'L3', '4416', 'M-40 Pickup', 300, 286],
 ['2026-03-09', 'Nocturno', 'L1', '4417', 'M-21 Sedán', 380, 369], ['2026-03-09', 'Nocturno', 'L2', '4418', 'M-34 SUV', 310, 301], ['2026-03-09', 'Nocturno', 'L3', '4419', 'M-40 Pickup', 280, 244],
 ['2026-03-10', 'Matutino', 'L1', '4420', 'M-21 Sedán', 400, 396], ['2026-03-10', 'Matutino', 'L2', '4421', 'M-34 SUV', 330, 322], ['2026-03-10', 'Matutino', 'L3', '4422', 'M-40 Pickup', 300, 288],
 ['2026-03-10', 'Vespertino', 'L1', '4423', 'M-21 Sedán', 400, 351], ['2026-03-10', 'Vespertino', 'L2', '4424', 'M-34 SUV', 330, 315], ['2026-03-10', 'Vespertino', 'L3', '4425', 'M-40 Pickup', 300, 279],
 ['2026-03-10', 'Nocturno', 'L1', '4426', 'M-21 Sedán', 380, 371], ['2026-03-10', 'Nocturno', 'L2', '4427', 'M-34 SUV', 310, 297], ['2026-03-10', 'Nocturno', 'L3', '4428', 'M-40 Pickup', 280, 266],
];
const CYCLE: Record<string, number> = { L1: 60, L2: 72, L3: 80 };
export const SAMPLE_PROD = [H, ...PROD.map(([f, t, l, lote, m, plan, p]) => [f, t, l, lote, m, plan, p, 450, CYCLE[l]].join(','))].join('\n');
const QUAL: [string, string, string, string, number, number, string][] = [
 ['2026-03-09', 'Matutino', 'L1', '4411', 392, 4, 'Rayón en puerta trasera'], ['2026-03-09', 'Matutino', 'L2', '4412', 318, 7, 'Burbuja en pintura del cofre'], ['2026-03-09', 'Matutino', 'L3', '4413', 291, 5, 'Soldadura incompleta'],
 ['2026-03-09', 'Vespertino', 'L1', '4414', 377, 3, 'Burbuja en cofre'], ['2026-03-09', 'Vespertino', 'L2', '4415', 262, 19, 'Fuga en sello de parabrisas'], ['2026-03-09', 'Vespertino', 'L3', '4416', 286, 6, 'Escurrimiento'],
 ['2026-03-09', 'Nocturno', 'L1', '4417', 369, 2, 'Rayón en puerta'], ['2026-03-09', 'Nocturno', 'L2', '4418', 301, 5, 'Holgura en cofre'],
 ['2026-03-10', 'Matutino', 'L1', '4420', 396, 3, 'Torque fuera de rango'], ['2026-03-10', 'Matutino', 'L2', '4421', 322, 6, 'Fuga en sello de puerta'], ['2026-03-10', 'Matutino', 'L3', '4422', 288, 4, 'Fuga en sello de parabrisas'],
 ['2026-03-10', 'Vespertino', 'L1', '4423', 351, 5, 'Diferencia de tono'], ['2026-03-10', 'Vespertino', 'L2', '4424', 330, 6, 'Burbuja en pintura de cofre'], ['2026-03-10', 'Vespertino', 'L3', '4425', 279, 4, 'Rayón en caja'],
 ['2026-03-10', 'Nocturno', 'L1', '4426', 371, 3, 'Burbuja en techo'], ['2026-03-10', 'Nocturno', 'L2', '4427', 297, 4, 'Holgura en puerta'], ['2026-03-10', 'Nocturno', 'L3', '4482', 266, 5, 'Soldadura incompleta'],
];
export const SAMPLE_QUAL = ['fecha,turno,linea,lote,piezas_revisadas,piezas_rechazadas,defecto_principal', ...QUAL.map(r => r.join(','))].join('\n');
export const SAMPLE_STOPS = ['fecha,turno,linea,inicio,minutos,causa', ...[
 ['2026-03-09', 'Matutino', 'L2', '08:40', 18, 'Cambio de modelo'], ['2026-03-09', 'Vespertino', 'L2', '16:10', 64, 'Falla en robot de soldadura'], ['2026-03-09', 'Vespertino', 'L1', '19:05', 22, 'Falta de material'],
 ['2026-03-09', 'Nocturno', 'L3', '01:30', 41, ''], ['2026-03-09', 'Nocturno', 'L3', '04:15', 15, 'Ajuste de herramental'], ['2026-03-10', 'Matutino', 'L1', '07:40', 25, 'Llave de torque descalibrada (INC-232)'], ['2026-03-10', 'Matutino', 'L3', '09:20', 20, 'Cambio de modelo'],
 ['2026-03-10', 'Vespertino', 'L1', '15:40', 48, 'Falla en robot de soldadura'], ['2026-03-10', 'Vespertino', 'L2', '18:30', 12, 'Falta de material'], ['2026-03-10', 'Nocturno', 'L2', '02:00', 16, 'Ajuste de herramental'],
 ['2026-03-10', 'Nocturno', 'L1', '23:50', 10, 'Falta de material'],
].map(r => r.join(','))].join('\n');

// Tres semanas antes del ejemplo (16 feb – 7 mar, lunes a sábado), siempre iguales: misma semilla.
// La historia es la de los folios de Relevo: en la semana 2 la L3 rechaza por fuga en el sello de parabrisas (INC-229)
// y en la 3 el robot de soldadura de la L2 empieza a fallar, que es lo que encabeza el Pareto del 9 y 10 de marzo.
function seeded(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const PLAN: Record<string, [number, number]> = { L1: [400, 380], L2: [330, 310], L3: [300, 280] };
export function sampleHistory(): History {
 const rnd = seeded(4411), between = (a: number, b: number) => a + rnd() * (b - a), int = (a: number, b: number) => Math.round(between(a, b));
 const shifts: ShiftRec[] = [], stops: StopRec[] = [];
 const causes: [string, number, number, number][] = [['Cambio de modelo', 0.22, 12, 25], ['Falta de material', 0.2, 8, 25], ['Ajuste de herramental', 0.16, 10, 20], ['Falla en robot de soldadura', 0.12, 20, 50], ['', 0.03, 30, 45]];
 for (let d = 0; d < 20; d++) {
  const fecha = addDays('2026-02-16', d), week = Math.floor(d / 7);
  if (new Date(`${fecha}T12:00:00Z`).getUTCDay() === 0) continue; // domingo no se trabaja
  for (const turno of ORDER) for (const linea of ['L1', 'L2', 'L3']) {
   let down = 0;
   const add = (causa: string, min: number) => { stops.push({ fecha, turno, linea, causa, min, demo: true }); down += min; };
   causes.forEach(([c, p, a, b]) => { if (rnd() < p) add(c, int(a, b)); });
   if (linea === 'L2' && week === 2 && rnd() < 0.55) add('Falla en robot de soldadura', int(35, 70));
   if (linea === 'L3' && week === 1 && rnd() < 0.3) add('Ajuste de herramental', int(15, 30));
   const prog = 450, run = Math.max(0, prog - down), cyc = CYCLE[linea];
   const speed = between(...({ L1: [0.85, 0.92], L2: [0.81, 0.89], L3: [0.81, 0.88] } as Record<string, [number, number]>)[linea]);
   const prod = Math.floor(run * 60 / cyc * speed);
   const rate = linea === 'L3' && week === 1 ? between(0.03, 0.05) : linea === 'L2' && week === 2 ? between(0.015, 0.03) : between(0.006, 0.018);
   shifts.push({ fecha, turno, linea, prog, stops: down, ideal: r2(prod * cyc / 60), prod, rej: Math.round(prod * rate), plan: PLAN[linea][turno === 'Nocturno' ? 1 : 0], lots: 1, demo: true });
  }
 }
 return saveTurns({ shifts, stops }, toHistory(consolidate(parseCsv(SAMPLE_PROD), parseCsv(SAMPLE_QUAL), parseCsv(SAMPLE_STOPS)), true));
}
