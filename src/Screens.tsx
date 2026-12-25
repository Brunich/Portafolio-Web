import {useEffect, useRef, useState, type ReactNode} from 'react';
import {SquaresFour, ArrowLeft, ArrowRight, MagnifyingGlassPlus, MagnifyingGlassMinus, X} from '@phosphor-icons/react';
import {COVER, PLACES, WATER, TOP, BODY} from './Rogue';
import {GalleryContext, useGallery} from './gallery-context';
import {usePhotoZoom} from './usePhotoZoom';
import {imagePath,usePortraitPhotos} from './mobile-photos';
import './gallery.css';

import type {Lang} from './content';

type Shot = [file: string, es: string, en: string];
const screens: Record<string, Shot[]> = {
 casa: [
  ['direccion','Inicio de Dirección','Management dashboard'],
  ['menu-direccion','Menú de Dirección','Management menu'],
  ['residentes','Panel de enfermería','Nursing dashboard'],
  ['cuidados','Registro de cuidados','Care log'],
  ['acceso','Acceso al portal','Portal sign-in'],
  ['portal','Portal para familias','Family portal'],
  ['instalar','Acceso desde el celular','Mobile setup'],
  ['acceso-noche','Acceso en modo oscuro','Sign-in in dark mode'],
  ['espacios','Espacios de la residencia','Residence spaces'],
  ['servicios','Servicios de enfermería','Nursing services']
 ],
 club: [['tarjeta','Sello recibido','Stamp received'],['cliente','Tarjeta del cliente','Customer card'],['panel','Panel del negocio','Business dashboard'],['negocio','Configuración','Settings']],
 vibe: [['explorador','Archivos y código','Files and code'],['alertas','Alertas del proyecto','Project alerts'],['flujo','Orden de carga','Load order'],['funciones','Llamadas entre funciones','Function calls'],['bucles','Bucles paso a paso','Loops step by step'],['red','Mapa de dependencias','Dependency map']],
 punto: [['mapa','Mapa del campus','Campus map'],['inicio','Ana y Luis','Ana and Luis'],['mision','Nueva misión','New mission'],['detalle','Oferta de tutoría','Tutoring offer'],['chat','Acuerdo por chat','Meeting arrangements'],['social','Misiones en curso','Mission history'],['resena','Reseña de Ana','Ana’s review'],['perfil','Reputación de Luis','Luis’s reputation']],
 inventario: [['inicio','Productos bajo mínimo','Low stock'],['producto','Movimiento de almacén','Stock movement'],['lista','Existencias','Stock levels'],['kardex','Historial de movimientos','Stock history'],['noche','Modo oscuro','Dark mode'],['pedido','Pedido de reposición','Restock order']],
 csv: [['inicio','Revisión de datos','Data review'],['columnas','Perfil de columnas','Column profiles'],['grafica','Exploración visual','Visual exploration']],
 turno: [['inicio','Tablero del turno','Shift board'],['nueva','Nueva incidencia','New incident'],['equipo','Líneas y personas','Lines and staff']],
 planta: [['oee','Eficiencia por línea','Efficiency by line'],['alertas','Excepciones','Exceptions'],['paros','Causas de paro','Downtime causes']],
 spc: [['inicio','Mediciones','Measurements'],['control','Gráficas de control','Control charts'],['capacidad','Capacidad del proceso','Process capability']],
};



export default function Screens({id, lang}: {id: string; lang: Lang}) {
 const mobile=usePortraitPhotos();
 const open = useGallery();
 const es = lang === 'es', title = es ? 'Pantallas de la aplicación' : 'App screens';
 return <section className={`screens screens-${id}`} data-zone={title} aria-label={title}>
  <h2>{id==='casa' ? (es?'La residencia y el portal de cuidados':'The residence and care portal') : title}</h2>
  {id==='casa' && <p className="portal-note">{es?'El registro de cuidados muestra un expediente de prueba.':'The care log uses a sample record.'}</p>}
  <div className="screens-grid">
   {screens[id].map(([file, spanish, english]) => {
    const src = imagePath(id,file,mobile);
    const label = es ? spanish : english;
    return <figure key={file}>
     <button type="button" onClick={()=>open(id,file)} aria-label={`${es ? 'Ampliar' : 'Enlarge'} · ${label}`}><img loading="lazy" src={src} alt={label}/></button>
     <figcaption>{label}</figcaption>
    </figure>;
   })}
  </div>
 </section>;
}

type Project = {id: string; title: string};

export function Gallery({projects, lang, children}: {projects: Project[]; lang: Lang; children: ReactNode}) {
 const es = lang === 'es', L = es ? 0 : 1;
 const mobile=usePortraitPhotos();
 const allPhotos = projects.flatMap(({id,title}) => {
  if (id === 'rogue') return [COVER, ...PLACES, ...WATER, ...TOP, ...BODY].map(s => ({
   id, title, file:s.file, label:[s.place[L],s.cam[L],s.hour[L]].join(' · '), alt:s.alt[L],
   src:`/media/rogue/${s.file}-${s.max ?? 2560}.webp`, thumb:`/media/rogue/${s.file}-640.webp`
  })).concat({id,title,file:'pilares',label:es?'Ocho pilares':'Eight pillars',alt:es?'Los ocho pilares y la fuente':'Eight pillars around a fountain',src:'/media/escenas/pilares-pixel.webp',thumb:'/media/escenas/pilares-pixel-1280.webp'});
  return screens[id].map(([file, spanish, english]) => {
   const src = imagePath(id,file,mobile), label = es ? spanish : english;
   return {id,title,file,label,alt:label,src,thumb:src};
  });
 });
 const [index,setIndex] = useState(-1);
 const modal = useRef<HTMLDialogElement>(null);
 const rail = useRef<HTMLDivElement>(null);
 const [active,setActive] = useState(false);
 const positions=useRef(new Map<string,number>());
 const scrollPosition=useRef(0);
 const [folder,setFolder] = useState('');
 const photos = allPhotos.filter(p=>p.id===folder);
 const current = photos[index];
 const browsing = index < 0;
 const open = (id:string,file?:string) => {
  scrollPosition.current=0;
  const files=allPhotos.filter(p=>p.id===id);
  if(!files.length) return;
  positions.current.clear();
  setActive(true);
  setFolder(id);
  setIndex(Math.max(0,files.findIndex(p=>p.file===file)));
 };
 const enter = (id:string) => {
  scrollPosition.current=modal.current?.querySelector('.album-grid')?.scrollTop ?? 0;
  setFolder(id);
  setIndex(positions.current.get(id) ?? 0);
 };
 const back = () => {
  positions.current.set(folder,index);
  setIndex(-1);
 };
 useEffect(()=>{
  const d=modal.current;
  if(!active || !d) return;
  if(!d.open) d.showModal();
  const target=d.querySelector<HTMLButtonElement>(browsing?'[data-active=true]':'.gallery-back');
  if(browsing && target?.parentElement) target.parentElement.scrollTop=scrollPosition.current;
  target?.focus({preventScroll:true});
  target?.scrollIntoView({block:'nearest',behavior:'instant'});
 },[active,browsing]);
 const move = (by:number) => setIndex(i=>(i+by+photos.length)%photos.length);
 useEffect(()=>{
  if(index<0) return;
  rail.current?.children[index]?.scrollIntoView({block:'nearest',inline:'center',behavior:'instant'});
 },[index]);
 const {stage,image,zoom,gestures,toggle,controlsHidden}=usePhotoZoom(current?.src,move);
 return <GalleryContext.Provider value={open}>
  {children}
  <dialog ref={modal} className="gallery" aria-labelledby="gallery-title" onClose={()=>{setActive(false);setIndex(-1)}}
   onClick={e=>{if(e.target===modal.current) modal.current.close()}}
   onKeyDown={e=>{
    if(browsing) return;
    if(e.key==='ArrowRight' || e.key==='ArrowLeft'){
     e.preventDefault();move(e.key==='ArrowRight'?1:-1);
    }
   }}>
   {active && browsing && <div className="albums">
    <header>
     <div><h2 id="gallery-title">{es?'Fotos por proyecto':'Project photos'}</h2>
      <p>{projects.length} {es?'proyectos':'projects'} · {allPhotos.length} {es?'fotos':'photos'}</p>
     </div>
     <button className="gallery-close" type="button" aria-label={es?'Cerrar':'Close'} onClick={()=>modal.current?.close()}><X size={24}/></button>
    </header>
    <div className="album-grid">
     {projects.map(({id,title},i)=>{
      const files=allPhotos.filter(p=>p.id===id);
      const covers=files.slice(0,4);
      return <button type="button" key={id} className={`album album-${id}`} data-active={id===folder}
       style={{animationDelay:`${i*22}ms`}} onClick={()=>enter(id)}>
       <span className={`album-cover tiles-${covers.length}`}>
        {covers.map(p=><img key={p.file} src={p.thumb} alt="" decoding="async"/>)}
       </span>
       <strong>{title}</strong>
       <small>{files.length} {es?'fotos':'photos'}</small>
      </button>;
     })}
    </div>
   </div>}
   {current && <div className="gallery-body" data-hidden={controlsHidden}>
    <header>
     <button className="gallery-close" type="button" aria-label={es?'Cerrar':'Close'} onClick={()=>modal.current?.close()}><X size={24}/></button>
     <div aria-live="polite" aria-atomic="true"><h2 id="gallery-title">{current.title}</h2><p>{current.label}</p></div>
     <button className="gallery-back" type="button" onClick={back} aria-label={es?'Ver fotos de otros proyectos':'View photos from other projects'}><SquaresFour size={21}/><span>{es?'Otros proyectos':'Other projects'}</span></button>
    </header>
    <div ref={stage} className={`gallery-stage${zoom?" is-zoomed":""}`}>
     <button type="button" className="gallery-zoom" aria-label={zoom?(es?'Reducir':'Zoom out'):(es?'Ampliar':'Zoom in')} aria-pressed={zoom} {...gestures}>
      <img ref={image} draggable={false} key={current.src}
       onLoad={({currentTarget:img})=>{img.dataset.wide=String(img.naturalWidth>img.naturalHeight*1.2)}} src={current.src} alt={current.alt}/>
     </button>
     <span className="photo-tip">{es?'Toca para ocultar los controles. Toca dos veces para ampliar.':'Tap to hide controls. Double-tap to zoom.'}</span>
    </div>
    <div className="gallery-nav">
     <button type="button" aria-label={es?'Foto anterior':'Previous photo'} onClick={()=>move(-1)}><ArrowLeft size={22}/></button>
     <span>{index+1} / {photos.length}</span>
     <button type="button" aria-label={es?'Foto siguiente':'Next photo'} onClick={()=>move(1)}><ArrowRight size={22}/></button>
     <button type="button" aria-label={zoom?(es?'Reducir foto':'Zoom out of photo'):(es?'Ampliar foto':'Zoom in on photo')} aria-pressed={zoom} onClick={toggle}>{zoom?<MagnifyingGlassMinus size={22}/>:<MagnifyingGlassPlus size={22}/>}</button>
    </div>
    <div className="gallery-rail" ref={rail}>
     {photos.map((p,i)=><button key={p.src} type="button" aria-label={p.title+' · '+p.label} aria-current={i===index?'true':undefined} onClick={()=>setIndex(i)}>
      <img loading="lazy" src={p.thumb} alt=""/>
     </button>)}
    </div>
   </div>}
  </dialog>
 </GalleryContext.Provider>;
}
