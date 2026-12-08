import {test,expect} from '@playwright/test';
import {APP_VERSION,RELEASE_MODULE,captureBrowserErrors,expectNoHorizontalOverflow,openFullGuide,seedApp,setServerMode,waitForScroll} from './helpers.js';

test.beforeEach(async({page,request})=>{
  await setServerMode(request,'current');
});

test('full guide loads, matches the release, and primary navigation reaches unobscured targets',async({page})=>{
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  await expect(page.locator(`script[src="${RELEASE_MODULE}"]`)).toHaveCount(1);

  const destinations={Home:{id:'home',nav:'home'},Plan:{id:'expedition',nav:'expedition'},Crew:{id:'crew',nav:'crew'},Weather:{id:'intelligence',nav:'intelligence'},Summits:{id:'summits',nav:'summits'},Gear:{id:'gear',nav:'gear'},Emergency:{id:'emergency',nav:'emergency'}};
  for(const [label,{id,nav}] of Object.entries(destinations)){
    const link=page.locator(`.bottom-nav a[data-nav="${nav}"]`);
    await expect(link).toHaveAttribute('href',`#${id}`);
    if(!test.info().project.name.includes('mobile')){
      await expect(link).toBeHidden();
      await expect(page.locator(`#${id}`)).toHaveCount(1);
      continue;
    }
    await link.click();
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    await expect.poll(async()=>page.evaluate(targetId=>{
      const target=document.getElementById(targetId),heading=target?.querySelector('h1,h2')||target,nav=document.querySelector('.bottom-nav');
      const rect=heading.getBoundingClientRect(),navRect=nav.getBoundingClientRect();
      const lowerBound=navRect.height?navRect.top:window.innerHeight;
      return rect.top>=-1&&rect.bottom<lowerBound;
    },id),{message:`${label} target is visible and not covered by fixed navigation`}).toBe(true);
  }
  if(test.info().project.name.includes('mobile'))await expectNoHorizontalOverflow(page);
  assertNoErrors();
});

test('Trip Intelligence, Summit Focus, Red display, and accordions remain repeatable',async({page})=>{
  test.setTimeout(60_000);
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);

  const intelligenceLink=page.locator('.bottom-nav a[data-nav="intelligence"]');
  if(test.info().project.name.includes('mobile'))await intelligenceLink.click();
  else await intelligenceLink.evaluate(element=>element.click());
  await expect(page).toHaveURL(/#intelligence$/);
  await waitForScroll(page);
  await page.locator('#openIntelDetailsBtn').evaluate(element=>element.click());
  await expect(page.locator('#intelDetails')).toHaveAttribute('open','');
  await page.locator('.intel-return-control').click();
  await expect(page).toHaveURL(/#home$/);
  await waitForScroll(page);

  const disclosure=page.locator('#tripBuildDisclosure');
  const summary=disclosure.locator('summary');
  await expect(disclosure).toHaveAttribute('open','');
  await summary.click();
  await expect(disclosure).not.toHaveAttribute('open','');
  await summary.click();
  await expect(disclosure).toHaveAttribute('open','');

  const firstGroup=page.locator('.summit-group-head').first();
  const initialAction=await firstGroup.locator('.summit-group-action').textContent();
  await firstGroup.click();
  await expect(firstGroup.locator('.summit-group-action')).not.toHaveText(initialAction);
  await firstGroup.click();
  await expect(firstGroup.locator('.summit-group-action')).toHaveText(initialAction);

  const redControls=page.locator('#campfireHero,#toggleCampfireSection,#focusCampfire');
  for(const id of ['campfireHero','toggleCampfireSection']){
    await page.locator(`#${id}`).click();
    await expect(redControls).toHaveText(['Normal display','Normal display','Normal display']);
    for(let index=0;index<3;index++)await expect(redControls.nth(index)).toHaveAttribute('aria-pressed','true');
    await page.locator(`#${id}`).click();
    await expect(redControls).toHaveText(['Red display','Red display','Red display']);
  }

  await page.locator('#openFocusHero').click();
  await expect(page.locator('#focusOverlay')).toBeVisible();
  await page.locator('#focusCampfire').click();
  await expect(redControls).toHaveText(['Normal display','Normal display','Normal display']);
  for(let index=0;index<3;index++)await expect(redControls.nth(index)).toHaveAttribute('aria-pressed','true');
  await page.locator('#focusCampfire').click();
  await expect(redControls).toHaveText(['Red display','Red display','Red display']);
  await page.locator('#closeFocus').click();
  await expect(page.locator('#focusOverlay')).toBeHidden();
  assertNoErrors();
});

test('Road to 50 derives all scope counts from app data and returns to its filters',async({page})=>{
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  const expected=await page.evaluate(()=>({
    my50:window.COLORADO_SUMMITS.filter(peak=>peak.status==='completed'||peak.road50).length,
    remaining:window.COLORADO_SUMMITS.filter(peak=>peak.road50&&peak.status!=='completed').length,
    all:window.COLORADO_SUMMITS.length
  }));
  const protectedLedger=await page.evaluate(()=>ledgerFacts());
  expect({total:protectedLedger.total,completed:protectedLedger.completed,remaining:protectedLedger.remaining,planned:protectedLedger.planned}).toEqual({total:58,completed:35,remaining:20,planned:3});
  const cases=[
    {id:'road50My50',scope:'my50',count:expected.my50,label:'My 50'},
    {id:'road50Remaining',scope:'remaining',count:expected.remaining,label:'Still to climb'},
    {id:'road50All',scope:'all',count:expected.all,label:'All 58'}
  ];
  const names=[];
  for(const item of cases){
    await page.locator(`#${item.id}`).click();
    const cards=page.locator('#summitGrid [data-summit-name]');
    await expect(cards).toHaveCount(item.count);
    await expect(page.locator('#summitGrid')).toHaveAttribute('data-road50-scope',item.scope);
    await expect(page.locator('#summitGrid')).toHaveAttribute('data-rendered-count',String(item.count));
    await expect(page.locator('#summitGroupStatus')).toContainText(`${item.count} summits`);
    await expect(page.locator('#summitGroupStatus')).toContainText(item.label);
    await expect(page.locator('#summitGrid .summit-group-body[hidden]')).toHaveCount(0);
    names.push(await cards.evaluateAll(nodes=>nodes.map(node=>node.dataset.summitName)));
    await page.locator('#road50BackToFilters').click();
    await waitForScroll(page);
    const top=await page.locator('#roadTo50').evaluate(element=>element.getBoundingClientRect().top);
    expect(top).toBeGreaterThanOrEqual(-1);
    expect(top).toBeLessThan(180);
  }
  expect(names[0]).not.toEqual(names[1]);
  expect(names[1]).not.toEqual(names[2]);
  assertNoErrors();
});

test('Mountain Intelligence search, emergency drafts, weather alerts, and failed refresh are explicit',async({page,browserName})=>{
  test.setTimeout(60_000);
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page,{allow:[/Failed to load resource/i]});
  await openFullGuide(page);

  const search=page.locator('#mountainIntelSearch');
  for(const alias of ['Mount Blue Sky','Evans','Mt Evans','Mount Evans']){
    await search.fill(alias);
    const blueSkyResult=page.locator('#mountainIntelList [data-mountain-name]').filter({hasText:'Mount Blue Sky'});
    await expect(blueSkyResult,`${alias} resolves to the current mountain name`).toHaveCount(1);
    await blueSkyResult.scrollIntoViewIfNeeded();
    await waitForScroll(page);
    await blueSkyResult.evaluate(element=>element.click());
    await expect(page.locator('#mountainIntelProfile h3')).toHaveText('Mount Blue Sky');
  }
  await search.fill('');
  await expect(page.locator('#mountainIntelList [data-mountain-name]').first()).toBeVisible();

  await expect(page.locator('#emergency .emergency-primary')).toHaveAttribute('href','tel:911');
  await expect(page.locator('#emergencyCallDispatch')).toHaveAttribute('href',/^tel:\+1\d{10}$/);
  await expect(page.locator('#emergencyCallSheriff')).toHaveAttribute('href',/^tel:\+1\d{10}$/);
  const sms=await page.locator('#emergencyTextVonda').getAttribute('href');
  const email=await page.locator('#emergencyEmailVonda').getAttribute('href');
  expect(sms).toMatch(/^sms:/);
  expect(email).toMatch(/^mailto:/);
  const drafts=decodeURIComponent(`${sms}\n${email}`);
  expect(drafts).toContain('Call 911 first');
  expect(drafts).toContain('Dispatchers determine the responding jurisdiction');
  expect(drafts).not.toMatch(/message sent|rescue (?:was )?(?:requested|activated)|help is on the way/i);

  const alertTrigger=page.locator('[data-weather-alert-location="blanca"]').first();
  await expect(alertTrigger).toContainText('at last refresh');
  await alertTrigger.click();
  await expect(page.locator('#weatherAlertOverlay')).toBeVisible();
  await expect(page.locator('#weatherAlertList article')).toHaveCount(2);
  await expect(page.locator('#weatherAlertList')).toContainText('Severity');
  await expect(page.locator('#weatherAlertList')).toContainText('Affected area');
  await expect(page.locator('#weatherAlertList')).toContainText('Expiration');
  await page.locator('#closeWeatherAlerts').click();

  if(browserName==='chromium'){
    await page.route('https://api.weather.gov/**',route=>route.abort('failed'));
    await page.locator('#heroWeatherRefresh').click();
  }else{
    await page.evaluate(()=>{
      const key='ddmg-v4-weather',weather=JSON.parse(localStorage.getItem(key));
      Object.values(weather).forEach(item=>{item.lastError='TypeError: Failed to fetch';item.failedAt=new Date().toISOString()});
      localStorage.setItem(key,JSON.stringify(weather));
    });
    await page.reload();
  }
  await expect(page.locator('#heroWeatherAge')).toContainText('Latest refresh failed');
  await expect(page.locator('#heroWeatherAge')).toContainText('current conditions not confirmed');
  await expect(page.locator('#wx-blanca .freshness')).toHaveText('Refresh failed');
  await expect(page.locator('#weatherFreshness')).toHaveText('Refresh failed');
  await page.locator('#openFocusHero').evaluate(element=>element.click());
  await expect(page.locator('#focusWeather')).toContainText('Latest refresh failed');
  await expect(page.locator('#focusWeather')).toContainText('Current conditions are not confirmed');
  await page.locator('#closeFocus').click();
  assertNoErrors();
});

test('Lake Como protected objective data and turnaround targets remain unchanged',async({page})=>{
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  const protectedObjectives=await page.evaluate(()=>Object.fromEntries(Object.entries(DDMG_CONFIG.focusObjectives).map(([id,item])=>[id,{date:item.date,start:item.start,turn:item.turn,weatherId:item.weatherId,emergencyAreaIds:item.emergencyAreaIds}])));
  expect(protectedObjectives).toEqual({
    blanca:{date:'2026-08-23',start:'4:15 AM',turn:'11:30 AM',weatherId:'blanca',emergencyAreaIds:['alamosa','costilla']},
    lake:{date:'2026-08-22',start:'10:00 AM',turn:'3:30 PM',weatherId:'lake',emergencyAreaIds:['alamosa','costilla']},
    lindsey:{date:'2026-08-24',start:'5:15 AM',turn:'12:00 PM',weatherId:'lindsey',emergencyAreaIds:['huerfano','costilla']}
  });
  assertNoErrors();
});

test('count-only cached alerts are visibly non-actionable',async({page,request})=>{
  await setServerMode(request,'current');
  await seedApp(page,{details:false});
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  await expect(page.locator('[data-weather-alert-location="blanca"]')).toHaveCount(0);
  const fallback=page.locator('.weather-alert-fallback').first();
  await expect(fallback).toContainText('at the last refresh');
  await expect(fallback).toContainText('Details unavailable');
  assertNoErrors();
});

test('hero title row shows the launcher icon and the footer shows version and release date',async({page})=>{
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  const icon=page.locator('.hero-brand img.brand-icon');
  await expect(icon).toHaveAttribute('src','apple-touch-icon.png');
  await expect.poll(()=>icon.evaluate(img=>img.complete&&img.naturalWidth)).toBe(180);
  const iconBox=await icon.boundingBox();
  expect(Math.round(iconBox.width)).toBe(40);
  await expect(page.locator('.footer .build-stamp')).toHaveText(new RegExp(`^Don Downs Mountain Guide · Version ${APP_VERSION.replaceAll('.','\\.')} · Released [A-Z][a-z]{2} \\d{1,2}, \\d{4}$`));
  await page.locator('#page-footer').scrollIntoViewIfNeeded();
  await expect(page.locator('.footer .build-stamp')).toBeVisible();
  if(test.info().project.name.includes('mobile'))await expectNoHorizontalOverflow(page);
  assertNoErrors();
});

async function seedColdWindyWeather(page){
  await page.addInitScript(()=>{
    const key='ddmg-v4-weather',weather=JSON.parse(localStorage.getItem(key)||'{}');
    Object.values(weather).forEach(item=>{
      (item.upcoming||[]).forEach(period=>{period.temp=20;period.windMph=40});
      if(item.current){item.current.temp=20;item.current.windMph=40}
      if(item.trip){item.trip.minTemp=18;item.trip.maxTemp=24;item.trip.maxWind=40}
    });
    localStorage.setItem(key,JSON.stringify(weather));
  });
}

test('audit 2026-12-04: a past trip gets no trip-window forecast, refresh prompt, or forecast-driven gear advice',async({page})=>{
  /* Lake Como points are dated Aug 21–24, 2026; the real clock is after that, so these are past trips. */
  await seedApp(page);
  await seedColdWindyWeather(page);
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  const advisor=page.locator('#gearAdvisorList');
  await expect(advisor).toContainText('Trip dates have passed');
  await expect(advisor).not.toContainText('Cold margin');
  await expect(advisor).not.toContainText('Wind margin');
  await expect(advisor).not.toContainText('No saved trip forecast loaded');
  await expect(advisor).not.toContainText('Some saved forecasts are older');
  for(const id of ['lake','blanca','ellingwood','lindsey']){
    const card=page.locator(`#wx-${id}`);
    await expect(card).toContainText('Climb date has passed');
    await expect(card).not.toContainText('18–24°F');
    await expect(card).not.toContainText('No hourly periods are available');
    await expect(card).not.toContainText('Tap Refresh Trip Intelligence');
  }
  await page.locator('[data-weather-mode="trip"]').evaluate(element=>element.click());
  const hero=page.locator('#heroWeatherBody');
  await expect(hero).toContainText('Climb date has passed');
  await expect(hero).toContainText('Aug 23, 2026');
  await expect(hero).not.toContainText('Refresh again later');
  await expect(hero).not.toContainText('18–24°F');
  await page.locator('[data-weather-mode="now"]').evaluate(element=>element.click());
  await expect(hero).toContainText('20°');
  await expectNoHorizontalOverflow(page);
  assertNoErrors();
});

test('audit 2026-12-04: a past trip card with a failed refresh and no saved forecast shows both the failure and the passed date',async({page})=>{
  await seedApp(page,{failed:true});
  await page.addInitScript(()=>{
    const key='ddmg-v4-weather',weather=JSON.parse(localStorage.getItem(key)||'{}');
    weather.lake={lastError:'TypeError: Failed to fetch',failedAt:new Date().toISOString()};
    localStorage.setItem(key,JSON.stringify(weather));
  });
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  const card=page.locator('#wx-lake');
  await expect(card.locator('.freshness')).toHaveText('Refresh failed');
  await expect(card).toContainText('Latest refresh failed');
  await expect(card).toContainText('Current conditions are not confirmed');
  await expect(card).toContainText('Climb date has passed');
  await expect(card).not.toContainText('Tap Refresh Trip Intelligence');
  const blanca=page.locator('#wx-blanca');
  await expect(blanca).toContainText('Showing saved/cached weather');
  await expect(blanca).toContainText('Climb date has passed');
  await page.locator('#heroWeatherLocation').selectOption('lake');
  await page.locator('[data-weather-mode="trip"]').evaluate(element=>element.click());
  await expect(page.locator('#heroWeatherBody')).toContainText('Climb date has passed');
  await expect(page.locator('#heroWeatherBody')).not.toContainText('Refreshing automatically');
  assertNoErrors();
});

test('audit 2026-12-04 control: inside the trip forecast window the saved forecast still drives trip display and gear advice',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-08-21T12:00:00-06:00'));
  await seedApp(page);
  await seedColdWindyWeather(page);
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  const advisor=page.locator('#gearAdvisorList');
  await expect(advisor).toContainText('Cold margin');
  await expect(advisor).toContainText('Wind margin');
  await expect(advisor).not.toContainText('Trip dates have passed');
  await expect(page.locator('#wx-blanca')).toContainText('18–24°F');
  await expect(page.locator('#wx-blanca')).not.toContainText('Climb date has passed');
  await page.locator('[data-weather-mode="trip"]').evaluate(element=>element.click());
  await expect(page.locator('#heroWeatherBody')).toContainText('18–24°F');
  assertNoErrors();
});

async function emergencyDraft(page){
  return decodeURIComponent(await page.locator('#emergencyTextVonda').getAttribute('href'));
}

test('audit 2026-12-04 finding 1: the update draft and Command Center carry the same failed-refresh state and the past date',async({page})=>{
  /* Real clock is after the Aug 2026 trip; every saved point has a failed latest refresh. */
  await seedApp(page,{failed:true});
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  const draft=await emergencyDraft(page);
  expect(draft).toContain('Forecast: Latest refresh failed');
  expect(draft).toContain('cached forecast from the last successful refresh');
  expect(draft).toContain('current conditions not confirmed');
  expect(draft).toContain('Climb date has passed');
  expect(draft).not.toContain('Forecast at last refresh');
  const snapshot=page.locator('#commandWeatherSnapshot');
  await expect(snapshot).toContainText('Climb date has passed');
  await expect(snapshot).toContainText('Latest refresh failed');
  await expect(snapshot).toContainText('current conditions not confirmed');
  await expect(snapshot).not.toContainText('not loaded in this session');
  await expect(page.locator('#heroWeatherAge')).toContainText('Latest refresh failed');
  assertNoErrors();
});

test('audit 2026-12-04 finding 1 control: inside the trip window the draft and Command Center show the last successful refresh and no passed date',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-08-21T12:00:00-06:00'));
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  const draft=await emergencyDraft(page);
  expect(draft).toMatch(/Forecast: Last successful refresh [A-Z][a-z]{2} \d{1,2}, 2026/);
  expect(draft).not.toContain('Climb date has passed');
  expect(draft).not.toContain('Latest refresh failed');
  expect(draft).not.toContain('older than six hours');
  const snapshot=page.locator('#commandWeatherSnapshot');
  await expect(snapshot).toContainText('Last successful refresh');
  await expect(snapshot).not.toContainText('not loaded in this session');
  await expect(snapshot).not.toContainText('Climb date has passed');
  assertNoErrors();
});

test('audit 2026-12-04 finding 1: the update draft says when there is no saved forecast or the saved one is older than six hours or offline',async({page})=>{
  /* Pure helper checks on synthetic forecast objects. Stale data is not written to storage, because the app
     auto-refreshes saved data older than 30 minutes and would replace it mid-test (WebKit desktop race). */
  await page.clock.setFixedTime(new Date('2026-08-21T12:00:00-06:00'));
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  const result=await page.evaluate(()=>{
    const stale={fetchedAt:new Date(Date.now()-8*3_600_000).toISOString()};
    const failedNone={lastError:'TypeError: Failed to fetch',failedAt:new Date(Date.now()-60_000).toISOString()};
    const objective=DDMG_CONFIG.focusObjectives.blanca;
    return {
      none:DDMG_EMERGENCY.forecastStatus(null),
      failedNone:DDMG_EMERGENCY.forecastStatus(failedNone),
      stale:DDMG_EMERGENCY.forecastStatus(stale,{online:true}),
      offline:DDMG_EMERGENCY.forecastStatus(stale,{online:false}),
      past:DDMG_EMERGENCY.forecastStatus(null,{date:'2026-08-19'}),
      sameDay:DDMG_EMERGENCY.forecastStatus(null,{date:'2026-08-21'}),
      parity:['2026-08-19','2026-08-20','2026-08-21','2026-08-22'].map(date=>[targetDatePassed({targetDate:date}),DDMG_EMERGENCY.forecastStatus(null,{date}).includes('Climb date has passed')]),
      draft:DDMG_EMERGENCY.buildUpdate({objective,forecast:stale,trip:null,note:''})
    };
  });
  expect(result.none).toBe('No saved forecast on this device');
  expect(result.failedNone).toMatch(/^Latest refresh failed .*; no saved forecast on this device$/);
  expect(result.stale).toMatch(/^Last successful refresh .* \(older than six hours\)$/);
  expect(result.offline).toContain('Saved offline');
  expect(result.offline).toContain('not confirmed current');
  expect(result.offline).not.toContain('older than six hours');
  expect(result.past).toContain('Climb date has passed (Aug 19, 2026)');
  expect(result.sameDay).not.toContain('Climb date has passed');
  for(const [core,shared] of result.parity)expect(shared,'same past-date boundary as core.js targetDatePassed').toBe(core);
  expect(result.draft).toContain('Forecast: Last successful refresh');
  expect(result.draft).toContain('(older than six hours)');
  expect(result.draft).toContain('Emergency: Call 911 first');
  assertNoErrors();
});

test('audit 2026-12-04 finding 2: route cards and the trip plan show the stored commitment rating and the start the figures come from',async({page})=>{
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page,{allow:[/Failed to load resource/i]});
  await openFullGuide(page);
  await page.locator('#mountainIntelSearch').fill('Blanca Peak');
  const result=page.locator('#mountainIntelList [data-mountain-name="Blanca Peak"]');
  await expect(result).toHaveCount(1);
  await result.evaluate(element=>element.click());
  await expect(page.locator('#mountainIntelProfile h3')).toHaveText('Blanca Peak');
  const card=page.locator('#mountainIntelProfile .mountain-route-card').first();
  await expect(card).toContainText('Blanca Peak — Northwest Ridge');
  await expect(card.locator('.mountain-route-facts')).toContainText('ConsiderableCommitment');
  await expect(card.locator('.mountain-route-facts')).not.toContainText('Not rated');
  await expect(card.locator('.mountain-route-start')).toHaveText('Figures from: 8,000 ft — 2WD / sedan limit · 3 start points in Route Intelligence');
  await expect(card.locator('.mountain-route-facts')).toContainText('17 mi');
  const plan=await page.evaluate(()=>{
    const trip={routeId:'elli3',startPointId:'8800'};
    const stats=tripRouteStats(trip);
    return {rating:stats.commitmentRating,miles:stats.miles,gain:stats.gain,hours:tripEstimateMovingHours(trip),
      expedition:expeditionPlanningHours(riRouteById('elli3'),riRouteById('elli3').startPoints.find(s=>s.id==='8800'),'normal'),
      none:routeCommitmentRating({risk:{}})};
  });
  /* Don, 2026-12-07 (item 5): Considerable commitment adds the x1.15 margin.
     (15.25/2 + 6000/2000) x 1.2 Class 3 x 1.15 = 14.66 -> 14.5 (was 13 without the margin). */
  expect(plan).toEqual({rating:'Considerable',miles:15.25,gain:6000,hours:14.5,expedition:14.5,none:''});
  assertNoErrors();
});

test('audit 2026-12-04 finding 2: approach copy uses the stored route figures and vehicle wording follows the route data',async({page})=>{
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page,{allow:[/Failed to load resource/i]});
  await openFullGuide(page);
  const timeline=await page.locator('.timeline').filter({hasText:'Begin approach.'}).textContent();
  expect(timeline).toContain('8.5 miles and 3,100 ft gain from about 8,800 ft');
  expect(timeline).toContain('11.25 miles and 3,900 ft from about 8,000 ft');
  expect(timeline).not.toContain('2,950–3,750 ft gain');
  const stored=await page.evaluate(()=>riRouteById('como0').startPoints.map(s=>[s.id,s.miles,s.gain]));
  expect(stored).toEqual([['8000',11.25,3900],['8800',8.5,3100]]);
  const vehicle=await page.evaluate(()=>{
    const r=id=>riRouteById(id);
    const sp=(id,sid)=>r(id).startPoints.find(s=>s.id===sid);
    return {
      castleHigh:expeditionVehicleRecommendation(r('cast1'),sp('cast1','11200')),
      comoSuv:expeditionVehicleRecommendation(r('como0'),sp('como0','8800')),
      wilsonNoData:expeditionVehicleRecommendation(r('mwil6'),null),
      preferredCastle:expeditionPreferredStart(r('cast1'),'day')?.id
    };
  });
  expect(vehicle.preferredCastle).toBe('11200');
  expect(vehicle.castleHigh).toMatch(/^High-clearance vehicle recommended/);
  expect(vehicle.comoSuv).toMatch(/^High-clearance vehicle recommended/);
  expect(vehicle.wilsonNoData).toMatch(/^Vehicle requirement not recorded in this route profile/);
  expect(Object.values(vehicle).join(' ')).not.toContain('Standard vehicle may be suitable');
  assertNoErrors();
});

test('Don 2026-12-07 item 5: Considerable-or-higher commitment adds the x1.15 margin; turnaround caps unchanged',async({page})=>{
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page,{allow:[/Failed to load resource/i]});
  await openFullGuide(page);
  const out=await page.evaluate(()=>{
    const plan=(id,style,posture)=>{
      const route=riRouteById(id);
      const start=expeditionRecommendedStart(route,style,'',posture);
      return {hours:expeditionPlanningHours(route,expeditionPreferredStart(route,style),posture),start,
        turn:expeditionRecommendedTurnaround(route,style,start,posture)};
    };
    const blancaTrip={routeId:'blan1',startPointId:'8800',plannedStart:'04:15',turnaround:'11:30'};
    return {
      blancaDay:plan('blan1','day','normal'),
      blancaOvernightConservative:plan('blan1','overnight','conservative'),
      castleDay:plan('cast1','day','normal'),
      humboldtLowDay:plan('humb1','day','normal'),
      blancaTripHours:tripEstimateMovingHours(blancaTrip),
      blancaSchedule:tripGeneratedSchedule(blancaTrip).filter(r=>r[0]==='Planning estimate').map(r=>r[1]),
      humboldtTripHours:tripEstimateMovingHours({routeId:'humb1',startPointId:'upper'}),
      unrated:expeditionPlanningHours({cls:'Class 2',risk:{}},{miles:10,gain:4000},'normal')
    };
  });
  /* Blanca NW Ridge, 8,800 ft start: 14.25/2 + 5700/2000 = 9.975 x 1.15 = 11.47 -> 11.5 (was 10). */
  expect(out.blancaDay).toEqual({hours:11.5,start:'04:00',turn:'11:00'});
  expect(out.blancaOvernightConservative).toEqual({hours:15.5,start:'03:30',turn:'11:30'});
  /* Castle 11,200 ft start: (7/2 + 3100/2000) x 1.15 = 5.81 -> 6 (was 5); turnaround 04:30 + 6 x 0.62 h. */
  expect(out.castleDay).toEqual({hours:6,start:'04:30',turn:'08:13'});
  /* Low commitment is unchanged. */
  expect(out.humboldtLowDay).toEqual({hours:7.5,start:'04:30',turn:'09:09'});
  expect(out.humboldtTripHours).toBe(7.5);
  expect(out.blancaTripHours).toBe(11.5);
  expect(out.blancaSchedule).toEqual(['Summit midpoint ~10:00','Route finish ~15:45']);
  expect(out.unrated).toBe(7);
  assertNoErrors();
});

test('Codex P2 on finding 2: a start labeled 2WD says so, and high-clearance wording still wins',async({page})=>{
  await seedApp(page);
  const assertNoErrors=captureBrowserErrors(page,{allow:[/Failed to load resource/i]});
  await openFullGuide(page);
  const vehicle=await page.evaluate(()=>{
    const r=id=>riRouteById(id);
    const sp=(id,sid)=>r(id).startPoints.find(s=>s.id===sid);
    return {
      sneffels2wd:expeditionVehicleRecommendation(r('snef1'),sp('snef1','2wd')),
      hensonCreek2wd:expeditionVehicleRecommendation(r('unco1'),sp('unco1','2wd')),
      crestoneLower2wd:expeditionVehicleRecommendation(r('cpea2'),sp('cpea2','lower')),
      crestoneUpper4wd:expeditionVehicleRecommendation(r('cpea2'),sp('cpea2','upper')),
      comoSedanLimit:expeditionVehicleRecommendation(r('como0'),sp('como0','8000')),
      syntheticRoad2wd:expeditionVehicleRecommendation({access:'Rough road to the trailhead.'},{label:'2WD parking'}),
      sneffelsOuthouse:expeditionVehicleRecommendation(r('snef1'),sp('snef1','outhouse')),
      noStart:expeditionVehicleRecommendation(r('mwil6'),null)
    };
  });
  expect(vehicle.sneffels2wd).toMatch(/^Route data lists this as a 2WD start; verify current trailhead road and parking conditions\.$/);
  expect(vehicle.hensonCreek2wd).toMatch(/^Route data lists this as a 2WD start/);
  expect(vehicle.crestoneLower2wd).toMatch(/^Route data lists this as a 2WD start/);
  expect(vehicle.crestoneUpper4wd).toMatch(/^High-clearance vehicle recommended/);
  expect(vehicle.comoSedanLimit).toMatch(/^High-clearance vehicle recommended/);
  expect(vehicle.syntheticRoad2wd).toMatch(/^High-clearance vehicle recommended/);
  expect(vehicle.sneffelsOuthouse).toMatch(/^Vehicle requirement not recorded in this route profile/);
  expect(vehicle.noStart).toMatch(/^Vehicle requirement not recorded in this route profile/);
  expect(Object.values(vehicle).join(' ')).not.toContain('Standard vehicle may be suitable');
  assertNoErrors();
});
