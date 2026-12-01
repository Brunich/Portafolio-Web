// Reglas propias: lo que el analista sabe de su reporte y el revisor automático no puede adivinar
// («los lotes van de 4411 a 4428», «la fecha no puede ser futura»). Se evalúan junto a las automáticas.
import { toNumber } from './quality.ts';
import type { Issue } from './quality.ts';
import { parseDate } from './dates.ts';

export type RuleOp = 'gt' | 'gte' | 'lt' | 'lte' | 'between' | 'oneOf' | 'notBlank' | 'pattern' | 'unique';
export type Rule = { id: string; column: string; op: RuleOp; value?: string; value2?: string };
export const RULE_OPS: RuleOp[] = ['gt', 'gte', 'lt', 'lte', 'between', 'oneOf', 'notBlank', 'pattern', 'unique'];
export const needsValue = (op: RuleOp) => op !== 'notBlank' && op !== 'unique';

const SIGN: Record<string, string> = { gt: '>', gte: '≥', lt: '<', lte: '≤' };
const fold = (v: string) => v.trim().toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '');
const isToday = (v: string) => /^(hoy|today)$/i.test(v.trim());
const list = (v = '') => v.split(/[,;|]/).map(x => x.trim()).filter(Boolean);

export function ruleText(r: Rule, es: boolean): string {
 const v = r.value?.trim() ?? '', v2 = r.value2?.trim() ?? '';
 if (r.op in SIGN) return `${r.column} ${SIGN[r.op]} ${isToday(v) ? (es ? 'hoy' : 'today') : v}`;
 if (r.op === 'between') return es ? `${r.column} entre ${v} y ${v2}` : `${r.column} between ${v} and ${v2}`;
 if (r.op === 'oneOf') return es ? `${r.column} es uno de: ${list(v).join(', ')}` : `${r.column} is one of: ${list(v).join(', ')}`;
 if (r.op === 'notBlank') return es ? `${r.column} no vacío` : `${r.column} not blank`;
 if (r.op === 'pattern') return es ? `${r.column} con forma ${v}` : `${r.column} shaped ${v}`;
 return es ? `${r.column} sin repetidos` : `${r.column} without repeats`;
}

// Forma sencilla para quien no escribe expresiones regulares: # dígito, A letra, ? cualquier carácter.
// Si empieza y termina con «/», se usa como expresión regular tal cual.
export function patternOf(mask: string): RegExp | null {
 const m = mask.trim();
 if (!m) return null;
 if (m.length > 2 && m.startsWith('/') && m.endsWith('/')) { try { return new RegExp(m.slice(1, -1), 'u'); } catch { return null; } }
 const body = [...m].map(ch => ch === '#' ? '\\d' : ch === 'A' ? '\\p{L}' : ch === '?' ? '.' : ch.replace(/[.*+^${}()|[\]\\]/g, '\\$&')).join('');
 return new RegExp(`^${body}$`, 'u');
}

// Un valor de la regla puede ser número, fecha, «hoy» o el nombre de otra columna.
type Operand = { kind: 'number'; n: number } | { kind: 'date'; iso: string } | { kind: 'column'; index: number } | { kind: 'bad' };
function operand(v: string | undefined, headers: string[], today: string): Operand {
 const t = (v ?? '').trim();
 if (!t) return { kind: 'bad' };
 const col = headers.findIndex(h => fold(h) === fold(t));
 if (col >= 0) return { kind: 'column', index: col };
 if (isToday(t)) return { kind: 'date', iso: today };
 const n = toNumber(t);
 if (!Number.isNaN(n)) return { kind: 'number', n };
 const d = parseDate(t);
 return d ? { kind: 'date', iso: d.iso } : { kind: 'bad' };
}
// Compara una celda contra el operando: <0, 0, >0, o null si no se puede comparar (texto donde va un número).
function cmp(cell: string, op: Operand, row: string[]): number | null {
 if (op.kind === 'bad') return null;
 if (op.kind === 'column') {
  const other = (row[op.index] ?? '').trim();
  if (!other) return 0; // sin dato con qué comparar no hay falta
  const a = toNumber(cell), b = toNumber(other);
  if (!Number.isNaN(a) && !Number.isNaN(b)) return a - b;
  const da = parseDate(cell), db = parseDate(other);
  return da && db ? da.iso.localeCompare(db.iso) : null;
 }
 if (op.kind === 'number') { const a = toNumber(cell); return Number.isNaN(a) ? null : a - op.n; }
 const d = parseDate(cell);
 return d ? d.iso.localeCompare(op.iso) : null;
}

export type RuleCheck = { rule: Rule; bad: number[]; first?: string; broken?: 'column' | 'value' };

export function checkRule(headers: string[], rows: string[][], rule: Rule, today: string): RuleCheck {
 const c = headers.findIndex(h => fold(h) === fold(rule.column));
 if (c < 0) return { rule, bad: [], broken: 'column' };
 const bad: number[] = [];
 const cell = (r: string[]) => (r[c] ?? '').trim();
 if (rule.op === 'notBlank') rows.forEach((r, i) => { if (!cell(r)) bad.push(i); });
 else if (rule.op === 'unique') {
  const seen = new Set<string>();
  rows.forEach((r, i) => { const v = cell(r); if (!v) return; if (seen.has(v)) bad.push(i); else seen.add(v); });
 } else if (rule.op === 'oneOf') {
  const ok = new Set(list(rule.value).map(fold));
  if (!ok.size) return { rule, bad, broken: 'value' };
  rows.forEach((r, i) => { const v = cell(r); if (v && !ok.has(fold(v))) bad.push(i); });
 } else if (rule.op === 'pattern') {
  const re = patternOf(rule.value ?? '');
  if (!re) return { rule, bad, broken: 'value' };
  rows.forEach((r, i) => { const v = cell(r); if (v && !re.test(v)) bad.push(i); });
 } else {
  const a = operand(rule.value, headers, today), b = rule.op === 'between' ? operand(rule.value2, headers, today) : null;
  if (a.kind === 'bad' || (b && b.kind === 'bad')) return { rule, bad, broken: 'value' };
  rows.forEach((r, i) => {
   const v = cell(r);
   if (!v) return; // los vacíos son asunto de «no vacío»
   const x = cmp(v, a, r);
   let ok: boolean;
   if (x === null) ok = false;
   else if (rule.op === 'gt') ok = x > 0;
   else if (rule.op === 'gte') ok = x >= 0;
   else if (rule.op === 'lt') ok = x < 0;
   else if (rule.op === 'lte') ok = x <= 0;
   else { const y = cmp(v, b!, r); ok = y !== null && x >= 0 && y <= 0; }
   if (!ok) bad.push(i);
  });
 }
 return { rule, bad, first: bad.length ? cell(rows[bad[0]]) : undefined };
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('es-MX')} ${n === 1 ? one : many}`;
const lines = (bad: number[], line: (r: number) => number) => bad.slice(0, 10).map(line).join(', ') + (bad.length > 10 ? '…' : '');

// Cada regla que falla se vuelve un problema más, con el mismo formato que los automáticos.
export function ruleIssues(headers: string[], rows: string[][], rules: Rule[], today: string, line: (r: number) => number = r => r + 2): Issue[] {
 return rules.flatMap(rule => {
  const res = checkRule(headers, rows, rule, today);
  if (!res.bad.length) return [];
  const c = headers.findIndex(h => fold(h) === fold(rule.column)), n = res.bad.length;
  const issue: Issue = {
   id: `own-${rule.id}`, own: true, severity: rule.op === 'notBlank' ? 'medium' : 'high', column: c,
   title: [`Regla: ${ruleText(rule, true)}`, `Rule: ${ruleText(rule, false)}`],
   detail: [`${plural(n, 'fila no cumple', 'filas no cumplen')} (fila ${lines(res.bad, line)}). Es tu regla: se marca, no se corrige sola.`,
    `${n.toLocaleString('en-US')} ${n === 1 ? 'row breaks' : 'rows break'} it (row ${lines(res.bad, line)}). It is your rule: flagged, not auto-fixed.`],
   example: `${line(res.bad[0])}: ${rule.column} = ${res.first || '∅'}`,
   cells: res.bad.map(r => [r, c] as [number, number]), rows: res.bad,
  };
  return [issue];
 });
}

// Antes de agregarla: qué le falta a la regla para poder evaluarse (null = está bien).
export function ruleProblem(r: Rule, headers: string[]): 'column' | 'value' | 'value2' | null {
 if (!headers.some(h => fold(h) === fold(r.column))) return 'column';
 if (r.op === 'oneOf') return list(r.value).length ? null : 'value';
 if (r.op === 'pattern') return patternOf(r.value ?? '') ? null : 'value';
 if (!needsValue(r.op)) return null;
 if (operand(r.value, headers, '2000-01-01').kind === 'bad') return 'value';
 if (r.op === 'between' && operand(r.value2, headers, '2000-01-01').kind === 'bad') return 'value2';
 return null;
}

// Lo que el constructor propone al elegir columna, según lo que ya se ve en los datos.
export function proposeRule(kind: 'number' | 'date' | 'category' | 'text', top: [string, number][], min?: number): Pick<Rule, 'op' | 'value' | 'value2'> {
 if (kind === 'number') return { op: 'gte', value: min !== undefined && min < 0 ? String(min) : '0' };
 if (kind === 'date') return { op: 'lte', value: 'hoy' };
 if (kind === 'category') return { op: 'oneOf', value: top.map(([v]) => v).join(', ') };
 return { op: 'notBlank' };
}
