import {test,expect} from '@playwright/test';
import {captureBrowserErrors,openFullGuide,seedApp,setServerMode,expectNoHorizontalOverflow} from './helpers.js';

test.beforeEach(async({request})=>setServerMode(request,'current'));

const rectOf=(page,selector)=>page.locator(selector).first().evaluate(el=>{const r=el.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:r.width,height:r.height}});
const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;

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

test('Focus and Ask never cover the Emergency call actions while scrolling',async({page})=>{
  test.skip(!test.info().project.name.includes('mobile'),'phone layout check (390x844)');
  test.setTimeout(90_000);
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  await expect(page.locator('#emergencyCallDispatch')).toHaveAttribute('href',/^tel:/);
  const start=await page.evaluate(()=>document.getElementById('emergencyLocalCard').getBoundingClientRect().top+scrollY-innerHeight);
  const end=await page.evaluate(()=>document.getElementById('emergencyLocalCard').getBoundingClientRect().bottom+scrollY);
  let checked=0;
  for(let y=Math.max(0,start);y<=end;y+=36){
    await page.evaluate(top=>window.scrollTo(0,top),y);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const fabs=await visibleFabRects(page);
    for(const selector of ['#emergency .emergency-primary','#emergencyCallDispatch','#emergencyCallSheriff']){
      const target=await rectOf(page,selector);
      if(!target.height||target.bottom<=0||target.top>=844)continue;
      checked++;
      for(const fab of fabs)expect(intersects(fab,target),`${fab.selector} covers ${selector} at scrollY ${y}`).toBe(false);
    }
  }
  expect(checked).toBeGreaterThan(10);
  assertNoErrors();
});

test('Focus and Ask never cover Home weather refresh or location selector while scrolling',async({page})=>{
  test.skip(!test.info().project.name.includes('mobile'),'phone layout check (390x844)');
  test.setTimeout(90_000);
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  const end=await page.evaluate(()=>document.getElementById('home').getBoundingClientRect().bottom+scrollY);
  let checked=0;
  for(let y=0;y<=end;y+=36){
    await page.evaluate(top=>window.scrollTo(0,top),y);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const fabs=await visibleFabRects(page);
    for(const selector of ['#heroWeatherRefresh','#heroWeatherLocation']){
      if(!await page.locator(selector).count())continue;
      const target=await rectOf(page,selector);
      if(!target.height||target.bottom<=0||target.top>=844)continue;
      checked++;
      for(const fab of fabs)expect(intersects(fab,target),`${fab.selector} covers ${selector} at scrollY ${y}`).toBe(false);
    }
  }
  expect(checked).toBeGreaterThan(4);
  await page.evaluate(()=>window.scrollTo(0,document.getElementById('crew').getBoundingClientRect().top+scrollY));
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await expect(page.locator('#focusFab'),'Focus returns once nothing protected is underneath').toBeVisible();
  assertNoErrors();
});
