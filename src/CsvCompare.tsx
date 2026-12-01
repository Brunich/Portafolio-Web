import { useMemo, useRef, useState } from 'react';
import { compareTables, guessKey, changesByColumn, diffRows, diffSummary, changedIn, numericDelta } from './compare';
import type { Table as Plain } from './compare';
import { exportCsv, guessHeader, tableAt } from './csv';
import { readTable, TABLE_ACCEPT } from './read-file';
import type { Table } from './CsvCharts';

// Comparar el archivo abierto (el corte anterior) con uno nuevo del mismo reporte.
type View = 'changed' | 'added' | 'removed';
const PAGE = 40;

// Corte de ejemplo: el mismo reporte «al día siguiente», para probar sin tener dos archivos a la mano.
function nextCut(t: Plain): Plain {
 const key = guessKey(t, t);
 const ki = key ? t.headers.indexOf(key) : -1;
 const cat = t.headers.findIndex((_, i) => i !== ki && new Set(t.rows.map(r => r[i])).size <= Math.max(3, t.rows.length / 4));
 const vals = cat >= 0 ? [...new Set(t.rows.map(r => r[cat]).filter(Boolean))] : [];
 const rows = t.rows.filter((_, i) => i % 9 !== 4).map((r, i) => i % 5 === 1 && cat >= 0 && vals.length > 1 ? r.map((v, j) => j === cat ? vals[(vals.indexOf(v) + 1) % vals.length] : v) : r);
 const extra = t.rows.slice(0, 2).map((r, n) => r.map((v, j) => j === ki ? `${v}-N${n + 1}` : v));
 return { headers: t.headers, rows: [...rows, ...extra] };
}

export default function CsvCompare({ lang, table }: { lang: 'es' | 'en'; table: Table }) {
 const es = lang === 'es', t = (a: string, b: string) => (es ? a : b);
 const [other, setOther] = useState<(Plain & { name: string }) | null>(null);
 const [key, setKey] = useState<string | null | undefined>(undefined); // undefined = la que se adivine
 const [view, setView] = useState<View>('changed');
 const [shown, setShown] = useState(PAGE);
 const [err, setErr] = useState('');
 const [info, setInfo] = useState('');
 const [col, setCol] = useState<string | null>(null);
 const input = useRef<HTMLInputElement>(null);
 const guessed = useMemo(() => other ? guessKey(table, other) : null, [table, other]);
 const useKey = key === undefined ? guessed : key;
 const d = useMemo(() => other ? compareTables(table, other, useKey) : null, [table, other, useKey]);
 const byCol = useMemo(() => d ? changesByColumn(d) : [], [d]);
 const sum = useMemo(() => d && other ? diffSummary(d, table.rows.length, other.rows.length) : null, [d, other, table.rows.length]);
 const fmtDelta = (b: string, a: string) => { const x = numericDelta(b, a); return x === null || x === 0 ? null : (x > 0 ? '+' : '−') + Math.abs(x).toLocaleString(es ? 'es-MX' : 'en-US'); };
 const shared = other ? table.headers.filter(h => other.headers.some(x => x.trim().toLowerCase() === h.trim().toLowerCase())) : [];
 const n = (x: number) => x.toLocaleString(es ? 'es-MX' : 'en-US');
 const keyIdx = (hs: string[]) => useKey ? hs.findIndex(h => h.trim().toLowerCase() === useKey.trim().toLowerCase()) : 0;

 async function load(f: File | undefined) {
  if (!f) return;
  try {
   const read = await readTable(f), at = read.grid ? guessHeader(read.grid) : 0;
   const data = read.grid && at !== read.head ? tableAt(read.grid, at, read.sep) : read;
   setOther({ headers: data.headers, rows: data.rows, name: f.name }); setKey(undefined); setView('changed'); setShown(PAGE); setCol(null);
   setErr(''); setInfo(at > 0 ? t(`En ${f.name} los encabezados están en la fila ${at + 1}; se ignoraron ${at} ${at === 1 ? 'fila' : 'filas'} de título.`, `In ${f.name} the headers are on row ${at + 1}; ${at} title ${at === 1 ? 'row' : 'rows'} ignored.`) : '');
  }
  catch (e) { setErr(e instanceof Error && e.message === 'BINARY' ? t(`${f.name} no es texto ni Excel (trae bytes binarios).`, `${f.name} is neither text nor Excel (binary bytes).`) : t(`No pude leer ${f.name}. Usa CSV o Excel.`, `Could not read ${f.name}. Use CSV or Excel.`)); }
 }
 function sample() { setInfo(''); setOther({ ...nextCut(table), name: table.name.replace(/(\.\w+)?$/, '_dia_siguiente$1') }); setKey(undefined); setView('changed'); setShown(PAGE); setErr(''); setCol(null); }
 function download() {
  if (!d || !other) return;
  const csv = exportCsv([t('tipo', 'type'), useKey ?? t('fila', 'row'), t('columna', 'column'), t('antes', 'before'), t('después', 'after')], diffRows(d, other.headers, table.headers));
  const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = 'diferencias.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
 }

 // Abre en la vista que tiene algo que enseñar.
 const firstView: View = !d ? 'changed' : d.changed.length ? 'changed' : d.added.length ? 'added' : d.removed.length ? 'removed' : 'changed';
 const shownView = d && (view === 'changed' && !d.changed.length) ? firstView : view;
 const list = !d ? [] : shownView === 'changed' ? changedIn(d, col) : shownView === 'added' ? d.added : d.removed;
 const rowHeaders = shownView === 'added' ? other?.headers ?? [] : table.headers;
 return <section className="cmp" aria-label={t('Comparar dos cortes', 'Compare two snapshots')}>
  <div className="cmp-files">
   <div className="cmp-file"><span>{t('Antes', 'Before')}</span><strong>{table.name}</strong><small>{n(table.rows.length)} {t('filas', 'rows')}</small></div>
   <span className="cmp-arrow" aria-hidden="true">→</span>
   <div className={`cmp-file${other ? '' : ' empty'}`}><span>{t('Después', 'After')}</span>{other ? <><strong>{other.name}</strong><small>{n(other.rows.length)} {t('filas', 'rows')}</small></> : <small>{t('El mismo reporte, con fecha más nueva.', 'The same report, newer date.')}</small>}
    <div className="cmp-actions"><input ref={input} type="file" accept={TABLE_ACCEPT} hidden onChange={e => { void load(e.target.files?.[0]); e.target.value = ''; }}/>
     <button className="dw-primary" onClick={() => input.current?.click()}>{other ? t('Cambiar archivo', 'Change file') : t('Subir el corte nuevo', 'Upload the new snapshot')}</button>
     <button onClick={sample}>{t('Probar con uno de ejemplo', 'Try a sample')}</button></div>
   </div>
  </div>
  {err && <p className="dw-error" role="alert">{err}</p>}
  {info && other && <p className="dw-note" role="status">{info}</p>}
  {!d && <p className="cmp-hint">{t('Compara contra el corte nuevo: filas que entran, salen o cambian, por columna llave.', 'Compare with the new snapshot: rows in, out or changed, by key column.')}</p>}
  {d && other && <>
   <label className="cmp-key">{t('Emparejar filas por', 'Match rows by')}
    <select value={useKey ?? ''} onChange={e => { setKey(e.target.value || null); setShown(PAGE); }}>{shared.map(h => <option key={h} value={h}>{h}{h === guessed ? t(' (sugerida)', ' (suggested)') : ''}</option>)}<option value="">{t('Fila completa (sin llave)', 'Whole row (no key)')}</option></select>
   </label>
   {sum && <p className="cmp-sum" role="status">{t(`De ${n(sum.before)} a ${n(sum.after)} filas: ${n(sum.added)} ${sum.added === 1 ? 'entró' : 'entraron'}, ${n(sum.removed)} ${sum.removed === 1 ? 'salió' : 'salieron'} y ${n(sum.changed)} ${sum.changed === 1 ? 'cambió' : 'cambiaron'}`, `From ${n(sum.before)} to ${n(sum.after)} rows: ${n(sum.added)} came in, ${n(sum.removed)} went out and ${n(sum.changed)} changed`)}{sum.top ? t(` (${n(sum.cells)} celdas; ${Math.round(sum.top.share * 100)} % en «${sum.top.column}»).`, ` (${n(sum.cells)} cells; ${Math.round(sum.top.share * 100)}% in “${sum.top.column}”).`) : '.'}{useKey ? t(` Emparejadas por «${useKey}».`, ` Matched by “${useKey}”.`) : t(' Sin llave: una fila modificada cuenta como salida y entrada.', ' No key: a modified row counts as out and in.')}</p>}
   <dl className="cmp-kpis">
    {([['changed', t('Cambiaron', 'Changed'), d.changed.length], ['added', t('Entraron', 'Came in'), d.added.length], ['removed', t('Salieron', 'Went out'), d.removed.length]] as const).map(([k, label, v]) =>
     <div key={k} className={`k-${k}`}><dt>{label}</dt><dd><button aria-pressed={shownView === k} onClick={() => { setView(k); setShown(PAGE); }}>{n(v)}</button></dd></div>)}
    <div className="k-same"><dt>{t('Iguales', 'Same')}</dt><dd>{n(d.same)}</dd></div>
   </dl>
   {(d.newColumns.length > 0 || d.goneColumns.length > 0 || d.duplicates > 0) && <p className="cmp-note">
    {d.newColumns.length > 0 && t(`Columnas nuevas: ${d.newColumns.join(', ')}. `, `New columns: ${d.newColumns.join(', ')}. `)}
    {d.goneColumns.length > 0 && t(`Ya no vienen: ${d.goneColumns.join(', ')}. `, `Dropped: ${d.goneColumns.join(', ')}. `)}
    {d.duplicates > 0 && t(`${d.duplicates} filas con la llave repetida se compararon sólo una vez.`, `${d.duplicates} rows with a repeated key were compared once.`)}</p>}
   {byCol.length > 0 && <div className="cmp-cols"><p>{t('Cambios por columna', 'Changes by column')}</p><ul>{byCol.slice(0, 8).map(([c, v]) => <li key={c}><button aria-pressed={col === c} onClick={() => { setCol(col === c ? null : c); setView('changed'); setShown(PAGE); }}><span>{c}</span><i><b style={{ width: `${v / byCol[0][1] * 100}%` }}/></i><em>{n(v)}</em></button></li>)}</ul></div>}
   {shownView === 'changed' ? <ol className={`cmp-list v-${shownView}`}>
    {(list as typeof d.changed).slice(0, shown).map(x => <li key={x.key}><code>{x.key}</code><div>{x.changes.map(c => { const dlt = fmtDelta(c.before, c.after); return <span key={c.column} className={`cmp-chg${col === c.column ? ' is-col' : ''}`}><b>{c.column}</b><s>{c.before || '∅'}</s><span aria-hidden="true">→</span><ins>{c.after || '∅'}</ins>{dlt && <small>{dlt}</small>}</span>; })}</div></li>)}
   </ol> : list.length > 0 && <div className={`cmp-list cmp-table v-${shownView}`} role="region" tabIndex={0} aria-label={shownView === 'added' ? t('Filas que entraron', 'Rows that came in') : t('Filas que salieron', 'Rows that went out')}><table>
    <thead><tr>{rowHeaders.map((h, j) => <th key={j} scope="col" className={j === keyIdx(rowHeaders) && useKey ? 'is-key' : ''}>{h}</th>)}</tr></thead>
    <tbody>{(list as string[][]).slice(0, shown).map((r, i) => <tr key={i}>{rowHeaders.map((_, j) => <td key={j} className={j === keyIdx(rowHeaders) && useKey ? 'is-key' : ''}>{r[j]}</td>)}</tr>)}</tbody>
   </table></div>}
   {!list.length && <p className="cmp-hint">{shownView === 'changed' ? t('Ninguna fila cambió.', 'No row changed.') : shownView === 'added' ? t('No hay filas nuevas.', 'No new rows.') : t('No falta ninguna fila.', 'No rows are missing.')}</p>}
   <div className="cmp-foot">{list.length > shown && <button onClick={() => setShown(s => s + PAGE)}>{t(`Ver ${Math.min(PAGE, list.length - shown)} más de ${n(list.length - shown)}`, `Show ${Math.min(PAGE, list.length - shown)} more of ${n(list.length - shown)}`)}</button>}
    <button className="dw-primary" onClick={download}>{t('Descargar diferencias (CSV)', 'Download differences (CSV)')}</button></div>
  </>}
 </section>;
}
