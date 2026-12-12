/* Appearance check: every dark-scheme rule must yield to an explicit Day choice and have a Night twin. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
const failures=[];
const blocks=[];
const marker='@media(prefers-color-scheme:dark){';
let at=css.indexOf(marker);
while(at!==-1){
 let depth=1,i=at+marker.length;
 while(i<css.length&&depth>0){if(css[i]==='{')depth++;else if(css[i]==='}')depth--;i++;}
 blocks.push(css.slice(at+marker.length,i-1));
 at=css.indexOf(marker,i);
}
if(!blocks.length)failures.push('No dark-scheme media blocks found.');
const selectors=body=>[...body.matchAll(/(^|})\s*([^{}@]+){/g)].map(m=>m[2].trim()).filter(Boolean);
for(const [index,body] of blocks.entries()){
 for(const selector of selectors(body)){
  for(const part of selector.split(',')){
   if(!/^(:where\(:root:not\(\[data-theme="day"\]\)\)|:root:where\(:not\(\[data-theme="day"\]\)\))/.test(part.trim()))failures.push(`Dark block ${index+1}: "${part.trim()}" does not yield to Day.`);
  }
  const night=selector.replaceAll(':where(:root:not([data-theme="day"]))',':where(:root[data-theme="night"])').replaceAll(':root:where(:not([data-theme="day"]))',':root:where([data-theme="night"])');
  if(!css.includes(night+'{'))failures.push(`Dark block ${index+1}: no Night twin for "${selector.slice(0,80)}".`);
 }
}
for(const needed of ['js/appearance.js','id="settings"','name="ddmgAppearance"']){
 if(!fs.readFileSync(path.join(root,'index.html'),'utf8').includes(needed))failures.push(`index.html is missing ${needed}.`);
}
if(failures.length){console.error(failures.join('\n'));process.exit(1);}
console.log(`Appearance check passed: ${blocks.length} dark block(s) yield to Day and have Night twins.`);
