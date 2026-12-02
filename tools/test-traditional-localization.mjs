import assert from 'node:assert/strict';
import fs from 'node:fs';
import {installRuntimeCatalog,loadPreview,runtimeText,previewText} from '../assets/i18n.mjs';
const read=n=>JSON.parse(fs.readFileSync(new URL('../assets/locales/'+n+'.json',import.meta.url)));
const data=read('runtime-catalog'), pack=read('zh-TW');
installRuntimeCatalog(data);
globalThis.fetch=async()=>({ok:true,json:async()=>pack});
await loadPreview('zh-TW');
for(const [id,[zh,en]] of Object.entries(data.entries)){
 assert.ok(Object.hasOwn(pack,en)&&typeof pack[en]==='string'&&pack[en].trim(),en);
 assert.equal(runtimeText(id,'zh-TW'),pack[en]);
 assert.equal(runtimeText(id,'zh'),zh);
 assert.equal(runtimeText(id,'en'),en);
}
assert.equal(previewText('Unknown custom phrase','zh-TW'),'Unknown custom phrase');
console.log(`${Object.keys(data.entries).length} runtime entries verified; ${new Set(Object.values(data.entries).map(p=>p[1])).size} Traditional Chinese keys covered`);
