import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv } from '../src/csv.ts';
import { autoFix, analyze, runJob } from '../src/csv-engine.ts';
import { baseState, changedCells, logRows, logText, materialize } from '../src/csv-log.ts';
import type { Op } from '../src/csv-log.ts';
import { dropRecipe, findRecipe, fixKey, saveRecipe, signature } from '../src/csv-recipe.ts';
import { SAMPLES } from '../src/samples.ts';

const plant = parseCsv(SAMPLES[0].csv);
const ops = (headers: string[], base: string[][]): Op[] =>
 autoFix(headers, baseState(base), true).drafts.map((d, i) => ({ ...d, n: i + 1, at: '08:00', on: true }));

test('arreglar todo da lo mismo que antes y cada paso queda en la bitácora', () => {
 const all = ops(plant.headers, plant.rows);
 const s = materialize(plant.rows, all);
 assert.equal(s.rows.length, 22);
 // «Recortar» no aparece: unificar «PINTURA » ya dejó esas celdas sin espacios.
 assert.deepEqual(all.map(o => o.key).sort(), ['case:estacion', 'case:turno', 'date:fecha', 'dup', 'num:piezas_revisadas']);
 const left = analyze(plant.headers, s, [], '2026-11-16').issues.filter(i => i.severity !== 'info').map(i => i.id);
 assert.deepEqual(left, ['rule-rej']);
});
test('deshacer una sola corrección conserva las demás', () => {
 const all = ops(plant.headers, plant.rows);
 const dup = all.find(o => o.key === 'dup')!;
 const s = materialize(plant.rows, all.map(o => o === dup ? { ...o, on: false } : o));
 assert.equal(s.rows.length, 23); // volvió la fila repetida
 assert.ok(!s.rows.some(r => r[1] === '03/03/2026')); // las fechas siguen convertidas
 const dates = all.find(o => o.key === 'date:fecha')!;
 assert.equal(changedCells(all).get(`${dates.edits[0][0]},1`), '03/03/2026');
});
test('quitar repetidas guarda la fila original y la bitácora usa líneas del archivo', () => {
 const all = ops(plant.headers, plant.rows), dup = all.find(o => o.key === 'dup')!;
 assert.deepEqual(dup.drops, [8]); // la línea 10 del archivo
 const rows = logRows(all, plant.headers, plant.rows, true);
 assert.deepEqual(rows[0].slice(0, 3), ['paso', 'hora', 'accion']);
 assert.ok(rows.some(r => r[5] === '10' && r[6] === '(fila completa)'));
 const text = logText(all, plant.headers, 'x.csv', true, ['Más rechazadas que revisadas']);
 assert.ok(text.includes('«03/03/2026» → «2026-03-03»'));
 assert.ok(text.endsWith('- Más rechazadas que revisadas'));
});
test('los problemas traen su arreglo como lista de celdas, sin funciones', () => {
 const a = analyze(plant.headers, baseState(plant.rows), [], '2026-11-16');
 const trim = a.issues.find(i => i.id === 'trim')!;
 assert.ok(trim.plan && trim.plan.edits.length === 2);
 assert.equal(JSON.parse(JSON.stringify(a)).issues.length, a.issues.length);
 assert.ok(!('fix' in trim));
 const lote = a.cols.find(c => c.name === 'lote')!;
 assert.notEqual(lote.kind, 'number'); // un lote es código, no cantidad
});
test('las líneas de los problemas siguen al archivo original tras quitar una fila', () => {
 const base = parseCsv('id,v\nA,1\nA,1\nB,\nC,');
 const r = runJob({ headers: base.headers, base: base.rows, ops: [], rules: [], today: '2026-11-16', fix: true });
 const s = materialize(base.rows, r.drafts.map((d, i) => ({ ...d, n: i + 1, at: '', on: true })));
 const blank = analyze(base.headers, s, [], '2026-11-16').issues.find(i => i.id === 'blank-1')!;
 assert.ok(blank.detail[0].includes('fila 4, 5'));
});
test('receta: se reconoce por columnas sin importar orden y guarda correcciones por nombre', () => {
 const mem = new Map<string, string>(), store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
 assert.equal(signature(['Folio', 'Línea']), signature(['linea', 'folio ']));
 assert.equal(fixKey({ id: 'case-6', column: 6 }, plant.headers), 'case:estacion');
 assert.ok(saveRecipe(store, { name: 'inspecciones', columns: plant.headers, rules: [{ id: 'l', column: 'lote', op: 'notBlank' }], fixes: ['dup'], saved: '2026-11-16' }));
 assert.equal(findRecipe(store, [...plant.headers].reverse())!.name, 'inspecciones');
 const only = runJob({ headers: plant.headers, base: plant.rows, ops: [], rules: [], today: '', fix: ['dup'] });
 assert.deepEqual(only.drafts.map(d => [d.key, d.from]), [['dup', 'recipe']]);
 dropRecipe(store, plant.headers);
 assert.equal(findRecipe(store, plant.headers), null);
 const broken = { getItem: () => '{roto', setItem: () => { throw new Error('lleno'); } };
 assert.equal(findRecipe(broken, plant.headers), null);
 assert.equal(saveRecipe(broken, { name: '', columns: [], rules: [], fixes: [], saved: '' }), false);
});
test('100 000 filas: análisis completo en pocos segundos', () => {
 const head = 'folio,fecha,linea,lote,piezas_revisadas,piezas_rechazadas,estacion';
 const body = Array.from({ length: 100000 }, (_, i) => `Q-${i},2026-03-${String(1 + i % 28).padStart(2, '0')},L${1 + i % 3},${4411 + i % 18},${80 + i % 50},${i % 6},${i % 50 ? 'Pintura' : 'PINTURA '}`);
 const d = parseCsv([head, ...body].join('\n'));
 const t = performance.now(); const a = analyze(d.headers, baseState(d.rows), [{ id: 'l', column: 'lote', op: 'between', value: '4411', value2: '4428' }], '2026-11-16');
 assert.ok(a.issues.some(i => i.id === 'trim'));
 assert.ok(performance.now() - t < 6000);
});
