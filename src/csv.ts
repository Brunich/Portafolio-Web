import { decideNumbers, numberHint, readNumber, scanNumbers } from './quality.ts';
import type { NumHint, NumRead } from './quality.ts';
import { parseDate } from './dates.ts';
export type CsvFixes = { blank: number; short: number; long: number };
// `grid`: todas las filas tal como llegaron, para poder escoger otra fila de encabezados sin volver a leer.
// `head`: índice de esa fila en `grid`. `sep`: separador del archivo (pista para leer números).
export type CsvData = { headers: string[]; rows: string[][]; fixes?: CsvFixes; grid?: string[][]; head?: number; sep?: string };

// Excel en español guarda los CSV en Windows-1252 y el «Texto Unicode» en UTF-16: se detecta solo.
export function decodeBytes(buf: ArrayBuffer): string {
 const b = new Uint8Array(buf);
 if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
 if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
 // UTF-16 sin BOM: texto latino deja un byte nulo en cada posición impar. Sin esto se tomaría por binario.
 const n = Math.min(b.length, 4096) & ~1;
 if (n >= 4) { let odd = 0, even = 0; for (let i = 0; i < n; i += 2) { if (!b[i]) even++; if (!b[i + 1]) odd++; } if (odd > n / 2 * 0.4 && even < n / 2 * 0.05) return new TextDecoder('utf-16le').decode(b); }
 try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}

// Una imagen o un PDF renombrado a .csv se «lee» igual, como basura de una columna. El texto real no trae
// bytes nulos y casi nunca caracteres de control fuera de tabulador y saltos de línea.
export function looksBinary(text: string): boolean {
 if (text.includes('\0')) return true;
 const part = text.slice(0, 65536);
 const ctrl = part.match(/[\x01-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f�]/g)?.length ?? 0;
 return ctrl > 8 && ctrl > part.length * 0.01;
}

// Lector tolerante, como Excel: salta líneas vacías, rellena filas cortas y convierte los datos de más en columnas.
// Nunca descarta contenido; lo que ajusta lo cuenta en `fixes`.
export function parseCsv(source: string): CsvData {
 const { records, sep } = readRecords(source);
 const head = records.findIndex(r => !isEmpty(r));
 if (head < 0) throw new Error('EMPTY');
 const data = tableAt(records, head, sep);
 data.fixes!.blank += head;
 return data;
}

const isEmpty = (r: string[]) => r.every(v => v === '');
function readRecords(source: string): { records: string[][]; sep: string } {
 const text = source.replace(/^﻿/, '');
 if (!text.trim()) throw new Error('EMPTY');
 if (looksBinary(text)) throw new Error('BINARY');
 const counts: Record<string, number> = { ',': 0, ';': 0, '\t': 0, '|': 0 };
 let quoted = false;
 for (let i = 0; i < text.length; i++) {
  const c = text[i];
  if (c === '"') { if (quoted && text[i + 1] === '"') i++; else quoted = !quoted; }
  if (!quoted) { if (c === '\n' || c === '\r') break; if (c in counts) counts[c]++; }
 }
 const [best, seen] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
 const delimiter = seen > 0 ? best : ',';
 const records: string[][] = [];
 let row: string[] = [], value = '', inQuotes = false, closed = false;
 const cell = () => { row.push(value); value = ''; closed = false; };
 const record = () => { cell(); records.push(row); row = []; };
 for (let i = 0; i < text.length; i++) {
  const c = text[i];
  if (inQuotes) {
   if (c === '"') { if (text[i + 1] === '"') { value += '"'; i++; } else { inQuotes = false; closed = true; } }
   else value += c;
  } else if (c === delimiter) cell();
  else if (c === '\r' || c === '\n') { record(); if (c === '\r' && text[i + 1] === '\n') i++; }
  else if (c === '"' && value === '' && !closed) inQuotes = true;
  else if (closed) throw new Error(`INVALID_QUOTE:${records.length + 1}`);
  else value += c; // una comilla suelta en medio (5" tornillo) se queda como texto
 }
 if (inQuotes) throw new Error(`UNCLOSED_QUOTE:${records.length + 1}`);
 if (value !== '' || row.length || closed) record();
 return { records, sep: delimiter };
}

// Arma la tabla tomando `head` como fila de encabezados; lo de arriba se ignora. No modifica `grid`:
// las filas que ya tienen el ancho correcto se usan tal cual, sin copiarlas.
export function tableAt(grid: string[][], head: number, sep?: string): CsvData {
 const fixes: CsvFixes = { blank: 0, short: 0, long: 0 };
 let end = grid.length;
 while (end > head + 1 && isEmpty(grid[end - 1])) { end--; fixes.blank++; }
 const rawHeaders = grid[head].slice();
 // Una línea vacía sólo es «de sobra» si tiene menos celdas que el encabezado; en un archivo
 // de una columna es una celda vacía de verdad y se conserva.
 const kept = grid.slice(head + 1, end).filter(r => { const skip = isEmpty(r) && r.length < rawHeaders.length; if (skip) fixes.blank++; return !skip; });
 let width = rawHeaders.length;
 const cut = kept.map(r => {
  let n = r.length;
  while (n > width && r[n - 1] === '') n--; // «1,2,» con coma de más
  if (n > width) { fixes.long++; width = n; }
  return n === r.length ? r : r.slice(0, n);
 });
 const rows = cut.map(r => {
  if (r.length >= width) return r;
  if (r.length < rawHeaders.length) fixes.short++;
  const c = r.slice(); while (c.length < width) c.push(''); return c;
 });
 while (rawHeaders.length < width) rawHeaders.push('');
 const used = new Set<string>();
 const reserved = new Set(rawHeaders.map(h => h.trim()).filter(Boolean));
 const headers = rawHeaders.map((h, index) => {
  const base = h.trim() || `Column ${index + 1}`;
  let name = base, suffix = 2;
  while (used.has(name) || (name !== base && reserved.has(name))) name = `${base} (${suffix++})`;
  used.add(name); return name;
 });
 return { headers, rows, fixes, grid, head, sep };
}

// Los reportes exportados traen arriba el título, la fecha y una fila vacía. El encabezado es la primera
// fila con la mayoría de las celdas llenas, casi todas de texto, y debajo filas con la misma forma.
// Sólo se saltan filas ralas (una o dos celdas): si la primera fila densa no convence, se queda la de siempre.
const numberish = (v: string) => /^-?[\d.,]+%?$/.test(v) || !!parseDate(v);
export function guessHeader(grid: string[][]): number {
 const filled = (r: string[]) => { let n = 0; for (const v of r) if (v.trim()) n++; return n; };
 const first = grid.findIndex(r => filled(r) > 0);
 if (first < 0) return 0;
 for (let i = first; i < Math.min(grid.length - 1, first + 30); i++) {
  const n = filled(grid[i]);
  if (!n) continue;
  const below: number[] = [];
  for (let j = i + 1; j < grid.length && below.length < 5; j++) { const k = filled(grid[j]); if (k) below.push(k); }
  if (!below.length) return first;
  const width = Math.max(n, ...below);
  if (n * 2 <= width && n <= 2) continue;
  const texts = grid[i].filter(v => v.trim() && !numberish(v.trim())).length;
  const steady = below.every(k => k * 2 >= n);
  return texts * 2 > n && steady ? i : first;
 }
 return first;
}

export function cleanRows(rows:string[][],trim:boolean,dedupe:boolean):string[][] {
 const seen=new Set<string>();
 return rows.map(row=>row.map(v=>trim?v.trim():v)).filter(row=>{
  const key=JSON.stringify(row);if(dedupe&&seen.has(key))return false;seen.add(key);return true;
 });
}
export function summarize(rows:string[][]) {
 return {rows:rows.length,missing:rows.reduce((n,r)=>n+r.filter(v=>!v.trim()).length,0),duplicates:rows.length-new Set(rows.map(r=>JSON.stringify(r))).size};
}
export function exportCsv(headers:string[],rows:string[][]):string {
 const encode=(value:string)=>{
  const negativeNumber=/^-\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(value.trim());
  const safe=/^[\s\u0000-\u001f]*[=+@-]/.test(value)&&!negativeNumber?`'${value}`:value;
  return /[",\r\n]/.test(safe)?`"${safe.replace(/"/g,'""')}"`:safe;
 };
 return [headers,...rows].map(row=>row.map(encode).join(',')).join('\r\n');
}

export type ColumnKind = 'number' | 'date' | 'category' | 'text';
export type ColumnProfile = { name: string; kind: ColumnKind; filled: number; blanks: number; unique: number; top: [string, number][]; min?: number; max?: number; median?: number; numbers?: number[]; from?: string; to?: string; perDay?: [string, number][]; num?: NumRead };

const isoOf = (v: string) => parseDate(v)?.iso ?? '';
const CODE = /^(id|folio|lote|clave|codigo|sku|orden|pedido|ticket|matricula|serie|no\.?)(\b|_|\s|$)/;

// `hint`: la convención de números del archivo como se abrió; si falta, se saca de estas mismas filas.
export function profileColumns(headers: string[], rows: string[][], hint?: NumHint): ColumnProfile[] {
 const all = headers.map((_, index) => rows.map(r => (r[index] ?? '').trim()));
 const scans = all.map(scanNumbers);
 const fileNum = hint ?? numberHint(scans);
 return headers.map((name, index) => {
  const values = all[index];
  const present = values.filter(Boolean);
  const num = decideNumbers(scans[index], fileNum);
  const counts = new Map<string, number>();
  present.forEach(v => counts.set(v, (counts.get(v) ?? 0) + 1));
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6);
  // Un lote o un folio puede ser puro número, pero sumarlo o promediarlo no significa nada: es un código.
  const code = CODE.test(name.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
  const numbers = code || !scans[index].nums ? [] : present.map(v => readNumber(v, num.style));
  let kind: ColumnKind = 'text';
  if (code) kind = present.length && counts.size <= Math.max(3, present.length * 0.6) ? 'category' : 'text';
  else if (present.length && numbers.length && numbers.every(n => !Number.isNaN(n))) kind = 'number';
  else if (present.length && present.every(v => isoOf(v))) kind = 'date';
  else if (present.length && counts.size <= Math.max(3, present.length * 0.6)) kind = 'category';
  const profile: ColumnProfile = { name, kind, filled: values.length ? present.length / values.length : 0, blanks: values.length - present.length, unique: counts.size, top };
  if (kind === 'number') { const sorted = [...numbers].sort((a, b) => a - b); profile.numbers = numbers; profile.num = num; profile.min = sorted[0]; profile.max = sorted[sorted.length - 1]; profile.median = sorted[Math.floor(sorted.length / 2)]; }
  if (num.mixed) profile.num = num;
  if (kind === 'date') { const days = new Map<string, number>(); present.forEach(v => { const d = isoOf(v); days.set(d, (days.get(d) ?? 0) + 1); }); profile.perDay = [...days].sort(); profile.from = profile.perDay[0][0]; profile.to = profile.perDay[profile.perDay.length - 1][0]; }
  return profile;
 });
}
