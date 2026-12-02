import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {audit} from './audit-localization.mjs';
const root=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
export function review(report, runtime, packs, reviewed=[]){
 const ids=new Set(Object.values(runtime.entries).map(p=>JSON.stringify(p)));
 const pairs=report.uncataloguedPairs.map(p=>({...p,status:!ids.has(JSON.stringify([p.zh,p.en]))?'runtime-pair-unregistered':Object.values(packs).every(o=>typeof o[p.en]==='string'&&o[p.en].trim())?'runtime-covered':'runtime-translation-missing'}));
 const verified=report.candidates.filter(p=>reviewed.some(r=>r.file===p.file&&r.line===p.line&&r.kind===p.kind&&r.text===p.text));
 const candidates=report.candidates.filter(p=>!verified.includes(p)).map(p=>({...p,status:p.kind==='markup'&&/^(?:[\w.]+\s*[=!<>]|[`'"].*(?:uiText\(|===|showExtra\())/.test(p.text)?'possible-code-fragment':'needs-ui-review'}));
 const count=(rows)=>Object.fromEntries([...new Set(rows.map(p=>p.status))].map(s=>[s,rows.filter(p=>p.status===s).length]));
 return {summary:{pairs:count(pairs),candidates:count(candidates),errors:report.errors.length,verifiedFragments:verified.length},pairs,candidates,verified,strictPassed:!report.errors.length&&!candidates.length&&pairs.every(p=>p.status==='runtime-covered')&&Object.values(report.locales).every(l=>!l.missing.length)};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
 const r=review(audit(root),read('assets/locales/runtime-catalog.json'),Object.fromEntries(['zh-TW','es','vi','ja','ko','th'].map(l=>[l,read(`assets/locales/${l}.json`)])),read('tools/reviewed-fragments.json'));
 fs.writeFileSync(path.join(root,'tools/localization-review.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({...r.summary,strictPassed:r.strictPassed}));if(process.argv.includes('--strict')&&!r.strictPassed)process.exitCode=1;
}
