import fs from 'node:fs';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const en=read('assets/locales/en.json'),zh=read('assets/locales/zh.json');
for(const [k,v] of Object.entries(zh)){if(v!==k||typeof en[k]!=='string'||!en[k].trim()||/[\u3400-\u9fff]/.test(en[k]))throw Error('Invalid translation: '+k);}
for(const k of Object.keys(en))if(!Object.hasOwn(zh,k))throw Error('Extra key: '+k);
const missing=read('tools/translation-candidates.json');console.log(`${Object.keys(zh).length} catalog keys validated; ${missing.length} unreviewed attribute candidates. Not full UI coverage.`);if(missing.length)process.exitCode=1;
