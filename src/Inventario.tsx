import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Moon, Sun } from '@phosphor-icons/react';
import { Barcode, Package, ListChecks, SquaresFour, CaretRight, ArrowDownLeft, ArrowUpRight, FileCsv, ShoppingCart, ClockCounterClockwise, QrCode, HardDrives, CameraSlash, ImageSquare, Plus, Minus, X, MagnifyingGlass, DownloadSimple, Printer, WhatsappLogo, UploadSimple, ArrowCounterClockwise, Trash } from '@phosphor-icons/react';
import { SAMPLE, catalogCsv, applyCatalog, OLD_KEY, STORE_KEY, applyCycle, codeFromScan, codeKind, cycleRows, freshStore, importCatalog, inLoc, isLocationCode, kardexCsv, kardexRows, labelSvg, locationsOf, migrate, normalizeCode, pname, printable, parseQuantity, recordCount, recordMove, scanUrl, shopping, suggestedMin } from './inventario-logic';
import { labelSheetHtml, locationLabels, productLabels, qrSvg } from './inventario-qr';
import { printDoc } from './print-doc';
import { readTable, TABLE_ACCEPT } from './read-file';
import { exportCsv } from './csv';
import type { KFilter, Mode, Product, Store } from './inventario-logic';
import type { Paper } from './inventario-qr';
import './inventario.css';

// Anaquel: almacén de consumibles en el celular. Escaneas, eliges Entra / Sale / Contar y listo.
// No hay servidor: todo se guarda en este teléfono y el kardex en CSV es el respaldo.
// v4: movimientos con saldo y quién, ubicaciones y conteo por estante. Lo guardado en la v3 se migra al abrir.
const read = (key: string) => { try { const raw = localStorage.getItem(key); return raw ? migrate(JSON.parse(raw)) : null; } catch { return null; } };
const load = (): Store => read(STORE_KEY) ?? read(OLD_KEY) ?? freshStore();
const fromLink = () => { try { const c = new URLSearchParams(location.search).get('c'); return c ? normalizeCode(c) : null; } catch { return null; } };
const download = (name: string, text: string) => { const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
const plain = (s: string) => s.toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '');

type Tab = 'scan' | 'stock' | 'count' | 'more';
type More = 'order' | 'kardex' | 'labels' | 'backup' | null;

const themeKey = 'inventory-appearance';
function inventoryNight() {
 try {
  const stored = localStorage.getItem(themeKey);
  if (stored === 'light' || stored === 'dark') return stored === 'dark';
 } catch { /* El ajuste se puede usar sin almacenamiento. */ }
 return matchMedia('(prefers-color-scheme: dark)').matches;
}

export default function Inventario({ lang }: { lang: 'es' | 'en' }) {
 const es = lang === 'es', t = (a: string, b: string) => es ? a : b, loc = es ? 'es-MX' : 'en-US';
 const [store, setStore] = useState<Store>(load);
 const [night, setNight] = useState(inventoryNight);
 function toggleNight() {
  setNight(!night);
  try { localStorage.setItem(themeKey, night ? 'light' : 'dark'); } catch { /* Solo durante esta sesión. */ }
 }
 const storeRef = useRef(store); storeRef.current = store;
 const [tab, setTab] = useState<Tab>('scan');
 const [more, setMore] = useState<More>(null);
 const [camera, setCamera] = useState(false);
 const [camErr, setCamErr] = useState('');
 const [manual, setManual] = useState('');
 const [sel, setSel] = useState<string | null>(fromLink);
 const [rawQty, setQty] = useState('1');
 const [counting, setCounting] = useState(false);
 const qty = parseQuantity(rawQty, counting);
 function editQty(value: string) { setQty(value); setMsg(null); }
 const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
 const [unknown, setUnknown] = useState<string | null>(null);
 const [newName, setNewName] = useState('');
 const [online, setOnline] = useState(() => navigator.onLine);
 const [saved, setSaved] = useState(true);
 const [find, setFind] = useState('');
 const [onlyLow, setOnlyLow] = useState(false);
 const [doubleMin, setDoubleMin] = useState(true);
 const [cycleLoc, setCycleLoc] = useState('UB-A1');
 const [cycleNote, setCycleNote] = useState('');
 const [cycleDone, setCycleDone] = useState('');
 const [kf, setKf] = useState<KFilter & { mode: Mode | 'all'; days: number }>({ mode: 'all', days: 30 });
 const [labelKind, setLabelKind] = useState<'products' | 'locations'>('products');
 const [paper, setPaper] = useState<Paper>(() => /^en-US|^es-US/.test(navigator.language) ? 'letter' : 'a4');
 const [importNote, setImportNote] = useState('');
 const [importError, setImportError] = useState('');
 const [reading, setReading] = useState(false);
 const [fileData, setFileData] = useState<{ name: string; headers: string[]; rows: string[][] } | null>(null);
 const untouched = useMemo(() => store.moves.every(m => m.demo) && JSON.stringify(store.products) === JSON.stringify(SAMPLE), [store]);
 const preview = useMemo(() => fileData && importCatalog(untouched ? [] : store.products, fileData.headers, fileData.rows), [fileData, untouched, store.products]);
 const importSummary = preview ? t(`Nuevos · ${preview.added} / Actualizados · ${preview.updated} / Omitidos · ${preview.skipped}`, `New · ${preview.added} / Updated · ${preview.updated} / Skipped · ${preview.skipped}`) : '';
 const [removed, setRemoved] = useState<Product | null>(null);
 const video = useRef<HTMLVideoElement>(null);
 const stopCam = useRef<(() => void) | null>(null);
 const last = useRef({ code: '', at: 0 });
 const manualRef = useRef<HTMLInputElement>(null);
 const catalog = useRef<HTMLInputElement>(null);
 const products = store.products, locs = useMemo(() => locationsOf(products), [products]);

 // Se guarda en el mismo instante en que cambia: recargar justo después no pierde nada.
 useLayoutEffect(() => { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); setSaved(true); } catch { setSaved(false); } }, [store]);
 useEffect(() => () => stopCam.current?.(), []);
 useEffect(() => {
  const on = () => setOnline(true), off = () => setOnline(false);
  addEventListener('online', on); addEventListener('offline', off);
  return () => { removeEventListener('online', on); removeEventListener('offline', off); };
 }, []);
 // Para abrir sin señal: un service worker sirve lo último que se bajó.
 useEffect(() => {
  if (!('serviceWorker' in navigator)) return;
  let dead = false;
  navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then(() => setTimeout(async () => {
   if (dead || !('caches' in window)) return;
   const tags = [...document.querySelectorAll<HTMLElement>('script[src],link[rel=stylesheet],link[rel=modulepreload]')].map(e => (e as HTMLScriptElement).src || (e as HTMLLinkElement).href);
   const urls = [location.origin + '/proyectos/inventario/app', ...tags, ...performance.getEntriesByType('resource').map(r => r.name)].filter(u => u.startsWith(location.origin));
   const c = await caches.open('estante-v1');
   await Promise.all([...new Set(urls)].map(u => c.add(u).catch(() => undefined)));
  }, 1500)).catch(() => { /* sin service worker: abre igual mientras haya señal */ });
  return () => { dead = true; };
 }, []);
 // Llegaste por el QR de una etiqueta: producto o estante.
 useEffect(() => {
  if (!sel) return;
  history.replaceState(null, '', location.pathname); // al recargar no se vuelve a abrir
  const s = storeRef.current;
  if (!s.products.some(p => p.code === sel)) {
   if (locationsOf(s.products).some(l => l.code === sel)) { setCycleLoc(sel); setTab('count'); } else setUnknown(sel);
   setSel(null);
  }
 }, []);

 const product = sel ? products.find(p => p.code === sel) : undefined;
 const low = useMemo(() => shopping(products), [products]);
 const pending = store.moves.filter(m => m.pending).length;
 const when = (at: number) => new Date(at).toLocaleString(loc, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
 const sign = (n: number) => n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';
 const kindName = (m: Mode) => m === 'in' ? t('Entrada', 'In') : m === 'out' ? t('Salida', 'Out') : t('Conteo', 'Count');
 const open = (code: string) => { setSel(code); setQty('1'); setCounting(false); setMsg(null); setUnknown(null); };

 // Un solo camino para cámara, foto, QR y búsqueda: abre la hoja del producto.
 function resolve(raw: string) {
  const code = normalizeCode(codeFromScan(raw));
  if (!code) return;
  const now = Date.now();
  if (code === last.current.code && now - last.current.at < 1500) return;
  last.current = { code, at: now };
  navigator.vibrate?.(60);
  const s = storeRef.current;
  if (s.products.some(p => p.code === code)) { stop(); open(code); return; }
  if (isLocationCode(code) && locationsOf(s.products).some(l => l.code === code)) { stop(); setCycleLoc(code); setCycleDone(''); setTab('count'); return; }
  stop(); setSel(null); setUnknown(code);
 }
 async function startCam() {
  setCamErr('');
  if (!navigator.mediaDevices?.getUserMedia) { setCamErr(t('Aquí no se puede abrir la cámara. Busca el producto por nombre.', 'The camera cannot open here. Search the product by name.')); manualRef.current?.focus(); return; }
  try {
   (await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })).getTracks().forEach(tr => tr.stop());
   const { BrowserMultiFormatReader } = await import('@zxing/browser');
   const controls = await new BrowserMultiFormatReader().decodeFromConstraints({ video: { facingMode: 'environment' } }, video.current!, res => { if (res) resolve(res.getText()); });
   stopCam.current = () => controls.stop(); setCamera(true);
  } catch (e) {
   const n = (e as { name?: string })?.name;
   setCamErr(n === 'NotAllowedError' || n === 'SecurityError' ? t('La cámara está bloqueada (negaste el permiso). Busca el producto por nombre aquí abajo.', 'The camera is blocked (permission denied). Search the product by name below.')
    : n === 'NotFoundError' || n === 'OverconstrainedError' ? t('Este equipo no tiene cámara. Busca el producto por nombre aquí abajo.', 'This device has no camera. Search the product by name below.')
    : t('No se pudo abrir la cámara. Busca el producto por nombre aquí abajo.', 'The camera could not open. Search the product by name below.'));
   setCamera(false); manualRef.current?.focus();
  }
 }
 function stop() { stopCam.current?.(); stopCam.current = null; setCamera(false); }
 async function fromPhoto(file: File | undefined) {
  if (!file) return;
  const url = URL.createObjectURL(file);
  try { const { BrowserMultiFormatReader } = await import('@zxing/browser'); const r = await new BrowserMultiFormatReader().decodeFromImageUrl(url); last.current = { code: '', at: 0 }; resolve(r.getText()); }
  catch { setCamErr(t('No encontré código en la foto. Acércate y que salga derecho.', 'No code found in the photo. Get closer and keep it straight.')); }
  finally { URL.revokeObjectURL(url); }
 }
 const commit = (s: Store) => { storeRef.current = s; setStore(s); };
 function move(mode: 'in' | 'out') {
  if (!product || qty === null) return;
  if (mode === 'out' && qty > product.stock) {
   setMsg({ text: t(`Hay ${product.stock} piezas disponibles. Revisa la cantidad.`, `Only ${product.stock} units available. Check the quantity.`), ok: false });
   return;
  }
  const r = recordMove(storeRef.current, product.code, mode, qty, Date.now());
  if (!r.move) { setMsg({ text: t('Revisa la cantidad y el saldo disponible.', 'Check the quantity and stock on hand.'), ok: false }); return; }
  commit(r.store); setQty('1');
  setMsg({ text: `${r.move.delta > 0 ? t('Entraron', 'In') : t('Salieron', 'Out')} ${Math.abs(r.move.delta)} · ${t('quedan', 'left')} ${r.move.balance}`, ok: true });
 }
 function startCount() { if (!product) return; setCounting(true); setQty(String(product.stock)); setMsg(null); }
 function confirmCount() {
  if (!product || qty === null) return;
  const r = recordCount(storeRef.current, product.code, qty, Date.now());
  if (r.move) commit(r.store);
  setCounting(false); setQty('1');
  setMsg({ text: r.move ? t(`Contado: hay ${r.move.balance} (${sign(r.move.delta)})`, `Counted: ${r.move.balance} on hand (${sign(r.move.delta)})`) : t('Cuadra con el sistema.', 'Matches the system.'), ok: true });
 }
 function addProduct(e: React.FormEvent) {
  e.preventDefault();
  if (!unknown || !newName.trim()) return;
  const code = unknown, name = newName.trim();
  setStore(s => ({ ...s, products: [...s.products, { code, name, stock: 0, min: 5 }] }));
  setUnknown(null); setNewName(''); open(code);
 }
 const setField = (code: string, p: Partial<Product>) => setStore(s => ({ ...s, products: s.products.map(x => x.code === code ? { ...x, ...p } : x) }));
 function remove(p: Product) { setStore(s => ({ ...s, products: s.products.filter(x => x.code !== p.code) })); setRemoved(p); setSel(null); }
 function undo() { if (!removed) return; const p = removed; setStore(s => s.products.some(x => x.code === p.code) ? s : { ...s, products: [...s.products, p] }); setRemoved(null); }
 function exportMoves(rows: typeof krows, name: string) {
  download(name, kardexCsv(rows));
  const ids = new Set(rows.map(m => m.id));
  setStore(s => ({ ...s, moves: s.moves.map(m => ids.has(m.id) && m.pending ? { ...m, pending: false } : m) }));
 }
 async function loadCatalog(file: File | undefined) {
  if (!file) return;
  setReading(true); setFileData(null); setImportNote(''); setImportError('');
  try {
   const { headers, rows, sheet } = await readTable(file);
   const result = importCatalog([], headers, rows);
   if (result.missing.length) setImportError(t('Incluye columnas de código y producto.', 'Include code and product columns.'));
   else if (!result.added) setImportError(t('Sin filas válidas. Revisa códigos, nombres y cantidades.', 'No valid rows. Check codes, names and quantities.'));
   else setFileData({ name: sheet ? `${file.name} · ${sheet}` : file.name, headers, rows });
  } catch { setImportError(t('No pude leer el archivo. Usa Excel o CSV.', 'Could not read the file. Use Excel or CSV.')); }
  finally { setReading(false); }
 }
 function confirmImport() {
  if (!preview) return;
  const base = untouched ? { ...store, products: [], moves: [] } : store;
  commit(applyCatalog(base, preview.products, Date.now()));
  setCycleLoc(preview.products[0]?.loc ?? ''); setCycleDone(''); setRemoved(null);
  setKf({ mode: 'all', days: 30 }); setFind(''); setOnlyLow(false);
  setFileData(null);
  setImportNote(importSummary);
 }

 // Conteo por estante
 const rows = cycleRows(products, cycleLoc), cyc = rows.filter(r => r.counted !== undefined), cycOff = cyc.filter(r => r.diff !== 0);
 const setCounted = (code: string, v: number | undefined) => setStore(s => ({ ...s, products: s.products.map(x => x.code === code ? { ...x, counted: v } : x) }));
 function closeCycle() {
  const r = applyCycle(storeRef.current, cycleLoc, Date.now(), cycleNote.trim() || undefined);
  commit(r.store); setCycleNote('');
  setCycleDone(t(`${r.checked} contados, ${r.adjusted} ajustes en el kardex.`, `${r.checked} counted, ${r.adjusted} adjustments in the kardex.`));
 }
 const krows = useMemo(() => kardexRows(store.moves, kf, products, Date.now()), [store.moves, kf, products]);
 const mq = plain(manual.trim()), hits = mq.length >= 2 && !/^https?:/.test(mq) ? products.filter(p => plain(pname(p, es)).includes(mq) || p.code.toLowerCase().includes(mq)).slice(0, 5) : [];
 const shown = products.filter(p => (!onlyLow || p.stock < p.min) && (!find.trim() || plain(pname(p, es)).includes(plain(find.trim())) || p.code.toLowerCase().includes(find.trim().toLowerCase())));
 const labelItems = labelKind === 'products' ? productLabels(products, es) : locationLabels(locs.map(l => l.code), products, es);
 const printLabels = () => { const s = labelSheetHtml(labelItems, location.origin, paper); printDoc(t('Etiquetas del almacén', 'Stockroom labels'), s.html, lang, s.css); };
 const order = useMemo(() => low.map(p => ({ ...p, qty: doubleMin ? p.order : p.min - p.stock })), [low, doubleMin]);
 const units = order.reduce((n, p) => n + p.qty, 0);
 const orderText = t('Pedido', 'Order') + '\n' + order.map(p => `• ${p.qty} × ${pname(p, es)} (${p.code})`).join('\n');
 function downloadOrder() {
  const labels = es ? ['Código', 'Producto', 'Ubicación', 'Existencia', 'Mínimo', 'Objetivo', 'Pedir'] : ['Code', 'Product', 'Location', 'Stock', 'Minimum', 'Target', 'Order'];
  const data = order.map(p => [p.code, pname(p, es), p.loc ?? '', String(p.stock), String(p.min), String(p.stock + p.qty), String(p.qty)]);
  download((es ? 'pedido-' : 'order-') + stamp + '.csv', '\ufeff' + exportCsv(labels, data));
 }
 const stamp = new Date().toISOString().slice(0, 10);
 const sg = product ? suggestedMin(store.moves, product.code, store.lead, Date.now()) : null;

 const goTab = (k: Tab, section: More = null) => {
  setTab(k); setMore(section); setSel(null); setUnknown(null); setManual('');
  if (k !== 'scan') stop();
 };
 useLayoutEffect(() => { window.scrollTo(0, 0); }, [tab, more]);
 useEffect(() => {
  if (!product && !unknown) return;
  const close = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSel(null); setUnknown(null); } };
  window.addEventListener('keydown', close);
  return () => window.removeEventListener('keydown', close);
 }, [product, unknown]);

 return <div className="inv" data-appearance={night ? 'dark' : 'light'}>
  <div className="inv-status-row">
  <p className={`inv-state${!online || !saved ? ' off' : ''}`} role="status">
   <i aria-hidden="true"/>{!saved ? t('No se pudo guardar. Respalda el kardex.', 'Could not save. Back up the stock ledger.') : online ? t('Guardado en este dispositivo', 'Saved on this device') : t('Sin conexión · guardado local', 'Offline · saved locally')}
   {pending > 0 && <span> · {t(`${pending} sin respaldar`, `${pending} not backed up`)}</span>}
  </p>
  <button type="button" className="inv-theme" aria-label={t('Modo oscuro', 'Dark mode')} aria-pressed={night} title={night ? t('Usar modo claro','Use light mode') : t('Usar modo oscuro','Use dark mode')} onClick={toggleNight}>
   {night ? <Sun size={21} aria-hidden="true"/> : <Moon size={20} aria-hidden="true"/>}
  </button>
  </div>

  <div className="inv-body">
  {tab === 'scan' && <header className="inv-overview">
   <div><h2>{t('Almacén', 'Stockroom')}</h2><span>{t(`${products.length} productos`, `${products.length} products`)} · {t(`${low.length} bajo mínimo`, `${low.length} below minimum`)}</span></div>
   <button onClick={() => goTab('more','backup')}><UploadSimple size={18}/>{t('Importar', 'Import')}</button>
  </header>}
  {tab === 'scan' && <section className="inv-home">
   <div className="inv-home-a">
   <div className={`inv-video${camera ? ' on' : ''}`}><video ref={video} muted playsInline/>{camera && <i className="inv-laser" aria-hidden="true"/>}</div>
   {camera
    ? <button className="inv-big" onClick={stop}><CameraSlash size={26}/>{t('Apagar cámara', 'Stop camera')}</button>
    : <button className="inv-big dw-primary" onClick={() => void startCam()}><Barcode size={34}/><span>{t('Escanear', 'Scan')}<small>{t('Código de barras o QR', 'Barcode or QR')}</small></span><CaretRight size={20}/></button>}
   {camErr && <p className="inv-err" role="alert">{camErr}</p>}
   <label className="inv-photo"><ImageSquare size={20}/>{t('Escanear desde una foto', 'Scan from a photo')}<input type="file" accept="image/*" onChange={e => { void fromPhoto(e.target.files?.[0]); e.target.value = ''; }}/></label>
   <div className="inv-search">
    <label className="inv-field">{t('Buscar producto', 'Find product')}<span className="inv-find"><MagnifyingGlass size={20} aria-hidden="true"/><input ref={manualRef} value={manual} aria-label={t('Nombre o código', 'Name or code')} placeholder={t('Nombre o código', 'Name or code')} autoComplete="off" onChange={e => setManual(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { last.current = { code: '', at: 0 }; if (hits.length === 1) open(hits[0].code); else if (hits.length > 1 && !hits.some(p => p.code === normalizeCode(manual))) { setFind(manual); setOnlyLow(false); goTab('stock'); } else resolve(manual); setManual(''); } }}/></span></label>
    {hits.length > 0 && <ul className="inv-hits">{hits.map(p => <li key={p.code}><button onClick={() => { open(p.code); setManual(''); }}><strong>{pname(p, es)}</strong><span>{t('quedan', 'left')} {p.stock}</span></button></li>)}</ul>}
   </div>
   {removed && <p className="inv-undo" role="status">{t(`Borraste «${pname(removed, es)}».`, `Deleted “${pname(removed, es)}”.`)} <button onClick={undo}>{t('Deshacer', 'Undo')}</button></p>}
   </div>
   <div className="inv-home-b">
   {low.length > 0 && <div className="inv-peek">
    <header><h3>{t('Bajo mínimo', 'Below minimum')}</h3><button onClick={() => { setFind(''); setOnlyLow(true); goTab('stock'); }}>{t(`Ver todo (${low.length})`, `See all (${low.length})`)}</button></header>
    <ul className="inv-products">{low.slice(0, 3).map(p => <li key={p.code} className="low"><button onClick={() => open(p.code)}><span><strong>{pname(p, es)}</strong><small>{p.loc ?? '—'} · {t('mín', 'min')} {p.min}</small></span><b>{p.stock}</b></button></li>)}</ul>
   </div>}
   {store.moves.length > 0 && <div className="inv-peek">
    <header><h3>{t('Últimos movimientos', 'Latest moves')}</h3><button onClick={() => { setTab('more'); setMore('kardex'); stop(); }}>{t('Ver todo', 'See all')}</button></header>
    <ol className="inv-kx">{kardexRows(store.moves, { mode: 'all', days: 0 }, products).slice(0, 3).map(m => <li key={m.id} className={m.mode}>
     <span className="d">{sign(m.delta)}</span>
     <span className="n"><strong>{pname(m, es)}</strong><small>{kindName(m.mode)} · {when(m.at)}</small></span>
     <span className="s"><small>{t('saldo', 'balance')}</small><b>{m.balance}</b></span>
    </li>)}</ol>
   </div>}
   </div>
  </section>}

  {tab === 'stock' && <section className="inv-stockview">
   <h2>{t('Existencias', 'Stock')}</h2>
   <label className="inv-find"><MagnifyingGlass size={20} aria-hidden="true"/><input type="search" aria-label={t('Buscar producto', 'Find product')} value={find} placeholder={t('Buscar producto', 'Find product')} onChange={e => setFind(e.target.value)}/></label>
   <div className="inv-seg"><button aria-pressed={!onlyLow} onClick={() => setOnlyLow(false)}>{t(`Todo (${products.length})`, `All (${products.length})`)}</button><button aria-pressed={onlyLow} onClick={() => setOnlyLow(true)}>{t(`Bajo mínimo (${low.length})`, `Below min (${low.length})`)}</button></div>
   <ul className="inv-products">{shown.map(p => <li key={p.code} className={p.stock < p.min ? 'low' : ''}><button onClick={() => open(p.code)}><span><strong>{pname(p, es)}</strong><small>{p.loc ?? '—'} · {t('mín', 'min')} {p.min}</small></span><b>{p.stock}</b></button></li>)}</ul>
   {!shown.length && <p className="inv-empty">{t('Nada coincide.', 'Nothing matches.')}</p>}
  </section>}

  {tab === 'count' && <section className="inv-count">
   <h2>{t('Conteo por estante', 'Shelf count')}</h2>
   <label className="inv-field">{t('Qué estante cuentas', 'Which shelf you count')}
    <select value={cycleLoc} onChange={e => { setCycleLoc(e.target.value); setCycleDone(''); }}>
     {locs.map(l => <option key={l.code} value={l.code}>{l.code} · {es ? l.es : l.en} ({inLoc(products, l.code).length})</option>)}
     {inLoc(products, '').length > 0 && <option value="">{t('Sin ubicación', 'No location')} ({inLoc(products, '').length})</option>}
    </select></label>
   <p className="inv-note">{t('Escribe lo que ves. Al cerrar, cada diferencia queda en el kardex.', 'Type what you see. On closing, every difference goes to the kardex.')}</p>
   <ul className="inv-cycle">{rows.map(({ p, counted: c, diff }) => <li key={p.code} className={diff ? 'off' : c !== undefined ? 'same' : ''}>
    <strong>{pname(p, es)}</strong><span className="sys">{t('Sistema', 'System')} <b>{p.stock}</b></span>
    <input type="number" inputMode="numeric" min={0} value={c ?? ''} placeholder="—" aria-label={`${t('Contado de', 'Counted for')} ${pname(p, es)}`} onChange={e => setCounted(p.code, e.target.value === '' ? undefined : Math.max(0, Math.floor(+e.target.value) || 0))}/>
    <span className="diff">{diff === undefined ? '' : diff === 0 ? t('Cuadra', 'Matches') : sign(diff)}</span>
   </li>)}</ul>
   {!rows.length && <p className="inv-empty">{t('Este estante no tiene productos.', 'No products on this shelf.')}</p>}
   <button className="inv-big dw-primary" disabled={!cyc.length} onClick={closeCycle}>{t(`Cerrar conteo (${cycOff.length} diferencias)`, `Close count (${cycOff.length} differences)`)}</button>
   <div className="inv-two">
    <button disabled={!rows.some(r => r.counted === undefined)} onClick={() => setStore(s => ({ ...s, products: s.products.map(p => (p.loc ?? '') === cycleLoc && p.counted === undefined ? { ...p, counted: p.stock } : p) }))}>{t('El resto cuadra', 'The rest matches')}</button>
    <button disabled={!cyc.length} onClick={() => setStore(s => ({ ...s, products: s.products.map(p => (p.loc ?? '') === cycleLoc ? { ...p, counted: undefined } : p) }))}>{t('Borrar conteo', 'Clear count')}</button>
   </div>
   {cycleDone && <p className="inv-ok" role="status">{cycleDone}</p>}
  </section>}

  {tab === 'more' && !more && <ul className="inv-menu">
   <li><button onClick={() => setMore('order')}><ShoppingCart size={24}/><strong>{t('Pedido', 'Order')}</strong><span>{t(`${low.length} productos bajo mínimo`, `${low.length} products below min`)}</span></button></li>
   <li><button onClick={() => setMore('kardex')}><ClockCounterClockwise size={24}/><strong>Kardex</strong><span>{t(`${store.moves.length} movimientos`, `${store.moves.length} moves`)}</span></button></li>
   <li><button onClick={() => setMore('labels')}><QrCode size={24}/><strong>{t('Etiquetas QR', 'QR labels')}</strong><span>{t('Productos y estantes', 'Products and shelves')}</span></button></li>
   <li><button onClick={() => setMore('backup')}><HardDrives size={24}/><strong>{t('Respaldo y catálogo', 'Backup and catalog')}</strong><span>{pending ? t(`${pending} sin respaldar`, `${pending} not backed up`) : t('Al día', 'Up to date')}</span></button></li>
  </ul>}

  {tab === 'more' && more && <section className="inv-sub">
   <button className="inv-back" onClick={() => setMore(null)}>← {t('Volver', 'Back')}</button>
   {more === 'order' && <>
    <h3>{t('Pedido al proveedor', 'Supplier order')}</h3>
    <label className="inv-field">{t('Días que tarda en llegar', 'Days to arrive')}<input type="number" inputMode="numeric" min={1} max={60} value={store.lead} onChange={e => setStore(s => ({ ...s, lead: Math.max(1, Math.min(60, Math.floor(+e.target.value) || 1)) }))}/></label>
    <p className="inv-note">{t('El plazo sirve para sugerir mínimos según las salidas. Este pedido usa el mínimo fijado en cada producto.', 'Lead time helps suggest minimums from usage. This order uses the minimum set on each product.')}</p>
    {!!order.length && <>
     <div role="group" aria-label={t('Objetivo de reposición', 'Restock target')} className="inv-seg">
      <button aria-pressed={!doubleMin} onClick={() => setDoubleMin(false)}>{t('Hasta el mínimo', 'To minimum')}</button>
      <button aria-pressed={doubleMin} onClick={() => setDoubleMin(true)}>{t('Doble del mínimo', 'Twice minimum')}</button>
     </div>
     <p className="inv-order-total" role="status">{t('Unidades a pedir', 'Units to order')} <strong>{units}</strong></p>
     <ul className="inv-products">{order.map(p => <li key={p.code}><div><span><strong>{pname(p, es)}</strong><small>{p.code}</small><small>{t('Existencia', 'On hand')} {p.stock} · {t('Objetivo', 'Target')} {p.stock + p.qty}</small></span><b>{p.qty}</b></div></li>)}</ul>
     <button className="inv-big" onClick={downloadOrder}><DownloadSimple size={22}/>{t('Descargar pedido CSV', 'Download order CSV')}</button>
    </>}
    {!low.length && <p className="inv-empty">{t('Nada bajo el mínimo.', 'Nothing below minimum.')}</p>}
    {low.length > 0 && <a className="inv-big dw-primary" href={`https://wa.me/?text=${encodeURIComponent(orderText)}`} target="_blank" rel="noreferrer"><WhatsappLogo size={24}/>{t('Mandar por WhatsApp', 'Send on WhatsApp')}</a>}
   </>}
   {more === 'kardex' && <>
    <h3>Kardex</h3>
    <div className="inv-filters">
     <label className="inv-field">{t('Producto', 'Product')}<select value={kf.code ?? ''} onChange={e => setKf(f => ({ ...f, code: e.target.value || undefined }))}><option value="">{t('Todos', 'All')}</option>{products.map(p => <option key={p.code} value={p.code}>{pname(p, es)}</option>)}</select></label>
     <label className="inv-field">{t('Tipo', 'Type')}<select value={kf.mode} onChange={e => setKf(f => ({ ...f, mode: e.target.value as Mode | 'all' }))}><option value="all">{t('Todos', 'All')}</option><option value="in">{t('Entradas', 'In')}</option><option value="out">{t('Salidas', 'Out')}</option><option value="count">{t('Conteos', 'Counts')}</option></select></label>
     <label className="inv-field">{t('Periodo', 'Period')}<select value={kf.days} onChange={e => setKf(f => ({ ...f, days: +e.target.value }))}><option value={7}>{t('7 días', '7 days')}</option><option value={30}>{t('30 días', '30 days')}</option><option value={0}>{t('Todo', 'All')}</option></select></label>
    </div>
    <button className="inv-big" disabled={!krows.length} onClick={() => exportMoves(krows, `kardex-${stamp}.csv`)}><DownloadSimple size={22}/>{t(`Exportar CSV (${krows.length})`, `Export CSV (${krows.length})`)}</button>
    <ol className="inv-kx">{krows.slice(0, 100).map(m => <li key={m.id} className={m.mode}>
     <span className="d">{sign(m.delta)}</span>
     <span className="n"><strong>{kf.code ? kindName(m.mode) : pname(m, es)}</strong><small>{kf.code ? '' : `${kindName(m.mode)} · `}{when(m.at)} · {m.who || '—'}{m.note ? ` · ${m.note}` : ''}</small></span>
     <span className="s"><small>{t('saldo', 'balance')}</small><b>{m.balance}</b></span>
    </li>)}</ol>
    {!krows.length && <p className="inv-empty">{t('Sin movimientos con estos filtros.', 'No moves match.')}</p>}
    {krows.length > 100 && <p className="inv-empty">{t('Se ven los 100 más recientes; el CSV trae todos.', 'The latest 100 show; the CSV has them all.')}</p>}
   </>}
   {more === 'labels' && <>
    <h3>{t('Etiquetas QR', 'QR labels')}</h3>
    <div className="inv-two">
     <label className="inv-field">{t('Qué imprimir', 'What to print')}<select value={labelKind} onChange={e => setLabelKind(e.target.value as 'products' | 'locations')}><option value="products">{t(`Productos (${products.length})`, `Products (${products.length})`)}</option><option value="locations">{t(`Estantes (${locs.length})`, `Shelves (${locs.length})`)}</option></select></label>
     <label className="inv-field">{t('Papel', 'Paper')}<select value={paper} onChange={e => setPaper(e.target.value as Paper)}><option value="a4">A4 · 3 × 8</option><option value="letter">{t('Carta', 'Letter')} · 3 × 7</option></select></label>
    </div>
    <button className="inv-big dw-primary" onClick={printLabels}><Printer size={24}/>{t('Imprimir hoja', 'Print sheet')}</button>
    <div className="inv-sheet">{labelKind === 'products'
     ? products.slice(0, 12).map(p => <figure key={p.code}><figcaption><strong>{pname(p, es)}</strong><code>{p.code}</code></figcaption><div className="inv-qr" dangerouslySetInnerHTML={{ __html: qrSvg(scanUrl(location.origin, p.code)) }}/></figure>)
     : labelItems.map(l => <figure key={l.code}><figcaption><strong>{l.title}</strong><code>{l.code}</code></figcaption><div className="inv-qr" dangerouslySetInnerHTML={{ __html: qrSvg(scanUrl(location.origin, l.code)) }}/></figure>)}</div>
    {labelKind === 'products' && products.length > 12 && <p className="inv-empty">{t(`Vista de 12; la hoja imprime los ${products.length}.`, `Preview of 12; the sheet prints all ${products.length}.`)}</p>}
   </>}
   {more === 'backup' && <>
    <h3>{t('Respaldo y catálogo', 'Backup and catalog')}</h3>
    <p className="inv-note">{t('El archivo se procesa en este dispositivo. Incluye código y producto. Puedes agregar existencia, mínimo, ubicación y precio.', 'Files stay on this device. Include code and product. You can add stock, minimum, location and price.')}</p>
    <input ref={catalog} type="file" accept={TABLE_ACCEPT} hidden onChange={e => { void loadCatalog(e.target.files?.[0]); e.target.value = ''; }}/>
    <button className="inv-big dw-primary" disabled={reading} onClick={() => catalog.current?.click()}><UploadSimple size={22}/>{reading ? t('Leyendo…', 'Reading…') : t('Importar catálogo (Excel o CSV)', 'Import catalog (Excel or CSV)')}</button>
    {importError && <p className="inv-err" role="alert">{importError}</p>}
    {fileData && preview && <div className="inv-review">
     <strong>{fileData.name}</strong>
     <p>{importSummary}</p>
     {!!preview.skipped && <p className="inv-note">{t('Se omiten duplicados, filas incompletas y cantidades inválidas.', 'Duplicates, incomplete rows and invalid quantities are skipped.')}</p>}
     <p className="inv-note">{untouched ? t('El archivo sustituirá los productos y movimientos de ejemplo.', 'This file will replace the sample products and movements.') : t('Se combinarán por código. Las celdas opcionales vacías conservan el valor actual.', 'Products merge by code. Blank optional cells keep their current values.')}</p>
     <div className="inv-two"><button className="dw-primary" onClick={confirmImport}>{t('Confirmar', 'Confirm')}</button><button onClick={() => setFileData(null)}>{t('Cancelar', 'Cancel')}</button></div>
    </div>}
    {importNote && <><p className="inv-ok" role="status">{importNote}</p><button onClick={() => goTab('stock')}>{t('Ver existencias', 'View stock')}<CaretRight size={18}/></button></>}
    <button className="inv-big" onClick={() => download('plantilla.csv', catalogCsv([], es))}><FileCsv size={22}/>{t('Descargar plantilla CSV', 'Download CSV template')}</button>
    <h3>{t('Datos locales', 'Local data')}</h3>
    <button className="inv-big" onClick={() => download(`catalogo-${stamp}.csv`, catalogCsv(products, es))}><DownloadSimple size={22}/>{t('Descargar catálogo CSV', 'Download catalog CSV')}</button>
    <label className="inv-field">{t('Quién registra', 'Logged by')}<input value={store.who} maxLength={30} placeholder={t('Tu nombre', 'Your name')} onChange={e => setStore(s => ({ ...s, who: e.target.value }))}/></label>
    <button className="inv-big dw-primary" disabled={!store.moves.length} onClick={() => exportMoves(store.moves, `kardex-${stamp}.csv`)}><DownloadSimple size={22}/>{t('Respaldar kardex (CSV)', 'Back up kardex (CSV)')}</button>
    <button className="inv-big" onClick={() => { if (!window.confirm(t('Se sustituirán los productos y movimientos locales por los de ejemplo. ¿Continuar?', 'Replace local products and movements with sample data?'))) return; commit(freshStore()); setCycleLoc('UB-A1'); setCycleDone(''); setImportNote(''); setImportError(''); setFileData(null); setRemoved(null); }}><ArrowCounterClockwise size={22}/>{t('Volver a los datos de ejemplo', 'Reset to sample data')}</button>
   </>}
  </section>}
  </div>

  {(product || unknown) && <button className="inv-shade" aria-label={t('Volver al inventario', 'Return to inventory')} onClick={() => { setSel(null); setUnknown(null); }}/>}

  {unknown && <div className="inv-sheetpanel" role="dialog" aria-label={t('Código nuevo', 'New code')}>
   <form className="inv-new" onSubmit={addProduct}>
    <strong>{t('Código nuevo', 'New code')}</strong><code>{unknown} · {codeKind(unknown)}</code>
    <input autoFocus value={newName} placeholder={t('Nombre del producto', 'Product name')} aria-label={t('Nombre del producto', 'Product name')} onChange={e => setNewName(e.target.value)}/>
    <div className="inv-two"><button type="submit" className="dw-primary">{t('Guardar', 'Save')}</button><button type="button" onClick={() => setUnknown(null)}>{t('Cancelar', 'Cancel')}</button></div>
   </form>
  </div>}

  {product && <div className="inv-sheetpanel" role="dialog" aria-label={pname(product, es)}>
   <button className="inv-close" aria-label={t('Cerrar', 'Close')} onClick={() => setSel(null)}><X size={22}/></button>
   <code>{product.code}</code>
   <h3>{pname(product, es)}</h3>
   <p className="inv-onhand"><b>{product.stock}</b><span>{t('en existencia', 'on hand')}{product.loc ? ` · ${product.loc}` : ''} · {t('mín', 'min')} {product.min}</span></p>
   <div className="inv-qty" role="group" aria-label={t('Cantidad', 'Quantity')}>
    <button aria-label={t('Menos', 'Less')} disabled={qty === null || qty <= (counting ? 0 : 1)} onClick={() => qty !== null && editQty(String(qty - 1))}><Minus size={26} weight="bold"/></button>
    <input type="number" inputMode="numeric" min={counting ? 0 : 1} value={rawQty} aria-label={t('Cantidad', 'Quantity')} aria-invalid={qty === null} aria-describedby={qty === null ? 'inv-qty-error' : undefined} onChange={e => editQty(e.target.value)}/>
    <button aria-label={t('Más', 'More')} disabled={qty === null || qty === Number.MAX_SAFE_INTEGER} onClick={() => qty !== null && editQty(String(qty + 1))}><Plus size={26} weight="bold"/></button>
   </div>
   {qty === null && <p id="inv-qty-error" role="status">{counting ? t('Escribe un número entero desde cero.', 'Enter a whole number, zero or more.') : t('Escribe un número entero mayor que cero.', 'Enter a positive whole number.')}</p>}
   {counting
    ? <div className="inv-two"><button className="inv-big dw-primary" disabled={qty === null} onClick={confirmCount}>{qty === null ? t('Guardar conteo', 'Save count') : t(`Hay ${qty}`, `${qty} on hand`)}</button><button className="inv-big" onClick={() => { setCounting(false); setQty('1'); }}>{t('Cancelar', 'Cancel')}</button></div>
    : <div className="inv-three"><button className="inv-big in" disabled={qty === null} onClick={() => move('in')}><ArrowDownLeft size={19}/>{t('Entra', 'In')}</button><button className="inv-big out" disabled={qty === null} onClick={() => move('out')}><ArrowUpRight size={19}/>{t('Sale', 'Out')}</button><button className="inv-big" onClick={startCount}><ListChecks size={19}/>{t('Contar', 'Count')}</button></div>}
   {msg && <p className={`inv-msg${msg.ok ? '' : ' bad'}`} role="status">{msg.text}</p>}
   <details className="inv-more">
    <summary>{t('Más del producto', 'More about this product')}</summary>
    <label className="inv-field">{t('Nombre', 'Name')}<input value={pname(product, es)} maxLength={40} onChange={e => setField(product.code, { name: e.target.value })}/></label>
    <label className="inv-field">{t('Ubicación', 'Location')}<select value={product.loc ?? ''} onChange={e => setField(product.code, { loc: e.target.value || undefined })}><option value="">{t('Sin ubicación', 'No location')}</option>{locs.map(l => <option key={l.code} value={l.code}>{l.code} · {es ? l.es : l.en}</option>)}</select></label>
    <div className="inv-minbox">
     <p><span>{t('Mínimo fijo', 'Fixed minimum')}</span><input type="number" min={0} value={product.min} aria-label={t('Mínimo', 'Minimum')} onChange={e => setField(product.code, { min: Math.max(0, +e.target.value || 0) })}/></p>
     {sg ? <><p><span>{t('Mínimo sugerido', 'Suggested minimum')}</span><b>{sg.min}</b></p><small>{t(`Salieron ${sg.used} en ${sg.span} días × ${store.lead} días de reposición.`, `${sg.used} out over ${sg.span} days × ${store.lead} replenishment days.`)}</small><button disabled={sg.min === product.min} onClick={() => setField(product.code, { min: sg.min })}>{t(`Adoptar ${sg.min}`, `Adopt ${sg.min}`)}</button></>
      : <small>{t('Sin sugerencia: faltan salidas de los últimos 30 días.', 'No suggestion: not enough issues in the last 30 days.')}</small>}
    </div>
    <div className="inv-codes"><div className="inv-qr" role="img" aria-label={t(`QR de ${pname(product, es)}`, `QR for ${pname(product, es)}`)} dangerouslySetInnerHTML={{ __html: qrSvg(scanUrl(location.origin, product.code)) }}/>{printable(product.code) && <div className="inv-bc" dangerouslySetInnerHTML={{ __html: labelSvg(product) }}/>}</div>
    <ol className="inv-log">{store.moves.filter(m => m.code === product.code).slice(0, 5).map(m => <li key={m.id}><span className={m.delta > 0 ? 'up' : m.delta < 0 ? 'down' : ''}>{sign(m.delta)}</span>{kindName(m.mode)} · {t('saldo', 'balance')} {m.balance}<time>{when(m.at)}</time></li>)}</ol>
    <button className="inv-delete" onClick={() => remove(product)}><Trash size={20}/>{t('Borrar producto', 'Delete product')}</button>
   </details>
  </div>}

  <nav className="inv-bar" aria-label={t('Secciones', 'Sections')}>
   {([['scan', Barcode, t('Escanear', 'Scan')], ['stock', Package, t('Existencias', 'Stock')], ['count', ListChecks, t('Contar', 'Count')], ['more', SquaresFour, t('Más', 'More')]] as const).map(([k, Icon, label]) => <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => goTab(k)}><Icon size={23} weight={tab === k ? 'fill' : 'regular'}/>{label}{k === 'stock' && low.length > 0 && <em>{low.length}</em>}</button>)}
  </nav>
 </div>;
}
