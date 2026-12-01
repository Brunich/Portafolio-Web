import type { Col } from './csv-engine';

// Perfil por columna, como lo primero que mira un analista: qué tipo es, cuánto falta, cuántos
// valores distintos, de dónde a dónde va y cómo se reparte. Una fila por columna, sin adornos.
type Props = { lang: 'es' | 'en'; cols: Col[]; rows: number; open: boolean; onToggle: (open: boolean) => void; hover: number | null; onHover: (i: number | null) => void };

function Spark({ c }: { c: Col }) {
 if (!c.bins.length) return null;
 const top = Math.max(1, ...c.bins), w = 120 / c.bins.length;
 return <svg className="pf-spark" viewBox="0 0 120 24" preserveAspectRatio="none" aria-hidden="true">
  {c.bins.map((b, i) => <rect key={i} x={i * w + 0.5} y={24 - b / top * 23} width={Math.max(1, w - 1)} height={b / top * 23}/>)}
 </svg>;
}

export default function CsvProfile({ lang, cols, rows, open, onToggle, hover, onHover }: Props) {
 const es = lang === 'es', t = (a: string, b: string) => es ? a : b;
 const loc = es ? 'es-MX' : 'en-US', n = (x: number) => x.toLocaleString(loc, { maximumFractionDigits: 2 });
 const kind = { number: t('número', 'number'), date: t('fecha', 'date'), category: t('categoría', 'category'), text: t('texto', 'text') };
 const count = (k: Col['kind']) => cols.filter(c => c.kind === k).length;
 const summary = (['number', 'date', 'category', 'text'] as const).filter(k => count(k)).map(k => `${count(k)} ${kind[k]}`).join(' · ');
 const range = (c: Col) => c.kind === 'number' && c.min !== undefined ? `${n(c.min)} – ${n(c.max!)}` : c.kind === 'date' && c.from ? `${c.from} – ${c.to}` : '';
 // Cómo se leyeron los números cuando no es la forma de siempre: que nadie se entere por un total raro.
 const names = (l: Col[]) => l.map(c => `«${c.name}»`).join(', ');
 const eu = cols.filter(c => c.kind === 'number' && c.num?.style === 'eu' && c.num.seps > 0 && !c.num.doubt), doubt = cols.filter(c => c.kind === 'number' && c.num?.doubt), mixed = cols.filter(c => c.num?.mixed);
 const notes = [
  eu.length ? t(`Separador de miles «.» y decimal «,» detectado en ${names(eu)}.`, `Thousands “.” and decimal “,” detected in ${names(eu)}.`) : '',
  ...doubt.map(c => t(`En «${c.name}», «${c.num!.ambEx}» puede ser miles o decimal: se leyó con decimal «${c.num!.style === 'eu' ? ',' : '.'}». Revísalo.`, `In “${c.name}”, “${c.num!.ambEx}” may be thousands or decimal: read with decimal “${c.num!.style === 'eu' ? ',' : '.'}”. Check it.`)),
  mixed.length ? t(`Números en dos formatos (1.234,5 y 1,234.5) en ${names(mixed)}.`, `Numbers in two formats (1.234,5 and 1,234.5) in ${names(mixed)}.`) : '',
 ].filter(Boolean);
 return <details className="pf" open={open} onToggle={e => onToggle((e.currentTarget as HTMLDetailsElement).open)}>
  <summary><span className="pf-title">{t('Perfil', 'Profile')}</span><span className="pf-sum">{cols.length} {t('columnas', 'columns')} · {summary}{notes.length > 0 && <> · {t('cómo se leyeron los números', 'how numbers were read')}</>}</span></summary>
  {notes.length > 0 && <ul className="pf-notes">{notes.map(x => <li key={x}>{x}</li>)}</ul>}
  <div className="pf-wrap" role="region" aria-label={t('Perfil por columna', 'Column profile')} tabIndex={0}>
   <table className="pf-table">
    <thead><tr><th scope="col">{t('Columna', 'Column')}</th><th scope="col">{t('Tipo', 'Type')}</th><th scope="col" className="pf-num">{t('Vacíos', 'Blank')}</th><th scope="col" className="pf-num">{t('Únicos', 'Unique')}</th><th scope="col">{t('Rango', 'Range')}</th><th scope="col">{t('Más frecuentes', 'Most frequent')}</th><th scope="col">{t('Reparto', 'Spread')}</th></tr></thead>
    <tbody>{cols.map((c, i) => <tr key={c.name} className={hover === i ? 'is-hot' : ''} onMouseEnter={() => onHover(i)} onMouseLeave={() => onHover(null)}>
     <th scope="row">{c.name}</th>
     <td className="pf-kind">{kind[c.kind]}</td>
     <td className={`pf-num${c.blanks ? ' pf-warn' : ''}`}>{c.blanks ? <>{n(c.blanks)}<small> {Math.round(c.blanks / Math.max(1, rows) * 100)}%</small></> : '0'}</td>
     <td className="pf-num">{n(c.unique)}{c.unique === rows - c.blanks && rows > 1 && <small> {t('todos', 'all')}</small>}</td>
     <td className="pf-range">{range(c) || <span className="pf-dim">—</span>}{c.kind === 'number' && c.median !== undefined && <small>{t('mediana', 'median')} {n(c.median)}</small>}</td>
     <td className="pf-top">{c.top.slice(0, 3).map(([v, k]) => <span key={v}><b>{v}</b> {n(k)}</span>)}</td>
     <td className="pf-dist"><Spark c={c}/>
      {c.clip > 0 && <small title={c.lo !== undefined ? t(`La gráfica va de ${n(c.lo)} a ${n(c.hi!)}`, `The chart spans ${n(c.lo)} to ${n(c.hi!)}`) : undefined}>{n(c.clip)} {t('fuera del rango mostrado (p2–p98)', 'outside the shown range (p2–p98)')}</small>}
      {c.outliers > 0 && c.fences && <small className="pf-warn" title={t(`Fuera de ${n(c.fences[0])} a ${n(c.fences[1])}`, `Outside ${n(c.fences[0])} to ${n(c.fences[1])}`)}>{n(c.outliers)} {c.outliers === 1 ? t('atípico', 'outlier') : t('atípicos', 'outliers')} (IQR × 1.5)</small>}
     </td>
    </tr>)}</tbody>
   </table>
  </div>
 </details>;
}
