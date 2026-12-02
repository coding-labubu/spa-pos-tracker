import assert from 'node:assert/strict';
import {review} from './review-localization.mjs';
const p={zh:'保存',en:'Save'};const report={errors:[],locales:{es:{missing:[]}},uncataloguedPairs:[p,{zh:'新',en:'New'},{zh:'旧',en:'Old'}],candidates:[{kind:'markup',text:"`:x.status==='待结账'?`"},{kind:'markup',text:'未翻译'},{kind:'dialog',text:'未翻译'}]};
const runtime={entries:{a:['保存','Save'],b:['旧','Old']}};const r=review(report,runtime,{es:{Save:'Guardar'}});assert.deepEqual(r.pairs.map(p=>p.status),['runtime-covered','runtime-pair-unregistered','runtime-translation-missing']);assert.equal(r.candidates[0].status,'possible-code-fragment');assert.equal(r.candidates[1].status,'needs-ui-review');assert.equal(r.candidates[2].status,'needs-ui-review');assert.equal(r.strictPassed,false);assert.equal(review({...report,candidates:[],uncataloguedPairs:[p]},runtime,{es:{Save:'Guardar'}}).strictPassed,true);assert.equal(review({...report,candidates:[],uncataloguedPairs:[p],errors:[{}]},runtime,{es:{Save:'Guardar'}}).strictPassed,false);console.log('7 review assertions passed');
const exact={file:'assets/app.mjs',line:10,kind:'markup',text:'已核实'};
const reviewed=[{...exact,reason:'verified'}];
assert.equal(review({...report,candidates:[exact],uncataloguedPairs:[p]},runtime,{es:{Save:'Guardar'}},reviewed).strictPassed,true);
assert.equal(review({...report,candidates:[{...exact,line:11}],uncataloguedPairs:[p]},runtime,{es:{Save:'Guardar'}},reviewed).strictPassed,false);
assert.equal(review({...report,candidates:[{...exact,text:'新文字'}],uncataloguedPairs:[p]},runtime,{es:{Save:'Guardar'}},reviewed).strictPassed,false);
