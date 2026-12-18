import type {Lang} from './content';

export const projectNames = {
 club: { es: 'Tarjeta de sellos', en: 'Loyalty card' },
 inventario: { es: 'Inventario móvil', en: 'Mobile inventory' },
 csv: { es: 'Revisión de CSV y Excel', en: 'CSV and Excel review' },
 turno: { es: 'Incidencias por turno', en: 'Shift incidents' },
 planta: { es: 'Reportes de producción', en: 'Production reports' },
 spc: { es: 'Gráficas de control', en: 'Control charts' },
} satisfies Record<string, Record<Lang,string>>;
