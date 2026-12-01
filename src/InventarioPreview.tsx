import { useEffect } from 'react';
import { Barcode } from '@phosphor-icons/react';
import { SAMPLE, eanBits, pname, shopping } from './inventario-logic';
import { loadFonts } from './AppShell';
import './inventario.css';

// Portada de Anaquel: una pantalla de la app. La cámara lee un código, el producto sube uno y lo que falta queda en rojo.
// Lleva su propia paleta (`ax-inventario`): barra oscura, tinta negra y el naranja sólo en la marca.
export default function InventarioPreview({ lang }: { lang: 'es' | 'en' }) {
 const es = lang === 'es', bits = eanBits(SAMPLE[0].code), low = shopping(SAMPLE);
 useEffect(() => { loadFonts('inventario'); }, []);
 // Primero el que se escanea, luego los de abajo del mínimo: es lo que la app pone a la vista.
 const rows = [SAMPLE[0], ...SAMPLE.filter(p => p.stock < p.min)].slice(0, 4);
 return <div className="ivp ax-inventario" aria-hidden="true">
  <div className="ivp-bar"><span className="ivp-logo"><Barcode size={22} weight="bold"/></span><span className="ivp-name"><b>Anaquel</b><small>{es ? 'Inventario con la cámara del celular' : 'Phone-camera inventory'}</small></span></div>
  <div className="ivp-body">
   <div className="ivp-cam">
    <svg viewBox="0 0 95 40" preserveAspectRatio="none">{[...bits].map((b, i) => b === '1' ? <rect key={i} x={i} y="0" width="1" height="40"/> : null)}</svg>
    <i className="ivp-laser"/>
    <em>+1 · {pname(SAMPLE[0], es)}</em>
   </div>
   <div className="ivp-modes"><span className="on">{es ? 'Entra' : 'In'}</span><span>{es ? 'Sale' : 'Out'}</span><span>{es ? 'Contar' : 'Count'}</span></div>
   <div className="ivp-list">
    {rows.map((p, i) => <div key={p.code} className={`${p.stock < p.min ? 'low' : ''}${i === 0 ? ' hit' : ''}`}>
     <span><b>{pname(p, es)}</b><small>{p.loc ?? ''} · {es ? 'mín' : 'min'} {p.min}</small></span>
     {i === 0 ? <strong className="ivp-n"><i>{p.stock}</i><i>{p.stock + 1}</i></strong> : <strong>{p.stock}</strong>}
    </div>)}
   </div>
  </div>
  <div className="ivp-tabs"><span className="on">{es ? 'Escanear' : 'Scan'}</span><span>{es ? 'Existencias' : 'Stock'}<b>{low.length}</b></span><span>{es ? 'Contar' : 'Count'}</span><span>{es ? 'Más' : 'More'}</span></div>
 </div>;
}
