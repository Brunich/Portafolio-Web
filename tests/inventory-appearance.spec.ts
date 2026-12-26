import {test, expect, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Estas pruebas se escribieron con la interfaz en inglés; el sitio ahora abre en español.
test.beforeEach(async ({page})=>{
 await page.addInitScript(()=>{if(!sessionStorage.getItem('idioma-fijado')){sessionStorage.setItem('idioma-fijado','1');localStorage.setItem('bruno-idioma','en')}});
});

async function readable(page:Page) {
 const scan = await new AxeBuilder({page}).withRules(['color-contrast']).analyze();
 expect(scan.violations.flatMap(v=>v.nodes.map(n=>[n.target,n.failureSummary]))).toEqual([]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
}

test('inventory appearance persists across product dialogs, counts and orders',async ({page})=>{
 test.setTimeout(150000);
 await page.emulateMedia({colorScheme:'light'});
 await page.setViewportSize({width:360,height:780});
 await page.goto('/proyectos/inventario/app');
 const toggle=page.getByRole('button',{name:'Dark mode'});
 await expect(toggle).toHaveAttribute('aria-pressed','false');
 await toggle.click();
 await page.reload();
 await expect(toggle).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('.ax-inventario')).toHaveCSS('color-scheme','dark');
 await readable(page);
 await page.locator('.inv-products button').first().click();
 await expect(page.getByRole('dialog')).toBeVisible();
 await readable(page);
 await page.locator('.inv-close').click();
 const nav=page.locator('.inv-bar button');
 for (const i of [1,2,3]) {
  await nav.nth(i).click();
  await readable(page);
 }
 await page.locator('.inv-menu strong').first().click();
 await readable(page);
 await page.setViewportSize({width:1280,height:850});
 await readable(page);
 await nav.first().click();
 await page.locator('.inv-products button').first().click();
 await readable(page);
 await page.locator('.inv-close').click();
 await toggle.click();
 await page.reload();
 await expect(toggle).toHaveAttribute('aria-pressed','false');
});
