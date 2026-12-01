// Revisión de calidad de un CSV: qué está mal, dónde, y cómo arreglarlo sin adivinar.
// Las reglas sólo corrigen solas lo que es mecánico; lo que requiere criterio se marca para revisión.
import { parseDate, toIso } from './dates.ts';
export type Severity = 'high' | 'medium' | 'low' | 'info';
export type Issue = {
 id: string; severity: Severity; column?: number; own?: boolean;
 title: [string, string]; detail: [string, string]; example?: string;
 cells: [number, number][]; rows?: number[];
 fix?: (rows: string[][]) => string[][]; fixLabel?: [string, string]; fixDone?: [string, string];
};

const foldRaw = (v: string) => v.trim().toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');
// Una columna repite pocos valores: con 100 000 filas normalizar cada celda era lo más caro de la revisión.
const folded = new Map<string, string>();
const fold = (v: string) => { let f = folded.get(v); if (f === undefined) { if (folded.size > 50000) folded.clear(); f = foldRaw(v); folded.set(v, f); } return f; };
const THOUSANDS = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/, PLAIN = /^-?\d+(\.\d+)?$/;
const EU_THOUSANDS = /^-?\d{1,3}(\.\d{3})+(,\d+)?$/, EU_PLAIN = /^-?\d+(,\d+)?$/;
// Dos convenciones: «1,200.5» (México, EE. UU., Excel en .xlsx) y «1.200,5» (España, Excel en español con «;»).
export type NumStyle = 'us' | 'eu';
export const readNumber = (v: string, style: NumStyle = 'us') => {
 const t = v.trim();
 if (style === 'eu') return EU_THOUSANDS.test(t) || EU_PLAIN.test(t) ? Number(t.replace(/\./g, '').replace(',', '.')) : NaN;
 return THOUSANDS.test(t) ? Number(t.replace(/,/g, '')) : PLAIN.test(t) ? Number(t) : NaN;
};
export const toNumber = (v: string) => readNumber(v, 'us');

// Qué dice un valor de la convención. «1.200» y «1,200» (un separador y tres cifras) caben en las dos:
// por sí solos no deciden nada, por eso se mira la columna entera y luego el resto del archivo.
type Shape = 'int' | 'us' | 'eu' | 'dot' | 'comma' | null;
function shapeOf(t: string): Shape {
 if (!/^-?[\d.,]+$/.test(t)) return null;
 if (/^-?\d+$/.test(t)) return 'int';
 if (/^-?\d{1,3}\.\d{3}$/.test(t)) return 'dot';
 if (/^-?\d{1,3},\d{3}$/.test(t)) return 'comma';
 const us = THOUSANDS.test(t) || PLAIN.test(t), eu = EU_THOUSANDS.test(t) || EU_PLAIN.test(t);
 return us && !eu ? 'us' : eu && !us ? 'eu' : null;
}
export type NumScan = { nums: number; us: number; eu: number; dot: number; comma: number; other: number; ambEx?: string };
export function scanNumbers(values: string[]): NumScan {
 const s: NumScan = { nums: 0, us: 0, eu: 0, dot: 0, comma: 0, other: 0 };
 for (const v of values) {
  const t = v.trim(); if (!t) continue;
  const k = shapeOf(t);
  if (!k) { s.other++; continue; }
  s.nums++;
  if (k !== 'int') s[k]++;
  if ((k === 'dot' || k === 'comma') && !s.ambEx) s.ambEx = t;
 }
 return s;
}
// La pista del archivo: lo que dicen las columnas que sí son claras; si ninguna lo es, el separador.
// Un CSV con «,» no puede usar coma decimal; uno con «;» suele venir de Excel en español, pero no siempre.
export type NumHint = { style: NumStyle; why: 'columns' | 'sep' | 'guess' };
export function numberHint(scans: NumScan[], sep?: string): NumHint {
 let us = 0, eu = 0;
 scans.forEach(s => { if (s.us > s.eu) us++; else if (s.eu > s.us) eu++; });
 if (us !== eu) return { style: eu > us ? 'eu' : 'us', why: 'columns' };
 // Sin separador conocido (tablas ya armadas, .xlsx) se queda la lectura de siempre: «1,200» son miles.
 if (sep === ',' || sep === undefined) return { style: 'us', why: 'sep' };
 return { style: sep === ';' ? 'eu' : 'us', why: 'guess' };
}
export const fileHint = (headers: string[], rows: string[][], sep?: string) => numberHint(headers.map((_, c) => scanNumbers(rows.map(r => r[c] ?? ''))), sep);
// Cómo se lee una columna. `doubt`: valores como «1.200» que se leyeron por suposición, sin pruebas en el archivo.
export type NumRead = { style: NumStyle; why: 'column' | NumHint['why']; doubt: number; mixed: number; seps: number; ambEx?: string };
export function decideNumbers(s: NumScan, hint: NumHint): NumRead {
 const seps = s.us + s.eu + s.dot + s.comma;
 if (s.us || s.eu) return { style: s.eu > s.us ? 'eu' : 'us', why: 'column', doubt: 0, mixed: Math.min(s.us, s.eu), seps };
 return { style: hint.style, why: hint.why, doubt: hint.why === 'guess' ? s.dot + s.comma : 0, mixed: 0, seps, ambEx: s.ambEx };
}
const plainOf = (v: string, style: NumStyle) => style === 'eu' ? v.trim().replace(/\./g, '').replace(',', '.') : v.trim().replace(/,/g, '');
// Fila en el archivo: la 1 es el encabezado. Tras quitar repetidas se usa la línea original, no la posición.
let lineOf: ((r: number) => number) | undefined;
const line = (r: number) => lineOf ? lineOf(r) : r + 2;
// En un empate gana la forma «bien escrita»: mayúscula inicial, con acentos y nunca TODO EN MAYÚSCULAS.
const tidy = (v: string) => (/^\p{Lu}/u.test(v) ? 2 : 0) + (/[À-ſ]/.test(v) ? 1 : 0) - (v === v.toUpperCase() && /\p{L}{2}/u.test(v) ? 3 : 0);
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// CURP: el último carácter es un dígito verificador sobre los 17 anteriores.
const CURP_ABC = '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
export function curpOk(v: string) {
 if (!/^[A-Z][AEIOUX][A-Z]{2}\d{6}[HMX][A-Z]{2}[B-DF-HJ-NP-TV-Z]{3}[A-Z\d]\d$/.test(v)) return false;
 const sum = [...v.slice(0, 17)].reduce((s, ch, i) => s + CURP_ABC.indexOf(ch) * (18 - i), 0);
 return (10 - sum % 10) % 10 === Number(v[17]);
}
const upper = (v: string) => v.toUpperCase().replace(/[\s.-]/g, '');
const MX: { col: RegExp; name: [string, string]; bad: string; rule: [string, string]; ok: (v: string) => boolean; fmt: (v: string) => string }[] = [
 { col: /^rfc\b|\brfc$/, name: ['RFC', 'RFC'], bad: 'RFC inválido', rule: ['3 o 4 letras, 6 dígitos de fecha y 3 de homoclave', '3–4 letters, 6 date digits, 3-char check'],
  ok: v => /^[A-ZÑ&]{3,4}\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])[A-Z\d]{3}$/.test(v), fmt: upper },
 { col: /^curp\b|\bcurp$/, name: ['CURP', 'CURP'], bad: 'CURP inválida', rule: ['18 caracteres con dígito verificador', '18 chars with check digit'], ok: curpOk, fmt: upper },
 { col: /correo|e-?mail|^mail$/, name: ['correo', 'email'], bad: 'Correo inválido', rule: ['nombre@dominio.algo', 'name@domain.tld'],
  ok: v => /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(v), fmt: v => v.toLowerCase().replace(/\s/g, '') },
 { col: /telefono|tel\b|^tel|celular|whats|movil/, name: ['teléfono', 'phone'], bad: 'Teléfono inválido', rule: ['10 dígitos', '10 digits'],
  ok: v => /^\d{10}$/.test(v), fmt: v => { const d = v.replace(/\D/g, ''); return d.length === 12 && d.startsWith('52') ? d.slice(2) : d.length === 13 && d.startsWith('521') ? d.slice(3) : d; } },
 { col: /^(c\.? ?p\.?|codigo postal|cod postal)$/, name: ['código postal', 'postal code'], bad: 'CP inválido', rule: ['5 dígitos', '5 digits'],
  ok: v => /^\d{5}$/.test(v), fmt: v => /^\d{4}$/.test(v) ? '0' + v : v.replace(/\s/g, '') },
];

// `hint` viene del archivo tal como se abrió: si se calculara de nuevo tras convertir una columna,
// las demás cambiarían de lectura a medio camino.
export function detectIssues(headers: string[], rows: string[][], lines?: (r: number) => number, hint?: NumHint): Issue[] {
 lineOf = lines;
 try { return detect(headers, rows, hint ?? fileHint(headers, rows)); } finally { lineOf = undefined; }
}
function detect(headers: string[], rows: string[][], hint: NumHint): Issue[] {
 const issues: Issue[] = [];
 const col = (c: number) => rows.map(r => r[c] ?? '');

 // 1. Reglas de negocio: más rechazadas que revisadas, o negativos en conteos.
 const rej = headers.findIndex(h => /rechaz/i.test(h)), rev = headers.findIndex(h => /revis|inspecc/i.test(h));
 if (rej >= 0 && rev >= 0) {
  const bad = rows.map((r, i) => [i, toNumber(r[rej]), toNumber(r[rev])] as const).filter(([, a, b]) => a > b);
  if (bad.length) issues.push({ id: 'rule-rej', severity: 'high', column: rej, title: ['Más rechazadas que revisadas', 'More rejected than inspected'],
   detail: [`${plural(bad.length, 'fila', 'filas')} (${bad.map(([i]) => line(i)).join(', ')}) reporta más piezas rechazadas que revisadas. Suele ser un dígito de más al capturar; necesita que alguien lo confirme.`, `${plural(bad.length, 'row', 'rows')} (${bad.map(([i]) => line(i)).join(', ')}) report more rejected than inspected parts. Usually an extra digit at entry; someone must confirm it.`],
   example: bad.map(([i, a, b]) => `${rows[i][0]}: ${a} / ${b}`)[0], cells: bad.flatMap(([i]) => [[i, rej], [i, rev]] as [number, number][]), rows: bad.map(([i]) => i) });
 }
 headers.forEach((h, c) => {
  if (!/dias|días|piezas|cantidad|unidades|monto/i.test(h)) return;
  const neg = col(c).map((v, i) => [i, toNumber(v)] as const).filter(([, n]) => n < 0);
  if (neg.length) issues.push({ id: `neg-${c}`, severity: 'high', column: c, title: [`Negativos en «${h}»`, `Negative values in “${h}”`],
   detail: [`Un conteo no puede ser negativo: fila ${neg.map(([i]) => line(i)).join(', ')}. Revísalo a mano.`, `A count cannot be negative: row ${neg.map(([i]) => line(i)).join(', ')}. Review it by hand.`],
   example: `${h} = ${neg[0][1]}`, cells: neg.map(([i]) => [i, c] as [number, number]) });
 });

 // 2. Filas repetidas exactas (exportaciones dobles).
 const seen = new Map<string, number>(), dup: [number, number][] = [];
 rows.forEach((r, i) => { const k = JSON.stringify(r.map(v => v.trim())); if (seen.has(k)) dup.push([i, seen.get(k)!]); else seen.set(k, i); });
 if (dup.length) issues.push({ id: 'dup', severity: 'medium', title: ['Filas repetidas', 'Duplicate rows'],
  detail: [cap(dup.map(([i, j]) => `la fila ${line(i)} repite la ${line(j)}`).join('; ')) + '. Pasa cuando un reporte se exporta dos veces.', cap(dup.map(([i, j]) => `row ${line(i)} repeats row ${line(j)}`).join('; ')) + '. Typical when a report is exported twice.'],
  example: `fila ${line(dup[0][0])} = fila ${line(dup[0][1])} → se queda una`, cells: dup.flatMap(([i]) => headers.map((_, c) => [i, c] as [number, number])), rows: dup.map(([i]) => i),
  fix: rs => { const s = new Set<string>(); return rs.filter(r => { const k = JSON.stringify(r.map(v => v.trim())); if (s.has(k)) return false; s.add(k); return true; }); },
  fixLabel: ['Quitar repetidas', 'Remove duplicates'], fixDone: [`Quité ${plural(dup.length, 'fila repetida', 'filas repetidas')}`, `Removed ${plural(dup.length, 'duplicate row', 'duplicate rows')}`] });

 headers.forEach((h, c) => {
  const values = col(c), present = values.filter(v => v.trim());
  // 3. Mismo valor escrito distinto (mayúsculas, acentos, espacios).
  const groups = new Map<string, Map<string, number>>();
  present.forEach(v => { const k = fold(v), t = v.trim(); if (!groups.has(k)) groups.set(k, new Map()); groups.get(k)!.set(t, (groups.get(k)!.get(t) ?? 0) + 1); });
  const messy = [...groups.values()].filter(g => g.size > 1);
  if (messy.length && groups.size <= Math.max(4, present.length * 0.6)) {
   const canon = new Map<string, string>();
   messy.forEach(g => { const best = [...g].sort((a, b) => b[1] - a[1] || tidy(b[0]) - tidy(a[0]))[0][0]; g.forEach((_, form) => canon.set(fold(form), best)); });
   const cells = values.map((v, i) => [i, v] as const).filter(([, v]) => v.trim() && canon.has(fold(v)) && v.trim() !== canon.get(fold(v))).map(([i]) => [i, c] as [number, number]);
   const forms = messy.map(g => [...g.keys()].map(f => `«${f}»`).join(' / '));
   issues.push({ id: `case-${c}`, severity: 'medium', column: c, title: [`«${h}» escrito de varias formas`, `“${h}” written several ways`],
    detail: [`${forms.join('; ')}. Para contar y agrupar deben ser un solo valor; se unifica con la forma más usada.`, `${forms.join('; ')}. To count and group they must be one value; unified to the most common form.`],
    example: cells.length ? `«${values[cells[0][0]].trim()}» → «${canon.get(fold(values[cells[0][0]]))}»` : forms[0], cells,
    fix: rs => rs.map(r => r.map((v, j) => j === c && v.trim() && canon.has(fold(v)) ? canon.get(fold(v))! : v)),
    fixLabel: ['Unificar', 'Unify'], fixDone: [`Unifiqué ${plural(cells.length, 'valor', 'valores')} en «${h}»`, `Unified ${plural(cells.length, 'value', 'values')} in “${h}”`] });
  }
  // 4. Fechas escritas de varias formas (02/03/2026, 2-mar-2026, 2026-03-02…): mezcladas se ordenan mal.
  // Se corta en el primer valor que no es fecha: en columnas de texto cuesta una sola lectura.
  const shapes = new Set<string>(); let allDates = present.length > 0;
  for (const v of present) { const p = parseDate(v); if (!p) { allDates = false; break; } shapes.add(p.shape); }
  if (allDates && shapes.size > 1) {
   const cells = values.map((v, i) => [i, v.trim() ? parseDate(v) : null] as const).filter(([, p]) => p && p.shape !== 'iso').map(([i]) => [i, c] as [number, number]);
   const n = cells.length, first = values[cells[0][0]].trim();
   issues.push({ id: `date-${c}`, severity: 'medium', column: c, title: [`Fechas en ${shapes.size} formatos en «${h}»`, `${shapes.size} date formats in “${h}”`],
    detail: [`${present.length - n} en AAAA-MM-DD y ${n} escritas de otra forma. Mezcladas se ordenan mal; se convierten a AAAA-MM-DD leyendo día antes que mes (formato de México).`, `${present.length - n} as YYYY-MM-DD and ${n} written another way. Mixed, they sort wrong; converted to YYYY-MM-DD reading day before month (Mexican format).`],
    example: `${first} → ${toIso(first)}`, cells,
    fix: rs => rs.map(r => r.map((v, j) => j === c && v.trim() ? toIso(v) ?? v : v)),
    fixLabel: ['Convertir', 'Convert'], fixDone: [`Convertí ${plural(n, 'fecha', 'fechas')} a AAAA-MM-DD`, `Converted ${plural(n, 'date', 'dates')} to YYYY-MM-DD`] });
  }
  // 5. Números: convención de cada columna, valores ambiguos, dos formatos mezclados y texto entre números.
  const scan = scanNumbers(values), seps = scan.us + scan.eu + scan.dot + scan.comma;
  // Una columna de puros enteros (folios, conteos) no tiene nada que revisar aquí: con 100 000 filas se nota.
  if (scan.nums && scan.nums >= scan.other * 2 && (seps || scan.other)) {
   const read = decideNumbers(scan, hint), { style } = read;
   const parsed = values.map(v => v.trim() ? readNumber(v, style) : NaN);
   const odd = values.map((v, i) => [i, v.trim()] as const).filter(([i, v]) => v && Number.isNaN(parsed[i]));
   const rewrite = seps ? values.map((v, i) => [i, v] as const).filter(([i, v]) => !Number.isNaN(parsed[i]) && plainOf(v, style) !== v.trim()) : [];
   const cellsOf = (l: readonly (readonly [number, string])[]) => l.map(([i]) => [i, c] as [number, number]);
   if (read.mixed) {
    const minority = scan.us > scan.eu ? ['1.234,5', '1,234.5'] : ['1,234.5', '1.234,5'];
    issues.push({ id: `nummix-${c}`, severity: 'medium', column: c, title: [`Números en dos formatos en «${h}»`, `Numbers in two formats in “${h}”`],
     detail: [`${plural(read.mixed, 'valor está escrito', 'valores están escritos')} como ${minority[0]} y el resto como ${minority[1]}. No se puede saber cuál es el bueno: no se convierte nada; revísalo en el archivo.`, `${plural(read.mixed, 'value is', 'values are')} written like ${minority[0]} and the rest like ${minority[1]}. There is no way to tell which is right: nothing is converted; check the file.`],
     example: odd[0]?.[1], cells: cellsOf(odd) });
   } else if (read.doubt) {
    const ex = read.ambEx ?? '', n = readNumber(ex, style);
    issues.push({ id: `numamb-${c}`, severity: 'medium', column: c, title: [`Números ambiguos en «${h}»`, `Ambiguous numbers in “${h}”`],
     detail: [`${plural(read.doubt, 'valor como', 'valores como')} «${ex}» pueden ser miles o decimales y en el archivo nada lo aclara. Se leyó «${ex}» como ${n} (${style === 'eu' ? 'decimal «,», por el separador «;»' : 'decimal «.»'}). No se cambió nada: si es al revés, corrígelo en el archivo.`,
      `${plural(read.doubt, 'value like', 'values like')} “${ex}” could be thousands or decimals and nothing in the file settles it. “${ex}” was read as ${n} (${style === 'eu' ? 'decimal “,”, from the “;” delimiter' : 'decimal “.”'}). Nothing was changed: if it is the other way round, fix it in the file.`],
     example: `${ex} → ${n}`, cells: cellsOf(values.map((v, i) => [i, v.trim()] as const).filter(([, v]) => /^-?\d{1,3}[.,]\d{3}$/.test(v))) });
   } else if (rewrite.length) {
    const eu = style === 'eu';
    issues.push({ id: `num-${c}`, severity: 'low', column: c, title: eu ? [`Números con coma decimal en «${h}»`, `Decimal comma in “${h}”`] : [`Separador de miles en «${h}»`, `Thousands separator in “${h}”`],
     detail: eu ? [`Separador de miles «.» y decimal «,» detectado${read.why === 'columns' ? ' (como en el resto del archivo)' : ''}. Se pasan a punto decimal para que sumen en SQL, gráficas y Excel.`, `Thousands “.” and decimal “,” detected${read.why === 'columns' ? ' (as in the rest of the file)' : ''}. Converted to a decimal point so they add up in SQL, charts and Excel.`]
      : [`Excel lo mostraría como texto y no lo sumaría. Se quita la coma.`, `Excel would treat it as text and not add it up. The comma is removed.`],
     example: `${rewrite[0][1].trim()} → ${plainOf(rewrite[0][1], style)}`, cells: cellsOf(rewrite),
     fix: rs => rs.map(r => r.map((v, j) => j === c && v.trim() && !Number.isNaN(readNumber(v, style)) ? plainOf(v, style) : v)),
     fixLabel: eu ? ['Convertir', 'Convert'] : ['Quitar comas', 'Remove commas'], fixDone: [`Normalicé ${plural(rewrite.length, 'número', 'números')} en «${h}»`, `Normalized ${plural(rewrite.length, 'number', 'numbers')} in “${h}”`] });
   }
   // Un «n/a» entre números hace que la columna entera se lea como texto: suma, promedio y gráfica se pierden.
   const words = odd.filter(([, v]) => shapeOf(v) === null);
   if (!read.mixed && words.length && scan.nums >= 2) {
    const kinds = [...new Set(words.map(([, v]) => v))].slice(0, 3).map(v => `«${v}»`).join(', ');
    issues.push({ id: `numtext-${c}`, severity: 'medium', column: c, title: [`Texto en una columna de números: «${h}»`, `Text in a number column: “${h}”`],
     detail: [`${plural(words.length, 'celda no es número', 'celdas no son número')} (${kinds}; fila ${words.map(([i]) => line(i)).slice(0, 12).join(', ')}). Mientras estén, la columna no suma ni se grafica. Decide si van vacías o con otro valor.`, `${plural(words.length, 'cell is not a number', 'cells are not numbers')} (${kinds}; row ${words.map(([i]) => line(i)).slice(0, 12).join(', ')}). While they stay, the column cannot be added up or charted. Decide whether they should be blank or another value.`],
     example: words[0][1], cells: cellsOf(words) });
   }
  }
  // 6. Vacíos: se señalan, no se inventan.
  const blanks = values.map((v, i) => [i, v] as const).filter(([, v]) => !v.trim());
  if (blanks.length) issues.push({ id: `blank-${c}`, severity: 'info', column: c, title: [`Vacíos en «${h}»`, `Blanks in “${h}”`],
   detail: [`${plural(blanks.length, 'celda vacía', 'celdas vacías')} (fila ${blanks.map(([i]) => line(i)).join(', ')}). No se rellenan solas: completar un dato es una decisión.`, `${plural(blanks.length, 'blank cell', 'blank cells')} (row ${blanks.map(([i]) => line(i)).join(', ')}). Not filled automatically: completing data is a decision.`],
   cells: blanks.map(([i]) => [i, c] as [number, number]) });
 });

 // 7. Espacios sobrantes.
 const spaced: [number, number][] = [];
 rows.forEach((r, i) => r.forEach((v, c) => { if (v !== v.trim()) spaced.push([i, c]); }));
 if (spaced.length) issues.push({ id: 'trim', severity: 'low', title: ['Espacios sobrantes', 'Extra spaces'],
  detail: [`${plural(spaced.length, 'celda empieza o termina', 'celdas empiezan o terminan')} con espacios: «Pintura» y «Pintura » no cuentan como lo mismo.`, `${plural(spaced.length, 'cell starts or ends', 'cells start or end')} with spaces: “Paint” and “Paint ” don’t count as the same.`],
  example: `«${rows[spaced[0][0]][spaced[0][1]]}» → «${rows[spaced[0][0]][spaced[0][1]].trim()}»`, cells: spaced,
  fix: rs => rs.map(r => r.map(v => v.trim())), fixLabel: ['Recortar', 'Trim'], fixDone: [`Recorté espacios en ${plural(spaced.length, 'celda', 'celdas')}`, `Trimmed ${plural(spaced.length, 'cell', 'cells')}`] });

 // 8. Datos de México: RFC, CURP, correo, teléfono y código postal. Lo que se arregla sólo con dar formato
 // (mayúsculas, guiones, lada +52, el cero que Excel le quita al CP) se corrige; lo que sigue mal se marca.
 headers.forEach((h, c) => {
  const spec = MX.find(m => m.col.test(fold(h)));
  if (!spec) return;
  const bad = col(c).map((v, i) => [i, v.trim()] as const).filter(([, v]) => v && !spec.ok(v));
  if (!bad.length) return;
  const fixable = bad.filter(([, v]) => spec.ok(spec.fmt(v)));
  const [, first] = fixable[0] ?? bad[0];
  issues.push({ id: `mx-${c}`, severity: fixable.length ? 'low' : 'medium', column: c, title: [`${spec.bad} en «${h}»`, `Invalid ${spec.name[1]} in “${h}”`],
   detail: [`${plural(bad.length, 'valor no cumple', 'valores no cumplen')} el formato de ${spec.name[0]} (${spec.rule[0]}).${fixable.length ? ` ${plural(fixable.length, 'se corrige', 'se corrigen')} sólo con dar formato.` : ''}${bad.length > fixable.length ? ` ${plural(bad.length - fixable.length, 'queda', 'quedan')} para revisar a mano.` : ''}`,
    `${plural(bad.length, 'value does not', 'values do not')} match the ${spec.name[1]} format (${spec.rule[1]}).${fixable.length ? ` ${fixable.length} fixed by formatting alone.` : ''}${bad.length > fixable.length ? ` ${bad.length - fixable.length} left to review by hand.` : ''}`],
   example: fixable.length ? `${first} → ${spec.fmt(first)}` : first, cells: bad.map(([i]) => [i, c] as [number, number]),
   ...(fixable.length ? { fix: (rs: string[][]) => rs.map(r => r.map((v, j) => j === c && v.trim() && !spec.ok(v.trim()) && spec.ok(spec.fmt(v.trim())) ? spec.fmt(v.trim()) : v)),
    fixLabel: ['Dar formato', 'Format'] as [string, string], fixDone: [`Di formato a ${plural(fixable.length, 'valor', 'valores')} en «${h}»`, `Formatted ${plural(fixable.length, 'value', 'values')} in “${h}”`] as [string, string] } : {}) });
 });

 const order: Record<Severity, number> = { high: 0, medium: 1, low: 2, info: 3 };
 return issues.sort((a, b) => order[a.severity] - order[b.severity]);
}
