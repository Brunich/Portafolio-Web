import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { exportCsv, guessHeader, parseCsv, tableAt } from './csv';
import { fileHint } from './quality';
import { readTable, TABLE_ACCEPT } from './read-file';
import type { CsvData } from './csv';
import type { Severity } from './quality';
import { SAMPLES } from './samples';
import CsvMindMap from './CsvMindMap';
import Found from './CsvFound';
import { personal } from './personal';
import CsvCharts from './CsvCharts';
import type { Table } from './CsvCharts';
import CsvCompare from './CsvCompare';
import CsvSql from './CsvSql';
import CsvProfile from './CsvProfile';
import CsvRules from './CsvRules';
import CsvLog from './CsvLog';
import CsvGrid from './CsvGrid';
import { analyze, autoFix } from './csv-engine';
import type { Analysis, Found as Issue } from './csv-engine';
import { baseState, changedCells, logRows, logText, materialize } from './csv-log';
import type { Draft, Op } from './csv-log';
import type { Rule } from './csv-rules';
import { dropRecipe, findRecipe, saveRecipe } from './csv-recipe';
import type { Recipe } from './csv-recipe';
import './data-workbench.css';

// Límite medido (ver informe): 20 MB ≈ 200 000 filas de 12 columnas. Arriba de WARN filas
// la revisión corre aparte pero tarda varios segundos, y SQL y gráficas también.
const LIMIT = 20 * 1024 * 1024, WARN = 150000;
// Hasta aquí la revisión cabe en un cuadro de animación; arriba se manda al Web Worker.
const SYNC_CELLS = 120000;

const store = () => { try { return window.localStorage; } catch { return null; } };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const clock = () => new Date().toTimeString().slice(0, 8);
const stampAll = (drafts: Draft[], prev: Op[]): Op[] => { let n = prev.reduce((m, o) => Math.max(m, o.n), 0); const at = clock(); return drafts.map(d => ({ ...d, n: ++n, at, on: true })); };
// Texto de búsqueda por fila, calculado una vez: las filas no cambiadas conservan su arreglo y su caché.
const hays = new WeakMap<string[], string>();
const hay = (r: string[]) => { let h = hays.get(r); if (h === undefined) { h = r.join('\u0001').toLowerCase(); hays.set(r, h); } return h; };
const sigOf = (ops: Op[], rules: Rule[]) => ops.map(o => `${o.n}${o.on ? '+' : '-'}`).join(',') + '|' + JSON.stringify(rules);
function save(name: string, parts: BlobPart[], type: string) {
 const url = URL.createObjectURL(new Blob(parts, { type }));
 const a = document.createElement('a'); a.href = url; a.download = name; a.click();
 setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function DataWorkbench({ lang }: { lang: 'es' | 'en' }) {
 const es = lang === 'es', L = es ? 0 : 1;
 const t = (a: string, b: string) => es ? a : b;
 const loc = es ? 'es-MX' : 'en-US', fmt = (n: number) => n.toLocaleString(loc);
 // El ejemplo también respeta la receta guardada: así se ve aplicada al volver a la página.
 const [boot] = useState(() => { const data = parseCsv(SAMPLES[0].csv), r = findRecipe(store(), data.headers); return { data, recipe: r, ops: r?.fixes.length ? stampAll(autoFix(data.headers, baseState(data.rows), r.fixes, 'recipe', fileHint(data.headers, data.rows, data.sep)).drafts, []) : [] }; });
 const [original, setOriginal] = useState<CsvData>(boot.data);
 const [ops, setOps] = useState<Op[]>(boot.ops);
 const [rules, setRules] = useState<Rule[]>(boot.recipe?.rules ?? []);
 const [recipe, setRecipe] = useState<Recipe | null>(boot.recipe);
 const [applied, setApplied] = useState(!!boot.recipe);
 const [source, setSource] = useState<string>(SAMPLES[0].id);
 const [fileName, setFileName] = useState(SAMPLES[0].file);
 const [hover, setHover] = useState<number | null>(null);
 const [focusIssue, setFocusIssue] = useState<string | null>(null);
 const [dragging, setDragging] = useState(false);
 const [error, setError] = useState('');
 const [note, setNote] = useState('');
 const [busy, setBusy] = useState('');
 const [book, setBook] = useState<{ file: File; sheets: string[]; sheet: string } | null>(null);
 const [head, setHead] = useState<{ grid: string[][]; sep?: string; at: number; auto: number; name: string } | null>(null);
 const [query, setQuery] = useState('');
 const [version, setVersion] = useState(0);
 const [profileOpen, setProfileOpen] = useState(false);
 const [remote, setRemote] = useState<{ sig: string; analysis: Analysis } | null>(null);
 const [working, setWorking] = useState(false);
 const [timing, setTiming] = useState<{ read?: number; first?: number } | null>(null);
 const upload = useRef<HTMLInputElement>(null);
 const tableTop = useRef<HTMLDivElement>(null);
 const [tab, setTab] = useState<'clean' | 'cols' | 'chart' | 'sql' | 'compare'>('clean');
 const [chartFrom, setChartFrom] = useState<Table | null>(null);
 const headers = original.headers, base = original.rows;
 const big = base.length * Math.max(1, headers.length) > SYNC_CELLS;
 // Pista de números y línea real de cada fila: se fijan al abrir el archivo, no tras cada corrección.
 const num = useMemo(() => fileHint(headers, base, original.sep), [headers, base, original.sep]);
 const line0 = (original.head ?? 0) + 2;

 const state = useMemo(() => materialize(base, ops), [base, ops]);
 const rows = state.rows;
 const day = useMemo(today, []);
 const sync = useMemo(() => big ? null : analyze(headers, state, rules, day, num, line0), [big, headers, state, rules, day, num, line0]);

 // Web Worker para archivos grandes: recibe el original una vez y luego sólo bitácora y reglas.
 const worker = useRef<Worker | null>(null), seq = useRef(0), opsRef = useRef(ops), rulesRef = useRef(rules), loadedAt = useRef(0);
 opsRef.current = ops; rulesRef.current = rules;
 const stamp = stampAll;
 const post = useCallback((fix?: string[] | true) => {
  const w = worker.current; if (!w) return;
  const id = ++seq.current; setWorking(true);
  w.onmessage = (e: MessageEvent<{ seq: number; drafts?: Draft[]; analysis?: Analysis; error?: string }>) => {
   const m = e.data; if (m.seq !== seq.current) return;
   setWorking(false);
   if (m.error || !m.analysis) { setError(t('La revisión falló en este archivo. ', 'The review failed on this file. ') + (m.error ?? '')); return; }
   let next = opsRef.current;
   if (m.drafts?.length) { next = [...next, ...stamp(m.drafts, next)]; setOps(next); }
   setRemote({ sig: sigOf(next, rulesRef.current), analysis: m.analysis });
   if (loadedAt.current) { setTiming(x => ({ ...x, first: Math.round(performance.now() - loadedAt.current) })); loadedAt.current = 0; }
  };
  w.postMessage({ t: 'run', seq: id, ops: opsRef.current, rules: rulesRef.current, today: day, fix });
 }, [day]);
 useEffect(() => () => worker.current?.terminate(), []);
 const sig = sigOf(ops, rules);
 useEffect(() => { if (big && worker.current && remote?.sig !== sig && !working) post(); }, [big, sig, remote, working, post]);

 const analysis = big ? (remote?.analysis ?? null) : sync;
 const stale = big && (remote?.sig !== sig || working);
 const issues = analysis?.issues ?? [];
 const cols = analysis?.cols ?? [];
 const whole = useMemo<Table>(() => ({ headers, rows, name: fileName, num }), [headers, rows, fileName, num]);
 const flagged = useMemo(() => {
  const m = new Map<string, Severity>();
  if (stale) return m; // las celdas marcadas son del análisis anterior: no se pintan sobre filas que ya cambiaron
  issues.filter(i => !focusIssue || i.id === focusIssue).forEach(i => i.cells.forEach(([r, c]) => { const k = `${r},${c}`; if (!m.has(k)) m.set(k, i.severity); }));
  return m;
 }, [issues, focusIssue, stale]);
 const changed = useMemo(() => changedCells(ops), [ops]);
 const blanks = cols.reduce((n, c) => n + c.blanks, 0);
 const filled = rows.length * headers.length && cols.length ? Math.round((1 - blanks / (rows.length * headers.length)) * 1000) / 10 : 0;
 const sample = SAMPLES.find(s => s.id === source);
 const q = useDeferredValue(query);
 const listed = useMemo(() => {
  const needle = q.trim().toLowerCase();
  const focusRows = focusIssue && !stale ? new Set(issues.find(i => i.id === focusIssue)?.cells.map(([r]) => r)) : null;
  const out: number[] = [];
  for (let i = 0; i < rows.length; i++) {
   if (focusRows && !focusRows.has(i)) continue;
   if (needle && !hay(rows[i]).includes(needle)) continue;
   out.push(i);
  }
  return out;
 }, [rows, q, focusIssue, issues, stale]);
 const failing = useMemo(() => Object.fromEntries(issues.filter(i => i.own).map(i => [i.id.slice(4), i.rows?.length ?? i.cells.length])), [issues]);
 const real = issues.filter(i => i.severity !== 'info');

 const load = (data: CsvData, id: string, name: string) => {
  const found = findRecipe(store(), data.headers);
  const isBig = data.rows.length * Math.max(1, data.headers.length) > SYNC_CELLS;
  const hint = fileHint(data.headers, data.rows, data.sep);
  let first: Op[] = [];
  if (found && found.fixes.length && !isBig) first = stamp(autoFix(data.headers, baseState(data.rows), found.fixes, 'recipe', hint).drafts, []);
  setOriginal(data); setOps(first); setRules(found?.rules ?? []); setRecipe(found); setApplied(!!found);
  setSource(id); setFileName(name); setFocusIssue(null); setQuery(''); setChartFrom(null); setError(''); setNote(''); setBook(null); setHead(null); setVersion(v => v + 1);
  setRemote(null); setWorking(false); seq.current++;
  if (isBig) {
   worker.current ??= new Worker(new URL('./csv-worker.ts', import.meta.url), { type: 'module' });
   worker.current.postMessage({ t: 'load', headers: data.headers, base: data.rows, hint, line0: (data.head ?? 0) + 2 });
   opsRef.current = []; rulesRef.current = found?.rules ?? []; loadedAt.current = performance.now();
   post(found?.fixes.length ? found.fixes : undefined);
  }
 };
 const apply = (issue: Issue) => {
  if (!issue.plan || stale) return;
  setOps(o => [...o, ...stamp([{ key: issue.key, from: 'auto', title: issue.title, text: issue.fixDone ?? issue.title, edits: issue.plan!.edits, drops: issue.plan!.drops }], o)]);
  setFocusIssue(null);
 };
 const applyAll = () => {
  if (stale) return;
  if (big) post(true);
  else setOps(o => [...o, ...stamp(autoFix(headers, state, true, 'auto', num).drafts, o)]);
  setFocusIssue(null);
 };
 const toggle = (n: number) => setOps(o => o.map(x => x.n === n ? { ...x, on: !x.on } : x));
 function describeError(err: unknown) {
  const [kind, row, expected, actual] = (err instanceof Error ? err.message : 'READ').split(':');
  if (kind === 'ROW_WIDTH') return t(`La fila ${row} tiene ${actual} columnas y el encabezado ${expected}. Revisa separadores y comillas.`, `Row ${row} has ${actual} columns and the header ${expected}. Check delimiters and quotes.`);
  if (kind === 'EMPTY') return t('El archivo está vacío.', 'The file is empty.');
  if (kind === 'BINARY') return t('Este archivo no es texto ni una hoja de Excel: trae bytes binarios (¿una imagen o un PDF con otro nombre?). Guárdalo como CSV UTF-8 o .xlsx.', 'This file is neither text nor an Excel sheet: it has binary bytes (an image or PDF renamed?). Save it as UTF-8 CSV or .xlsx.');
  if (kind === 'SIZE') return t('El archivo supera 20 MB (unas 200 000 filas). Pártelo por mes o por línea.', 'The file exceeds 20 MB (about 200,000 rows). Split it by month or line.');
  if (kind === 'TYPE') return t('Elige un CSV, TSV o Excel (.xlsx, .xls).', 'Choose a CSV, TSV or Excel file (.xlsx, .xls).');
  if (kind === 'UNCLOSED_QUOTE' || kind === 'INVALID_QUOTE') return t(`Comillas inválidas en la fila ${row}.`, `Invalid quotes in row ${row}.`);
  return t('No se pudo leer el archivo. Si es de Excel, prueba guardarlo como .xlsx.', 'Could not read the file. If it comes from Excel, try saving it as .xlsx.');
 }
 async function loadFile(file: File, sheet?: string) {
  try {
   if (file.size > LIMIT) throw new Error('SIZE');
   // Aviso antes de leer: un archivo de varios MB tarda y no debe parecer congelado.
   const mb = file.size / 1048576;
   setBusy(t(`Leyendo ${file.name}${mb >= 1 ? ` (${mb.toFixed(1)} MB)` : ''}…`, `Reading ${file.name}${mb >= 1 ? ` (${mb.toFixed(1)} MB)` : ''}…`));
   await new Promise(r => setTimeout(r, 40));
   const t0 = performance.now();
   const read = await readTable(file, sheet);
   // Reportes con título arriba: se busca la fila de encabezados real y se dice cuál se tomó.
   const at = read.grid ? guessHeader(read.grid) : 0;
   const data = read.grid && at !== read.head ? tableAt(read.grid, at, read.sep) : read;
   load(data, 'file', file.name);
   setTiming({ read: Math.round(performance.now() - t0) });
   if (read.sheets && read.sheets.length > 1 && read.sheet) setBook({ file, sheets: read.sheets, sheet: read.sheet });
   if (read.grid && (at > 0 || data.headers.some(h => /^Column \d+$/.test(h)))) setHead({ grid: read.grid, sep: read.sep, at, auto: at, name: file.name });
   const f = at > 0 ? null : data.fixes;
   const n = (k: number, one: string, many: string) => k ? `${k} ${k === 1 ? one : many}` : '';
   if (f && (f.short || f.long || f.blank)) setNote(t(
    `Lo abrí ajustando: ${[n(f.blank, 'línea vacía saltada', 'líneas vacías saltadas'), n(f.short, 'fila corta completada', 'filas cortas completadas'), n(f.long, 'fila con datos de más (nueva columna)', 'filas con datos de más (nueva columna)')].filter(Boolean).join(', ')}. No se perdió ningún dato.`,
    `Opened with adjustments: ${[n(f.blank, 'blank line skipped', 'blank lines skipped'), n(f.short, 'short row padded', 'short rows padded'), n(f.long, 'row with extra data (new column)', 'rows with extra data (new column)')].filter(Boolean).join(', ')}. No data was lost.`));
  } catch (err) { setError(describeError(err)); } finally { setBusy(''); }
 }
 // Cambiar a mano la fila de encabezados: se rearma la tabla desde lo leído, sin volver a abrir el archivo.
 const reHead = (at: number) => {
  if (!head) return;
  const keep = { head, book };
  load(tableAt(head.grid, at, head.sep), 'file', head.name);
  setHead({ ...keep.head, at }); setBook(keep.book);
 };
 const stem = fileName.replace(/\.\w+$/, '');
 const filtered = !!(focusIssue || query.trim());
 const downloadView = () => {
  const source = t('Fila original', 'Source row');
  let label = source;
  for (let n = 2; headers.includes(label); n++) label = source + ' (' + n + ')';
  const data = listed.map(r => [String(state.ids[r] + line0), ...rows[r]]);
  save(stem + (es ? '_seleccion.csv' : '_selection.csv'), ['\ufeff', exportCsv([label, ...headers], data)], 'text/csv;charset=utf-8');
 };
 const downloadCsv = () => save(`${stem}_limpio.csv`, ['\ufeff', exportCsv(headers, rows)], 'text/csv;charset=utf-8');
 const logCsv = () => { const lr = logRows(ops, headers, base, es, line0); save(`${stem}_bitacora.csv`, ['\ufeff', exportCsv(lr[0], lr.slice(1))], 'text/csv;charset=utf-8'); };
 const logTxt = () => save(`${stem}_bitacora.txt`, [logText(ops, headers, fileName, es, real.filter(i => !i.plan).map(i => `${i.title[L]} (${fmt(i.rows?.length ?? i.cells.length)})`), line0)], 'text/plain;charset=utf-8');
 const onSave = (name: string, withFixes: boolean) => {
  const keys = withFixes ? [...new Set(ops.filter(o => o.on).map(o => o.key))] : [];
  const r: Recipe = { name, columns: headers, rules, fixes: keys, saved: day };
  const ok = saveRecipe(store(), r);
  if (ok) { setRecipe(r); setApplied(false); }
  return ok;
 };

 return <div className={`dw-workbench${dragging ? ' dw-dragging' : ''}`} aria-label={t('Analizador de CSV', 'CSV analyzer')}
  onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={e => { if (e.currentTarget === e.target) setDragging(false); }}
  onDrop={e => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files?.[0]; if (f) void loadFile(f); }}>
  {dragging && <div className="dw-dropveil" aria-hidden="true">{t('Suelta tu CSV aquí', 'Drop your CSV here')}</div>}

  <header className="dw-top">
   <div className="dw-file"><span className="dw-fileicon" aria-hidden="true">CSV</span><div><strong>{fileName}</strong><small>{sample ? <>{t('Ejemplo con datos inventados', 'Sample with made-up data')} · {sample.context[L]} · <a href={`mailto:${personal.email}?subject=${encodeURIComponent(t('CSV para revisar', 'CSV to review'))}`}>{t('enviar un archivo real', 'send a real file')}</a></> : t('Tu archivo · se procesa sólo en este navegador', 'Your file · processed only in this browser')}</small></div></div>
   <div className="dw-sources">
    {SAMPLES.map(s => <button key={s.id} aria-pressed={source === s.id} onClick={() => load(parseCsv(s.csv), s.id, s.file)}>{s.title[L]}</button>)}
    <input ref={upload} type="file" accept={TABLE_ACCEPT} hidden onChange={e => { const f = e.target.files?.[0]; if (f) void loadFile(f); e.target.value = ''; }}/>
    <button className="dw-primary" onClick={() => upload.current?.click()}>{t('Subir el tuyo', 'Upload yours')} <span aria-hidden="true">↑</span></button>
   </div>
  </header>
  {busy && <p className="dw-note dw-busy" role="status"><i aria-hidden="true"/>{busy}</p>}
  {book && <div className="dw-sheet"><label>{t('Hoja de Excel', 'Excel sheet')}<select value={book.sheet} onChange={e => void loadFile(book.file, e.target.value)}>{book.sheets.map(n => <option key={n}>{n}</option>)}</select></label><small>{t(`Este libro tiene ${book.sheets.length} hojas; abrí «${book.sheet}».`, `This workbook has ${book.sheets.length} sheets; I opened “${book.sheet}”.`)}</small></div>}
  {head && <div className="dw-sheet dw-head">
   <label>{t('Fila de encabezados', 'Header row')}<select value={head.at} onChange={e => reHead(Number(e.target.value))}>
    {head.grid.slice(0, 30).map((r, i) => r.some(v => v.trim()) && <option key={i} value={i}>{t('Fila', 'Row')} {i + 1} · {r.filter(v => v.trim()).slice(0, 4).join(', ').slice(0, 48)}</option>)}
   </select></label>
   <small role="status">{head.at > 0
    ? t(`Encabezados en la fila ${head.at + 1}; se ignoraron ${head.at} ${head.at === 1 ? 'fila' : 'filas'} de título${head.at === head.auto ? '' : ' (elegida a mano)'}.`, `Headers on row ${head.at + 1}; ${head.at} title ${head.at === 1 ? 'row' : 'rows'} ignored${head.at === head.auto ? '' : ' (chosen by hand)'}.`)
    : head.auto > 0 ? t(`Encabezados en la fila 1 (elegida a mano); se habían detectado en la fila ${head.auto + 1}.`, `Headers on row 1 (chosen by hand); they had been detected on row ${head.auto + 1}.`)
    : t('Hay columnas sin nombre: si los encabezados están más abajo, elige su fila.', 'Some columns have no name: if the headers are further down, pick their row.')}</small>
  </div>}
  {note && <p className="dw-note" role="status">{note}</p>}
  {error && <p className="dw-error" role="alert">{error} {t('Se conserva el análisis anterior.', 'The previous analysis is kept.')}</p>}
  {big && <p className="wb-big" role="status">{working ? <><i aria-hidden="true"/>{t(`Revisando ${fmt(rows.length)} filas en segundo plano.`, `Reviewing ${fmt(rows.length)} rows in the background.`)}</>
   : <>{t(`Archivo grande: ${fmt(base.length)} filas.`, `Large file: ${fmt(base.length)} rows.`)}{timing?.read !== undefined && t(` Leído en ${(timing.read / 1000).toFixed(1)} s`, ` Read in ${(timing.read / 1000).toFixed(1)} s`)}{analysis && t(`, revisado en ${(analysis.ms / 1000).toFixed(1)} s aparte.`, `, reviewed in ${(analysis.ms / 1000).toFixed(1)} s off the main thread.`)}{base.length > WARN && t(' Arriba de 150 000 filas, correcciones, SQL y gráficas tardan varios segundos.', ' Above 150,000 rows, fixes, SQL and charts take several seconds.')}</>}</p>}

  <dl className="dw-kpis">
   <div><dt>{t('Filas', 'Rows')}</dt><dd>{fmt(rows.length)}</dd></div>
   <div><dt>{t('Columnas', 'Columns')}</dt><dd>{headers.length}</dd></div>
   <div><dt>{t('Celdas con dato', 'Filled cells')}</dt><dd>{filled}<small>%</small></dd></div>
   <div className={real.length ? 'dw-kpi-warn' : 'dw-kpi-ok'}><dt>{t('Problemas', 'Issues')}</dt><dd>{analysis ? real.length : '…'}</dd></div>
  </dl>

  <div className="dw-tabs" role="tablist" aria-label={t('Qué hacer con el archivo', 'What to do with the file')}>
   {([['clean', t('Revisar y limpiar', 'Review & clean')], ['cols', t('Columnas', 'Columns')], ['chart', t('Graficar', 'Chart')], ['sql', t('Preguntar con SQL', 'Ask with SQL')], ['compare', t('Comparar', 'Compare')]] as const).map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}</button>)}
  </div>
  {tab === 'chart' && <CsvCharts key={`${version}:${chartFrom ? 'sql' : 'all'}`} lang={lang} table={chartFrom ?? whole} onBack={chartFrom ? () => setChartFrom(null) : undefined}/>}
  {tab === 'compare' && <CsvCompare key={version} lang={lang} table={whole}/>}
  {tab === 'sql' && <CsvSql key={version} lang={lang} table={whole} onChart={r => { setChartFrom(r); setTab('chart'); }}/>}
  {tab === 'cols' && <div className="dw-colsview">
   <section className="dw-structure" aria-label={t('Cómo está organizado', 'How it is organized')}>
    <h3>{t('Cómo está organizado', 'How it is organized')}</h3>
    <CsvMindMap lang={lang} file={fileName} rows={rows.length} columns={cols} hover={hover} onHover={setHover} runKey={`${version}`}/>
   </section>
   <CsvProfile lang={lang} cols={cols} rows={rows.length} open onToggle={() => {}} hover={hover} onHover={setHover}/>
  </div>}
  {tab === 'clean' && <div className="dw-clean">
   {cols.length > 0 && <CsvProfile lang={lang} cols={cols} rows={rows.length} open={profileOpen} onToggle={setProfileOpen} hover={hover} onHover={setHover}/>}
   <div className="dw-found-wrap"><Found lang={lang} issues={issues} rows={rows.length} done={ops} focus={focusIssue} runKey={`${version}`} busy={stale}
    onFix={apply} onFixAll={applyAll} onReset={() => setOps(o => o.map(x => ({ ...x, on: false })))} onUndo={toggle}
    onShow={id => { setFocusIssue(id); tableTop.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}/></div>
   <CsvRules key={version} lang={lang} headers={headers} cols={cols} rules={rules} failing={failing} onRules={setRules}
    fixes={new Set(ops.filter(o => o.on).map(o => o.key)).size} recipe={recipe} applied={applied} fileName={fileName}
    onSave={onSave} onForget={() => { dropRecipe(store(), headers); setRecipe(null); setApplied(false); }}/>
   <div className="dw-tabletools" ref={tableTop}>
    <label className="dw-search"><span className="dw-visually-hidden">{t('Buscar en la tabla', 'Search the table')}</span><input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t('Buscar en la tabla…', 'Search the table…')}/></label>
    {filtered && <button onClick={() => { setFocusIssue(null); setQuery(''); }}>{t('Ver todas las filas', 'Show all rows')} ✕</button>}
   </div>
   <CsvGrid lang={lang} headers={headers} rows={rows} ids={state.ids} listed={listed} flagged={flagged} changed={changed} hover={hover} onHover={setHover} resetKey={`${version}:${q}:${focusIssue}`} line0={line0}/>
   <div className="dw-footer">
    <span className="dw-pager">{listed.length ? (listed.length === rows.length ? t(`${fmt(rows.length)} filas · # = línea original`, `${fmt(rows.length)} rows · # = source line`) : t(`${fmt(listed.length)} de ${fmt(rows.length)} filas`, `${fmt(listed.length)} of ${fmt(rows.length)} rows`)) : t('Ninguna fila coincide', 'No rows match')}{changed.size > 0 && <small className="wb-legend"><i aria-hidden="true"/>{t(`${fmt(changed.size)} celdas cambiadas`, `${fmt(changed.size)} changed cells`)}</small>}</span>
    <div className="dw-export-actions">
     {filtered && <button className="dw-primary" onClick={downloadView} disabled={!listed.length || stale || query !== q}>{t('Descargar selección', 'Download selection')} <span aria-hidden="true">↓</span></button>}
     <button className={filtered ? '' : 'dw-primary'} onClick={downloadCsv}>{t('Descargar CSV completo', 'Download full CSV')} <span aria-hidden="true">↓</span></button>
    </div>
   </div>
   {filtered && <p className="dw-note">{t('La selección incluye las filas filtradas y su número original. El CSV completo conserva todas las filas de la tabla actual.', 'The selection includes matching rows and their original row numbers. The full CSV contains every row in the current table.')}</p>}
   <CsvLog lang={lang} ops={ops} headers={headers} onToggle={toggle} onCsv={logCsv} onText={logTxt} line0={line0}/>
  </div>}
 </div>;
}
