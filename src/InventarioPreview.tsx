import type {Lang} from './content';

export default function InventarioPreview({lang}: {lang:Lang}) {
 const es = lang==='es';
 return <div className="phones">
  <img src="/media/android/inventario-inicio.webp" srcSet="/media/android/inventario-inicio-540.webp 540w, /media/android/inventario-inicio.webp 796w" sizes="(max-width:760px) 45vw, 300px" width="796" height="1564" loading="lazy" alt={es?'Escaneo y productos bajo mínimo':'Scanner and low stock'}/>
  <img src="/media/android/inventario-producto.webp" srcSet="/media/android/inventario-producto-540.webp 540w, /media/android/inventario-producto.webp 796w" sizes="(max-width:760px) 45vw, 300px" width="796" height="1564" loading="lazy" alt={es?'Movimientos del producto':'Stock movements'}/>
 </div>;
}
