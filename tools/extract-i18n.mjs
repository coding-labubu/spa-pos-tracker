import fs from 'node:fs';
import path from 'node:path';
const root=new URL('../',import.meta.url);const read=p=>fs.readFileSync(new URL(p,root),'utf8');
const norm=s=>s.replace(/\s+/g,' ').trim();const pairs=new Map();const candidates=new Map();
function add(z,e){if(z&&e&&/[\u3400-\u9fff]/.test(z))pairs.set(norm(z),e);}
const app=read('assets/app.mjs');
for(const name of ['UI_PAIRS','AUTO_UI_PAIRS']){const m=app.match(new RegExp('const '+name+' = (\\[[\\s\\S]*?\\]);'));if(!m)throw Error('Missing '+name);for(const [z,e] of JSON.parse(m[1]))add(z,e);}
for(const [z,e] of Object.entries(JSON.parse(read('assets/locales/en.json'))))add(z,e);
for(const [z,e] of Object.entries(JSON.parse(read('tools/approved-translations.json'))))add(z,e);
for(const file of ['index.html','assets/app.mjs']){const src=read(file);for(const m of src.matchAll(/(?:placeholder|title|aria-label)\s*=\s*"([^"\n<>]*[\u3400-\u9fff][^"\n<>]*)"/g)){const s=norm(m[1]);if(!/[${}]/.test(s)&&!pairs.has(s))candidates.set(s,{text:s,file,line:src.slice(0,m.index).split('\n').length});}}
const dir=new URL('assets/locales/',root);fs.writeFileSync(new URL('en.json',dir),JSON.stringify(Object.fromEntries(pairs),null,2)+'\n');fs.writeFileSync(new URL('zh.json',dir),JSON.stringify(Object.fromEntries([...pairs.keys()].map(k=>[k,k])),null,2)+'\n');fs.writeFileSync(new URL('tools/translation-candidates.json',root),JSON.stringify([...candidates.values()],null,2)+'\n');console.log(`${pairs.size} known pairs; ${candidates.size} unreviewed attribute candidates`);
