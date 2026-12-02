import assert from 'node:assert/strict';
import fs from 'node:fs';
import {compile} from './build-runtime-catalog.mjs';
import {installRuntimeCatalog,runtimeId,runtimeText,explicitText,loadRuntimeCatalog,catalogPair} from '../assets/i18n.mjs';
const master=JSON.parse(fs.readFileSync(new URL('./master-catalog.json',import.meta.url)));
const data=compile(master);installRuntimeCatalog(data);
assert.deepEqual(data,compile(master));
for(const e of master.entries){assert.equal(runtimeId(e.zh,e.en),e.id);assert.equal(runtimeText(e.id,'en'),e.en);assert.equal(runtimeText(e.id,'zh'),e.zh);}
assert.equal(explicitText('未知','Unknown custom phrase','en'),'Unknown custom phrase');
assert.equal(runtimeText('missing','en','fallback'),'fallback');
assert.equal(catalogPair('未知自定义客户姓名'),null);
assert.throws(()=>installRuntimeCatalog({schemaVersion:1,entries:{bad:['a','b']}}));
assert.equal(runtimeId(master.entries[0].zh,master.entries[0].en),master.entries[0].id);
globalThis.fetch=async()=>({ok:true,json:async()=>data});assert.equal(await loadRuntimeCatalog(),true);
console.log(`${master.entries.length} entries verified in both languages and by ID; fallback and validation passed`);
