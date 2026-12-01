import { useEffect, useRef, useState } from 'react';
import type { Severity } from './quality';

// Tabla virtual: sólo existen en la página las filas que se ven (más un margen), así 100 000 filas
// se recorren con la rueda igual que 20. Altura de fila fija para poder calcular qué toca dibujar.
const ROW = 33, VIEW = 460, EXTRA = 8;

type Props = {
 lang: 'es' | 'en'; headers: string[]; rows: string[][]; ids: number[]; listed: number[];
 flagged: Map<string, Severity>; changed: Map<string, string>; hover: number | null; onHover: (c: number | null) => void; resetKey: string; line0?: number;
};

export default function CsvGrid({ lang, headers, rows, ids, listed, flagged, changed, hover, onHover, resetKey, line0 = 2 }: Props) {
 const t = (a: string, b: string) => lang === 'es' ? a : b;
 const box = useRef<HTMLDivElement>(null);
 const [top, setTop] = useState(0);
 useEffect(() => { if (box.current) box.current.scrollTop = 0; setTop(0); }, [resetKey]);
 const from = Math.max(0, Math.floor(top / ROW) - EXTRA), to = Math.min(listed.length, Math.ceil((top + VIEW) / ROW) + EXTRA);
 const slice = listed.slice(from, to);
 return <div ref={box} className="dw-tablewrap gr" tabIndex={0} role="region" aria-label={t('Datos', 'Data')} onScroll={e => setTop(e.currentTarget.scrollTop)}>
  <table aria-rowcount={listed.length + 1}>
   <thead><tr><th scope="col" className="dw-rownum" title={t('Línea en el archivo original', 'Line in the source file')}>#</th>{headers.map((h, i) => <th key={i} scope="col" className={hover === i ? 'dw-hot' : ''} onMouseEnter={() => onHover(i)} onMouseLeave={() => onHover(null)}>{h}</th>)}</tr></thead>
   <tbody>
    {from > 0 && <tr className="gr-pad" aria-hidden="true" style={{ height: from * ROW }}><td colSpan={headers.length + 1}/></tr>}
    {slice.map((r, k) => { const row = rows[r], id = ids[r]; return <tr key={id} aria-rowindex={from + k + 2}><td className="dw-rownum">{id + line0}</td>{headers.map((_, c) => {
     const v = row[c] ?? '', f = flagged.get(`${r},${c}`), was = changed.get(`${id},${c}`);
     return <td key={c} className={`${hover === c ? 'dw-hot' : ''}${f ? ` flag-${f}` : ''}${was !== undefined ? ' gr-changed' : ''}`} title={was !== undefined ? t(`Antes: «${was}»`, `Before: “${was}”`) : undefined}>{v.trim() ? <span className="dw-cell">{v}</span> : <span className="dw-empty">{t('vacío', 'blank')}</span>}</td>;
    })}</tr>; })}
    {to < listed.length && <tr className="gr-pad" aria-hidden="true" style={{ height: (listed.length - to) * ROW }}><td colSpan={headers.length + 1}/></tr>}
   </tbody>
  </table>
 </div>;
}
