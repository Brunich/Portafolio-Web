import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle, WarningOctagon, UploadSimple, Copy, Printer, FloppyDisk, Trash, Info } from '@phosphor-icons/react';
import { parseCsv, exportCsv } from './csv';
import { readTable, TABLE_ACCEPT } from './read-file';
import { buildChart, capability, verdict, sampleCsv, findHeader, readMeasures, readSpec, SAMPLE_SPEC, SPEC_MSG, RULES, RULE_SET, MEANING } from './spc-logic';
import type { Chart, Rule } from './spc-logic';
import { esc, printDoc } from './print-doc';
import './spc.css';

// Cota: mediciones de una característica, gráfica X̄-R o I-MR, 4 reglas de Western Electric
// y tendencia de 6 puntos (Nelson), y capacidad contra la tolerancia (Cp, Cpk) con desempeño del periodo (Pp, Ppk).
type Grid = { headers: string[]; rows: string[][] };
type Spec = { lsl: string; usl: string };
// Un estudio guardado: lo que se reporta a calidad o al cliente (PPAP) y sirve para ver si el Cpk mejora.
type Study = { id: string; at: number; file: string; feature: string; n: number; mean: number; sigma: number; cp: number | null; cpk: number | null; ppk: number | null; control: boolean; signals: number; lsl: string; usl: string };
const KEY = 'bruno-tolerancia-v1';
const loadSaved = (): { specs: Record<string, Spec>; studies: Study[] } => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? ''); return { specs: v.specs ?? {}, studies: Array.isArray(v.studies) ? v.studies : [] }; } catch { return { specs: {}, studies: [] }; } };
const fold = (s: string) => s.toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '');
const SAMPLE_NAME = 'buje_diametro.csv';
const sampleData = () => ({ grid: parseCsv(sampleCsv()), name: SAMPLE_NAME, sample: true, titleRows: 0 });
// Una cota con uno que otro «N/A» sigue siendo cota; se avisa qué celdas no se usaron.
const isMeasure = (g: Grid, i: number) => { const m = readMeasures(g.rows.map(r => r[i] ?? '')), ok = m.nums.filter(Number.isFinite).length; return ok >= 5 && m.bad.length <= ok * 0.1; };
const orNull = (n: number | undefined) => n !== undefined && Number.isFinite(n) ? n : null;

function guess(g: Grid) {
 const group = g.headers.findIndex(h => /^(muestra|subgrupo|grupo|sample|subgroup|lote|hora)/.test(fold(h)));
 const numeric = g.headers.map((_, i) => i !== group && isMeasure(g, i));
 const measure = numeric.lastIndexOf(true);
 const gi = group >= 0 && group !== measure && new Set(g.rows.map(r => r[group])).size < g.rows.length ? group : -1;
 return { measure, group: gi };
}
const fmt = (n: number, d = 3) => Number.isFinite(n) ? n.toLocaleString('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—';

// La gráfica mide su ancho real: el texto del SVG queda en píxeles de la app y no se encoge como una imagen.
function useWidth<T extends Element>(initial = 720) {
 const ref = useRef<T>(null), [w, setW] = useState(initial);
 useLayoutEffect(() => { const el = ref.current; if (!el) return; setW(Math.round(el.getBoundingClientRect().width) || initial); const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width))); ro.observe(el); return () => ro.disconnect(); }, [initial]);
 return [ref, w] as const;
}
// Marcas del eje en pasos de 1, 2 o 5, como en una hoja de cálculo.
function niceTicks(lo: number, hi: number, count: number) {
 const raw = (hi - lo) / Math.max(1, count), mag = 10 ** Math.floor(Math.log10(raw || 1)), f = raw / mag;
 const step = (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * mag, out: number[] = [];
 for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toFixed(10));
 return { ticks: out, dec: Math.max(0, -Math.floor(Math.log10(step) + 1e-9)) };
}
// Las etiquetas de límites se separan si quedan encimadas (LSC y LSE suelen estar cerca).
function spread<T extends { y: number }>(items: T[], gap: number, top: number, bottom: number) {
 const s = [...items].sort((a, b) => a.y - b.y);
 for (let i = 1; i < s.length; i++) if (s[i].y - s[i - 1].y < gap) s[i].y = s[i - 1].y + gap;
 for (let i = s.length - 1; i >= 0; i--) { const max = i === s.length - 1 ? bottom : s[i + 1].y - gap; if (s[i].y > max) s[i].y = max; }
 if (s[0] && s[0].y < top) s.forEach((x, i) => { x.y = Math.max(x.y, top + i * gap); });
 return s;
}
type Hover = { i: number; k: 'x' | 'r' } | null;
const specLines = (lsl: number | undefined, usl: number | undefined, es: boolean) => ([[lsl, es ? 'LIE' : 'LSL'], [usl, es ? 'LSE' : 'USL']] as [number | undefined, string][]).filter((x): x is [number, string] => x[0] !== undefined && Number.isFinite(x[0]));

function ControlChart({ c, kind, lsl, usl, es, hover, onHover }: { c: Chart; kind: 'x' | 'r'; lsl?: number; usl?: number; es: boolean; hover: Hover; onHover: (h: Hover) => void }) {
 const [ref, w] = useWidth<HTMLDivElement>();
 const narrow = w < 560, n = c.points.length, imr = c.mode === 'I-MR';
 const H = kind === 'x' ? (narrow ? 236 : 288) : (narrow ? 128 : 150);
 const padL = narrow ? 40 : 54, padR = narrow ? 56 : 112, T = c.base < n && kind === 'x' ? 26 : 12, B = 28;
 const vals = kind === 'x' ? c.points.map(p => p.value) : c.points.map(p => p.range ?? NaN);
 const lim = kind === 'x' ? { cl: c.cl, ucl: c.ucl, lcl: c.lcl } : { cl: c.rCl, ucl: c.rUcl, lcl: c.rLcl };
 const specs = kind === 'x' ? specLines(lsl, usl, es) : [];
 const pool = [...vals.filter(Number.isFinite), lim.ucl, lim.lcl, ...specs.map(s => s[0])];
 let lo = Math.min(...pool), hi = Math.max(...pool); const pad = (hi - lo) * 0.1 || 1; lo -= pad; hi += pad;
 if (kind === 'r') lo = Math.max(0, lo);
 const inner = Math.max(10, w - padL - padR), step = inner / Math.max(1, n - 1);
 const x = (i: number) => padL + (n > 1 ? i * step : inner / 2), y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
 const { ticks, dec } = niceTicks(lo, hi, kind === 'x' ? (narrow ? 4 : 6) : 3);
 const flags = (i: number): string[] => kind === 'x' ? c.points[i].rules.map(String) : c.rangeOut.includes(i) ? ['R'] : [];
 const sel = hover && hover.i < n ? hover.i : null, active = hover?.k === kind && sel !== null;
 const path = vals.map((v, i) => Number.isFinite(v) ? `${i && Number.isFinite(vals[i - 1]) ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}` : '').join('');
 const symCl = kind === 'x' ? (imr ? 'X̄' : 'X̿') : imr ? 'MR̄' : 'R̄';
 const labels = spread([
  { k: 'ucl', y: y(lim.ucl), name: es ? 'LSC' : 'UCL', v: lim.ucl },
  { k: 'cl', y: y(lim.cl), name: symCl, v: lim.cl },
  ...(kind === 'x' || lim.lcl > 0 ? [{ k: 'lcl', y: y(lim.lcl), name: es ? 'LIC' : 'LCL', v: lim.lcl }] : []),
  ...specs.map(([v, name], j) => ({ k: `spec${j}`, y: y(v), name, v })),
 ], narrow ? 26 : 14, T + 4, H - B - (narrow ? 12 : 2));
 // En celular el nombre y el valor van en dos renglones al margen derecho, fuera del área de trazo.
 const lx = w - padR + (narrow ? 5 : 8);
 // Cuántas etiquetas de muestra caben sin encimarse.
 const labW = Math.max(...c.points.map(p => p.label.length)) * 6.5 + 10, every = Math.max(1, Math.ceil(labW / Math.max(1, step)));
 const s1 = (lim.ucl - lim.cl) / 3, zone = (a: number, b: number) => ({ y: y(lim.cl + b * s1), height: Math.max(0, y(lim.cl + a * s1) - y(lim.cl + b * s1)) });
 const move = (i: number) => onHover({ i: Math.max(0, Math.min(n - 1, i)), k: kind });
 const name = kind === 'x' ? (imr ? (es ? 'Individuales' : 'Individuals') : (es ? 'Medias' : 'Means')) : imr ? (es ? 'Rango móvil' : 'Moving range') : (es ? 'Rangos' : 'Ranges');
 const p = sel !== null ? c.points[sel] : null, pv = sel !== null ? vals[sel] : NaN;
 const tipX = sel !== null ? Math.min(Math.max(x(sel), 90), w - 90) : 0, tipBelow = sel !== null && Number.isFinite(pv) && y(pv) < H * 0.45;
 return <div ref={ref} className="spc-plot">
  <svg className={`spc-chart k-${kind}`} width={w} height={H} viewBox={`0 0 ${w} ${H}`} tabIndex={0} role="group"
   aria-label={`${name}: ${es ? 'LSC' : 'UCL'} ${fmt(lim.ucl)}, ${symCl} ${fmt(lim.cl)}. ${es ? 'Flechas para recorrer las muestras.' : 'Arrow keys move between samples.'}`}
   onFocus={() => { if (sel === null || hover?.k !== kind) move(sel ?? n - 1); }}
   onBlur={() => onHover(null)}
   onPointerLeave={e => { if (e.pointerType === 'mouse') onHover(null); }}
   onKeyDown={e => { const k = e.key, at = sel ?? n - 1; if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Home' || k === 'End') { e.preventDefault(); move(k === 'Home' ? 0 : k === 'End' ? n - 1 : at + (k === 'ArrowLeft' ? -1 : 1)); } if (k === 'Escape') onHover(null); }}>
   {kind === 'x' && s1 > 0 && <g className="spc-zones" aria-hidden="true">
    <rect className="spc-zC" x={padL} width={inner} {...zone(-1, 1)}/>
    <rect className="spc-zB" x={padL} width={inner} {...zone(1, 2)}/><rect className="spc-zB" x={padL} width={inner} {...zone(-2, -1)}/>
    <rect className="spc-zA" x={padL} width={inner} {...zone(2, 3)}/><rect className="spc-zA" x={padL} width={inner} {...zone(-3, -2)}/>
    {!narrow && y(lim.cl) - y(lim.cl + s1) >= 13 && ([['C', .5], ['B', 1.5], ['A', 2.5]] as const).map(([z, k]) => <text key={z} className="spc-zt" x={padL + 6} y={y(lim.cl + k * s1) + 4}>{z}</text>)}
   </g>}
   <g className="spc-axis" aria-hidden="true">
    {ticks.map(v => <g key={v}><line className="spc-grid" x1={padL} x2={padL + inner} y1={y(v)} y2={y(v)}/><text x={padL - 6} y={y(v) + 4} textAnchor="end">{v.toFixed(dec)}</text></g>)}
    <line className="spc-base-ax" x1={padL} x2={padL + inner} y1={H - B} y2={H - B}/>
    {c.points.map((pt, i) => (i % every === 0 || i === n - 1) && (i === n - 1 || n - 1 - i >= every) ? <text key={i} className="spc-x" x={x(i)} y={H - B + 16} textAnchor="middle">{pt.label}</text> : null)}
   </g>
   {c.base < n && <g className="spc-basebar" aria-hidden="true">
    {kind === 'x' && <><line x1={x(0)} x2={x(c.base - 1)} y1={T - 12} y2={T - 12}/><line x1={x(0)} x2={x(0)} y1={T - 16} y2={T - 8}/><line x1={x(c.base - 1)} x2={x(c.base - 1)} y1={T - 16} y2={T - 8}/></>}
    <line className="spc-cut" x1={(x(c.base - 1) + x(c.base)) / 2} x2={(x(c.base - 1) + x(c.base)) / 2} y1={T} y2={H - B}/>
    {kind === 'x' && <text x={x(0)} y={T - 16}>{es ? `Base de límites · 1–${c.base}` : `Limit base · 1–${c.base}`}</text>}
   </g>}
   {specs.map(([v], j) => <line key={j} className="spc-spec" x1={padL} x2={padL + inner} y1={y(v)} y2={y(v)}/>)}
   <line className="spc-lim" x1={padL} x2={padL + inner} y1={y(lim.ucl)} y2={y(lim.ucl)}/>
   {(kind === 'x' || lim.lcl > 0) && <line className="spc-lim" x1={padL} x2={padL + inner} y1={y(lim.lcl)} y2={y(lim.lcl)}/>}
   <line className="spc-cl" x1={padL} x2={padL + inner} y1={y(lim.cl)} y2={y(lim.cl)}/>
   <g className="spc-labels">{labels.map(l => <text key={l.k} className={`spc-lab k-${l.k.replace(/\d/, '')}`} x={lx} y={narrow ? l.y + 1 : l.y + 4}><tspan className="nm">{l.name}</tspan>{narrow ? <tspan className="v" x={lx} dy={11}>{fmt(l.v)}</tspan> : <tspan className="v" dx={5}>{fmt(l.v)}</tspan>}</text>)}</g>
   {sel !== null && <line className="spc-guide" x1={x(sel)} x2={x(sel)} y1={T} y2={H - B}/>}
   <path className="spc-line" d={path}/>
   {vals.map((v, i) => { if (!Number.isFinite(v)) return null; const f = flags(i), up = y(v) > T + 18; return <g key={i} className={f.length ? 'spc-pt bad' : 'spc-pt'}>
    <circle cx={x(i)} cy={y(v)} r={f.length ? 4.5 : 3}/>
    {f.length > 0 && <text className="spc-flag" x={x(i)} y={up ? y(v) - 9 : y(v) + 18} textAnchor="middle">{narrow && f.length > 1 ? `${f[0]}+` : f.join('·')}</text>}
   </g>; })}
   {sel !== null && Number.isFinite(pv) && <circle className="spc-ring" cx={x(sel)} cy={y(pv)} r={7.5}/>}
   <g className="spc-hits">{c.points.map((_, i) => <rect key={i} x={x(i) - Math.max(step, 10) / 2} y={0} width={Math.max(step, 10)} height={H} onPointerEnter={e => { if (e.pointerType === 'mouse') move(i); }} onPointerDown={() => move(i)}/>)}</g>
  </svg>
  {active && p && <div className={`spc-tip${tipBelow ? ' below' : ''}`} style={{ left: tipX, top: Number.isFinite(pv) ? y(pv) : H / 2 }} role="status">
   <b>{es ? 'Muestra' : 'Sample'} {p.label}{!imr ? <small> · n={p.n}</small> : null}</b>
   <span>{imr ? 'X' : 'X̄'} {fmt(p.value)}{p.range !== null ? ` · ${imr ? 'MR' : 'R'} ${fmt(p.range)}` : ''}</span>
   {kind === 'x' && narrow && p.rules.length > 1 ? <em>{es ? 'Reglas' : 'Rules'} {p.rules.join(', ')}</em> : kind === 'x' ? p.rules.map(r => <em key={r}>{es ? 'Regla' : 'Rule'} {r} · {RULES[r][es ? 0 : 1]}</em>) : flags(sel!).length ? <em>{es ? 'Rango sobre LSC' : 'Range above UCL'}</em> : null}
  </div>}
 </div>;
}

// Histograma contra la tolerancia, con la curva normal de las mismas mediciones.
function Histogram({ values, lsl, usl, mean, sd, es }: { values: number[]; lsl?: number; usl?: number; mean: number; sd: number; es: boolean }) {
 const [ref, w] = useWidth<HTMLDivElement>(360);
 const H = 180, padL = 10, padR = 10, T = 22, B = 24, inner = Math.max(10, w - padL - padR);
 const specs = specLines(lsl, usl, es);
 const pool = [...values, ...specs.map(s => s[0]), mean - 3 * sd, mean + 3 * sd];
 let lo = Math.min(...pool), hi = Math.max(...pool); const pad = (hi - lo) * 0.04 || 1; lo -= pad; hi += pad;
 const bins = Math.max(8, Math.min(20, Math.ceil(Math.log2(values.length) + 1) * 2)), bw = (hi - lo) / bins;
 const counts = Array(bins).fill(0); values.forEach(v => counts[Math.min(bins - 1, Math.max(0, Math.floor((v - lo) / bw)))]++);
 const pdf = (v: number) => sd > 0 ? values.length * bw * Math.exp(-((v - mean) ** 2) / (2 * sd * sd)) / (sd * Math.sqrt(2 * Math.PI)) : 0;
 const top = Math.max(...counts, pdf(mean)) || 1, x = (v: number) => padL + (v - lo) / (hi - lo) * inner, y = (n: number) => H - B - n / top * (H - T - B);
 const out = (i: number) => { const m = lo + (i + .5) * bw; return (lsl !== undefined && Number.isFinite(lsl) && m < lsl) || (usl !== undefined && Number.isFinite(usl) && m > usl); };
 const curve = Array.from({ length: 61 }, (_, i) => lo + i * (hi - lo) / 60).map((v, i) => `${i ? 'L' : 'M'}${x(v).toFixed(1)} ${y(pdf(v)).toFixed(1)}`).join(' ');
 const { ticks, dec } = niceTicks(lo, hi, w < 400 ? 3 : 5);
 return <div ref={ref} className="spc-plot">
  <svg className="spc-hist" width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={es ? `Histograma de ${values.length} mediciones contra la tolerancia` : `Histogram of ${values.length} measurements against the tolerance`}>
   {counts.map((n, i) => n > 0 && <rect key={i} className={out(i) ? 'out' : ''} x={x(lo + i * bw) + .5} width={Math.max(1, inner / bins - 1)} y={y(n)} height={H - B - y(n)}/>)}
   <path className="spc-normal" d={curve}/>
   <line className="spc-base-ax" x1={padL} x2={padL + inner} y1={H - B} y2={H - B}/>
   {ticks.map(v => <text key={v} className="spc-x" x={x(v)} y={H - B + 16} textAnchor="middle">{v.toFixed(dec)}</text>)}
   {specs.map(([v, name]) => <g key={name} className="spc-hspec"><line x1={x(v)} x2={x(v)} y1={T - 4} y2={H - B}/><text x={x(v)} y={T - 8} textAnchor="middle">{name}</text></g>)}
   <g className="spc-hmean"><line x1={x(mean)} x2={x(mean)} y1={T - 4} y2={H - B}/><text x={x(mean)} y={T - 8} textAnchor="middle">X̄</text></g>
  </svg>
 </div>;
}

export default function Spc({ lang }: { lang: 'es' | 'en' }) {
 const es = lang === 'es', L = es ? 0 : 1, t = (a: string, b: string) => (es ? a : b);
 const [data, setData] = useState<{ grid: Grid; name: string; sample: boolean; titleRows: number }>(sampleData);
 const first = useMemo(() => guess(data.grid), [data]);
 const [measure, setMeasure] = useState<number | null>(null);
 const [group, setGroup] = useState<number | null>(null);
 // Tolerancias por característica (por nombre de columna): se recuerdan para la siguiente vez que suba el mismo archivo.
 const [saved] = useState(loadSaved);
 const [specs, setSpecs] = useState<Record<string, Spec>>(() => ({ [`${SAMPLE_NAME}|diametro_mm`]: { lsl: String(SAMPLE_SPEC.lsl), usl: String(SAMPLE_SPEC.usl) }, ...saved.specs }));
 const [studies, setStudies] = useState<Study[]>(saved.studies);
 const [base, setBase] = useState(SAMPLE_SPEC.base);
 const [err, setErr] = useState(''), [note, setNote] = useState('');
 const [hover, setHover] = useState<Hover>(null);
 const input = useRef<HTMLInputElement>(null), charts = useRef<HTMLDivElement>(null);
 const mi = measure ?? first.measure, gi = group ?? first.group;
 const feature = data.grid.headers[mi] ?? '';
 // La tolerancia del ejemplo no debe colarse en un archivo propio que tenga una columna con el mismo nombre.
 const keyOf = (h: string) => data.sample ? `${SAMPLE_NAME}|${h}` : h;
 const lsl = specs[keyOf(feature)]?.lsl ?? '', usl = specs[keyOf(feature)]?.usl ?? '';
 const setSpec = (k: keyof Spec, v: string) => setSpecs(s => ({ ...s, [keyOf(feature)]: { lsl, usl, [k]: v } }));
 useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ specs, studies })); } catch { /* sin espacio: sigue en memoria */ } }, [specs, studies]);
 const groupsOf = useMemo(() => (col: number) => {
  const g = data.grid, order: string[] = [], map = new Map<string, number[]>(), nums = readMeasures(g.rows.map(r => r[col] ?? '')).nums;
  g.rows.forEach((r, i) => { const k = gi >= 0 ? (r[gi] ?? '').trim() : String(i + 1); if (!map.has(k)) { map.set(k, []); order.push(k); } if (Number.isFinite(nums[i])) map.get(k)!.push(nums[i]); });
  return order.map(k => ({ label: k, values: map.get(k)! }));
 }, [data, gi]);
 const groups = useMemo(() => mi >= 0 ? groupsOf(mi) : [], [groupsOf, mi]);
 const reading = useMemo(() => mi >= 0 ? readMeasures(data.grid.rows.map(r => r[mi] ?? '')) : null, [data, mi]);
 const all = groups.flatMap(g => g.values);
 const c = useMemo(() => mi >= 0 ? buildChart(groups, base || undefined) : null, [groups, base, mi]);
 const spec = readSpec(lsl, usl), specOk = spec.error === '' || spec.error === 'empty';
 // Con la tolerancia al revés no se dibuja ni se calcula: sólo el aviso.
 const L1 = specOk ? spec.lsl : undefined, U1 = specOk ? spec.usl : undefined;
 const cap = c ? capability(c, all, L1, U1) : null;
 const exceptions = useMemo(() => (reading?.nums ?? []).flatMap((value,i) => {
  if (!Number.isFinite(value)) return [];
  const limit = L1 !== undefined && value < L1 ? L1 : U1 !== undefined && value > U1 ? U1 : undefined;
  if (limit === undefined) return [];
  const delta = Number((value-limit).toPrecision(10));
  return [{record:i+1, group:gi>=0 ? data.grid.rows[i][gi] : '', value, limit, delta}];
 }).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)),[reading,L1,U1,gi,data]);
 function exportOutside(){
  const csv=exportCsv([t('Registro','Record'),t('Grupo','Group'),feature,t('Límite','Limit'),t('Desviación','Deviation')],
   exceptions.map(r=>[String(r.record),r.group||'',String(r.value),String(r.limit),String(r.delta)]));
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
  link.download = es?'fuera_de_tolerancia.csv':'out_of_spec.csv';
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
 }
 const v = c ? verdict(c, cap, es) : null;
 const unstable = v?.capable === 'unstable';
 const cpkClass = (k: number) => unstable ? 'cap-na' : `cap-${k >= 1.33 ? 'good' : k >= 1 ? 'mid' : 'low'}`;
 const byRule = useMemo(() => { const m = new Map<Rule, string[]>(); c?.points.forEach(p => p.rules.forEach(r => m.set(r, [...(m.get(r) ?? []), p.label]))); return [...m].sort((a, b) => a[0] - b[0]); }, [c]);
 // Un archivo de la máquina de medición trae varias cotas: el resumen las pone todas juntas para ver cuál preocupa.
 const features = useMemo(() => data.grid.headers.map((h, i) => ({ h, i })).filter(({ i }) => i !== gi && isMeasure(data.grid, i)).map(({ h, i }) => {
  const ch = buildChart(groupsOf(i), base || undefined), vals = groupsOf(i).flatMap(g => g.values), sp = specs[keyOf(h)], rs = sp ? readSpec(sp.lsl, sp.usl) : null;
  const k = ch && rs && !rs.error ? capability(ch, vals, rs.lsl, rs.usl) : null;
  return { h, i, ch, k, vd: ch ? verdict(ch, k, es) : null };
 }), [data, gi, groupsOf, base, specs, es]); // eslint-disable-line react-hooks/exhaustive-deps

 async function load(f: File | undefined) {
  if (!f) return;
  try {
   const g = await readTable(f), rows = [g.headers, ...g.rows], h = findHeader(rows);
   setData({ grid: { headers: rows[h].map((x, j) => x.trim() || `${t('Columna', 'Column')} ${j + 1}`), rows: rows.slice(h + 1).filter(r => r.some(x => x.trim())) }, name: f.name, sample: false, titleRows: h });
   setMeasure(null); setGroup(null); setBase(0); setErr(''); setNote('');
  }
  catch { setErr(t(`No se pudo leer ${f.name}. Formatos: CSV o Excel.`, `Could not read ${f.name}. Formats: CSV or Excel.`)); }
 }
 function sample() { setData(sampleData()); setMeasure(null); setGroup(null); setBase(SAMPLE_SPEC.base); setErr(''); setNote(''); }
 function saveStudy() {
  if (!c || !v) return;
  const s: Study = { id: `${data.name}|${feature}|${all.length}|${c.mean.toFixed(6)}`, at: Date.now(), file: data.name, feature, n: all.length, mean: c.mean, sigma: c.sigma, cp: orNull(cap?.cp), cpk: orNull(cap?.cpk), ppk: orNull(cap?.ppk), control: v.control, signals: v.signals, lsl, usl };
  setStudies(x => [s, ...x.filter(y => y.id !== s.id)].slice(0, 60)); setNote(t('Estudio guardado.', 'Study saved.'));
 }
 // Reporte de capacidad para entregar: veredicto, gráficas, señales y la tolerancia contra la que se midió.
 function printReport() {
  if (!c || !v) return;
  const svgs = [...(charts.current?.querySelectorAll('svg.spc-chart') ?? [])].map(s => `<figure>${s.outerHTML}</figure>`).join('');
  // Papel: tinta negra, límites en trazo discontinuo y rojo solo para los puntos fuera de control, como en la pantalla.
  const css = `<style>.spc-chart{width:100%;height:auto;display:block}.spc-chart text{font:10px system-ui;fill:#444}.spc-chart .spc-lab .nm{font-weight:700;fill:#16181d}.spc-zC{fill:#f4f5f7}.spc-zB{fill:#eceef1}.spc-zA{fill:#e3e6ea}.spc-zt{fill:#888}.spc-grid{stroke:#e2e2e2}.spc-base-ax{stroke:#999}.spc-lim{stroke:#16181d;stroke-dasharray:5 4}.spc-cl{stroke:#666}.spc-spec{stroke:#16181d;stroke-dasharray:1 3;stroke-width:1.4}.spc-line{fill:none;stroke:#16181d;stroke-width:1.4}.spc-pt circle{fill:#16181d}.spc-pt.bad circle{fill:#b4232f}.spc-flag{fill:#b4232f;font-weight:700}.spc-basebar line{stroke:#666}.spc-basebar .spc-cut{stroke-dasharray:2 3}.spc-hits,.spc-guide,.spc-ring{display:none}</style>`;
  const f2 = (n: number | null | undefined) => n === null || n === undefined || !Number.isFinite(n) ? '—' : fmt(n, 2);
  printDoc(t('Estudio de capacidad', 'Capability study'), `${css}
<header><div><h1>${esc(feature)}</h1><p>${t('Estudio de control y capacidad', 'Control and capability study')} · ${esc(data.name)}</p></div><small>${t('Impreso', 'Printed')} ${esc(new Date().toLocaleString(es ? 'es-MX' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' }))}</small></header>
<p class="${v.control ? 'ok' : 'bad'}">${esc(v.text)}</p>${v.advice ? `<p class="note">${esc(v.advice)}</p>` : ''}
<dl class="kpis"><div><dt>${t('Mediciones', 'Measurements')}</dt><dd>${all.length}</dd></div><div><dt>${t('Promedio', 'Mean')}</dt><dd>${fmt(c.mean)}</dd></div><div><dt>Cpk${unstable ? t(' (no evaluable)', ' (not assessable)') : ''}</dt><dd class="${cap && !unstable ? cap.cpk >= 1.33 ? 'ok' : cap.cpk >= 1 ? 'warn' : 'bad' : ''}">${f2(cap?.cpk)}</dd></div><div><dt>${t('Pp · Ppk (periodo)', 'Pp · Ppk (period)')}</dt><dd>${f2(cap?.pp)} · ${f2(cap?.ppk)}</dd></div></dl>
${spec.error && spec.error !== 'empty' ? `<p class="bad">${esc(SPEC_MSG[spec.error][L])}</p>` : ''}
<p class="note">${c.mode === 'I-MR' ? t('Individuales y rango móvil', 'Individuals and moving range') : t(`X̄-R, subgrupos de ${c.n}`, `X̄-R, subgroups of ${c.n}`)} · ${t('Centro', 'Center')} ${fmt(c.cl)} · ${t('LSC', 'UCL')} ${fmt(c.ucl)} · ${t('LIC', 'LCL')} ${fmt(c.lcl)} · σ ${fmt(c.sigma, 4)} · ${t('Tolerancia', 'Tolerance')} ${esc(lsl || '—')} a ${esc(usl || '—')}${cap ? ` · ${t('fuera de tolerancia', 'out of spec')}: ${cap.outside}` : ''}</p>
<h2>${t('Gráficas', 'Charts')}</h2>${svgs}
<h2>${t('Señales', 'Signals')}</h2><p class="note">${esc(RULE_SET[L])}</p>${byRule.length || c.rangeOut.length ? `<table><thead><tr><th>${t('Regla', 'Rule')}</th><th>${t('Muestras', 'Samples')}</th><th>${t('Causa probable', 'Likely cause')}</th></tr></thead><tbody>${byRule.map(([r, pts]) => `<tr><td>${r} · ${esc(RULES[r][L])}</td><td>${esc(pts.join(', '))}</td><td>${esc(MEANING[r][L])}</td></tr>`).join('')}${c.rangeOut.length ? `<tr><td>R</td><td>${esc(c.rangeOut.map(i => c.points[i].label).join(', '))}</td><td>${t('Rango sobre LSC: variación dentro del subgrupo.', 'Range above UCL: within-subgroup variation.')}</td></tr>` : ''}</tbody></table>` : `<p class="ok">${t('Sin señales.', 'No signals.')}</p>`}
${features.length > 1 ? `<h2>${t('Características del archivo', 'Features in the file')}</h2><table><thead><tr><th>${t('Característica', 'Feature')}</th><th class="n">${t('Promedio', 'Mean')}</th><th class="n">σ</th><th>${t('Estado', 'State')}</th><th class="n">Cpk</th></tr></thead><tbody>${features.map(x => `<tr><td>${esc(x.h)}</td><td class="n">${x.ch ? fmt(x.ch.mean) : '—'}</td><td class="n">${x.ch ? fmt(x.ch.sigma, 4) : '—'}</td><td class="${x.vd?.control ? 'ok' : 'bad'}">${x.vd ? esc(x.vd.title) : '—'}</td><td class="n">${f2(x.k?.cpk)}</td></tr>`).join('')}</tbody></table>` : ''}
<div class="sign"><div>${t('Elaboró', 'Prepared by')}</div><div>${t('Revisó (Calidad)', 'Reviewed (Quality)')}</div></div>`, lang);
 }
 async function copy() {
  if (!c || !v) return;
  const lines = [`${data.grid.headers[mi]} · ${c.mode === 'I-MR' ? t('individuales', 'individuals') : t(`subgrupos de ${c.n}`, `subgroups of ${c.n}`)}`, v.text,
   `${t('Centro', 'Center')} ${fmt(c.cl)} · ${t('LSC', 'UCL')} ${fmt(c.ucl)} · ${t('LIC', 'LCL')} ${fmt(c.lcl)}`, cap ? `Cp ${fmt(cap.cp, 2)} · Cpk ${fmt(cap.cpk, 2)}${unstable ? t(' (no evaluables)', ' (not assessable)') : ''} · Pp ${fmt(cap.pp, 2)} · Ppk ${fmt(cap.ppk, 2)} ${t('del periodo', 'for the period')} · ${t('fuera de tolerancia', 'out of tolerance')}: ${cap.outside}` : spec.error && spec.error !== 'empty' ? SPEC_MSG[spec.error][L] : '', v.advice,
   ...byRule.map(([r, pts]) => `• ${RULES[r][L]}: ${pts.join(', ')}`)].filter(Boolean);
  try { await navigator.clipboard.writeText(lines.join('\n')); setNote(t('Resumen copiado.', 'Summary copied.')); } catch { setNote(''); }
 }

 return <div className="spc">
  <div className="spc-top">
   <div className="spc-file"><strong>{data.name}</strong><small>{all.length} {t('mediciones', 'measurements')}{data.sample ? t(' · ejemplo: Ø buje, subgrupos de 5 cada 30 min', ' · sample: bushing Ø, subgroups of 5 every 30 min') : ''}</small></div>
   <div className="spc-actions"><input ref={input} type="file" accept={TABLE_ACCEPT} hidden onChange={e => { void load(e.target.files?.[0]); e.target.value = ''; }}/>
    <button className="dw-primary" onClick={() => input.current?.click()}><UploadSimple size={17}/>{t('Cargar mediciones', 'Load measurements')}</button>{!data.sample && <button onClick={sample}>{t('Restaurar ejemplo', 'Reset sample')}</button>}</div>
  </div>
  {err && <p className="spc-err" role="alert">{err}</p>}
  <div className="spc-setup">
   <label>{t('Medición', 'Measurement')}<select value={mi} onChange={e => setMeasure(+e.target.value)}>{data.grid.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}</select></label>
   <label>{t('Agrupar por', 'Group by')}<select value={gi} onChange={e => setGroup(+e.target.value)}><option value={-1}>{t('Sin subgrupo (I-MR)', 'No subgroup (I-MR)')}</option>{data.grid.headers.map((h, i) => i !== mi && <option key={i} value={i}>{h}</option>)}</select></label>
   <label>{t('Tolerancia mínima (LIE)', 'Lower spec (LSL)')}<input inputMode="decimal" value={lsl} placeholder="—" onChange={e => setSpec('lsl', e.target.value)}/></label>
   <label>{t('Tolerancia máxima (LSE)', 'Upper spec (USL)')}<input inputMode="decimal" value={usl} placeholder="—" onChange={e => setSpec('usl', e.target.value)}/></label>
   <label>{t('Límites con', 'Limits from')}<select value={base} onChange={e => setBase(+e.target.value)}><option value={0}>{t('todas las muestras', 'all samples')}</option>{[10, 15, 20, 25].filter(n => n < groups.length).map(n => <option key={n} value={n}>{t(`muestras 1–${n}`, `samples 1–${n}`)}</option>)}</select></label>
  </div>
  {reading && (data.titleRows > 0 || reading.decimalComma || reading.bad.length > 0) && <ul className="spc-read" aria-label={t('Cómo se leyó el archivo', 'How the file was read')}>
   {data.titleRows > 0 && <li><Info size={15} aria-hidden="true"/>{t(`Encabezados en la fila ${data.titleRows + 1}; las filas anteriores son título.`, `Headers on row ${data.titleRows + 1}; rows above are a title.`)}</li>}
   {reading.decimalComma && <li><Info size={15} aria-hidden="true"/>{t('Números con coma decimal: 25,012 → 25.012.', 'Decimal comma: 25,012 → 25.012.')}</li>}
   {reading.bad.length > 0 && <li className="warn"><WarningOctagon size={15} aria-hidden="true"/>{t(`${reading.bad.length} ${reading.bad.length === 1 ? 'celda no es número, excluida' : 'celdas no son números, excluidas'}: `, `${reading.bad.length} non-numeric cell${reading.bad.length === 1 ? '' : 's'} excluded: `)}{reading.bad.slice(0, 6).map(i => t(`fila ${i + data.titleRows + 2} («${data.grid.rows[i][mi]}»)`, `row ${i + data.titleRows + 2} ("${data.grid.rows[i][mi]}")`)).join(', ')}{reading.bad.length > 6 ? '…' : ''}</li>}
  </ul>}
  {spec.error && spec.error !== 'empty' && <p className="spc-err" role="alert">{SPEC_MSG[spec.error][L]}</p>}
  {!c && <p className="spc-err">{t('Se requieren al menos 5 mediciones numéricas.', 'At least 5 numeric measurements are required.')}</p>}
  {c && v && <>
   <section className={`spc-verdict ${v.control ? 'ok' : 'bad'}`}>
    <div className="spc-state">{v.control ? <CheckCircle size={30} weight="fill"/> : <WarningOctagon size={30} weight="fill"/>}<div><strong>{v.title}</strong>{v.detail && <span className="spc-detail">{v.detail[0].toUpperCase() + v.detail.slice(1)}</span>}<small>{c.mode === 'I-MR' ? t('I-MR · individuales y rango móvil', 'I-MR · individuals and moving range') : `X̄-R · n = ${c.n}`}{c.base < c.points.length ? t(` · límites con muestras 1–${c.base}`, ` · limits from samples 1–${c.base}`) : ''}</small></div></div>
    <dl className="spc-kpis">
     <div><dt>{t('Media', 'Mean')}</dt><dd>{fmt(c.mean)}</dd></div>
     <div><dt>σ</dt><dd>{fmt(c.sigma, 4)}</dd></div>
     {cap && <><div className={cpkClass(cap.cpk)} title={unstable ? t('No evaluable: el proceso está fuera de control', 'Not assessable: the process is out of control') : undefined}><dt>Cpk</dt><dd>{fmt(cap.cpk, 2)}</dd></div>
      <div className={unstable ? 'cap-na' : ''}><dt>Cp</dt><dd>{fmt(cap.cp, 2)}</dd></div>
      <div><dt>{t('Pp · periodo', 'Pp · period')}</dt><dd>{fmt(cap.pp, 2)}</dd></div>
      <div><dt>{t('Ppk · periodo', 'Ppk · period')}</dt><dd>{fmt(cap.ppk, 2)}</dd></div>
      <div className={cap.outside ? 'cap-low' : ''}><dt>{t('Fuera de tolerancia', 'Out of spec')}</dt><dd>{cap.outside}<small> / {all.length}</small></dd></div></>}
    </dl>
   </section>
   {exceptions.length>0 && <details className="spc-review">
    <summary>{t('Revisar mediciones fuera de tolerancia','Review out-of-spec measurements')} ({exceptions.length})</summary>
    <p>{t('La mayor desviación aparece primero. El registro 1 corresponde al primer dato bajo los encabezados.','Largest deviations first. Record 1 is the first entry below the headers.')}</p>
    <div className="spc-review-scroll">
     <table>
      <thead><tr><th>{t('Registro','Record')}</th>{gi>=0 && <th>{data.grid.headers[gi]}</th>}<th>{feature}</th><th>{t('Límite','Limit')}</th><th>{t('Desviación','Deviation')}</th></tr></thead>
      <tbody>{exceptions.slice(0,20).map(r=><tr key={r.record}><th scope="row">{r.record}</th>{gi>=0 && <td>{r.group}</td>}
       <td>{r.value}</td><td>{r.limit}</td><td>{r.delta>0?'+':''}{r.delta}</td></tr>)}</tbody>
     </table>
    </div>
    {exceptions.length>20&&<p>{t('Vista de los primeros 20 registros.','Showing the first 20 records.')}</p>}
    <button type="button" onClick={exportOutside}>{t('Descargar todas en CSV','Download all as CSV')}</button>
   </details>}
   <div className="spc-charts" ref={charts}>
    <figure><figcaption>{c.mode === 'I-MR' ? t('Individuales · X', 'Individuals · X') : t('Medias · X̄', 'Means · X̄')}<span>{feature}</span></figcaption><ControlChart c={c} kind="x" lsl={L1} usl={U1} es={es} hover={hover} onHover={setHover}/></figure>
    <figure><figcaption>{c.mode === 'I-MR' ? t('Rango móvil · MR', 'Moving range · MR') : t('Rangos · R', 'Ranges · R')}</figcaption><ControlChart c={c} kind="r" es={es} hover={hover} onHover={setHover}/></figure>
   </div>
   <div className="spc-split">
    <section className="spc-signals">
     <h3>{t('Señales', 'Signals')}</h3>
     <p className="spc-ruleset">{t('Reglas 1–4 de Western Electric y regla 5 de tendencia de 6 puntos (Nelson).', 'Rules 1–4 from Western Electric and rule 5, a 6-point trend (Nelson).')}</p>
     {!byRule.length && !c.rangeOut.length && <p className="spc-okmsg"><CheckCircle size={18}/>{t('Sin señales: variación por causas comunes.', 'No signals: common-cause variation.')}</p>}
     <ol>{byRule.map(([r, pts]) => <li key={r}><span className="spc-rule">{t('Regla', 'Rule')} {r}</span><div><strong>{RULES[r][L]}</strong><small>{t('Muestras', 'Samples')} {pts.join(', ')}</small><p>{MEANING[r][L]}</p></div></li>)}
      {c.rangeOut.length > 0 && <li><span className="spc-rule">R</span><div><strong>{t('Rango sobre LSC', 'Range above UCL')}</strong><small>{t('Muestras', 'Samples')} {c.rangeOut.map(i => c.points[i].label).join(', ')}</small><p>{t('Variación dentro del subgrupo: sujeción, material o medición.', 'Within-subgroup variation: clamping, material or measurement.')}</p></div></li>}</ol>
    </section>
    <section className="spc-dist">
     <h3>{t('Capacidad', 'Capability')}</h3>
     <Histogram values={all} lsl={L1} usl={U1} mean={c.mean} sd={c.sd} es={es}/>
     {!cap && spec.error === 'empty' && <p>{SPEC_MSG.empty[L]}</p>}
     {cap && unstable && <p className="spc-capnote bad"><b>{t('Capacidad no evaluable: proceso fuera de control.', 'Capability not assessable: process out of control.')}</b> {t(`Cp y Cpk suponen un proceso estable; con señales no dicen cuánto cumple. Lo que sí vale es el desempeño de este periodo con toda su variación: Pp ${fmt(cap.pp, 2)} · Ppk ${fmt(cap.ppk, 2)}.`, `Cp and Cpk assume a stable process; with signals they do not tell how well it meets spec. What holds is this period's performance with all its variation: Pp ${fmt(cap.pp, 2)} · Ppk ${fmt(cap.ppk, 2)}.`)} {v.advice}</p>}
     {cap && !unstable && <p className="spc-capnote">{t('Cp y Cpk: capacidad con la variación de corto plazo (σ de la gráfica). Pp y Ppk: desempeño del periodo con la desviación total.', 'Cp and Cpk: capability with short-term variation (chart σ). Pp and Ppk: period performance with total deviation.')}</p>}
     <div className="spc-do">
      <button className="dw-primary" onClick={printReport}><Printer size={16}/>{t('Imprimir o PDF', 'Print or PDF')}</button>
      <button onClick={saveStudy}><FloppyDisk size={16}/>{t('Guardar estudio', 'Save study')}</button>
      <button onClick={() => void copy()}><Copy size={16}/>{t('Copiar resumen', 'Copy summary')}</button>
     </div>
     {note && <span className="spc-note" role="status">{note}</span>}
    </section>
   </div>
   {features.length > 1 && <section className="spc-features">
    <h3>{t('Características del archivo', 'Features in the file')}<span>{features.length}</span></h3>
    <div className="spc-scroll"><table>
     <thead><tr><th scope="col">{t('Característica', 'Feature')}</th><th scope="col">{t('Media', 'Mean')}</th><th scope="col">σ</th><th scope="col">{t('Estado', 'State')}</th><th scope="col">Cpk</th></tr></thead>
     <tbody>{features.map(x => <tr key={x.i} className={x.i === mi ? 'is-on' : ''}>
      <th scope="row"><button aria-pressed={x.i === mi} onClick={() => setMeasure(x.i)}>{x.h}</button></th>
      <td>{x.ch ? fmt(x.ch.mean) : '—'}</td><td>{x.ch ? fmt(x.ch.sigma, 4) : '—'}</td>
      <td className={x.vd ? x.vd.control ? 'ok' : 'bad' : ''}>{x.vd ? x.vd.title : '—'}</td>
      <td className={x.k && x.vd?.capable !== 'unstable' ? x.k.cpk >= 1.33 ? 'ok' : x.k.cpk >= 1 ? 'mid' : 'bad' : ''} title={x.k && x.vd?.capable === 'unstable' ? t('No evaluable: fuera de control', 'Not assessable: out of control') : undefined}>{x.k ? `${fmt(x.k.cpk, 2)}${x.vd?.capable === 'unstable' ? '*' : ''}` : t('sin tolerancia', 'no tolerance')}</td></tr>)}</tbody>
    </table></div>
   </section>}
  </>}
  {studies.length > 0 && <section className="spc-studies">
   <h3>{t('Estudios guardados', 'Saved studies')}<span>{studies.length}</span></h3>
   <div className="spc-scroll"><table>
    <thead><tr><th scope="col">{t('Fecha', 'Date')}</th><th scope="col">{t('Característica', 'Feature')}</th><th scope="col">n</th><th scope="col">{t('Media', 'Mean')}</th><th scope="col">Cpk</th><th scope="col">{t('Estado', 'State')}</th><th scope="col"><span className="spc-sr">{t('Borrar', 'Delete')}</span></th></tr></thead>
    <tbody>{studies.map((s, i) => { const prev = studies.slice(i + 1).find(o => o.feature === s.feature), d = prev && s.cpk !== null && prev.cpk !== null ? s.cpk - prev.cpk : null;
     return <tr key={s.id}><td>{new Date(s.at).toLocaleDateString(es ? 'es-MX' : 'en-US', { day: 'numeric', month: 'short' })}</td><th scope="row">{s.feature}<small>{s.file}</small></th><td>{s.n}</td><td>{fmt(s.mean)}</td>
      <td className={s.cpk === null ? '' : s.cpk >= 1.33 ? 'ok' : s.cpk >= 1 ? 'mid' : 'bad'}>{s.cpk === null ? '—' : fmt(s.cpk, 2)}{d !== null && Math.abs(d) >= .005 && <em className={d > 0 ? 'up' : 'down'}>{d > 0 ? '▲' : '▼'} {fmt(Math.abs(d), 2)}</em>}</td>
      <td className={s.control ? 'ok' : 'bad'}>{s.control ? t('Bajo control', 'In control') : t(`${s.signals} señales`, `${s.signals} signals`)}</td>
      <td><button className="spc-icon" aria-label={t(`Borrar estudio de ${s.feature}`, `Delete ${s.feature} study`)} onClick={() => setStudies(x => x.filter(y => y.id !== s.id))}><Trash size={16}/></button></td></tr>; })}</tbody>
   </table></div>
  </section>}
 </div>;
}
