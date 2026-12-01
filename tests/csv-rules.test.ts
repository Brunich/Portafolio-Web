import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv } from '../src/csv.ts';
import { checkRule, patternOf, ruleIssues, ruleText, proposeRule } from '../src/csv-rules.ts';
import type { Rule } from '../src/csv-rules.ts';
import { SAMPLES } from '../src/samples.ts';

const d = parseCsv('folio,fecha,linea,lote,revisadas,rechazadas,inspector\nQ-1,2026-03-02,L1,4411,120,3,R. Garza\nQ-2,2026-12-01,L2,4491,0,1,\nQ-2,02/03/2026,L4,4412,96,99,A. Cantú\nX7,,l1,abc,-5,2,L. Treviño');
const bad = (r: Omit<Rule, 'id'>) => checkRule(d.headers, d.rows, { id: 't', ...r }, '2026-11-16').bad;

test('compara contra número, sin contar los vacíos y marcando el texto que no es número', () => {
 assert.deepEqual(bad({ column: 'revisadas', op: 'gt', value: '0' }), [1, 3]);
 assert.deepEqual(bad({ column: 'lote', op: 'between', value: '4411', value2: '4428' }), [1, 3]);
});
test('«≤ hoy» acepta fechas en cualquier formato y deja pasar los vacíos', () => {
 assert.deepEqual(bad({ column: 'fecha', op: 'lte', value: 'hoy' }), [1]);
});
test('compara contra otra columna por nombre', () => {
 assert.deepEqual(bad({ column: 'rechazadas', op: 'lte', value: 'Revisadas' }), [1, 2, 3]);
});
test('uno de… ignora mayúsculas y acentos', () => {
 assert.deepEqual(bad({ column: 'linea', op: 'oneOf', value: 'L1, L2, L3' }), [2]);
});
test('no vacío, sin repetidos y patrón sencillo', () => {
 assert.deepEqual(bad({ column: 'inspector', op: 'notBlank' }), [1]);
 assert.deepEqual(bad({ column: 'folio', op: 'unique' }), [2]);
 assert.deepEqual(bad({ column: 'folio', op: 'pattern', value: 'Q-#' }), [3]);
 assert.ok(patternOf('/^Q-\\d+$/')!.test('Q-1041'));
 assert.equal(patternOf('/[/'), null);
});
test('una regla rota (columna que no existe o valor ilegible) no inventa faltas', () => {
 assert.equal(checkRule(d.headers, d.rows, { id: 'x', column: 'nada', op: 'notBlank' }, '2026-11-16').broken, 'column');
 assert.equal(checkRule(d.headers, d.rows, { id: 'x', column: 'lote', op: 'gt', value: 'mucho' }, '2026-11-16').broken, 'value');
});
test('cada regla que falla se vuelve un problema con líneas del archivo', () => {
 const [issue] = ruleIssues(d.headers, d.rows, [{ id: 'a', column: 'lote', op: 'between', value: '4411', value2: '4428' }], '2026-11-16');
 assert.equal(issue.id, 'own-a');
 assert.equal(issue.severity, 'high');
 assert.ok(issue.detail[0].includes('fila 3, 5'));
 assert.equal(ruleText({ id: 'a', column: 'fecha', op: 'lte', value: 'hoy' }, true), 'fecha ≤ hoy');
});
test('en la planta de ejemplo, la regla de lotes encuentra el 4339 (el 4393 con dígitos al revés)', () => {
 const p = parseCsv(SAMPLES[0].csv);
 const r = checkRule(p.headers, p.rows, { id: 'l', column: 'lote', op: 'between', value: '4357', value2: '4437' }, '2026-11-16');
 assert.deepEqual(r.bad.map(i => p.rows[i][0]), ['Q-1053']);
});
test('propone una regla razonable según el tipo de columna', () => {
 assert.deepEqual(proposeRule('date', []), { op: 'lte', value: 'hoy' });
 assert.deepEqual(proposeRule('category', [['L1', 3], ['L2', 2]]), { op: 'oneOf', value: 'L1, L2' });
});
