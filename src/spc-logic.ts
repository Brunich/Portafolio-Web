// Gráficas de control (SPC): con las mediciones de una pieza dice si el proceso está bajo control,
// qué puntos rompen las reglas y cuánto cumple la tolerancia (Cp y Cpk). Sin interfaz, para probarlo solo.
export type Mode = 'I-MR' | 'Xbar-R';
export type Rule = 1 | 2 | 3 | 4 | 5;
export type Point = { label: string; value: number; range: number | null; n: number; rules: Rule[] };
export type Chart = {
 mode: Mode; n: number; points: Point[]; base: number; // puntos usados para calcular los límites
 cl: number; ucl: number; lcl: number; sigma: number;          // gráfica de promedios (o individuales)
 rCl: number; rUcl: number; rLcl: number;                       // gráfica de rangos (o rangos móviles)
 rangeOut: number[];                                            // índices con el rango fuera de su límite
 mean: number; sd: number; count: number;                       // de todas las mediciones
};
export type Capability = { cp: number; cpk: number; pp: number; ppk: number; outside: number; outsidePct: number };

// Constantes de Shewhart para subgrupos de 2 a 10 piezas.
const K: Record<number, { A2: number; D3: number; D4: number; d2: number }> = {
 2: { A2: 1.88, D3: 0, D4: 3.267, d2: 1.128 }, 3: { A2: 1.023, D3: 0, D4: 2.574, d2: 1.693 }, 4: { A2: 0.729, D3: 0, D4: 2.282, d2: 2.059 },
 5: { A2: 0.577, D3: 0, D4: 2.114, d2: 2.326 }, 6: { A2: 0.483, D3: 0, D4: 2.004, d2: 2.534 }, 7: { A2: 0.419, D3: 0.076, D4: 1.924, d2: 2.704 },
 8: { A2: 0.373, D3: 0.136, D4: 1.864, d2: 2.847 }, 9: { A2: 0.337, D3: 0.184, D4: 1.816, d2: 2.97 }, 10: { A2: 0.308, D3: 0.223, D4: 1.777, d2: 3.078 },
};
export const RULES: Record<Rule, [string, string]> = {
 1: ['Un punto fuera de los límites de control', 'A point beyond the control limits'],
 2: ['2 de 3 puntos seguidos cerca del límite, del mismo lado', '2 of 3 points near the limit, same side'],
 3: ['4 de 5 puntos seguidos alejados del centro, del mismo lado', '4 of 5 points away from the center, same side'],
 4: ['8 puntos seguidos del mismo lado del centro', '8 points in a row on one side of the center'],
 5: ['6 puntos seguidos subiendo o bajando (tendencia, Nelson)', '6 points in a row rising or falling (trend, Nelson)'],
};
// De dónde sale cada regla: las 1 a 4 son las de Western Electric; la 5 no es de ellas, es la de tendencia de Nelson.
export const RULE_SET: [string, string] = ['4 reglas de Western Electric y tendencia de 6 puntos (Nelson)', '4 Western Electric rules and a 6-point trend (Nelson)'];
// Qué suele significar cada señal en el piso, para saber qué revisar primero.
export const MEANING: Record<Rule, [string, string]> = {
 1: ['Causa puntual: cambio de material, golpe o error de medición.', 'Assignable one-off cause: material change, knock or measuring error.'],
 2: ['Desplazamiento hacia un lado: revisar el ajuste de la máquina.', 'Shift to one side: check the machine setting.'],
 3: ['Corrimiento pequeño y sostenido: desgaste, temperatura o ajuste.', 'Small sustained shift: wear, temperature or setting.'],
 4: ['Cambio de media: lote de material, operador o herramienta.', 'Mean shift: material batch, operator or tool.'],
 5: ['Tendencia: desgaste de herramienta o calentamiento de máquina.', 'Trend: tool wear or machine warm-up.'],
};

const avg = (v: number[]) => v.reduce((s, x) => s + x, 0) / (v.length || 1);
const std = (v: number[]) => { const m = avg(v); return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, v.length - 1)); };

// Reglas 1 a 4 de Western Electric y la de tendencia de Nelson. Se marca el punto con el que se completa la señal.
export function applyRules(values: number[], cl: number, sigma: number): Rule[][] {
 const out: Rule[][] = values.map(() => []);
 if (!(sigma > 0)) return out;
 const z = values.map(v => (v - cl) / sigma), side = (x: number) => (x > 0 ? 1 : x < 0 ? -1 : 0);
 z.forEach((zi, i) => {
  if (Math.abs(zi) > 3) out[i].push(1);
  for (const s of [1, -1]) {
   const w3 = z.slice(Math.max(0, i - 2), i + 1);
   if (w3.length === 3 && side(zi) === s && Math.abs(zi) > 2 && w3.filter(x => side(x) === s && Math.abs(x) > 2).length >= 2 && !out[i].includes(2)) out[i].push(2);
   const w5 = z.slice(Math.max(0, i - 4), i + 1);
   if (w5.length === 5 && side(zi) === s && Math.abs(zi) > 1 && w5.filter(x => side(x) === s && Math.abs(x) > 1).length >= 4 && !out[i].includes(3)) out[i].push(3);
  }
  const w8 = z.slice(Math.max(0, i - 7), i + 1);
  if (w8.length === 8 && (w8.every(x => x > 0) || w8.every(x => x < 0))) out[i].push(4);
  const w6 = values.slice(Math.max(0, i - 5), i + 1);
  if (w6.length === 6 && (w6.every((x, k) => !k || x > w6[k - 1]) || w6.every((x, k) => !k || x < w6[k - 1]))) out[i].push(5);
 });
 return out;
}

// Una gráfica a partir de mediciones: cada grupo es un subgrupo (varias piezas del mismo momento) o una sola pieza.
// `base`: los límites salen de los primeros `base` puntos (un periodo estable) y con ellos se vigila el resto;
// sin `base`, de todos. Si el periodo de cálculo incluye el problema, los límites se abren y lo esconden.
export function buildChart(groups: { label: string; values: number[] }[], base?: number): Chart | null {
 const gs = groups.map(g => ({ label: g.label, values: g.values.filter(Number.isFinite) })).filter(g => g.values.length);
 const all = gs.flatMap(g => g.values);
 if (all.length < 5) return null;
 const sizes = gs.map(g => g.values.length), n = Math.round(avg(sizes));
 const stats = { mean: avg(all), sd: std(all), count: all.length };
 if (n <= 1 || gs.length < 5) {
  // Individuales y rango móvil: cada medición es un punto.
  const flat = gs.flatMap(g => g.values.map((v, k) => ({ label: g.values.length > 1 ? `${g.label}.${k + 1}` : g.label, v })));
  const mr = flat.map((p, i) => (i ? Math.abs(p.v - flat[i - 1].v) : null)), nb = base && base >= 5 ? Math.min(base, flat.length) : flat.length;
  const mrBar = avg(mr.slice(0, nb).filter((x): x is number => x !== null)), sigma = mrBar / 1.128, cl = avg(flat.slice(0, nb).map(p => p.v));
  const rules = applyRules(flat.map(p => p.v), cl, sigma), rUcl = 3.267 * mrBar;
  return { base: nb, mode: 'I-MR', n: 1, points: flat.map((p, i) => ({ label: p.label, value: p.v, range: mr[i], n: 1, rules: rules[i] })), cl, ucl: cl + 3 * sigma, lcl: cl - 3 * sigma, sigma, rCl: mrBar, rUcl, rLcl: 0, rangeOut: mr.flatMap((m, i) => (m !== null && m > rUcl ? [i] : [])), ...stats };
 }
 const k = K[Math.min(10, Math.max(2, n))];
 const means = gs.map(g => avg(g.values)), ranges = gs.map(g => Math.max(...g.values) - Math.min(...g.values));
 const nb = base && base >= 5 ? Math.min(base, gs.length) : gs.length;
 const cl = avg(means.slice(0, nb)), rBar = avg(ranges.slice(0, nb)), sigma = rBar / k.d2, se = sigma / Math.sqrt(n);
 const rules = applyRules(means, cl, se), rUcl = k.D4 * rBar, rLcl = k.D3 * rBar;
 return { base: nb, mode: 'Xbar-R', n, points: gs.map((g, i) => ({ label: g.label, value: means[i], range: ranges[i], n: g.values.length, rules: rules[i] })), cl, ucl: cl + k.A2 * rBar, lcl: cl - k.A2 * rBar, sigma, rCl: rBar, rUcl, rLcl, rangeOut: ranges.flatMap((r, i) => (r > rUcl || r < rLcl ? [i] : [])), ...stats };
}

// Capacidad contra la tolerancia: Cp/Cpk con la variación de corto plazo (la de la gráfica) y Pp/Ppk con la total.
export function capability(c: Chart, all: number[], lsl?: number, usl?: number): Capability | null {
 const hasL = Number.isFinite(lsl), hasU = Number.isFinite(usl);
 if (!hasL && !hasU) return null;
 // Una tolerancia al revés daría un Cp negativo que parece dato: mejor no calcular.
 if (hasL && hasU && (lsl as number) >= (usl as number)) return null;
 const L = lsl as number, U = usl as number, s = c.sigma, S = c.sd || s, m = c.mean;
 const side = (sig: number) => Math.min(hasU ? (U - m) / (3 * sig) : Infinity, hasL ? (m - L) / (3 * sig) : Infinity);
 const outside = all.filter(v => (hasU && v > U) || (hasL && v < L)).length;
 return { cp: hasL && hasU ? (U - L) / (6 * s) : NaN, cpk: side(s), pp: hasL && hasU ? (U - L) / (6 * S) : NaN, ppk: side(S), outside, outsidePct: outside / (all.length || 1) };
}

// La tolerancia tal como la escribe el supervisor: vacía, con coma decimal o al revés.
export type SpecError = '' | 'empty' | 'bad-lsl' | 'bad-usl' | 'order';
export function readSpec(lslText: string, uslText: string): { lsl?: number; usl?: number; error: SpecError } {
 const one = (s: string) => { const v = s.trim().replace(/^(-?\d+),(\d+)$/, '$1.$2'); return !v ? undefined : /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : NaN; };
 const l = one(lslText), u = one(uslText);
 if (Number.isNaN(l)) return { error: 'bad-lsl' };
 if (Number.isNaN(u)) return { error: 'bad-usl' };
 if (l === undefined && u === undefined) return { error: 'empty' };
 if (l !== undefined && u !== undefined && l >= u) return { lsl: l, usl: u, error: 'order' };
 return { lsl: l, usl: u, error: '' };
}
export const SPEC_MSG: Record<Exclude<SpecError, ''>, [string, string]> = {
 empty: ['Sin tolerancia: captura LIE y LSE para calcular Cp y Cpk.', 'No tolerance: enter LSL and USL to compute Cp and Cpk.'],
 'bad-lsl': ['La tolerancia mínima (LIE) no es un número.', 'The lower spec (LSL) is not a number.'],
 'bad-usl': ['La tolerancia máxima (LSE) no es un número.', 'The upper spec (USL) is not a number.'],
 order: ['La tolerancia mínima (LIE) debe ser menor que la máxima (LSE). Revisa si están invertidas; no se calcula la capacidad.', 'The lower spec (LSL) must be below the upper spec (USL). Check whether they are swapped; capability is not computed.'],
};

// Veredicto en palabras: lo primero que lee el supervisor.
export function verdict(c: Chart, cap: Capability | null, es: boolean) {
 const signals = c.points.filter(p => p.rules.length).length + c.rangeOut.length;
 const control = signals === 0;
 // Cp y Cpk usan la σ de la gráfica, que sólo representa al proceso si está bajo control (AIAG SPC).
 // Con señales no se declara capaz ni no capaz: se dice que no se puede evaluar y el Ppk queda como desempeño del periodo.
 const capable = !cap ? null : !control ? 'unstable' : cap.cpk >= 1.33 ? 'yes' : cap.cpk >= 1 ? 'tight' : 'no';
 const a = control ? (es ? 'Bajo control' : 'In control') : (es ? `Fuera de control · ${signals} ${signals === 1 ? 'señal' : 'señales'}` : `Out of control · ${signals} signal${signals === 1 ? '' : 's'}`);
 const f2 = (n: number) => Number.isFinite(n) ? n.toFixed(2) : '—';
 const cond = capable === null ? '' : capable === 'unstable' ? (es ? `capacidad no evaluable: proceso fuera de control · Ppk del periodo ${f2(cap!.ppk)}` : `capability not assessable: process out of control · period Ppk ${f2(cap!.ppk)}`)
  : capable === 'yes' ? (es ? 'capaz (Cpk ≥ 1.33)' : 'capable (Cpk ≥ 1.33)') : capable === 'tight' ? (es ? 'capacidad marginal (1.00 ≤ Cpk < 1.33)' : 'marginal capability (1.00 ≤ Cpk < 1.33)') : (es ? 'no capaz (Cpk < 1.00)' : 'not capable (Cpk < 1.00)');
 const b = cond ? `· ${cond}` : '';
 const title = control ? (es ? 'Bajo control' : 'In control') : (es ? 'Fuera de control' : 'Out of control');
 const parts = [control ? '' : (es ? `${signals} ${signals === 1 ? 'señal' : 'señales'}` : `${signals} signal${signals === 1 ? '' : 's'}`), cond].filter(Boolean);
 const advice = capable === 'unstable' ? (es ? 'Quita la causa de las señales y recalcula con un periodo estable (en «Límites con», sólo muestras sin señales).' : 'Remove the cause of the signals and recompute with a stable period ("Limits from", samples with no signals only).') : '';
 return { control, capable, signals, text: b ? `${a} ${b}` : a, title, detail: parts.join(' · '), advice };
}

// Las exportaciones de la máquina de medición traen arriba el nombre de la pieza, la fecha y el operador.
// El encabezado es la primera fila de puros textos con números debajo en las siguientes filas
// (no basta la de abajo: «Pieza: B-21» va seguida de «Lote: 4411» y eso todavía es título).
const plainNum = (v: string) => /^-?\d+([.,]\d+)?$/.test(v.trim());
export function findHeader(rows: string[][]) {
 for (let i = 0; i < Math.min(rows.length - 1, 20); i++) {
  const cols = rows[i].flatMap((v, j) => (v.trim() ? [j] : []));
  if (!cols.length || cols.some(j => plainNum(rows[i][j]))) continue;
  if (rows.slice(i + 1, i + 6).every(r => cols.some(j => plainNum(r[j] ?? '')))) return i;
 }
 return 0;
}

// Una columna de mediciones: con Windows en español la máquina escribe 25,012 en vez de 25.012.
// Si ningún valor trae punto y casi todos traen coma, la coma es el decimal (y se avisa, para que nadie se lleve sorpresas).
export function readMeasures(values: string[]) {
 // Sólo cuentan las celdas con pinta de número: un «N/A» no debe decidir cómo se leen las demás.
 const v = values.map(x => x.trim()), filled = v.filter(x => /^-?[\d.,]+$/.test(x));
 const decimalComma = filled.length > 0 && !filled.some(x => x.includes('.')) && filled.filter(x => /^-?\d+,\d+$/.test(x)).length >= filled.length * 0.8;
 const nums = v.map(x => { if (!x) return NaN; const s = decimalComma ? x.replace(',', '.') : x.replace(/,(?=\d{3}\b)/g, ''); return /^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(s) ? Number(s) : NaN; });
 const bad = v.flatMap((x, i) => (x && Number.isNaN(nums[i]) ? [i] : []));
 return { nums, decimalComma, bad };
}

// Ejemplo: diámetro de un buje, 25 muestras de 5 piezas cada hora; a partir de la 18 la herramienta se desgasta.
export function sampleCsv() {
 let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
 const gauss = () => { let s = 0; for (let i = 0; i < 6; i++) s += rnd(); return s - 3; };
 const rows = ['muestra,hora,diametro_mm'];
 for (let g = 1; g <= 25; g++) {
  const drift = g >= 18 ? (g - 17) * 0.0045 : 0, h = `${String(6 + Math.floor((g - 1) / 2)).padStart(2, '0')}:${g % 2 ? '00' : '30'}`;
  for (let k = 0; k < 5; k++) rows.push(`${g},${h},${(25 + drift + gauss() * 0.009).toFixed(3)}`);
 }
 return rows.join('\n');
}
export const SAMPLE_SPEC = { lsl: 24.95, usl: 25.05, unit: 'mm', name: 'Diámetro de buje', base: 15 };
