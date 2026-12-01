import { useEffect, useMemo, useRef, useState } from 'react';
import * as S from './sellos-logic';
import './sellos-app.css';

// Sellito completo en el navegador: lo que ve el cliente, la caja con su código, el panel del dueño
// y la configuración. Todo se guarda en este dispositivo; no hay servidor ni cuentas.
type Lang = 'es' | 'en';
type Tab = 'caja' | 'panel' | 'negocio';
type Msg = { tone: 'ok' | 'bad' | 'info'; text: string } | null;

const load = (): S.Store => { try { return S.parseStore(localStorage.getItem(S.STORE_KEY), Date.now()); } catch { return S.newStore(Date.now()); } };

// Ancho real del contenedor: las gráficas se dibujan a su tamaño para que la letra no se encoja en el celular.
function useWidth() {
 const ref = useRef<HTMLDivElement>(null);
 const [w, setW] = useState(320);
 useEffect(() => {
  const el = ref.current; if (!el) return;
  const read = () => setW(Math.max(220, Math.floor(el.clientWidth)));
  read();
  const ro = new ResizeObserver(read); ro.observe(el);
  return () => ro.disconnect();
 }, []);
 return [ref, w] as const;
}

export default function Sellito({ lang }: { lang: Lang }) {
 const es = lang === 'es', t = (a: string, b: string) => es ? a : b;
 const [store, setStore] = useState(load);
 const [tab, setTab] = useState<Tab>('caja');
 const [, tick] = useState(0);
 const [step, setStep] = useState<'idle' | 'code'>('idle');
 const [input, setInput] = useState('');
 const [msg, setMsg] = useState<Msg>(null);
 const [draft, setDraft] = useState<S.Config>(store.config);
 const [fresh, setFresh] = useState(-1);
 const [flash, setFlash] = useState(false);
 const cfg = store.config;
 const now = Date.now() + store.offset;
 const me = store.customers.find(c => c.id === store.selected) ?? store.customers[0];

 useEffect(() => { try { localStorage.setItem(S.STORE_KEY, JSON.stringify(store)); } catch { /* sin almacenamiento: la sesión vive sólo en esta pestaña */ } }, [store]);
 useEffect(() => { const id = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(id); }, []);
 useEffect(() => { setStep('idle'); setInput(''); setMsg(null); setFresh(-1); }, [store.selected]);
 useEffect(() => { if (!flash) return; const id = setTimeout(() => setFlash(false), 900); return () => clearTimeout(id); }, [flash]);

 const fmtDay = (ms: number) => new Date(ms).toLocaleDateString(es ? 'es-MX' : 'en-US', { day: 'numeric', month: 'short' });
 const fmtTime = (ms: number) => new Date(ms).toLocaleTimeString(es ? 'es-MX' : 'en-US', { hour: '2-digit', minute: '2-digit' });
 const wait = (ms: number) => { const m = Math.ceil(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`; };

 const why = (r: S.Reason, o: { waitMs?: number; left?: number } = {}) => ({
  ventana: t(`Ya tienes un sello de hace poco. El siguiente puede ser en ${wait(o.waitMs ?? 0)}.`, `You already got a stamp a moment ago. The next one can be in ${wait(o.waitMs ?? 0)}.`),
  codigo: t(`Ese código no es. ${o.left ? `Te quedan ${o.left} intento${o.left > 1 ? 's' : ''}.` : ''}`, `That code is wrong. ${o.left ? `${o.left} attempt${o.left > 1 ? 's' : ''} left.` : ''}`),
  bloqueo: t(`Demasiados intentos. Espera ${Math.ceil((o.waitMs ?? 0) / 1000)} s.`, `Too many attempts. Wait ${Math.ceil((o.waitMs ?? 0) / 1000)} s.`),
  llena: t('Tu tarjeta está llena: pide el canje del premio.', 'Your card is full: ask to redeem the reward.'),
  pedido: t('Ya pediste el canje. Espera a que el cajero lo confirme.', 'You already asked to redeem. Wait for the cashier to confirm.'),
 })[r];

 function tap() {
  const r = S.tapChip(store, me.id, now);
  setStore(r.store);
  if (r.verdict.ok) { setStep('code'); setMsg({ tone: 'info', text: t('Chip leído. Pídele al cajero el código de la pantalla de Caja.', 'Chip read. Ask the cashier for the code on the Cashier screen.') }); }
  else setMsg({ tone: 'bad', text: why(r.verdict.why, { waitMs: r.verdict.waitMs }) });
 }
 function submit(e: React.FormEvent) {
  e.preventDefault();
  const r = S.enterCode(store, me.id, input, now);
  setStore(r.store); setInput('');
  if (r.result === 'ok') { const c = r.store.customers.find(x => x.id === me.id)!; setStep('idle'); setFresh(c.stamps - 1); setMsg({ tone: 'ok', text: c.stamps >= c.goal ? t('¡Tarjeta completa! Ya puedes canjear tu premio.', 'Card complete! You can redeem your reward.') : t(`Sello ${c.stamps} de ${c.goal}. Te faltan ${c.goal - c.stamps}.`, `Stamp ${c.stamps} of ${c.goal}. ${c.goal - c.stamps} to go.`) }); }
  else { if (r.result !== 'codigo') setStep('idle'); setMsg({ tone: 'bad', text: why(r.result, { waitMs: r.waitMs, left: r.left }) }); }
 }
 const advance = (ms: number) => { setStore(s => ({ ...s, offset: s.offset + ms })); setMsg(null); };
 const reset = () => { const s = S.newStore(Date.now()); setStore(s); setDraft(s.config); setMsg(null); setStep('idle'); };
 const full = me.stamps >= me.goal;
 const code = S.currentCode(cfg.name, now);
 const waiting = store.customers.filter(c => c.asked && c.stamps >= c.goal);

 const stats = useMemo(() => {
  const evs = store.events;
  const days = S.visitsByDay(evs, now), cs = S.customersIn(evs, now), peak = S.peakHour(S.hoursHist(evs, now)), cards = S.cardStats(evs);
  return { days, total: days.reduce((a, d) => a + d.n, 0), cs, peak, cards, weeks: S.weekly(evs, now), hours: S.hoursHist(evs, now), rej: S.rejectsIn(evs, now) };
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [store.events, Math.floor(now / S.HOUR)]);

 const describe = (e: S.Ev) => {
  const who = e.name;
  if (e.kind === 'sello') return t(`${who} sumó el sello ${e.n}${e.full ? ' y llenó la tarjeta' : ''}`, `${who} got stamp ${e.n}${e.full ? ' and filled the card' : ''}`);
  if (e.kind === 'canje-pedido') return t(`${who} pidió canjear el premio`, `${who} asked to redeem the reward`);
  if (e.kind === 'canje') return t(`${who} recibió: ${cfg.prize}`, `${who} received: ${cfg.prize}`);
  if (e.kind === 'llena') return t(`${who} quedó con la tarjeta llena al cambiar la meta`, `${who}’s card became full after the goal changed`);
  const r = e.why ?? 'ventana';
  return `${t('Rechazado', 'Rejected')} · ${who} · ${({ ventana: t('sello repetido', 'repeated stamp'), codigo: t('código incorrecto', 'wrong code'), bloqueo: t('bloqueado por intentos', 'locked after attempts'), llena: t('tarjeta llena', 'card full'), pedido: t('canje ya pedido', 'redeem already asked') })[r]}`;
 };
 const recent = [...store.events].slice(-8).reverse();

 const dirty = JSON.stringify(S.normalizeConfig(draft)) !== JSON.stringify(cfg);
 const tabs: [Tab, string][] = [['caja', t('Cliente y caja', 'Customer and cashier')], ['panel', t('Panel del dueño', 'Owner dashboard')], ['negocio', t('Mi negocio', 'My business')]];

 return <div className="sl">
  <div className="sl-tabs" role="tablist" aria-label={t('Vistas de Sellito', 'Sellito views')}>
   {tabs.map(([k, label]) => <button key={k} role="tab" id={`sl-tab-${k}`} aria-selected={tab === k} aria-controls={`sl-p-${k}`} onClick={() => setTab(k)}>{label}{k === 'caja' && waiting.length > 0 && <b className="sl-dot" aria-label={t(`${waiting.length} canje por confirmar`, `${waiting.length} redemption to confirm`)}>{waiting.length}</b>}</button>)}
  </div>

  {tab === 'caja' && <div className="sl-grid" role="tabpanel" id="sl-p-caja" aria-labelledby="sl-tab-caja">
   <section className="sl-box" aria-labelledby="sl-h-cli">
    <h2 id="sl-h-cli">{t('Celular del cliente', 'Customer’s phone')}</h2>
    <div className="sl-who" role="group" aria-label={t('Cliente', 'Customer')}>
     {store.customers.map(c => <button key={c.id} aria-pressed={c.id === me.id} onClick={() => setStore(s => ({ ...s, selected: c.id }))}>{c.name}</button>)}
     <button className="sl-add" onClick={() => setStore(s => S.addCustomer(s, now))}>{t('+ Cliente nuevo', '+ New customer')}</button>
    </div>
    <Card cfg={cfg} stamps={me.stamps} goal={me.goal} owner={me.name} lang={lang} fresh={fresh} flash={flash}/>
    <div className={`sl-msg ${msg?.tone ?? ''}`} role="status" aria-live="polite">{msg?.text ?? (full ? t('Tarjeta llena.', 'Card full.') : t(`Te faltan ${me.goal - me.stamps} sellos para: ${cfg.prize}.`, `${me.goal - me.stamps} stamps to go for: ${cfg.prize}.`))}</div>
    {!full && step === 'idle' && <button className="sl-btn" onClick={tap}>{t('Acercar el celular al chip', 'Tap the phone on the chip')}</button>}
    {!full && step === 'code' && <form className="sl-code-form" onSubmit={submit}>
     <label>{t('Código del cajero', 'Cashier code')}<input value={input} inputMode="numeric" autoComplete="off" maxLength={4} placeholder="0000" onChange={e => setInput(e.target.value.replace(/\D/g, ''))}/></label>
     <button className="sl-btn" type="submit" disabled={input.length !== 4}>{t('Sumar sello', 'Add stamp')}</button>
    </form>}
    {full && !me.asked && <button className="sl-btn" onClick={() => { setStore(s => S.requestRedeem(s, me.id, now)); setMsg({ tone: 'info', text: t('Pedido enviado. El cajero lo confirma al entregarte el premio.', 'Request sent. The cashier confirms when handing you the reward.') }); }}>{t('Canjear premio', 'Redeem reward')}</button>}
    {full && me.asked && <p className="sl-wait">{t('Esperando que el cajero confirme la entrega…', 'Waiting for the cashier to confirm…')}</p>}
    <p className="sl-small">{t(`${me.visits} ${me.visits === 1 ? 'visita' : 'visitas'} · ${me.rewards} ${me.rewards === 1 ? 'premio canjeado' : 'premios canjeados'}`, `${me.visits} visit${me.visits === 1 ? '' : 's'} · ${me.rewards} reward${me.rewards === 1 ? '' : 's'} redeemed`)}</p>
   </section>

   <section className="sl-box" aria-labelledby="sl-h-caja">
    <h2 id="sl-h-caja">{t('Caja del negocio', 'Business cashier')}</h2>
    <div className="sl-codebox">
     <span className="sl-label">{t('Código para el siguiente sello', 'Code for the next stamp')}</span>
     <strong className="sl-code" key={code} aria-label={code.split('').join(' ')}>{code}</strong>
     <div className="sl-bar" aria-hidden="true"><i style={{ width: `${(S.codeLeftMs(now) / S.CODE_STEP) * 100}%`, transition: S.codeLeftMs(now) > S.CODE_STEP - 1500 ? 'none' : undefined }}/></div>
     <small>{t(`Cambia en ${Math.ceil(S.codeLeftMs(now) / 1000)} s. El cajero se lo dice al cliente en voz alta.`, `Changes in ${Math.ceil(S.codeLeftMs(now) / 1000)} s. The cashier says it to the customer out loud.`)}</small>
    </div>
    <h3 className="sl-label">{t('Canjes por confirmar', 'Redemptions to confirm')}</h3>
    {waiting.length === 0 ? <p className="sl-small">{t('Ninguno. Cuando un cliente con la tarjeta llena pida su premio, aparece aquí.', 'None. When a customer with a full card asks for the reward, it shows up here.')}</p>
     : <ul className="sl-queue">{waiting.map(c => <li key={c.id}><span>{c.name} · {cfg.prize}</span><button className="sl-btn small" onClick={() => { setStore(s => S.confirmRedeem(s, c.id, now)); setMsg(null); setFresh(-1); if (c.id === me.id) setFlash(true); }}>{t('Ya se lo di', 'Handed over')}</button></li>)}</ul>}
    <h3 className="sl-label">{t('Adelantar el reloj de la demo', 'Move the demo clock forward')}</h3>
    <div className="sl-time">
     <button className="sl-btn ghost" onClick={() => advance(2 * S.HOUR)}>+2 h</button>
     <button className="sl-btn ghost" onClick={() => advance(S.DAY)}>{t('+1 día', '+1 day')}</button>
     <button className="sl-btn ghost" onClick={() => advance(7 * S.DAY)}>{t('+7 días', '+7 days')}</button>
    </div>
    <p className="sl-small">{t(`Ahora en la demo: ${fmtDay(now)}, ${fmtTime(now)}. El sello se limita a uno cada ${cfg.windowH} h.`, `Demo time: ${fmtDay(now)}, ${fmtTime(now)}. Stamps are limited to one every ${cfg.windowH} h.`)}</p>
    <h3 className="sl-label">{t('Último movimiento', 'Latest activity')}</h3>
    <ol className="sl-log">{recent.slice(0, 5).map(e => <li key={e.id} className={e.kind === 'rechazo' ? 'bad' : ''}><time>{fmtDay(e.at)} {fmtTime(e.at)}</time>{describe(e)}</li>)}</ol>
   </section>
  </div>}

  {tab === 'panel' && <div role="tabpanel" id="sl-p-panel" aria-labelledby="sl-tab-panel" className="sl-dash">
   <dl className="sl-kpis">
    <div><dt>{t('Visitas · 4 semanas', 'Visits · 4 weeks')}</dt><dd>{stats.total}<small>{t(`${(stats.total / 28).toFixed(1)} por día`, `${(stats.total / 28).toFixed(1)} per day`)}</small></dd></div>
    <div><dt>{t('Clientes distintos', 'Distinct customers')}</dt><dd>{stats.cs.total}<small>{t(`${stats.cs.nuevos} nuevos · ${stats.cs.volvieron} volvieron`, `${stats.cs.nuevos} new · ${stats.cs.volvieron} returned`)}</small></dd></div>
    <div><dt>{t('Tarjetas llenas', 'Full cards')}</dt><dd>{stats.cards.filled}<small>{t(`${stats.cards.delivered} premios entregados · ${stats.cards.pending} pendientes`, `${stats.cards.delivered} rewards given · ${stats.cards.pending} pending`)}</small></dd></div>
    <div><dt>{t('Hora pico', 'Peak hour')}</dt><dd>{String(stats.peak.hour).padStart(2, '0')}:00<small>{t(`${Math.round(stats.peak.share * 100)}% de las visitas`, `${Math.round(stats.peak.share * 100)}% of visits`)}</small></dd></div>
   </dl>
   <div className="sl-charts">
    <Chart title={t('Visitas por día · últimas 4 semanas', 'Visits per day · last 4 weeks')} wide><DaysChart data={stats.days} es={es} label={t('Visitas por día', 'Visits per day')}/></Chart>
    <Chart title={t('Nuevos y los que volvieron, por semana', 'New and returning, per week')}><WeeksChart data={stats.weeks} es={es} nuevos={t('Nuevos', 'New')} volvieron={t('Volvieron', 'Returned')}/></Chart>
    <Chart title={t('Visitas por hora del día', 'Visits by hour of day')} wide><HoursChart data={stats.hours} peak={stats.peak.hour} label={t('Visitas por hora', 'Visits by hour')}/></Chart>
    <section className="sl-box" aria-labelledby="sl-h-rej">
     <h3 id="sl-h-rej" className="sl-label">{t('Antitrampa · intentos rechazados', 'Anti-cheat · rejected attempts')}</h3>
     <ul className="sl-rej">
      <li><b>{stats.rej.ventana}</b>{t('sello repetido antes de tiempo', 'repeated stamp too soon')}</li>
      <li><b>{stats.rej.codigo + stats.rej.bloqueo}</b>{t('código incorrecto o bloqueo', 'wrong code or lock')}</li>
      <li><b>{stats.rej.llena + stats.rej.pedido}</b>{t('con la tarjeta ya llena', 'on an already full card')}</li>
     </ul>
     <p className="sl-small">{t(`Premios por confirmar en caja: ${waiting.length}.`, `Rewards waiting at the cashier: ${waiting.length}.`)}</p>
    </section>
    <section className="sl-box full" aria-labelledby="sl-h-ev">
     <h3 id="sl-h-ev" className="sl-label">{t('Movimiento reciente', 'Recent activity')}</h3>
     <ol className="sl-log">{recent.map(e => <li key={e.id} className={e.kind === 'rechazo' ? 'bad' : ''}><time>{fmtDay(e.at)} {fmtTime(e.at)}</time>{describe(e)}</li>)}</ol>
    </section>
   </div>
   <p className="sl-small">{t('Ejemplo: 70 clientes de un restaurante con 12 semanas de historia, más lo que registres aquí. Se guarda sólo en este navegador.', 'Sample: 70 customers of a restaurant with 12 weeks of history, plus what you log here. Saved only in this browser.')}</p>
  </div>}

  {tab === 'negocio' && <div role="tabpanel" id="sl-p-negocio" aria-labelledby="sl-tab-negocio" className="sl-grid">
   <form className="sl-box sl-form" onSubmit={e => { e.preventDefault(); setStore(s => S.applyConfig(s, draft, now)); }} aria-labelledby="sl-h-cfg">
    <h2 id="sl-h-cfg">{t('Configura tu tarjeta', 'Set up your card')}</h2>
    <label>{t('Nombre del negocio', 'Business name')}<input value={draft.name} maxLength={28} onChange={e => setDraft({ ...draft, name: e.target.value })}/></label>
    <fieldset><legend>{t('Color de la tarjeta', 'Card color')}</legend><div className="sl-sw">{S.SWATCHES.map(c => <button type="button" key={c} aria-pressed={draft.color === c} aria-label={`#${c}`} style={{ background: `#${c}` }} onClick={() => setDraft({ ...draft, color: c })}/>)}</div></fieldset>
    <fieldset><legend>{t('Sellos para el premio', 'Stamps for the reward')}</legend><div className="sl-goals">{Array.from({ length: 7 }, (_, i) => i + 6).map(n => <button type="button" key={n} aria-pressed={draft.goal === n} onClick={() => setDraft({ ...draft, goal: n })}>{n}</button>)}</div></fieldset>
    <label>{t('Premio', 'Reward')}<input value={draft.prize} maxLength={32} onChange={e => setDraft({ ...draft, prize: e.target.value })}/></label>
    <label>{t('Un sello cada…', 'One stamp every…')}<select value={draft.windowH} onChange={e => setDraft({ ...draft, windowH: Number(e.target.value) })}>{S.WINDOWS.map(h => <option key={h} value={h}>{h} h</option>)}</select></label>
    <p className="sl-small">{t('Las tarjetas en curso toman la meta nueva. Una que ya estaba llena conserva la suya.', 'Cards in progress take the new goal. A card that was already full keeps its own.')}</p>
    <div className="sl-row"><button className="sl-btn" type="submit" disabled={!dirty}>{dirty ? t('Guardar cambios', 'Save changes') : t('Guardado', 'Saved')}</button><button className="sl-btn ghost" type="button" onClick={reset}>{t('Empezar de cero', 'Start over')}</button></div>
   </form>
   <section className="sl-box" aria-labelledby="sl-h-pre">
    <h2 id="sl-h-pre">{t('Vista previa', 'Preview')}</h2>
    <Card cfg={S.normalizeConfig(draft)} stamps={Math.ceil(S.normalizeConfig(draft).goal / 2)} goal={S.normalizeConfig(draft).goal} owner={me.name} lang={lang}/>
    <p className="sl-small">{dirty ? t('Así quedará al guardar.', 'This is how it will look once saved.') : t('Esta es la tarjeta que ven tus clientes.', 'This is the card your customers see.')}</p>
   </section>
  </div>}
 </div>;
}

function Card({ cfg, stamps, goal, owner, lang, fresh = -1, flash = false }: { cfg: S.Config; stamps: number; goal: number; owner: string; lang: Lang; fresh?: number; flash?: boolean }) {
 const es = lang === 'es', ink = S.inkFor(cfg.color);
 return <div className={`sl-card${flash ? ' redeemed' : ''}`} style={{ ['--c' as string]: `#${cfg.color}`, ['--ink' as string]: `#${ink}` }}>
  <div className="sl-card-top"><span className="sl-logo" aria-hidden="true">{S.initials(cfg.name)}</span><div><strong>{cfg.name}</strong><small>{owner}</small></div><b className="sl-count"><svg viewBox="0 0 40 40" aria-hidden="true"><circle className="t" cx="20" cy="20" r="17" pathLength="100"/><circle className="f" cx="20" cy="20" r="17" pathLength="100" style={{ strokeDashoffset: 100 - (stamps / goal) * 100 }}/></svg>{stamps}<span>/{goal}</span></b></div>
  <div className="sl-stamps" role="img" aria-label={es ? `${stamps} de ${goal} sellos` : `${stamps} of ${goal} stamps`} style={{ ['--n' as string]: S.stampCols(goal) }}>
   {Array.from({ length: goal }, (_, i) => <span key={i} className={`${i < stamps ? 'on' : ''}${i === goal - 1 ? ' prize' : ''}${i === fresh ? ' fresh' : ''}`}>{i < stamps ? S.initials(cfg.name) : ''}</span>)}
  </div>
  <p className="sl-prize">{es ? 'Premio' : 'Reward'}: <b>{cfg.prize}</b></p>
 </div>;
}

function Chart({ title, wide, children }: { title: string; wide?: boolean; children: React.ReactNode }) {
 return <section className={`sl-box${wide ? ' wide' : ''}`}><h3 className="sl-label">{title}</h3>{children}</section>;
}

const H = 150, PAD = { l: 28, r: 6, t: 8, b: 22 };
function niceMax(n: number) { const s = [4, 5, 8, 10, 15, 20, 30, 40, 60, 80, 100]; return s.find(x => x >= n) ?? Math.ceil(n / 50) * 50; }

function Frame({ w, max, children, label }: { w: number; max: number; children: React.ReactNode; label: string }) {
 const ih = H - PAD.t - PAD.b;
 return <svg className="sl-svg" width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={label}>
  {[0, 0.5, 1].map(f => <g key={f}><line x1={PAD.l} x2={w - PAD.r} y1={PAD.t + ih * (1 - f)} y2={PAD.t + ih * (1 - f)} className="sl-grid-line"/><text x={PAD.l - 6} y={PAD.t + ih * (1 - f) + 4} textAnchor="end" className="sl-tick">{Math.round(max * f)}</text></g>)}
  {children}
 </svg>;
}

function DaysChart({ data, es, label }: { data: { t: number; n: number }[]; es: boolean; label: string }) {
 const [ref, w] = useWidth();
 const max = niceMax(Math.max(...data.map(d => d.n), 1)), iw = w - PAD.l - PAD.r, ih = H - PAD.t - PAD.b, bw = iw / data.length;
 const total = data.reduce((a, d) => a + d.n, 0);
 return <div ref={ref}><Frame w={w} max={max} label={`${label}: ${total}`}>
  {data.map((d, i) => { const h = (d.n / max) * ih; return <rect key={d.t} x={PAD.l + i * bw + 1} y={PAD.t + ih - h} width={Math.max(1, bw - 2)} height={h} className="sl-bar-a"><title>{`${new Date(d.t).toLocaleDateString(es ? 'es-MX' : 'en-US', { day: 'numeric', month: 'short' })}: ${d.n}`}</title></rect>; })}
  {data.map((d, i) => i % 7 === 0 && <text key={d.t} x={PAD.l + i * bw} y={H - 6} className="sl-tick">{new Date(d.t).toLocaleDateString(es ? 'es-MX' : 'en-US', { day: 'numeric', month: 'short' })}</text>)}
 </Frame></div>;
}

function WeeksChart({ data, es, nuevos, volvieron }: { data: ReturnType<typeof S.weekly>; es: boolean; nuevos: string; volvieron: string }) {
 const [ref, w] = useWidth();
 const max = niceMax(Math.max(...data.map(d => d.nuevos + d.volvieron), 1)), iw = w - PAD.l - PAD.r, ih = H - PAD.t - PAD.b, bw = iw / data.length;
 return <div ref={ref}>
  <Frame w={w} max={max} label={data.map(d => `${new Date(d.from).toLocaleDateString(es ? 'es-MX' : 'en-US', { day: 'numeric', month: 'short' })}: ${d.nuevos} ${nuevos}, ${d.volvieron} ${volvieron}`).join('. ')}>
   {data.map((d, i) => { const hv = (d.volvieron / max) * ih, hn = (d.nuevos / max) * ih, x = PAD.l + i * bw + bw * 0.2; return <g key={d.from}>
    <rect x={x} y={PAD.t + ih - hv} width={bw * 0.6} height={hv} className="sl-bar-b"/>
    <rect x={x} y={PAD.t + ih - hv - hn} width={bw * 0.6} height={hn} className="sl-bar-a"/>
    <text x={PAD.l + i * bw + bw / 2} y={H - 6} textAnchor="middle" className="sl-tick">{new Date(d.from).toLocaleDateString(es ? 'es-MX' : 'en-US', { day: 'numeric', month: 'short' })}</text>
   </g>; })}
  </Frame>
  <p className="sl-legend"><span><i className="a"/>{nuevos}</span><span><i className="b"/>{volvieron}</span></p>
 </div>;
}

function HoursChart({ data, peak, label }: { data: number[]; peak: number; label: string }) {
 const [ref, w] = useWidth();
 const max = niceMax(Math.max(...data, 1)), iw = w - PAD.l - PAD.r, ih = H - PAD.t - PAD.b, bw = iw / 24;
 return <div ref={ref} className="sl-hours"><Frame w={w} max={max} label={`${label}: ${String(peak).padStart(2, '0')}:00`}>
  {data.map((n, h) => { const hh = (n / max) * ih; return <rect key={h} x={PAD.l + h * bw + 1} y={PAD.t + ih - hh} width={Math.max(1, bw - 2)} height={hh} className={h === peak ? 'sl-bar-peak' : 'sl-bar-a'}><title>{`${String(h).padStart(2, '0')}:00 · ${n}`}</title></rect>; })}
  {[0, 6, 12, 18].map(h => <text key={h} x={PAD.l + h * bw} y={H - 6} className="sl-tick">{String(h).padStart(2, '0')}h</text>)}
 </Frame></div>;
}
