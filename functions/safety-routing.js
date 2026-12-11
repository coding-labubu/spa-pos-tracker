'use strict';
function safetyRecipients({ownerUid,requesterUid,level,portals,selectedIds=[]}) {
 const active=portals.filter(p=>p.uid&&p.employeeId&&p.portalDisabled!==true&&['manager','receptionist','therapist'].includes(p.accessRole||'therapist'));
 const chosen=active.filter(p=>selectedIds.includes(String(p.employeeId)));
 const managers=active.filter(p=>['manager','receptionist'].includes(p.accessRole));
 return [...new Set([ownerUid,requesterUid,...(level===1&&chosen.length?chosen:[...chosen,...managers]).map(p=>p.uid)])].filter(Boolean);
}
module.exports={safetyRecipients};
