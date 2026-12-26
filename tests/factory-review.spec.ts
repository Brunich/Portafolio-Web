import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Estas pruebas se escribieron con la interfaz en inglés; el sitio ahora abre en español.
test.beforeEach(async ({page})=>{
 await page.addInitScript(()=>{if(!sessionStorage.getItem('idioma-fijado')){sessionStorage.setItem('idioma-fijado','1');localStorage.setItem('bruno-idioma','en')}});
});

test('production filters and exports high-priority open exceptions',async({page})=>{
 await page.goto('/proyectos/planta/app');
 const status=page.getByLabel('Exception status');
 await status.selectOption('critical');
 await page.locator('.pl-filter button').filter({hasText:'Not inspected'}).first().click();
 const exceptions=page.locator('.pl-ex li');
 await expect(exceptions).toHaveCount(2);
 // Resolving an open item removes its checkbox from the filtered list.
 await exceptions.first().locator('input[type=checkbox]').click();
 await expect(exceptions).toHaveCount(1);
 const dl=page.waitForEvent('download');
 await page.locator('.pl-scope button').filter({hasText:'Export selection'}).click();
 const lines=(await readFile(await (await dl).path(),'utf8')).trim().split(/\r?\n/);
 expect(lines).toHaveLength(2);
 await page.getByRole('button',{name:'Clear filters'}).click();
 await expect(exceptions).toHaveCount(9);
});

test('measurement review ranks both sides and downloads only out-of-spec records',async({page})=>{
 await page.goto('/proyectos/graficas-de-control/app');
 await page.locator('.spc-actions input').setInputFiles({name:'readings.csv',mimeType:'text/csv',buffer:Buffer.from('width\n11\n10\n14\n9\n10\n8\n11\n10')});
 await expect(page.locator('.spc-file')).toContainText('readings.csv');
 await page.getByLabel(/Lower spec/).fill('9');
 await page.getByLabel(/Upper spec/).fill('11');
 await page.locator('.spc-review summary').click();
 const rows=page.locator('.spc-review tbody tr');
 await expect(rows).toHaveCount(2);
 await expect(rows.first().locator('td')).toHaveText(['14','11','+3']);
 await expect(rows.last().locator('td')).toHaveText(['8','9','-1']);
 const dl=page.waitForEvent('download');
 await page.locator('.spc-review button').click();
 const lines=(await readFile(await (await dl).path(),'utf8')).trim().split(/\r?\n/);
 expect(lines).toHaveLength(3);
 await page.getByLabel(/Lower spec/).fill('15');
 await expect(page.locator('.spc-review')).toHaveCount(0);
});

test('incident searches combine with queue filters and export the matching rows',async({page})=>{
 await page.goto('/proyectos/entrega-de-turno/app');
 const q=page.getByLabel('Search incidents');
 await q.fill('garza 4420');
 const cards=page.locator('.sh-card');
 await expect(cards).toHaveCount(1);
 await expect(cards).toContainText('INC-232');
 await page.getByLabel('Review queue').selectOption('unassigned');
 await expect(cards).toHaveCount(0);
 await q.fill('4424');
 await expect(cards).toHaveCount(1);
 const dl=page.waitForEvent('download');
 await page.locator('.sh-search button').filter({hasText:'Export selection'}).click();
 const XLSX=await import('xlsx');
 const book=XLSX.read(await readFile(await (await dl).path()));
 const result=XLSX.utils.sheet_to_json<Record<string,string>>(book.Sheets[book.SheetNames[0]]);
 expect(result).toHaveLength(1);
 expect(result[0].ID).toEqual('INC-231');
 await page.getByRole('button',{name:'Clear filters'}).click();
 await expect(q).toHaveValue('');
});

test('review controls fit a narrow phone',async({page})=>{
 await page.setViewportSize({width:360,height:760});
 for(const [slug,selector] of [['planta','.pl-scope'],['graficas-de-control','.spc-setup'],['entrega-de-turno','.sh-search']]){
  await page.goto('/proyectos/'+slug+'/app');
  await page.locator(selector).first().waitFor();
  if(slug==='graficas-de-control'){
   await page.getByLabel(/Upper spec/).fill('24.95');
   if(await page.locator('.spc-review summary').count())await page.locator('.spc-review summary').click();
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth),slug).toBe(360);
 }
});
