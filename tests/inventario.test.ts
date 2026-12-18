import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eanBits, isEan13, makeEan, SAMPLE, shopping } from '../src/inventario-logic.ts';

test('dígito verificador y barras de un EAN-13', () => {
 assert.equal(isEan13('4006381333931'), true);
 assert.equal(isEan13('4006381333932'), false);
 assert.equal(makeEan('750100000001').length, 13);
 const bits = eanBits('4006381333931');
 assert.equal(bits.length, 95);
 assert.ok(bits.startsWith('101') && bits.endsWith('101') && bits.slice(45, 50) === '01010');
});

test('la lista de reposición lleva cada producto bajo mínimo al doble del mínimo', () => {
 const list = shopping(SAMPLE);
 assert.ok(list.every(p => p.stock < p.min));
 const first = list[0];
 assert.equal(first.order, first.min * 2 - first.stock);
});

test('EAN-8, UPC-A y códigos internos quedan en una sola forma por producto', async () => {
 const { isEan8, makeEan8, normalizeCode, codeKind, ean8Bits, printable } = await import('../src/inventario-logic.ts');
 assert.equal(isEan8('96385074'), true); // ejemplo clásico de EAN-8
 assert.equal(isEan8('96385075'), false);
 assert.equal(makeEan8('9638507'), '96385074');
 assert.equal(ean8Bits('96385074').length, 67);
 // El mismo producto leído como UPC-A (12) o como EAN-13 (13) es un solo código.
 assert.equal(normalizeCode('036000291452'), '0036000291452');
 assert.equal(normalizeCode('0036000291452'), '0036000291452');
 assert.equal(codeKind('0036000291452'), 'UPC-A');
 assert.equal(normalizeCode(' 750 1000 00001-7 '), '7501000000017');
 assert.equal(normalizeCode('abc-123 x'), 'ABC-123 X');
 assert.equal(codeKind('ABC-123'), 'Code 128');
 assert.equal(printable('96385074') && printable('4006381333931') && !printable('ABC-123'), true);
});

test('catálogo del proveedor: agrega los nuevos, actualiza los que ya están y respeta lo contado', async () => {
 const { importCatalog, SAMPLE } = await import('../src/inventario-logic.ts');
 const agua = SAMPLE[0];
 const r = importCatalog(SAMPLE, ['Código de barras', 'Descripción', 'Precio', 'Mínimo'], [
  [agua.code, 'Sellador de parabrisas 310 ml', '$15.50', '30'],
  ['7501000000119', 'Galletas surtidas', '27', ''],
  ['', 'Sin código', '10', '1'],
 ]);
 assert.deepEqual([r.added, r.updated, r.skipped], [1, 1, 1]);
 const a = r.products.find(p => p.code === agua.code)!;
 assert.deepEqual([a.price, a.min, a.stock], [15.5, 30, agua.stock]);
 assert.equal(r.products.find(p => p.name === 'Galletas surtidas')!.stock, 0);
 assert.deepEqual(importCatalog(SAMPLE, ['precio'], [['1']]).missing, ['código', 'producto']);
});

test('valor en almacén y salidas de hoy, a costo', async () => {
 const { stockValue, soldToday } = await import('../src/inventario-logic.ts');
 const ps = [{ code: 'A', name: 'a', stock: 3, min: 1, price: 10 }, { code: 'B', name: 'b', stock: 2, min: 1 }];
 assert.equal(stockValue(ps), 30);
 const now = new Date(2026, 8, 28, 15).getTime(), ayer = now - 24 * 3600e3;
 const moves = [{ at: now - 1000, code: 'A', name: 'a', delta: -2, mode: 'out' as const }, { at: ayer, code: 'A', name: 'a', delta: -5, mode: 'out' as const }, { at: now, code: 'A', name: 'a', delta: 4, mode: 'in' as const }];
 assert.equal(soldToday(ps, moves, now), 20);
});

test('el QR de la etiqueta abre la app en el producto y la cámara se queda con el código', async () => {
 const { scanUrl, codeFromScan, normalizeCode, SAMPLE } = await import('../src/inventario-logic.ts');
 const url = scanUrl('https://almacen.mx', 'GR-REMACHE');
 assert.equal(url, 'https://almacen.mx/proyectos/inventario/app?c=GR-REMACHE');
 assert.equal(normalizeCode(codeFromScan(url)), 'GR-REMACHE');
 assert.equal(codeFromScan('7501000000012'), '7501000000012');
 assert.equal(codeFromScan(scanUrl('https://x', 'A B&C')), 'A B&C');
 // Consumibles con código de fábrica y de surtido suelto, sin códigos repetidos.
 assert.equal(SAMPLE.length, 27);
 assert.equal(new Set(SAMPLE.map(p => p.code)).size, SAMPLE.length);
});

// ── Estante: QR, kardex, conteo cíclico, mínimo sugerido y migración ──
const NOW = new Date(2026, 10, 16, 12).getTime();

test('el QR de producto y de ubicación se lee con el mismo lector de la cámara (ZXing)', async () => {
 // Según la versión de Node, el paquete CJS llega con nombres o solo como default.
 const zx: typeof import('@zxing/library') = await import('@zxing/library').then(m => ('MultiFormatReader' in m && m.MultiFormatReader ? m : (m as unknown as { default: typeof m }).default));
 const { MultiFormatReader, BinaryBitmap, HybridBinarizer, RGBLuminanceSource, DecodeHintType, BarcodeFormat } = zx;
 const { qrPixels } = await import('../src/inventario-qr.ts');
 const { scanUrl, codeFromScan, normalizeCode, isLocationCode } = await import('../src/inventario-logic.ts');
 const reader = new MultiFormatReader();
 reader.setHints(new Map<DecodeHintType, unknown>([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE]]]));
 for (const code of ['GR-SOLDADURA', 'UB-A1', '7501000000012', 'ABC 1&2']) {
  const { data, width, height } = qrPixels(scanUrl('https://almacen.mx', code));
  const text = reader.decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(data, width, height)))).getText();
  assert.equal(normalizeCode(codeFromScan(text)), normalizeCode(code));
 }
 assert.equal(isLocationCode('UB-A1') && !isLocationCode('GR-GRASA') && !isLocationCode('7501000000012'), true);
});

test('hoja de etiquetas: 24 por página en A4, 21 en carta, con nombre y código', async () => {
 const { labelSheetHtml, productLabels } = await import('../src/inventario-qr.ts');
 const { SAMPLE } = await import('../src/inventario-logic.ts');
 const items = productLabels(SAMPLE, true), a4 = labelSheetHtml(items, 'https://x.mx', 'a4'), us = labelSheetHtml(items, 'https://x.mx', 'letter');
 assert.equal((a4.html.match(/<section>/g) ?? []).length, 2); // 27 etiquetas → 24 + 3
 assert.equal((us.html.match(/<section>/g) ?? []).length, 2); // 21 + 6
 assert.equal((a4.html.match(/<figure>/g) ?? []).length, 27);
 assert.ok(a4.html.includes('Soldadura MIG (kg)') && a4.html.includes('GR-SOLDADURA') && a4.css.includes('A4') && us.css.includes('letter'));
});

test('entrada y salida guardan el saldo; una salida no baja de cero', async () => {
 const { recordMove, freshStore } = await import('../src/inventario-logic.ts');
 let s = { ...freshStore(NOW), who: 'Marisol R.' };
 const code = s.products.find(p => p.name.startsWith('Punta de torque'))!.code; // existencia 3
 let r = recordMove(s, code, 'out', 2, NOW); s = r.store;
 assert.deepEqual([r.move!.delta, r.move!.balance, r.move!.who, r.move!.pending], [-2, 1, 'Marisol R.', true]);
 r = recordMove(s, code, 'out', 5, NOW + 1); s = r.store; // sólo quedaba 1
 assert.deepEqual([r.move!.delta, r.move!.balance], [-1, 0]);
 assert.equal(recordMove(s, code, 'out', 1, NOW + 2).move, null); // sin existencia no hay salida
 assert.equal(recordMove(s, code, 'in', 4, NOW + 3).store.products.find(p => p.code === code)!.stock, 4);
 assert.equal(recordMove(s, 'NO-EXISTE', 'in', 1, NOW).move, null);
});

test('el historial de ejemplo cuadra: el último saldo de cada producto es su existencia', async () => {
 const { freshStore } = await import('../src/inventario-logic.ts');
 const s = freshStore(NOW);
 for (const p of s.products) {
  const mine = s.moves.filter(m => m.code === p.code); // del más nuevo al más viejo
  assert.equal(mine[0].balance, p.stock, p.name);
  for (let i = 0; i < mine.length - 1; i++) assert.equal(mine[i].balance - mine[i].delta, mine[i + 1].balance, p.name); // saldos encadenados
  assert.ok(mine.every(m => m.balance >= 0));
 }
 assert.ok(s.moves.every(m => m.at <= NOW));
});

test('kardex: filtra por producto, tipo, días y quién, y exporta a CSV sin fórmulas', async () => {
 const { freshStore, kardexRows, kardexCsv, recordMove } = await import('../src/inventario-logic.ts');
 let s = { ...freshStore(NOW), who: '=HYPERLINK("x")' };
 const code = s.products[0].code;
 s = recordMove(s, code, 'in', 3, NOW + 5, 'Pedido, 2 cajas').store;
 const all = kardexRows(s.moves, { code }, s.products, NOW + 10);
 assert.equal(all[0].delta, 3); // el más nuevo primero
 assert.ok(all.every(m => m.code === code));
 assert.ok(kardexRows(s.moves, { code, mode: 'out' }, s.products, NOW + 10).every(m => m.mode === 'out'));
 assert.ok(kardexRows(s.moves, { code, days: 7 }, s.products, NOW + 10).every(m => NOW + 10 - m.at <= 7 * 864e5));
 assert.equal(kardexRows(s.moves, { who: 'marisol' }, s.products, NOW + 10).every(m => m.who === 'Marisol R.'), true);
 assert.equal(kardexRows(s.moves, { loc: 'UB-A2' }, s.products, NOW + 10).every(m => s.products.find(p => p.code === m.code)!.loc === 'UB-A2'), true);
 const csv = kardexCsv(all.slice(0, 2));
 const lines = csv.replace('\ufeff', '').split('\r\n');
 assert.equal(lines[0], 'fecha,codigo,producto,tipo,cantidad,saldo,quien,nota');
 assert.ok(lines[1].includes(`"'=HYPERLINK(""x"")"`) && lines[1].includes('"Pedido, 2 cajas"') && lines[1].includes(',entrada,3,'));
});

test('conteo cíclico: sólo ajusta el estante contado y deja un movimiento por diferencia', async () => {
 const { freshStore, cycleRows, applyCycle, inLoc } = await import('../src/inventario-logic.ts');
 let s = { ...freshStore(NOW), who: 'Iván C.' };
 const a1 = inLoc(s.products, 'UB-A1'), other = s.products.find(p => p.loc !== 'UB-A1')!;
 assert.ok(a1.length >= 5);
 s = { ...s, products: s.products.map(p => p === a1[0] ? { ...p, counted: p.stock - 2 } : p === a1[1] ? { ...p, counted: p.stock } : p === other ? { ...p, counted: other.stock + 9 } : p) };
 const rows = cycleRows(s.products, 'UB-A1');
 assert.deepEqual([rows[0].diff, rows[1].diff, rows[2].diff], [-2, 0, undefined]);
 const before = s.moves.length, r = applyCycle(s, 'UB-A1', NOW, 'Conteo ciclo 47');
 assert.deepEqual([r.checked, r.adjusted, r.store.moves.length - before], [2, 1, 1]);
 const m = r.store.moves[0];
 assert.deepEqual([m.mode, m.delta, m.balance, m.who, m.note], ['count', -2, a1[0].stock - 2, 'Iván C.', 'Conteo ciclo 47']);
 assert.equal(r.store.products.find(p => p.code === a1[0].code)!.stock, a1[0].stock - 2);
 assert.equal(r.store.products.find(p => p.code === other.code)!.counted, other.stock + 9); // otro estante: sigue sin aplicar
 assert.equal(r.store.products.find(p => p.code === a1[0].code)!.counted, undefined);
});

test('mínimo sugerido = consumo diario de 30 días × días de reposición; sin historial no sugiere', async () => {
 const { suggestedMin } = await import('../src/inventario-logic.ts');
 const D = 864e5, out = (d: number, n: number) => ({ at: NOW - d * D, code: 'A', delta: -n, mode: 'out' as const });
 const moves = [out(2, 3), out(10, 3), out(20, 3), out(29, 3), { at: NOW - 29 * D, code: 'A', delta: 50, mode: 'in' as const }, out(1, 9)].map(m => m).concat([{ ...out(5, 4), code: 'B' }]);
 const s = suggestedMin(moves, 'A', 7, NOW)!;
 assert.equal(s.used, 21); assert.equal(s.span, 29);
 assert.equal(s.min, Math.ceil(21 / 29 * 7)); // 6
 assert.equal(suggestedMin(moves, 'B', 7, NOW), null); // una sola salida
 assert.equal(suggestedMin(moves, 'Z', 7, NOW), null);
 assert.equal(suggestedMin(moves, 'A', 14, NOW)!.min, Math.ceil(21 / 29 * 14));
 // Salidas viejas (fuera de los 30 días) no cuentan.
 assert.equal(suggestedMin([out(40, 5), out(41, 5), out(42, 5)], 'A', 7, NOW), null);
});

test('migración: lo guardado en la v3 pasa a v4 con saldos reconstruidos y ubicaciones', async () => {
 const { migrate, SAMPLE } = await import('../src/inventario-logic.ts');
 const p = SAMPLE[0], old = { products: [{ code: p.code, name: p.name, stock: 30, min: 24 }, { code: 'X-1', name: 'Mío', stock: 4, min: 2 }, { basura: true }],
  moves: [{ at: NOW, code: p.code, name: p.name, delta: -2, mode: 'out' }, { at: NOW - 1000, code: p.code, name: p.name, delta: 5, mode: 'in' }, { at: 1 }] };
 const s = migrate(old, NOW)!;
 assert.equal(s.v, 4); assert.equal(s.products.length, 2);
 assert.equal(s.products[0].loc, p.loc); assert.equal(s.products[0].price, p.price); // completa lo que faltaba
 assert.equal(s.products[1].loc, undefined);
 assert.deepEqual(s.moves.map(m => m.balance), [30, 32]); // después de la salida quedaban 30; antes de la entrada, 27 + 5 = 32
 assert.ok(s.moves.every(m => m.who === '—' && m.id));
 assert.equal(s.lead, 7);
 // Una v4 se respeta tal cual y los datos inservibles no la rompen.
 assert.equal(migrate({ v: 4, products: [], moves: [], who: 'Ana', lead: 10 })!.lead, 10);
 assert.equal(migrate('basura'), null); assert.equal(migrate({ products: 3 }), null);
});

test('el catálogo del proveedor también trae la ubicación', async () => {
 const { importCatalog, SAMPLE } = await import('../src/inventario-logic.ts');
 const r = importCatalog(SAMPLE, ['Código', 'Producto', 'Ubicación'], [[SAMPLE[0].code, SAMPLE[0].name, 'ub b2'], ['ZZ-1', 'Nuevo', 'ub-c1']]);
 assert.equal(r.products.find(p => p.code === SAMPLE[0].code)!.loc, 'UB-B2');
 assert.equal(r.products.find(p => p.code === 'ZZ-1')!.loc, 'UB-C1');
});

test('contar una pieza suelta deja un ajuste con el saldo contado', async () => {
 const { freshStore, recordCount } = await import('../src/inventario-logic.ts');
 const s = { ...freshStore(NOW), who: 'Ana' }, p = s.products[0];
 const r = recordCount(s, p.code, p.stock - 3, NOW);
 assert.deepEqual([r.move!.mode, r.move!.delta, r.move!.balance, r.move!.who], ['count', -3, p.stock - 3, 'Ana']);
 assert.equal(r.store.products[0].stock, p.stock - 3);
 assert.equal(recordCount(s, p.code, p.stock, NOW).move, null);
});

test('catálogo propio conserva celdas vacías, rechaza duplicados y ajusta los saldos', async () => {
 const { importCatalog, applyCatalog, freshStore, catalogCsv, migrate } = await import('../src/inventario-logic.ts');
 const base = { ...freshStore(), products: [{ code: 'SKU-01', name: 'Taza', stock: 12, min: 3, price: 9 }], moves: [] };
 const r = importCatalog(base.products, ['Código de producto', 'Producto', 'Existencia', 'Mínimo', 'Precio'], [
  ['SKU-01', 'Taza blanca', '', '', ''],
  ['SKU-02', 'Vaso', '5', '2', '$8.50'],
  ['sku-02', 'Otro', '8'], ['SKU-03', 'Error', '-1'], ['SKU-04', 'Error', '5,2'],
 ]);
 assert.deepEqual([r.added, r.updated, r.skipped], [1, 1, 3]);
 assert.deepEqual(r.products[0], { ...base.products[0], name: 'Taza blanca' });
 const s = applyCatalog(base, r.products, 10);
 assert.deepEqual(s.moves.map(m => [m.code, m.delta, m.balance]), [['SKU-02', 5, 5]]);
 assert.equal(base.products[0].name, 'Taza');
 assert.equal(migrate(s)?.products[1].price, 8.5);
 assert.match(catalogCsv(s.products,true), /"SKU-02","Vaso",5,2,"",8.5/);
 assert.match(catalogCsv([{...r.products[0], name: '=1+2'}],false), /"'=1\+2"/);
});

test('una cantidad inválida nunca mueve piezas y solo el conteo admite cero', async () => {
 const { parseQuantity, freshStore, recordMove, recordCount } = await import('../src/inventario-logic.ts');
 const s = freshStore(NOW), p = s.products.find(x => x.stock > 0)!;
 for (const raw of ['', ' ', '1.5', '-1', '1e3', '9007199254740992']) {
  assert.equal(parseQuantity(raw, true), null);
  assert.equal(parseQuantity(raw, false), null);
 }
 for (const n of [NaN, Infinity, -1, 1.5]) {
  assert.equal(recordCount(s, p.code, n, NOW).store, s);
  assert.equal(recordMove(s, p.code, 'out', n, NOW).store, s);
 }
 assert.equal(recordMove(s, p.code, 'in', Number.MAX_SAFE_INTEGER, NOW).store, s);
 assert.equal(recordMove(s, p.code, 'in', 0, NOW).store, s);
 assert.equal(parseQuantity('0', false), null);
 assert.equal(parseQuantity('0', true), 0);
 assert.equal(parseQuantity('12', false), 12);
 assert.equal(recordCount(s, p.code, 0, NOW).move?.balance, 0);
});
