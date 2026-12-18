import {useGallery} from './gallery-context';
import { ArrowRight } from '@phosphor-icons/react';
import ModelLab from './ModelLab';
import { COVER, PLACES, WATER, ShotImg, Caption, rogueText } from './Rogue';
import './original-scenes.css';

const THUMBS = [PLACES[0], PLACES[1], WATER[0]];

export default function OriginalScenes({ lang, paused }: { lang: 'es' | 'en'; paused: boolean }) {
 const es = lang === 'es', t = rogueText(es);
 const open = useGallery();
 return <section id="graphics" className="wrap gamedev">
  <div className="gd-stop" data-zone="Game dev">
   <div className="gd-feature">
    <button type="button" className="gd-cover" onClick={()=>open('rogue',COVER.file)} aria-label={es ? 'Null Rogue — ver fotos' : 'Null Rogue — view photos'}><figure className="rg-fig"><ShotImg s={COVER} lang={lang} sizes="(min-width: 980px) 780px, 100vw"/><Caption s={COVER} lang={lang}/></figure></button>
    <div className="gd-copy">
     <p className="row-meta"><span>{t.kind}</span><em>{es ? 'En desarrollo' : 'In development'}</em></p>
     <h3><a href="/proyectos/null-rogue" data-title="Null Rogue">Null Rogue</a></h3>
     <p className="pitch">{t.pitch}</p>
     <p className="lead">{es ? 'Lo hago en Godot 4: modelado en Blender, shaders y biomas. Sigue en desarrollo; aquí van capturas del juego tal cual.' : 'I am making it in Godot 4: modeling in Blender, shaders and biomes. Still in development; these are in-game captures as they are.'}</p>
     <div className="gd-thumbs">{THUMBS.map(s => <button type="button" key={s.file} onClick={()=>open('rogue',s.file)}><figure className="rg-fig"><ShotImg s={s} lang={lang} sizes="200px"/><Caption s={s} lang={lang}/></figure></button>)}
      <button type="button" onClick={()=>open('rogue','pilares')}>
       <figure className="rg-fig"><img src="/media/escenas/pilares-pixel-1280.webp" alt={es?'Ocho pilares alrededor de la fuente':'Eight pillars around the fountain'} width="1280" height="720" loading="lazy"/>
        <figcaption className="rg-cap"><span>{es?'Ocho pilares':'Eight pillars'}</span></figcaption>
       </figure>
      </button>
     </div>
     <a className="inline-link" href="/proyectos/null-rogue" data-title="Null Rogue">{es ? 'Ver fotos' : 'View photos'}<ArrowRight size={18}/></a>
    </div>
   </div>
  </div>

  {/* El visor va con el título a la izquierda: así la pieza cabe entera en la pantalla */}
  <div className="gd-block" data-zone={es ? 'Tres estilos' : 'Three styles'}>
   <div className="gd-side"><h3>{es ? 'Un personaje, tres estilos.' : 'One character, three styles.'}</h3><p>{es ? 'Gíralo, acércate y cambia el tamaño del píxel.' : 'Rotate it, zoom in and change the pixel size.'}</p></div>
   <ModelLab lang={lang} paused={paused}/>
  </div>

 </section>;
}
