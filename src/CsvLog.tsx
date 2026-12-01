import { useState } from 'react';
import { touchedRows } from './csv-log';
import type { Op } from './csv-log';

// Bitácora: cada corrección con sus celdas antes y después, para deshacer una sola o rehacerla.
type Props = { lang: 'es' | 'en'; ops: Op[]; headers: string[]; onToggle: (n: number) => void; onCsv: () => void; onText: () => void; line0?: number };

export default function CsvLog({ lang, ops, headers, onToggle, onCsv, onText, line0 = 2 }: Props) {
 const es = lang === 'es', L = es ? 0 : 1, t = (a: string, b: string) => es ? a : b;
 const [open, setOpen] = useState<number | null>(null);
 const loc = es ? 'es-MX' : 'en-US';
 const on = ops.filter(o => o.on).length;
 return <details className="lg wb-fold" aria-label={t('Bitácora de cambios', 'Change log')}>
  <summary><span className="wb-fold-title">{t('Bitácora', 'Change log')}</span><span className="wb-fold-sum">{ops.length ? t(`${on} ${on === 1 ? 'cambio aplicado' : 'cambios aplicados'}${ops.length > on ? ` · ${ops.length - on} deshecho${ops.length - on === 1 ? '' : 's'}` : ''}`, `${on} applied${ops.length > on ? ` · ${ops.length - on} undone` : ''}`) : t('sin cambios', 'no changes')}</span></summary>
  <div className="lg-exp"><button onClick={onCsv}>{t('Bitácora CSV', 'Log as CSV')}</button><button onClick={onText}>{t('Bitácora texto', 'Log as text')}</button></div>
  {!ops.length ? <p className="lg-empty">{t('Sin cambios.', 'No changes.')}</p>
   : <ol className="lg-list">{ops.map(op => {
    const shown = open === op.n ? 40 : 3, more = op.edits.length - shown;
    return <li key={op.n} className={op.on ? '' : 'is-off'}>
     <div className="lg-row">
      <span className="lg-n">{op.n}</span>
      <div className="lg-what"><b>{op.text[L]}</b><small>{op.at} · {touchedRows(op).toLocaleString(loc)} {t('filas', 'rows')} · {op.from === 'recipe' ? t('receta', 'recipe') : t('clic', 'click')}{op.on ? '' : ` · ${t('deshecho', 'undone')}`}</small></div>
      <button onClick={() => onToggle(op.n)}>{op.on ? t('Deshacer', 'Undo') : t('Rehacer', 'Redo')}</button>
     </div>
     <ul className="lg-cells">
      {op.edits.slice(0, shown).map(([id, c, b, a]) => <li key={`${id},${c}`}><span className="lg-at">{t('fila', 'row')} {id + line0} · {headers[c]}</span><s>{b || '∅'}</s><span aria-hidden="true">→</span><ins>{a || '∅'}</ins></li>)}
      {op.drops.length > 0 && <li><span className="lg-at">{t('filas quitadas', 'rows removed')}</span><s>{op.drops.slice(0, open === op.n ? 200 : 8).map(id => id + line0).join(', ')}{op.drops.length > (open === op.n ? 200 : 8) ? '…' : ''}</s></li>}
     </ul>
     {(more > 0 || op.drops.length > 8) && <button className="dw-link" onClick={() => setOpen(open === op.n ? null : op.n)}>{open === op.n ? t('ver menos', 'show less') : more > 0 ? t(`ver ${Math.min(more, 37)} más de ${more.toLocaleString(loc)}`, `show ${Math.min(more, 37)} more of ${more.toLocaleString(loc)}`) : t('ver todas', 'show all')}</button>}
    </li>;
   })}</ol>}
 </details>;
}
