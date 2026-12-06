import {test,expect} from '@playwright/test';
import {APP_VERSION,captureBrowserErrors,expectNoHorizontalOverflow,openClimbMode,seedApp,setServerMode} from './helpers.js';

test.beforeEach(async({request})=>setServerMode(request,'current'));

test('Climb Mode exposes the objective, timing, cached alert state, and emergency drafts without Road to 50',async({page})=>{
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page);
  await openClimbMode(page);
  await expect(page.locator('#version')).toHaveText(APP_VERSION);
  await expect(page.locator('#objectiveTitle')).toContainText('Blanca Peak');
  await expect(page.locator('#startTime')).toHaveText('4:15 AM');
  await expect(page.locator('#turnTime')).toHaveText('11:30 AM');
  await expect(page.locator('#forecastCard')).toContainText('2 alerts at last refresh');
  await expect(page.locator('#forecastCard')).not.toContainText(/\b(?:active|current) alerts?\b/i);
  await expect(page.getByRole('button',{name:/My 50|Still to climb|All 58/})).toHaveCount(0);

  await expect(page.locator('#localEmergencyDetails')).toContainText('Call 911 first');
  await expect(page.locator('#localEmergencyDetails')).toContainText('Dispatchers determine the responding jurisdiction');
  await expect(page.locator('#callLocalDispatch')).toHaveAttribute('href',/^tel:\+1\d{10}$/);
  await expect(page.locator('#callSheriffOffice')).toHaveAttribute('href',/^tel:\+1\d{10}$/);
  const sms=await page.locator('#textVonda').getAttribute('href');
  const email=await page.locator('#emailVonda').getAttribute('href');
  expect(sms).toMatch(/^sms:/);
  expect(email).toMatch(/^mailto:/);
  const drafts=decodeURIComponent(`${sms}\n${email}`);
  expect(drafts).toContain('Call 911 first');
  expect(drafts).not.toMatch(/message sent|rescue (?:was )?(?:requested|activated)|help is on the way/i);
  if(test.info().project.name.includes('mobile'))await expectNoHorizontalOverflow(page);
  assertNoErrors();
});

test('Climb Mode Red display repeats and stays synchronized with the full guide',async({page})=>{
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page);
  await openClimbMode(page);
  const red=page.locator('#night');
  await expect(red).toHaveText('Red display');
  await red.click();
  await expect(red).toHaveText('Normal display');
  await expect(red).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('body')).toHaveClass(/night/);

  await page.locator('a.btn[href="index.html#focus"]').click();
  await expect(page).toHaveURL(/index\.html#focus$/);
  await expect(page.locator('html')).toHaveClass(/campfire-mode/);
  const fullControls=page.locator('#campfireHero,#toggleCampfireSection,#focusCampfire');
  for(let index=0;index<3;index++)await expect(fullControls.nth(index)).toHaveAttribute('aria-pressed','true');

  await page.goto('/climb.html');
  await page.locator('#night').click();
  await expect(page.locator('#night')).toHaveText('Red display');
  await page.locator('a.btn[href="index.html#focus"]').click();
  await expect(page.locator('html')).not.toHaveClass(/campfire-mode/);
  for(let index=0;index<3;index++)await expect(fullControls.nth(index)).toHaveAttribute('aria-pressed','false');
  assertNoErrors();
});

test('Climb Mode top-left Back returns to the exact guide position or opens the guide when there is no guide behind it',async({page})=>{
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page);
  await page.goto('/index.html');
  await expect(page.locator('span[data-app-version]')).toHaveText(APP_VERSION);
  await settleGuide(page);
  const launch=page.locator('a.field-launch[href="climb.html"]');
  await launch.scrollIntoViewIfNeeded();
  await settleScroll(page);
  expect(await page.evaluate(()=>Math.round(scrollY))).toBeGreaterThan(200);
  await recordTap(page);
  await leaveForClimbMode(page,launch);
  const back=page.locator('#backToGuide');
  await expect(back).toBeVisible();
  const box=await back.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.x).toBeLessThan(40);
  expect(box.y).toBeLessThan(80);
  await back.click();
  await expect(page).toHaveURL(/\/index\.html$/);
  const before=await tapY(page);
  await expect.poll(()=>page.evaluate(()=>Math.round(scrollY))).toBeGreaterThan(before-60);
  expect(await page.evaluate(()=>Math.round(scrollY))).toBeLessThan(before+60);

  await page.goto('/climb.html');
  await expect(page.locator('#objectiveTitle')).not.toBeEmpty();
  await page.locator('#backToGuide').click();
  await expect(page).toHaveURL(/index\.html#focus$/);
  if(test.info().project.name.includes('mobile'))await expectNoHorizontalOverflow(page);
  assertNoErrors();
});

// The browser is told not to restore scroll, so only the guide's own restore can pass these.
// The expected position is where the guide was at the moment of the tap. A test tap can scroll the
// link into a hittable spot first (mobile WebKit moved it about 400 px), and the guide must return
// to where the reader actually left, so the test records that position the same way.
const TAP_Y='ddmg-test-tap-y';
// Wait until the guide's offline worker is installed and in charge, and its update check has finished,
// before the test leaves the guide. In WebKit, leaving while the first install or the sw.js check is
// still running aborts that fetch (logged as a page error) and could swallow a test tap. update()
// joins any check already running, so after it resolves nothing about the worker is in flight.
async function settleGuide(page){
  const controlled=await page.evaluate(async()=>{
    const sw=navigator.serviceWorker;
    if(!sw)return 'unsupported';
    const registration=await sw.ready;
    if(!sw.controller)await Promise.race([new Promise(resolve=>sw.addEventListener('controllerchange',resolve,{once:true})),new Promise(resolve=>setTimeout(resolve,8000))]);
    await new Promise(resolve=>setTimeout(resolve,300));
    await registration.update().catch(()=>{});
    return Boolean(sw.controller);
  });
  expect(controlled,'the guide worker controls the page before the test leaves it').not.toBe(false);
  await expect(page.locator('#updateStatus')).not.toHaveText(/Checking|Downloading/);
}
// The guide scrolls smoothly (html{scroll-behavior:smooth}), so bringing the link into view can keep
// the page moving after the call returns, and a tap aimed at a moving link can land elsewhere.
// Wait until the scroll position has held for several frames before measuring or tapping.
async function settleScroll(page){
  await page.evaluate(()=>new Promise(resolve=>{
    let last=-1,same=0;const started=performance.now();
    const tick=()=>{const y=scrollY;same=y===last?same+1:0;last=y;if(same>=8||performance.now()-started>4000)return resolve();requestAnimationFrame(tick)};
    requestAnimationFrame(tick);
  }));
}
// Records where the page was at the moment of the tap and whether the tap reached the Climb Mode link.
async function recordTap(page){
  await page.evaluate(key=>addEventListener('click',event=>{
    const target=event.target;
    const record={y:Math.round(scrollY),link:Boolean(target?.closest?.('a.field-launch[href="climb.html"]')),target:target?`${target.tagName||''}#${target.id||''}.${String(target.className||'').slice(0,40)}`:''};
    try{sessionStorage.setItem(key,JSON.stringify(record))}catch{}
  },{capture:true}),TAP_Y);
}
// Taps the Climb Mode link and, if the page does not leave, reports what the tap reached.
async function leaveForClimbMode(page,launch){
  await launch.click();
  try{await expect(page).toHaveURL(/climb\.html$/)}catch(error){
    const tap=await page.evaluate(key=>sessionStorage.getItem(key),TAP_Y).catch(()=>'unreadable');
    throw new Error(`The Climb Mode link tap did not leave the guide; tap record: ${tap}\n${error.message}`);
  }
}
async function openGuideAtClimbLink(page){
  await seedApp(page);
  await page.addInitScript(()=>{try{history.scrollRestoration='manual'}catch{}});
  await page.goto('/index.html');
  await expect(page.locator('span[data-app-version]')).toHaveText(APP_VERSION);
  await settleGuide(page);
  const launch=page.locator('a.field-launch[href="climb.html"]');
  await launch.scrollIntoViewIfNeeded();
  await settleScroll(page);
  const before=await page.evaluate(()=>Math.round(scrollY));
  expect(before).toBeGreaterThan(200);
  await recordTap(page);
  return {launch,before};
}
async function tapY(page){
  const record=await page.evaluate(key=>{const v=sessionStorage.getItem(key);sessionStorage.removeItem(key);try{return JSON.parse(v||'null')}catch{return null}},TAP_Y);
  expect(record?.link,`the tap reached the Climb Mode link (${JSON.stringify(record)})`).toBe(true);
  expect(record.y).toBeGreaterThan(200);
  return record.y;
}
async function expectGuideAt(page){
  const before=await tapY(page);
  await expect.poll(()=>page.evaluate(()=>Math.round(scrollY))).toBeGreaterThan(before-60);
  await page.waitForTimeout(700);
  const y=await page.evaluate(()=>Math.round(scrollY));
  expect(y).toBeGreaterThan(before-60);
  expect(y).toBeLessThan(before+60);
  expect(await page.evaluate(()=>[sessionStorage.getItem('ddmg-climb-return-y'),sessionStorage.getItem('ddmg-climb-left')])).toEqual([null,null]);
  await settleGuide(page);
}
async function expectGuideStaysAtTop(page){
  await page.waitForTimeout(900);
  expect(await page.evaluate(()=>Math.round(scrollY))).toBeLessThan(60);
  await settleGuide(page);
  expect(await page.evaluate(()=>Math.round(scrollY))).toBeLessThan(60);
}

test('Climb Mode in-app Back restores the guide position even when the browser does not restore it',async({page})=>{
  const assertNoErrors=captureBrowserErrors(page);
  const {launch}=await openGuideAtClimbLink(page);
  await leaveForClimbMode(page,launch);
  await page.locator('#backToGuide').click();
  await expect(page).toHaveURL(/\/index\.html$/);
  await expectGuideAt(page);
  // A later ordinary visit to the guide does not jump anywhere.
  await page.goto('/index.html');
  await expectGuideStaysAtTop(page);
  assertNoErrors();
});

test('Browser Back (or edge swipe) from Climb Mode restores the guide position',async({page})=>{
  const assertNoErrors=captureBrowserErrors(page);
  const {launch}=await openGuideAtClimbLink(page);
  await leaveForClimbMode(page,launch);
  await page.goBack();
  await expect(page).toHaveURL(/\/index\.html$/);
  await expectGuideAt(page);
  await page.goForward();
  await expect(page).toHaveURL(/climb\.html$/);
  assertNoErrors();
});

test('A cancelled Climb Mode click or an old saved position never moves the guide later',async({page})=>{
  const assertNoErrors=captureBrowserErrors(page);
  const {launch}=await openGuideAtClimbLink(page);
  await page.evaluate(()=>document.addEventListener('click',event=>{if(event.target.closest('a.field-launch'))event.preventDefault()},{capture:true,once:true}));
  await launch.click();
  await expect(page).toHaveURL(/\/index\.html$/);
  await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  await page.goto('/climb.html');
  await page.goBack();
  await expect(page).toHaveURL(/\/index\.html$/);
  await expectGuideStaysAtTop(page);

  await page.evaluate(()=>sessionStorage.setItem('ddmg-climb-return-y',JSON.stringify({y:5000,t:Date.now()-31*60*1000})));
  await page.goto('/climb.html');
  await page.goBack();
  await expect(page).toHaveURL(/\/index\.html$/);
  await expectGuideStaysAtTop(page);
  expect(await page.evaluate(()=>sessionStorage.getItem('ddmg-climb-return-y'))).toBeNull();
  assertNoErrors();
});

test('A modified (new tab or window) Climb Mode click saves nothing',async({page})=>{
  const assertNoErrors=captureBrowserErrors(page);
  const {launch}=await openGuideAtClimbLink(page);
  const popup=page.context().waitForEvent('page',{timeout:3000}).catch(()=>null);
  await launch.click({modifiers:['Shift']});
  const opened=await popup;
  if(opened)await opened.close();
  // Whether the browser opened a window or followed the link here, nothing was saved for the guide.
  expect(await page.evaluate(()=>sessionStorage.getItem('ddmg-climb-return-y'))).toBeNull();
  if(!/climb\.html$/.test(page.url())){
    await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
    await page.goto('/climb.html');
  }
  await page.goBack();
  await expect(page).toHaveURL(/\/index\.html$/);
  await expectGuideStaysAtTop(page);
  assertNoErrors();
});

test('Returning to a guide address with a section link (#) leaves the browser in charge',async({page})=>{
  const assertNoErrors=captureBrowserErrors(page);
  await seedApp(page);
  await page.addInitScript(()=>{try{history.scrollRestoration='manual'}catch{}});
  await page.goto('/index.html#climb-return-hash-test');
  await expect(page.locator('span[data-app-version]')).toHaveText(APP_VERSION);
  await settleGuide(page);
  await page.goto('/climb.html');
  await page.evaluate(()=>sessionStorage.setItem('ddmg-climb-return-y',JSON.stringify({y:5000,t:Date.now()})));
  await page.goBack();
  await expect(page).toHaveURL(/\/index\.html#climb-return-hash-test$/);
  await expectGuideStaysAtTop(page);
  expect(await page.evaluate(()=>[sessionStorage.getItem('ddmg-climb-return-y'),sessionStorage.getItem('ddmg-climb-left')])).toEqual([null,null]);
  assertNoErrors();
});

test('The restore stops as soon as the reader acts',async({page})=>{
  const assertNoErrors=captureBrowserErrors(page);
  const {launch}=await openGuideAtClimbLink(page);
  await leaveForClimbMode(page,launch);
  // A target the page can never reach keeps the restore retrying for its full window unless it stops.
  await page.evaluate(()=>sessionStorage.setItem('ddmg-climb-return-y',JSON.stringify({y:10000000,t:Date.now()})));
  await page.goBack();
  await expect(page).toHaveURL(/\/index\.html$/);
  await page.keyboard.press('Shift');
  await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  await page.waitForTimeout(2800);
  expect(await page.evaluate(()=>Math.round(scrollY))).toBeLessThan(60);
  assertNoErrors();
});
