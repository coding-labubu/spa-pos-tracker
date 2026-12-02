import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
const norm=s=>s.replace(/\s+/g,' ').trim();
const han=/[\u3400-\u9fff]/u;
const tokens=s=>[...s.matchAll(/\$\{[^{}]+\}|\{\{[^{}]+\}\}|\{[\w.]+\}|%[sdif]|%\d+\$[sdif]/g)].map(m=>m[0]).sort().join('|');
export function audit(root){
 const errors=[], locales={}, candidates=[], pairs=[];
 const read=p=>fs.readFileSync(path.join(root,p),'utf8');
 const load=code=>{try{const o=JSON.parse(read(`assets/locales/${code}.json`));if(!o||Array.isArray(o)||typeof o!=='object')throw Error('Expected object');for(const [k,v] of Object.entries(o))if(typeof v!=='string'||!v.trim())errors.push({code,key:k,issue:'invalid value'});return o;}catch(e){errors.push({code,issue:e.message});return {};}};
 const en=load('en'),zh=load('zh');const base=new Set(Object.values(en).filter(v=>typeof v==='string'&&v.trim()));
 for(const [k,v] of Object.entries(en)){if(typeof v==='string'&&han.test(v))errors.push({code:'en',key:k,issue:'Han characters in English'});if(zh[k]!==k)errors.push({code:'zh',key:k,issue:'missing or nonidentity key'});if(typeof v==='string'&&tokens(k)!==tokens(v))errors.push({code:'en',key:k,issue:'placeholder mismatch'});}
 for(const k of Object.keys(zh))if(!Object.hasOwn(en,k))errors.push({code:'zh',key:k,issue:'extra key'});
 for(const code of ['zh-TW','es','vi','ja','ko','th']){const o=load(code);const missing=[...base].filter(k=>typeof o[k]!=='string'||!o[k].trim());const extra=Object.keys(o).filter(k=>!base.has(k));const unchanged=[...base].filter(k=>o[k]===k);for(const [k,v] of Object.entries(o))if(typeof v==='string'&&tokens(k)!==tokens(v))errors.push({code,key:k,issue:'placeholder mismatch'});locales[code]={total:base.size,present:base.size-missing.length,missing,extra,unchanged};}
 const known=new Set([...Object.keys(en),...base].map(norm));
 for(const file of ['index.html','assets/app.mjs']){const src=read(file);const lines=src.split('\n');let offset=0;for(let i=0;i<lines.length;i++){const line=lines[i];for(const [kind,re] of [['attribute',/\b(?:placeholder|title|aria-label|alt)\s*=\s*["']([^"'<>\n]+)["']/g],['markup',/>\s*([^<>\n]+?)\s*</g],['dialog',/\b(?:alert|confirm|prompt|toast)\s*\(\s*["']([^"'\n]+)["']/g]])for(const m of line.matchAll(re)){const value=norm(file==='index.html'?m[1].replace(/&(?:amp|lt|gt|quot|apos|#39);/g,e=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&#39;':"'"})[e]):m[1]);if(han.test(value)&&!known.has(value)&&!/[${}]/.test(value))candidates.push({file,line:i+1,kind,text:value});}offset+=line.length+1;}
 for(const m of src.matchAll(/\buiText\(\s*(['"])([^\n]*?)\1\s*,\s*(['"])([^\n]*?)\3\s*\)/g)){const z=m[2],e=m[4];if(z.includes('\\')||e.includes('\\')||z.includes(m[1])||e.includes(m[3]))continue;if(!base.has(e))pairs.push({file,line:src.slice(0,m.index).split('\n').length,zh:z,en:e});}}
 return {baseline:{chineseKeys:Object.keys(en).length,uniqueEnglish:base.size},locales,errors,candidates,uncataloguedPairs:pairs,limitations:['Heuristic static scan; not a parser or browser test.','Candidates may include non-UI text; review manually.','Unchanged values may be legitimate names or acronyms.','No live user data inspected.']};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const r=audit(root);fs.writeFileSync(path.join(root,'tools/localization-audit.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({baseline:r.baseline,locales:Object.fromEntries(Object.entries(r.locales).map(([k,v])=>[k,v.present])),errors:r.errors.length,candidates:r.candidates.length,uncataloguedPairs:r.uncataloguedPairs.length}));if(r.errors.length|| (process.argv.includes('--strict')&&(r.candidates.length||r.uncataloguedPairs.length||Object.values(r.locales).some(v=>v.missing.length))))process.exitCode=1;}
