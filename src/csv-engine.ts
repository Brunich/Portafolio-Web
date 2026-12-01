// Todo el análisis en una función pura: corre igual en la página (archivos chicos) o en un Web Worker
// (archivos grandes), y regresa sólo datos que se pueden mandar entre hilos: nada de funciones.
import { profileColumns } from './csv.ts';
import type { ColumnKind } from './csv.ts';
import { detectIssues, fileHint } from './quality.ts';
import type { Issue, NumHint, NumRead } from './quality.ts';
import { ruleIssues } from './csv-rules.ts';
import type { Rule } from './csv-rules.ts';
import { materialize, planFrom } from './csv-log.ts';
import type { Draft, Edit, Op, State } from './csv-log.ts';
import { fixKey } from './csv-recipe.ts';

export type Found = Omit<Issue, 'fix'> & { key: string; plan?: { edits: Edit[]; drops: number[] } };
export type Col = {
 name: string; kind: ColumnKind; blanks: number; filled: number; unique: number; top: [string, number][];
 min?: number; max?: number; median?: number; from?: string; to?: string;
 bins: number[]; lo?: number; hi?: number;
 // `clip`: valores que quedan fuera de la gráfica (p2–p98), no son atípicos. `outliers`: criterio de Tukey (IQR × 1.5).
 clip: number; outliers: number; fences?: [number, number]; num?: NumRead;
};
export type Analysis = { issues: Found[]; cols: Col[]; ms: number; rows: number };
// `hint`: convención de números del archivo al abrirlo. `line0`: línea del archivo de la primera fila de datos menos su id.
export type Job = { headers: string[]; base: string[][]; ops: Op[]; rules: Rule[]; today: string; fix?: string[] | true; hint?: NumHint; line0?: number };

// Distribución de cada columna en pocas barras. Los números usan el rango típico (percentil 2 a 98)
// para que un atípico no aplaste todo en una barra; las fechas, una barra por día (agrupadas si son muchas).
function bins(p: ReturnType<typeof profileColumns>[number]): Pick<Col, 'bins' | 'lo' | 'hi' | 'clip' | 'outliers' | 'fences'> {
 if (p.kind === 'number' && p.numbers?.length) {
  const s = Float64Array.from(p.numbers).sort(), q = (k: number) => s[Math.floor(k * (s.length - 1))];
  let lo = q(0.02), hi = q(0.98);
  // Con pocos datos los percentiles no recortan nada útil: se muestra todo el rango.
  if (hi === lo || s.length < 50) { lo = s[0]; hi = s[s.length - 1]; }
  const span = hi - lo || 1, b = Array(12).fill(0);
  let clip = 0;
  for (const n of p.numbers) { if (n < lo || n > hi) clip++; else b[Math.min(11, Math.floor((n - lo) / span * 12))]++; }
  // Con IQR 0 (casi todo igual) Tukey marcaría cualquier valor distinto: ahí no se dice nada.
  const q1 = q(0.25), q3 = q(0.75), iqr = q3 - q1;
  if (!iqr) return { bins: b, lo, hi, clip, outliers: 0 };
  const fences: [number, number] = [q1 - 1.5 * iqr, q3 + 1.5 * iqr];
  let outliers = 0;
  for (const n of p.numbers) if (n < fences[0] || n > fences[1]) outliers++;
  return { bins: b, lo, hi, clip, outliers, fences };
 }
 if (p.kind === 'date' && p.perDay?.length) {
  const days = p.perDay, per = Math.ceil(days.length / 24), b: number[] = [];
  days.forEach(([, n], i) => { b[Math.floor(i / per)] = (b[Math.floor(i / per)] ?? 0) + n; });
  return { bins: b, clip: 0, outliers: 0 };
 }
 return { bins: p.top.slice(0, 6).map(([, n]) => n), clip: 0, outliers: 0 };
}

export function profile(headers: string[], rows: string[][], hint?: NumHint): Col[] {
 return profileColumns(headers, rows, hint).map(p => ({
  name: p.name, kind: p.kind, blanks: p.blanks, filled: p.filled, unique: p.unique, top: p.top,
  min: p.min, max: p.max, median: p.median, from: p.from, to: p.to, num: p.num, ...bins(p),
 }));
}

const order: Record<Issue['severity'], number> = { high: 0, medium: 1, low: 2, info: 3 };

export function analyze(headers: string[], state: State, rules: Rule[], today: string, hint?: NumHint, line0 = 2): Analysis {
 const t0 = performance.now();
 const line = (r: number) => state.ids[r] + line0;
 const auto = detectIssues(headers, state.rows, line, hint);
 const own = ruleIssues(headers, state.rows, rules, today, line);
 const issues: Found[] = [...auto, ...own].sort((a, b) => order[a.severity] - order[b.severity]).map(({ fix, ...rest }) => {
  const found: Found = { ...rest, key: fixKey(rest, headers) };
  if (fix) { const p = planFrom(state, fix(state.rows)); found.plan = { edits: p.edits, drops: p.drops }; }
  return found;
 });
 return { issues, cols: profile(headers, state.rows, hint), ms: Math.round(performance.now() - t0), rows: state.rows.length };
}

// «Arreglar lo automático» o la parte de una receta: varias pasadas, porque recortar espacios
// puede destapar filas repetidas que antes no lo eran.
export function autoFix(headers: string[], start: State, only: string[] | true, from: Draft['from'] = 'auto', hint?: NumHint): { drafts: Draft[]; state: State } {
 let state = start;
 const drafts: Draft[] = [];
 hint ??= fileHint(headers, start.rows);
 for (let pass = 0; pass < 4; pass++) {
  const todo = detectIssues(headers, state.rows, undefined, hint).filter(i => i.fix && (only === true || only.includes(fixKey(i, headers))));
  if (!todo.length) break;
  let moved = false;
  for (const issue of todo) {
   const after = issue.fix!(state.rows), p = planFrom(state, after);
   if (!p.edits.length && !p.drops.length) continue;
   drafts.push({ key: fixKey(issue, headers), from, title: issue.title, text: issue.fixDone ?? issue.title, edits: p.edits, drops: p.drops });
   state = { rows: after, ids: p.ids };
   moved = true;
  }
  if (!moved) break;
 }
 return { drafts, state };
}

export function runJob(job: Job): { drafts: Draft[]; analysis: Analysis } {
 let state = materialize(job.base, job.ops);
 let drafts: Draft[] = [];
 if (job.fix) ({ drafts, state } = autoFix(job.headers, state, job.fix, job.fix === true ? 'auto' : 'recipe', job.hint));
 return { drafts, analysis: analyze(job.headers, state, job.rules, job.today, job.hint, job.line0) };
}
