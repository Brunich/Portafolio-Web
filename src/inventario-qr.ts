import qrcode from 'qrcode-generator';
import { esc } from './print-doc.ts';
import { locName, pname, scanUrl } from './inventario-logic.ts';
import type { Product } from './inventario-logic.ts';

// QR en matriz de módulos: la usan el SVG de las etiquetas y la prueba que lo vuelve a leer con ZXing.
export function qrMatrix(text: string) {
 const qr = qrcode(0, 'M'); qr.addData(text); qr.make();
 const n = qr.getModuleCount();
 return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}
// Negro y blanco puros: el lector los necesita así aunque la app esté en oscuro.
export const qrSvg = (text: string) => { const qr = qrcode(0, 'M'); qr.addData(text); qr.make(); return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); };

// Imagen en grises de la matriz (con zona de silencio), tal como la vería una cámara.
export function qrPixels(text: string, scale = 4, quiet = 4) {
 const m = qrMatrix(text), size = (m.length + quiet * 2) * scale, data = new Uint8ClampedArray(size * size).fill(255);
 m.forEach((row, r) => row.forEach((dark, c) => { if (!dark) return; for (let y = 0; y < scale; y++) for (let x = 0; x < scale; x++) data[((r + quiet) * scale + y) * size + (c + quiet) * scale + x] = 0; }));
 return { data, width: size, height: size };
}

export type Paper = 'a4' | 'letter';
export type LabelItem = { code: string; title: string; sub: string };
export const productLabels = (ps: Product[], es: boolean): LabelItem[] => ps.map(p => ({ code: p.code, title: pname(p, es), sub: p.loc ? locName(p.loc, es, ps) : '' }));
export const locationLabels = (codes: string[], ps: Product[], es: boolean): LabelItem[] => codes.map(c => ({ code: c, title: locName(c, es, ps), sub: es ? 'Estante · escanea para contar' : 'Shelf · scan to count' }));

// Hoja imprimible: rejilla de 3 × 8 (A4) o 3 × 7 (carta). Cada etiqueta lleva QR, nombre y código legible.
export function labelSheetHtml(items: LabelItem[], origin: string, paper: Paper) {
 const rows = paper === 'a4' ? 8 : 7, per = 3 * rows;
 const cell = (i: LabelItem) => `<figure><div class="qr">${qrSvg(scanUrl(origin, i.code))}</div><figcaption><b>${esc(i.title)}</b><i>${esc(i.sub)}</i><code>${esc(i.code)}</code></figcaption></figure>`;
 const pages: string[] = [];
 for (let k = 0; k < items.length; k += per) pages.push(`<section>${items.slice(k, k + per).map(cell).join('')}</section>`);
 const css = `@page{size:${paper === 'a4' ? 'A4' : 'letter'};margin:8mm}body{font:11px/1.25 Arial,sans-serif}
section{display:grid;grid-template-columns:repeat(3,1fr);grid-auto-rows:${paper === 'a4' ? '35.5mm' : '35.2mm'};gap:0;break-after:page}section:last-child{break-after:auto}
figure{display:grid;grid-template-columns:27mm 1fr;gap:2.5mm;align-items:center;margin:0;padding:2mm 2.5mm;border:.2mm dashed #1c1d1a;overflow:hidden}
.qr svg{display:block;width:27mm;height:27mm}figcaption{display:grid;gap:.6mm;min-width:0}b{font-size:10.5px;overflow-wrap:anywhere}i{font-style:normal;font-size:8.5px;color:#4a4c46}code{font:700 10px Consolas,monospace;overflow-wrap:anywhere}`;
 return { html: pages.join(''), css };
}
