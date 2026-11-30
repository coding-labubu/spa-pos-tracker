import {readLocks,writeLocks} from './resource-lock.mjs';
// Compatibility pilot: record writes, root revision retained for capacity and legacy safety.
export async function commitModule({run,target,receipt,operationId,kind,changes,ids,expectedRevision,equal,timestamp,authorized,validateAppointment,lockRef}){
 if(!['employee','appointment'].includes(kind)||!changes.length||changes.length>440||new Set(ids).size!==ids.length)throw Error('Invalid module transaction');
 return run(async tx=>{
  if(!authorized())throw Error('Session changed');
  const [root,prior]=await Promise.all([tx.get(target),tx.get(receipt)]);
  if(prior.exists()){const p=prior.data();if(p.id!==operationId||p.kind!==kind)throw Error('Receipt mismatch');return p.revision;}
  if(!root.exists())throw Error('Ledger missing');const d=root.data();
  // Only existing contact-only edits may rebase across unrelated ledger changes.
  const contactFields=new Set(['address','emergency']);
  const contactOnly=kind==='employee'&&Array.isArray(d.employeeIds)&&changes.every(c=>{
   if(c.ref.parent?.id!=='employeePrivate'||!c.before||!c.after||c.before.id!==c.after.id||c.ref.id!==c.before.id||!d.employeeIds.includes(c.ref.id))return false;
   return [...new Set([...Object.keys(c.before),...Object.keys(c.after)])].every(k=>equal(c.before[k],c.after[k])||contactFields.has(k));
  });
  if(d.paymentPending||d.employeeSchema!==1||d.operationalSchema!==1||(!contactOnly&&Number(d.ledgerRevision||0)!==expectedRevision))throw Error('Ledger changed; reload before saving');
  const docs=await Promise.all(changes.map(c=>tx.get(c.ref)));
  for(let i=0;i<changes.length;i++)if(!equal(docs[i].exists()?docs[i].data():undefined,changes[i].before))throw Error('Record conflict');
  if(kind==='appointment'){if(typeof validateAppointment!=='function')throw Error('Appointment validator missing');validateAppointment();}
  const locks=kind==='appointment'?await readLocks(tx,changes,lockRef):[];
  if(changes.length+locks.length+2>500)throw Error('Transaction too large');
  if(!authorized())throw Error('Session changed');
  writeLocks(tx,locks,timestamp);
  for(const c of changes)c.after===undefined?tx.delete(c.ref):tx.set(c.ref,c.after);
  const revision=Number(d.ledgerRevision||0)+1;
  tx.update(target,{...(contactOnly?{}:kind==='employee'?{employeeIds:ids}:{'operationalIds.appointments':ids}),ledgerRevision:revision,updatedAt:timestamp(),auditLogs:[{time:new Date().toISOString(),role:'boss',action:kind+' transaction',detail:operationId},...(d.auditLogs||[])].slice(0,300)});
  tx.set(receipt,{id:operationId,kind,revision,committedAt:timestamp()});return revision;
 });
}
