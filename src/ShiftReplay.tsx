import {useEffect,useMemo,useState} from 'react';
import {readTable,TABLE_ACCEPT} from './read-file';

type RecordRow={time:number;line:string;made:number;reject:number};
const clock=(s:number)=>new Date(s*1000).toISOString().slice(11,19);
export default function ShiftReplay({es}:{es:boolean}){
 const t=(a:string,b:string)=>es?a:b;
 const [rows,setRows]=useState<RecordRow[]>([]),[pos,seek]=useState(0),[speed,rate]=useState(1),[playing,play]=useState(false),[error,fail]=useState('');
 const start=rows[0]?.time??0,duration=(rows.at(-1)?.time??0)-start;
 async function load(file?:File){
  if(!file)return;
  play(false);fail('');
  try{
   if(file.size>10e6)throw Error();
   const {headers,rows}=await readTable(file);
   const h=headers.map(v=>v.trim().toLowerCase());
   const fields=[/^(time|hora)$/, /^(line|línea|linea)$/, /^(pieces|piezas)$/, /^(rejects|rechazos)$/].map(re=>h.findIndex(k=>re.test(k)));
   if(fields.includes(-1)||rows.length<2||rows.length>50000)throw Error();
   let offset=0,prev=-1;
   const data=rows.map((r,i)=>{
    const [s,line,a,b]=fields.map(j=>r[j]?.trim()||'');
    const m=/^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(s);
    if(!m||!line||!/^\d{1,9}$/.test(a)||!/^\d{1,9}$/.test(b)||+b>+a)throw Error(String(i+2));
    const sec=Number(m[1])*3600+Number(m[2])*60+Number(m[3]||0);
    if(sec<prev){if(offset||prev-sec<43200)throw Error(String(i+2));offset=86400}
    prev=sec;
    return {time:sec+offset,line,made:+a,reject:+b};
   });
   const span=data[data.length-1].time-data[0].time;
   if(!span||span>86400)throw Error();
   setRows(data);seek(0)
  }catch(e){fail(t('Revisa las columnas y el orden de las horas.','Check columns and chronological order.')+(e instanceof Error&&/^\d+$/.test(e.message)?t(' Fila ',' Row ')+e.message:''))}
 }
 useEffect(()=>{
  if(!playing)return;
  const id=setInterval(()=>seek(p=>Math.min(duration,p+speed)),1000);
  return ()=>clearInterval(id);
 },[playing,speed,duration]);
 useEffect(()=>{if(pos>=duration)play(false)},[pos,duration]);
 const lines=useMemo(()=>{
  const totals=new Map<string,{made:number;reject:number}>();
  for(const r of rows){if(r.time>start+pos)break;
   const v=totals.get(r.line)??{made:0,reject:0};
   v.made+=r.made;v.reject+=r.reject;totals.set(r.line,v)
  }
  return [...totals];
 },[rows,pos,start]);
 const title=t('Monitor de planta','Plant monitor');
 return <section className="wrap monitor" data-zone={title}>
 <h2>{title}</h2>
 <p>{t('Reproduce un turno con tus registros de producción. El archivo se procesa en este navegador.','Replay a shift from your production records. Your file stays in this browser.')}</p>
 <details open><summary>{t('Cargar turno','Load shift')}</summary>
 <p>{t('CSV o Excel en orden de hora. Indica las piezas de cada intervalo, incluidos los rechazos. Usa horas de 24 h, con al menos dos registros distintos.','CSV or Excel in time order. Enter pieces per interval, including rejects. Use a 24-hour clock and at least two distinct times.')}</p>
 <div className="replay-tools"><input aria-label={title} type="file" accept={TABLE_ACCEPT} onChange={e=>{void load(e.target.files?.[0]);e.target.value=''}}/>
 <a className="inline-link" download="turno.csv" href={'data:text/csv;charset=utf-8,'+encodeURIComponent(t('hora,linea,piezas,rechazos','time,line,pieces,rejects')+'\n06:00:00,L1,25,1\n06:02:00,L2,30,0\n06:05:00,L1,50,2')}>{t('Descargar plantilla','Download template')}</a></div>
 {error&&<p role="alert">{error}</p>}
 {!!rows.length&&<><output>{clock(start+pos)} · {clock(start)} – {clock(start+duration)}</output>
 <input type="range" aria-label={t('Tiempo','Time')} min={0} max={duration} value={pos} onChange={e=>seek(+e.target.value)}/>
 <div className="replay-tools"><button onClick={()=>{if(pos===duration)seek(0);play(!playing)}}>{playing?t('Pausa','Pause'):t('Reproducir','Play')}</button>
 <select aria-label={t('Velocidad','Speed')} value={speed} onChange={e=>rate(+e.target.value)}>{[1,10,60,300,900].map(n=><option value={n} key={n}>{n}×</option>)}</select></div>
 <table><thead><tr>{[t('Línea','Line'),t('Piezas','Pieces'),t('Buenas','Good'),t('Rechazos','Rejects')].map(l=><th key={l}>{l}</th>)}</tr></thead><tbody>{lines.map(([line,v])=><tr key={line}><td>{line}</td><td>{v.made}</td><td>{v.made-v.reject}</td><td>{v.reject}</td></tr>)}</tbody></table></>}
 </details>
 <a className="inline-link" target="_blank" rel="noopener" href="/monitor/index.html">{t('Abrir el simulador de tres líneas','Open the three-line simulator')} ↗</a>
 </section>
}
