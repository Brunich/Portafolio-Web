import { useEffect, useState } from 'react';

// Claro u oscuro. La elección del visitante manda; sin elección, las fichas de proyecto salen en oscuro
// y el resto sigue al sistema. Las apps (/app) y la tarjeta de sellos tienen su propia identidad y no pasan por aquí.
const KEY = 'bruno-theme';
const FIJAS = /^\/(sello|menu)$|^\/proyectos\/[^/]+\/app$/;
const FICHA = /^\/proyectos\/[^/]+$/;
type Tema = 'light' | 'dark';

function guardado(): Tema | null { try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : null; } catch { return null; } }
function tocaEn(ruta: string): Tema | null { return FIJAS.test(ruta) ? null : guardado() ?? (FICHA.test(ruta) ? 'dark' : null); }
function pintar(t: Tema | null) {
 const raiz = document.documentElement;
 if (t) raiz.dataset.theme = t; else delete raiz.dataset.theme;
 if (t) document.querySelectorAll('meta[name=theme-color]').forEach(m => m.setAttribute('content', t === 'dark' ? '#171815' : '#efece4'));
}
const esOscuro = () => document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;

export default function ThemeToggle({ es }: { es: boolean }) {
 const ruta = location.pathname.replace(/\/+$/, '');
 const [oscuro, setOscuro] = useState(esOscuro);
 useEffect(() => {
  const t = tocaEn(ruta); pintar(t); setOscuro(esOscuro());
  // App restablece el theme-color al cambiar de ruta, después de este efecto: se repinta tras él.
  const id = setTimeout(() => pintar(t), 0);
  return () => clearTimeout(id);
 }, [ruta]);
 useEffect(() => { const m = matchMedia('(prefers-color-scheme: dark)'), on = () => setOscuro(esOscuro()); m.addEventListener('change', on); return () => m.removeEventListener('change', on); }, []);
 const cambiar = () => { const t: Tema = oscuro ? 'light' : 'dark'; try { localStorage.setItem(KEY, t); } catch { /* La elección es opcional. */ } pintar(t); setOscuro(t === 'dark'); };
 return <button type="button" className="icon-button theme-toggle" aria-pressed={oscuro} aria-label={es ? 'Modo oscuro' : 'Dark mode'} title={es ? (oscuro ? 'Pasar a claro' : 'Pasar a oscuro') : (oscuro ? 'Switch to light' : 'Switch to dark')} onClick={cambiar}>
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="6.6" fill="none" stroke="currentColor" strokeWidth="1.6"/><path d="M9 2.4a6.6 6.6 0 0 0 0 13.2z" fill="currentColor"/></svg>
 </button>;
}