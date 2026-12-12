/* Version 15.4.0: Appearance and optional sections, stored on this device only.
   Loaded in <head> so the chosen look is set before the page draws. Turning a section off only hides it;
   nothing is deleted, and turning it back on shows it as it was. Safety sections are never optional. */
(function(){
 'use strict';
 const APPEARANCE_KEY='ddmg-v15-appearance',FEATURES_KEY='ddmg-v15-sections-off';
 const APPEARANCES=[
  {id:'system',label:'System',note:'Follow this device’s light or dark setting.'},
  {id:'day',label:'Day',note:'Always light.'},
  {id:'night',label:'Night',note:'Always dark.'}
 ];
 const FEATURES=[
  {id:'crew',label:'Crew',note:'Companion setup and sharing.',selector:'#crew'},
  {id:'formation',label:'Formation',note:'Morning and evening reflections.',selector:'#formation, .formation-pair'},
  {id:'journal',label:'Field journal',note:'Your trip notes.',selector:'#journal'},
  {id:'insights',label:'Insights',note:'The Intelligence Engine summaries.',selector:'#intelligence-engine'}
 ];
 const read=key=>{try{return localStorage.getItem(key)}catch{return null}};
 const write=(key,value)=>{try{localStorage.setItem(key,value);return true}catch{return false}};
 const appearance=()=>{const value=read(APPEARANCE_KEY);return APPEARANCES.some(a=>a.id===value)?value:'system'};
 const featuresOff=()=>{const asked=new Set(String(read(FEATURES_KEY)||'').split(' '));return FEATURES.filter(f=>asked.has(f.id)).map(f=>f.id)};
 function apply(){
  const root=document.documentElement;
  root.dataset.theme=appearance();
  root.dataset.sectionsOff=featuresOff().join(' ');
 }
 function setAppearance(id){if(!APPEARANCES.some(a=>a.id===id))return false;const ok=write(APPEARANCE_KEY,id);apply();return ok}
 function setFeature(id,on){
  if(!FEATURES.some(f=>f.id===id))return false;
  const off=new Set(featuresOff());if(on)off.delete(id);else off.add(id);
  const ok=write(FEATURES_KEY,FEATURES.filter(f=>off.has(f.id)).map(f=>f.id).join(' '));apply();return ok;
 }
 function featureHidden(element){
  if(!element||!element.closest)return false;
  const off=new Set(featuresOff());
  return FEATURES.some(f=>off.has(f.id)&&element.closest(f.selector));
 }
 apply();
 globalThis.DDAppearance=Object.freeze({APPEARANCES,FEATURES,appearance,featuresOff,setAppearance,setFeature,featureHidden,apply});
 function bindSettings(){
  const panel=document.getElementById('settings');if(!panel)return;
  const status=document.getElementById('settingsStatus');
  const say=(ok,text)=>{if(status)status.textContent=ok?text:'This device did not save the setting. It applies until the page reloads.'};
  panel.querySelectorAll('input[name="ddmgAppearance"]').forEach(input=>{
   input.checked=input.value===appearance();
   input.addEventListener('change',()=>{if(input.checked)say(setAppearance(input.value),`Appearance set to ${input.parentElement?.querySelector('strong')?.textContent||input.value}.`)});
  });
  const off=new Set(featuresOff());
  panel.querySelectorAll('input[data-optional-section]').forEach(input=>{
   const id=input.getAttribute('data-optional-section');
   input.checked=!off.has(id);
   input.addEventListener('change',()=>say(setFeature(id,input.checked),input.checked?'Section shown again, as it was.':'Section hidden. Nothing was deleted.'));
  });
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bindSettings);else bindSettings();
})();
