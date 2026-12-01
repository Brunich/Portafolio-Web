import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from '@phosphor-icons/react';
import type { Lang } from './content';
import './rogue.css';

// Capturas reales del juego (2560×1440, sin HUD), servidas a 800 y 1600 px sin recortar el 16:9.
// El pie siempre dice lugar / cámara / hora, para que se lea qué se está viendo.
type T = [string, string];
export type Shot = { file: string; place: T; cam: T; hour: T; alt: T };
const DAY: T = ['día', 'day'], LATE: T = ['tarde', 'afternoon'];

export const COVER: Shot = { file: 'templo-tarde-alto', place: ['Templo', 'Temple'], cam: ['cámara alta', 'high camera'], hour: LATE, alt: ['Templo de columnas sobre el agua, con antorchas a lo largo del muelle de piedra, visto desde arriba al atardecer', 'A columned temple on the water, torches along the stone pier, seen from above at sunset'] };
export const PLACES: Shot[] = [
 { file: 'pueblo-dia-calle-r4', place: ['Pueblo', 'Village'], cam: ['a pie de calle', 'street level'], hour: DAY, alt: ['Calle empedrada del pueblo con puestos de fruta, banderines, una fogata y un castillo al fondo', 'Cobbled village street with fruit stalls, bunting, a campfire and a castle in the distance'] },
 { file: 'cementerio-tarde-oeste-bajo', place: ['Cementerio', 'Graveyard'], cam: ['baja, desde el oeste', 'low, from the west'], hour: LATE, alt: ['Iglesia de piedra con techo de teja y el cementerio cercado con reja de hierro', 'Stone church with a tiled roof and the graveyard behind an iron fence'] },
 { file: 'templo-tarde-agua-baja', place: ['Templo', 'Temple'], cam: ['a ras del agua', 'at water level'], hour: LATE, alt: ['El templo desde el nivel del agua, con bloques de piedra caídos y antorchas encendidas', 'The temple from water level, with fallen stone blocks and lit torches'] },
 { file: 'costa-tarde-mirador', place: ['Costa', 'Coast'], cam: ['desde el mirador', 'from the lookout'], hour: LATE, alt: ['Playa con rocas, un barco encallado, una torre de vigía y un portal junto a una casa', 'Beach with rocks, a stranded ship, a watchtower and a portal next to a house'] },
 { file: 'costa-tarde-alto', place: ['Costa', 'Coast'], cam: ['cámara alta', 'high camera'], hour: LATE, alt: ['La playa desde lo alto, con el barco encallado escorado en la arena, el mástil partido y cabos colgando', 'The beach from above, with the stranded ship heeled over in the sand, its broken mast and hanging ropes'] },
 { file: 'portal-cerca-tarde', place: ['Portal', 'Portal'], cam: ['de cerca', 'close up'], hour: LATE, alt: ['Arco de piedra con un portal de píxeles de colores, antorchas y una cerca de madera', 'Stone arch with a portal of coloured pixels, torches and a wooden fence'] },
];
export const WATER: Shot[] = [
 { file: 'agua-tarde-cascada-horizonte', place: ['Cascada', 'Waterfall'], cam: ['cámara alta', 'high camera'], hour: LATE, alt: ['Muelle de piedra frente al lago, con la cascada azul al fondo y su reflejo en el agua', 'Stone pier facing the lake, with the blue waterfall behind and its reflection on the water'] },
 { file: 'agua-tarde-cascada-epica', place: ['Cascada', 'Waterfall'], cam: ['cámara baja', 'low camera'], hour: LATE, alt: ['El lago y la cascada desde la orilla, con el personaje y una antorcha en primer plano', 'The lake and the waterfall from the shore, with the character and a torch up front'] },
 { file: 'agua-dia-templo-hombro', place: ['Templo', 'Temple'], cam: ['sobre el hombro', 'over the shoulder'], hour: DAY, alt: ['El personaje en el muelle del templo, con el agua clara en primer plano', 'The character on the temple pier, with clear water up front'] },
];
// La cámara con la que se juega: ortográfica, desde arriba y en diagonal.
const C1: T = ['cámara 1', 'camera 1'];
const NIGHT: T = ['noche', 'night'];
// De lejos a cerca dentro de cada lugar: sólo cambia el tamaño de la caja de la 1.
export const TOP: Shot[] = [
 { file: 'c1-pueblo-noche-general', place: ['Pueblo', 'Village'], cam: C1, hour: NIGHT, alt: ['El pueblo de noche desde arriba: casas con las ventanas encendidas, farolas, una fogata y los puestos del mercado en el cruce', 'The village at night from above: houses with lit windows, street lamps, a campfire and market stalls at the crossroads'] },
 { file: 'c1-pueblo-tarde-general', place: ['Pueblo', 'Village'], cam: C1, hour: LATE, alt: ['El mismo cruce del pueblo al atardecer, con tejados rojos, árboles y banderines', 'The same village crossroads at sunset, with red roofs, trees and bunting'] },
 { file: 'c1-pueblo-tarde-cerca', place: ['Pueblo', 'Village'], cam: C1, hour: LATE, alt: ['De cerca: Null en la plaza empedrada junto a la fogata, bancos y un puesto de rayas', 'Close up: Null on the cobbled square by the campfire, benches and a striped stall'] },
 { file: 'c1-templo-tarde-general', place: ['Templo', 'Temple'], cam: C1, hour: LATE, alt: ['El templo al atardecer: la escalinata, la estatua y el muelle de piedra con antorchas sobre el agua', 'The temple at sunset: the steps, the statue and the stone pier with torches over the water'] },
 { file: 'c1-templo-tarde-muelle', place: ['Templo', 'Temple'], cam: C1, hour: LATE, alt: ['El muelle del templo más de cerca, con antorchas encendidas, franjas de musgo y el agua alrededor', 'The temple pier closer in, with lit torches, strips of moss and water all around'] },
 { file: 'c1-costa-tarde-acantilado', place: ['Costa', 'Coast'], cam: C1, hour: LATE, alt: ['Un camino de arena entre la hierba que bordea un acantilado de roca sobre el mar', 'A sand path through the grass running along a rock cliff above the sea'] },
 { file: 'c1-portal-tarde-medio', place: ['Portal', 'Portal'], cam: C1, hour: LATE, alt: ['El arco del portal con su cortina de píxeles, antorchas y Null delante, sobre la arena', 'The portal arch with its curtain of pixels, torches and Null in front, on the sand'] },
 { file: 'c1-lago-tarde-portal', place: ['Bosque del lago', 'Lake woods'], cam: C1, hour: LATE, alt: ['Un portal de piedra entre árboles altos, con Null en el camino de tierra', 'A stone portal among tall trees, with Null on the dirt path'] },
 { file: 'c1-excalibur-tarde-medio', place: ['Excalibur', 'Excalibur'], cam: C1, hour: LATE, alt: ['La espada clavada en una roca en medio del agua, un círculo de piedras y Null flotando entre cubos de luz', 'The sword stuck in a rock in the middle of the water, a ring of stones and Null floating among glowing cubes'] },
 { file: 'c1-pilares-general', place: ['Ocho pilares', 'Eight pillars'], cam: C1, hour: DAY, alt: ['Pilares de piedra alrededor de una fuente octogonal con hierba, y Null en el centro', 'Stone pillars around an octagonal fountain with grass, and Null in the middle'] },
 { file: 'c1-pilares-cerca', place: ['Ocho pilares', 'Eight pillars'], cam: C1, hour: DAY, alt: ['De cerca: Null y su cubo acompañante junto a la columna de la fuente', 'Close up: Null and its companion cube by the fountain column'] },
];
export const BODY: Shot[] = [
 { file: 'bodycam-cabezas', place: ['La apertura', 'The opening'], cam: ['bodycam', 'bodycam'], hour: ['acto I', 'act I'], alt: ['La fila de robots de la cinta gira la cabeza hacia Null; un rótulo dice 50 UNIDADES TE MIRAN', 'The line of robots on the belt turn their heads towards Null; a label reads 50 UNITS ARE WATCHING'] },
 { file: 'bodycam-pantalla', place: ['Su ficha', 'His record'], cam: ['bodycam', 'bodycam'], hour: ['acto I', 'act I'], alt: ['La pantalla de alta con NULL 0217, el letrero MIEDO y un error de registro', 'The intake screen with NULL 0217, the FEAR sign and a registry error'] },
];

// Vídeos grabados con el Movie Maker de Godot: imagen y sonido del juego, sin montaje encima.
type Clip = { file: string; title: T; cam: T; alt: T };
export const CLIPS: Clip[] = [
 { file: 'cementerio-noche', title: ['El cementerio de noche', 'The graveyard at night'], cam: ['cámara 1 y horizonte', 'camera 1 and horizon'], alt: ['El cementerio del pueblo de noche, con niebla baja entre las tumbas, una farola y casas encendidas; la cámara sube hasta la luna', 'The village graveyard at night, low fog between the graves, a street lamp and lit houses; the camera rises to the moon'] },
 { file: 'apertura-cabezas', title: ['La apertura', 'The opening'], cam: ['bodycam', 'bodycam'], alt: ['La fila de robots iguales a Null gira la cabeza hacia él, todos con un solo ojo', 'The line of robots that look like Null turn their heads towards him, each with a single eye'] },
 { file: 'apertura-pantalla', title: ['Su ficha', 'His record'], cam: ['bodycam', 'bodycam'], alt: ['La pantalla de alta muestra NULL, el miedo vacío y los errores de registro', 'The intake screen shows NULL, an empty fear reading and the registry errors'] },
];

// Empieza en silencio; el botón activa el sonido sin tener que buscarlo en los controles.
function ClipVideo({ c, lang }: { c: Clip; lang: Lang }) {
 const es = lang === 'es', L = es ? 0 : 1;
 const ref = useRef<HTMLVideoElement>(null);
 const [muted, setMuted] = useState(true);
 const toggle = () => { const v = ref.current; if (!v) return; v.muted = !muted; setMuted(!muted); if (muted && v.paused) v.play().catch(() => {}); };
 return <figure className="rg-fig rg-clip">
  <video ref={ref} controls playsInline muted preload="none" poster={`/media/rogue/${c.file}.jpg`} width={1920} height={1080} aria-label={c.alt[L]}>
   <source src={`/media/rogue/${c.file}.webm`} type="video/webm"/>
   <source src={`/media/rogue/${c.file}.mp4`} type="video/mp4"/>
  </video>
  <button type="button" className="rg-sound" aria-pressed={!muted} onClick={toggle}>{muted ? (es ? 'Activar sonido' : 'Turn sound on') : (es ? 'Silenciar' : 'Mute')}</button>
  <figcaption className="rg-cap"><span>{c.title[L]}</span><span>{c.cam[L]}</span><span>{es ? 'con sonido del juego' : 'with in-game sound'}</span></figcaption>
 </figure>;
}

export function ShotImg({ s, lang, sizes, eager }: { s: Shot; lang: Lang; sizes: string; eager?: boolean }) {
 const set = (ext: string) => `/media/rogue/${s.file}-800.${ext} 800w, /media/rogue/${s.file}-1600.${ext} 1600w`;
 return <picture>
  <source type="image/avif" srcSet={set('avif')} sizes={sizes}/>
  <source type="image/webp" srcSet={set('webp')} sizes={sizes}/>
  <img src={`/media/rogue/${s.file}-1600.webp`} width={1600} height={900} alt={s.alt[lang === 'es' ? 0 : 1]} loading={eager ? undefined : 'lazy'} decoding="async"/>
 </picture>;
}
export function Caption({ s, lang }: { s: Shot; lang: Lang }) {
 const L = lang === 'es' ? 0 : 1;
 return <figcaption className="rg-cap"><span>{s.place[L]}</span><span>{s.cam[L]}</span><span>{s.hour[L]}</span></figcaption>;
}

// Cada captura se toca para verla a pantalla completa. Se usa <dialog> modal: el navegador
// atrapa el foco, Esc lo cierra y devuelve el foco al botón que lo abrió.
function Lightbox({ shot, lang, onClose }: { shot: Shot | null; lang: Lang; onClose: () => void }) {
 const ref = useRef<HTMLDialogElement>(null);
 useEffect(() => {
  const d = ref.current;
  if (!d) return;
  if (shot && !d.open) d.showModal();
  if (!shot && d.open) d.close();
 }, [shot]);
 const es = lang === 'es';
 return <dialog ref={ref} className="rg-lightbox" aria-label={shot ? shot.place[es ? 0 : 1] : ''} onClose={onClose} onClick={e => { if (e.target === ref.current) onClose(); }}>
  {shot && <figure className="rg-fig"><ShotImg s={shot} lang={lang} sizes="96vw" eager/><Caption s={shot} lang={lang}/></figure>}
  <button type="button" className="rg-close" onClick={onClose} aria-label={es ? 'Cerrar' : 'Close'} autoFocus><X size={22} aria-hidden="true"/></button>
 </dialog>;
}

export const rogueText = (es: boolean) => ({
 kind: es ? 'Juego · Godot 4' : 'Game · Godot 4',
 pitch: es ? 'Un roguelike 3D donde una IA busca su libertad.' : 'A 3D roguelike where an AI looks for its freedom.',
 desc: es ? 'Lo hago en Godot 4: el modelado en Blender, los shaders y los biomas, con varias cámaras jugables. Sigue en desarrollo y el repositorio es privado, así que aquí van capturas del juego tal cual, sin HUD ni retoque.' : 'I am making it in Godot 4: modeling in Blender, the shaders and the biomes, with several playable cameras. It is still in development and the repository is private, so these are in-game captures as they are, with no HUD or retouching.',
 facts: es ? ['Godot 4 · GDScript · Blender', 'Capturas del juego, sin HUD', 'En desarrollo · repositorio privado'] : ['Godot 4 · GDScript · Blender', 'In-game captures, no HUD', 'In development · private repository'],
});

export function RoguePage({ lang, next }: { lang: Lang; next: { slug: string; title: string; id: string } }) {
 const es = lang === 'es', t = rogueText(es);
 const [open, setOpen] = useState<Shot | null>(null);
 const fig = (s: Shot, sizes: string) => <figure key={s.file} className="rg-fig"><button type="button" className="rg-open" onClick={() => setOpen(s)} aria-label={`${es ? 'Ver a pantalla completa' : 'View full screen'}: ${s.place[es ? 0 : 1]}, ${s.cam[es ? 0 : 1]}`}><ShotImg s={s} lang={lang} sizes={sizes}/></button><Caption s={s} lang={lang}/></figure>;
 useEffect(() => { const d = location.hash && document.getElementById(location.hash.slice(1)); if (d) d.scrollIntoView(); else scrollTo(0, 0); }, []);
 // La rejilla va a dos columnas en escritorio: cada foto pide la mitad del ancho útil.
 const half = '(min-width: 760px) 610px, 50vw', third = '(min-width: 760px) 410px, 85vw';
 return <main id="main" className="case case-rogue" aria-label="IA Rogue">
  <div className="wrap">
   <a className="case-back" href="/#graphics" data-title={es ? 'Proyectos' : 'Projects'}><ArrowLeft size={18}/>{es ? 'Todos los proyectos' : 'All projects'}</a>
   <header className="rg-head" data-zone="IA Rogue">
    <div><span className="project-kind">{t.kind}<em>{es ? 'En desarrollo' : 'In development'}</em></span><h1>IA Rogue</h1></div>
    <div><p className="pitch">{t.pitch}</p><p>{t.desc}</p><p className="facts">{t.facts.map(f => <span key={f}>{f}</span>)}</p></div>
   </header>
   <figure className="rg-cover rg-fig"><ShotImg s={COVER} lang={lang} sizes="(min-width: 1360px) 1240px, 100vw" eager/><Caption s={COVER} lang={lang}/></figure>
   <section id="lugares" className="rg-section" aria-labelledby="rg-lugares">
    <div className="rg-section-head"><h2 id="rg-lugares">{es ? 'Lugares' : 'Places'}</h2><p>{es ? 'Pueblo, cementerio, templo, costa y portal: zonas del mismo mundo.' : 'Village, graveyard, temple, coast and portal: areas of the same world.'}</p></div>
    <div className="rg-grid">{PLACES.map(s => fig(s, half))}</div>
   </section>
   <section id="agua" className="rg-section" aria-labelledby="rg-agua">
    <div className="rg-section-head"><h2 id="rg-agua">{es ? 'La misma agua, tres cámaras' : 'The same water, three cameras'}</h2><p>{es ? 'La cascada y el templo comparten lago. Son tres de las cámaras del juego sobre esa misma agua.' : 'The waterfall and the temple share a lake. These are three of the game’s cameras on that same water.'}</p></div>
    <div className="rg-grid rg-three" tabIndex={0} role="group" aria-label={es ? 'Tres cámaras sobre la misma agua, desliza para verlas' : 'Three cameras on the same water, swipe to see them'}>{WATER.map(s => fig(s, third))}</div>
   </section>
   <section id="camara-1" className="rg-section" aria-labelledby="rg-c1">
    <div className="rg-section-head"><h2 id="rg-c1">{es ? 'Desde la cámara 1' : 'From camera 1'}</h2><p>{es ? 'La cámara con la que se juega: alta, en diagonal y sin perspectiva.' : 'The camera you play with: high, diagonal and without perspective.'}</p></div>
    <div className="rg-grid">{TOP.map(s => fig(s, half))}</div>
   </section>
   <section id="video"className="rg-section" aria-labelledby="rg-video">
    <div className="rg-section-head"><h2 id="rg-video">{es ? 'En movimiento' : 'In motion'}</h2><p>{es ? 'El cementerio de noche y el principio del juego desde la bodycam de Null. Grabado del juego con su sonido; empieza en silencio.' : 'The graveyard at night and the start of the game through Null’s bodycam. Recorded from the game with its sound; it starts muted.'}</p></div>
    <div className="rg-grid rg-videos">{CLIPS.map(c => <ClipVideo key={c.file} c={c} lang={lang}/>)}</div>
    <div className="rg-grid rg-stills">{BODY.map(s => fig(s, half))}</div>
   </section>
   <p className="rg-more"><a className="inline-link" href="/#graphics" data-title="Game dev">{es ? 'El personaje en tres estilos, en la portada' : 'The character in three styles, on the home page'}<ArrowRight size={18}/></a></p>
  </div>
  <Lightbox shot={open} lang={lang} onClose={() => setOpen(null)}/>
  <nav data-c data-zone={es ? 'Siguiente' : 'Next'} className={`case-next wrap project-${next.id}`} aria-label={es ? 'Siguiente proyecto' : 'Next project'}><a href={`/proyectos/${next.slug}`} data-title={next.title}><span>{es ? 'Siguiente proyecto' : 'Next project'}</span><strong>{next.title}</strong><ArrowRight size={26}/></a></nav>
 </main>;
}
