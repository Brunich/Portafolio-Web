import {readTable,TABLE_ACCEPT} from './read-file';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Camera, WarningOctagon, Warning, Info, Clock, DotsSixVertical, ArrowRight, ListChecks, Plus, Play, Pause, X, GearSix, Repeat, ClockCounterClockwise } from '@phosphor-icons/react';
import './shift-handover.css';

// Entrega de turno: tablero de incidencias de calidad (abierta → en curso → cerrada) con historial de actividad.
// Sólo se cierra con responsable y foto de evidencia; cada severidad tiene su tiempo máximo (SLA)
// y al final sale el resumen para el siguiente turno. Se guarda en este navegador.
import { closeStats, exportRows, fmtHours, SEV_EN, RANK, SLA, H, sample, sampleLog, logShow, shiftNow, canMove, pendingOf, nextId, validLot, summaryText, isLate, repeats, DEFAULT_CONFIG, TURNO_KEY as KEY, INBOX_KEY, takeInbox } from './turno-logic';
import type { Status, Sev, Incident, Log, Config, Handover, InboxItem } from './turno-logic';
type Saved = { items: Incident[]; log: Log[]; cfg?: Config; handovers?: Handover[] };
const load = (): Saved => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? ''); if (Array.isArray(v.items)) return v; } catch { /* ejemplo */ } const items = sample(); return { items, log: sampleLog(items) }; };

function shrink(file: File): Promise<string> {
 return new Promise((ok, fail) => {
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => { const k = Math.min(1, 480 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', .72)); };
  img.onerror = fail; img.src = url;
 });
}

// Cuando una tarjeta cambia de columna, se desliza desde donde estaba (técnica FLIP).
function useFlip(dep: unknown) {
 const nodes = useRef(new Map<string, HTMLElement>()), last = useRef(new Map<string, DOMRect>());
 useLayoutEffect(() => {
  const still = document.documentElement.dataset.motion === 'paused' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const next = new Map<string, DOMRect>();
  nodes.current.forEach((el, id) => {
   const r = el.getBoundingClientRect(); next.set(id, r);
   const p = last.current.get(id);
   if (p && !still && (Math.abs(p.left - r.left) > 40)) el.animate([{ transform: `translate(${p.left - r.left}px, ${p.top - r.top}px) rotate(${p.left > r.left ? -1 : 1}deg)` }, { transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.16,1,.3,1)' });
  });
  last.current = next;
 }, [dep]);
 return (id: string) => (el: HTMLElement | null) => { if (el) nodes.current.set(id, el); else nodes.current.delete(id); };
}

// Lista editable de chips (líneas o personas). No deja borrar el último: el tablero necesita al menos uno.
function ChipEditor({ label, items, onChange, placeholder, es }: { label: string; items: string[]; onChange: (v: string[]) => void; placeholder: string; es: boolean }) {
 const [v, setV] = useState('');
 const add = () => { const x = v.trim(); if (x && !items.some(i => i.toLowerCase() === x.toLowerCase())) onChange([...items, x]); setV(''); };
 return <fieldset className="sh-chipedit"><legend>{label}</legend>
  <ul>{items.map(i => <li key={i}>{i}{items.length > 1 && <button type="button" aria-label={es ? `Quitar ${i}` : `Remove ${i}`} onClick={() => onChange(items.filter(x => x !== i))}><X size={12} weight="bold"/></button>}</li>)}</ul>
  <div><input value={v} placeholder={placeholder} aria-label={es ? `Agregar a ${label.toLowerCase()}` : `Add to ${label.toLowerCase()}`} onChange={e => setV(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}/><button type="button" onClick={add}><Plus size={14} weight="bold"/>{es ? 'Agregar' : 'Add'}</button></div>
 </fieldset>;
}

export default function ShiftHandover({ lang }: { lang: 'es' | 'en' }) {
 const es = lang === 'es', t = (a: string, b: string) => (es ? a : b);
 const [state, setState] = useState(load);
 const { items, log } = state;
 const cfg = state.cfg ?? DEFAULT_CONFIG, handovers = state.handovers ?? [];
 // Las líneas de la configuración más las que ya traen las incidencias, para no esconder ninguna.
 const lines = [...new Set([...cfg.lines, ...items.map(i => i.line)])];
 const [setup, setSetup] = useState(false);
 const [draft, setDraft] = useState({ line: 'L2', lot: '', defect: '', sev: 'Mayor' as Sev });
 const [openId, setOpenId] = useState<string | null>(null);
 const [handed, setHanded] = useState<string | null>(null);
 const [copied, setCopied] = useState(false);
 const [err, setErr] = useState('');
 const [now, setNow] = useState(() => new Date());
 const [drag, setDrag] = useState<string | null>(null);
 const [over, setOver] = useState<Status | null>(null);
 const [shake, setShake] = useState<string | null>(null);
 const [adding, setAdding] = useState(false);
 // Reproducir: el turno avanza solo, como en la animación de la portada, con las mismas reglas que a mano.
 const [auto, setAuto] = useState(false);
 // Celular: una columna a la vista (pestañas). Filtros por línea y severidad, y «ver más» con muchas incidencias.
 const [tab, setTab] = useState<Status>('open');
 const [fLine, setFLine] = useState('');
 const [fSev, setFSev] = useState<Sev | ''>('');
 const [query, setQuery] = useState('');
 const [focus, setFocus] = useState<'all'|'unassigned'|'overdue'>('all');
 function resetFilters() { setQuery(''); setFLine(''); setFSev(''); setFocus('all'); }
 const [more, setMore] = useState<Status[]>([]);
 const PER_COL = 6;
 const file = useRef<HTMLInputElement>(null), target = useRef<string>(''), consoleEnd = useRef<HTMLOListElement>(null);
 const flip = useFlip(items.map(i => i.id + i.status).join());
 useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* sin espacio: sigue en memoria */ } }, [state]);
 useEffect(() => { const id = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(id); }, []);
 useEffect(() => { consoleEnd.current?.scrollTo({ top: 0, behavior: 'smooth' }); }, [log.length]);
 // Lo que mandó Reportes de producción entra como folio abierto al abrir Relevo, o al momento si las dos están abiertas.
 const itemsNow = useRef(items); itemsNow.current = items;
 const [arrived, setArrived] = useState<Incident[]>([]);
 useEffect(() => {
  const pull = () => {
   let box: InboxItem[] = [];
   try { box = JSON.parse(localStorage.getItem(INBOX_KEY) ?? '[]'); } catch { return; }
   if (!Array.isArray(box) || !box.some(x => !x.taken)) return;
   const r = takeInbox(itemsNow.current, box);
   try { localStorage.setItem(INBOX_KEY, JSON.stringify(r.inbox)); } catch { /* sin espacio: se reintenta al volver */ }
   itemsNow.current = r.items;
   setState(s => ({ ...s, items: [...r.added.filter(a => !s.items.some(i => i.id === a.id)), ...s.items], log: [...r.added.map(a => ({ at: Date.now(), id: a.id, tone: 'new' as const, text: `${t('recibida de Reportes de producción', 'received from Production reports')} · ${a.line} · ${t('lote', 'batch')} ${a.lot} · ${(es ? a.sev : SEV_EN[a.sev]).toUpperCase()}` })), ...s.log].slice(0, 40) }));
   setArrived(a => [...r.added, ...a]); setTab('open');
  };
  pull();
  const onStorage = (e: StorageEvent) => { if (e.key === INBOX_KEY) pull(); };
  addEventListener('storage', onStorage); addEventListener('focus', pull);
  return () => { removeEventListener('storage', onStorage); removeEventListener('focus', pull); };
 }, []); // eslint-disable-line react-hooks/exhaustive-deps

 const note = (id: string, text: string, tone: Log['tone']) => setState(s => ({ ...s, log: [{ at: Date.now(), id, text, tone }, ...s.log].slice(0, 40) }));
 const patch = (id: string, p: Partial<Incident>) => { setState(s => ({ ...s, items: s.items.map(i => i.id === id ? { ...i, ...p } : i) })); setHanded(null); };
 const label: Record<Status, string> = { open: t('Abiertas', 'Open'), doing: t('En curso', 'In progress'), closed: t('Cerradas', 'Closed') };
 const age = (i: Incident) => (Date.now() - i.at) / H;
 const ago = (at: number) => { const m = Math.max(1, Math.round((Date.now() - at) / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
 const clock = (d: Date | number) => new Date(d).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
 const pending = pendingOf(items);
 const orphan = pending.filter(i => !i.owner).length;
 const late = pending.filter(i => isLate(i)).length;
 const normalize = (text:string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
 const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
 const filtering = Boolean(terms.length || fLine || fSev || focus !== 'all');
 const visible = items.filter(i => {
  if ((fLine && i.line !== fLine) || (fSev && i.sev !== fSev)) return false;
  if (focus === 'unassigned' && (i.owner || i.status === 'closed')) return false;
  if (focus === 'overdue' && !isLate(i, now.getTime())) return false;
  if (!terms.length) return true;
  const text = normalize([i.id, i.line, i.lot, i.defect, i.owner, i.action].join(' '));
  return terms.every(term => text.includes(term));
 });
 const shift = shiftNow(now);
 // Se redondea en minutos y luego se parte en horas; si no, salía «4 h 60 min».
 const leftMin = Math.round(shift.left * 60);
 const closedNow = items.filter(i => i.status === 'closed');
 const stats = closeStats(items);
 const rep = repeats(items);
 async function exportExcel(rows = items) {
  const XLSX = await import('xlsx'); const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(exportRows(rows, es)), t('Incidencias', 'Incidents'));
  XLSX.writeFile(wb, `incidencias_${new Date().toISOString().slice(0, 7)}.xlsx`);
 }

 // Mover una incidencia de columna, con las mismas reglas que el formulario.
 function move(i: Incident, to: Status) {
  const ok = canMove(i, to);
  if (!ok.ok) {
   if (ok.why === 'same') return;
   setShake(i.id); setTimeout(() => setShake(null), 600); setOpenId(i.id);
   note(i.id, ok.why === 'evidence' ? t('no se puede cerrar: falta evidencia', 'cannot close: no evidence') : to === 'closed' ? t('no se puede cerrar: falta responsable', 'cannot close: no owner') : t('requiere responsable para iniciar', 'owner required to start'), 'err');
   return;
  }
  patch(i.id, { status: to, closedAt: to === 'closed' ? Date.now() : undefined });
  note(i.id, to === 'closed' ? t(`cerrada por ${i.owner} con evidencia`, `closed by ${i.owner} with evidence`) : to === 'doing' ? (i.status === 'closed' ? t('reabierta', 'reopened') : t('en curso', 'in progress')) : t('devuelta a abiertas', 'returned to open'), to === 'closed' ? 'ok' : 'move');
  if (to === 'closed') setOpenId(null);
 }
 function add(e: React.FormEvent) {
  e.preventDefault();
  if (!draft.defect.trim()) return setErr(t('Falta el defecto.', 'Defect is required.'));
  if (!validLot(draft.lot)) return setErr(t('Lote: mínimo 3 caracteres (letras, números o guiones).', 'Batch: at least 3 characters (letters, digits or dashes).'));
  setAdding(false); setTab('open');
  const id = nextId(items);
  const line = lines.includes(draft.line) ? draft.line : lines[0];
  setState(s => ({ ...s, items: [{ id, line, lot: draft.lot, defect: draft.defect.trim(), sev: draft.sev, status: 'open', owner: '', action: '', photo: '', at: Date.now() }, ...s.items], log: [{ at: Date.now(), id, tone: 'new' as const, text: `${t('registrada', 'logged')} · ${line} · ${t('lote', 'batch')} ${draft.lot} · ${(es ? draft.sev : SEV_EN[draft.sev]).toUpperCase()}` }, ...s.log].slice(0, 40) }));
  resetFilters(); setTab('open'); setDraft({ ...draft, lot: '', defect: '' }); setErr(''); setHanded(null);
 }
 async function attach(f: File | undefined) { if (!f) return; try { patch(target.current, { photo: await shrink(f) }); note(target.current, t('evidencia adjunta', 'evidence attached'), 'info'); } catch { setErr(t('No se pudo leer la foto.', 'Could not read the photo.')); } }
 const summary = () => summaryText(items, es);
 async function copy() { try { await navigator.clipboard.writeText(summary()); setCopied(true); } catch { setCopied(false); } }
 const SevIcon = ({ s }: { s: Sev }) => s === 'Crítica' ? <WarningOctagon size={15} weight="fill"/> : s === 'Mayor' ? <Warning size={15} weight="fill"/> : <Info size={15} weight="fill"/>;
 // Un paso del turno: asigna la abierta más grave, adjunta la evidencia de la que va en curso o la cierra.
 function step() {
  const doing = items.find(i => i.status === 'doing' && i.owner);
  if (doing && !doing.photo) { patch(doing.id, { photo: 'demo' }); note(doing.id, t('evidencia adjunta', 'evidence attached'), 'info'); return true; }
  if (doing) { move(doing, 'closed'); setTab('closed'); return true; }
  const open = items.filter(i => i.status === 'open').sort((a, b) => RANK[a.sev] - RANK[b.sev] || a.at - b.at)[0];
  if (!open) return false;
  const owner = open.owner || cfg.people[(Number(open.id.slice(4)) || 0) % cfg.people.length];
  patch(open.id, { owner, status: 'doing' }); note(open.id, t(`asignada a ${owner} · en curso`, `assigned to ${owner} · in progress`), 'move'); setTab('doing');
  return true;
 }
 useEffect(() => { if (!auto) return; const id = setTimeout(() => { if (!step()) setAuto(false); }, 1400); return () => clearTimeout(id); }, [auto, items]); // eslint-disable-line react-hooks/exhaustive-deps

 const [newCases,setPending]=useState<Incident[]>([]);
 const [report,setReport]=useState('');
 async function importSheet(f?:File){
  if(!f)return;
  setPending([]);setReport('');
  try{
   if(f.size>5000000)throw Error();
   const {headers,rows}=await readTable(f);
   const cols=[/^(línea|linea|line)$/i,/^(lot|lote|batch)$/i,/^(defect|defecto)$/i,/^(severity|severidad)$/i].map(re=>headers.findIndex(h=>re.test(h.trim())));
   if(cols.includes(-1)||!rows.length||rows.length>500)throw Error();
   const batch=rows.map((r,i)=>{
    const [line,lot,defect,level]=cols.map(j=>r[j]?.trim()||'');
    const sev:Sev|undefined=/^(critical|cr[ií]tica)$/i.test(level)?'Crítica':/^(mayor|major)$/i.test(level)?'Mayor':/^(minor|menor)$/i.test(level)?'Menor':undefined;
    if(!line||line.length>40||!validLot(lot)||!defect||defect.length>240||!sev)throw Error(String(i+2));
    return {line,lot,defect,sev,status:'open' as const,at:Date.now(),id:'',owner:'',action:'',photo:''};
   });
   const key=(item:Incident)=>JSON.stringify([item.line,item.lot,item.defect]).toLowerCase();
   const seen=new Set(items.map(key));
   const unique=batch.filter(item=>{const k=key(item);if(seen.has(k))return false;seen.add(k);return true});
   setPending(unique);setReport(t('Nuevas','New')+' '+unique.length+' · '+t('Repetidas','Duplicates')+' '+(batch.length-unique.length));
  }catch(e){setReport(t('Revisa el archivo y las columnas.','Check file and columns.')+(e instanceof Error&&/^\d+$/.test(e.message)?t(' Fila ',' Row ')+e.message:''))}
 }
 function acceptSheet(){
  setState(s=>{
   const first=Number(nextId(s.items).slice(4));
   const added=newCases.map((it,i)=>({...it,id:'INC-'+(first+i)}));
   return {...s,items:[...added,...s.items],log:[...added.map(it=>({at:it.at,id:it.id,tone:'new' as const,text:t('Importada','Imported')+' · '+it.line+' · '+it.lot})),...s.log].slice(0,40)};
  });
  setReport(t('Importadas','Imported')+' '+newCases.length);setPending([]);setTab('open');resetFilters();
 }
 return <div className="sh">
  <details className="shift-import"><summary>{t('Importar incidencias abiertas','Import open incidents')}</summary>
   <p>{t('Agrega hasta 500 folios nuevos. Se conservan los anteriores. Columnas','Add up to 500 new cases. Existing cases stay on the board. Columns')} · {t('Línea, Lote, Defecto, Severidad (Crítica, Mayor o Menor)','Line, Batch, Defect, Severity (Critical, Major or Minor)')}</p>
   <input type="file" aria-label="CSV / Excel" accept={TABLE_ACCEPT} onChange={e=>{void importSheet(e.target.files?.[0]);e.target.value=''}}/>
   <a download="incidencias.csv" href="data:text/csv,Line%2CBatch%2CDefect%2CSeverity%0AL1%2CAB-101%2CScratch%2CMinor">{t('Plantilla','Template')}</a>
   <p role="status">{report}</p>
   {newCases.length>0&&<><p>{newCases.slice(0,3).map(i=>i.line+' · '+i.lot+' · '+i.defect).join(' / ')}</p><button onClick={acceptSheet}>{t('Confirmar importación','Confirm import')}</button></>}
  </details>
  <header className="sh-top">
   <div><span className="sh-kicker">{t('Planta de ensamble · Calidad', 'Assembly plant · Quality')}</span><strong>{t('Incidencias del turno', 'Shift incidents')}</strong></div>
   <div className="sh-clock" aria-label={t('Reloj del turno', 'Shift clock')}>
    <span className="sh-time">{clock(now)}</span>
    <span className="sh-shift">{t(`Turno ${shift.name.toLowerCase()}`, `${shift.name} shift`)} · {t(`entrega al ${shift.next} en ${Math.floor(leftMin / 60)} h ${String(leftMin % 60).padStart(2, '0')} min`, `handover in ${Math.floor(leftMin / 60)} h ${String(leftMin % 60).padStart(2, '0')} min`)}</span>
    <span className="sh-progress"><i style={{ width: `${shift.progress * 100}%` }}/></span>
   </div>
  </header>

  <div className="sh-bar">
   <button type="button" className="sh-add" aria-expanded={adding} onClick={() => setAdding(a => !a)}>{adding ? <X size={16} weight="bold"/> : <Plus size={16} weight="bold"/>}{adding ? t('Cancelar', 'Cancel') : t('Nueva incidencia', 'New incident')}</button>
   <button type="button" className="sh-auto" aria-pressed={auto} onClick={() => setAuto(a => !a)}>{auto ? <Pause size={16} weight="fill"/> : <Play size={16} weight="fill"/>}{auto ? t('Pausar', 'Pause') : t('Reproducir turno', 'Play the shift')}</button>
   <button type="button" className="sh-gear" aria-expanded={setup} onClick={() => setSetup(o => !o)}><GearSix size={16} weight="bold"/>{t('Líneas y personas', 'Lines and people')}</button>
   {late > 0 && <span className="sh-late-chip"><WarningOctagon size={15} weight="fill" aria-hidden="true"/>{t(`${late} fuera de tiempo`, `${late} overdue`)}</span>}
  </div>
  {stats.avg !== null && <p className="sh-speed"><Clock size={16} weight="fill" aria-hidden="true"/>{t('Cierre promedio', 'Average close')} <b>{fmtHours(stats.avg)}</b><span>{t(`${stats.onTime} de ${stats.n} dentro de tiempo`, `${stats.onTime} of ${stats.n} on time`)}</span>{stats.bySev.filter(([, h]) => h !== null).map(([s, h]) => <em key={s}>{es ? s : SEV_EN[s]} {fmtHours(h!)}</em>)}</p>}

  {setup && <div className="sh-setup">
   <ChipEditor es={es} label={t('Líneas', 'Lines')} placeholder={t('Ej. Pintura 2', 'e.g. Paint 2')} items={cfg.lines} onChange={v => setState(s => ({ ...s, cfg: { ...cfg, lines: v } }))}/>
   <ChipEditor es={es} label={t('Responsables', 'Owners')} placeholder={t('Ej. J. Pérez', 'e.g. J. Smith')} items={cfg.people} onChange={v => setState(s => ({ ...s, cfg: { ...cfg, people: v } }))}/>
   <p>{t('Los cambios no modifican incidencias ya registradas.', 'Changes do not modify incidents already logged.')}</p>
  </div>}
  {arrived.length > 0 && <section className="sh-repeat sh-inbox" role="status" aria-labelledby="sh-inbox-h">
   <h3 id="sh-inbox-h"><ArrowRight size={17} weight="bold" aria-hidden="true"/>{t(`${arrived.length} recibidas de Reportes de producción`, `${arrived.length} received from Production reports`)}</h3>
   <ul>{arrived.slice(0, 4).map(a => <li key={a.id}><b>{a.defect}</b><span>{a.id} · {a.line} · {t('lote', 'batch')} {a.lot}</span></li>)}</ul>
   <p>{t('En Abiertas, sin responsable.', 'In Open, no owner.')} <button type="button" className="sh-reset" onClick={() => setArrived([])}>{t('Entendido', 'Got it')}</button></p>
  </section>}
  {rep.length > 0 && <section className="sh-repeat" aria-labelledby="sh-repeat-h">
   <h3 id="sh-repeat-h"><Repeat size={17} weight="bold" aria-hidden="true"/>{t('Se repite en los últimos 7 días', 'Repeating in the last 7 days')}</h3>
   <ul>{rep.slice(0, 4).map(r => <li key={r.line + r.defect}><b>{r.defect}</b><span>{r.line} · {t(`${r.count} veces`, `${r.count} times`)} · {r.ids.join(', ')}</span></li>)}</ul>
   <p>{t('Defecto recurrente: abrir análisis de causa raíz (8D) en la línea.', 'Recurring defect: open a root-cause analysis (8D) on the line.')}</p>
  </section>}
  {adding && <form className="sh-new" onSubmit={add}>
   <label>{t('Línea', 'Line')}<select value={lines.includes(draft.line) ? draft.line : lines[0]} onChange={e => setDraft({ ...draft, line: e.target.value })}>{lines.map(l => <option key={l}>{l}</option>)}</select></label>
   <label>{t('Lote', 'Batch')}<input value={draft.lot} autoCapitalize="characters" placeholder="A-2311" onChange={e => setDraft({ ...draft, lot: e.target.value })}/></label>
   <label className="grow">{t('Defecto', 'Defect')}<input value={draft.defect} placeholder={t('Ej. soldadura incompleta', 'e.g. incomplete weld')} onChange={e => setDraft({ ...draft, defect: e.target.value })}/></label>
   <fieldset className="sh-sevpick"><legend>{t('Severidad', 'Severity')}</legend>{(['Crítica', 'Mayor', 'Menor'] as Sev[]).map(s => <button type="button" key={s} className={`sev-${RANK[s]}`} aria-pressed={draft.sev === s} onClick={() => setDraft({ ...draft, sev: s })}><SevIcon s={s}/>{es ? s : SEV_EN[s]}</button>)}</fieldset>
   <button type="submit" className="sh-log-it">{t('Registrar', 'Log it')}</button>
   {err && <p className="sh-err" role="alert">{err}</p>}
  </form>}
  <input ref={file} type="file" accept="image/*" capture="environment" hidden onChange={e => { void attach(e.target.files?.[0]); e.target.value = ''; }}/>

  <div className="sh-work">
   <div className="sh-search">
    <input type="search" aria-label={t('Buscar incidencias','Search incidents')} placeholder={t('Folio, lote, defecto o responsable','ID, batch, defect or owner')} value={query} onChange={e=>setQuery(e.target.value)}/>
    <select aria-label={t('Prioridad de revisión','Review queue')} value={focus} onChange={e=>{const value=e.target.value as typeof focus; setFocus(value); if(value==='unassigned')setTab('open');if(value==='overdue')setTab(pending.some(i=>i.status==='open'&&isLate(i))?'open':'doing')}}>
     <option value="all">{t('Todas las incidencias','All incidents')}</option>
     <option value="unassigned">{t('Sin responsable','Unassigned')} ({orphan})</option>
     <option value="overdue">{t('Fuera de tiempo','Overdue')} ({late})</option>
    </select>
    {filtering && <><span role="status">{visible.length} {t('de','of')} {items.length}</span>
     <button type="button" onClick={resetFilters}>{t('Limpiar filtros','Clear filters')}</button>
     {visible.length>0 && <button type="button" onClick={()=>void exportExcel(visible)}>{t('Exportar selección','Export selection')}</button>}</>}
   </div>
   <div className="sh-filters" role="group" aria-label={t('Filtrar incidencias', 'Filter incidents')}>
    {['', ...lines].map(l => <button type="button" key={l || 'all'} aria-pressed={fLine === l} onClick={() => setFLine(l)}>{l || t('Todas las líneas', 'All lines')}</button>)}
    <span aria-hidden="true"/>
    {(['', 'Crítica', 'Mayor', 'Menor'] as (Sev | '')[]).map(v => <button type="button" key={v || 'any'} aria-pressed={fSev === v} className={v ? `sev-${RANK[v]}` : ''} onClick={() => setFSev(v)}>{v ? (es ? v : SEV_EN[v]) : t('Toda severidad', 'Any severity')}</button>)}
   </div>
   <div className="sh-coltabs" role="tablist" aria-label={t('Columna', 'Column')}>{(['open', 'doing', 'closed'] as Status[]).map(c => <button type="button" role="tab" key={c} aria-selected={tab === c} className={`tab-${c}`} onClick={() => setTab(c)}>{label[c]}<b>{visible.filter(i => i.status === c).length}</b></button>)}</div>
   <div className="sh-board" data-tab={tab}>
    {(['open', 'doing', 'closed'] as Status[]).map(col => {
     const all = visible.filter(i => i.status === col).sort((a, b) => col === 'closed' ? b.at - a.at : RANK[a.sev] - RANK[b.sev] || a.at - b.at); // cerradas: lo más reciente arriba
     const list = more.includes(col) ? all : all.slice(0, PER_COL);
     return <section key={col} className={`sh-col c-${col}${over === col ? ' is-over' : ''}`} aria-label={label[col]}
      onDragOver={e => { if (drag) { e.preventDefault(); setOver(col); } }} onDragLeave={() => setOver(o => o === col ? null : o)}
      onDrop={e => { e.preventDefault(); setOver(null); const i = items.find(x => x.id === drag); if (i) move(i, col); setDrag(null); }}>
      <h3><i aria-hidden="true"/>{label[col]}<span key={all.length}>{all.length}</span></h3>
      {!all.length && <p className="sh-empty">{col === 'closed' ? t('Sin incidencias cerradas.', 'No closed incidents.') : t('Sin incidencias.', 'No incidents.')}</p>}
      {list.map(i => {
       const open = openId === i.id, pct = Math.min(1, age(i) / SLA[i.sev]), overdue = col !== 'closed' && pct >= 1;
       return <article key={i.id} ref={flip(i.id)} className={`sh-card sev-${RANK[i.sev]}${open ? ' is-open' : ''}${overdue ? ' is-late' : ''}${shake === i.id ? ' is-shake' : ''}${drag === i.id ? ' is-drag' : ''}`}
        draggable onDragStart={e => { setDrag(i.id); e.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => { setDrag(null); setOver(null); }}>
        <button className="sh-card-head" aria-expanded={open} onClick={() => setOpenId(open ? null : i.id)}>
         <span className="sh-row1"><span className="sh-sev"><SevIcon s={i.sev}/>{es ? i.sev : SEV_EN[i.sev]}</span><code>{i.id}</code><DotsSixVertical className="sh-grip" size={16} aria-hidden="true"/></span>
         <strong>{i.defect}</strong>
         <span className="sh-chips"><span>{i.line}</span><span>{t('lote', 'batch')} {i.lot}</span></span>
         {col !== 'closed' && <span className={`sh-sla${overdue ? ' late' : ''}`}><Clock size={13}/><span className="sh-sla-bar"><i style={{ width: `${pct * 100}%` }}/></span><em>{overdue ? t(`fuera de tiempo · ${ago(i.at)}`, `overdue · ${ago(i.at)}`) : `${ago(i.at)} / ${SLA[i.sev]} h`}</em></span>}
         <span className="sh-who">{i.owner ? <i title={i.owner}>{i.owner.replace(/[^A-ZÁÉÍÓÚÑ]/g, '').slice(0, 2)}</i> : <em>{t('sin responsable', 'no owner')}</em>}{i.owner && <small>{i.owner}</small>}{i.photo && <Camera className="sh-cam" size={16} weight="fill" aria-label={t('Con evidencia', 'With evidence')}/>}</span>
        </button>
        {!open && col !== 'closed' && <button type="button" className={`sh-next to-${col === 'open' ? 'doing' : 'closed'}`} onClick={() => move(i, col === 'open' ? 'doing' : 'closed')}>{col === 'open' ? t('Pasar a en curso', 'Move to in progress') : t('Cerrar', 'Close')}<ArrowRight size={14} weight="bold"/></button>}
        {open && col !== 'closed' && <div className="sh-edit">
         <label>{t('Responsable', 'Owner')}<select value={i.owner} onChange={e => { const o = e.target.value; patch(i.id, { owner: o, status: o ? 'doing' : 'open' }); note(i.id, o ? t(`asignada a ${o} · en curso`, `assigned to ${o} · in progress`) : t('sin responsable', 'unassigned'), 'move'); }}><option value="">{t('Sin asignar', 'Unassigned')}</option>{[...new Set([...cfg.people, ...(i.owner ? [i.owner] : [])])].map(o => <option key={o}>{o}</option>)}</select></label>
         <label>{t('Siguiente acción', 'Next action')}<input value={i.action} placeholder={t('Acción y fecha compromiso', 'Action and due date')} onChange={e => patch(i.id, { action: e.target.value })} onBlur={e => e.target.value && note(i.id, `${t('acción', 'action')}: ${e.target.value}`, 'info')}/></label>
         <div className="sh-evidence">
          {i.photo && i.photo !== 'demo' ? <img src={i.photo} alt={t('Evidencia', 'Evidence')}/> : i.photo ? <span className="sh-demo-photo">{t('foto de ejemplo', 'sample photo')}</span> : null}
          <button type="button" onClick={() => { target.current = i.id; file.current?.click(); }}><Camera size={16}/>{i.photo ? t('Cambiar foto', 'Change photo') : t('Tomar foto de evidencia', 'Take evidence photo')}</button>
         </div>
         <button type="button" className="sh-close" disabled={!i.photo || !i.owner} onClick={() => move(i, 'closed')}>
          {!i.owner ? t('Falta responsable', 'Owner required') : !i.photo ? t('Sin evidencia no se cierra', 'No evidence, no closing') : t('Cerrar incidencia', 'Close incident')}</button>
        </div>}
        {open && col === 'closed' && <div className="sh-edit"><p className="sh-closed">{i.owner} · {i.action || t('sin nota', 'no note')}</p>{i.photo && i.photo !== 'demo' && <img className="sh-proof" src={i.photo} alt={t('Evidencia', 'Evidence')}/>}<button type="button" onClick={() => move(i, 'doing')}>{t('Reabrir', 'Reopen')}</button></div>}
       </article>;
      })}
      {all.length > PER_COL && <button type="button" className="sh-more" onClick={() => setMore(m => m.includes(col) ? m.filter(x => x !== col) : [...m, col])}>{more.includes(col) ? t('Ver menos', 'Show fewer') : t(`Ver ${all.length - PER_COL} más`, `Show ${all.length - PER_COL} more`)}</button>}
     </section>;
    })}
   </div>

   <aside className="sh-console" aria-label={t('Bitácora del turno', 'Shift log')}>
    <header><ListChecks size={16}/><span>{t('Actividad del turno', 'Shift activity')} · {shift.name.toLowerCase()}</span></header>
    <ol ref={consoleEnd} aria-live="polite">
     {log.map((l, n) => <li key={l.at + l.id + n} className={`t-${l.tone}`}><time>{clock(l.at)}</time><span>{l.id}</span><p>{logShow(l.text, es)}</p></li>)}
    </ol>
   </aside>
  </div>

  <div className="sh-hand">
   <button type="button" className="sh-go" onClick={() => { setHanded(new Date().toLocaleTimeString(es ? 'es-MX' : 'en-US', { hour: '2-digit', minute: '2-digit' })); setCopied(false); note('TURNO', t(`entregado con ${pending.length} pendientes`, `handed over with ${pending.length} open`), 'ok');
    const at = Date.now(), h: Handover = { at, shift: shift.name, pending: pending.length, late, orphan, closed: items.filter(i => i.closedAt && at - i.closedAt <= 8 * H).length, text: summary() };
    setState(s => ({ ...s, handovers: [h, ...(s.handovers ?? [])].slice(0, 30) })); }}>{t('Entregar turno', 'Hand over shift')}<ArrowRight size={18}/></button>
   <button type="button" className="sh-reset" onClick={() => void exportExcel()}>{t('Exportar Excel', 'Export Excel')}</button>
   <button type="button" className="sh-reset" onClick={() => { const items = sample(); setState(s => ({ ...s, items, log: sampleLog(items) })); setHanded(null); setOpenId(null); resetFilters(); }}>{t('Restaurar ejemplo', 'Reset sample')}</button>
   
   {handed && <div className="sh-summary" role="status">
    <header><strong>{t(`Para el turno ${shift.next} · ${handed}`, `For the next shift · ${handed}`)}</strong><span>{t(`${pending.length} pendientes`, `${pending.length} open`)}{orphan ? t(` · ${orphan} sin responsable`, ` · ${orphan} without owner`) : ''}{late ? t(` · ${late} fuera de tiempo`, ` · ${late} overdue`) : ''}</span></header>
    <ol>{pending.map((i, n) => <li key={i.id} style={{ ['--i' as string]: n }} className={i.owner ? '' : 'no-owner'}><span className={`sh-sev sev-${RANK[i.sev]}`}><SevIcon s={i.sev}/>{es ? i.sev : SEV_EN[i.sev]}</span><b>{i.defect}</b><small>{i.id} · {i.line} · {i.owner || t('sin responsable', 'no owner')}{i.action ? ` · ${i.action}` : ''}</small></li>)}</ol>
    {!pending.length && <p>{t('Sin pendientes.', 'No pending items.')}</p>}
    {closedNow.length > 0 && <><p className="sh-sum-sub">{t(`Cerradas con evidencia (${closedNow.length})`, `Closed with evidence (${closedNow.length})`)}</p>
     <ul className="sh-proofs">{closedNow.map(i => <li key={i.id}>{i.photo && i.photo !== 'demo' ? <img src={i.photo} alt={t(`Evidencia de ${i.id}`, `Evidence for ${i.id}`)}/> : <span className="sh-demo-photo">{t('foto', 'photo')}</span>}<b>{i.defect}</b><small>{i.id} · {i.line} · {i.owner}</small></li>)}</ul></>}
    <div className="sh-send"><button type="button" onClick={() => window.print()}>{t('Imprimir o guardar PDF', 'Print or save PDF')}</button><button type="button" onClick={copy}>{copied ? t('Copiado', 'Copied') : t('Copiar resumen', 'Copy summary')}</button><a href={`https://wa.me/?text=${encodeURIComponent(summary())}`} target="_blank" rel="noreferrer">{t('Enviar por WhatsApp', 'Send via WhatsApp')}</a></div>
   </div>}
  </div>
  {handovers.length > 0 && <section className="sh-history" aria-label={t('Entregas anteriores', 'Previous handovers')}>
   <h3><ClockCounterClockwise size={17} weight="bold" aria-hidden="true"/>{t('Entregas anteriores', 'Previous handovers')}</h3>
   <ol>{handovers.map(h => <li key={h.at}><details><summary><time>{new Date(h.at).toLocaleString(es ? 'es-MX' : 'en-US', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time><span>{t(`Turno ${h.shift.toLowerCase()}`, `${h.shift} shift`)}</span><b>{t(`${h.pending} pendientes`, `${h.pending} open`)}</b>{h.late > 0 && <em>{t(`${h.late} fuera de tiempo`, `${h.late} overdue`)}</em>}<small>{t(`${h.closed} cerradas en el turno`, `${h.closed} closed this shift`)}</small></summary><pre>{h.text}</pre></details></li>)}</ol>
  </section>}
  
 </div>;
}
