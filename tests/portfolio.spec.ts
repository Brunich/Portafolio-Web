import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.beforeEach(async ({page},info)=>{
 if(info.title.includes('Spanish by default') || info.title.includes('consistent name')) return;
 await page.addInitScript(()=>{if(!localStorage.getItem('bruno-idioma')) localStorage.setItem('bruno-idioma','es')});
});

test('portfolio has working bilingual navigation, project pages and CV', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', {level:1})).toContainText('Desarrollo web');
  await page.getByRole('button', { name:'Switch to English' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  await expect(page.getByRole('link', {name:'View projects',exact:true})).toBeVisible();
  await page.getByRole('button', { name:'Cambiar a español' }).click();
  await page.locator('#p-punto .project-links a').click();
  await expect(page).toHaveURL(/\/proyectos\/punto-u$/);
  await expect(page.getByRole('heading',{level:1})).toHaveText('Punto U');
  await expect(page.getByRole('heading',{name:'Cómo funciona'})).toBeVisible();
  await expect(page.locator('.how li')).toHaveCount(3);
  await expect(page.locator('.case-next')).toHaveCount(0);
  expect((await request.get('/cv/Bruno-Salas-ES.pdf')).status()).toBe(200);
  expect((await request.get('/og.png')).status()).toBe(200);
});

test('mobile and desktop have no horizontal overflow or serious accessibility errors', async ({ page }) => {
  test.setTimeout(360000);
  // Sin animaciones: el contraste se mide en el estado final, no a media transición.
  await page.emulateMedia({reducedMotion:'reduce'});
  for (const width of [1440,390]) {
    await page.setViewportSize({width,height:900});
    for (const path of ['/','/proyectos/club-nfc','/proyectos/club-nfc/app','/proyectos/analizador-csv','/proyectos/analizador-csv/app','/proyectos/entrega-de-turno','/proyectos/la-casa-del-angel','/proyectos/graficas-de-control','/proyectos/vibemap','/proyectos/punto-u','/proyectos/ia-rogue','/sobre-mi','/proyectos/planta','/proyectos/inventario','/menu','/nfc']) {
      await page.goto(path,{waitUntil:'networkidle'});
      await expect(page.getByRole('heading',{level:1})).toBeVisible();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), `${path} @${width}`).toBe(true);
      const scan = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
      expect(scan.violations, `${path} @${width}`).toEqual([]);
    }
  }
});

test('landing stays a summary: heavy demos live on their own pages', async ({page})=>{
 await page.goto('/');
 await expect(page.locator('.dw-workbench')).toHaveCount(0);
 await expect(page.locator('.ld-stage')).toHaveCount(0);
 await expect(page.locator('.sh')).toHaveCount(0);

 await expect(page.locator('.project-index li')).toHaveCount(8);
 const order = await page.locator('#projects .row').evaluateAll(rows=>rows.map(r=>r.id));
 expect(order).toEqual(['p-casa','p-club','p-vibe','p-punto','p-inventario','p-csv','p-turno']);
 await expect(page.locator('#p-casa .row-num')).toHaveText('01 / 07');
 await expect(page.locator('#otros')).toContainText('Trabajo en progreso');
 await expect(page.locator('main a[href$="/app"], .hx a[href^="http"], #projects a[href^="http"]')).toHaveCount(0);
 // Sin lemas viejos de folleto.
 for (const old of ['Todas se pueden probar.','Hobby profesional','Hablemos de tu proyecto','Tráiler de Null Rogue']) await expect(page.locator('main')).not.toContainText(old);
 // «En desarrollo» sólo donde es cierto: otros trabajos, el juego, la línea de Android y los datos de cada fila.
 const withDev = await page.evaluate(()=>[...document.querySelectorAll('main *')]
  .filter(el=>el.children.length===0 && /en desarrollo|in development/i.test(el.textContent ?? ''))
  .map(el=>el.closest('.others-grid, .others-more, #graphics, .facts') ? 'ok' : (el.parentElement?.className ?? el.tagName)));
 expect(withDev.length).toBeGreaterThan(0);
 for (const c of withDev) expect(c).toBe('ok');
 // El límite cuida que no vuelvan los apartados largos.
 expect(await page.evaluate(()=>document.documentElement.scrollHeight)).toBeLessThan(15000);

 const access = page.locator('.hx-list > li');
 await expect(access).toHaveCount(3);
 await access.nth(1).hover();
 await expect(access.nth(1)).toHaveClass(/\bon\b/);
 await expect(access.nth(1).locator('.hx-open')).toHaveAttribute('href','/proyectos/club-nfc');
 await expect(access.nth(2).locator('.hx-open')).toHaveAttribute('href','/proyectos/vibemap');
 await access.first().locator('.hx-open').click();
 await expect(page).toHaveURL(/\/proyectos\/la-casa-del-angel$/);
 await expect(page.locator('.case-action')).toHaveAttribute('href','https://la-casa-del-angel.vercel.app');
 await expect(page.locator('.screens img')).toHaveCount(10);
 await expect(page.locator('.screens img').first()).toHaveAttribute('src',/casa-direccion/);
});

test('reports and charts sit after contact with working links to each demo',async({page})=>{
 await page.goto('/');
 const section=page.locator('#contact + #otros');
 await expect(section.locator('h3')).toHaveText(['Reportes de producción','Gráficas de control','Asistente de IA']);
 for(const slug of ['planta','graficas-de-control']){
  const path='/proyectos/'+slug;
  await expect(page.locator(`#projects a[href="${path}"]`)).toHaveCount(0);
  await section.locator(`a[href="${path}"]`).click();
  await expect(page.locator('.project-kind')).toContainText('En desarrollo');
  await expect(page.locator('.case-action')).toHaveAttribute('href',path+'/app');
  await page.locator('.case-back').click();
  await expect(section).toBeInViewport();
 }
});

test('pages stay in the tab; apps and external sites open a new one and say so', async ({page})=>{
 await page.goto('/proyectos/planta');
 const [app] = await Promise.all([page.waitForEvent('popup'), page.locator('.case-action').click()]);
 await expect(app).toHaveURL(/\/proyectos\/planta\/app$/);
 await expect(page).toHaveURL(/\/proyectos\/planta$/);
 await expect(app.locator('.ax-credit')).toBeVisible();
 await app.locator('.ax-credit').click();
 await expect(app).toHaveURL(/\/proyectos\/planta$/);
 await expect(app.getByRole('heading',{level:1})).toBeVisible();
 await app.close();
 for (const path of ['/','/proyectos/planta','/proyectos/vibemap','/proyectos/club-nfc']) {
  await page.goto(path);
  const bad = await page.evaluate(()=>[...document.querySelectorAll<HTMLAnchorElement>('main a[href], footer a[href]')].filter(a=>{
   const out = new URL(a.href).origin !== location.origin && a.protocol.startsWith('http');
   if (out) return a.target !== '_blank' || !/noopener/.test(a.rel) || !/noreferrer/.test(a.rel) || !a.querySelector('.sr-only');
   const app = /^\/proyectos\/[a-z0-9-]+\/app$/.test(a.pathname);
   return app ? a.target !== '_blank' || !/noopener/.test(a.rel) || !a.querySelector('.sr-only') : a.target === '_blank' && a.pathname.startsWith('/proyectos/');
  }).map(a=>a.href));
  expect(bad, path).toEqual([]);
 }
});

test('shift handover: an incident cannot be closed without evidence, and the handover lists what is open', async ({page,request})=>{
 await page.goto('/proyectos/entrega-de-turno/app');
 const board=page.locator('.sh');
 await board.getByRole('button',{name:'Nueva incidencia'}).click();
 await board.getByLabel('Lote').fill('4480');
 await board.getByLabel('Defecto').fill('Soldadura incompleta');
 await board.getByRole('button',{name:'Registrar'}).click();
 const item=board.locator('.c-open .sh-card',{hasText:'INC-233'});
 await expect(item).toContainText('Soldadura incompleta');
 await item.getByRole('button',{expanded:false}).click();
 await item.getByLabel('Responsable').selectOption('M. Salinas');
 const card=board.locator('.c-doing .sh-card',{hasText:'INC-233'});
 await expect(card.getByRole('button',{name:'Sin evidencia no se cierra'})).toBeDisabled();
 await card.getByRole('button',{name:'Tomar foto de evidencia'}).click();
 await page.locator('input[type=file][accept="image/*"]').setInputFiles({name:'foto.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64')});
 await card.getByRole('button',{name:'Cerrar incidencia'}).click();
 await expect(board.locator('.c-closed')).toContainText('INC-233');
 await board.getByRole('button',{name:'Entregar turno'}).click();
 await expect(board.locator('.sh-summary')).toContainText('INC-231');
 await expect(board.locator('.sh-summary > ol')).not.toContainText('INC-233'); // no está pendiente…
 await expect(board.locator('.sh-proofs')).toContainText('INC-233'); // …sale con su evidencia
 await page.goto('/');
 await expect(page.locator('a[download]').first()).toHaveAttribute('href','/cv/Bruno-Salas-ES.pdf');
 await page.getByRole('button', { name:'Switch to English' }).click();
 await expect(page.locator('a[download]').first()).toHaveAttribute('href','/cv/Bruno-Salas-EN.pdf');
 await page.getByRole('button', { name:'Cambiar a español' }).click();
 expect((await request.get('/cv/Bruno-Salas-EN.pdf')).status()).toBe(200);
});

test('game block: cover, four thumbnails, static pillars and the Null Rogue page', async ({page})=>{
 await page.goto('/');
 const block=page.locator('#graphics');
 await expect(block.locator('.gd-stop h3')).toHaveText('Null Rogue');
 await expect(block.locator('.gd-thumbs button')).toHaveCount(4);
 await expect(block.locator('.gd-thumbs img[src*="pilares-pixel"]')).toHaveCount(1);
 await expect(block.locator('.pano-pixel')).toHaveCount(0);
 await expect(page.locator('#contact + #otros')).toHaveCount(1);
 await block.getByRole('link',{name:'Ver fotos',exact:true}).click();
 await expect(page).toHaveURL(/\/proyectos\/null-rogue$/);
 await expect(page.getByRole('heading',{level:1})).toHaveText('Null Rogue');
 await expect(page.locator('#lugares figure')).toHaveCount(6);
 await expect(page.locator('#agua figure')).toHaveCount(3);
 // Fotos 16:9 con tamaño, alt real y carga diferida; el pie dice lugar / cámara / hora.
 for (const img of await page.locator('#lugares img, #agua img').all()) {
  await expect(img).toHaveAttribute('loading','lazy');
  const w=Number(await img.getAttribute('width')), h=Number(await img.getAttribute('height'));
  expect(w*9).toBe(h*16);
  expect((await img.getAttribute('alt'))!.length).toBeGreaterThan(20);
 }
 await expect(page.locator('#agua .rg-cap').first().locator('span')).toHaveCount(3);
});

test('3D style comparison responds to keyboard and style pairs',async({page})=>{
 await page.goto('/');
 const slider=page.getByRole('slider',{name:'Comparación de estilos sobre el modelo'});
 await slider.scrollIntoViewIfNeeded();await slider.focus();await slider.press('ArrowRight');
 await expect(slider).toHaveValue('51');
 await page.locator('#graphics').getByRole('button',{name:/^Cel shading/}).click();
 await expect(page.locator('.model-lab .original-side-labels')).toContainText('Cel shading');
 await expect(page.locator('#graphics')).not.toContainText('Definitive');
});

test('csv analyzer page: mind map, automatic fixes and second sample',async({page})=>{
 await page.goto('/proyectos/analizador-csv/app');
 // Lo primero que se ve al entrar a la demo es lo encontrado, arriba de la tabla; el mapa vive en «Columnas».
 const found=await page.locator('.cf').boundingBox(), table=await page.locator('.dw-tablewrap').boundingBox();
 expect(found!.y).toBeLessThan(table!.y);
 await expect(page.locator('.cf-chip.fix')).toContainText('6 con arreglo automático');
 await page.getByRole('tab',{name:'Columnas'}).click();
 const map=page.locator('.dw-mindmap');await map.scrollIntoViewIfNeeded();
 await expect(map.locator('.mm-branch')).toHaveCount(10);
 await page.getByRole('tab',{name:'Revisar y limpiar'}).click();
 const problems=page.locator('.dw-kpis div').nth(3).locator('dd');
 await expect(problems).toHaveText('7');
 await page.getByRole('button',{name:/Arreglar lo automático/}).click();
 await expect(problems).toHaveText('1'); // sólo queda la regla de negocio, que no se arregla sola
 await expect(page.locator('.dw-kpis div').first().locator('dd')).toHaveText('22');
 await page.getByRole('button',{name:'Organismo de agua'}).click();
 await expect(page.locator('.cf')).toContainText('Negativos en «dias_para_atender»');
 // El padrón de clientes enseña las reglas de México: RFC, teléfono, correo y CP con formato de un clic.
 await page.getByRole('button',{name:'Padrón de clientes'}).click();
 await expect(page.locator('.cf')).toContainText('RFC inválido en «rfc»');
 await page.getByRole('button',{name:/Arreglar lo automático/}).click();
 await expect(page.locator('.dw-tablewrap')).toContainText('FCU190711K21');
});

test('the customer receives a stamp without checkout controls',async({page})=>{
 await page.goto('/proyectos/club-nfc/app');
 await expect(page.locator('.sample-card .st-count')).toHaveText('1/8');
 await expect(page.locator('.sample-card :is(button,select,input)')).toHaveCount(0);
 await page.reload();
 await expect(page.locator('.sample-card .st-count')).toHaveText('1/8');
 await page.locator('.owner-entry').click();
 await expect(page.getByLabel('Sellos por visita')).toBeVisible();
});
test('stamp card from the NFC chip: one stamp a day, and the reward resets it',async({page})=>{
 await page.goto('/sello?n=Cafe%20Prueba&m=5&p=Un%20cafe&c=5fcfa9');
 await expect(page.locator('.st-count')).toHaveText('1/5');
 await expect(page.getByRole('heading',{level:1})).toHaveText('¡Bienvenido a Cafe Prueba!');
 await page.reload();
 await expect(page.locator('.st-count')).toHaveText('1/5');
 await expect(page.getByRole('heading',{level:1})).toHaveText('Ya tienes el sello de hoy.');
 await page.goto('/sello?n=Cafe%20Prueba&m=5&p=Un%20cafe&c=5fcfa9&demo');
 await page.getByRole('button',{name:/Demo/}).click();
 await expect(page.getByRole('heading',{level:1})).toHaveText('¡Sello de hoy listo!');
 for (let i=0;i<3;i++) await page.getByRole('button',{name:/Demo/}).click();
 await expect(page.locator('.st-count')).toHaveText('5/5');
 await page.getByRole('button',{name:'Canjear premio'}).click();
 await page.getByRole('button',{name:'Sí, canjeado'}).click();
 await expect(page.locator('.st-count')).toHaveText('0/5');
 await page.goto('/nfc');
 await page.getByLabel('Nombre del negocio').fill('Café Prueba');
 await expect(page.locator('.merchant .st-card')).toContainText('Café Prueba');
});

test('Spanish by default; a link with the English choice opens in English',async({page,browser})=>{
 await page.goto('/');
 await expect(page.locator('#intro')).toHaveCount(0);
 await expect(page.locator('html')).toHaveAttribute('lang','es');
 await expect(page.getByRole('heading',{level:1})).toContainText('Desarrollo web');
 await expect(page.locator('.hx-name').first()).toHaveText('La Casa del Ángel');
 await page.getByRole('button',{name:'Switch to English'}).click();
 await expect(page).toHaveURL(/\?lang=en$/);
 await page.locator('#p-punto .project-links a').click();
 await expect(page).toHaveURL(/\/proyectos\/[^?]+\?lang=en/);
 const enlace=page.url();
 // Otra persona, sin nada guardado, abre el enlace copiado
 const otro=await browser.newContext(); const visita=await otro.newPage();
 await visita.goto(enlace);
 await expect(visita.locator('html')).toHaveAttribute('lang','en');
 await otro.close();
 await page.getByRole('button',{name:'Cambiar a español'}).click();
 await expect(page).not.toHaveURL(/lang=/);
});

test('on desktop each wheel step moves one zone, and the index jumps to a project',async({page})=>{
 await page.setViewportSize({width:1440,height:860});
 await page.goto('/');
 await expect(page.locator('html')).toHaveClass(/paged/);
 await page.mouse.move(700,400);
 await page.mouse.wheel(0,120);
 await expect(page.locator('main [data-zone].zone-in')).toHaveAttribute('data-zone','Proyectos');
 await page.waitForTimeout(400);
 await page.mouse.wheel(0,120);
 await expect(page.locator('main [data-zone].zone-in')).toHaveAttribute('data-zone','La Casa del Ángel');
 await page.locator('.topnav').getByRole('link',{name:'Proyectos',exact:true}).click();
 await page.locator('.project-index button',{hasText:'Inventario móvil'}).click();
 await expect(page.locator('main [data-zone].zone-in')).toHaveAttribute('data-zone','Inventario móvil');
 // Los enlaces de la barra siguen llevando a secciones que existen tras el reordenamiento.
 for (const id of ['projects','about','graphics','motion','contact']) await expect(page.locator(`#${id}`)).toHaveCount(1);
});

test('the three-styles character fits whole in one wheel stop, even on a small laptop',async({page})=>{
 await page.setViewportSize({width:1366,height:768});
 await page.goto('/');
 await expect(page.locator('html')).toHaveClass(/paged/);
 await page.locator('.topnav').getByRole('link',{name:'Game dev',exact:true}).click();
 await expect(page.locator('main [data-zone].zone-in')).toHaveAttribute('data-zone','Game dev');
 await page.waitForTimeout(1200);
 await page.mouse.move(700,400);
 // Se avanza hasta la parada del personaje (una rueda desde Game dev, con margen por si el telón tarda)
 for(let i=0;i<4;i++){
  if(await page.locator('main [data-zone].zone-in').getAttribute('data-zone')==='Tres estilos')break;
  await page.mouse.wheel(0,120);
  await page.waitForTimeout(1700);
 }
 await expect(page.locator('main [data-zone].zone-in')).toHaveAttribute('data-zone','Tres estilos');
 await page.waitForTimeout(1200);
 const box=await page.locator('.model-lab').evaluate(e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom};});
 expect(box.top).toBeGreaterThan(74);
 expect(box.bottom).toBeLessThanOrEqual(768);
});
test('about me lives on its own page, reached from the contact section', async ({page})=>{
 await page.goto('/');
 await expect(page.locator('#hobbies')).toHaveCount(0);
 await page.locator('.contact-about').click();
 await expect(page).toHaveURL(/\/sobre-mi$/);
 await expect(page.locator('.hob-video video')).toHaveCount(4);
 await expect(page.locator('.hob-photos img')).toHaveCount(9);
});

test.describe('mobile gallery',()=>{
 test.use({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
 test('Punto U shows the two-profile demo and eight full mobile captures',async({page})=>{
  await page.goto('/proyectos/punto-u');
  await expect(page.locator('.how')).toContainText('Acepta con Luis');
  const photos=page.locator('.screens-punto figure img');
  await expect(photos).toHaveCount(8);
  for(const photo of await photos.all()){
   await photo.scrollIntoViewIfNeeded();
   await expect.poll(()=>photo.evaluate((img:HTMLImageElement)=>[img.naturalWidth,img.naturalHeight])).toEqual([780,1560]);
  }
  await page.locator('.screens-punto img[src$="punto-chat.webp"]').tap();
  await expect(page.locator('.gallery-stage img')).toHaveAttribute('src','/media/android/punto-chat.webp');
 });
 test('portrait captures stay correctly selected on rotation and 3D starts automatically',async({page})=>{
  const requests:string[]=[];
  page.on('request',r=>requests.push(r.url()));
  await page.goto('/');
  await page.locator('.hx-view').tap();
  const photo=page.locator('.gallery-stage img');
  await expect(photo).toHaveAttribute('src','/media/android/casa-direccion.webp');
  await page.setViewportSize({width:844,height:390});
  await expect(photo).toHaveAttribute('src','/media/android/casa-direccion.webp');
  await page.locator('.gallery-close').tap();
  await page.setViewportSize({width:390,height:844});
  await page.locator('.hx-tabs button').last().tap();
  await page.locator('.hx-slide.on img[src$="vibe-red.webp"]').tap();
  await expect(photo).toHaveAttribute('src','/media/android/mobile/vibe-red.webp');
  await page.locator('.gallery-close').tap();
  const previews=page.locator('#p-club .nt-phone img');
  await page.locator('#p-club').scrollIntoViewIfNeeded();
  await expect(previews).toHaveCount(2);
  await previews.evaluateAll(images=>Promise.all(images.map(img=>(img as HTMLImageElement).decode())));
  expect(requests.some(url=>url.endsWith('.glb'))).toBe(false);
  await page.locator('.ml-stage').scrollIntoViewIfNeeded();
  await expect(page.locator('.ml-stage canvas')).toBeVisible({timeout:20000});
  await expect(page.locator('.ml-status')).toHaveCount(0,{timeout:20000});
  expect(requests.some(url=>url.endsWith('/media/models/null.glb'))).toBe(true);
 });
 test('single tap hides controls and double tap zooms at the touched point',async({page})=>{
  await page.goto('/');
  await page.locator('.hx-view').tap();
  const photo=page.locator('.gallery-stage img'), nav=page.locator('.gallery-nav');
  await photo.evaluate((img:HTMLImageElement)=>img.decode());
  await photo.tap();
  await expect(nav).toBeHidden();
  const bounds=()=>photo.evaluate(img=>img.getBoundingClientRect().toJSON());
  const box=await bounds(), x=Math.round(box.x+box.width/3), y=Math.round(box.y+box.height/2);
  const twice=async()=>{
   await page.touchscreen.tap(x,y);
   await page.touchscreen.tap(x,y);
  };
  await twice();
  await expect.poll(async()=>(await bounds()).width).toBeGreaterThan(box.width*2);
  const enlarged=await bounds();
  expect(Math.abs(enlarged.x+enlarged.width/3-x)).toBeLessThan(3);
  await expect(nav).toBeHidden();
  await twice();
  await expect.poll(async()=>(await bounds()).width).toBeCloseTo(box.width,0);
  await photo.tap();
  await expect(nav).toBeVisible();
  await expect(page.locator('.gallery-stage.is-zoomed')).toHaveCount(0);
 });
 test('pinch zoom, pan, return to fit and change photo',async({page,browserName})=>{
  test.skip(browserName!=='chromium','Touch input via CDP');
  await page.goto('/');
  await page.locator('.hx-view').tap();
  const photo=page.locator('.gallery-stage img'), zoomed=page.locator('.gallery-stage.is-zoomed');
  await photo.evaluate((img:HTMLImageElement)=>img.decode());
  const bounds=()=>photo.evaluate(img=>img.getBoundingClientRect().toJSON());
  const initial=await bounds(), x=initial.x+initial.width/2, y=initial.y+initial.height/2;
  const cdp=await page.context().newCDPSession(page);
  const touch=(type:'touchStart'|'touchMove'|'touchEnd',...offsets:number[])=>
   cdp.send('Input.dispatchTouchEvent',{type,touchPoints:offsets.map((dx,id)=>({id,x:x+dx,y}))});
  const pinch=async(from:number,to:number)=>{
   await touch('touchStart',-from,from);
   for(const d of [(from+to)/2,to]) await touch('touchMove',-d,d);
   await touch('touchEnd');
  };
  await pinch(40,115);
  await expect(zoomed).toBeVisible();
  await expect.poll(async()=>(await bounds()).width).toBeGreaterThan(initial.width*1.5);
  const before=await bounds();
  await touch('touchStart',0);
  await touch('touchMove',-35);
  await touch('touchMove',-90);
  await touch('touchEnd');
  await expect.poll(async()=>(await bounds()).x).toBeLessThan(before.x-20);
  await expect(photo).toHaveAttribute('src',/casa-direccion/);
  await pinch(130,15);
  await expect(zoomed).toHaveCount(0);
  await expect.poll(async()=>(await bounds()).width).toBeCloseTo(initial.width,0);
  await touch('touchStart',80);
  await touch('touchMove',-60);
  await touch('touchEnd');
  await expect(photo).toHaveAttribute('src',/casa-menu-direccion/);
 });
});

test('gallery enlarges the selected photo first and keeps navigation inside each project',async({page})=>{
 await page.goto('/');
 const dialog=page.locator('dialog.gallery');
 const albums=dialog.locator('.album');
 await page.locator('.hx-view').click();
 await expect(dialog.locator('.gallery-stage img')).toHaveAttribute('src',/casa-direccion/);
 await dialog.locator('.gallery-back').click();
 await expect(albums).toHaveCount(10);
 await expect(dialog.locator('.album-casa img')).toHaveCount(4);
 await expect(dialog.locator('.album-casa')).toBeFocused();
 await dialog.locator('.album-casa').click();
 await expect(dialog.getByRole('heading')).toHaveText('La Casa del Ángel');
 await expect(dialog.locator('.gallery-rail button')).toHaveCount(10);
 await page.keyboard.press('ArrowLeft');
 await expect(dialog.locator('.gallery-stage img')).toHaveAttribute('src',/casa-servicios/);
 await page.keyboard.press('ArrowRight');
 await expect(dialog.locator('.gallery-stage img')).toHaveAttribute('src',/casa-direccion/);
 await dialog.locator('.gallery-back').click();
 await dialog.locator('.album-club').click();
 await expect(dialog.getByRole('heading')).toHaveText('Tarjeta de sellos');
 await expect(dialog.locator('.gallery-rail button')).toHaveCount(4);
 await page.keyboard.press('Escape');
 await expect(dialog).not.toBeVisible();
 await page.locator('#p-punto .project-media').click();
 await dialog.locator('.gallery-back').click();
 await expect(dialog.locator('.album-punto')).toBeFocused();
 await dialog.locator('.gallery-close').click();
 await page.goto('/proyectos/la-casa-del-angel');
 await page.locator('.screens button').nth(3).click();
 await expect(dialog.locator('.gallery-stage img')).toHaveAttribute('src',/casa-cuidados/);
 await page.keyboard.press('Escape');
 await page.goto('/proyectos/null-rogue');
 await page.locator('#agua .rg-open').first().click();
 await expect(dialog.locator('.gallery-stage img')).toHaveAttribute('src',/agua-tarde-cascada-horizonte/);
 await expect(page.locator('.case-next')).toHaveCount(0);
});

test('direct contact links open the contact options on phones and desktops', async ({ page }) => {
 for (const width of [390, 1280]) {
  await page.setViewportSize({width, height:844});
  await page.goto('/#contact');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('#contact a[href^="mailto:"]')).toBeInViewport();
  await expect(page.locator('#contact a[href^="https://wa.me/"]')).toBeInViewport();
  await page.goto('about:blank');
 }
});
