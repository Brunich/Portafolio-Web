import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { Stamp, Table, Factory, ChartLineUp, Barcode, ClipboardText, TerminalWindow } from '@phosphor-icons/react';
import type { Icon } from '@phosphor-icons/react';
import type { Lang } from './content';
import './app-shell.css';

// Cada demo se abre en su pestaña como si fuera su propio producto: nombre, colores, letra y cabecera según el oficio.
// `real`: la app se usa tal cual con lo que registras; no lleva aviso de datos de ejemplo.
// `slug` y `title` son los de la ficha; el crédito del pie lleva ahí.
// `kind` decide la forma de la cabecera; `bar` es el color de la barra del navegador y del ícono.
type Kind = 'board' | 'tool' | 'log' | 'sheet' | 'handheld' | 'term' | 'club';
type Font = 'sans' | 'mono' | 'serif';
type Brand = { name: string; es: string; en: string; icon: Icon; kind: Kind; bar: string; ink: string; fonts: Font[]; slug: string; title: [string, string]; real?: boolean };
export const BRANDS: Record<string, Brand> = {
 club: { name: 'Sellito', es: 'Tarjeta de sellos y menú con NFC', en: 'NFC stamp card and menu', icon: Stamp, kind: 'club', bar: '#1b1210', ink: '#e3a26f', fonts: ['sans', 'serif', 'mono'], slug: 'club-nfc', title: ['Sellito', 'Sellito'] },
 csv: { name: 'Cuadro', es: 'Revisión de CSV y Excel', en: 'CSV and Excel checker', icon: Table, kind: 'tool', bar: '#ffffff', ink: '#1e6b45', fonts: ['sans', 'mono'], slug: 'analizador-csv', title: ['Cuadro', 'Cuadro'] },
 planta: { name: 'Línea', es: 'Reportes de turno y OEE', en: 'Shift reports and OEE', icon: Factory, kind: 'board', bar: '#111315', ink: '#eef0f2', fonts: ['sans', 'mono'], slug: 'planta', title: ['Línea', 'Línea'] },
 spc: { name: 'Tolerancia', es: 'Gráficas de control (SPC)', en: 'SPC control charts', icon: ChartLineUp, kind: 'sheet', bar: '#f4f7fa', ink: '#1f5fa8', fonts: ['sans', 'mono'], slug: 'graficas-de-control', title: ['Tolerancia', 'Tolerancia'] },
 inventario: { name: 'Estante', es: 'Inventario con la cámara del celular', en: 'Phone-camera inventory', icon: Barcode, kind: 'handheld', bar: '#15191c', ink: '#f47a3a', fonts: ['sans'], slug: 'inventario', title: ['Estante', 'Estante'], real: true },
 turno: { name: 'Relevo', es: 'Incidencias de calidad entre turnos', en: 'Quality incidents across shifts', icon: ClipboardText, kind: 'log', bar: '#f2ebdd', ink: '#9c3b26', fonts: ['serif', 'mono'], slug: 'entrega-de-turno', title: ['Relevo', 'Relevo'] },
 agente: { name: 'Casero', es: 'Asistente de IA que corre en tu equipo', en: 'AI assistant that runs on your machine', icon: TerminalWindow, kind: 'term', bar: '#0f1714', ink: '#9fd3b0', fonts: ['mono'], slug: 'asistente-ia-local', title: ['IA personalizada local sin APIs', 'Custom local AI, no APIs'] },
};

// Las letras de cada app se piden sólo al abrirla; la portada no las descarga.
const FONTS: Record<Font, () => Promise<unknown>> = {
 sans: () => import('@fontsource-variable/ibm-plex-sans/wdth.css'),
 mono: () => Promise.all([import('@fontsource/ibm-plex-mono/400.css'), import('@fontsource/ibm-plex-mono/600.css')]),
 serif: () => import('@fontsource-variable/source-serif-4/opsz.css'),
};

// La ficha también las pide: su marco de demo ya va con la letra de la app.
export const loadFonts = (id: string) => BRANDS[id]?.fonts.forEach(f => void FONTS[f]());

// Ícono de la pestaña con la inicial, en el color y la forma de cada app.
const SHAPE: Record<Kind, [number, string]> = { board: [0, 'Arial Narrow,Arial,sans-serif'], tool: [2, 'Arial,sans-serif'], log: [0, 'Georgia,serif'], sheet: [0, 'Arial,sans-serif'], handheld: [8, 'Arial,sans-serif'], term: [4, 'Consolas,monospace'], club: [16, 'Georgia,serif'] };
function favicon(b: Brand) {
 const [rx, ff] = SHAPE[b.kind], light = b.bar === '#ffffff' || b.bar === '#f4f7fa' || b.bar === '#f2ebdd';
 const bg = light ? b.ink : b.bar, fg = light ? '#ffffff' : b.ink;
 const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="${rx}" fill="${bg}"/><text x="16" y="23" font-family="${ff}" font-size="19" font-weight="700" text-anchor="middle" fill="${fg}">${b.name[0]}</text></svg>`;
 let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
 if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.append(link); }
 link.type = 'image/svg+xml'; link.href = 'data:image/svg+xml,' + encodeURIComponent(svg);
}

export default function AppShell({ id, lang, setLang, children }: { id: string; lang: Lang; setLang: (l: Lang) => void; children: ReactNode }) {
 const es = lang === 'es', b = BRANDS[id], Logo = b.icon, desc = es ? b.es : b.en;
 useEffect(() => {
  document.title = `${b.name} — ${desc}`;
  favicon(b);
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute('content', b.bar));
 }, [b, desc]);
 // Los tokens van también en <html>: así los diálogos que se cuelgan del body y las gráficas que leen :root ven la paleta de la app.
 useEffect(() => {
  const root = document.documentElement;
  root.dataset.app = id;
  loadFonts(id);
  return () => { delete root.dataset.app; };
 }, [id, b]);

 const langs = <div className="ax-lang" role="group" aria-label={es ? 'Idioma' : 'Language'}>{(['es', 'en'] as const).map(l => <button key={l} aria-pressed={lang === l} aria-label={l === 'es' ? 'Cambiar a español' : 'Switch to English'} onClick={() => setLang(l)}>{l.toUpperCase()}</button>)}</div>;
 const badge = !b.real && <span className="ax-badge">{es ? 'Datos de ejemplo' : 'Sample data'}</span>;
 const name = <div className="ax-name"><strong>{b.name}</strong><small>{desc}</small></div>;
 const logo = <span className="ax-logo" aria-hidden="true"><Logo size={b.kind === 'handheld' ? 24 : 20} weight={b.kind === 'log' ? 'regular' : 'bold'}/></span>;

 // Tolerancia abre como hoja de laboratorio: un cuadro de rótulo en vez de barra.
 const head = b.kind === 'sheet'
  ? <header className="ax-bar ax-block"><div className="ax-wrap"><dl>
    <div className="ax-cell ax-cell-name"><dt>{es ? 'Herramienta' : 'Tool'}</dt><dd>{logo}<strong>{b.name}</strong></dd></div>
    <div className="ax-cell"><dt>{es ? 'Uso' : 'Use'}</dt><dd>{desc}</dd></div>
    {!b.real && <div className="ax-cell"><dt>{es ? 'Datos' : 'Data'}</dt><dd>{es ? 'De ejemplo' : 'Sample'}</dd></div>}
    <div className="ax-cell ax-cell-lang"><dt>{es ? 'Idioma' : 'Language'}</dt><dd>{langs}</dd></div>
   </dl></div></header>
  : <header className="ax-bar"><div className="ax-bar-in">{logo}{name}{badge}{langs}</div></header>;

 const note = b.real ? (es ? 'Lo que registras se guarda en este dispositivo.' : 'What you log is saved on this device.') : (es ? 'Versión de prueba con datos de ejemplo.' : 'Trial version with sample data.');
 return <div className={`ax ax-${id} ax-k-${b.kind}`}>
  {head}
  <main id="main" className="ax-main" aria-label={b.name}>
   <h1 className="ax-title">{b.name}<span>{desc}</span></h1>
   <section id="demo" className="case-demo ax-stage"><div className="wrap">{children}</div></section>
  </main>
  <footer className="ax-foot"><div className="ax-foot-in"><span>{b.name} · {note}</span><a className="ax-credit" href={`/proyectos/${b.slug}`} data-title={es ? b.title[0] : b.title[1]}>{es ? 'Hecho por Bruno Salas' : 'Made by Bruno Salas'}</a></div></footer>
 </div>;
}
