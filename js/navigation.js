/* Global, offline destination finder and state-free long-page navigation. */
(function(){
 const destinations=[
  {title:'Data Transfer',description:'Back up or restore this device',target:'data-transfer-panel',aliases:['backup'],terms:'restore local data device transfer',featured:true},
  {title:'Export this device\u2019s data',description:'Open the Data Transfer export control',target:'exportDataBtn',aliases:['export','export backup'],terms:'backup download save'},
  {title:'Import backup file',description:'Open the Data Transfer import control',target:'data-transfer-panel',focus:'label[for="importDataFile"]',aliases:['restore','import','restore backup','import backup'],terms:'upload backup'},
  {title:'Crew',description:'Set up or share Companion',target:'crew',aliases:['friend','share','companion'],terms:'set up a friend teammate',featured:true},
  {title:'Set Up a Friend',description:'Open the Crew setup workflow',target:'crew',terms:'friend share companion crew invite'},
  {title:'Emergency',description:'911, public contacts, and emergency tools',target:'emergency',aliases:['911'],terms:'sos help rescue sheriff dispatch emergency',featured:true},
  {title:'Readiness',description:'Gear and communication checks',target:'readiness-checks',aliases:['readiness'],terms:'ready preparation checklist status',featured:true},
  {title:'Gear',description:'Gear Locker and Smart Pack Builder',target:'gear',aliases:['gear'],terms:'equipment pack packing locker'},
  {title:'Communication',description:'Saved communication checks',target:'communicationChecksCard',terms:'inreach check ins contact messages readiness'},
  {title:'Weather',description:'Saved NOAA/NWS forecasts and reviews',target:'weather',terms:'forecast nws noaa conditions alerts'},
  {title:'Road to 50',description:'Personal summit goal filters',target:'roadTo50',terms:'summits my 50 remaining fourteeners 14ers'},
  {title:'Mountain Intelligence',description:'Search the mountain database',target:'mountain-intelligence',focus:'#mountainIntelSearch',terms:'mountains peaks routes 14ers database',featured:true},
  {title:'Mount Blue Sky',description:'Open the existing Mountain Intelligence alias search',target:'mountain-intelligence',focus:'#mountainIntelSearch',mountainQuery:'Evans',aliases:['evans','mt evans','mount evans'],terms:'blue sky'},
  {title:'Summit Focus',description:'Open the field summary sheet',target:'focus',focus:'#openFocusSection',terms:'focus field sheet start time objective'},
  {title:'Climb Mode',description:'Open the climb-only field page',href:'climb.html',terms:'field mode climb only'},
  {title:'Red Display',description:'Open the display control at the top of Home',target:'campfireHero',terms:'night red campfire dark display'},
  {title:'Trip setup',description:'Build or edit an expedition',target:'trip-builder',terms:'trip builder setup plan planning expedition'},
  {title:'Planning and turnaround',description:'Open Trip Intelligence planning checks',target:'intelligence',aliases:['turnaround','turn around'],terms:'planning start overdue decision'},
  {title:'Version / About',description:'Version, installation, and update status',target:'version-about',focus:'#checkUpdatesBtn',aliases:['version','about','update','check update','latest version'],terms:'release build updates check latest',featured:true},
  {title:'Home',description:'Return to Mountain Guide Home',target:'home',terms:'top start dashboard'},
  {title:'Settings',description:'Appearance, optional sections, help and feedback',target:'settings',aliases:['settings','appearance','dark mode','night mode','feedback','report a bug'],terms:'day night system theme hide show sections suggestion feature request what changed how to use help'}
 ];
 const byId=id=>document.getElementById(id);
 const overlay=()=>byId('findOverlay');
 const normalize=value=>String(value||'').toLowerCase().replace(/[\u2018\u2019]/g,"'").replace(/[^a-z0-9]+/g,' ').trim();
 const escapeText=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 /* Version 15.3.18: offline nicknames and abbreviations. Each query word is replaced by every listed spelling before matching. */
 const WORD_ALIASES={n:['north'],s:['south'],e:['east'],w:['west'],nw:['northwest'],ne:['northeast'],sw:['southwest'],se:['southeast'],mt:['mount'],mtn:['mountain'],pk:['peak'],std:['standard'],rte:['route'],wx:['weather'],combination:['combo','combination'],combo:['combo','combination'],trailhead:['trailhead','start'],th:['trailhead','start']};
 const STOP_WORDS=new Set(['the','a','an','to','of','for','on','in','my','me','show','open','go','find','page','please','where','is','via','and']);
 const ROUTE_WORDS=new Set(['route','routes','standard']);
 const indexed=[];
 function textOf(element){return(element?.childNodes?[...element.childNodes].filter(node=>node.nodeType===3).map(node=>node.textContent).join(' '):'').replace(/\s+/g,' ').trim()}
 function buildIndex(){
  if(indexed.length)return;
  const used=new Set(destinations.map(entry=>normalize(entry.title)));
  const add=entry=>{const key=normalize(entry.title);if(!key||used.has(key))return;used.add(key);indexed.push(entry)};
  document.querySelectorAll('main section[id]').forEach(section=>{
   const heading=section.querySelector('h2');if(!heading)return;
   const kicker=section.querySelector('.section-head .kicker')?.textContent||'';
   add({title:heading.textContent.replace(/\s+/g,' ').trim(),description:`Section${kicker?' \u00b7 '+kicker.trim():''}`,target:section.id,terms:`section ${kicker}`});
  });
  document.querySelectorAll('#routes .links a.link').forEach((link,index)=>{
   const title=textOf(link);if(!title)return;
   if(!link.id)link.id=`routeCenterLink${index+1}`;
   add({title,description:'Route center link \u00b7 opens 14ers.com when you have a signal',target:link.id,terms:'route center 14ers link'});
  });
  const routes=typeof ROUTE_PROFILES!=='undefined'&&Array.isArray(ROUTE_PROFILES)?ROUTE_PROFILES:[];
  const summits=Array.isArray(window.COLORADO_SUMMITS)?window.COLORADO_SUMMITS:[];
  routes.forEach(route=>{
   const kind=route.standard?'Standard route':route.combo?'Combo / traverse':'Route';
   add({title:route.label,description:`${kind} \u00b7 ${route.cls||'class not stored'} \u00b7 ${route.peaks.join(' + ')}`,routeId:route.id,terms:`route ${route.standard?'standard route':''} ${route.combo?'combo combination traverse':''} ${route.peaks.join(' ')} ${route.range||''}`});
  });
  summits.forEach(peak=>add({title:peak.name,description:`Mountain profile \u00b7 ${peak.range||'range not stored'}`,mountainName:peak.name,terms:`mountain peak profile ${peak.range||''}`}));
 }
 function allEntries(){buildIndex();return destinations.concat(indexed)}
 function queryWords(query){
  return normalize(query).split(' ').filter(word=>word&&!STOP_WORDS.has(word)).map(word=>[...new Set([word,...(WORD_ALIASES[word]||[])])]);
 }
 function wordMatches(spellings,tokens){
  return spellings.some(spelling=>tokens.some(token=>token===spelling||(spelling.length>=3&&token.startsWith(spelling))||(spelling.length>3&&spelling.endsWith('s')&&token===spelling.slice(0,-1))));
 }
 function score(entry,query){
  const words=queryWords(query);
  if(!words.length)return normalize(query)?0:1;
  const normalizedQuery=normalize(query),title=normalize(entry.title),aliases=(entry.aliases||[]).map(normalize);
  const canonicalQuery=normalizedQuery.split(' ').map(word=>WORD_ALIASES[word]?.[0]||word).join(' ');
  if(title===normalizedQuery)return 1000;
  if(title===canonicalQuery)return 990;
  if(aliases.includes(normalizedQuery))return 950;
  const titleTokens=title.split(' '),tokens=normalize(`${entry.title} ${entry.description} ${(entry.aliases||[]).join(' ')} ${entry.terms||''}`).split(' ');
  let matched=0,total=0;
  words.forEach(spellings=>{
   if(wordMatches(spellings,titleTokens)){matched++;total+=10}
   else if(wordMatches(spellings,tokens)){matched++;total+=ROUTE_WORDS.has(spellings[0])?2:3}
  });
  /* Extra words are tolerated: at least half of the meaningful words must match, and a partial match needs one word in the title.
     A query whose every word matches the entry's own description, aliases or search terms is kept ("check updates" finds Version / About). */
  if(!matched||matched*2<words.length||total<10&&words.length>1&&matched<words.length)return 0;
  if(matched===words.length)total+=20;
  if(title.startsWith(normalizedQuery)||title.startsWith(canonicalQuery))total+=40;
  return total-(words.length-matched)*4;
 }
 /* Version 15.4.0: a section turned off in Settings is hidden, so Find does not offer it. */
 const shown=entry=>!(entry.target&&globalThis.DDAppearance?.featureHidden(byId(entry.target)));
 function results(query){
  if(!normalize(query))return destinations.filter(entry=>entry.featured&&shown(entry)).slice(0,6);
  const entries=allEntries();
  return entries.map((entry,index)=>({entry,index,score:score(entry,query)})).filter(item=>item.score>0&&shown(item.entry)).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,8).map(item=>item.entry);
 }
 function askRow(query){
  return `<button class="find-result find-ask" data-find-ask type="button" aria-describedby="findAskDescription"><span><strong>Ask ChatGPT about \u201c${escapeText(query)}\u201d</strong><small id="findAskDescription">Opens Ask AI with your words filled in. Nothing is sent until you send it in ChatGPT.</small></span><span aria-hidden="true">\u203a</span></button>`;
 }
 function render(){
  const list=byId('findResults'),query=byId('globalFindInput')?.value||'',matches=results(query);
  if(!list)return;
  const entries=allEntries(),trimmed=query.trim().slice(0,200);
  const online=navigator.onLine!==false;
  list.innerHTML=matches.map((entry,index)=>`<button aria-describedby="findResultDescription${index}" aria-labelledby="findResultTitle${index}" class="find-result" data-find-index="${entries.indexOf(entry)}" type="button"><span><strong id="findResultTitle${index}">${escapeText(entry.title)}</strong><small id="findResultDescription${index}">${escapeText(entry.description)}</small></span><span aria-hidden="true">\u203a</span></button>`).join('')+(normalize(query)&&!matches.length&&online?askRow(trimmed):'');
  const status=byId('findStatus');
  if(status)status.textContent=!normalize(query)?'Suggested destinations':matches.length?`${matches.length} destination${matches.length===1?'':'s'}`:online?'No match in Mountain Guide. Try fewer words, or ask ChatGPT below.':'No match; try fewer words.';
 }
 /* The input is focused one tick after opening; closing first (Escape or Close at once) cancels it, so focus stays on the opener. */
 let findFocusTimer=0;
 function openFind(trigger){
  const panel=overlay();if(!panel)return;
  panel.hidden=false;panel.dataset.returnFocus=trigger?.id||'';document.body.dataset.findOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
  [...document.body.children].forEach(child=>{if(child!==panel&&child.tagName!=='SCRIPT'&&!child.inert){child.inert=true;child.dataset.findInert='true'}});
  const input=byId('globalFindInput');if(input){input.value='';render();clearTimeout(findFocusTimer);findFocusTimer=setTimeout(()=>{findFocusTimer=0;if(!panel.hidden)input.focus()},0)}
 }
 function closeFind({restoreFocus=true}={}){
  const panel=overlay();if(!panel||panel.hidden)return;
  clearTimeout(findFocusTimer);findFocusTimer=0;const returnId=panel.dataset.returnFocus;panel.hidden=true;document.body.style.overflow=document.body.dataset.findOverflow||'';delete document.body.dataset.findOverflow;
  document.querySelectorAll('[data-find-inert="true"]').forEach(child=>{child.inert=false;delete child.dataset.findInert});
  if(restoreFocus&&returnId)byId(returnId)?.focus();
 }
 function openAskWith(query){
  closeFind({restoreFocus:false});
  const question=byId('aiQuestion');
  if(typeof openAi!=='function'||!question)return;
  openAi();
  question.value=query;
  question.dispatchEvent(new Event('input',{bubbles:true}));
  if(typeof renderAiPreview==='function')renderAiPreview();
 }
 function mountainTarget(entry){
  if(typeof mountainOpen!=='function')return null;
  const summits=Array.isArray(window.COLORADO_SUMMITS)?window.COLORADO_SUMMITS:[];
  let peakName=entry.mountainName,route=null;
  if(entry.routeId){
   route=(typeof ROUTE_PROFILES!=='undefined'?ROUTE_PROFILES:[]).find(item=>item.id===entry.routeId)||null;
   peakName=route?.peaks.find(name=>summits.some(peak=>peak.name===name));
  }
  if(!peakName||!summits.some(peak=>peak.name===peakName))return null;
  mountainOpen(peakName,false);
  const profile=byId('mountainIntelProfile');
  const card=route?[...document.querySelectorAll('#mountainIntelProfile .mountain-route-card')].find(item=>item.querySelector('.mountain-route-head b')?.textContent===route.label):null;
  return card||profile;
 }
 /* A smooth jump can land short when content above it changes height during the scroll.
    Once scrolling has stopped, a small remaining error (never a large one) is corrected without animation.
    Any reader input (touch, wheel, pointer or key) during that wait cancels the correction, so a reader who scrolls on purpose is never pulled back. */
 const READER_INPUT=['wheel','touchstart','touchmove','pointerdown','keydown'];
 let cancelSettle=null;
 function settleOnTarget(target){
  if(cancelSettle)cancelSettle();
  let last=-1,stable=0,ticks=0,timer=0;
  const stop=()=>{clearInterval(timer);READER_INPUT.forEach(name=>window.removeEventListener(name,stop,true));if(cancelSettle===stop)cancelSettle=null};
  cancelSettle=stop;
  READER_INPUT.forEach(name=>window.addEventListener(name,stop,{capture:true,passive:true}));
  timer=setInterval(()=>{
   ticks++;
   if(Math.abs(scrollY-last)<1)stable++;else stable=0;
   last=scrollY;
   if(stable<3&&ticks<40)return;
   stop();
   if(!target.isConnected)return;
   const margin=parseFloat(getComputedStyle(target).scrollMarginTop)||0,top=target.getBoundingClientRect().top,error=top-margin;
   const atEnd=scrollY>=document.documentElement.scrollHeight-innerHeight-1;
   if(Math.abs(error)<=4||Math.abs(error)>160||(atEnd&&error>0))return;
   const root=document.documentElement,previous=root.style.scrollBehavior;
   root.style.scrollBehavior='auto';
   target.scrollIntoView({block:'start'});
   root.style.scrollBehavior=previous;
  },100);
 }
 function revealTarget(entry){
  if(entry.href){location.assign(entry.href);return}
  let target=null,hash=entry.target;
  if(entry.routeId||entry.mountainName){
   target=mountainTarget(entry);hash='mountain-intelligence';
   if(!target){target=byId('routes');hash='routes'}
  }else target=byId(entry.target);
  if(!target)return;
  let ancestor=target.parentElement;
  while(ancestor){if(ancestor.tagName==='DETAILS')ancestor.open=true;ancestor=ancestor.parentElement}
  closeFind({restoreFocus:false});
  if(entry.mountainQuery){
   const input=byId('mountainIntelSearch');
   if(input){input.value=entry.mountainQuery;input.dispatchEvent(new Event('input',{bubbles:true}))}
  }
  history.replaceState(null,'',`#${hash}`);
  target.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
  settleOnTarget(target);
  const focusTarget=(entry.focus?document.querySelector(entry.focus):null)||target;
  if(!focusTarget.hasAttribute('tabindex')&&!/^(A|BUTTON|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(focusTarget.tagName))focusTarget.setAttribute('tabindex','-1');
  setTimeout(()=>focusTarget.focus({preventScroll:true}),350);
 }
 function pageJump(targetId){
  const target=byId(targetId);if(!target)return;
  target.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:targetId==='page-footer'?'end':'start'});
 }
 function trackTopBar(){
  const nav=document.querySelector('.nav');if(!nav)return;
  const apply=()=>{const height=getComputedStyle(nav).display==='none'?0:nav.getBoundingClientRect().height;document.documentElement.style.setProperty('--top-bar-height',`${Math.ceil(height)}px`)};
  apply();
  if(typeof ResizeObserver==='function')new ResizeObserver(apply).observe(nav);
  window.addEventListener('resize',apply);
 }
 function setup(){
  trackTopBar();
  document.querySelectorAll('[data-open-find]').forEach((button,index)=>{
   if(!button.id)button.id=`openGlobalFind${index+1}`;
   button.addEventListener('click',()=>openFind(button));
  });
  byId('globalFindInput')?.addEventListener('input',render);
  window.addEventListener('online',()=>{if(overlay()?.hidden===false)render()});
  window.addEventListener('offline',()=>{if(overlay()?.hidden===false)render()});
  byId('findResults')?.addEventListener('click',event=>{
   if(event.target.closest('[data-find-ask]')){openAskWith((byId('globalFindInput')?.value||'').trim().slice(0,200));return}
   const button=event.target.closest('[data-find-index]');if(button)revealTarget(allEntries()[Number(button.dataset.findIndex)]);
  });
  byId('closeFind')?.addEventListener('click',()=>closeFind());
  overlay()?.addEventListener('click',event=>{if(event.target===overlay())closeFind()});
  document.addEventListener('keydown',event=>{
   if(overlay()?.hidden!==false)return;
   if(event.key==='Escape'){closeFind();return}
   if(event.key!=='Tab')return;
   const controls=[...overlay().querySelectorAll('button:not([disabled]),input:not([disabled]),a[href]')].filter(item=>item.offsetParent!==null);
   if(!controls.length)return;
   const first=controls[0],last=controls[controls.length-1];
   if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}
   else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
  });
  document.querySelectorAll('[data-page-jump]').forEach(control=>control.addEventListener('click',event=>{event.preventDefault();pageJump(control.dataset.pageJump)}));
  render();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup);else setup();
 window.DDMG_NAVIGATION={destinations:destinations.map(({title,target,href,terms})=>({title,target,href,terms})),openFind,results:query=>results(query).map(({title,description,target,routeId,mountainName})=>({title,description,target,routeId,mountainName}))};
})();
