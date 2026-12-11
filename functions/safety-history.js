const {isRequester,safetyStatus}=require('./safety-response');
function millis(v){const n=typeof v==='number'?v:v?.toMillis?.();return Number.isFinite(n)&&n>0?n:null;}
function ownHistoryRow(a,uid,employeeId){if(!isRequester(a,uid)||String(a.refId)!==String(employeeId))return null;return {id:a.id,level:[1,2,3].includes(a.level)?a.level:null,createdAt:millis(a.createdAt),acknowledgedAt:millis(a.acknowledgedAt),assignedAt:millis(a.assignedAt),resolvedAt:millis(a.resolvedAt),...safetyStatus(a)};}
module.exports={ownHistoryRow};
