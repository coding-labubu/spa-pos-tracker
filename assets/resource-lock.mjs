// Compatibility pilot: transaction-scoped revision markers, not occupancy leases.
export function lockKeys(changes){
 const keys=new Set();
 for(const c of changes)for(const row of [c.before,c.after]){
  if(!row)continue;const a=row.record;
  if(!a||!/^\d{4}-\d{2}-\d{2}$/.test(a.date))throw Error('Invalid appointment date');
  keys.add('date_'+a.date);
  for(const p of a.resourcePlan||[]){if(typeof p.resourceId!=='string'||!p.resourceId)throw Error('Invalid resource ID');keys.add('resource_'+a.date+'_'+encodeURIComponent(p.resourceId));}
  if(a.staffId)keys.add('staff_'+a.date+'_'+encodeURIComponent(a.staffId));
 }
 if([...keys].some(k=>k.length>1400)||keys.size>100)throw Error('Too many lock markers');
 return [...keys].sort();
}
export async function readLocks(tx,changes,ref){
 const keys=lockKeys(changes);return Promise.all(keys.map(async key=>{const r=ref(key),s=await tx.get(r),n=s.exists()?s.data().revision:0;if(!Number.isSafeInteger(n)||n<0||n>=Number.MAX_SAFE_INTEGER)throw Error('Invalid lock revision');return {ref:r,key,revision:n+1};}));
}
export function writeLocks(tx,locks,timestamp){for(const l of locks)tx.set(l.ref,{id:l.key,revision:l.revision,updatedAt:timestamp()});}
