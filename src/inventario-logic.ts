// Inventario: productos con código de barras (EAN-13, EAN-8, UPC-A o códigos internos), movimientos y lo que hay que resurtir.
export type Product = { code: string; name: string; stock: number; min: number; counted?: number; price?: number; loc?: string; countedAt?: number };
export type Mode = 'in' | 'out' | 'count';
// Cada movimiento guarda el saldo que dejó (kardex), quién lo hizo y si aún no se exporta. `demo` marca el historial de ejemplo.
export type Move = { id: string; at: number; code: string; name: string; delta: number; mode: Mode; balance: number; who: string; note?: string; pending?: boolean; demo?: boolean };
export type Store = { v: 4; products: Product[]; moves: Move[]; who: string; lead: number };

// Dígito verificador EAN-13: posiciones impares ×1 y pares ×3.
export const eanCheck = (twelve: string) => String((10 - [...twelve].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0) % 10) % 10);
export const isEan13 = (code: string) => /^\d{13}$/.test(code) && eanCheck(code.slice(0, 12)) === code[12];
export const makeEan = (twelve: string) => twelve + eanCheck(twelve);
// EAN-8 (dulces, productos chicos): los siete primeros dígitos pesan 3,1,3,1…
const ean8Check = (seven: string) => String((10 - [...seven].reduce((s, d, i) => s + Number(d) * (i % 2 ? 1 : 3), 0) % 10) % 10);
export const isEan8 = (code: string) => /^\d{8}$/.test(code) && ean8Check(code.slice(0, 7)) === code[7];
export const makeEan8 = (seven: string) => seven + ean8Check(seven);

// Lo que lee la cámara, en una sola forma por producto: un UPC-A de 12 dígitos es el mismo EAN-13 con un 0 delante,
// y un código interno (Code 128) conserva letras y guiones.
export function normalizeCode(raw: string) {
 const t = raw.trim();
 if (!t) return '';
 if (/^[\d\s-]+$/.test(t)) {
  const d = t.replace(/\D/g, '');
  return d.length === 12 && isEan13('0' + d) ? '0' + d : d;
 }
 return t.toUpperCase().replace(/\s+/g, ' ');
}
export const codeKind = (code: string) => isEan13(code) ? (code.startsWith('0') ? 'UPC-A' : 'EAN-13') : isEan8(code) ? 'EAN-8' : /^\d+$/.test(code) ? 'numérico' : 'Code 128';
export const printable = (code: string) => isEan13(code) || isEan8(code);

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const R = L.map(p => [...p].map(b => (b === '0' ? '1' : '0')).join(''));
const G = R.map(p => [...p].reverse().join(''));
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

// Las 95 barras de un EAN-13 como texto de unos y ceros.
export function eanBits(code: string) {
 const d = [...code].map(Number), par = PARITY[d[0]];
 let bits = '101';
 for (let i = 1; i <= 6; i++) bits += (par[i - 1] === 'L' ? L : G)[d[i]];
 bits += '01010';
 for (let i = 7; i <= 12; i++) bits += R[d[i]];
 return bits + '101';
}

// Las 67 barras de un EAN-8: cuatro dígitos con patrón L, separador y cuatro con patrón R.
export function ean8Bits(code: string) {
 const d = [...code].map(Number);
 return '101' + d.slice(0, 4).map(n => L[n]).join('') + '01010' + d.slice(4).map(n => R[n]).join('') + '101';
}

// Etiqueta en SVG: barras, número legible y nombre del producto.
export function labelSvg(p: Product, module = 2) {
 const short = p.code.length === 8, bits = short ? ean8Bits(p.code) : eanBits(p.code), q = 11 * module, w = bits.length * module + q * 2, h = 70 * module;
 const mid = short ? 31 : 45, end = bits.length - 3;
 let bars = '';
 for (let i = 0; i < bits.length;) { if (bits[i] === '1') { let j = i; while (bits[j] === '1') j++; const guard = i < 3 || (i >= mid && i < mid + 5) || i >= end; bars += `<rect x="${q + i * module}" y="${8 * module}" width="${(j - i) * module}" height="${(guard ? 52 : 46) * module}"/>`; i = j; } else i++; }
 const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h + 16 * module}" width="${w}" height="${h + 16 * module}"><rect width="100%" height="100%" fill="#fff"/><g fill="#000">${bars}</g><text x="${w / 2}" y="${62 * module}" font-family="monospace" font-size="${7 * module}" text-anchor="middle" letter-spacing="${module}">${p.code}</text><text x="${w / 2}" y="${75 * module}" font-family="Arial, sans-serif" font-size="${6.5 * module}" font-weight="700" text-anchor="middle">${esc(p.name.slice(0, 26))}</text></svg>`;
}

// Ubicaciones del almacén: pasillo y estante. Su QR abre el conteo de ese estante.
export const LOCATIONS = [
 { code: 'UB-A1', es: 'Pasillo A · Estante 1 · Químicos', en: 'Aisle A · Shelf 1 · Chemicals' },
 { code: 'UB-A2', es: 'Pasillo A · Estante 2 · Protección personal', en: 'Aisle A · Shelf 2 · Protective gear' },
 { code: 'UB-B1', es: 'Pasillo B · Estante 1 · Abrasivos y limpieza', en: 'Aisle B · Shelf 1 · Abrasives and cleaning' },
 { code: 'UB-B2', es: 'Pasillo B · Estante 2 · Herrajes y herramienta', en: 'Aisle B · Shelf 2 · Hardware and tools' },
 { code: 'UB-C1', es: 'Pasillo C · Estante 1 · Eléctrico y sellos', en: 'Aisle C · Shelf 1 · Electrical and seals' },
];

// Almacén de consumibles de la planta: con código de barras y, al final, lo que se surte suelto y no trae código.
export const SAMPLE: Product[] = [
 ['750100000001', 'Sellador de parabrisas 310 ml', 34, 24, 14, 'UB-A1'], ['750100000002', 'Guantes de nitrilo (caja)', 12, 24, 19, 'UB-A2'], ['750100000003', 'Thinner para pistola 1 L', 18, 12, 29, 'UB-A1'],
 ['750100000004', 'Lija P400 (paquete)', 6, 8, 52, 'UB-B1'], ['750100000005', 'Lentes de seguridad (caja)', 9, 6, 48, 'UB-A2'], ['750100000006', 'Pasta de pulido 1 kg', 15, 6, 38, 'UB-A1'],
 ['750100000007', 'Tapones auditivos (caja)', 4, 6, 31, 'UB-A2'], ['750100000008', 'Aceite para llave de torque 1 L', 11, 5, 45, 'UB-A1'], ['750100000009', 'Punta de torque T40', 3, 4, 89, 'UB-B2'],
 ['750100000010', 'Trapo industrial (paquete)', 20, 10, 42, 'UB-B1'], ['750100000011', 'Cinta masking 48 mm', 10, 6, 32, 'UB-B1'], ['750100000012', 'Cople de manguera 1/4 in', 8, 4, 14, 'UB-B2'],
 ['750100000013', 'Tornillo M8 x 25 (bolsa)', 14, 10, 24, 'UB-B2'], ['750100000014', 'Arandela M8 (bolsa)', 25, 12, 9, 'UB-B2'], ['750100000015', 'Clip de fascia (bolsa)', 9, 8, 19, 'UB-B2'],
 ['750100000016', 'Brocha de sellador', 7, 6, 15, 'UB-B1'], ['750100000017', 'Desengrasante 1 L', 5, 6, 39, 'UB-A1'], ['750100000018', 'Aceite hidráulico 1 L', 6, 6, 18, 'UB-A1'],
 ['750100000019', 'Sello de puerta trasera', 22, 12, 18, 'UB-C1'], ['750100000020', 'Fusible 15 A (caja)', 4, 5, 21, 'UB-C1'], ['750100000021', 'Terminal de arnés (bolsa)', 3, 4, 46, 'UB-C1'],
 ['750100000022', 'Líquido lavaparabrisas 1 L', 8, 6, 30, 'UB-A1'], ['750100000023', 'Pilas AA (4 pzas)', 2, 3, 58, 'UB-C1'],
].map(([twelve, name, stock, min, price, loc]) => ({ code: makeEan(twelve as string), name: name as string, stock: stock as number, min: min as number, price: price as number, loc: loc as string }) as Product).concat(
 { code: makeEan8('7501234'), name: 'Etiqueta de lote (rollo)', stock: 40, min: 20, price: 3, loc: 'UB-B2' },
 // Surtido suelto: sin código de fábrica, se les pega una etiqueta con QR en el bote o en la repisa.
 { code: 'GR-SOLDADURA', name: 'Soldadura MIG (kg)', stock: 12, min: 10, price: 24, loc: 'UB-B1' }, { code: 'GR-GRASA', name: 'Grasa para rodamiento (kg)', stock: 6, min: 5, price: 32, loc: 'UB-B1' },
 { code: 'GR-REMACHE', name: 'Remache pop (pieza)', stock: 30, min: 24, price: 3, loc: 'UB-B2' },
);

// El QR de cada etiqueta abre la app en ese producto: sirve la cámara normal del celular, sin instalar nada.

// Nombre en inglés de los productos de ejemplo. Sólo es presentación: lo guardado sigue en español y, si el producto se renombró, se respeta.
const NAME_EN: Record<string, string> = { 'Sellador de parabrisas 310 ml': 'Windshield sealant 310 ml', 'Guantes de nitrilo (caja)': 'Nitrile gloves (box)', 'Thinner para pistola 1 L': 'Spray-gun thinner 1 L', 'Lija P400 (paquete)': 'P400 sandpaper (pack)', 'Lentes de seguridad (caja)': 'Safety glasses (box)', 'Pasta de pulido 1 kg': 'Polishing compound 1 kg', 'Tapones auditivos (caja)': 'Ear plugs (box)', 'Aceite para llave de torque 1 L': 'Torque wrench oil 1 L', 'Punta de torque T40': 'Torx T40 bit', 'Trapo industrial (paquete)': 'Shop rags (pack)', 'Cinta masking 48 mm': 'Masking tape 48 mm', 'Cople de manguera 1/4 in': 'Hose coupler 1/4 in', 'Tornillo M8 x 25 (bolsa)': 'M8 x 25 screw (bag)', 'Arandela M8 (bolsa)': 'M8 washer (bag)', 'Clip de fascia (bolsa)': 'Fascia clip (bag)', 'Brocha de sellador': 'Sealant brush', 'Desengrasante 1 L': 'Degreaser 1 L', 'Aceite hidráulico 1 L': 'Hydraulic oil 1 L', 'Sello de puerta trasera': 'Rear door seal', 'Fusible 15 A (caja)': '15 A fuse (box)', 'Terminal de arnés (bolsa)': 'Harness terminal (bag)', 'Líquido lavaparabrisas 1 L': 'Windshield washer fluid 1 L', 'Pilas AA (4 pzas)': 'AA batteries (4 pcs)', 'Etiqueta de lote (rollo)': 'Batch label (roll)', 'Soldadura MIG (kg)': 'MIG wire (kg)', 'Grasa para rodamiento (kg)': 'Bearing grease (kg)', 'Remache pop (pieza)': 'Pop rivet (piece)' };
export const pname = (p: { name: string }, es: boolean) => es ? p.name : NAME_EN[p.name] ?? p.name;

export const scanUrl = (origin: string, code: string) => `${origin}/proyectos/inventario/app?c=${encodeURIComponent(code)}`;
// Si la cámara de la app lee uno de esos QR, se queda con el código y no con el enlace completo.
export function codeFromScan(raw: string) {
 const m = /[?&]c=([^&#\s]+)/.exec(raw.trim());
 if (!m) return raw;
 try { return decodeURIComponent(m[1]); } catch { return m[1]; }
}

// Catálogo del proveedor (Excel o CSV): reconoce columnas por nombre y actualiza lo que ya existe.
// Las existencias sólo cambian si el archivo trae esa columna; si no, se respeta lo contado en el almacén.
const plain = (h: string) => h.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const pick = (headers: string[], words: string[]) => headers.findIndex(h => words.some(w => plain(h).includes(w)));
function catalogNumber(value: string | undefined, money = false) {
 if (!value?.trim()) return undefined;
 const v = money ? value.trim().replace(/^\$\s*/, '') : value.trim();
 if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(v)) return NaN;
 const n = Number(v.replace(/,/g, ''));
 return n <= Number.MAX_SAFE_INTEGER && (money || Number.isInteger(n)) ? n : NaN;
}
export function importCatalog(products: Product[], headers: string[], rows: string[][]) {
 const codeIndex = pick(headers, ['codigo', 'code', 'ean', 'sku', 'barras', 'upc']);
 const c = { code: codeIndex, name: pick(headers.map((h,i) => i === codeIndex ? '' : h), ['producto', 'product', 'nombre', 'descripcion', 'description', 'name', 'articulo']),
  loc: pick(headers, ['ubicacion', 'location', 'anaquel', 'estante']), stock: pick(headers, ['existencia', 'stock', 'inventario', 'cantidad']), min: pick(headers, ['minimo', 'min']), price: pick(headers, ['precio', 'price', 'pvp']) };
 if (c.code < 0 || c.name < 0) return { products, added: 0, updated: 0, skipped: rows.length, missing: [c.code < 0 ? 'código' : '', c.name < 0 ? 'producto' : ''].filter(Boolean) };
 const out = products.map(p => ({ ...p })), at = new Map(out.map((p, i) => [p.code, i]));
 const seen = new Set<string>();
 let added = 0, updated = 0, skipped = 0;
 for (const r of rows) {
  const code = normalizeCode(r[c.code] ?? ''), name = (r[c.name] ?? '').trim();
  const loc = normalizeLoc(r[c.loc] ?? ''), stock = catalogNumber(r[c.stock]), min = catalogNumber(r[c.min]), price = catalogNumber(r[c.price], true);
  if (!code || !name || seen.has(code) || [stock, min, price].some(Number.isNaN)) { skipped++; continue; }
  seen.add(code);
  const i = at.get(code);
  if (i === undefined) { out.push({ code, name, stock: stock ?? 0, min: min ?? 5, ...(price !== undefined ? { price } : {}), ...(loc ? { loc } : {}) }); added++; }
  else { const p = out[i]; p.name = name; if (stock !== undefined) p.stock = stock; if (min !== undefined) p.min = min; if (price !== undefined) p.price = price; if (loc) p.loc = loc; updated++; }
 }
 return { products: out, added, updated, skipped, missing: [] as string[] };
}

// Valor del inventario (a costo) y lo que salió hoy.
export const stockValue = (ps: Product[]) => ps.reduce((s, p) => s + p.stock * (p.price ?? 0), 0);
export function soldToday(ps: Product[], moves: Pick<Move, 'at' | 'code' | 'delta' | 'mode'>[], now = Date.now()) {
 const start = new Date(now); start.setHours(0, 0, 0, 0);
 const price = new Map(ps.map(p => [p.code, p.price ?? 0]));
 return moves.filter(m => m.mode === 'out' && m.at >= start.getTime()).reduce((s, m) => s + -m.delta * (price.get(m.code) ?? 0), 0);
}

// Lo que hay que pedir: llevar cada producto bajo mínimo al doble del mínimo.
export const shopping = (ps: Product[]) => ps.filter(p => p.stock < p.min).map(p => ({ ...p, order: p.min * 2 - p.stock }));

// ── Ubicaciones ──────────────────────────────────────────────────────────────
export const normalizeLoc = (raw: string) => raw.trim().toUpperCase().replace(/\s+/g, '-');
// Las etiquetas de estante llevan el prefijo UB-; así el escáner distingue un estante de un producto.
export const isLocationCode = (code: string) => /^UB-[A-Z0-9-]+$/.test(code);
export function locationsOf(ps: Product[]) {
 const seen = new Set(LOCATIONS.map(l => l.code)), extra = [...new Set(ps.map(p => p.loc ?? '').filter(l => l && !seen.has(l)))];
 return [...LOCATIONS, ...extra.map(code => ({ code, es: code, en: code }))];
}
export const locName = (code: string, es: boolean, ps: Product[] = []) => { const l = locationsOf(ps).find(x => x.code === code); return l ? (es ? l.es : l.en) : code; };

// ── Movimientos con saldo ────────────────────────────────────────────────────
const DAY = 864e5, MAX_MOVES = 1500;
const day0 = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
let seq = 0;
const newId = (at: number) => `m${at.toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export function parseQuantity(raw: string, counting: boolean): number | null {
 const qty = Number(raw);
 return /^\d+$/.test(raw) && Number.isSafeInteger(qty) && qty >= (counting ? 0 : 1) ? qty : null;
}

// Entrada o salida de `qty` piezas. Una salida nunca deja el saldo en negativo: se registra lo que de verdad había.
export function recordMove(s: Store, code: string, mode: 'in' | 'out', qty: number, now: number, note?: string) {
 const p = s.products.find(x => x.code === code);
 if (!p || !Number.isSafeInteger(qty) || qty < 1) return { store: s, move: null as Move | null };
 const delta = mode === 'in' ? qty : -Math.min(qty, p.stock);
 if (delta === 0 || !Number.isSafeInteger(p.stock + delta)) return { store: s, move: null as Move | null };
 const balance = p.stock + delta;
 const move: Move = { id: newId(now), at: now, code, name: p.name, delta, mode, balance, who: s.who, pending: true, ...(note ? { note } : {}) };
 return { store: { ...s, products: s.products.map(x => x === p ? { ...x, stock: balance } : x), moves: [move, ...s.moves].slice(0, MAX_MOVES) }, move };
}

// ── Conteo cíclico por ubicación ─────────────────────────────────────────────
export const inLoc = (ps: Product[], loc: string) => ps.filter(p => (p.loc ?? '') === loc);
export function cycleRows(ps: Product[], loc: string) {
 return inLoc(ps, loc).map(p => ({ p, counted: p.counted, diff: p.counted === undefined ? undefined : p.counted - p.stock }));
}
// Aplica lo contado en ese estante: cada diferencia queda como un movimiento «count» con su saldo.
export function applyCycle(s: Store, loc: string, now: number, note?: string): { store: Store; adjusted: number; checked: number } {
 let adjusted = 0, checked = 0;
 const moves: Move[] = [];
 const products = s.products.map(p => {
  if ((p.loc ?? '') !== loc || p.counted === undefined) return p;
  checked++;
  const { counted, ...rest } = p, delta = counted - p.stock;
  if (delta !== 0) { adjusted++; moves.push({ id: newId(now), at: now, code: p.code, name: p.name, delta, mode: 'count', balance: counted, who: s.who, pending: true, ...(note ? { note } : {}) }); }
  return { ...rest, stock: counted, countedAt: now };
 });
 return { store: { ...s, products, moves: [...moves.reverse(), ...s.moves].slice(0, MAX_MOVES) }, adjusted, checked };
}

// ── Mínimo sugerido: consumo diario reciente × días de reposición ───────────
// Con poco historial no se inventa nada: hacen falta al menos 3 salidas en la ventana.
export function suggestedMin(moves: Pick<Move, 'at' | 'code' | 'delta' | 'mode'>[], code: string, lead: number, now: number, window = 30) {
 const mine = moves.filter(m => m.code === code && now - m.at <= window * DAY && m.at <= now);
 const outs = mine.filter(m => m.mode === 'out');
 if (outs.length < 3) return null;
 const first = Math.min(...mine.map(m => m.at)), span = Math.min(window, Math.max(7, Math.ceil((now - first) / DAY)));
 const used = outs.reduce((s, m) => s - m.delta, 0), perDay = used / span;
 return { perDay, min: Math.max(1, Math.ceil(perDay * lead)), used, span, outs: outs.length };
}

// ── Kardex ───────────────────────────────────────────────────────────────────
export type KFilter = { code?: string; mode?: Mode | 'all'; days?: number; who?: string; loc?: string };
export function kardexRows(moves: Move[], f: KFilter, ps: Product[] = [], now = Date.now()) {
 const who = (f.who ?? '').trim().toLowerCase(), at = new Map(ps.map(p => [p.code, p.loc ?? '']));
 return moves.filter(m => (!f.code || m.code === f.code) && (!f.mode || f.mode === 'all' || m.mode === f.mode) && (!f.days || now - m.at <= f.days * DAY)
  && (!who || m.who.toLowerCase().includes(who)) && (!f.loc || at.get(m.code) === f.loc)).sort((a, b) => b.at - a.at);
}
// Texto que una hoja de cálculo no debe interpretar como fórmula.
const safe = (v: string) => /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
const qt = (v: string) => `"${safe(v).replace(/"/g, '""')}"`;
export function catalogCsv(products: Product[], es: boolean) {
 const header = es ? 'Código,Producto,Existencia,Mínimo,Ubicación,Precio' : 'Code,Product,Stock,Minimum,Location,Price';
 return '\ufeff' + [header, ...products.map(p => [qt(p.code), qt(p.name), p.stock, p.min, qt(p.loc ?? ''), p.price ?? ''].join(','))].join('\r\n');
}

export function applyCatalog(store: Store, products: Product[], now: number) {
 const before = new Map(store.products.map(p => [p.code, p.stock]));
 const adjustments: Move[] = [];
 for (const p of products) {
  const delta = p.stock - (before.get(p.code) ?? 0);
  if (delta) adjustments.push({ id: newId(now), at: now, code: p.code, name: p.name, delta, mode: 'count', balance: p.stock, who: store.who, pending: true, note: 'CSV / Excel' });
 }
 return { ...store, products, moves: [...adjustments, ...store.moves].slice(0, MAX_MOVES) };
}
export function kardexCsv(rows: Move[]) {
 const mode = { in: 'entrada', out: 'salida', count: 'ajuste por conteo' } as const;
 return '\uFEFF' + ['fecha,codigo,producto,tipo,cantidad,saldo,quien,nota', ...rows.map(m => [new Date(m.at).toISOString(), qt(m.code), qt(m.name), mode[m.mode], m.delta, m.balance, qt(m.who), qt(m.note ?? '')].join(','))].join('\r\n');
}

// ── Historial de ejemplo: 30 días de salidas y un surtido, con saldos que cuadran con la existencia actual ──
const CREW = ['Marisol R.', 'Iván C.', 'Turno 2'];
export function demoMoves(ps: Product[], now: number): Move[] {
 const out: Move[] = [], base = day0(now);
 ps.forEach((p, i) => {
  const qty = 1 + (i % 3), n = Math.max(3, Math.round(p.min * (2 + (i % 4) * 1.2) / qty)), total = n * qty, entry = Math.ceil(total * 0.7);
  let bal = p.stock + total;
  out.push({ id: `d${i}-in`, at: base - 30 * DAY + 8 * 3600e3, code: p.code, name: p.name, delta: entry, mode: 'in', balance: bal, who: 'Recibo', demo: true });
  const seen = new Map<number, number>();
  for (let k = 0; k < n; k++) {
   const d = 29 - Math.floor(k * 28 / n), j = seen.get(d) ?? 0; seen.set(d, j + 1);
   const at = base - d * DAY + (7 * 60 + j * 90 + (i * 13) % 60) * 60e3; // varias salidas el mismo día: siempre en orden de saldo
   bal -= qty;
   out.push({ id: `d${i}-${k}`, at, code: p.code, name: p.name, delta: -qty, mode: 'out', balance: bal, who: CREW[(i + k) % 3], demo: true });
  }
 });
 return out.sort((a, b) => b.at - a.at);
}

// ── Esquema guardado: v4 con migración desde lo que ya hay en los teléfonos ─
export const STORE_KEY = 'bruno-inventario-v4', OLD_KEY = 'bruno-inventario-v3';
export const freshStore = (now = Date.now()): Store => ({ v: 4, products: SAMPLE.map(p => ({ ...p })), moves: demoMoves(SAMPLE, now), who: '', lead: 7 });
const okProduct = (p: unknown): p is Product => !!p && typeof (p as Product).code === 'string' && typeof (p as Product).name === 'string' && Number.isFinite((p as Product).stock) && Number.isFinite((p as Product).min);
type RawMove = { at: number; code: string; delta: number; name?: string; mode?: string };
// Acepta v4 y la forma anterior (sin versión, movimientos sin saldo). Devuelve null si no hay nada rescatable.
export function migrate(raw: unknown, now = Date.now()): Store | null {
 void now;
 const r = raw as { v?: number; products?: unknown; moves?: unknown; who?: unknown; lead?: unknown } | null;
 if (!r || !Array.isArray(r.products)) return null;
 const known = new Map((r.v === 4 ? [] : SAMPLE).map(p => [p.code, p]));
 const products = (r.products as unknown[]).filter(okProduct).map(p => { const k = known.get(p.code); return { ...p, ...(p.price === undefined && k?.price !== undefined ? { price: k.price } : {}), ...(p.loc === undefined && k?.loc ? { loc: k.loc } : {}) }; });
 const rawMoves = (Array.isArray(r.moves) ? r.moves : []).filter((m): m is RawMove => !!m && typeof (m as RawMove).code === 'string' && Number.isFinite((m as RawMove).at) && Number.isFinite((m as RawMove).delta));
 const lead = typeof r.lead === 'number' && r.lead >= 1 && r.lead <= 60 ? Math.round(r.lead) : 7, who = typeof r.who === 'string' ? r.who.slice(0, 30) : '';
 if (r.v === 4) return { v: 4, products, moves: rawMoves as unknown as Move[], who, lead };
 // Forma anterior: el saldo se reconstruye hacia atrás desde la existencia actual (el arreglo viene del más nuevo al más viejo).
 const bal = new Map(products.map(p => [p.code, p.stock]));
 const moves: Move[] = rawMoves.map((m, i) => {
  const after = bal.get(m.code) ?? 0; bal.set(m.code, after - m.delta);
  return { id: `v3-${m.at}-${i}`, at: m.at, code: m.code, name: String(m.name ?? m.code), delta: m.delta, mode: (m.mode === 'in' || m.mode === 'out' || m.mode === 'count' ? m.mode : 'count') as Mode, balance: after, who: '—' };
 });
 return { v: 4, products, moves, who, lead };
}

// Contar una pieza suelta: la existencia pasa a lo contado y la diferencia queda como ajuste.
export function recordCount(s: Store, code: string, v: number, now: number, note?: string) {
 const p = s.products.find(x => x.code === code);
 if (!p || !Number.isSafeInteger(v) || v < 0 || v === p.stock) return { store: s, move: null as Move | null };
 const move: Move = { id: newId(now), at: now, code, name: p.name, delta: v - p.stock, mode: 'count', balance: v, who: s.who, pending: true, ...(note ? { note } : {}) };
 return { store: { ...s, products: s.products.map(x => x === p ? { ...x, stock: v, countedAt: now } : x), moves: [move, ...s.moves].slice(0, MAX_MOVES) }, move };
}
