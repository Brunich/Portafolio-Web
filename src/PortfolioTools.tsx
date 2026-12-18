import {useEffect,useRef,useState} from 'react';
import {SpeakerHigh,SpeakerSlash,ArrowUpRight,EnvelopeSimple} from '@phosphor-icons/react';
import './portfolio-tools.css';

export function Sound({es}:{es:boolean}){
 const [on,enable]=useState(false);
 const ctx=useRef<AudioContext|null>(null);
 useEffect(()=>{
  if(!on)return;
  function chime(e:Event){
   const c=ctx.current;
   if(!c||c.state!=='running')return;
   const up=(e as CustomEvent<number>).detail>0;
   const t=c.currentTime;
   for(const [i,hz] of (up?[392,587.33]:[329.63,493.88]).entries()){
    const start=t+.042*i;
    for(const [ratio,level] of [[1,.035],[2.01,.006],[3.98,.002]]){
     const voice=c.createOscillator(),g=c.createGain();
     voice.frequency.value=hz*ratio;
     g.gain.setValueAtTime(0,start);
     g.gain.linearRampToValueAtTime(level,start+.014);
     g.gain.exponentialRampToValueAtTime(.00001,start+.56/Math.sqrt(ratio));
     voice.connect(g).connect(c.destination);voice.start(start);voice.stop(start+.6);
    }
   }
  }
  const choose=(e:MouseEvent)=>{
   if((e.target as Element).closest('a[href],.album,.gallery-rail button,.gallery-back,.gallery-arrow,.hx-view,.project-media,.case-visual')) chime(new CustomEvent('portfolio-step',{detail:1}));
  };
  document.addEventListener('click',choose);
  window.addEventListener('portfolio-step',chime);
  return ()=>{document.removeEventListener('click',choose);window.removeEventListener('portfolio-step',chime)};
 },[on]);
 useEffect(()=>()=>{void ctx.current?.close()},[]);
 const title=es?'Sonido al navegar':'Navigation sounds';
 return <button className="icon-button" aria-pressed={on} aria-label={title} title={title} onClick={async()=>{
  if(on){enable(false);return}
  const audio=ctx.current??=new AudioContext();await audio.resume();enable(true);
  setTimeout(()=>window.dispatchEvent(new CustomEvent('portfolio-step',{detail:1})),60);
 }}>{on?<SpeakerHigh size={17}/>:<SpeakerSlash size={17}/>}</button>
}

export function Inquiry({es,title,email,phone}:{es:boolean;title:string;email:string;phone:string}){
 const [custom,set]=useState(true);
 const msg=custom?(es?'Hola, Bruno. Me interesa algo parecido a '+title+'. Me gustaría adaptarlo para…':'Hi Bruno, I’d like something similar to '+title+'. I need it to…'):(es?'Hola, Bruno. Quisiera platicar sobre un proyecto.':'Hi Bruno, I’d like to discuss a project.');
 return <aside className="wrap inquiry" data-zone={es?'Contacto':'Contact'}>
 <div><h2>{es?'¿Qué tienes en mente?':'What do you have in mind?'}</h2>
 <select aria-label={es?'Tipo de consulta':'Inquiry type'} value={custom?'custom':'general'} onChange={e=>set(e.target.value==='custom')}>
 <option value="custom">{es?'Adaptar este proyecto':'Customize this project'}</option>
 <option value="general">{es?'Consulta general':'General inquiry'}</option></select></div>
 <div><a className="button primary" href={'https://wa.me/'+phone.replace(/\D/g,'')+'?text='+encodeURIComponent(msg)} target="_blank" rel="noopener noreferrer">{es?'Mandar mensaje':'Send message'} <ArrowUpRight size={18} aria-hidden/><span className="sr-only">{es?'(se abre en otra pestaña)':'(opens in a new tab)'}</span></a>
 <a className="inline-link" href={'mailto:'+email+'?subject='+encodeURIComponent(custom?title:'Proyecto')+'&body='+encodeURIComponent(msg)}><EnvelopeSimple size={18}/> Email</a></div>
 </aside>
}
