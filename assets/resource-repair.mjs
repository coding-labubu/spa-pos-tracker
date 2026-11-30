// Additive initialization only. Existing counters are never reset or deleted.
export async function initializeMarkers({run,target,baseline,keys,ref,equal,authorized,timestamp}) {
 if(!Array.isArray(keys)||keys.length>100||new Set(keys).size!==keys.length||keys.some(k=>typeof k!=='string'||! /^(date|staff|resource)_\d{4}-\d{2}-\d{2}(?:_.+)?$/.test(k)||k.includes('/')||k.length>1400))throw Error('Invalid repair batch');
 return run(async tx=>{
  if(!authorized())throw Error('Session changed');
  const root=await tx.get(target);
  if(!root.exists()||!equal(root.data(),baseline)||root.data().paymentPending)throw Error('Ledger changed; scan again');
  const rows=await Promise.all(keys.map(async key=>{const r=ref(key);return {key,r,s:await tx.get(r)};}));
  if(!authorized())throw Error('Session changed');
  for(const {key,s} of rows)if(s.exists()&&(s.data().id!==key||!Number.isSafeInteger(s.data().revision)||s.data().revision<1))throw Error('Invalid existing marker: '+key);
  let created=0;for(const {key,r,s} of rows)if(!s.exists()){tx.set(r,{id:key,revision:1,updatedAt:timestamp()});created++;}
  return {created,existing:rows.length-created};
 });
}
