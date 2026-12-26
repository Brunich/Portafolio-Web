import * as XLSX from 'xlsx';
import {test,expect} from '@playwright/test';

// Estas pruebas se escribieron con la interfaz en inglés; el sitio ahora abre en español.
test.beforeEach(async ({page})=>{
 await page.addInitScript(()=>{if(!sessionStorage.getItem('idioma-fijado')){sessionStorage.setItem('idioma-fijado','1');localStorage.setItem('bruno-idioma','en')}});
});

test('business configures the card independently from customer view',async({page})=>{
 await page.goto('/nfc');
 await page.getByLabel('Customer message').fill('Show your card at the counter');
 await page.getByLabel('Stamps per visit').selectOption('2');
 await page.getByLabel('Reward threshold').selectOption('6');
 await expect(page.locator('.merchant .st-count')).toHaveText('2/6');
 await expect(page.locator('.merchant-grid section')).toContainText('Show your card at the counter');
 await expect(page.getByText('Tag & QR')).toBeDisabled();
 await expect(page.locator('.merchant-terms')).toContainText('3 visits');
 await page.getByRole('slider').press('End');
 await expect(page.locator('.merchant .st-count')).toHaveText('6/6');
 await expect(page.locator('.offer-preview')).toContainText('Reward ready');
 await expect(page.evaluate(()=>localStorage.getItem('merchant:program'))).resolves.toBeNull();
});
test('production replay crosses midnight and counts interval totals',async({page})=>{
 await page.goto('/proyectos/planta');
 await page.locator('.monitor input[type=file]').setInputFiles({name:'log.csv',mimeType:'text/csv',buffer:Buffer.from('time,line,pieces,rejects\n23:59:59,L1,12,1\n00:00:01,L1,4,1')});
 await page.locator('.monitor button').click();
 await expect(page.locator('.monitor tbody td')).toHaveText(['L1','16','14','2']);
});

test('vertical performances stay fully visible in fullscreen',async({page})=>{
 await page.goto('/sobre-mi');
 for(const v of await page.locator('.hob-video video').all()){
  await v.evaluate(async (el:HTMLVideoElement)=>{el.muted=true;await el.play();el.pause();await el.requestFullscreen()});
  await expect(v).toHaveCSS('object-fit','contain');
  await page.evaluate(()=>document.exitFullscreen());
 }
 await expect(page.locator('.v-bohemian-rhapsody video')).toHaveJSProperty('duration',120);
});

test('shift replay selects Excel sheets, totals lines and clears invalid imports',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 await page.goto('/proyectos/planta');
 const monitor=page.locator('.monitor'), input=monitor.locator('input[type=file]');
 const book=XLSX.utils.book_new();
 XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['area','total'],['A',25]]),'Summary');
 XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([
  ['hora','línea','piezas','rechazos'],['08:00','A',12,1],['08:00','B',13,2],['09:00','A',5,0]
 ]),'Turno');
 await input.setInputFiles({name:'turno.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:XLSX.write(book,{type:'buffer'})});
 await expect(monitor.getByRole('alert')).toContainText('Missing columns');
 await monitor.getByLabel('Excel sheet').selectOption('Turno');
 await expect(monitor.locator('tfoot td')).toHaveText(['25','22','3']);
 await monitor.getByRole('slider').press('End');
 await expect(monitor.locator('tfoot td')).toHaveText(['30','27','3']);
 expect(await monitor.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 await input.setInputFiles({name:'invalid.csv',mimeType:'text/csv',buffer:Buffer.from('time,line,pieces,rejects\n12:00,A,10,0\n12:05,A,2,3')});
 await expect(monitor.getByRole('alert')).toContainText('Row 3. Rejects exceed pieces produced.');
 await expect(monitor.locator('table')).toHaveCount(0);
 await expect(monitor.getByLabel('Excel sheet')).toHaveCount(0);
});
