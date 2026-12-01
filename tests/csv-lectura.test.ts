import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeBytes, guessHeader, looksBinary, parseCsv, profileColumns, tableAt } from '../src/csv.ts';
import { detectIssues, fileHint, readNumber } from '../src/quality.ts';
import { analyze, profile } from '../src/csv-engine.ts';
import { baseState } from '../src/csv-log.ts';
import { SAMPLES } from '../src/samples.ts';

const ids = (d: { headers: string[]; rows: string[][]; sep?: string }) => detectIssues(d.headers, d.rows, undefined, fileHint(d.headers, d.rows, d.sep)).map(i => i.id);

// 1. Fila de encabezados
test('salta título, fecha y fila vacía de un reporte y encuentra los encabezados en la fila 4', () => {
 const d = parseCsv('Reporte de producción\nGenerado: 2026-03-01\n\nlinea,piezas,fecha\nL1,100,2026-03-01\nL2,98,2026-03-02\n');
 assert.equal(d.head, 0);
 const at = guessHeader(d.grid!);
 assert.equal(at, 3);
 const t = tableAt(d.grid!, at, d.sep);
 assert.deepEqual(t.headers, ['linea', 'piezas', 'fecha']);
 assert.deepEqual(t.rows, [['L1', '100', '2026-03-01'], ['L2', '98', '2026-03-02']]);
 assert.equal(t.head, 3);
});
test('con la forma de Excel (título en la primera celda de una fila ancha) también lo encuentra', () => {
 const grid = [['Reporte de prueba', '', ''], ['', '', ''], ['id', 'monto', 'fecha'], ['1', '10.5', '2026-01-02'], ['2', '11', '2026-01-03'], ['3', 'n/a', '02/01/2026']];
 assert.equal(guessHeader(grid), 2);
});
test('un archivo normal, uno sin encabezados y los ejemplos se quedan en la primera fila', () => {
 assert.equal(guessHeader(parseCsv('a,b,c\n1,2,3\n4,5,6').grid!), 0);
 assert.equal(guessHeader(parseCsv('1,2,3\n4,5,6\n7,8,9').grid!), 0);
 // una fila densa que no convence (puros números) no hace que se salte nada
 assert.equal(guessHeader(parseCsv('Título\n1,2,3\n4,5,6').grid!), 0);
 for (const s of SAMPLES) assert.equal(guessHeader(parseCsv(s.csv).grid!), 0, s.id);
});
test('elegir otra fila no altera lo leído: se puede volver a la primera', () => {
 const d = parseCsv('Reporte\n\nx,y\n1,2');
 const back = tableAt(d.grid!, 0, d.sep);
 tableAt(d.grid!, 2, d.sep);
 assert.deepEqual(tableAt(d.grid!, 0, d.sep), back);
 assert.deepEqual(d.grid, [['Reporte'], [''], ['x', 'y'], ['1', '2']]);
});
test('las líneas de los avisos cuentan las filas de título', () => {
 const d = parseCsv('Reporte\n\nlinea,piezas\nL1,5\nL1,5');
 const t = tableAt(d.grid!, guessHeader(d.grid!), d.sep);
 const a = analyze(t.headers, baseState(t.rows), [], '2026-12-01', undefined, t.head! + 2);
 const dup = a.issues.find(i => i.id === 'dup')!;
 assert.match(dup.detail[0], /fila 5 repite la 4/i);
});

// 2. Números de México y España
const LATIN = 'Línea;Fecha;Cantidad;Peso;Ciudad\nL1;03/03/2026;1.200;2,5;Peñasco\nL2;2026-03-04;980;3,1;Monterrey\nL3;05/03/2026;;1,9;Querétaro';
test('lee «1.200» como miles y «2,5» como decimal cuando el archivo usa la coma decimal', () => {
 const d = parseCsv(LATIN);
 assert.equal(d.sep, ';');
 const hint = fileHint(d.headers, d.rows, d.sep);
 assert.deepEqual(hint, { style: 'eu', why: 'columns' });
 const p = profileColumns(d.headers, d.rows, hint);
 const cantidad = p.find(c => c.name === 'Cantidad')!, peso = p.find(c => c.name === 'Peso')!;
 assert.equal(cantidad.kind, 'number'); assert.equal(cantidad.max, 1200);
 assert.equal(peso.kind, 'number'); assert.deepEqual(peso.numbers, [2.5, 3.1, 1.9]);
 assert.equal(peso.num?.style, 'eu'); assert.equal(peso.num?.doubt, 0);
});
test('la revisión avisa la convención y la convierte a punto decimal con un clic', () => {
 const d = parseCsv(LATIN), hint = fileHint(d.headers, d.rows, d.sep);
 const issues = detectIssues(d.headers, d.rows, undefined, hint);
 const peso = issues.find(i => i.id === 'num-3')!, cantidad = issues.find(i => i.id === 'num-2')!;
 assert.match(peso.title[0], /coma decimal/);
 assert.match(peso.detail[0], /Separador de miles «\.» y decimal «,» detectado/);
 const fixed = cantidad.fix!(peso.fix!(d.rows));
 assert.deepEqual(fixed.map(r => [r[2], r[3]]), [['1200', '2.5'], ['980', '3.1'], ['', '1.9']]);
 assert.ok(!issues.some(i => i.id.startsWith('numamb')));
});
test('si nada en el archivo aclara «25,008», es un aviso y no se cambia solo', () => {
 const d = parseCsv('muestra;diametro\n1;25,000\n1;25,008\n2;25,001');
 const amb = detectIssues(d.headers, d.rows, undefined, fileHint(d.headers, d.rows, d.sep)).find(i => i.id === 'numamb-1')!;
 assert.ok(amb, 'falta el aviso');
 assert.equal(amb.fix, undefined);
 assert.equal(amb.severity, 'medium');
 assert.equal(amb.cells.length, 3);
 const p = profileColumns(d.headers, d.rows, fileHint(d.headers, d.rows, d.sep))[1];
 assert.equal(p.num?.doubt, 3);
});
test('en un CSV con comas, «"1,200"» sigue siendo mil doscientos sin aviso', () => {
 const d = parseCsv('linea,piezas\nL1,"1,200"\nL2,980');
 assert.deepEqual(ids(d), ['num-1']);
 assert.equal(profileColumns(d.headers, d.rows, fileHint(d.headers, d.rows, d.sep))[1].max, 1200);
});
test('dos convenciones en la misma columna: aviso, sin convertir', () => {
 const d = parseCsv('a;monto\nx;1.234,5\ny;2.000,25\nz;1,234.5');
 const issues = ids(d);
 assert.ok(issues.includes('nummix-1'));
 assert.ok(!issues.includes('num-1'));
});
test('«n/a» entre números se marca: la columna no suma mientras esté', () => {
 const d = parseCsv('id,monto\n1,10.5\n2,11\n3,n/a\n4,12');
 const it = detectIssues(d.headers, d.rows).find(i => i.id === 'numtext-1')!;
 assert.ok(it);
 assert.deepEqual(it.cells, [[2, 1]]);
});
test('readNumber respeta cada convención', () => {
 assert.equal(readNumber('1.234,5', 'eu'), 1234.5);
 assert.equal(readNumber('1,234.5', 'us'), 1234.5);
 assert.ok(Number.isNaN(readNumber('1,234.5', 'eu')));
 assert.ok(Number.isNaN(readNumber('1.2.3', 'us')));
});

// 3. Archivos que no son texto
test('un archivo binario es un error, no una tabla «lista para usar»', () => {
 const bin = new Uint8Array([0x00, 0x01, 0x02, 0xff, 0xfe, 0x00, 0x0a, 0x0d, 0x00]).buffer;
 assert.throws(() => parseCsv(decodeBytes(bin)), /BINARY/);
 assert.ok(looksBinary('\x89PNG\r\n\x1a\n' + '\x01\x02\x03\x04\x05\x06\x07\x08\x0e\x0f'.repeat(20)));
});
test('texto con acentos en latin1 y UTF-16 sin BOM no se toma por binario', () => {
 const latin = new Uint8Array([...'Línea;Peñasco\n'].map(c => c.charCodeAt(0))).buffer;
 assert.equal(parseCsv(decodeBytes(latin)).headers[1], 'Peñasco');
 const s = 'nombre,ciudad\nAna,Querétaro\n', u16 = new Uint8Array(s.length * 2);
 [...s].forEach((c, i) => { u16[i * 2] = c.charCodeAt(0); });
 assert.deepEqual(parseCsv(decodeBytes(u16.buffer)).rows, [['Ana', 'Querétaro']]);
});

// 4. Rango mostrado frente a atípicos
test('el corte p2–p98 no se llama atípico; atípicos usa IQR × 1.5', () => {
 const rows = Array.from({ length: 1000 }, (_, i) => [String(100 + i % 50)]);
 const [c] = profile(['piezas'], rows);
 assert.ok(c.clip > 0, 'la gráfica recorta las colas');
 assert.equal(c.outliers, 0);
 const [d] = profile(['piezas'], [...rows, ['900']]);
 assert.equal(d.outliers, 1);
 assert.ok(d.fences && d.fences[1] < 900);
});
