const test=require('node:test');const assert=require('node:assert/strict');const {isRequester,safetyStatus,escalationDelay}=require('../functions/safety-response');
test('requester cannot act as responder',()=>{assert.equal(isRequester({type:'staff_help',requesterUid:'a'},'a'),true);assert.equal(isRequester({type:'staff_help',requesterUid:'a'},'b'),false)});
test('provider acceptance is not human confirmation',()=>{assert.deepEqual(safetyStatus({pushSentDeviceIds:['x']}),{recorded:true,providerAccepted:true,acknowledged:false,assignedToName:null,resolved:false})});
test('self acknowledgement not counted',()=>assert.equal(safetyStatus({requesterUid:'a',acknowledgedByUid:'a'}).acknowledged,false));
test('human acknowledgement and resolution',()=>{const s=safetyStatus({requesterUid:'a',acknowledgedByUid:'b',assignedToUid:'b',assignedToName:'Amy',status:'resolved'});assert.equal(s.acknowledged,true);assert.equal(s.assignedToName,'Amy');assert.equal(s.resolved,true)});
test('escalation thresholds',()=>{assert.deepEqual([1,2,3].map(level=>escalationDelay({type:'staff_help',level},10)),[5,2,1]);assert.equal(escalationDelay({type:'payment_pending'},10),10)});
