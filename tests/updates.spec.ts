import {test,expect} from '@playwright/test';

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
