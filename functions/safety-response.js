function isRequester(alert,uid){return alert.type==='staff_help'&&alert.requesterUid===uid;}
function safetyStatus(alert){return {recorded:true,providerAccepted:!!(alert.pushSentDeviceIds?.length||alert.escalationSentDeviceIds?.length),acknowledged:!!alert.acknowledgedByUid&&alert.acknowledgedByUid!==alert.requesterUid,assignedToName:alert.assignedToUid!==alert.requesterUid?alert.assignedToName||null:null,resolved:alert.status==='resolved'};}
function escalationDelay(alert,defaultMinutes){return alert.type==='staff_help'?({1:5,2:2,3:1}[alert.level]||5):defaultMinutes;}
module.exports={isRequester,safetyStatus,escalationDelay};
