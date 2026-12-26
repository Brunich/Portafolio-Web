import {test, expect, type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';

// Estas pruebas se escribieron con la interfaz en inglés; el sitio ahora abre en español.
test.beforeEach(async ({page})=>{
 await page.addInitScript(()=>{if(!sessionStorage.getItem('idioma-fijado')){sessionStorage.setItem('idioma-fijado','1');localStorage.setItem('bruno-idioma','en')}});
});

const file = (csv: string) => ({name: 'report.csv', mimeType: 'text/csv', buffer: Buffer.from(csv)});
async function exported(page: Page, name: string) {
 const wait = page.waitForEvent('download');
 await page.getByRole('button', {name}).click();
 const download = await wait;
 return (await readFile(await download.path(), 'utf8')).trim().split(/\r?\n/);
}

test.use({viewport: {width: 360, height: 780}});

test('filtered export retains source row numbers without changing the full table', async ({page}) => {
 await page.goto('/proyectos/analizador-csv/app');
 await page.locator('.dw-sources input[type=file]').setInputFiles(file('Part,Location\nA01,North\nB02,West\nC03,North'));
 await expect(page.locator('.dw-file strong')).toHaveText('report.csv');
 const search = page.getByRole('searchbox');
 await search.fill('North');
 await expect(page.locator('.dw-pager')).toContainText('2 of 3');
 expect(await exported(page,'Download selection')).toEqual(['Source row,Part,Location','2,A01,North','4,C03,North']);
 expect(await exported(page,'Download full CSV')).toEqual(['Part,Location','A01,North','B02,West','C03,North']);
 await search.fill('No matches');
 await expect(page.getByRole('button',{name:'Download selection'})).toBeDisabled();
 await page.getByRole('button',{name:'Show all rows'}).click();
 await expect(search).toHaveValue('');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(360);
});

test('supplier order uses imported minimums and exports only the shortages', async ({page}) => {
 await page.goto('/proyectos/inventario/app');
 await page.locator('.inv-bar').getByText('More').click();
 await page.getByText('Backup and catalog').click();
 await page.locator('.inv-sub input[type=file]').setInputFiles(file('Code,Product,Stock,Minimum,Location\nA001,Glass,3,5,A1\nA002,Paint,5,5,A2'));
 await page.getByRole('button',{name:'Confirm',exact:true}).click();
 await page.locator('.inv-back').click();
 await page.locator('.inv-menu').getByText('Order',{exact:true}).click();
 await expect(page.locator('.inv-order-total strong')).toHaveText('7');
 await page.getByRole('button',{name:'To minimum'}).click();
 await expect(page.locator('.inv-order-total strong')).toHaveText('2');
 const data = await exported(page,'Download order CSV');
 expect(data).toHaveLength(2);
 expect(data[1]).toMatch(/^A001,Glass,.*?,3,5,5,2$/);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(360);
});
