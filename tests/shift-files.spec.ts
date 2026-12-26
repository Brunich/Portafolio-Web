import {test} from '@playwright/test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';

// Estas pruebas se escribieron con la interfaz en inglés; el sitio ahora abre en español.
test.beforeEach(async ({page})=>{
 await page.addInitScript(()=>{if(!sessionStorage.getItem('idioma-fijado')){sessionStorage.setItem('idioma-fijado','1');localStorage.setItem('bruno-idioma','en')}});
});

test('production reads a second sheet, regional CSV and TSV and distinguishes missing rejects from zero', async ({page:p})=>{
 await p.setViewportSize({width:360,height:800});
 await p.goto('/proyectos/planta/app');
 await p.locator('.pl-sources summary').first().click();
const slots=p.locator('.pl-file input[type=file]');
const csv=(str:string,name='data.csv')=>({name,mimeType:'text/csv',buffer:Buffer.from(str)});
const book=XLSX.utils.book_new();
XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Project','Sales'],['A','B']]),'Summary');
XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Regional report'],['Date','Shift','Line','Batch','Target','Produced','Scheduled minutes','Cycle'],['2026-12-07','Morning','Line 1','A01',500,420,480,58]]),'Production');
await slots.first().setInputFiles({name:'north.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:XLSX.write(book,{type:'buffer'})});
await p.locator('.pl-sheet select').selectOption('Production');
await p.getByText('8 columns missing',{exact:false}).waitFor({state:'hidden'});
await slots.nth(1).setInputFiles(csv('Fecha;Turno;Línea;Lote;Revisadas;Rechazadas\n2026-12-07;1;L1;A01;420;15'));
await p.locator('.pl-total').waitFor();

assert.equal((await p.locator('.pl-kpis dd').last().innerText()).trim(),'15');
await slots.nth(2).setInputFiles(csv('Fecha;Turno;Línea;Minutos;Causa\n2026-12-07;1;L1;11,5;Cambio'));
await p.locator('.pl-kpis dd').nth(2).getByText('11.5').waitFor();
await slots.nth(1).setInputFiles(csv('Fecha;Turno;Línea;Lote;Revisadas;Rechazadas\n2026-12-07;1;L1;420;420;'));
await p.locator('.pl-cell-error').waitFor();assert.equal(await p.locator('.pl-total').count(),0);
await slots.nth(1).setInputFiles(csv('Fecha\tTurno\tLínea\tLote\tRevisadas\tRechazadas\n2026-12-07\t1\tL1\tA01\t420\t0','quality.tsv'));
await p.locator('.pl-total').waitFor();
assert.equal(await p.locator('.pl-kpis dd').last().innerText(),'0');
assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
});
