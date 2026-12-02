import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {audit} from './audit-localization.mjs';
const root=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
export function buildMaster(en, report){
 const entries=new Map(), pending=[];
 const add=(zh,en,source)=>{const id='ui.'+createHash('sha256').update(JSON.stringify([zh,en])).digest('hex').slice(0,24);const old=entries.get(id);if(old&&(old.zh!==zh||old.en!==en))throw Error('ID collision');if(!old)entries.set(id,{id,zh,en,sources:[]});entries.get(id).sources.push(source);};
 for(const [z,e] of Object.entries(en))add(z,e,{kind:'legacy'});
 for(const p of report.uncataloguedPairs){if(!p.en.trim()||!/[A-Za-z]/.test(p.en)||/[\u3400-\u9fff]/u.test(p.en)){pending.push(p);continue;}add(p.zh,p.en,{kind:'explicit-pair',file:p.file,line:p.line});}
 const candidates=new Map();for(const p of report.candidates){const key=JSON.stringify([p.kind,p.text]);if(!candidates.has(key))candidates.set(key,{kind:p.kind,text:p.text,status:'needs-review',locations:[]});candidates.get(key).locations.push({file:p.file,line:p.line});}
 return {schemaVersion:1,entries:[...entries.values()].sort((a,b)=>a.id.localeCompare(b.id)),pendingPairs:pending,candidates:[...candidates.values()]};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const r=audit(root),en=JSON.parse(fs.readFileSync(path.join(root,'assets/locales/en.json'),'utf8'));const m=buildMaster(en,r);fs.writeFileSync(path.join(root,'tools/master-catalog.json'),JSON.stringify(m,null,2)+'\n');const base=new Set(m.entries.map(e=>e.en));const coverage={};for(const l of ['zh-TW','es','vi','ja','ko','th']){const o=JSON.parse(fs.readFileSync(path.join(root,`assets/locales/${l}.json`),'utf8'));coverage[l]={total:base.size,present:[...base].filter(k=>Object.hasOwn(o,k)&&typeof o[k]==='string'&&o[k].trim()).length};}const summary={entries:m.entries.length,englishKeys:base.size,pendingPairs:m.pendingPairs.length,candidateGroups:m.candidates.length,candidateLocations:r.candidates.length,coverage};fs.writeFileSync(path.join(root,'tools/master-coverage.json'),JSON.stringify(summary,null,2)+'\n');console.log(JSON.stringify(summary));}
