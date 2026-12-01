import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv } from '../src/csv.ts';
import { defectKey } from '../src/turno-logic.ts';
import { consolidate, lineName, lotKey, summaryText, defectPareto, demoOnly, dropTurn, exId, exToFolio, headerSig, mapColumns, oeeOf, readStore, recallMap, rememberMap, sampleHistory, saveTurns, stopPareto, toHistory, trend, unsavedDays, vitalFew, NO_CAUSE, SAMPLE_PROD, SAMPLE_QUAL, SAMPLE_STOPS } from '../src/planta-logic.ts';

const r = consolidate(parseCsv(SAMPLE_PROD), parseCsv(SAMPLE_QUAL), parseCsv(SAMPLE_STOPS));

test('reconoce las columnas por nombre, sin importar acentos ni mayúsculas', () => {
 assert.deepEqual(mapColumns('prod', ['Fecha', 'Turno', 'Línea', 'Lote', 'Plan', 'Piezas producidas', 'Min programados', 'Ciclo ideal (s)']).missing, []);
 assert.deepEqual(mapColumns('qual', ['fecha', 'turno', 'linea', 'lote']).missing, ['rev', 'rej']);
});

test('encuentra lo que no cuadra entre producción y calidad', () => {
 const rules = r.exceptions.map(e => `${e.rule} ${e.where}`);
 assert.ok(rules.some(x => x.startsWith('sin-inspeccion') && x.includes('lote 4419')));
 assert.ok(rules.some(x => x.startsWith('sin-produccion') && x.includes('lote 4482')), 'lote mal escrito en calidad');
 assert.ok(rules.some(x => x.startsWith('revisadas') && x.includes('lote 4424')));
 assert.ok(rules.some(x => x.startsWith('rechazo') && x.includes('lote 4415')));
 assert.ok(rules.some(x => x.startsWith('paro') && x.includes('L3')));
});

test('el OEE es disponibilidad × rendimiento × calidad', () => {
 const l2 = r.lines.find(l => l.linea === 'L2')!;
 assert.equal(l2.prog, 6 * 450);
 assert.equal(l2.stops, 18 + 64 + 12 + 16);
 assert.ok(Math.abs(l2.oee - l2.A * l2.R * l2.Q) < 1e-9);
 assert.ok(l2.oee > 0.5 && l2.oee < 0.95, `OEE L2 ${l2.oee}`);
 assert.equal(r.pareto[0][0], 'Falla en robot de soldadura');
});

test('turno nocturno que cruza la medianoche y fechas dd/mm de Excel: el lote se cruza igual', () => {
 const prod = parseCsv('fecha,turno,linea,lote,plan,producidas,min programados,ciclo\n09/03/2026,Nocturno,L1,77,100,98,450,60\n2026-03-09,Matutino,L1,78,100,99,450,60');
 // Calidad anota el lote nocturno con el día en que lo inspeccionó (ya 10 de marzo) y otro formato de fecha.
 const qual = parseCsv('fecha,turno,linea,lote,revisadas,rechazadas\n10 mar 2026,noche,Linea 1,77,98,1\n9/3/2026,1,L1,78,99,0');
 const r = consolidate(prod, qual, null);
 assert.equal(r.orphans.length, 0);
 assert.equal(r.lots.filter(l => l.rev !== undefined).length, 2);
 assert.ok(!r.exceptions.some(e => e.rule === 'sin-produccion' || e.rule === 'sin-inspeccion'));
 // Pero un día que no es el anterior sí se marca: no se esconde un error de captura.
 const lejos = consolidate(prod, parseCsv('fecha,turno,linea,lote,revisadas,rechazadas\n12/03/2026,Nocturno,L1,77,98,1\n2026-03-09,Matutino,L1,78,99,0'), null);
 assert.equal(lejos.orphans.length, 1);
});

test('una columna con nombre raro se asigna a mano y manda sobre la adivinada', () => {
 const headers = ['Fecha de producción', 'Turno', 'Línea', 'No. de orden', 'Meta', 'Piezas OK', 'Tiempo disponible', 'Ciclo'];
 const auto = mapColumns('prod', headers);
 assert.deepEqual(auto.missing, ['lote', 'prod']);
 const hand = mapColumns('prod', headers, { lote: 3, prod: 5 });
 assert.deepEqual(hand.missing, []);
 assert.equal(hand.map.lote, 3);
 // Un índice fuera del archivo se ignora.
 assert.deepEqual(mapColumns('prod', headers, { lote: 40 }).missing, ['lote', 'prod']);
});

test('el resumen por turno suma lo de cada turno', () => {
 const r = consolidate(parseCsv(SAMPLE_PROD), parseCsv(SAMPLE_QUAL), parseCsv(SAMPLE_STOPS));
 assert.deepEqual(r.shifts.map(s => s.turno), ['Matutino', 'Vespertino', 'Nocturno']);
 assert.equal(r.shifts.reduce((a, s) => a + s.prod, 0), r.lots.reduce((a, l) => a + l.prod, 0));
 assert.equal(r.shifts.reduce((a, s) => a + s.stops, 0), r.pareto.reduce((a, p) => a + p[1], 0));
});

test('tendencia por día: sale de sumar minutos y cuadra con el OEE del reporte', () => {
 const h = toHistory(r), days = trend(h.shifts, 'day');
 assert.deepEqual(days.map(d => d.key), ['2026-03-09', '2026-03-10']);
 // Un día con más paros tiene menos disponibilidad: el 9 tuvo 160 min de paro y el 10, 131.
 assert.ok(days[0].A < days[1].A);
 // Todo junto da lo mismo que el consolidado: no se promedian porcentajes.
 const all = oeeOf(h.shifts);
 assert.ok(Math.abs(all.oee - r.total.oee) < 1e-5, `${all.oee} vs ${r.total.oee}`);
 const l2 = trend(h.shifts, 'week', 'L2');
 assert.equal(l2.length, 1); assert.equal(l2[0].key, '2026-03-09'); assert.equal(l2[0].turns, 6);
 assert.ok(Math.abs(l2[0].oee - r.lines.find(l => l.linea === 'L2')!.oee) < 1e-5);
});

test('guardar turnos: reemplaza el mismo turno y el ejemplo no se mezcla con lo real', () => {
 const demo = sampleHistory();
 assert.ok(demoOnly(demo));
 const own = toHistory(consolidate(parseCsv('fecha,turno,linea,lote,plan,producidas,min programados,ciclo\n2026-04-01,Matutino,L1,5001,400,380,450,60'), parseCsv('fecha,turno,linea,lote,revisadas,rechazadas\n2026-04-01,Matutino,L1,5001,380,4'), null));
 let h = saveTurns(demo, own);
 assert.equal(h.shifts.length, 1, 'el primer turno real quita el ejemplo');
 assert.equal(saveTurns(h, toHistory(r, true)), h, 'el ejemplo no entra donde ya hay turnos reales');
 h = saveTurns(h, { shifts: [{ ...own.shifts[0], prod: 390 }], stops: [] });
 assert.equal(h.shifts.length, 1); assert.equal(h.shifts[0].prod, 390);
 assert.equal(dropTurn(h, '2026-04-01', 'Matutino').shifts.length, 0);
 assert.deepEqual([...unsavedDays(h, own)], ['2026-04-01']);
 assert.equal(unsavedDays(saveTurns(h, own), own).size, 0);
});

test('el ejemplo de tres semanas es siempre igual y cuenta la historia de los folios', () => {
 const a = sampleHistory(), b = sampleHistory();
 assert.deepEqual(a, b);
 const days = [...new Set(a.shifts.map(s => s.fecha))].sort();
 assert.equal(days[0], '2026-02-16'); assert.equal(days[days.length - 1], '2026-03-10');
 assert.equal(days.length, 20); // lunes a sábado, más el 9 y 10 de marzo del reporte
 assert.ok(!days.some(d => new Date(`${d}T12:00:00Z`).getUTCDay() === 0), 'sin domingos');
 const wk = (l: string) => trend(a.shifts, 'week', l);
 // Semana 2: la L3 rechaza por el sello (INC-229). Semana 3: el robot de la L2 la deja parada.
 assert.ok(wk('L3')[1].Q < wk('L3')[0].Q && wk('L3')[1].Q < wk('L3')[2].Q);
 assert.ok(wk('L2')[2].A < wk('L2')[1].A && wk('L2')[2].A < wk('L2')[3].A);
 assert.equal(stopPareto(a)[0].causa, 'Falla en robot de soldadura');
 assert.ok(a.stops.some(s => s.causa.includes('INC-232') && s.linea === 'L1'));
});

test('Pareto de detenciones: % acumulado, piezas no producidas y filtros', () => {
 const h = toHistory(r), p = stopPareto(h);
 assert.equal(p[0].causa, 'Falla en robot de soldadura'); assert.equal(p[0].min, 112); assert.equal(p[0].n, 2);
 assert.equal(p.reduce((s, x) => s + x.min, 0), 291);
 assert.ok(Math.abs(p[p.length - 1].cum - 1) < 1e-9);
 assert.ok(p.every((x, i) => !i || x.min <= p[i - 1].min));
 assert.ok(p.some(x => x.causa === NO_CAUSE && x.min === 41));
 // 25 min de la llave de torque en la L1 (60 s por pieza) son 25 piezas.
 assert.equal(p.find(x => x.causa.includes('INC-232'))!.pcs, 25);
 const l2 = stopPareto(h, { linea: 'L2' });
 assert.deepEqual(l2.map(x => x.lines.join()), l2.map(() => 'L2'));
 assert.equal(stopPareto(h, { from: '2026-03-10' }).reduce((s, x) => s + x.min, 0), 131);
 // Las pocas que se comen el 80 %: la que cruza el 80 % cuenta.
 assert.equal(vitalFew([{ cum: .5 }, { cum: .85 }, { cum: 1 }] as never), 2);
});

test('columnas recordadas por firma de encabezados o por nombre de archivo', () => {
 const headers = ['Fecha de producción', 'Turno', 'Línea', 'No. de orden', 'Meta', 'Piezas OK', 'Tiempo disponible', 'Ciclo'];
 const mem = rememberMap({}, 'prod', 'mi_reporte.xlsx', headers, { lote: 3, prod: 5 }, 1);
 assert.deepEqual(recallMap(mem, 'prod', 'otro.csv', headers), { over: { lote: 3, prod: 5 }, by: 'firma' });
 // Mismo archivo con una columna nueva al principio: se encuentra por nombre y se mueve el índice.
 const moved = ['Planta', ...headers];
 assert.deepEqual(recallMap(mem, 'prod', 'mi_reporte.csv', moved), { over: { lote: 4, prod: 6 }, by: 'archivo' });
 assert.equal(recallMap(mem, 'qual', 'mi_reporte.csv', headers), null);
 assert.equal(recallMap(rememberMap(mem, 'prod', 'mi_reporte.xlsx', headers, {}), 'prod', 'x', headers), null, 'olvidar borra');
 assert.equal(headerSig('prod', ['Línea ']), headerSig('prod', ['linea']));
});

test('excepciones con línea y lote sueltos para mandarlas a Relevo', () => {
 const e = r.exceptions.find(x => x.rule === 'rechazo' && x.lote === '4415')!;
 assert.equal(e.linea, 'L2'); assert.equal(e.turno, 'Vespertino');
 const f = exToFolio(e);
 assert.equal(f.lot, '4415'); assert.equal(f.line, 'L2'); assert.match(f.defect, /Fuga en sello/);
 assert.equal(f.sev, e.severity === 'alta' ? 'Mayor' : 'Menor');
 const paro = r.exceptions.find(x => x.rule === 'paro')!;
 assert.equal(paro.where, 'L3 · 2026-03-09 · Nocturno');
 assert.equal(exToFolio(paro, ' sin causa en bitácora ').lot, 'paro');
 assert.equal(exToFolio(paro, ' sin causa en bitácora ').note, 'sin causa en bitácora');
 assert.notEqual(exId(e), exId(paro));
});

test('almacén con versión: v1 se migra sin perder metas ni revisadas', () => {
 const s = readStore(null, { goals: { L1: 0.8 }, seen: ['a|b|c'], history: [{ id: 'x', oee: 0.7 }] });
 assert.equal(s.v, 2); assert.equal(s.goals.L1, 0.8); assert.equal(s.acts['a|b|c'].ok, true);
 assert.ok(demoOnly(s.hist) && s.hist.shifts.length > 100, 'arranca con el ejemplo');
 const again = readStore(JSON.parse(JSON.stringify({ ...s, hist: { shifts: [...s.hist.shifts.slice(0, 2), { basura: 1 }], stops: 'no' } })));
 assert.equal(again.hist.shifts.length, 2); assert.deepEqual(again.hist.stops, []);
 // Si se quitó el ejemplo, no vuelve.
 assert.equal(readStore({ ...s, hist: { shifts: [], stops: [] } }).hist.shifts.length, 0);
});

test('Pareto de defectos: suma las piezas rechazadas de cada defecto, de mayor a menor', () => {
 const d = defectPareto(r);
 assert.ok(d.length > 1);
 assert.equal(d.reduce((s, x) => s + x[1], 0), r.lots.reduce((s, l) => s + (l.rej ?? 0), 0));
 assert.ok(d.every((x, i) => !i || x[1] <= d[i - 1][1]));
});

test('un Excel real: título arriba, totales abajo y un lote capturado dos veces', async () => {
 const { fitGrid } = await import('../src/planta-logic.ts');
 const raw = parseCsv(['Reporte de producción,,,,,,,', 'Planta Norte · impreso 10/03/2026,,,,,,,', ',,,,,,,',
  'Fecha,Turno,Línea,Lote,Plan,Piezas producidas,Min programados,Ciclo ideal',
  '2026-03-09,Matutino,L1,4411,400,392,450,60', '2026-03-09,Matutino,L1,4411,400,392,450,60', '2026-03-09,Matutino,L2,4412,330,318,450,72',
  'Total,,,,1130,1102,1350,'].join('\n'));
 const fit = fitGrid('prod', raw);
 assert.equal(fit.titleRows, 3);
 assert.equal(fit.totalRows, 1);
 assert.equal(fit.grid.headers[5], 'Piezas producidas');
 assert.equal(fit.grid.rows.length, 3);
 const q = parseCsv('fecha,turno,linea,lote,revisadas,rechazadas\n2026-03-09,Matutino,L1,4411,392,2\n2026-03-09,Matutino,L2,4412,318,3');
 const res = consolidate(fit.grid, q, null);
 assert.equal(res.exceptions.filter(e => e.rule === 'duplicado').length, 1);
 // Sin título ni totales, el archivo queda igual.
 const same = fitGrid('prod', parseCsv(SAMPLE_PROD));
 assert.equal(same.titleRows, 0); assert.equal(same.totalRows, 0); assert.equal(same.grid.rows.length, parseCsv(SAMPLE_PROD).rows.length);
});

test('la línea y el lote se cruzan aunque cada área los escriba distinto', () => {
 for (const v of ['Línea 1', 'Linea 1', 'L1', 'L-1', 'línea 01', 'LINEA 1', 'line 1', '1']) assert.equal(lineName(v), 'L1', v);
 assert.equal(lineName('Pintura A'), 'PINTURA A');
 for (const v of ['Lote 4415', '4415', '004415', 'Lote: 4415', '#4415', 'lote-4415']) assert.equal(lotKey(v), '4415', v);
 assert.equal(lotKey('A-2311'), lotKey('a 2311'));
 const prod = parseCsv('FECHA,TURNO,LÍNEA,LOTE,PLAN,PRODUCIDAS,MIN PROGRAMADOS,CICLO\n2026-03-09,Matutino,Línea 1,Lote 4411,400,392,450,60\n2026-03-09,Matutino,Línea 2,4412,330,318,450,72');
 const qual = parseCsv('fecha,turno,linea,lote,revisadas,rechazadas\n2026-03-09,Matutino,L1,4411,392,9\n2026-03-09,Matutino,L-2,004412,318,3');
 const r = consolidate(prod, qual, null);
 assert.equal(r.orphans.length, 0);
 assert.equal(r.lots.filter(l => l.rev !== undefined).length, 2);
 assert.deepEqual(r.lines.map(l => l.linea), ['L1', 'L2']);
 assert.ok(!r.exceptions.some(e => e.rule === 'sin-inspeccion' || e.rule === 'sin-produccion'));
 assert.ok(r.total.Q < 1, 'los rechazos cuentan en calidad');
});

test('sin reporte de paros: disponibilidad sin calcular, no 100 %, y el OEE sigue valiendo', () => {
 const prod = parseCsv('fecha,turno,linea,lote,plan,producidas,min programados,ciclo\n2026-03-09,Matutino,L1,4411,400,392,450,60');
 const qual = parseCsv('fecha,turno,linea,lote,revisadas,rechazadas\n2026-03-09,Matutino,L1,4411,392,4');
 const r = consolidate(prod, qual, null), l1 = r.lines[0];
 assert.equal(r.hasStops, false);
 assert.ok(Number.isNaN(l1.A) && Number.isNaN(l1.R) && Number.isNaN(r.total.A));
 assert.ok(Number.isNaN(l1.stops) && r.pareto.length === 0);
 // OEE = piezas buenas × ciclo ideal ÷ tiempo programado
 assert.ok(Math.abs(l1.oee - (392 - 4) * 60 / 60 / 450) < 1e-9, `${l1.oee}`);
 assert.ok(Math.abs(r.total.oee - l1.oee) < 1e-9);
 assert.match(summaryText(r, true), /Sin reporte de paros: disponibilidad no calculada/);
 const h = toHistory(r);
 assert.equal(h.shifts[0].noStops, true);
 const o = oeeOf(h.shifts);
 assert.ok(Number.isNaN(o.A) && Math.abs(o.oee - l1.oee) < 1e-9);
 // Con el reporte de paros sí se parte en D × R × C.
 const con = consolidate(prod, qual, parseCsv('fecha,turno,linea,minutos,causa\n2026-03-09,Matutino,L1,30,Falta de material'));
 assert.equal(con.hasStops, true); assert.equal(con.lines[0].stops, 30);
 assert.ok(Math.abs(con.lines[0].oee - l1.oee) < 1e-9, 'el OEE no cambia por tener o no el reporte de paros');
});

test('el ejemplo cuenta la misma historia que Relevo y el analizador: lote, línea y defecto', async () => {
 const { sample } = await import('../src/turno-logic.ts');
 const { SAMPLES } = await import('../src/samples.ts');
 const lots = new Map(r.lots.map(l => [l.lote, l]));
 for (const inc of sample(0)) {
  const lot = lots.get(inc.lot)!;
  assert.ok(lot, `lote ${inc.lot} de ${inc.id}`);
  assert.equal(lot.linea, inc.line, `${inc.id}: línea`);
  if (lot.defecto) assert.equal(defectKey(lot.defecto).split(' ')[0], defectKey(inc.defect).split(' ')[0], `${inc.id}: defecto`);
 }
 const cuadro = parseCsv(SAMPLES.find(s => s.id === 'planta')!.csv);
 const [fi, ti, li, lo] = ['fecha', 'turno', 'linea', 'lote'].map(h => cuadro.headers.indexOf(h));
 for (const row of cuadro.rows) {
  const lot = lots.get(row[lo]); if (!lot) continue;
  const d = row[fi].includes('/') ? row[fi].split('/').reverse().join('-') : row[fi];
  assert.equal(lot.linea, row[li], `lote ${row[lo]}: línea`);
  assert.equal(lot.turno.toLowerCase(), row[ti].toLowerCase(), `lote ${row[lo]}: turno`);
  assert.equal(lot.fecha, d, `lote ${row[lo]}: fecha`);
 }
});
