import {test,expect} from '@playwright/test';
import {captureBrowserErrors,openFullGuide,seedApp,setServerMode,expectNoHorizontalOverflow} from './helpers.js';

test.beforeEach(async({request})=>setServerMode(request,'current'));

const rectOf=(page,selector)=>page.locator(selector).first().evaluate(el=>{const r=el.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:r.width,height:r.height}});
const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;


async function fabStates(page){
  return page.evaluate(()=>['.focus-fab-wrap','.ai-fab-wrap'].map(selector=>{
    const wrap=document.querySelector(selector),button=wrap?.querySelector('button')||wrap;
    if(!wrap)return {selector,present:false};
    const r=button.getBoundingClientRect(),shown=getComputedStyle(wrap).display!=='none'&&getComputedStyle(button).visibility!=='hidden'&&r.width>0;
    return {selector,present:getComputedStyle(wrap).display!=='none',shown,yielded:wrap.classList.contains('fab-yield'),top:r.top,bottom:r.bottom,left:r.left,right:r.right};
  }));
}
const settle=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));

async function sweep(page,{from,to,selectors}){
  const seen={},positions={};let checked=0;
  for(let y=Math.max(0,from);y<=to;y+=36){
    await page.evaluate(top=>window.scrollTo({top,behavior:'instant'}),y);
    await settle(page);
    const states=await fabStates(page);
    const targets=[];
    for(const selector of selectors){
      if(!await page.locator(selector).count())continue;
      const target=await rectOf(page,selector);
      if(!target.height||target.bottom<=0||target.top>=844)continue;
      targets.push({selector,...target});checked++;
    }
    for(const state of states.filter(item=>item.present)){
      seen[state.selector]??={shown:0,yielded:0};
      if(state.shown)seen[state.selector].shown++;
      if(state.yielded)seen[state.selector].yielded++;
      const pos=`${Math.round(state.left)},${Math.round(state.top)}`;
      (positions[state.selector]??=new Set()).add(pos);
      if(state.shown)for(const target of targets)expect(intersects(state,target),`${state.selector} covers ${target.selector} at scrollY ${y}`).toBe(false);
    }
  }
  return {seen,positions,checked};
}

async function visibleFabRects(page){
  return page.evaluate(()=>['.focus-fab-wrap','.ai-fab-wrap'].map(selector=>{
    const wrap=document.querySelector(selector);if(!wrap)return null;
    const style=getComputedStyle(wrap),button=wrap.querySelector('button')||wrap,r=button.getBoundingClientRect();
    if(style.display==='none'||style.visibility==='hidden'||getComputedStyle(button).visibility==='hidden'||!r.width)return null;
    return {selector,top:r.top,bottom:r.bottom,left:r.left,right:r.right};
  }).filter(Boolean));
}

test('Emergency opens with Call 911 and county dispatch in view, before the inReach check-ins',async({page})=>{
  test.skip(!test.info().project.name.includes('mobile'),'phone layout check (390x844)');
  test.setTimeout(90_000);
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  await expect(page.locator('#emergencyCallDispatch')).toHaveAttribute('href',/^tel:/);
  const order=await page.evaluate(()=>{
    const call=document.querySelector('#emergency .emergency-primary'),dispatch=document.getElementById('emergencyCallDispatch'),checks=document.getElementById('communicationChecksCard'),details=document.getElementById('emergencyLocalDetails');
    const before=(a,b)=>Boolean(a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING);
    return {callBeforeChecks:before(call,checks),dispatchBeforeChecks:before(dispatch,checks),callBeforeDetails:before(call,details)};
  });
  expect(order).toEqual({callBeforeChecks:true,dispatchBeforeChecks:true,callBeforeDetails:true});
  await page.locator('.bottom-nav a[data-nav="emergency"]').click();
  await expect(page).toHaveURL(/#emergency$/);
  await expect.poll(async()=>page.evaluate(()=>{
    const nav=document.querySelector('.bottom-nav'),top=document.querySelector('.nav');
    const lower=nav&&nav.getBoundingClientRect().height?nav.getBoundingClientRect().top:innerHeight;
    const upper=top?Math.max(0,top.getBoundingClientRect().bottom):0;
    const inView=el=>{const r=el.getBoundingClientRect();return r.top>=upper-1&&r.bottom<=lower+1};
    return inView(document.querySelector('#emergency .emergency-primary'))&&inView(document.getElementById('emergencyCallDispatch'));
  }),{message:'911 and county dispatch are fully visible between the top bar and bottom navigation'}).toBe(true);
  const call=await rectOf(page,'#emergency .emergency-primary'),checks=await rectOf(page,'#communicationChecksCard');
  expect(call.bottom).toBeLessThanOrEqual(checks.top);
  await expectNoHorizontalOverflow(page);
  assertNoErrors();
});

test('Focus and Ask never cover the Emergency call actions while scrolling, and come back afterwards',async({page})=>{
  test.skip(!test.info().project.name.includes('mobile'),'phone layout check (390x844)');
  test.setTimeout(120_000);
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  await expect(page.locator('#emergencyCallDispatch')).toHaveAttribute('href',/^tel:/);
  await page.evaluate(()=>window.scrollTo({top:document.getElementById('crew').getBoundingClientRect().top+scrollY,behavior:'instant'}));
  await settle(page);
  const before=await fabStates(page);
  for(const state of before.filter(item=>item.present))expect(state.shown,`${state.selector} visible before Emergency`).toBe(true);
  const from=await page.evaluate(()=>document.getElementById('emergencyLocalCard').getBoundingClientRect().top+scrollY-innerHeight);
  const to=await page.evaluate(()=>document.getElementById('emergencyLocalCard').getBoundingClientRect().bottom+scrollY);
  const {seen,positions,checked}=await sweep(page,{from,to,selectors:['#emergency .emergency-primary','#emergencyCallDispatch','#emergencyCallSheriff']});
  expect(checked).toBeGreaterThan(10);
  for(const state of before.filter(item=>item.present)){
    expect(seen[state.selector].yielded,`${state.selector} steps aside at a collision`).toBeGreaterThan(0);
    expect(seen[state.selector].shown,`${state.selector} stays available where nothing is underneath`).toBeGreaterThan(0);
    expect(positions[state.selector].size,`${state.selector} never moves (no layout shift)`).toBe(1);
  }
  await page.evaluate(()=>window.scrollTo({top:document.getElementById('crew').getBoundingClientRect().top+scrollY,behavior:'instant'}));
  await settle(page);
  for(const state of (await fabStates(page)).filter(item=>item.present))expect(state.shown,`${state.selector} returns after Emergency`).toBe(true);
  assertNoErrors();
});

test('Focus and Ask never cover Home weather refresh or location selector, including after late content moves them',async({page})=>{
  test.skip(!test.info().project.name.includes('mobile'),'phone layout check (390x844)');
  test.setTimeout(120_000);
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  const to=await page.evaluate(()=>document.getElementById('home').getBoundingClientRect().bottom+scrollY);
  const {seen,positions,checked}=await sweep(page,{from:0,to,selectors:['#heroWeatherRefresh','#heroWeatherLocation']});
  expect(checked).toBeGreaterThan(4);
  expect(seen['.focus-fab-wrap'].yielded,'Focus steps aside on Home').toBeGreaterThan(0);
  expect(seen['.focus-fab-wrap'].shown,'Focus is available on Home where nothing is underneath').toBeGreaterThan(0);
  for(const [selector,set] of Object.entries(positions))expect(set.size,`${selector} never moves`).toBe(1);
  // Late content: with no scroll at all, push the Refresh control down into the Focus button's band.
  const moved=await page.evaluate(async()=>{
    const refresh=document.getElementById('heroWeatherRefresh'),fab=document.querySelector('.focus-fab-wrap button');
    let y=0;
    for(;y<=document.getElementById('home').getBoundingClientRect().bottom+scrollY;y+=12){
      window.scrollTo({top:y,behavior:'instant'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const a=refresh.getBoundingClientRect(),b=fab.getBoundingClientRect();
      if(a.bottom>0&&a.bottom<b.top-24&&!document.querySelector('.focus-fab-wrap').classList.contains('fab-yield'))break;
    }
    const a=refresh.getBoundingClientRect(),b=fab.getBoundingClientRect();
    const horizontal=a.left<b.right&&a.right>b.left;
    const visibleBefore=!document.querySelector('.focus-fab-wrap').classList.contains('fab-yield');
    // A late render shifts Refresh down by exactly the gap to the button (no scroll, no resize).
    refresh.style.position='relative';refresh.style.top=`${Math.ceil(b.top+10-a.top)}px`;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const a2=refresh.getBoundingClientRect(),b2=fab.getBoundingClientRect();
    const overlap=a2.left<b2.right&&a2.right>b2.left&&a2.top<b2.bottom&&a2.bottom>b2.top;
    const yieldedAfter=document.querySelector('.focus-fab-wrap').classList.contains('fab-yield');
    refresh.style.position='';refresh.style.top='';
    return {horizontal,visibleBefore,overlap,yieldedAfter,scrollY:window.scrollY,y};
  });
  expect(moved.horizontal,'Refresh shares the Focus column (precondition)').toBe(true);
  expect(moved.visibleBefore,'Focus visible before the late content').toBe(true);
  expect(moved.overlap,'late content moved Refresh under Focus (precondition)').toBe(true);
  expect(moved.yieldedAfter,'Focus steps aside without any scroll event').toBe(true);
  assertNoErrors();
});

test('Focus steps aside when a control moves under it with no DOM change, scroll, resize or size change, and comes back when it moves away',async({page})=>{
  test.skip(!test.info().project.name.includes('mobile'),'phone layout check (390x844)');
  test.setTimeout(120_000);
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  const result=await page.evaluate(async()=>{
    const frames=n=>new Promise(resolve=>{const step=()=>(--n<=0?resolve():requestAnimationFrame(step));requestAnimationFrame(step)});
    const refresh=document.getElementById('heroWeatherRefresh'),wrap=document.querySelector('.focus-fab-wrap'),fab=wrap.querySelector('button');
    const max=document.getElementById('home').getBoundingClientRect().bottom+scrollY;
    for(let y=0;y<=max;y+=12){
      window.scrollTo({top:y,behavior:'instant'});await frames(2);
      const a=refresh.getBoundingClientRect(),b=fab.getBoundingClientRect();
      if(a.bottom>0&&a.bottom<b.top-24&&!wrap.classList.contains('fab-yield'))break;
    }
    await frames(4);
    const a=refresh.getBoundingClientRect(),b=fab.getBoundingClientRect(),y0=scrollY,w0=innerWidth,h0=innerHeight;
    const pre={horizontal:a.left<b.right&&a.right>b.left,visibleBefore:!wrap.classList.contains('fab-yield'),clearBefore:a.bottom<b.top};
    // Record every DOM mutation except the button's own class toggle, to prove the shift itself mutates nothing.
    let foreign=0;
    const mo=new MutationObserver(list=>{foreign+=list.filter(m=>m.target!==wrap).length});
    mo.observe(document,{subtree:true,childList:true,attributes:true,characterData:true});
    // Position-only shift through a constructed stylesheet (like a late web font or image reflow above it):
    // no element, attribute or text changes, no scroll, no resize, and Refresh keeps its size.
    const sheet=new CSSStyleSheet();
    sheet.replaceSync(`#heroWeatherRefresh{position:relative!important;top:${Math.ceil(b.top+10-a.top)}px!important}`);
    document.adoptedStyleSheets=[...document.adoptedStyleSheets,sheet];
    let yielded=false;
    for(let i=0;i<40&&!yielded;i++){await frames(1);yielded=wrap.classList.contains('fab-yield')}
    const a2=refresh.getBoundingClientRect(),b2=fab.getBoundingClientRect();
    const during={
      overlap:a2.left<b2.right&&a2.right>b2.left&&a2.top<b2.bottom&&a2.bottom>b2.top,
      sameSize:Math.abs(a2.width-a.width)<0.5&&Math.abs(a2.height-a.height)<0.5,
      noScrollOrResize:scrollY===y0&&innerWidth===w0&&innerHeight===h0,
      fabStill:Math.round(b2.top)===Math.round(b.top)&&Math.round(b2.left)===Math.round(b.left),
      yielded,
      hiddenToTaps:getComputedStyle(fab).visibility==='hidden'
    };
    await frames(2);
    const foreignMutations=foreign;
    document.adoptedStyleSheets=document.adoptedStyleSheets.filter(item=>item!==sheet);
    let back=false;
    for(let i=0;i<40&&!back;i++){await frames(1);back=!wrap.classList.contains('fab-yield')}
    mo.disconnect();
    return {pre,during,foreignMutations,back,fabVisibleAfter:getComputedStyle(fab).visibility!=='hidden'};
  });
  expect(result.pre,'Refresh is above Focus in the same column and Focus is showing (precondition)').toEqual({horizontal:true,visibleBefore:true,clearBefore:true});
  expect(result.during.overlap,'Refresh moved under Focus (precondition)').toBe(true);
  expect(result.during.sameSize,'Refresh kept its size (position-only shift)').toBe(true);
  expect(result.during.noScrollOrResize,'no scroll and no resize happened').toBe(true);
  expect(result.foreignMutations,'the shift changed nothing in the DOM').toBe(0);
  expect(result.during.fabStill,'Focus did not move').toBe(true);
  expect(result.during.yielded,'Focus steps aside after a position-only shift').toBe(true);
  expect(result.during.hiddenToTaps,'the yielded Focus button cannot be seen or tapped').toBe(true);
  expect(result.back,'Focus comes back once Refresh moves away again').toBe(true);
  expect(result.fabVisibleAfter,'Focus is visible again').toBe(true);
  assertNoErrors();
});
