import Sellito from './sellos-app';

// La demo de Sellito: tarjeta del cliente, caja con código rotativo, panel del dueño y configuración.
// La lógica vive en sellos-logic.ts y la pantalla en sellos-app.tsx; loyalty-demo.css es sólo de la portada.
export default function LoyaltyDemo({ lang }: { lang: 'es' | 'en' }) {
 return <Sellito lang={lang}/>;
}
