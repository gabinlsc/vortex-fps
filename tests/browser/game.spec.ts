import {test,expect} from '@playwright/test';
import {WebSocket} from 'ws';
import {MAP_VERSION} from '../../shared/map.ts';
test('textured lobby, multiplayer roster, inventory reload and team lobby',async({page})=>{
  page.on('console',message=>{if(message.type()==='warning'||message.type()==='error')console.log('BROWSER_LOG',message.text());});
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  let peer:WebSocket|undefined;
  async function otherPlayer(mode:string){
    const socket=new WebSocket('ws://127.0.0.1:8080/play',{origin:'http://127.0.0.1:4173'});socket.on('error',()=>{});
    await new Promise<void>((resolve,reject)=>{socket.once('open',()=>resolve());socket.once('error',reject);});
    socket.send(JSON.stringify({version:2,map:MAP_VERSION,name:'Test Bravo',mode,character:1,ticket:''}));
    return socket;
  }
  try{
    await page.goto('/?quality=low');await expect(page.locator('#join')).toBeEnabled();
    await expect(page.locator('#status')).toContainText('Prêt.');
    await page.screenshot({path:'test-results/lobby.jpg',type:'jpeg',quality:55});
    await page.locator('#nickname').fill('Test Alpha');peer=await otherPlayer('ffa');await page.locator('#join').click();
    await expect(page.locator('body')).toHaveClass(/connected/);await expect(page.locator('body')).toHaveClass(/playing/);
    await expect(page.locator('#players-count')).toHaveText('2 joueurs');
    console.log('CONTROL_FOCUS',await page.evaluate(()=>({active:document.activeElement?.tagName,locked:document.pointerLockElement?.id})));await expect(page.locator('body')).toHaveClass(/connected/);await page.keyboard.down('Tab');await expect(page.locator('#scoreboard')).toBeVisible();
    await expect(page.locator('#score-rows')).toContainText('Test Alpha');await expect(page.locator('#score-rows')).toContainText('Test Bravo');
    await page.screenshot({path:'test-results/scoreboard.png'});await page.keyboard.up('Tab');
    await expect(page.locator('#protection')).toBeHidden();
    await page.screenshot({path:'test-results/spawn.jpg',type:'jpeg',quality:55});
    await page.keyboard.press('Digit2');await expect(page.locator('#weapon-name')).toHaveText('Pulse');
    await page.mouse.down();await expect.poll(async()=>Number(await page.locator('#ammo').textContent())).toBeLessThan(24);await page.mouse.up();
    // un appui isolé peut tomber entre deux échantillonnages sur un runner lent : on réappuie tant que le rechargement n'a pas démarré
    await expect(async()=>{await page.keyboard.press('KeyR');await expect(page.locator('#reload-status')).toContainText('Rechargement',{timeout:1000});}).toPass({timeout:10000});
    await expect(page.locator('#ammo')).toHaveText('24');await expect(page.locator('#health')).toHaveText('100');
    await expect(page.locator('#mag-1')).toContainText('24 / ∞');
    await page.keyboard.down('KeyW');
    try{await expect.poll(async()=>Number(await page.locator('#speed').textContent())).toBeGreaterThan(2);}finally{await page.keyboard.up('KeyW');}
    await page.screenshot({path:'test-results/arena.jpg',type:'jpeg',quality:55});
    await page.evaluate(()=>document.exitPointerLock());await page.locator('#leave').click();peer.terminate();
    peer=await otherPlayer('tdm');await page.locator('[data-mode="tdm"]').click();await page.locator('#join').click();
    await expect(page.locator('body')).toHaveClass(/connected/);await expect(page.locator('#players-count')).toHaveText('2 joueurs');
    await page.keyboard.down('Tab');
    await expect(page.locator('#score-rows')).toContainText('Azure');await expect(page.locator('#score-rows')).toContainText('Ember');
    await page.keyboard.up('Tab');expect(errors).toEqual([]);
  }finally{console.log('BROWSER_STATE',await page.evaluate(()=>({classes:document.body.className,status:document.getElementById('status')?.textContent,scoreHidden:document.getElementById('scoreboard')?.hidden,lock:document.pointerLockElement?.id,active:document.activeElement?.tagName,players:document.getElementById('players-count')?.textContent})).catch(()=>({closed:true})));peer?.terminate();}
});

test('comfort settings persist and the lobby fits a narrow screen',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/?quality=low');await expect(page.locator('#join')).toBeEnabled();
  await page.locator('#settings summary').click();
  await page.locator('#setting-fov').evaluate((input:HTMLInputElement)=>{input.value='100';input.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.locator('#setting-volume').evaluate((input:HTMLInputElement)=>{input.value='0';input.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.locator('#setting-motion').check();await page.locator('#setting-effects').uncheck();
  await page.locator('#setting-quality').selectOption('low');
  await expect(page.locator('#value-fov')).toHaveText('100°');
  await page.reload();await expect(page.locator('#join')).toBeEnabled();await page.locator('#settings summary').click();
  await expect(page.locator('#setting-fov')).toHaveValue('100');await expect(page.locator('#setting-volume')).toHaveValue('0');
  await expect(page.locator('#setting-motion')).toBeChecked();await expect(page.locator('#setting-effects')).not.toBeChecked();
  await expect(page.locator('body')).toHaveClass(/reduced-motion/);
  await page.setViewportSize({width:390,height:844});await page.locator('#join').scrollIntoViewIfNeeded();await expect(page.locator('#join')).toBeInViewport();
  await page.screenshot({path:'test-results/mobile-settings.png'});
  expect(errors).toEqual([]);
});

test('graphics presets can be changed without losing the canyon lobby',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('vortex-settings',JSON.stringify({quality:'low',reducedMotion:true})));
  await page.goto('/');await expect(page.locator('#join')).toBeEnabled({timeout:15000});
  await expect(page.locator('#map-select')).toHaveValue('canyon');
  await page.locator('#settings summary').click();
  for(const quality of ['medium','high','low']){
    await page.locator('#setting-quality').selectOption(quality);await expect(page.locator('#setting-quality')).toHaveValue(quality);
    await expect(page.locator('#join')).toBeEnabled();
    expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('vortex-settings')!).quality)).toBe(quality);
    if(quality==='high')await page.screenshot({path:'test-results/canyon-lobby-high.png'});
  }
  expect(errors).toEqual([]);
});

test('unknown address and missing 3D each get their own page',async({page,browser})=>{
  await page.goto('/nulle-part');await expect(page.getByRole('heading',{level:1})).toHaveText('Ce passage ne mène nulle part');
  await expect(page).toHaveTitle('Page introuvable · Vortex');await expect(page.locator('#menu')).toBeHidden();
  await page.getByRole('link',{name:'Aller à l’arène'}).click();await expect(page.locator('#join')).toBeEnabled();
  const blind=await browser.newPage();
  await blind.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await blind.goto('/');await expect(blind.getByRole('heading',{level:1})).toHaveText('L’arène ne démarre pas');
  await expect(blind.getByRole('link',{name:'Réessayer'})).toBeVisible();await blind.close();
});

test('a server that does not answer gives the menu back with a message',async({page})=>{
  await page.addInitScript(()=>{const Real=WebSocket;(window as any).WebSocket=class extends Real{constructor(){super('ws://127.0.0.1:9/play');}};});
  await page.goto('/?quality=low');await expect(page.locator('#join')).toBeEnabled();await page.locator('#join').click();
  await expect(page.locator('#status')).toContainText('Le serveur ne répond pas');await expect(page.locator('#menu')).toBeVisible();
  await page.waitForTimeout(500);await expect(page.locator('#join')).toBeEnabled();await expect(page.locator('#menu')).toBeVisible();
});
