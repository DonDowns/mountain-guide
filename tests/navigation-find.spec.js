import {test,expect} from '@playwright/test';
import {captureBrowserErrors,expectNoHorizontalOverflow,openFullGuide,seedApp,setServerMode,waitForScroll} from './helpers.js';

test.beforeEach(async({page,request})=>{
  await setServerMode(request,'current');
  await seedApp(page);
});

function openFindButton(page){
  return page.locator('#openGlobalFind:visible');
}

async function searchFor(page,query){
  await openFindButton(page).click();
  const input=page.locator('#globalFindInput');
  await input.fill(query);
  return page.locator('#findResults .find-result');
}

test('global Find supports practical synonyms and reaches real controls without writing device state',async({page})=>{
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  const before=await page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().map(key=>[key,localStorage.getItem(key)])));
  const cases=[
    ['backup','Data Transfer'],['restore','Import backup file'],['import','Import backup file'],['export','Export this device’s data'],
    ['friend','Crew'],['share','Crew'],['companion','Crew'],['version','Version / About'],
    ['emergency','Emergency'],['911','Emergency'],['gear','Gear'],['readiness','Readiness'],['turnaround','Planning and turnaround']
  ];
  await openFindButton(page).click();
  const input=page.locator('#globalFindInput');
  for(const [query,title] of cases){
    await input.fill(query);
    const results=page.locator('#findResults .find-result');
    await expect(results.first(),`${query} ranks ${title} first`).toContainText(title);
  }
  await page.locator('#closeFind').click();

  const exportResults=await searchFor(page,'export');
  await exportResults.filter({hasText:'Export this device’s data'}).first().click();
  await waitForScroll(page);
  await expect(page.locator('#exportDataBtn')).toBeFocused();
  await expect(page).toHaveURL(/#exportDataBtn$/);

  const after=await page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().map(key=>[key,localStorage.getItem(key)])));
  expect(after,'opening Find and navigating must not write localStorage').toEqual(before);
  expect(new URL(page.url()).search,'Find navigation must not create query-string state').toBe('');
  assertNoErrors();
});

test('Find is one navigation concept with a restrained, accessible initial view',async({page})=>{
  await openFullGuide(page);
  await expect(page.locator('[data-open-find]')).toHaveCount(1);
  await expect(page.locator('body')).not.toContainText('Find a destination');
  await openFindButton(page).click();
  const dialog=page.getByRole('dialog',{name:'FIND MOUNTAIN GUIDE'});
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal','true');
  await expect(page.locator('#findDescription')).toHaveText('Search screens, sections, routes, mountains, settings, and actions.');
  const suggestions=page.locator('#findResults .find-result');
  await expect(suggestions).toHaveCount(6);
  await expect(suggestions).toContainText(['Data Transfer','Crew','Emergency','Readiness','Mountain Intelligence','Version / About']);
  await expect(page.locator('#globalFindInput')).toBeFocused();
  await suggestions.last().focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('#closeFind')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(suggestions.last()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(openFindButton(page)).toBeFocused();
});

test('Evans aliases hand off to existing Mountain Intelligence behavior',async({page})=>{
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  for(const alias of ['Evans','Mt Evans','Mount Evans']){
    const results=await searchFor(page,alias);
    await results.filter({hasText:'Mount Blue Sky'}).first().click();
    await waitForScroll(page);
    await expect(page.locator('#mountainIntelSearch')).toHaveValue('Evans');
    await expect(page.locator('#mountainIntelList [data-mountain-name]').filter({hasText:'Mount Blue Sky'})).toHaveCount(1);
  }
  assertNoErrors();
});

test('Top, Bottom, and the single global Find fit the 390x844 mobile viewport with accessible labels',async({page})=>{
  test.skip(!test.info().project.name.includes('mobile'),'mobile layout coverage');
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  const find=page.locator('#openGlobalFind');
  await expect(find).toBeVisible();
  await expect(find).toHaveAccessibleName('Find');
  const findBox=await find.boundingBox();
  expect(findBox.height).toBeGreaterThanOrEqual(44);
  expect(findBox.y).toBeLessThan(80);
  await page.locator('#update').evaluate(element=>element.classList.add('show'));
  const persistentFindBox=await find.boundingBox();
  const updateBox=await page.locator('#update').boundingBox();
  const overlapsUpdate=!(persistentFindBox.x+persistentFindBox.width<=updateBox.x||updateBox.x+updateBox.width<=persistentFindBox.x||persistentFindBox.y+persistentFindBox.height<=updateBox.y||updateBox.y+updateBox.height<=persistentFindBox.y);
  expect(overlapsUpdate,'Find stays reachable while an app update is ready').toBe(false);
  await page.locator('#update').evaluate(element=>element.classList.remove('show'));

  await page.locator('[data-page-jump="page-footer"]').click();
  await waitForScroll(page);
  await expect(page.locator('#page-footer')).toBeInViewport();
  await expect(page.locator('.footer-shortcuts').getByRole('link',{name:'Top'})).toBeVisible();
  await expect(page.locator('.footer-shortcuts').getByRole('link',{name:'Home',exact:true})).toHaveCount(0);
  await expect(page.locator('.footer-shortcuts button')).toHaveCount(0);
  await page.locator('.footer-shortcuts').getByRole('link',{name:'Top'}).click();
  await waitForScroll(page);
  await expect(page.locator('#home')).toBeInViewport();

  await page.evaluate(()=>{document.documentElement.style.fontSize='200%'});
  await expectNoHorizontalOverflow(page);
  await find.click();
  await expect(page.locator('#globalFindInput')).toBeFocused();
  await expect(page.locator('#closeFind')).toHaveAccessibleName('Close Find');
  await expectNoHorizontalOverflow(page);
  assertNoErrors();
});

/* Version 15.3.18 — Find reaches routes, sections and nicknames offline; Ask ChatGPT row; shared jump offset. */
async function firstResultTitle(page,query){
  await page.locator('#globalFindInput').fill(query);
  return (await page.locator('#findResults .find-result strong').first().textContent())?.trim();
}

test('Find reaches route names, section titles, mountains and nicknames, and Find itself makes no network request',async({page})=>{
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  await openFindButton(page).click();
  const requests=[];
  const onRequest=request=>requests.push(request.url());
  page.on('request',onRequest);
  const cases=[
    ['Blanca NW Ridge','Blanca Peak — Northwest Ridge'],
    ['NW ridge blanca please','Blanca Peak — Northwest Ridge'],
    ['Blanca standard route','Blanca standard route'],
    ['Route center','Route center'],
    ['route','Route center'],
    ['routes','Route center'],
    ['Field journal','Field journal'],
    ['Mt Lindsey','Mount Lindsey'],
    ['Lake Como','Lake Como Approach'],
    ['backup','Data Transfer'],['911','Emergency'],['evans','Mount Blue Sky']
  ];
  for(const [query,title] of cases)expect(await firstResultTitle(page,query),`${query} ranks ${title} first`).toBe(title);
  await page.locator('#globalFindInput').fill('Blanca');
  await expect(page.locator('#findResults .find-result strong')).toContainText(['Blanca standard route','Blanca Peak — Northwest Ridge','Blanca Peak']);
  page.off('request',onRequest);
  expect(requests,'typing in Find makes no network request').toEqual([]);
  assertNoErrors();
});

test('every route, Route center link, section title and mountain is reachable by its own name',async({page})=>{
  await openFullGuide(page);
  const names=await page.evaluate(()=>({
    routes:ROUTE_PROFILES.map(route=>route.label),
    links:[...document.querySelectorAll('#routes .links a.link')].map(link=>[...link.childNodes].filter(node=>node.nodeType===3).map(node=>node.textContent).join(' ').replace(/\s+/g,' ').trim()),
    sections:[...document.querySelectorAll('main section[id]')].map(section=>section.querySelector('h2')?.textContent.replace(/\s+/g,' ').trim()).filter(Boolean),
    mountains:COLORADO_SUMMITS.map(peak=>peak.name)
  }));
  expect(names.routes.length).toBeGreaterThan(20);
  expect(names.links).toContain('Blanca standard route');
  expect(names.sections).toEqual(expect.arrayContaining(['Route center','Field journal']));
  await openFindButton(page).click();
  for(const name of [...names.routes,...names.links,...names.sections,...names.mountains]){
    const results=await page.evaluate(query=>window.DDMG_NAVIGATION.results(query).map(item=>item.title),name);
    expect(results[0],`${name} is the first result for its own name`).toBe(name);
  }
});

test('a route result opens its mountain profile at that route card; a section result clears the top bar',async({page})=>{
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  const results=await searchFor(page,'Blanca NW Ridge');
  await results.first().click();
  const card=page.locator('#mountainIntelProfile .mountain-route-card').filter({hasText:'Blanca Peak — Northwest Ridge'});
  await expect(card).toHaveCount(1);
  await expect(card).toBeFocused();
  await expect(page).toHaveURL(/#mountain-intelligence$/);
  await expect(page.locator('#mountainIntelProfile')).toContainText('Blanca Peak');
  await expect.poll(async()=>page.evaluate(()=>{const nav=document.querySelector('.nav');const navBottom=getComputedStyle(nav).display==='none'?0:nav.getBoundingClientRect().bottom;const card=[...document.querySelectorAll('#mountainIntelProfile .mountain-route-card')].find(item=>item.querySelector('.mountain-route-head b')?.textContent==='Blanca Peak — Northwest Ridge');const box=card.getBoundingClientRect();return box.top>=navBottom-1&&box.top<innerHeight}),{timeout:8_000}).toBe(true);

  const sections=await searchFor(page,'Field journal');
  await sections.first().click();
  await expect(page).toHaveURL(/#journal$/);
  await expect.poll(async()=>page.evaluate(()=>{const nav=document.querySelector('.nav');const navBottom=getComputedStyle(nav).display==='none'?0:nav.getBoundingClientRect().bottom;const top=document.querySelector('#journal h2').getBoundingClientRect().top;return top>=navBottom-1&&top<innerHeight}),{timeout:8_000}).toBe(true);
  assertNoErrors();
});

test('no match: online shows one Ask ChatGPT row that only fills the Ask sheet; offline shows a plain line',async({page,context})=>{
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  await page.evaluate(()=>{window.__opened=[];window.open=(...args)=>{window.__opened.push(args);return null}});
  const requests=[];
  const onRequest=request=>requests.push(request.url());
  page.on('request',onRequest);
  await searchFor(page,'xyzzy glacier <b>bold</b>');
  const ask=page.locator('#findResults [data-find-ask]');
  await expect(ask).toHaveCount(1);
  await expect(ask).toContainText('Ask ChatGPT about “xyzzy glacier <b>bold</b>”');
  await expect(ask.locator('b')).toHaveCount(0);
  await expect(ask).toContainText('Nothing is sent until you send it in ChatGPT.');
  await expect(page.locator('#findResults [data-find-index]')).toHaveCount(0);
  await ask.click();
  await expect(page.locator('#findOverlay')).toBeHidden();
  await expect(page.locator('#aiOverlay')).toBeVisible();
  await expect(page.locator('#aiQuestion')).toHaveValue('xyzzy glacier <b>bold</b>');
  expect(await page.evaluate(()=>window.__opened.length),'the Ask row never opens ChatGPT by itself').toBe(0);
  page.off('request',onRequest);
  expect(requests,'the Ask row makes no network request').toEqual([]);
  await page.locator('#closeAi').click();

  await context.setOffline(true);
  await searchFor(page,'xyzzy glacier');
  await expect(page.locator('#findResults [data-find-ask]')).toHaveCount(0);
  await expect(page.locator('#findStatus')).toHaveText('No match; try fewer words.');
  await page.locator('#globalFindInput').fill('Blanca NW Ridge');
  await expect(page.locator('#findResults .find-result strong').first()).toHaveText('Blanca Peak — Northwest Ridge');
  await context.setOffline(false);
  assertNoErrors();
});

test('on a phone, every section heading clears the fixed top bar even with the iPhone safe-area inset',async({page})=>{
  test.skip(!test.info().project.name.includes('mobile'),'the fixed top bar and safe-area inset apply to phones');
  await openFullGuide(page);
  /* Simulate the iPhone status-bar inset (59px on Dynamic Island models); the top bar and the jump offset both read --safe-top. */
  await page.evaluate(()=>document.documentElement.style.setProperty('--safe-top','59px'));
  const navBottom=await page.evaluate(()=>document.querySelector('.nav').getBoundingClientRect().bottom);
  expect(navBottom,'the top bar grows by the inset').toBeGreaterThanOrEqual(110);
  const clipped=await page.evaluate(()=>{
    const nav=document.querySelector('.nav');
    return [...document.querySelectorAll('main section[id]')].filter(section=>section.querySelector('h2')&&section.offsetParent).map(section=>{
      section.scrollIntoView({block:'start',behavior:'instant'});
      const top=section.querySelector('h2').getBoundingClientRect().top;
      const maxScroll=document.documentElement.scrollHeight-innerHeight;
      return {id:section.id,top:Math.round(top),navBottom:Math.round(nav.getBoundingClientRect().bottom),atEnd:scrollY>=maxScroll-1};
    }).filter(item=>!item.atEnd&&item.top<item.navBottom);
  });
  expect(clipped,'headings hidden under the top bar after a jump').toEqual([]);
});

test('after a Find jump, a reader who scrolls on purpose is not pulled back to the target',async({page})=>{
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  const results=await searchFor(page,'Field journal');
  await results.first().click();
  await expect(page).toHaveURL(/#journal$/);
  /* As soon as the jump stops moving, the reader scrolls up 120px (inside the correction window) and pauses. */
  const outcome=await page.evaluate(async()=>{
    const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    /* Wait until the jump has arrived (heading near the top) and stopped, not merely until it has not started yet. */
    let last=-1,stable=0;
    for(let i=0;i<120;i++){
      await wait(50);
      const top=document.getElementById('journal').getBoundingClientRect().top;
      if(Math.abs(scrollY-last)<1&&top>=0&&top<200){if(++stable>=2)break}else stable=0;
      last=scrollY;
    }
    window.dispatchEvent(new WheelEvent('wheel',{deltaY:-120,bubbles:true}));
    window.scrollTo({top:Math.max(0,scrollY-120),behavior:'instant'});
    const readerY=scrollY;
    await wait(1500);
    return {readerY,finalY:scrollY};
  });
  expect(Math.abs(outcome.finalY-outcome.readerY),'the page stays where the reader scrolled').toBeLessThanOrEqual(2);
  assertNoErrors();
});

test('closing Find at once (Escape) leaves focus on the button that opened it',async({page})=>{
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  const outcome=await page.evaluate(async()=>{
    const opener=[...document.querySelectorAll('[data-open-find]')].find(button=>button.offsetParent!==null);
    opener.click();
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
    await new Promise(resolve=>setTimeout(resolve,150));
    return {hidden:document.getElementById('findOverlay').hidden,focusedOpener:document.activeElement===opener,focusedInput:document.activeElement===document.getElementById('globalFindInput')};
  });
  expect(outcome).toEqual({hidden:true,focusedOpener:true,focusedInput:false});
  assertNoErrors();
});

test('multi-word Find keeps a destination when every word matches its description, aliases or search terms',async({page})=>{
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  /* PR #27 review: these found nothing at 6dbbf1c3 because no word was in the title. */
  for(const [query,title] of [['check updates','Version / About'],['share companion','Crew'],['check ins','Communication']]){
    const titles=await page.evaluate(query=>window.DDMG_NAVIGATION.results(query).map(entry=>entry.title),query);
    expect(titles,`Find "${query}"`).toContain(title);
  }
  /* A partial match still needs a word in the title, so unrelated extra words do not flood the list. */
  expect(await page.evaluate(()=>window.DDMG_NAVIGATION.results('xyzzy plugh').length)).toBe(0);
  assertNoErrors();
});

test('the shared jump offset never lowers a margin a section was designed with',async({page})=>{
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  const margins=await page.evaluate(()=>Object.fromEntries([['#roadTo50',92],['.ledger-result-head',92],['#communicationChecksCard',82],['#journal',78]].map(([selector,floor])=>{
    const element=document.querySelector(selector);
    return [selector,{floor,actual:element?parseFloat(getComputedStyle(element).scrollMarginTop):-1}];
  })));
  for(const [selector,{floor,actual}] of Object.entries(margins))expect(actual,`${selector} scroll-margin-top`).toBeGreaterThanOrEqual(floor);
  assertNoErrors();
});
