const {test}=require('node:test');const assert=require('node:assert/strict');const {safetyRecipients}=require('../functions/safety-routing');
const base={ownerUid:'owner',requesterUid:'staff',portals:[{uid:'a',employeeId:'1',accessRole:'therapist'},{uid:'b',employeeId:'2',accessRole:'manager'},{uid:'c',employeeId:'3',accessRole:'therapist',portalDisabled:true},{uid:'d',employeeId:'4',accessRole:'accountant'}]};
test('level one selected contact',()=>assert.deepEqual(safetyRecipients({...base,level:1,selectedIds:['1']}),['owner','staff','a']));
test('level one fallback',()=>assert.deepEqual(safetyRecipients({...base,level:1,selectedIds:['3','4']}),['owner','staff','b']));
for(const level of [2,3])test('urgent '+level,()=>assert.deepEqual(safetyRecipients({...base,level,selectedIds:['1','3','4']}),['owner','staff','a','b']));
