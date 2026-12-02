import assert from 'node:assert/strict';
import fs from 'node:fs';
import {installRuntimeCatalog,loadPreview,runtimeText,previewText} from '../assets/i18n.mjs';
const read=n=>JSON.parse(fs.readFileSync(new URL('../assets/locales/'+n+'.json',import.meta.url)));
const data=read('runtime-catalog'); installRuntimeCatalog(data);
for(const locale of ['ja','ko','th']){
 const pack=read(locale); globalThis.fetch=async()=>({ok:true,json:async()=>pack}); await loadPreview(locale);
 let covered=new Set();
 for(const [id,[zh,en]] of Object.entries(data.entries)){
  if(Object.hasOwn(pack,en)){assert.ok(typeof pack[en]==='string'&&pack[en].trim()); covered.add(en);}
  assert.equal(runtimeText(id,locale),pack[en]??en,id);
  assert.equal(runtimeText(id,'en'),en); assert.equal(runtimeText(id,'zh'),zh);
 }
 assert.equal(covered.size,1060); assert.equal(previewText('Unknown custom phrase',locale),'Unknown custom phrase');
 console.log(`${locale}: ${covered.size} keys; all runtime IDs and fallback verified`);
}
