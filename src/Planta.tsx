import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FileXls, FileCsv, CheckCircle, WarningCircle, DownloadSimple, WhatsappLogo, Copy, Printer, ClockCounterClockwise, Trash, ArrowSquareOut } from '@phosphor-icons/react';
import { parseCsv } from './csv';
import { readTable, TABLE_ACCEPT } from './read-file';
import { addDays, consolidate, defectPareto, demoOnly, dropTurn, exId, exShow, exToFolio, fieldsOf, fitGrid, invalidCell, mapColumns, oeeOf, readStore, recallMap, rememberMap, saveTurns, stopPareto, summaryText, toHistory, trend, unsavedDays, vitalFew, NO_CAUSE, OLD_KEY, SAMPLE_PROD, SAMPLE_QUAL, SAMPLE_STOPS, STORE_KEY } from './planta-logic';
import type { Act, ColumnMap, Exception, Field, FileKind, Grid, History, LineOee, ParetoRow, Result, Store, TrendPoint } from './planta-logic';
import { INBOX_KEY, TURNO_KEY, proposeFolio, sample as relevoSample } from './turno-logic';
import type { InboxItem } from './turno-logic';
import { exportCsv } from './csv';
import { esc, printDoc } from './print-doc';
import './planta.css';

// Planta: tres reportes de un turno (producción, calidad y paros) se cruzan solos,
// salen las excepciones, el OEE de cada línea, su tendencia y el reporte para la junta.
type Slot = { file?: File; sheets?:string[]; sheet?:string; name: string; grid: Grid; sample: boolean; titleRows?: number; totalRows?: number };
const RELEVO = '/proyectos/entrega-de-turno/app';
const RULE_NAMES: Record<string, [string, string]> = { 'sin-inspeccion': ['Sin inspección', 'Not inspected'], 'sin-produccion': ['Lote no existe', 'Unknown batch'], revisadas: ['Revisadas > producidas', 'Inspected > produced'], rechazo: ['Rechazo alto', 'High rejection'], plan: ['Plan', 'Plan'], paro: ['Detención sin causa', 'Stop without cause'], dato: ['Dato inválido', 'Invalid value'], duplicado: ['Lote repetido', 'Duplicate batch'] };
const SAMPLES: Record<FileKind, [string, string]> = { prod: ['produccion_marzo.csv', SAMPLE_PROD], qual: ['calidad_marzo.csv', SAMPLE_QUAL], stops: ['detenciones_marzo.csv', SAMPLE_STOPS] };
const FIELD_NAMES: Record<Field, [string, string]> = { fecha: ['fecha', 'date'], turno: ['turno', 'shift'], linea: ['línea', 'line'], lote: ['lote', 'batch'], plan: ['plan', 'plan'], prod: ['producidas', 'produced'], prog: ['min programados', 'scheduled min'], ciclo: ['ciclo ideal', 'ideal cycle'], rev: ['revisadas', 'inspected'], rej: ['rechazadas', 'rejected'], defecto: ['defecto', 'defect'], min: ['minutos', 'minutes'], causa: ['causa', 'cause'] };
const SHIFT_EN: Record<string, string> = { Matutino: 'Morning', Vespertino: 'Evening', Nocturno: 'Night' };
const pct = (n: number) => Number.isFinite(n) ? `${(n * 100).toFixed(1)} %` : '—';
const mins = (n: number) => Number.isFinite(n) ? String(Math.round(n)) : '—';
const num1 = (n: number) => Number.isFinite(n) ? (n * 100).toFixed(1) : '—';
const sampleSlots = (): Record<FileKind, Slot | null> => ({ prod: { name: SAMPLES.prod[0], grid: parseCsv(SAMPLES.prod[1]), sample: true }, qual: { name: SAMPLES.qual[0], grid: parseCsv(SAMPLES.qual[1]), sample: true }, stops: { name: SAMPLES.stops[0], grid: parseCsv(SAMPLES.stops[1]), sample: true } });
const parse = (k: string) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
const readInbox = (): InboxItem[] => { const v = parse(INBOX_KEY); return Array.isArray(v) ? v : []; };

// Las gráficas miden su ancho real: así el texto del SVG queda en píxeles de verdad también en el celular.
function useWidth<T extends Element>(initial = 640) {
 const ref = useRef<T>(null), [w, setW] = useState(initial);
 useLayoutEffect(() => { const el = ref.current; if (!el) return; setW(Math.round(el.getBoundingClientRect().width) || initial); const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width))); ro.observe(el); return () => ro.disconnect(); }, [initial]);
 return [ref, w] as const;
}

function Ring({ value, size = 120, label, goal = .85 }: { value: number; size?: number; label?: string; goal?: number }) {
 const tone = value >= goal ? 'good' : value >= goal - .2 ? 'mid' : 'low';
 return <div className={`pl-ring tone-${tone}`} style={{ width: size, height: size }}>
  <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" className="pl-track"/><circle cx="60" cy="60" r="50" className="pl-arc" pathLength={100} style={{ strokeDashoffset: 100 - value * 100 }}/><circle cx="60" cy="60" r="50" className="pl-goal" pathLength={100} style={{ strokeDasharray: '0.6 99.4', strokeDashoffset: -goal * 100 }}/></svg>
  <span><b>{(value * 100).toFixed(1)}</b><small>{label ?? '%'}</small></span>
 </div>;
}

function LineCard({ l, es, i, goal, onGoal }: { l: LineOee; es: boolean; i: number; goal: number; onGoal: (g: number) => void }) {
 // Los minutos perdidos van junto a cada factor: la barra aparte repetía lo mismo.
 const lost = { a: l.lossStops, r: l.lossSpeed, q: l.lossQuality };
 return <article className="pl-line" style={{ ['--i' as string]: i }}>
  <header><strong>{l.linea}</strong><span>{l.prod.toLocaleString('es-MX')} {es ? 'pzas' : 'pcs'} · <span className="pl-key">{l.rej} {es ? 'rechazadas' : 'rejected'}</span></span></header>
  <Ring size={92} value={l.oee} label="OEE %" goal={goal}/>
  <label className="pl-goal-in">{es ? 'Meta' : 'Goal'}<input type="number" min={30} max={99} value={Math.round(goal * 100)} onChange={e => onGoal(Math.min(99, Math.max(30, +e.target.value || 85)) / 100)}/>%<span className={l.oee >= goal ? 'up' : 'down'}>{l.oee >= goal ? '+' : '−'}{Math.abs((l.oee - goal) * 100).toFixed(1)} pts</span></label>
  <details className="pl-factors"><summary>{es?'Ver factores':'View factors'}</summary><dl className="pl-arq">
   {([[es ? 'Disponibilidad' : 'Availability', l.A, 'a'], [es ? 'Rendimiento' : 'Performance', l.R, 'r'], [es ? 'Calidad' : 'Quality', l.Q, 'q']] as const).map(([k, v, c]) => <div key={c} className={`k-${c}`}><dt>{k}<small>{!Number.isFinite(lost[c]) ? (es ? 'sin paros' : 'no stops') : c === 'r' && !Number.isFinite(l.A) ? `−${Math.round(lost[c])} min ${es ? 'paro y velocidad' : 'stops and speed'}` : `−${Math.round(lost[c])} min`}</small></dt><dd><i style={{ width: `${Number.isFinite(v) ? v * 100 : 0}%` }}/><b>{pct(v)}</b></dd></div>)}
  </dl></details>
 </article>;
}

// Tendencia en cuatro franjas que comparten el eje: OEE arriba y debajo qué componente lo jala.
// Cada franja tiene su propia escala (se dice cuál) para que una baja de dos puntos se note.
function TrendChart({ pts, goal, es, unsaved, sel, onSel, label }: { pts: TrendPoint[]; goal: number; es: boolean; unsaved: (p: TrendPoint) => boolean; sel: number; onSel: (i: number) => void; label: (p: TrendPoint) => string }) {
 const [ref, w] = useWidth<HTMLDivElement>();
 const narrow = w < 520, padL = 6, padR = narrow ? 58 : 72, rowH = narrow ? 52 : 60, gap = 30, top = 20, axisH = 22;
 const rows = [['OEE', 'oee'], [es ? 'Disponibilidad' : 'Availability', 'A'], [es ? 'Rendimiento' : 'Performance', 'R'], [es ? 'Calidad' : 'Quality', 'Q']] as const;
 const H = top + rows.length * (rowH + gap) - gap + axisH, n = pts.length, inner = Math.max(10, w - padL - padR - 8);
 const x = (i: number) => padL + 4 + (n < 2 ? inner / 2 : i * inner / (n - 1)), step = n < 2 ? inner : inner / (n - 1);
 // Cuántas etiquetas caben sin encimarse, según lo largo de la más larga (unos 7 px por letra).
 const labW = Math.max(0, ...pts.map(p => label(p).length)) * 7 + 14, every = Math.max(1, Math.ceil(n * labW / inner));
 const s = Math.min(Math.max(sel, 0), n - 1);
 return <div ref={ref} className="pl-trend-chart">
  <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="group" aria-label={es ? 'Tendencia de OEE y sus tres componentes' : 'OEE trend and its three components'} tabIndex={0}
   onKeyDown={e => { if (e.key === 'ArrowLeft') { e.preventDefault(); onSel(Math.max(0, s - 1)); } if (e.key === 'ArrowRight') { e.preventDefault(); onSel(Math.min(n - 1, s + 1)); } }}>
   {rows.map(([name, k], r) => {
    // Turnos sin reporte de paros no tienen D ni R: la línea se corta ahí en vez de inventar un 100 %.
    const y0 = top + r * (rowH + gap), vals = pts.map(p => p[k]), ok = vals.filter(Number.isFinite);
    let lo = Math.floor(Math.min(...ok, k === 'oee' ? goal : 1) * 20) / 20, hi = Math.ceil(Math.max(...ok, k === 'oee' ? goal : 0) * 20) / 20;
    if (hi - lo < .1) lo = Math.max(0, hi - .1);
    const y = (v: number) => y0 + rowH - (v - lo) / (hi - lo || 1) * rowH;
    const d = pts.map((p, i) => Number.isFinite(p[k]) ? `${i && Number.isFinite(pts[i - 1][k]) ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p[k]).toFixed(1)}` : '').join(' ');
    return <g key={k} className={`pl-tr-row k-${k}`}>
     <text className="pl-tr-name" x={padL} y={y0 - 7}>{name}<tspan className="pl-tr-scale" dx={8}>{Math.round(lo * 100)}–{Math.round(hi * 100)} %</tspan></text>
     <line className="pl-tr-base" x1={padL} x2={w - padR + 4} y1={y0 + rowH} y2={y0 + rowH}/>
     {k === 'oee' && <line className="pl-tr-goal" x1={padL} x2={w - padR + 4} y1={y(goal)} y2={y(goal)}/>}
     <path className="pl-tr-line" d={d}/>
     {pts.map((p, i) => Number.isFinite(p[k]) && <circle key={p.key} cx={x(i)} cy={y(p[k])} r={i === s ? 4.5 : 3} className={`pl-tr-pt${k === 'oee' && p.oee < goal ? ' low' : ''}${unsaved(p) ? ' hollow' : ''}`}/>)}
     <text className="pl-tr-val" x={w - 2} y={y0 + rowH / 2 + 6} textAnchor="end">{num1(pts[s]?.[k] ?? NaN)}</text>
    </g>;
   })}
   {n > 0 && <line className="pl-tr-sel" x1={x(s)} x2={x(s)} y1={top - 2} y2={H - axisH + 2}/>}
   {pts.map((p, i) => (i % every === 0 || i === n - 1) && (i === n - 1 || n - 1 - i >= every) ? <text key={p.key} className="pl-tr-x" x={x(i)} y={H - 4} textAnchor={i === 0 && n > 1 ? 'start' : i === n - 1 && n > 1 ? 'end' : 'middle'}>{label(p)}</text> : null)}
   {pts.map((p, i) => <rect key={p.key} className="pl-tr-hit" x={x(i) - step / 2} y={0} width={Math.max(step, 8)} height={H} onClick={() => onSel(i)} onPointerEnter={e => { if (e.pointerType === 'mouse') onSel(i); }}><title>{label(p)} · OEE {pct(p.oee)}</title></rect>)}
  </svg>
 </div>;
}

// Pareto clásico: barras de minutos de mayor a menor, curva del % acumulado y la raya del 80 %.
function ParetoChart({ rows, es }: { rows: ParetoRow[]; es: boolean }) {
 const [ref, w] = useWidth<HTMLDivElement>();
 const H = 200, padL = 40, padR = 40, top = 12, bottom = 24, n = rows.length, inner = Math.max(10, w - padL - padR), band = inner / Math.max(1, n), bw = Math.min(48, band * .64);
 const max = rows[0]?.min || 1, y = (m: number) => top + (H - top - bottom) * (1 - m / max), yc = (c: number) => top + (H - top - bottom) * (1 - c);
 const vital = vitalFew(rows), cx = (i: number) => padL + band * i + band / 2;
 return <div ref={ref} className="pl-pareto-chart">
  <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={es ? `Pareto de detenciones: ${rows.slice(0, 3).map(r => `${r.causa} ${r.min} min`).join(', ')}` : `Downtime Pareto: ${rows.slice(0, 3).map(r => `${r.causa} ${r.min} min`).join(', ')}`}>
   {[0, .5, 1].map(f => <g key={f}><line className="pl-pa-grid" x1={padL} x2={w - padR} y1={y(max * f)} y2={y(max * f)}/><text className="pl-pa-ax" x={padL - 6} y={y(max * f) + 4} textAnchor="end">{Math.round(max * f)}</text></g>)}
   {[0, .5, 1].map(f => <text key={f} className="pl-pa-ax" x={w - padR + 6} y={yc(f) + 4}>{f * 100}%</text>)}
   <line className="pl-pa-80" x1={padL} x2={w - padR} y1={yc(.8)} y2={yc(.8)}/>
   {rows.map((r, i) => <g key={r.causa}><rect className={i < vital ? 'pl-pa-bar vital' : 'pl-pa-bar'} x={cx(i) - bw / 2} y={y(r.min)} width={bw} height={Math.max(1, H - bottom - y(r.min))}><title>{r.causa} · {r.min} min</title></rect><text className="pl-pa-ax" x={cx(i)} y={H - 6} textAnchor="middle">{i + 1}</text></g>)}
   <path className="pl-pa-cum" d={rows.map((r, i) => `${i ? 'L' : 'M'}${cx(i).toFixed(1)} ${yc(r.cum).toFixed(1)}`).join(' ')}/>
   {rows.map((r, i) => <circle key={r.causa} className="pl-pa-dot" cx={cx(i)} cy={yc(r.cum)} r={3}/>)}
  </svg>
 </div>;
}

export default function Planta({ lang }: { lang: 'es' | 'en' }) {
 const es = lang === 'es', L = es ? 0 : 1, t = (a: string, b: string) => es ? a : b;
 const [slots, setSlots] = useState<Record<FileKind, Slot | null>>(sampleSlots);
 const [limit, setLimit] = useState(3);
 // Metas, excepciones atendidas, columnas recordadas e histórico se quedan en el navegador, con versión de esquema.
 const [store, setStore] = useState<Store>(() => readStore(parse(STORE_KEY), parse(OLD_KEY)));
 useEffect(() => { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch { /* sin espacio: sigue en memoria */ } }, [store]);
 const { goals, acts, hist } = store;
 // 85 % es la referencia habitual; cada línea guarda su propia meta.
 const goalOf = (linea: string) => goals[linea] ?? .85;
 const [err, setErr] = useState('');
 const [filter, setFilter] = useState('');
 const [scope,setScope] = useState('all');
 const [lineFilter,setLineFilter] = useState('');
 const [note, setNote] = useState('');
 const [run, setRun] = useState(0);
 const [over, setOver] = useState<Record<FileKind, ColumnMap>>({ prod: {}, qual: {}, stops: {} });
 const [recalled, setRecalled] = useState<Record<FileKind, 'firma' | 'archivo' | null>>({ prod: null, qual: null, stops: null });
 const [inbox, setInbox] = useState<InboxItem[]>(readInbox);
 // Incidencias por turno puede cambiar el folio si ya estaba usado: se vuelve a leer el buzón al regresar a esta pestaña.
 useEffect(() => { const sync = () => setInbox(readInbox()); const on = (e: StorageEvent) => { if (e.key === INBOX_KEY) sync(); }; addEventListener('storage', on); addEventListener('focus', sync); return () => { removeEventListener('storage', on); removeEventListener('focus', sync); }; }, []);
 const [tLine, setTLine] = useState(''), [tBy, setTBy] = useState<'day' | 'week'>('day'), [sel, setSel] = useState(-1);
 const [pLine, setPLine] = useState(''), [pRange, setPRange] = useState<'rep' | '7' | '14' | 'all'>('rep');
 const [allTurns, setAllTurns] = useState(false), [histOpen, setHistOpen] = useState(false);
 const inputs = useRef<Record<FileKind, HTMLInputElement | null>>({ prod: null, qual: null, stops: null });

 const maps = useMemo(() => (['prod', 'qual', 'stops'] as FileKind[]).map(k => slots[k] ? mapColumns(k, slots[k]!.grid.headers, over[k]) : null), [slots, over]);
 const [filesOpen,setFilesOpen]=useState(false);
 const reads=useRef({prod:0,qual:0,stops:0});
 const [loading,setLoading]=useState({prod:false,qual:false,stops:false});
 const kinds:FileKind[]=['prod','qual','stops'];
 const problems=useMemo(()=>kinds.map((k,i)=>{
  const m=maps[i], slot=slots[k];
  return slot&&m&&!m.missing.length?invalidCell(k,slot.grid,m.map):null;
 }),[slots,maps]);
 const ready=slots.prod&&slots.qual&&!maps.some(m=>m?.missing.length)&&!problems.some(Boolean)&&!Object.values(loading).some(Boolean);
 const res = useMemo(() => ready ? consolidate(slots.prod!.grid, slots.qual!.grid, slots.stops && !maps[2]?.missing.length ? slots.stops.grid : null, limit / 100, over) : null, [slots, limit, ready, maps, over]);
 const allSample = !!(slots.prod?.sample && slots.qual?.sample && (!slots.stops || slots.stops.sample));
 // Lo que está en pantalla se ve en la tendencia aunque no se haya guardado (punto hueco).
 const cur = useMemo(() => res ? toHistory(res, allSample) : null, [res, allSample]);
 const view = useMemo(() => cur ? saveTurns(hist, cur) : hist, [hist, cur]);
 const unsaved = useMemo(() => cur && view !== hist ? unsavedDays(hist, cur) : new Set<string>(), [hist, cur, view]);
 const viewLines = useMemo(() => [...new Set(view.shifts.map(s => s.linea))].sort(), [view]);
 const pts = useMemo(() => trend(view.shifts, tBy, tLine || undefined), [view, tBy, tLine]);
 const selIdx = sel < 0 || sel >= pts.length ? pts.length - 1 : sel;
 const lastDay = view.shifts.reduce((m, s) => s.fecha > m ? s.fecha : m, '');
 const pSource: History | null = pRange === 'rep' ? cur : view;
 const pFrom = pRange === '7' || pRange === '14' ? addDays(lastDay, 1 - Number(pRange)) : undefined;
 const pareto = useMemo(() => pSource ? stopPareto(pSource, { linea: pLine || undefined, from: pFrom }) : [], [pSource, pLine, pFrom]);
 const paretoMin = pareto.reduce((s, r) => s + r.min, 0), paretoPcs = pareto.reduce((s, r) => s + r.pcs, 0);

 const rejected=res?.lots.reduce((n,l)=>n+(l.rej??0),0)??0;
 const matched = res ? res.lots.filter(l => l.rev !== undefined).length : 0;
 const rules = res ? [...new Set(res.exceptions.map(e => e.rule))] : [];
 // Si el archivo nuevo ya no trae esa regla, el filtro vuelve a «Todas» en vez de esconder todo.
 const rule = rules.includes(filter) ? filter : '';
 const affectedLines = [...new Set(res?.exceptions.map(e=>e.linea).filter(Boolean))].sort();
 const line = affectedLines.includes(lineFilter) ? lineFilter : '';
 const filtered = Boolean(line || rule || scope !== 'all');
 const shown = res ? res.exceptions.filter(e => {
  if ((rule && e.rule !== rule) || (line && e.linea !== line)) return false;
  const done = acts[exId(e)]?.ok;
  if (scope === 'resolved') return done;
  if (scope === 'critical') return !done && e.severity === 'alta';
  return scope !== 'open' || !done;
 }) : [];
 const folioOf = (e: Exception) => { const id = exId(e), box = inbox.find(x => x.ref === id); return box ? { folio: box.folio, taken: !!box.taken } : acts[id]?.folio ? { folio: acts[id].folio!, taken: false } : null; };
 const resolved = res ? res.exceptions.filter(e => acts[exId(e)]?.ok).length : 0;
 const pending = res ? res.exceptions.filter(e => !acts[exId(e)]?.ok && !folioOf(e)).length : 0;
 const setAct = (id: string, p: Partial<Act>) => setStore(s => ({ ...s, acts: { ...s.acts, [id]: { ...s.acts[id], ...p, at: Date.now() } } }));
 const toggle = (id: string) => setAct(id, { ok: !acts[id]?.ok });
 // Mandar a Incidencias por turno: se propone el folio que sigue en Incidencias por turno y se deja en el buzón que Incidencias por turno lee al abrirse.
 function send(e: Exception) {
  const id = exId(e), box = readInbox(), saved = parse(TURNO_KEY);
  const ids: string[] = Array.isArray(saved?.items) ? saved.items.map((i: { id: string }) => String(i.id)) : relevoSample().map(i => i.id);
  const f = exToFolio(e, acts[id]?.note), folio = proposeFolio(ids, box);
  const next = [...box.filter(x => x.ref !== id), { ref: id, folio, ...f, at: Date.now(), from: 'Reportes de producción' }];
  try { localStorage.setItem(INBOX_KEY, JSON.stringify(next)); } catch { return setNote(t('No se pudo enviar a Incidencias por turno: almacenamiento del navegador lleno.', 'Could not send to Shift incidents: browser storage is full.')); }
  setInbox(next); setAct(id, { folio }); setNote(t(`${folio} enviado a Incidencias por turno.`,`${folio} sent to Shift incidents.`));
 }
 function exportExceptions(rows: Exception[]) {
  if (!res) return;
  const csv = exportCsv([t('severidad', 'severity'), t('excepción', 'exception'), t('dónde', 'where'), t('resuelta', 'resolved'), t('nota', 'note'), t('folio en Incidencias por turno', 'Shift incidents ticket')], rows.map(e => { const a = acts[exId(e)]; return [e.severity === 'alta' ? t('Alta','High') : t('Media','Medium'), exShow(e,es).text, exShow(e,es).where, a?.ok ? t('sí', 'yes') : 'no', a?.note ?? '', folioOf(e)?.folio ?? '']; }));
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = rows === res.exceptions ? 'excepciones_planta.csv' : 'excepciones_filtradas.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
 }
 const stopTotal = res ? res.pareto.reduce((s, p) => s + p[1], 0) : 0;
 const defects = useMemo(() => res ? defectPareto(res) : [], [res]), defMax = defects[0]?.[1] ?? 1, defTotal = defects.reduce((s, d) => s + d[1], 0);
 const planGoal = res && res.lines.length ? res.lines.reduce((s, l) => s + goalOf(l.linea) * l.prog, 0) / (res.lines.reduce((s, l) => s + l.prog, 0) || 1) : .85;
 const trendGoal = tLine ? goalOf(tLine) : planGoal;

 // Columnas: lo que se asigna a mano se recuerda por la firma de los encabezados y por el nombre del archivo.
 function assign(k: FileKind, f: Field, idx: number | null) {
  const next = { ...over[k] }; if (idx === null) delete next[f]; else next[f] = idx;
  setOver(o => ({ ...o, [k]: next })); setRecalled(r => ({ ...r, [k]: null }));
  const s = slots[k]; if (s && !s.sample) setStore(st => ({ ...st, maps: rememberMap(st.maps, k, s.name, s.grid.headers, next) }));
 }
 function forget(k: FileKind) {
  const s = slots[k];
  setOver(o => ({ ...o, [k]: {} })); setRecalled(r => ({ ...r, [k]: null }));
  if (s && !s.sample) setStore(st => ({ ...st, maps: rememberMap(st.maps, k, s.name, s.grid.headers, {}) }));
 }
 async function load(kind: FileKind, file: File | undefined, sheet?:string) {
  if (!file) return;
  const read=++reads.current[kind];
  setFilesOpen(true);
  setLoading(prev=>({...prev,[kind]:true}));
  try {
   const table=await readTable(file,sheet);
   if(reads.current[kind]!==read)return;
   const fit = fitGrid(kind, table), back = recallMap(store.maps, kind, file.name, fit.grid.headers);
   if(!fit.grid.rows.length)throw Error('EMPTY');
   setFilter('');setScope('all');setLineFilter('');setPLine('');setTLine('');setSel(-1);setPRange('rep');
   // Un archivo propio saca a los de ejemplo: cruzar tu producción con calidad o paros inventados da un OEE que no es de nadie.
   const drop = (x: Slot | null) => (x?.sample ? null : x);
   setSlots(s => ({ prod: drop(s.prod), qual: drop(s.qual), stops: drop(s.stops), [kind]: { file, sheet:table.sheet, sheets:table.sheets, name: file.name, grid: fit.grid, sample: false, titleRows: fit.titleRows, totalRows: fit.totalRows } }));
   setOver(o => ({ ...o, [kind]: back?.over ?? {} })); setRecalled(r => ({ ...r, [kind]: back?.by ?? null })); setErr(''); setRun(r => r + 1);
  } catch {
   if(reads.current[kind]===read)setErr(t(`No se cargó ${file.name}. Revisa que la hoja tenga encabezados y datos. Se conservó la selección anterior.`,`Could not load ${file.name}. Check for headers and data rows. The previous selection was kept.`));
  } finally {
   if(reads.current[kind]===read)setLoading(prev=>({...prev,[kind]:false}));
  }
 }
 async function sampleXlsx(kind: FileKind) {
  const XLSX = await import('xlsx'); const g = parseCsv(SAMPLES[kind][1]);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([g.headers, ...g.rows.map(r => r.map(v => (/^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v)))]), 'Datos');
  XLSX.writeFile(wb, SAMPLES[kind][0].replace(/\.\w+$/, '.xlsx'));
 }
 const day = (d: string, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) => d ? new Date(`${d}T12:00:00`).toLocaleDateString(es ? 'es-MX' : 'en-US', o) : '—';
 const short = (d: string) => day(d, { day: 'numeric', month: 'short' });
 const ptLabel = (p: TrendPoint) => tBy === 'week' ? t(`sem ${short(p.key)}`, `wk ${short(p.key)}`) : short(p.key);
 const isUnsaved = (p: TrendPoint) => [...unsaved].some(d => d >= p.from && d <= p.to);
 const rangeName = pRange === 'rep' ? t('turno actual', 'current shift') : pRange === 'all' ? t('todo el histórico', 'all history') : t(`últimos ${pRange} días`, `last ${pRange} days`);
 const causeName = (c: string) => c === NO_CAUSE ? t('Sin causa', 'No cause') : c;

 async function report() {
  if (!res) return;
  const XLSX = await import('xlsx'); const wb = XLSX.utils.book_new();
  const r4 = (n: number) => Number.isFinite(n) ? Math.round(n * 1000) / 10 : '';
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[t('Línea', 'Line'), 'OEE %', t('Disponibilidad %', 'Availability %'), t('Rendimiento %', 'Performance %'), t('Calidad %', 'Quality %'), t('Piezas', 'Parts'), t('Rechazadas', 'Rejected'), t('Min programados', 'Scheduled min'), t('Min de paro', 'Stop min')], ...res.lines.map(l => [l.linea, r4(l.oee), r4(l.A), r4(l.R), r4(l.Q), l.prod, l.rej, l.prog, Number.isFinite(l.stops) ? l.stops : '']), ['Total', r4(res.total.oee), r4(res.total.A), r4(res.total.R), r4(res.total.Q)]]), 'OEE');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[t('Severidad', 'Severity'), t('Excepción', 'Exception'), t('Dónde', 'Where'), t('Resuelta', 'Resolved'), t('Nota', 'Note'), t('Folio en Incidencias por turno', 'Incidencias por turno ticket')], ...res.exceptions.map(e => { const a = acts[exId(e)]; return [e.severity === 'alta' ? t('Alta','High') : t('Media','Medium'), exShow(e,es).text, exShow(e,es).where, a?.ok ? t('sí', 'yes') : 'no', a?.note ?? '', folioOf(e)?.folio ?? '']; })]), t('Excepciones', 'Exceptions'));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['fecha', 'turno', 'linea', 'lote', 'plan', 'producidas', 'revisadas', 'rechazadas', 'rechazo %', 'defecto'], ...res.lots.map(l => [l.fecha, l.turno, l.linea, l.lote, l.plan, l.prod, l.rev ?? '', l.rej ?? '', l.rev ? r4((l.rej ?? 0) / l.rev) : '', l.defecto ?? ''])]), 'Consolidado');
  const own = cur ? stopPareto(cur) : [];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[t('Causa', 'Cause'), t('Minutos', 'Minutes'), t('Veces', 'Times'), t('% acumulado', 'Cumulative %'), t('Piezas no producidas', 'Parts not made')], ...own.map(p => [causeName(p.causa), p.min, p.n, r4(p.cum), p.pcs])]), t('Paros', 'Stops'));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[t('Defecto', 'Defect'), t('Piezas rechazadas', 'Rejected parts'), t('% acumulado', 'Cumulative %')], ...defects.map((d, i) => [d[0], d[1], r4(defects.slice(0, i + 1).reduce((s, x) => s + x[1], 0) / (defTotal || 1))])]), t('Defectos', 'Defects'));
  const daily = viewLines.flatMap(l => trend(view.shifts, 'day', l).map(p => ({ l, p }))).sort((a, b) => a.p.key.localeCompare(b.p.key) || a.l.localeCompare(b.l));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[t('Fecha', 'Date'), t('Línea', 'Line'), t('Turnos', 'Shifts'), 'OEE %', t('Disponibilidad %', 'Availability %'), t('Rendimiento %', 'Performance %'), t('Calidad %', 'Quality %'), t('Piezas', 'Parts'), t('Min de paro', 'Stop min')], ...daily.map(({ l, p }) => [p.key, l, p.turns, r4(p.oee), r4(p.A), r4(p.R), r4(p.Q), p.prod, Number.isFinite(p.stops) ? p.stops : ''])]), t('Histórico', 'History'));
  XLSX.writeFile(wb, 'reporte_planta.xlsx'); setNote(t('Excel descargado: 6 hojas.', 'Excel downloaded: 6 sheets.'));
 }
 function save() {
  if (!cur) return;
  if (cur.shifts.some(s => s.demo) && !demoOnly(hist) && hist.shifts.length) return setNote(t('Los datos de ejemplo no se guardan junto a turnos reales.', 'Sample data is not saved with real shifts.'));
  setStore(s => ({ ...s, hist: saveTurns(s.hist, cur) })); setNote(t('Turno guardado en el historial.', 'Shift saved to history.'));
 }

 // La hoja de la junta: OEE, tendencia de dos semanas, top 3 del Pareto y lo que sigue abierto.
 function printReport(r: Result) {
  const days = [...new Set(r.lots.map(l => l.fecha).filter(Boolean))].sort(), from = days[0] ?? '', to = days[days.length - 1] ?? '';
  const open = r.exceptions.filter(e => !acts[exId(e)]?.ok), done = r.exceptions.filter(e => acts[exId(e)]?.ok);
  const cls = (v: number, g: number) => v >= g ? 'ok' : v >= g - .2 ? 'warn' : 'bad';
  const files = (['prod', 'qual', 'stops'] as FileKind[]).map(k => slots[k]?.name).filter(Boolean).join(' · ');
  const last = trend(view.shifts, 'day').slice(-14), top3 = pareto.slice(0, 3);
  // Va a papel: tinta sobre blanco, como el resto de la hoja.
  const W = 680, H = 120, pad = 30, xs = (i: number) => pad + (last.length < 2 ? (W - 2 * pad) / 2 : i * (W - 2 * pad) / (last.length - 1));
  const lo = Math.floor(Math.min(planGoal, ...last.map(p => p.oee)) * 20) / 20, hi = Math.ceil(Math.max(planGoal, ...last.map(p => p.oee)) * 20) / 20, ys = (v: number) => 10 + (H - 34) * (1 - (v - lo) / (hi - lo || 1));
  const svg = last.length > 1 ? `<figure><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="JetBrains Mono, Consolas, monospace" font-size="10">
<line x1="${pad}" x2="${W - pad}" y1="${ys(planGoal)}" y2="${ys(planGoal)}" stroke="#4a4c46" stroke-dasharray="4 3"/><text x="${W - pad + 4}" y="${ys(planGoal) + 3}" fill="#4a4c46">${Math.round(planGoal * 100)}%</text>
<path d="${last.map((p, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)} ${ys(p.oee).toFixed(1)}`).join(' ')}" fill="none" stroke="#1c1d1a" stroke-width="1.6"/>
${last.map((p, i) => `<circle cx="${xs(i)}" cy="${ys(p.oee)}" r="2.8" fill="${p.oee < planGoal ? '#8f2a1d' : '#1c1d1a'}"/><text x="${xs(i)}" y="${H - 6}" text-anchor="middle" fill="#4a4c46">${esc(day(p.key, { day: 'numeric', month: 'numeric' }))}</text>`).join('')}
<text x="2" y="${ys(hi) + 3}" fill="#4a4c46">${Math.round(hi * 100)}</text><text x="2" y="${ys(lo) + 3}" fill="#4a4c46">${Math.round(lo * 100)}</text></svg></figure>` : '';
  printDoc(t('Reporte de planta', 'Plant report'), `
<header><div><h1>${t('Reporte de planta', 'Plant report')}</h1><p>${esc(from === to ? day(from) : `${day(from)} – ${day(to)}`)} · ${r.lots.length} ${t('lotes', 'batches')}</p></div><small>${esc(files)}<br>${t('Impreso', 'Printed')} ${esc(new Date().toLocaleString(es ? 'es-MX' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' }))}</small></header>
${r.hasStops ? '' : `<p class="note">${t('Sin reporte de paros: disponibilidad no calculada. El OEE sale de piezas buenas × ciclo ideal ÷ tiempo programado.', 'No downtime report: availability not computed. OEE comes from good parts × ideal cycle ÷ scheduled time.')}</p>`}
<dl class="kpis"><div><dt>OEE</dt><dd class="${cls(r.total.oee, planGoal)}">${pct(r.total.oee)}</dd></div><div><dt>${t('Disponibilidad', 'Availability')}</dt><dd>${pct(r.total.A)}</dd></div><div><dt>${t('Rendimiento', 'Performance')}</dt><dd>${pct(r.total.R)}</dd></div><div><dt>${t('Calidad', 'Quality')}</dt><dd>${pct(r.total.Q)}</dd></div></dl>
<h2>${t('OEE por línea', 'OEE by line')}</h2>
<table><thead><tr><th>${t('Línea', 'Line')}</th><th class="n">OEE</th><th class="n">${t('Meta', 'Goal')}</th><th class="n">${t('Disp.', 'Avail.')}</th><th class="n">${t('Rend.', 'Perf.')}</th><th class="n">${t('Cal.', 'Qual.')}</th><th class="n">${t('Piezas', 'Parts')}</th><th class="n">${t('Rechazadas', 'Rejected')}</th><th class="n">${t('Min de paro', 'Stop min')}</th></tr></thead><tbody>
${r.lines.map(l => `<tr><td>${esc(l.linea)}</td><td class="n ${cls(l.oee, goalOf(l.linea))}">${pct(l.oee)}</td><td class="n">${Math.round(goalOf(l.linea) * 100)} %</td><td class="n">${pct(l.A)}</td><td class="n">${pct(l.R)}</td><td class="n">${pct(l.Q)}</td><td class="n">${l.prod.toLocaleString('es-MX')}</td><td class="n">${l.rej}</td><td class="n">${mins(l.stops)}</td></tr>`).join('')}
</tbody></table>
${svg ? `<h2>${t('OEE de planta, últimos 14 días', 'Plant OEE, last 14 days')}${demoOnly(view) ? t(' (ejemplo)', ' (sample)') : ''}</h2>${svg}<p class="note">${t('Punteada: meta. Rojo: bajo meta.', 'Dashed: goal. Red: below goal.')}</p>` : ''}
<h2>${t('Paros principales', 'Top downtime causes')} · ${esc(rangeName)}${pLine ? ` · ${esc(pLine)}` : ''}</h2>
${top3.length ? `<table><thead><tr><th>${t('Causa', 'Cause')}</th><th class="n">${t('Minutos', 'Minutes')}</th><th class="n">${t('Veces', 'Times')}</th><th class="n">${t('% acumulado', 'Cumulative %')}</th><th class="n">${t('Piezas no producidas', 'Parts not made')}</th></tr></thead><tbody>${top3.map(p => `<tr><td>${esc(causeName(p.causa))}</td><td class="n">${p.min}</td><td class="n">${p.n}</td><td class="n">${Math.round(p.cum * 100)} %</td><td class="n">${p.pcs.toLocaleString('es-MX')}</td></tr>`).join('')}</tbody></table><p class="note">${t(`Total: ${paretoMin} min, ${paretoPcs.toLocaleString('es-MX')} piezas no producidas.`, `Total: ${paretoMin} min, ${paretoPcs.toLocaleString('en-US')} parts not made.`)}</p>` : `<p class="note">${t('Sin paros registrados.', 'No stops recorded.')}</p>`}
<h2>${t('Excepciones abiertas', 'Open exceptions')} (${open.length} ${t('de', 'of')} ${r.exceptions.length})</h2>
${open.length ? `<table><thead><tr><th>${t('Severidad', 'Severity')}</th><th>${t('Excepción', 'Exception')}</th><th>${t('Dónde', 'Where')}</th><th>${t('Folio', 'Ticket')}</th></tr></thead><tbody>${open.map(e => `<tr><td class="${e.severity === 'alta' ? 'bad' : 'warn'}">${e.severity === 'alta' ? t('Alta', 'High') : t('Media', 'Medium')}</td><td>${esc(e.text[L])}</td><td>${esc(e.where)}</td><td>${esc(folioOf(e)?.folio ?? '—')}</td></tr>`).join('')}</tbody></table>` : `<p class="ok">${t('Todas resueltas.', 'All resolved.')}</p>`}
${done.length ? `<h2>${t('Resueltas', 'Resolved')} (${done.length})</h2><table><tbody>${done.map(e => `<tr><td>${esc(e.text[L])}</td><td>${esc(e.where)}</td><td>${esc(acts[exId(e)]?.note || '—')}</td></tr>`).join('')}</tbody></table>` : ''}
<div class="sign"><div>${t('Supervisor de producción', 'Production supervisor')}</div><div>${t('Calidad', 'Quality')}</div></div>`, lang);
 }

 // Turnos guardados, del más reciente al más viejo, con el OEE de planta y de cada línea.
 const turns = useMemo(() => {
  const g = new Map<string, typeof hist.shifts>();
  hist.shifts.forEach(s => { const k = `${s.fecha}|${s.turno}`; g.set(k, [...(g.get(k) ?? []), s]); });
  return [...g].map(([k, xs]) => { const [fecha, turno] = k.split('|'); return { k, fecha, turno, o: oeeOf(xs), lines: Object.fromEntries(xs.map(x => [x.linea, oeeOf([x]).oee])) as Record<string, number> }; })
   .sort((a, b) => b.fecha.localeCompare(a.fecha) || ['Nocturno', 'Vespertino', 'Matutino'].indexOf(a.turno) - ['Nocturno', 'Vespertino', 'Matutino'].indexOf(b.turno));
 }, [hist]);
 const histLines = [...new Set(hist.shifts.map(s => s.linea))].sort();
 const sp = pts[selIdx];

 const dates=[...new Set(res?.lots.map(l=>l.fecha))].sort();
 const period=dates.length>1?day(dates[0])+' – '+day(dates[dates.length-1]):day(dates[0]);
 return <div className="pl">
  <header className="pl-heading">
   <h2>{t('Resumen de producción','Production overview')}</h2>
   {res&&<p>{period} · {res.lines.length} {res.lines.length===1?t('línea','line'):t('líneas','lines')}</p>}
  </header>
  <details className="pl-sources" open={filesOpen} onToggle={e=>setFilesOpen(e.currentTarget.open)}>
   <summary><strong>{t('Cargar reportes','Load reports')}</strong><span>{allSample?t('Ejemplo','Sample'):kinds.filter(k=>slots[k]).length+' / 3'} · CSV / Excel</span></summary>
  <div className="pl-files">
   {(['prod', 'qual', 'stops'] as FileKind[]).map((k, i) => {
    const s = slots[k], m = maps[i];
    return <div key={k} className={`pl-file${m?.missing.length ? ' bad' : s ? ' ok' : ''}`} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); void load(k, e.dataTransfer.files?.[0]); }}>
     <span className="pl-file-kind">{[t('1 · Producción', '1 · Production'), t('2 · Calidad', '2 · Quality'), t('3 · Detenciones (opcional)', '3 · Stops (optional)')][i]}</span>
     <div className="pl-file-name">{s && /\.xlsx?$/i.test(s.name) ? <FileXls size={26} weight="duotone"/> : <FileCsv size={26} weight="duotone"/>}<div><strong>{s?.name ?? t('Sin archivo', 'No file')}</strong><small>{s ? `${s.grid.rows.length} ${t('filas', 'rows')}${s.sample ? t(' · ejemplo', ' · sample') : ''}` : ''}</small></div></div>
     {loading[k]&&<p role="status">{t('Leyendo archivo…','Reading file…')}</p>}
     {s?.sheets&&s.sheets.length>1&&<label className="pl-sheet">{t('Hoja','Sheet')}<select value={s.sheet} onChange={e=>void load(k,s.file,e.target.value)}>{s.sheets.map(name=><option key={name}>{name}</option>)}</select></label>}
     {problems[i]&&<p role="alert" className="pl-cell-error">{t('Dato inválido','Invalid value')} · {FIELD_NAMES[problems[i]!.field][L]} · {t('registro','record')} {problems[i]!.index+1}</p>}
     {s && (s.titleRows || s.totalRows) ? <p className="pl-fit">{[s.titleRows ? t(`Empecé en la fila ${s.titleRows + 1}`, `Started at row ${s.titleRows + 1}`) : '', s.totalRows ? t(`sin ${s.totalRows === 1 ? 'la fila' : `las ${s.totalRows} filas`} de totales`, `without the ${s.totalRows} total row${s.totalRows === 1 ? '' : 's'}`) : ''].filter(Boolean).join(' · ')}</p> : null}
     {m && m.missing.length > 0 && s && <div className="pl-miss"><p><WarningCircle size={15}/>{t(`Faltan ${m.missing.length} columnas. Dime cuál es cuál:`, `${m.missing.length} columns missing. Map them:`)}</p>
      {m.missing.map(f => <label key={f}><span>{FIELD_NAMES[f][L]}</span><select value="" onChange={e => assign(k, f, e.target.value === '' ? null : Number(e.target.value))}><option value="">{t('Elegir columna…', 'Choose column…')}</option>{s.grid.headers.map((h, j) => <option key={j} value={j} disabled={Object.values(m.map).includes(j)}>{h || `${t('columna', 'column')} ${j + 1}`}</option>)}</select></label>)}</div>}
     {Object.keys(over[k]).length > 0 && !m?.missing.length && <p className="pl-mapped"><CheckCircle size={15}/>{recalled[k] ? t(`Columnas asignadas a mano, recuperadas por ${recalled[k] === 'firma' ? 'encabezados' : 'nombre de archivo'}.`, `Columns assigned by hand, recalled by ${recalled[k] === 'firma' ? 'headers' : 'file name'}.`) : t('Columnas asignadas a mano.', 'Columns assigned by hand.')} <button className="pl-link" onClick={() => forget(k)}>{t('Olvidar', 'Forget')}</button></p>}
     {s && m && !m.missing.length && <details className="pl-colmap"><summary>{t('Columnas', 'Columns')}</summary>
      {fieldsOf(k).map(f => { const j = m.map[f]; return <label key={f}><span>{FIELD_NAMES[f][L]}</span><select value={j ?? ''} onChange={e => assign(k, f, e.target.value === '' ? null : Number(e.target.value))}><option value="">{t('— ninguna —', '— none —')}</option>{s.grid.headers.map((h, x) => <option key={x} value={x}>{h || `${t('columna', 'column')} ${x + 1}`}</option>)}</select><small>{j !== undefined ? (s.grid.rows[0]?.[j] || '—') : ''}</small></label>; })}
     </details>}
     <input ref={el => { inputs.current[k] = el; }} type="file" accept={TABLE_ACCEPT} hidden onChange={e => { void load(k, e.target.files?.[0]); e.target.value = ''; }}/>
     <div className="pl-file-actions"><button className="dw-primary" onClick={() => inputs.current[k]?.click()}>{t('Cargar archivo', 'Load file')}</button><button className="pl-link" onClick={() => void sampleXlsx(k)}>{t('Ejemplo .xlsx', 'Sample .xlsx')}</button>
     {k==='stops'&&s&&!s.sample&&<button className="pl-link" disabled={loading[k]} onClick={()=>{setSlots(v=>({...v,stops:null}));setErr('')}}>{t('Quitar','Remove')}</button>}</div>
    </div>;
   })}
  </div>
  </details>
  {err && <p className="pl-err" role="alert">{err}</p>}
  {(!slots.prod||!slots.qual) && !err && <p className="pl-err">{t('Carga producción y calidad para consolidar el turno.', 'Load production and quality to consolidate the shift.')}</p>}
  {!allSample && <p className="pl-own">{t('Tus archivos no se mezclan con los de ejemplo.', 'Your files are not mixed with the sample ones.')} <button className="pl-link" onClick={() => { kinds.forEach(k=>{reads.current[k]++});setLoading({prod:false,qual:false,stops:false});setFilter('');setLineFilter('');setScope('all');setSlots(sampleSlots()); setOver({ prod: {}, qual: {}, stops: {} }); setRecalled({ prod: null, qual: null, stops: null }); setErr(''); setRun(r => r + 1); }}>{t('Volver al ejemplo', 'Back to sample')}</button></p>}

  {res && <div className="pl-out" key={run}>
   <section className="pl-summary">
    <div className="pl-total"><Ring value={res.total.oee} size={126} label={t('OEE planta', 'Plant OEE')} goal={planGoal}/><p>{t('Meta', 'Goal')} {Math.round(planGoal * 100)} % · <b className={res.total.oee >= planGoal ? 'up' : 'down'}>{res.total.oee >= planGoal ? '+' : '−'}{Math.abs((res.total.oee - planGoal) * 100).toFixed(1)} pts</b></p></div>
    <dl className="pl-kpis">
     <div><dt>{t('Lotes cruzados', 'Batches matched')}</dt><dd>{matched}<small>/{res.lots.length}</small></dd></div>
     <div className={res.exceptions.length ? 'warn' : ''}><dt>{t('Excepciones', 'Exceptions')}</dt><dd>{res.exceptions.length}</dd></div>
     <div><dt>{t('Min de paro', 'Stop min')}</dt><dd>{res.hasStops ? stopTotal : '—'}</dd></div>
     <div><dt><span className="pl-key">{t('Rechazadas','Rejected')}</span></dt><dd>{matched?rejected.toLocaleString(es?'es-MX':'en-US'):'—'}</dd></div>
    </dl>
    {!res.hasStops && <p className="pl-nostops" role="note"><WarningCircle size={15} aria-hidden="true"/>{t('Sin reporte de paros, el OEE combina disponibilidad y rendimiento.', 'Without downtime data, OEE combines availability and performance.')}</p>}
   </section>

   <h3 className="pl-h">{t('OEE por línea', 'OEE by line')}</h3>
   <div className="pl-lines">{res.lines.map((l, i) => <LineCard key={l.linea} l={l} es={es} i={i} goal={goalOf(l.linea)} onGoal={g => setStore(s => ({ ...s, goals: { ...s.goals, [l.linea]: g } }))}/>)}</div>

   <div className="pl-split">
    <section className="pl-ex">
     <h3 className="pl-h">{t('Excepciones', 'Exceptions')}<em className={`pl-chip ${pending ? 'warn' : 'ok'}`}>{pending ? t(`${pending} abiertas`, `${pending} open`) : t('Sin abiertas', 'None open')}</em></h3>
     <label className="pl-limit"><span className="pl-key">{t('Rechazo máximo', 'Max rejection')}</span> <input type="range" min={1} max={8} step={0.5} value={limit} onChange={e => setLimit(+e.target.value)}/><b>{limit} %</b></label>
     <div className="pl-scope">
      <select value={scope} aria-label={t('Estado de las excepciones','Exception status')} onChange={e=>setScope(e.target.value)}>
       <option value="all">{t('Todos los estados','All statuses')}</option>
       <option value="open">{t('Pendientes','Open')}</option>
       <option value="critical">{t('Pendientes de alta prioridad','High priority, open')}</option>
       <option value="resolved">{t('Resueltas','Resolved')}</option>
      </select>
      <select aria-label={t('Línea de la excepción','Exception line')} value={line} onChange={e=>setLineFilter(e.target.value)}>
       <option value="">{t('Todas las líneas','All lines')}</option>
       {affectedLines.map(l=><option key={l} value={l}>{l}</option>)}
      </select>
     </div>
     <div className="pl-filter">{['', ...rules].map(r => <button key={r || 'all'} aria-pressed={rule === r} onClick={() => setFilter(r)}>{r ? (RULE_NAMES[r]?.[L] ?? r) : t(`Todas (${res.exceptions.length})`, `All (${res.exceptions.length})`)}</button>)}</div>
     <p className="pl-progress"><span><i style={{ width: `${res.exceptions.length ? resolved / res.exceptions.length * 100 : 100}%` }}/></span>{t(`${resolved} de ${res.exceptions.length} resueltas`, `${resolved} of ${res.exceptions.length} resolved`)}<button className="pl-link" onClick={()=>exportExceptions(res.exceptions)}>{t('Exportar CSV', 'Export CSV')}</button></p>
     {filtered && <div className="pl-scope">
      <span role="status">{shown.length} {t('de','of')} {res.exceptions.length}</span>
      <button className="pl-link" onClick={()=>{setScope('all');setFilter('');setLineFilter('')}}>{t('Limpiar filtros','Clear filters')}</button>
      {shown.length>0 && <button className="pl-link" onClick={()=>exportExceptions(shown)}>{t('Exportar selección','Export selection')}</button>}
     </div>}
     <ol>{shown.map((e, i) => { const id = exId(e), a = acts[id], f = folioOf(e); return <li key={id} className={`sev-${e.severity}${a?.ok ? ' is-done' : ''}`} style={{ ['--i' as string]: i }}>
      <span>{e.severity === 'alta' ? t('Alta', 'High') : t('Media', 'Medium')}</span>
      <div className="pl-ex-body"><strong>{exShow(e, es).text}</strong><small>{exShow(e, es).where}</small>
       {f && <p className="pl-sent">{t('Folio', 'Ticket')} <b>{f.folio}</b>{f.taken ? t(' registrado en Incidencias por turno', ' logged in Shift incidents') : t(' pendiente en Incidencias por turno', ' pending in Shift incidents')} · <a href={RELEVO}>{t('Abrir Incidencias por turno', 'Open Shift incidents')}<ArrowSquareOut size={13} aria-hidden="true"/></a></p>}
       {a?.ok && <label className="pl-exnote"><span>{t('Nota', 'Note')}</span><input value={a.note ?? ''} maxLength={160} placeholder={t('Acción tomada', 'Action taken')} onChange={ev => setAct(id, { note: ev.target.value })}/></label>}
      </div>
      <div className="pl-ex-do">
       <label className="pl-check"><input type="checkbox" checked={!!a?.ok} onChange={() => toggle(id)}/><span>{t('Resuelta', 'Resolved')}</span></label>
       {!f && <button className="pl-send" onClick={() => send(e)}>{t('Enviar a Incidencias por turno', 'Send to Shift incidents')}</button>}
      </div>
     </li>; })}</ol>
     {!shown.length && res.exceptions.length>0 && <p>{t('No hay excepciones con estos filtros.','No exceptions match these filters.')}</p>}
     {!res.exceptions.length && <p className="pl-ok"><CheckCircle size={18}/>{t('Sin excepciones.', 'No exceptions.')}</p>}
    </section>
    <section className="pl-side">
     {defects.length > 0 && <><h3 className="pl-h">{t('Rechazo por defecto', 'Rejects by defect')}</h3>
     <ol className="pl-defects">{defects.map(([d, n], i) => <li key={d} style={{ ['--i' as string]: i }}><span>{d}</span><i><b style={{ width: `${n / defMax * 100}%` }}/></i><em>{n} {t('pzas', 'pcs')}</em><small>{Math.round(defects.slice(0, i + 1).reduce((s, x) => s + x[1], 0) / defTotal * 100)} %</small></li>)}</ol></>}
     <h3 className="pl-h pl-h-shift">{t('Por turno', 'By shift')}</h3>
     <table className="pl-shifts"><thead><tr><th scope="col">{t('Turno', 'Shift')}</th><th scope="col">{t('Plan', 'Plan')}</th><th scope="col"><span className="pl-key">{t('Rechazo', 'Rejected')}</span></th><th scope="col">{t('Paro', 'Stops')}</th></tr></thead>
      <tbody>{res.shifts.map(sh => { const plan = sh.plan ? sh.prod / sh.plan : 0, rej = sh.rev ? sh.rej / sh.rev : 0;
       const worst = (k: 'plan' | 'rej' | 'stops') => res.shifts.length > 1 && (k !== 'stops' || res.hasStops) && res.shifts.every(o => k === 'plan' ? (o.plan ? o.prod / o.plan : 0) >= plan : k === 'rej' ? (o.rev ? o.rej / o.rev : 0) <= rej : o.stops <= sh.stops);
       const mark = (k: 'plan' | 'rej' | 'stops') => worst(k) ? { className: 'worst', title: t('Peor turno', 'Worst shift') } : {};
       return <tr key={sh.turno}><th scope="row">{es ? sh.turno : SHIFT_EN[sh.turno] ?? sh.turno}<small>{sh.lots} {t('lotes', 'batches')}</small></th>
        <td {...mark('plan')}><i style={{ width: `${Math.min(100, plan * 100)}%` }}/>{pct(plan)}</td><td {...mark('rej')}>{pct(rej)}</td><td {...mark('stops')}>{res.hasStops ? `${sh.stops} min` : '—'}</td></tr>; })}</tbody></table>
    </section>
   </div>

   <section className="pl-pareto" aria-labelledby="pl-pareto-h">
    <h3 className="pl-h" id="pl-pareto-h">{t('Pareto de paros', 'Downtime Pareto')}</h3>
    <div className="pl-seg-row">
     <div className="pl-seg" role="group" aria-label={t('Línea', 'Line')}>{['', ...viewLines].map(l => <button key={l || 'all'} aria-pressed={pLine === l} onClick={() => setPLine(l)}>{l || t('Todas', 'All')}</button>)}</div>
     <div className="pl-seg" role="group" aria-label={t('Rango', 'Range')}>{([['rep', t('Turno', 'Shift')], ['7', t('7 días', '7 days')], ['14', t('14 días', '14 days')], ['all', t('Todo', 'All')]] as const).map(([v, n]) => <button key={v} aria-pressed={pRange === v} onClick={() => setPRange(v)}>{n}</button>)}</div>
    </div>
    {pareto.length ? <>
     <p className="pl-pareto-sum"><b>{paretoMin.toLocaleString('es-MX')} min</b> · <b>{paretoPcs.toLocaleString('es-MX')} {t('pzas', 'pcs')}</b> {t('no producidas', 'not made')}{pRange !== 'rep' && pFrom ? ` · ${short(pFrom)} – ${short(lastDay)}` : ''}{pRange !== 'rep' && demoOnly(view) ? t(' · ejemplo', ' · sample') : ''}</p>
     <ParetoChart rows={pareto} es={es}/>
     <div className="pl-scroll"><table className="pl-pareto-table"><thead><tr><th scope="col">#</th><th scope="col">{t('Causa', 'Cause')}</th><th scope="col">Min</th><th scope="col" className="pl-wide">{t('Eventos', 'Events')}</th><th scope="col" className="pl-wide">{t('% acum.', 'Cum. %')}</th><th scope="col" title={t('Minutos ÷ ciclo ideal de la línea', 'Minutes ÷ line ideal cycle')}>{t('Pzas', 'Pcs')}</th></tr></thead>
      <tbody>{pareto.map((r, i) => <tr key={r.causa} className={i < vitalFew(pareto) ? 'vital' : ''}><td>{i + 1}</td><th scope="row">{causeName(r.causa)}<small>{r.lines.join(' · ')}</small></th><td>{r.min}</td><td className="pl-wide">{r.n}</td><td className="pl-wide">{Math.round(r.cum * 100)} %</td><td>{r.pcs.toLocaleString('es-MX')}</td></tr>)}</tbody></table></div>
    </> : pRange === 'rep' && !res.hasStops ? <p className="pl-nostops">{t('Sin reporte de paros: disponibilidad no calculada.', 'No downtime report: availability not computed.')}</p> : <p className="pl-ok">{t('Sin paros en este rango.', 'No stops in this range.')}</p>}
   </section>

   <section className="pl-report">
    <h3 className="pl-h">{t('Cierre de turno', 'Shift close')}</h3>
    <div className="pl-report-actions">
     <button className="dw-primary pl-save" onClick={save}><ClockCounterClockwise size={17}/>{t('Guardar en el historial', 'Save to history')}</button>
     <button onClick={() => printReport(res)}><Printer size={17}/>{t('Imprimir o PDF', 'Print or PDF')}</button>
     <button onClick={() => void report()}><DownloadSimple size={17}/>Excel</button>
     <button onClick={async () => { try { await navigator.clipboard.writeText(summaryText(res, es)); setNote(t('Resumen copiado.', 'Summary copied.')); } catch { setNote(''); } }}><Copy size={17}/>{t('Copiar resumen', 'Copy summary')}</button>
     <a className="pl-wa" href={`https://wa.me/?text=${encodeURIComponent(summaryText(res, es))}`} target="_blank" rel="noreferrer"><WhatsappLogo size={17}/>WhatsApp</a>
    </div>
   </section>
  </div>}
  {note && <p className="pl-note" role="status">{note}</p>}

  {/* El histórico es para revisar tendencias, no para decidir el turno: va plegado al final. */}
  <details className="pl-trend" open={histOpen} onToggle={e => setHistOpen((e.currentTarget as HTMLDetailsElement).open)}>
   <summary className="pl-h"><span className="pl-sum-t">{t('Histórico', 'History')}</span><span>{demoOnly(view) ? t('ejemplo · 3 semanas', 'sample · 3 weeks') : t(`${turns.length} turnos guardados`, `${turns.length} saved shifts`)}</span></summary>
   <div className="pl-seg-row">
    <div className="pl-seg" role="group" aria-label={t('Línea', 'Line')}>{['', ...viewLines].map(l => <button key={l || 'plant'} aria-pressed={tLine === l} onClick={() => setTLine(l)}>{l || t('Planta', 'Plant')}</button>)}</div>
    <div className="pl-seg" role="group" aria-label={t('Agrupar', 'Group')}>{([['day', t('Día', 'Day')], ['week', t('Semana', 'Week')]] as const).map(([v, n]) => <button key={v} aria-pressed={tBy === v} onClick={() => { setTBy(v); setSel(-1); }}>{n}</button>)}</div>
   </div>
   {pts.length > 0 ? <>
    <TrendChart pts={pts} goal={trendGoal} es={es} unsaved={isUnsaved} sel={selIdx} onSel={setSel} label={ptLabel}/>
    {sp && <p className="pl-readout" aria-live="polite"><b>{tBy === 'week' ? `${short(sp.from)} – ${short(sp.to)}` : day(sp.key, { weekday: 'short', day: 'numeric', month: 'short' })}</b><span>OEE {pct(sp.oee)}</span><span>{t('D', 'A')} {pct(sp.A)}</span><span>R {pct(sp.R)}</span><span>{t('C', 'Q')} {pct(sp.Q)}</span><span>{sp.prod.toLocaleString('es-MX')} {t('pzas', 'pcs')} · {Number.isFinite(sp.stops) ? `${sp.stops} min ${t('de paro', 'stopped')}` : t('sin reporte de paros', 'no downtime report')}</span>{isUnsaved(sp) && <em>{t('sin guardar', 'not saved')}</em>}</p>}
    <p className="pl-shift-note">{t(`Punteada: meta ${Math.round(trendGoal * 100)} % · rojo: bajo meta · hueco: sin guardar`, `Dashed: ${Math.round(trendGoal * 100)}% goal · red: below goal · hollow: not saved`)}</p>
   </> : <p className="pl-ok">{t('Sin turnos guardados.', 'No saved shifts.')}</p>}

   {turns.length > 0 && <div className="pl-history">
    <h4 className="pl-sub">{t(`Turnos guardados (${turns.length})`, `Saved shifts (${turns.length})`)}{demoOnly(hist) && <button className="pl-link" onClick={() => setStore(s => ({ ...s, hist: { shifts: [], stops: [] } }))}>{t('Borrar ejemplo', 'Delete sample')}</button>}</h4>
    <div className="pl-scroll"><table>
     <thead><tr><th scope="col">{t('Turno', 'Shift')}</th><th scope="col">OEE</th>{histLines.map(l => <th key={l} scope="col">{l}</th>)}<th scope="col">{t('Min de paro', 'Stop min')}</th><th scope="col"><span className="pl-sr">{t('Borrar', 'Delete')}</span></th></tr></thead>
     <tbody>{(allTurns ? turns : turns.slice(0, 6)).map(h => <tr key={h.k}><th scope="row">{day(h.fecha, { weekday: 'short', day: 'numeric', month: 'short' })}<small>{es ? h.turno : SHIFT_EN[h.turno] ?? h.turno}</small></th>
      <td className={h.o.oee < planGoal ? 'down' : ''}><b>{pct(h.o.oee)}</b></td>
      {histLines.map(n => <td key={n}>{h.lines[n] === undefined ? '—' : pct(h.lines[n])}</td>)}
      <td>{mins(h.o.stops)}</td>
      <td><button className="pl-icon" aria-label={t(`Borrar ${h.fecha} ${h.turno}`, `Delete ${h.fecha} ${h.turno}`)} onClick={() => setStore(s => ({ ...s, hist: dropTurn(s.hist, h.fecha, h.turno) }))}><Trash size={16}/></button></td></tr>)}</tbody>
    </table></div>
    {turns.length > 6 && <button className="pl-more" onClick={() => setAllTurns(a => !a)}>{allTurns ? t('Ver menos', 'Show fewer') : t(`Ver los ${turns.length}`, `Show all ${turns.length}`)}</button>}
   </div>}
  </details>
 </div>;
}
