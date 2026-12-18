import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';

test.beforeEach(async ({page},info)=>{
 if(info.title.includes('English by default') || info.title.includes('consistent name')) return;
 await page.addInitScript(()=>{if(!localStorage.getItem('bruno-language-choice')) localStorage.setItem('bruno-language-choice','es')});
});

// Proyectos nuevos: gráficas y SQL del analizador, planta, inventario, menú y PIN de canje.
test.beforeEach(async ({ page }) => { await page.addInitScript(() => sessionStorage.setItem('bruno-intro', '1')); });

test('csv analyzer: charts from suggestions and SQL queries that can be charted', async ({ page }) => {
 await page.goto('/proyectos/analizador-csv/app');
 await page.getByRole('tab', { name: 'Graficar' }).click();
 await expect(page.locator('.ch-ideas button')).toHaveCount(4);
 await page.getByRole('button', { name: 'Dona' }).click();
 await expect(page.locator('.ch-canvas svg path.ch-seg').first()).toBeVisible();
 await page.getByRole('tab', { name: 'Preguntar con SQL' }).click();
 await expect(page.getByRole('button', { name: 'Ejecutar' })).toBeEnabled({ timeout: 15000 });
 await page.getByLabel('Consulta SQL').fill('SELECT linea, COUNT(*) AS n FROM datos GROUP BY linea ORDER BY linea;');
 await page.getByRole('button', { name: 'Ejecutar' }).click();
 await expect(page.locator('.sq-meta[role=status]')).toContainText('3 filas');
 await page.getByLabel('Consulta SQL').fill('SELECT nada FROM datos');
 await page.getByRole('button', { name: 'Ejecutar' }).click();
 await expect(page.locator('.sq-err')).toContainText('no such column');
 await page.locator('.sq-examples button').nth(1).click();
 await page.getByRole('button', { name: 'Graficar este resultado' }).click();
 await expect(page.locator('.ch-canvas svg')).toBeVisible();
 await expect(page.getByRole('button', { name: /Volver a todo el archivo/ })).toBeVisible();
});

test('csv analyzer opens what Excel in Spanish saves: accents, broken rows and .xlsx', async ({ page }) => {
 await page.goto('/proyectos/analizador-csv/app');
 const input = page.locator('.dw-workbench input[type=file]').first();
 await input.setInputFiles({ name: 'excel.csv', mimeType: 'text/csv', buffer: Buffer.from('Línea;Estación;Piezas\r\nL1;Carrocería;120\r\nL2;Pintura\r\n\r\n', 'latin1') });
 await expect(page.getByRole('columnheader', { name: 'Estación' })).toBeVisible();
 await expect(page.locator('.dw-note')).toContainText('1 fila corta completada');
 await expect(page.locator('.dw-error')).toHaveCount(0);
 const XLSX = await import('xlsx');
 const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Fecha', 'Línea', 'Piezas'], ['2026-03-01', 'L1', 120]]), 'Hoja1');
 await input.setInputFiles({ name: 'reporte.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) });
 await expect(page.getByRole('columnheader', { name: 'Fecha' })).toBeVisible();
});

test('plant: three reports cross-check into exceptions and OEE per line', async ({ page }) => {
 await page.goto('/proyectos/planta/app');
 await expect(page.locator('.pl-line')).toHaveCount(3);
 await expect(page.locator('.pl-kpis div').nth(1).locator('dd')).toHaveText('9');
 await expect(page.locator('.pl-ex')).toContainText('lote 4482');
 await page.locator('.pl-limit input').fill('8');
 await expect(page.locator('.pl-kpis div').nth(1).locator('dd')).toHaveText('8');
 await page.locator('.pl-filter button', { hasText: 'Sin inspección' }).click();
 await expect(page.locator('.pl-ex li')).toHaveCount(2);
});

test('inventory: search by name moves stock, unknown codes get registered, and a label photo is read', async ({ page }) => {
 await page.goto('/proyectos/inventario/app');
 const search = page.getByLabel('Nombre o código');
 await search.fill('sellador');
 await page.locator('.inv-hits button', { hasText: 'Sellador de parabrisas' }).click();
 const sheet = page.getByRole('dialog', { name: 'Sellador de parabrisas 310 ml' });
 await expect(sheet.locator('.inv-onhand b')).toHaveText('34');
 await sheet.getByRole('button', { name: 'Entra' }).click();
 await expect(sheet.locator('.inv-onhand b')).toHaveText('35');
 await sheet.getByRole('button', { name: 'Sale' }).click();
 await expect(sheet.locator('.inv-onhand b')).toHaveText('34');
 // El código de barras del producto, en la hoja: se fotografía y se lee.
 await sheet.getByText('Más del producto').click();
 const svg = await sheet.locator('.inv-bc').innerHTML();
 await sheet.getByLabel('Cerrar').click();
 // Un código que no existe pide el nombre y deja el producto dado de alta.
 await search.fill('7509999999991');
 await search.press('Enter');
 await page.getByPlaceholder('Nombre del producto').fill('Cinta de aluminio');
 await page.getByRole('button', { name: 'Guardar' }).click();
 await expect(page.getByRole('dialog', { name: 'Cinta de aluminio' })).toBeVisible();
 await page.getByRole('dialog').getByLabel('Cerrar').click();
 const png = await page.evaluate(async s => {
  const img = new Image(); img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(s))); await img.decode();
  const c = document.createElement('canvas'); c.width = img.width * 2; c.height = img.height * 2;
  const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png').split(',')[1];
 }, svg);
 await page.locator('.inv-photo input').setInputFiles({ name: 'etiqueta.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
 await expect(page.getByRole('dialog', { name: 'Sellador de parabrisas 310 ml' }).locator('.inv-onhand b')).toHaveText('34', { timeout: 15000 });
});



test('menu: the customer builds an order, and the builder makes a link that fits a chip', async ({ page }) => {
 await page.goto('/menu?mesa=7');
 await page.getByRole('button', { name: 'Agregar Al pastor (4)' }).click();
 await page.getByRole('button', { name: 'Agregar otro' }).click();
 await page.getByRole('button', { name: 'Agregar Agua fresca 1 L' }).click();
 await expect(page.locator('.mn-cart-sum')).toContainText('3 en tu pedido');
 await expect(page.locator('.mn-cart-sum')).toContainText('$218');
 await page.goto('/nfc#menu');
 await expect(page.getByLabel('Enlace del menú')).toHaveValue(/\/menu#/);
 await page.getByLabel('Mesa (opcional: un QR por mesa)').fill('12');
 await expect(page.getByLabel('Enlace del menú')).toHaveValue(/\/menu\?mesa=12#/);
 await expect(page.locator('.mb-chip')).toContainText('NTAG21');
});

test('stamp card with PIN: a wrong PIN does not redeem, the right one does', async ({ page }) => {
 const k = createHash('sha256').update('cafe-prueba:2468').digest('hex').slice(0, 10);
 await page.goto(`/sello?n=Cafe%20Prueba&m=3&p=Un%20cafe&k=${k}&demo`);
 for (let i = 0; i < 2; i++) await page.getByRole('button', { name: /Demo/ }).click();
 await page.getByRole('button', { name: 'Canjear premio' }).click();
 await page.getByLabel('PIN').fill('1111');
 await page.getByRole('button', { name: 'Sí, canjeado' }).click();
 await expect(page.locator('.st-err')).toHaveText('PIN incorrecto.');
 await page.getByLabel('PIN').fill('2468');
 await page.getByRole('button', { name: 'Sí, canjeado' }).click();
 await expect(page.locator('.st-count')).toHaveText('0/3');
});

test('on a phone every project page is one column, the title fits and nothing overflows', async ({ page }) => {
 test.setTimeout(90000);
 await page.setViewportSize({ width: 390, height: 844 });
 for (const slug of ['club-nfc', 'analizador-csv', 'planta', 'graficas-de-control', 'inventario', 'entrega-de-turno', 'vibemap', 'punto-u', 'la-casa-del-angel']) {
  await page.goto(`/proyectos/${slug}`);
  const head = await page.locator('.case-head').evaluate(e => ({ cols: getComputedStyle(e).gridTemplateColumns.split(' ').length, h1: e.querySelector('h1')!.getBoundingClientRect().right, doc: document.documentElement.scrollWidth }));
  expect(head.cols, slug).toBe(1);
  expect(head.h1, slug).toBeLessThanOrEqual(390);
  expect(head.doc, slug).toBe(390);
 }
});

test('an Excel workbook with several sheets opens the one with data and lets you switch', async ({ page }) => {
 await page.goto('/proyectos/analizador-csv/app');
 const XLSX = await import('xlsx');
 const wb = XLSX.utils.book_new();
 XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Reporte semanal']]), 'Portada');
 XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Fecha', 'Línea', 'Piezas'], ['2 mar 2026', 'L1', 120], ['2026-03-03', 'L2', 98]]), 'Producción');
 XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Folio', 'Defecto'], ['Q-1', 'Rayón'], ['Q-2', 'Golpe'], ['Q-3', 'Rayón']]), 'Calidad');
 await page.locator('.dw-workbench input[type=file]').setInputFiles({ name: 'semana.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) });
 const sheet = page.getByLabel('Hoja de Excel');
 await expect(sheet).toHaveValue('Producción');
 await expect(page.locator('.dw-kpis dd').nth(0)).toHaveText('2');
 await expect(page.locator('.dw-workbench')).toContainText('Fechas en 2 formatos');
 await sheet.selectOption('Calidad');
 await expect(page.locator('.dw-kpis dd').nth(0)).toHaveText('3');
 await expect(page.locator('.dw-sheet')).toContainText('abrí «Calidad»');
});

test('plant: a report with odd column names gets mapped by hand, and exceptions can be ticked off', async ({ page }) => {
 await page.goto('/proyectos/planta/app');
 const csv = 'Fecha de producción,Turno,Línea,No. de orden,Meta,Piezas OK,Tiempo disponible,Ciclo\n2026-03-09,Matutino,L1,4411,400,392,450,60\n2026-03-09,Matutino,L2,4412,330,318,450,72';
 await page.locator('.pl-file').first().locator('input[type=file]').setInputFiles({ name: 'mi_reporte.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
 const box = page.locator('.pl-file').first();
 await expect(box.locator('.pl-miss')).toContainText('Dime cuál es cuál');
 await box.locator('.pl-miss label', { hasText: 'lote' }).locator('select').selectOption({ label: 'No. de orden' });
 await box.locator('.pl-miss label', { hasText: 'producidas' }).locator('select').selectOption({ label: 'Piezas OK' });
 await expect(box.locator('.pl-mapped')).toContainText('asignadas a mano');
 // Calidad de ejemplo ya no se mezcla con producción propia: se sube la suya.
 await page.locator('.pl-file').nth(1).locator('input[type=file]').setInputFiles({ name: 'calidad.csv', mimeType: 'text/csv', buffer: Buffer.from('fecha,turno,linea,lote,revisadas,rechazadas\n2026-03-09,Matutino,L1,4411,392,20') });
 await expect(page.locator('.pl-total')).toBeVisible();
 await expect(page.locator('.pl-shifts tbody tr')).toHaveCount(1);
 const first = page.locator('.pl-ex li').first();
 await first.getByLabel('Resuelta').check();
 await expect(first).toHaveClass(/is-done/);
 await expect(page.locator('.pl-progress')).toContainText('1 de');
});



test('inventory: a QR from a label opens the product sheet, a shelf QR opens the count, and an unknown code asks for a name', async ({ page }) => {
 await page.goto('/proyectos/inventario/app?c=GR-SOLDADURA');
 const sheet = page.getByRole('dialog', { name: 'Soldadura MIG (kg)' });
 await expect(sheet).toContainText('12');
 await expect(page).toHaveURL(/\/proyectos\/inventario\/app$/); // al recargar no se repite
 await sheet.getByRole('button', { name: 'Sale' }).click();
 await expect(sheet.getByRole('status')).toContainText('quedan 11');
 await sheet.getByLabel('Más', { exact: true }).click();
 await sheet.getByRole('button', { name: 'Entra' }).click();
 await expect(sheet.getByRole('status')).toContainText('quedan 13');
 await sheet.getByLabel('Cerrar').click();
 // La cámara de la app también entiende el enlace completo del QR, no sólo el código.
 await page.getByLabel('Nombre o código').fill('https://bruno-portfolio-azure.vercel.app/proyectos/inventario/app?c=GR-GRASA');
 await page.getByLabel('Nombre o código').press('Enter');
 await expect(page.getByRole('dialog', { name: 'Grasa para rodamiento (kg)' })).toBeVisible();
 // QR de estante: abre el conteo de ese estante.
 await page.goto('/proyectos/inventario/app?c=UB-B2');
 await expect(page.locator('.inv-count select')).toHaveValue('UB-B2');
 await expect(page.locator('.inv-cycle li', { hasText: 'Punta de torque' })).toBeVisible();
 await page.goto('/proyectos/inventario/app?c=GR-NUEVO');
 await expect(page.getByRole('dialog', { name: 'Código nuevo' })).toContainText('GR-NUEVO');
});

test('inventory: a shelf is counted, the difference is adjusted, and the kardex and the order list show it', async ({ page }) => {
 await page.goto('/proyectos/inventario/app');
 const nav = page.getByRole('navigation', { name: 'Secciones' });
 await nav.getByRole('button', { name: 'Contar' }).click();
 await page.locator('.inv-count select').selectOption('UB-B2');
 const punta = page.locator('.inv-cycle li', { hasText: 'Punta de torque' });
 await punta.getByLabel(/Contado de/).fill('1');
 await expect(punta.locator('.diff')).toHaveText('−2');
 await page.getByRole('button', { name: 'El resto cuadra' }).click();
 await page.getByRole('button', { name: /Cerrar conteo \(1 diferencias\)/ }).click();
 await expect(page.getByRole('status').filter({ hasText: 'ajustes en el kardex' })).toBeVisible();
 await nav.getByRole('button', { name: 'Existencias' }).click();
 await expect(page.locator('.inv-products > li', { hasText: 'Punta de torque' }).locator('b')).toHaveText('1');
 await nav.getByRole('button', { name: 'Más' }).click();
 await page.getByRole('button', { name: /Kardex/ }).click();
 await page.getByLabel('Producto').selectOption({ label: 'Punta de torque T40' });
 await expect(page.locator('.inv-kx li').first()).toContainText('Conteo');
 await expect(page.locator('.inv-kx li').first().locator('.d')).toHaveText('−2');
 const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Exportar CSV/ }).click()]);
 expect(dl.suggestedFilename()).toMatch(/^kardex-\d{4}-\d{2}-\d{2}\.csv$/);
 await page.getByRole('button', { name: /Volver/ }).click();
 await page.getByRole('button', { name: /Pedido/ }).click();
 await expect(page.locator('.inv-products li', { hasText: 'Punta de torque' })).toBeVisible(); // 1 < mínimo 4
 await expect(page.locator('a.inv-big')).toHaveAttribute('href', /wa\.me/);
 // Los datos siguen ahí tras recargar.
 await page.reload();
 await nav.getByRole('button', { name: 'Existencias' }).click();
 await expect(page.locator('.inv-products > li', { hasText: 'Punta de torque' }).locator('b')).toHaveText('1');
});

test('shift handover on a touch phone: a card goes from open to closed with taps only', async ({ browser }) => {
 const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
 const page = await ctx.newPage();
 await page.addInitScript(() => sessionStorage.setItem('bruno-intro', '1'));
 await page.goto('/proyectos/entrega-de-turno/app');
 await page.getByRole('button',{name:'Cambiar a español'}).tap();
 const board = page.locator('.sh');
 // En celular se ve una columna a la vez.
 await expect(board.locator('.sh-col.c-doing')).toBeHidden();
 const card = board.locator('.sh-card', { hasText: 'INC-231' });
 await card.getByRole('button', { name: 'Pasar a en curso' }).tap(); // sin responsable: no se mueve y se abre para asignarlo
 await card.getByLabel('Responsable').selectOption('A. Cantú');
 await board.getByRole('tab', { name: /En curso/ }).tap();
 const doing = board.locator('.c-doing .sh-card', { hasText: 'INC-231' });
 await expect(doing).toBeVisible();
 await doing.getByRole('button', { name: 'Tomar foto de evidencia' }).tap();
 await page.locator('input[type=file][accept="image/*"]').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') });
 await doing.getByRole('button', { name: 'Cerrar incidencia' }).tap();
 await board.getByRole('tab', { name: /Cerradas/ }).tap();
 await expect(board.locator('.c-closed .sh-card').first()).toContainText('INC-231');
 await ctx.close();
});

test('shift handover with 60 incidents: filters by line and severity, and long columns fold', async ({ page }) => {
 await page.addInitScript(() => {
  const now = Date.now(), H = 36e5, sev = ['Crítica', 'Mayor', 'Menor'];
  const items = Array.from({ length: 60 }, (_, n) => ({ id: `INC-${300 + n}`, line: `L${1 + n % 3}`, lot: String(4400 + n), defect: `Defecto ${n}`, sev: sev[Math.floor(n / 3) % 3], status: n % 4 === 0 ? 'closed' : n % 4 === 1 ? 'doing' : 'open', owner: n % 4 < 2 ? 'R. Garza' : '', action: '', photo: n % 4 === 0 ? 'demo' : '', at: now - (n % 20) * H / 4 }));
  localStorage.setItem('bruno-turno-v3', JSON.stringify({ items, log: [] }));
 });
 await page.goto('/proyectos/entrega-de-turno/app');
 const open = page.locator('.sh-col.c-open');
 await expect(open.locator('h3 span')).toHaveText('30');
 await expect(open.locator('.sh-card')).toHaveCount(6);
 await open.getByRole('button', { name: 'Ver 24 más' }).click();
 await expect(open.locator('.sh-card')).toHaveCount(30);
 await page.locator('.sh-filters').getByRole('button', { name: 'L2', exact: true }).click();
 await page.locator('.sh-filters').getByRole('button', { name: 'Crítica', exact: true }).click();
 await expect(open.locator('h3 span')).toHaveText('4'); // abiertas de L2 y críticas en los datos de arriba
 await expect(open.locator('.sh-card')).toHaveCount(4);
});

test('projects with their own site open it directly, and the rest open their app in a new tab, with a way back to the project page', async ({ page }) => {
 for (const [slug, url] of [['punto-u', 'https://punto-u-app.vercel.app'], ['vibemap', '/vibemap/index.html'], ['la-casa-del-angel', 'https://la-casa-del-angel.vercel.app']]) {
  await page.goto(`/proyectos/${slug}`);
  await expect(page.locator('.case-head .case-action')).toHaveAttribute('href', url);
 }
 await page.goto('/proyectos/planta');
 await expect(page.locator('.topbar')).toBeVisible();
 await expect(page.getByRole('heading', { name: 'Cómo funciona' })).toBeVisible();
 const launch = page.locator('.case-launch a');
 await expect(launch).toHaveAttribute('target', '_blank');
 const [app] = await Promise.all([page.waitForEvent('popup'), launch.click()]);
 await expect(app).toHaveURL(/\/proyectos\/planta\/app$/);
 await expect(app.locator('#demo')).toBeVisible();
 await expect(app).toHaveTitle(/^Reportes de producción/);
 await expect(app.locator('html')).toHaveClass(/is-app/);
 // Sin nada del portafolio (ni su barra ni el inicio); sólo el crédito del pie, que lleva a la ficha en esa pestaña
 await expect(app.locator('.topbar, a[href="/"], a[href="/#projects"]')).toHaveCount(0);
 await expect(app.getByRole('link', { name: /Presentación|Bruno Salas/ })).toHaveCount(1);
 await expect(app.locator('a.ax-credit')).toHaveAttribute('href', '/proyectos/planta');
 await expect(app.locator('a.ax-credit')).not.toHaveAttribute('target', /.+/);
 await app.locator('a.ax-credit').click();
 await expect(app).toHaveURL(/\/proyectos\/planta$/);
});

test('csv analyzer compares two snapshots of the same report and lists what changed', async ({ page }) => {
 await page.goto('/proyectos/analizador-csv/app');
 const input = page.locator('.dw-workbench input[type=file]').first();
 await input.setInputFiles({ name: 'ayer.csv', mimeType: 'text/csv', buffer: Buffer.from('folio,estatus,piezas\nQ-1,Abierta,120\nQ-2,Abierta,98\nQ-3,Cerrada,80\nQ-4,Abierta,77') });
 await page.getByRole('tab', { name: 'Comparar' }).click();
 await page.locator('.cmp input[type=file]').setInputFiles({ name: 'hoy.csv', mimeType: 'text/csv', buffer: Buffer.from('folio,estatus,piezas\nQ-2,Cerrada,98\nQ-3,Cerrada,80\nQ-1,Cerrada,121\nQ-5,Abierta,60') });
 await expect(page.getByLabel('Emparejar filas por')).toHaveValue('folio');
 await expect(page.locator('.cmp-kpis .k-changed dd')).toHaveText('2');
 await expect(page.locator('.cmp-list')).toContainText('Abierta→Cerrada');
 await page.locator('.cmp-kpis .k-added button').click();
 await expect(page.locator('.cmp-list')).toContainText('Q-5');
 const dl = page.waitForEvent('download');
 await page.getByRole('button', { name: /Descargar diferencias/ }).click();
 expect((await dl).suggestedFilename()).toBe('diferencias.csv');
});

test('control charts: the sample flags the tool wear, and a plain column of readings becomes an individuals chart', async ({ page }) => {
 await page.goto('/proyectos/graficas-de-control/app');
 await expect(page.locator('.spc-verdict')).toHaveClass(/bad/);
 await expect(page.locator('.spc-verdict')).toContainText('Fuera de control');
 await expect(page.locator('.spc-signals')).toContainText('Regla 1');
 await expect(page.locator('.spc-kpis')).toContainText('Cpk');
 // Una sola columna de lecturas, sin subgrupos ni tolerancia: individuales y rango móvil.
 const readings = ['temperatura_C', ...[70.1, 70.4, 69.8, 70.0, 70.3, 69.9, 70.2, 70.1, 69.7, 70.0, 70.2, 69.9]].join('\n');
 await page.locator('.spc input[type=file]').setInputFiles({ name: 'horno.csv', mimeType: 'text/csv', buffer: Buffer.from(readings) });
 await expect(page.locator('.spc-state small')).toContainText('I-MR');
 await expect(page.locator('.spc-verdict')).toHaveClass(/ok/);
 await expect(page.locator('.spc-okmsg')).toBeVisible();
 await page.getByLabel(/Tolerancia máxima/).fill('70.2');
 await expect(page.locator('.spc-kpis')).toContainText('Fuera de tolerancia');
});

test('local AI assistant (in development): only a progress note without a demo', async ({ page }) => {
 await page.goto('/');
 const card = page.locator('#otros .assistant-note', { hasText: 'Asistente de IA' });
 await expect(card).toBeVisible();
 await expect(card.locator('a')).toHaveCount(0);
 await expect(page.locator('a[href*=asistente-ia-local]')).toHaveCount(0);
});
