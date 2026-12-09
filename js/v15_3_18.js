/* Version 15.3.15 compatibility and emergency-section bindings; 15.3.17 footer release date; carried forward unchanged as the 15.3.18 release module. */
(()=>{
'use strict';
const V=window.DDMG_CONFIG?.version||window.DDMG_VERSION||'unknown';
function bindPersistentDisclosures(){
 document.querySelectorAll('details.persistent-disclosure[id]').forEach(d=>{
  const key='ddmg-v15-3-disclosure-'+d.id;
  try{const saved=localStorage.getItem(key);if(saved!==null)d.open=saved==='1'}catch{}
  d.addEventListener('toggle',()=>{try{localStorage.setItem(key,d.open?'1':'0')}catch{}});
 });
}
function emergencyRead(key,fallback=''){try{const value=localStorage.getItem(key);return value===null?fallback:value}catch{return fallback}}
function emergencyReadJson(key,fallback){try{const raw=emergencyRead(key);return raw?JSON.parse(raw):fallback}catch{return fallback}}
function emergencyWrite(key,value){try{localStorage.setItem(key,value);return true}catch{return false}}
function emergencyEscape(value){return String(value??'').replace(/[&<>'"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[ch]))}
function emergencyClock(value){
 if(!value)return 'Not set';if(/\b(?:AM|PM)\b/i.test(value))return value;
 const m=String(value).match(/^(\d{1,2}):(\d{2})$/);if(!m)return value;const h=Number(m[1]);return `${h%12||12}:${m[2]} ${h>=12?'PM':'AM'}`;
}
function emergencyActiveTrip(){
 const key=window.DDMG_CONFIG.storageKeys.tripLibrary,activeKey=window.DDMG_CONFIG.storageKeys.activeTrip;
 const list=emergencyReadJson(key,[]),id=emergencyRead(activeKey,'');return Array.isArray(list)?list.find(t=>t?.id===id)||null:null;
}
function emergencyObjectiveData(id){
 const cfg=window.DDMG_CONFIG,obj=cfg.focusObjectives[id]||cfg.focusObjectives.blanca,trip=emergencyActiveTrip();
 const matches=trip&&trip.summitWeatherId===obj.weatherId;
 return {...obj,date:matches&&trip.climbDate?trip.climbDate:obj.date,start:matches&&trip.plannedStart?emergencyClock(trip.plannedStart):obj.start,turn:matches&&trip.turnaround?emergencyClock(trip.turnaround):obj.turn,partners:matches&&trip.partners?trip.partners:'',tripName:matches&&trip.name?trip.name:''};
}
function emergencyNoteScope(obj){return `${obj.id}:${obj.date}`}
function emergencyCopy(text){
 if(navigator.clipboard?.writeText)return navigator.clipboard.writeText(text);
 return new Promise((resolve,reject)=>{try{const ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.opacity='0';document.body.append(ta);ta.select();document.execCommand('copy');ta.remove();resolve()}catch(err){reject(err)}});
}
function renderEmergencySection(id){
 const cfg=window.DDMG_CONFIG,helper=window.DDMG_EMERGENCY,obj=emergencyObjectiveData(id),areas=helper.emergencyAreasFor(obj),area=areas[0]||null;
 const details=document.getElementById('emergencyLocalDetails'),dispatch=document.getElementById('emergencyCallDispatch'),sheriff=document.getElementById('emergencyCallSheriff'),verified=document.getElementById('emergencyLocalVerified');
 emergencyWrite(cfg.storageKeys.focusObjective,obj.id);
 const focus=document.getElementById('focusObjective');if(focus&&focus.value!==obj.id)focus.value=obj.id;
 if(area){
  const guidance=helper.emergencyGuidanceFor(obj);
  const areaMarkup=areas.map(entry=>`<section class="emergency-area-detail"><h4>${emergencyEscape(entry.county)} public contacts</h4><p><b>${emergencyEscape(entry.dispatchLabel||'County dispatch')}:</b> <a href="tel:${emergencyEscape(entry.dispatchPhone)}">${emergencyEscape(entry.dispatchDisplay)}</a>${entry.officePhone&&entry.officeDisplay?` · <b>${emergencyEscape(entry.officeLabel||'Sheriff’s office')}:</b> <a href="tel:${emergencyEscape(entry.officePhone)}">${emergencyEscape(entry.officeDisplay)}</a>`:''}</p><p><a target="_blank" rel="noopener" href="${emergencyEscape(entry.sourceUrl)}">Official county source</a> · <a target="_blank" rel="noopener" href="${emergencyEscape(entry.sarSourceUrl)}">SAR source</a></p></section>`).join('');
  details.innerHTML=`<p class="emergency-call-first"><strong>Call 911 first.</strong> Give the exact location, mountain, route, elevation, and coordinates if available. Dispatchers determine the responding jurisdiction; you do not need to choose a county before calling.</p><p>${emergencyEscape(guidance)}</p>${areaMarkup}`;
  dispatch.href=`tel:${area.dispatchPhone}`;dispatch.textContent=`Call ${area.county.replace(' County','')} dispatch`;dispatch.removeAttribute('aria-disabled');
  if(area.officePhone){sheriff.href=`tel:${area.officePhone}`;sheriff.textContent=`Call ${area.county.replace(' County','')} sheriff`;sheriff.removeAttribute('aria-disabled');sheriff.hidden=false}else{sheriff.removeAttribute('href');sheriff.setAttribute('aria-disabled','true');sheriff.hidden=true}
  verified.textContent=`Public contacts verified ${[...new Set(areas.map(entry=>helper.dateLabel(entry.verifiedOn)))].join(' / ')}. Recheck before departure because numbers and responding jurisdiction can change.`;
 }else{
  details.innerHTML='<p><strong>Jurisdiction not verified.</strong></p><p>Use 911 for an emergency. Confirm the county sheriff for this route before leaving service; the app will not guess.</p>';
  dispatch.removeAttribute('href');sheriff.removeAttribute('href');dispatch.setAttribute('aria-disabled','true');sheriff.setAttribute('aria-disabled','true');verified.textContent='No local number is displayed rather than presenting an unverified contact.';
 }
 const weather=emergencyReadJson(cfg.storageKeys.weather,{})?.[obj.weatherId]||null,trip=emergencyActiveTrip(),note=document.getElementById('emergencyVondaNote'),notes=emergencyReadJson(cfg.storageKeys.fieldUpdateNote,{});
 const phone=document.getElementById('emergencyContactPhone'),email=document.getElementById('emergencyContactEmail'),contactStatus=document.getElementById('emergencyContactStatus'),sendStatus=document.getElementById('emergencyVondaStatus');
 note.value=String(notes?.[emergencyNoteScope(obj)]||'');
 const loadContactFields=()=>{const contact=helper.readLocalContact();phone.value=contact.phone||'';email.value=contact.email||'';return contact};
 const refresh=()=>{
  const all=emergencyReadJson(cfg.storageKeys.fieldUpdateNote,{});all[emergencyNoteScope(obj)]=note.value;emergencyWrite(cfg.storageKeys.fieldUpdateNote,JSON.stringify(all));
  const contact=helper.readLocalContact(),body=helper.buildUpdate({objective:obj,area,forecast:weather,trip,note:note.value}),subject=`Mountain Guide update — ${obj.label}`;
  document.getElementById('emergencyTextVonda').href=helper.smsHref(contact.phone,body);
  document.getElementById('emergencyEmailVonda').href=helper.emailHref(contact.email,subject,body);
  if(contact.phone&&contact.email)sendStatus.textContent='Text and email drafts will be addressed to the contact saved on this device. Review before sending.';
  else if(contact.phone)sendStatus.textContent='The text draft will be addressed. The email draft opens without a recipient.';
  else if(contact.email)sendStatus.textContent='The email draft will be addressed. The text draft opens without a recipient.';
  else sendStatus.textContent='No recipient is saved on this device. Drafts open with the message prepared but without a recipient.';
  document.getElementById('emergencyCopyVonda').onclick=async()=>{try{await emergencyCopy(body);sendStatus.textContent='Update copied. Paste it into the communication method you choose.'}catch{sendStatus.textContent='The browser could not copy automatically. Open a text or email draft instead.'}};
 };
 document.getElementById('emergencySaveContact').onclick=()=>{
  if(email.value&&!email.checkValidity()){contactStatus.textContent='Enter a valid email address or leave the email field blank.';return}
  helper.saveLocalContact({phone:phone.value,email:email.value});const saved=loadContactFields();
  contactStatus.textContent=(saved.phone||saved.email)?'Contact saved only on this device. It is not part of the public app files.':'The browser could not retain the contact, or both fields were blank.';refresh();
 };
 document.getElementById('emergencyClearContact').onclick=()=>{helper.clearLocalContact();loadContactFields();contactStatus.textContent='Saved phone and email cleared from this device.';refresh();};
 note.oninput=refresh;loadContactFields();refresh();
}
function bindEmergencySection(){
 const select=document.getElementById('emergencyObjectiveSelect');if(!select||!window.DDMG_CONFIG)return;
 select.innerHTML='';Object.values(window.DDMG_CONFIG.focusObjectives).forEach(obj=>{const option=document.createElement('option');option.value=obj.id;option.textContent=obj.label;select.append(option)});
 let selected=emergencyRead(window.DDMG_CONFIG.storageKeys.focusObjective,'blanca');if(!window.DDMG_CONFIG.focusObjectives[selected])selected='blanca';select.value=selected;
 select.addEventListener('change',()=>renderEmergencySection(select.value));
 document.getElementById('focusObjective')?.addEventListener('change',e=>{if(window.DDMG_CONFIG.focusObjectives[e.target.value]){select.value=e.target.value;renderEmergencySection(e.target.value)}});
 renderEmergencySection(selected);
}
function init(){
 bindPersistentDisclosures();bindEmergencySection();
 window.DDMG_ROAD50?.refresh();document.documentElement.dataset.appVersion=V;
 bindReleaseDate();
}
function bindReleaseDate(){
 const m=String(globalThis.DDMG_RELEASE_DATE||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);if(!m)return;
 const month=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(m[2])-1];if(!month)return;
 const label=`${month} ${Number(m[3])}, ${m[1]}`;
 document.querySelectorAll('[data-app-release-date]').forEach(el=>{el.textContent=label});
 document.querySelectorAll('[data-app-release-wrap]').forEach(el=>{el.hidden=false});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();

/* Floating buttons yield to protected controls (Emergency calls; Home weather refresh and location). */
(()=>{
 const PROTECTED=['#emergencyLocalCard .emergency-contact-actions a','#heroWeatherRefresh','#heroWeatherLocation'];
 const FABS=['.focus-fab-wrap','.ai-fab-wrap'];
 const GAP=8;let queued=false;
 const visibleRect=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<window.innerHeight?r:null};
 const overlaps=(a,b)=>a.left<b.right+GAP&&a.right>b.left-GAP&&a.top<b.bottom+GAP&&a.bottom>b.top-GAP;
 const fabButton=wrap=>wrap.querySelector('button')||wrap;
 const protectedEls=()=>{const list=[];PROTECTED.forEach(selector=>document.querySelectorAll(selector).forEach(el=>list.push(el)));return list};
 // One IntersectionObserver per button, whose root box is that button's own area (plus GAP).
 // It reports whenever a protected control enters or leaves that area for any reason, including
 // position-only shifts (late images, web fonts, CSSOM changes, a sibling resizing) that change no
 // DOM attribute, size, scroll or viewport and so reach no other listener here.
 const zones=new Map();
 const zoneKey=r=>[r.top,r.right,r.bottom,r.left].map(Math.round).join(',');
 function zoneFor(wrap){
  const r=fabButton(wrap).getBoundingClientRect();
  const key=r.width>0&&r.height>0?zoneKey(r):'';
  const zone=zones.get(wrap);
  if(zone&&zone.key===key){protectedEls().forEach(el=>{if(!zone.seen.has(el)){zone.seen.add(el);zone.io.observe(el)}});return}
  if(zone)zone.io.disconnect();
  zones.delete(wrap);
  if(!key||!('IntersectionObserver' in window))return;
  const w=document.documentElement.clientWidth||window.innerWidth,h=document.documentElement.clientHeight||window.innerHeight;
  const px=n=>`${Math.round(n)}px`;
  const margin=[-(r.top-GAP),-(w-r.right-GAP),-(h-r.bottom-GAP),-(r.left-GAP)].map(px).join(' ');
  let io;
  try{io=new IntersectionObserver(queue,{rootMargin:margin,threshold:[0]})}catch(e){return}
  const seen=new WeakSet();
  protectedEls().forEach(el=>{seen.add(el);io.observe(el)});
  zones.set(wrap,{key,io,seen});
 }
 function update(){
  queued=false;
  const targets=[];
  protectedEls().forEach(el=>{if(el.hidden)return;const r=visibleRect(el);if(r)targets.push(r)});
  FABS.forEach(selector=>{
   const wrap=document.querySelector(selector);if(!wrap)return;
   const r=fabButton(wrap).getBoundingClientRect();
   const hit=r.width>0&&r.height>0&&targets.some(t=>overlaps(r,t));
   if(wrap.classList.contains('fab-yield')!==hit)wrap.classList.toggle('fab-yield',hit);
   zoneFor(wrap);
  });
 }
 function queue(){if(!queued){queued=true;requestAnimationFrame(update)}}
 window.addEventListener('scroll',queue,{passive:true});
 window.addEventListener('resize',queue);
 window.addEventListener('hashchange',queue);
 window.addEventListener('load',queue);
 if(window.visualViewport)window.visualViewport.addEventListener('resize',queue);
 // Content that renders later (weather, contacts, banners) can move a protected control under a button without any scroll.
 const watch=()=>{
  if('MutationObserver' in window)new MutationObserver(queue).observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class','style','hidden','open']});
  if('ResizeObserver' in window){const ro=new ResizeObserver(queue);ro.observe(document.documentElement);PROTECTED.forEach(selector=>document.querySelectorAll(selector).forEach(el=>ro.observe(el)))}
  queue();
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch);else watch();
 window.DDMG_FAB_YIELD={update};
})();

/* Climb Mode Back: put the guide back at the exact position it was left from. WebKit restores the
   scroll position before late guide content is laid out (and the guide scrolls smoothly), so it can
   land short. The position is saved only when a plain click on the Climb Mode link actually leaves
   the guide, and it is re-applied, instantly, only on a back/forward return straight from Climb Mode.
   It stops as soon as the reader scrolls. js/climb.js marks the moment Climb Mode is left. */
(()=>{
 const KEY='ddmg-climb-return-y',LEFT='ddmg-climb-left',FRESH=10*1000,MAX_AGE=30*60*1000;
 let pending=null;
 const read=key=>{try{return JSON.parse(sessionStorage.getItem(key)||'null')}catch{return null}};
 const drop=()=>{try{sessionStorage.removeItem(KEY);sessionStorage.removeItem(LEFT)}catch{}};
 window.addEventListener('click',event=>{
  const link=event.target?.closest?.('a.field-launch[href="climb.html"]');
  pending=null;
  if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||(link.target&&link.target!=='_self'))return;
  pending={y:Math.round(window.scrollY),t:Date.now()};
 });
 window.addEventListener('pagehide',()=>{
  if(pending&&Date.now()-pending.t<5000){try{sessionStorage.setItem(KEY,JSON.stringify(pending))}catch{}}
  pending=null;
 });
 const cameBack=event=>{
  if(event.persisted)return true;
  try{return performance.getEntriesByType('navigation')[0]?.type==='back_forward'}catch{return false}
 };
 window.addEventListener('pageshow',event=>{
  const saved=read(KEY),left=read(LEFT),now=Date.now();
  drop();
  if(!saved||!cameBack(event)||location.hash||!Number.isFinite(saved.y)||!Number.isFinite(saved.t)||now-saved.t>MAX_AGE)return;
  if(!left||!Number.isFinite(left.t)||now-left.t>FRESH||left.t<saved.t)return;
  const root=document.documentElement,target=Math.max(0,saved.y),started=performance.now();let stopped=false,steady=0;
  const stop=()=>{stopped=true};
  ['wheel','touchstart','keydown','pointerdown'].forEach(type=>window.addEventListener(type,stop,{once:true,passive:true,capture:true}));
  const apply=()=>{
   if(stopped||Math.abs(window.scrollY-target)<=2)return;
   const previous=root.style.scrollBehavior;root.style.scrollBehavior='auto';
   window.scrollTo(0,target);
   root.style.scrollBehavior=previous;
  };
  const check=()=>{
   if(stopped)return;
   apply();
   steady=Math.abs(window.scrollY-target)<=2?steady+1:0;
   const elapsed=performance.now()-started;
   if((steady>=4&&elapsed>=600)||elapsed>2500){stopped=true;return}
   setTimeout(check,100);
  };
  apply();requestAnimationFrame(check);
  if(document.readyState!=='complete')window.addEventListener('load',apply,{once:true});
 });
})();
