import assert from 'node:assert/strict';
import fs from 'node:fs';
import {displayPair} from '../assets/i18n.mjs';
const app=fs.readFileSync(new URL('../assets/app.mjs',import.meta.url),'utf8');
for(const [z,e] of [['权限管理中心','Permissions Center'],['角色默认','Role defaults'],['员工单独设置','Individual employee'],['发送至 Square Terminal','Send to Square Terminal'],['生日模板','Birthday message'],['生成任务','Generate tasks']]){assert.ok(app.includes(`uiText("${z}","${e}")`));assert.equal(displayPair(z,e,'en'),e);}
for(const v of ['role','employee','off','fixed','percent'])assert.ok(app.includes(`value="${v}"`));
assert.ok(app.includes('new Option(e.name,e.id)'));
assert.ok(app.includes('birthdayText:el(\'careBT\').value'));
assert.ok(app.includes('new Option(permissionLabel(roleLabels[r]),r)'));
console.log('20 advanced localization assertions passed');
