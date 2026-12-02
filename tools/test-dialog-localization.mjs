import assert from 'node:assert/strict';
import fs from 'node:fs';
import {displayPair} from '../assets/i18n.mjs';
const app=fs.readFileSync(new URL('../assets/app.mjs',import.meta.url),'utf8');
const en=JSON.parse(fs.readFileSync(new URL('../assets/locales/en.json',import.meta.url)));
for(const [z,e] of [['历史礼卡补录（不计收入）','Record historical gift card (no revenue)'],['不保存，直接切换','Discard and switch'],['清除重签','Clear signature'],['确认并开钟','Confirm and start']]) {assert.ok(app.includes(`uiText("${z}","${e}")`));assert.equal(displayPair(z,e,'en'),e);}
for(const z of ['现金','银行卡'])assert.ok(app.includes(`<option value="${z}">`));
assert.ok(app.includes('value="money"'));assert.ok(app.includes('value="service"'));
assert.ok(app.includes('prompt(uiText("请输入原四位取消密码"'));
console.log('13 dialog localization assertions passed');
