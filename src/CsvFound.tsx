import { useState } from 'react';
import type { Found as Issue } from './csv-engine';
import { touchedRows } from './csv-log';
import type { Op } from './csv-log';

// Revisión como gráfica: un medidor con las filas limpias y una barra por problema.
// Lo que se arregla con un clic se encoge; lo que requiere criterio (y las reglas propias) se queda.
const rowsOf = (i: Issue) => new Set(i.rows ?? i.cells.map(([r]) => r)).size || 1;
const kindOf = (i: Issue) => i.plan ? 'fix' : i.severity === 'info' ? 'info' : 'rule';

type Props = { lang: 'es' | 'en'; issues: Issue[]; rows: number; done: Op[]; focus: string | null; runKey: string; busy: boolean;
 onFix: (i: Issue) => void; onFixAll: () => void; onReset: () => void; onUndo: (n: number) => void; onShow: (id: string) => void };

export default function Found({ lang, issues, rows, done, focus, runKey, busy, onFix, onFixAll, onReset, onUndo, onShow }: Props) {
 const es = lang === 'es', L = es ? 0 : 1, t = (a: string, b: string) => es ? a : b;
 const [open, setOpen] = useState<string | null>(null);
 const real = issues.filter(i => i.severity !== 'info');
 const fixable = issues.filter(i => i.plan);
 const review = real.length - fixable.filter(i => i.severity !== 'info').length;
 const dirty = new Set(real.flatMap(i => i.rows ?? i.cells.map(([r]) => r)));
 const clean = rows ? (rows - dirty.size) / rows : 1;
 const active = done.filter(d => d.on);
 const max = Math.max(1, ...issues.map(rowsOf), ...active.map(touchedRows));
 const tone = !real.length ? 'ok' : real.every(i => !i.plan) ? 'rule' : 'fix';
 const loc = es ? 'es-MX' : 'en-US';

 return <section className="cf" aria-label={t('Revisión', 'Review')} key={runKey}>
  <header className="cf-head">
   <div><h3>{t('Revisión', 'Review')}</h3>
    <p className="cf-chips">{!real.length ? <span className="cf-chip ok">{t('Listo para usar', 'Ready to use')}</span> : <>
     {fixable.length > 0 && <span className="cf-chip fix">{t(`${fixable.length} con arreglo automático`, `${fixable.length} auto-fixable`)}</span>}
     {review > 0 && <span className="cf-chip rule">{t(`${review} por revisar`, `${review} to review`)}</span>}</>}</p></div>
   <div className="cf-actions">
    {active.length > 0 && <button onClick={onReset} disabled={busy}>{t('Volver al original', 'Back to original')}</button>}
    {fixable.length > 0 && <button className="dw-primary" onClick={onFixAll} disabled={busy}>{t(`Arreglar lo automático (${fixable.length})`, `Fix the automatic ones (${fixable.length})`)}</button>}
   </div>
  </header>
  <div className="cf-body">
   <div className={`cf-gauge tone-${tone}`}>
    <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" className="cf-track"/><circle cx="60" cy="60" r="50" className="cf-arc" pathLength={100} style={{ strokeDashoffset: 100 - clean * 100 }}/></svg>
    <div className="cf-score"><b>{real.length}</b><small>{real.length === 1 ? t('problema', 'issue') : t('problemas', 'issues')}</small></div>
    <p>{t(`${Math.round(clean * 100)} % de las filas sin problemas`, `${Math.round(clean * 100)}% of rows without issues`)}</p>
   </div>
   <ol className="cf-bars">
    {issues.map((i, n) => {
     const isOpen = open === i.id;
     return <li key={i.id} className={`cf-row k-${kindOf(i)}${i.own ? ' is-own' : ''}${isOpen ? ' is-open' : ''}${focus === i.id ? ' is-focus' : ''}`} style={{ ['--w' as string]: `${rowsOf(i) / max * 100}%`, ['--i' as string]: n }}>
      <button className="cf-label" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : i.id)}><span>{i.title[L]}</span><i aria-hidden="true">▾</i></button>
      <span className="cf-bar" aria-hidden="true"><i/></span>
      <span className="cf-n" title={t('filas', 'rows')}>{rowsOf(i).toLocaleString(loc)}</span>
      <span className="cf-act">{i.plan && <button className="cf-fix" disabled={busy} onClick={() => onFix(i)}>{i.fixLabel?.[L] ?? t('Arreglar', 'Fix')}</button>}</span>
      {isOpen && <div className="cf-detail"><p>{i.detail[L]}</p>{i.example && <code>{i.example}</code>}
       <button className="dw-link" onClick={() => onShow(i.id)}>{t('Ver en la tabla', 'Show in table')} ↓</button></div>}
     </li>;
    })}
    {active.map(d => <li key={`d${d.n}`} className="cf-row k-fix is-done" style={{ ['--w' as string]: `${touchedRows(d) / max * 100}%` }}>
     <span className="cf-label"><span>{d.title[L]}</span></span>
     <span className="cf-bar" aria-hidden="true"><i/></span>
     <span className="cf-n">0</span>
     <span className="cf-act cf-ok"><span>{d.text[L]}</span><button className="dw-link" onClick={() => onUndo(d.n)} disabled={busy}>{t('Deshacer', 'Undo')}</button></span>
    </li>)}
   </ol>
  </div>
  <p className="cf-legend"><span><i className="fix"/>{t('se corrige con un clic', 'one-click fix')}</span><span><i className="rule"/>{t('requiere criterio', 'needs judgment')}</span><span><i className="info"/>{t('aviso', 'note')}</span><span>{t('# = filas', '# = rows')}</span></p>
 </section>;
}
