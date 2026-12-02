import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url);
export function compile(master){
 const entries=Object.create(null), pairs=new Set();
 for(const e of master.entries){if(!/^ui\.[a-f0-9]{24}$/.test(e.id)||typeof e.zh!=='string'||typeof e.en!=='string'||!e.en.trim())throw Error('Invalid entry');const key=JSON.stringify([e.zh,e.en]);if(Object.hasOwn(entries,e.id)||pairs.has(key))throw Error('Duplicate entry');entries[e.id]=[e.zh,e.en];pairs.add(key);}
 return {schemaVersion:1,entries};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const master=JSON.parse(fs.readFileSync(new URL('tools/master-catalog.json',root),'utf8'));
 const data=compile(master);fs.writeFileSync(new URL('assets/locales/runtime-catalog.json',root),JSON.stringify(data)+'\n');
 const report={entries:Object.keys(data.entries).length,pendingPairs:master.pendingPairs,candidates:master.candidates.map(c=>({...c,reviewQueue:c.kind==='dialog'?'explicit-dialog-review':'markup-context-review'}))};fs.writeFileSync(new URL('tools/runtime-review.json',root),JSON.stringify(report,null,2)+'\n');console.log(`${report.entries} runtime entries; ${report.candidates.length} review groups`);
}
