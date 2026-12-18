import type {Lang} from './content';

export default function InventarioPreview({lang}: {lang:Lang}) {
 const es = lang==='es';
 return <div className="phones">
  <img src="/media/android/inventario-inicio.webp" width="796" height="1564" loading="lazy" alt={es?'Escaneo y productos bajo mínimo':'Scanner and low stock'}/>
  <img src="/media/android/inventario-producto.webp" width="796" height="1564" loading="lazy" alt={es?'Movimientos del producto':'Stock movements'}/>
 </div>;
}
