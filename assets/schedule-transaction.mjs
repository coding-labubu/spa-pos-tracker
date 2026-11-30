// Compatibility transaction: retain root revision and manifests for legacy readers.
export async function commitSchedule({run,target,receipt,operationId,refs,dayRefs,ids,days,before,beforeDispatch,expected,dispatch,detail,equal,timestamp,authorized}) {
  if(refs.length!==ids.length||dayRefs.length!==days.length||new Set(ids).size!==ids.length||new Set(days).size!==days.length||refs.length+dayRefs.length+2>450) throw Error('Invalid schedule transaction size');
  return run(async tx=>{
    if(!authorized()) throw Error('Session changed');
    const [root,prior]=await Promise.all([tx.get(target),tx.get(receipt)]);
    if(prior.exists()) {const r=prior.data();if(r.id!==operationId||r.kind!=='schedule'||!Number.isSafeInteger(r.revision))throw Error('Receipt mismatch');return r.revision;}
    if(!root.exists())throw Error('Ledger missing');
    const d=root.data();
    if(d.paymentPending||d.employeeSchema!==1||d.operationalSchema!==1)throw Error('Payment pending or schema not ready');
    const rows=await Promise.all([...refs,...dayRefs].map(ref=>tx.get(ref)));
    for(let i=0;i<ids.length;i++){const id=ids[i],old=before.find(e=>e.id===id);if(!old||!rows[i].exists()||!d.employeeIds.includes(id)||!expected.has(id)||!equal(rows[i].data().schedule??{},old.schedule??{}))throw Error('Schedule conflict: '+id);}
    for(let i=0;i<days.length;i++){const row=rows[ids.length+i];if(!row.exists()||!equal(row.data().record,beforeDispatch[days[i]]))throw Error('Dispatch conflict: '+days[i]);}
    if(!authorized())throw Error('Session changed');
    refs.forEach((ref,i)=>tx.update(ref,{schedule:expected.get(ids[i])}));
    dayRefs.forEach((ref,i)=>tx.update(ref,{record:dispatch[days[i]]}));
    const revision=Number(d.ledgerRevision||0)+1;
    tx.update(target,{ledgerRevision:revision,updatedAt:timestamp(),auditLogs:[{time:new Date().toISOString(),role:'boss',action:'员工排班',detail},...(d.auditLogs||[])].slice(0,300)});
    tx.set(receipt,{id:operationId,kind:'schedule',revision,committedAt:timestamp()});
    return revision;
  });
}
