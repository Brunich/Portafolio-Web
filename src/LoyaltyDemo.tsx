import {useCallback,useEffect,useState} from 'react';
import {SlidersHorizontal,ArrowRight,CheckCircle} from '@phosphor-icons/react';
import {CardFace,TagWriter} from './Stamp';
import {applyVisit,emptyCard,today} from './stamp-logic';
import type {Lang} from './content';
import './merchant.css';

type Offer={name:string;prize:string;message:string;perVisit:number;goal:number};
type Card={code:string;stamps:number;visits:number;last:number;rewards:number};
type Visit={code:string;at:number;added:number};
type Report={id:string;offer:Offer;cards:Card[];events:Visit[]};
type Receipt={offer:Offer;card:Card;added:number};
const design=(offer:Offer)=>({...offer,color:'764022',review:'',wa:''});
const example=(es:boolean):Offer=>({name:'Café Aurora',prize:es?'Café de la casa':'House coffee',message:'',perVisit:1,goal:8});
function credential(key:string){
 const saved=localStorage.getItem(key);
 if(saved)return saved;
 const value=crypto.randomUUID().replaceAll('-','');
 localStorage.setItem(key,value);
 return value;
}
async function request<T>(action:string,fields:Record<string,unknown>){
 const res=await fetch('/api/loyalty',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...fields})});
 if(!res.ok)throw Error(String(res.status));
 return await res.json() as T;
}

function ReceiptView({lang,receipt,sample=false}:{lang:Lang;receipt:Receipt;sample?:boolean}){
 const es=lang==='es', {offer,card,added}=receipt;
 const Title=sample?'h2':'h1';
 const left=Math.max(0,offer.goal-card.stamps);
 return <>
  <CardFace biz={design(offer)} stamps={Math.min(card.stamps,offer.goal)} fresh={added?card.stamps-1:undefined} lang={lang}/>
  <section className="st-msg" aria-live="polite">
   <Title>{!left?(es?'Tu premio está listo':'Your reward is ready'):added?(es?(added===1?'Sello guardado':added+' sellos guardados'):(added===1?'Stamp saved':added+' stamps saved')):(es?'Ya registramos tu visita de hoy':'Today’s visit is saved')}</Title>
   <p>{!left?(es?'Muestra esta tarjeta en caja para recibir tu premio.':'Show this card at checkout to collect your reward.'):es?(left===1?'Te falta un sello.':'Te faltan '+left+' sellos.'):(left===1?'One stamp to go.':left+' stamps to go.')}</p>
   {offer.message&&<p>{offer.message}</p>}
  </section>
  {!sample&&<footer className="receipt-id">{es?'Tarjeta':'Card'} · {card.code}<small>{es?'Vuelve con este navegador para seguir sumando.':'Use this browser on your next visit.'}</small></footer>}
 </>
}

export function Customer({lang,id}:{lang:Lang;id:string}){
 const es=lang==='es';
 const [receipt,show]=useState<Receipt>(),[failed,fail]=useState(false);
 const load=useCallback(async(action:string)=>{
  try{
   const data=await request<Receipt>(action,{id,secret:credential('customer:'+id)});
   show(data);fail(false);
  }catch{fail(true)}
 },[id]);
 useEffect(()=>{void load('visit')},[load]);
 useEffect(()=>{
  if(!receipt||receipt.card.stamps<receipt.offer.goal)return;
  const refresh=()=>{if(!document.hidden)void load('balance')};
  const timer=setInterval(refresh,20000);
  document.addEventListener('visibilitychange',refresh);
  return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh)};
 },[receipt,load]);
 return <main className="st-page">{receipt&&<ReceiptView lang={lang} receipt={receipt}/>}
 {failed?<><p role="alert">{es?'No pudimos consultar tu tarjeta. Revisa el enlace y tu conexión.':'We couldn’t reach your card. Check the link and your connection.'}</p><button className="st-btn" onClick={()=>void load(receipt?'balance':'visit')}>{es?'Reintentar':'Retry'}</button></>:!receipt&&<p role="status">{es?'Consultando tu tarjeta…':'Checking your card…'}</p>}
 </main>
}

export default function LoyaltyDemo({lang}:{lang:Lang}){
 const es=lang==='es';
 const [receipt]=useState(()=>{
  const key='sample:aurora';
  const previous=localStorage.getItem(key);
  const {card,status}=applyVisit(previous?JSON.parse(previous):emptyCard(),8,today());

  return {offer:example(es),card:{...card,code:'AURORA',last:Date.now()},added:status==='new'?1:0};
 });
 useEffect(()=>{localStorage.setItem('sample:aurora',JSON.stringify({...receipt.card,last:today()}))},[receipt]);
 return <div className="sample-card">
 <div className="sample-switch">
  <span className="sample-label">{es?'Vista del cliente':'Customer view'}</span>
  <a className="owner-entry" href="/nfc"><SlidersHorizontal size={18} aria-hidden/>{es?'Probar configuración del negocio':'Try business settings'}<ArrowRight size={16} aria-hidden/></a>
 </div>
 <div className="sample-body">
  <ReceiptView sample lang={lang} receipt={{...receipt,offer:example(es)}}/>
  <div className="sample-caption"><CheckCircle size={20} aria-hidden/><span>{es?'Tarjeta de ejemplo. Al abrir el enlace NFC, la visita se guarda automáticamente una vez al día.':'Sample card. Opening the NFC link saves one visit per day automatically.'}</span></div>
 </div>
 </div>
}

export function Business({lang}:{lang:Lang}){
 const es=lang==='es',t=(a:string,b:string)=>es?a:b;
 const [draft,set]=useState<Offer>(()=>example(es));
 const [report,show]=useState<Report>();
 const [tab,select]=useState('program'),[busy,wait]=useState(false),[message,note]=useState(''),[query,search]=useState('');
 const [confirm,ask]=useState('');
 const visitsNeeded=Math.ceil(draft.goal/draft.perVisit);
 const [previewVisit,preview]=useState(1);
 const currentVisit=Math.min(previewVisit,visitsNeeded);
 const ownerKey='merchant:owner:v1';
 const run=useCallback(async(action:string,fields:Record<string,unknown>={})=>{
  wait(true);note('');
  try{
   const secret=credential(ownerKey), id=localStorage.getItem('merchant:program');
   const data=await request<Report>(action,{id,secret,...fields});
   if(typeof fields.secret==='string')localStorage.setItem(ownerKey,fields.secret);
   localStorage.setItem('merchant:program',data.id);show(data);
   if(action==='save'||action==='initial'){set(data.offer)}
   if(action==='save'){note(es?'Programa guardado. El enlace seguirá siendo el mismo.':'Saved. Your tag link stays the same.');select('tag')}
   if(action==='redeem'){note(es?'Premio entregado.':'Reward collected.');ask('')}
  }catch{note(es?'No se pudo completar la operación. Revisa la conexión y vuelve a intentarlo.':'Could not complete this action. Check your connection and try again.')}
  finally{wait(false)}
 },[es]);
 useEffect(()=>{if(localStorage.getItem('merchant:program'))void run('initial')},[run]);
 const clients=(report?.cards??[]).slice().sort((a,b)=>b.last-a.last);
 const events=(report?.events??[]).slice().reverse();
 const filtered=clients.filter(c=>c.code.includes(query.toUpperCase().trim()));
 const fmt=(at:number)=>new Date(at).toLocaleString(es?'es-MX':'en-US',{dateStyle:'medium',timeStyle:'short'});
 return <div className="merchant">
 <nav aria-label={t('Administración','Management')}>{[['program',t('Programa','Program')],['tag',t('Chip y QR','Tag & QR')],['visits',t('Clientes','Customers')]].map(([key,label])=><button key={key} disabled={busy||(!report&&key!=='program')} aria-pressed={tab===key} onClick={()=>{select(key);note('');ask('');if(key==='visits')void run('report')}}>{label}</button>)}</nav>
 <div role="status">{busy?t('Consultando…','Working…'):message}</div>
 {tab==='program'&&<div className="merchant-grid">
 <form className="st-form" onSubmit={e=>{e.preventDefault();void run('save',{offer:draft})}}>
 <h2>{t('Reglas de la tarjeta','Card settings')}</h2>
 <span className="merchant-tip">{t('Prueba distintas combinaciones. Los cambios se aplican al guardar.','Try different settings. Changes take effect when you save.')}</span>
 <label>{t('Nombre del negocio','Business name')}<input required maxLength={28} value={draft.name} onChange={e=>set({...draft,name:e.target.value})}/></label>
 <div className="offer-rules">{([['perVisit',t('Sellos por visita','Stamps per visit'),[1,2,3]],['goal',t('Meta para el premio','Reward threshold'),[3,4,5,6,7,8,9,10,11,12]]] as const).map(([key,label,values])=><label key={key}>{label}<select value={draft[key]} onChange={e=>set({...draft,[key]:+e.target.value})}>{values.map(n=><option key={n}>{n}</option>)}</select></label>)}</div>
 <div className="merchant-terms" aria-live="polite">{visitsNeeded===1?t('Premio en la primera visita.','Reward on the first visit.'):t('Premio en '+visitsNeeded+' visitas.','Reward in '+visitsNeeded+' visits.')} {t('Una visita al día.','One visit per day.')}</div>
 <label>{t('Premio','Reward')}<input required maxLength={48} value={draft.prize} onChange={e=>set({...draft,prize:e.target.value})}/></label>
 <label>{t('Mensaje para el cliente','Customer message')}<input maxLength={100} value={draft.message} onChange={e=>set({...draft,message:e.target.value})}/></label>
 <button className="st-btn" disabled={busy||!draft.name.trim()||!draft.prize.trim()}>{t('Guardar programa','Save program')}</button>
 <small>{t('El acceso de administrador se guarda en este navegador. Guarda la clave privada antes de cambiar de equipo.','Admin access stays in this browser. Save your private key before changing devices.')}</small>
 </form>
 <section className="offer-preview">
 <h2>{t('Vista previa','Preview')}</h2>
 <CardFace biz={design(draft)} stamps={Math.min(draft.goal,draft.perVisit*currentVisit)} lang={lang}/>
 <label>{t('Visita de prueba','Preview visit')} <b>{currentVisit} / {visitsNeeded}</b>
 <input type="range" value={currentVisit} min="1" max={visitsNeeded} disabled={visitsNeeded===1} onChange={e=>preview(Number(e.target.value))}/></label>
 <p>{currentVisit===visitsNeeded?t('Premio disponible','Reward ready'):t('Faltan '+(draft.goal-currentVisit*draft.perVisit)+' sellos', (draft.goal-currentVisit*draft.perVisit)+' stamps to go')}</p>
 {draft.message&&<p>{draft.message}</p>}
 <small>{t('La vista previa no registra visitas. El día cambia a medianoche en Ciudad de México.','Preview visits are not recorded. Each day starts at midnight in Mexico City.')}</small>
 </section></div>}
 {tab==='tag'&&report&&<><h2>{t('Etiqueta del mostrador','Counter tag')}</h2><p>{t('Graba este enlace una sola vez. Cuando el cliente lo abra, se guardarán sus sellos. Quien tenga el enlace podrá usarlo fuera del local.','Write this link once. Stamps are saved when a customer opens it. Anyone with the link can also use it off-site.')}</p><TagWriter link={location.origin+'/sello?club='+report.id} lang={lang}/></>}
 {tab==='visits'&&report&&<>
 <div className="cash-head"><h2>{report.offer.name}</h2><button disabled={busy} onClick={()=>void run('report')}>{t('Actualizar','Refresh')} ↻</button></div>
 <dl className="cash-totals">{[[t('Visitas','Visits'),clients.reduce((n,c)=>n+c.visits,0)],[t('Tarjetas','Cards'),clients.length],[t('Volvieron','Returned'),clients.filter(c=>c.visits>1).length],[t('Canjes','Rewards'),clients.reduce((n,c)=>n+c.rewards,0)]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
 <label className="cash-query">{t('Buscar por folio','Find by card ID')}<input type="search" placeholder={t('Últimos dígitos','Last digits')} value={query} onChange={e=>search(e.target.value)}/></label>
 {!filtered.length&&<p>{clients.length?t('Sin coincidencias.','No matches.'):t('Las visitas aparecerán aquí cuando alguien abra el enlace del chip.','Visits appear here when someone opens the tag link.')}</p>}
 {filtered.map(card=><details className="cash-card" key={card.code}><summary><b>{card.code}</b><span>{card.stamps}/{report.offer.goal} · {card.stamps>=report.offer.goal?t('Premio listo','Ready'):fmt(card.last)}</span></summary>
 <p>{card.visits} {card.visits===1?t('visita','visit'):t('visitas','visits')} · {card.rewards} {card.rewards===1?t('premio','reward'):t('premios','rewards')}</p>
 {card.stamps>=report.offer.goal&&<button className="st-btn" disabled={busy} onClick={()=>confirm===card.code?void run('redeem',{code:card.code,rewards:card.rewards}):ask(card.code)}>{confirm===card.code?t('Confirmar entrega','Confirm handoff'):t('Entregar premio','Give reward')+' · '+report.offer.prize}</button>}
 {events.filter(e=>e.code===card.code).slice(0,20).map(e=><div key={e.at}>{fmt(e.at)} · {e.added?'+'+e.added+' '+(e.added===1?t('sello','stamp'):t('sellos','stamps')):t('Canje','Redeemed')}</div>)}</details>)}
 {events.length>0&&<a download="visitas.csv" href={'data:text/csv;charset=utf-8,'+encodeURIComponent('card,time,stamps,reward\n'+events.map(v=>[v.code,new Date(v.at).toISOString(),v.added,Number(!v.added)].join(',')).join('\n'))}>{t('Descargar actividad reciente','Export recent activity')} ↓</a>}
 </>}
 {tab==='program'&&<details className="cash-card"><summary>{t('Acceso privado del negocio','Private business access')}</summary>
 {report?<><p>{t('No compartas esta clave con clientes ni la grabes en el chip. Quien la tenga puede administrar el programa.','Keep this key off the tag and away from customers. It grants access to the program.')}</p><input readOnly aria-label={t('Clave privada','Private key')} value={localStorage.getItem(ownerKey)??''}/></>:<form onSubmit={e=>{e.preventDefault();void run('initial',{secret:String(new FormData(e.currentTarget).get('key'))})}}><label>{t('Clave privada','Private key')}<input type="password" required pattern="[a-f0-9]{32}" name="key"/></label><button className="st-btn">{t('Recuperar acceso','Restore access')}</button></form>}
 </details>}
 </div>
}
