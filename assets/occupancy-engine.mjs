// Shared occupancy checks for resolved ledger writes. Half-open epoch intervals.
export function validateOccupancy({changes,appointments,timers,resources,epoch,now}) {
 const rooms=new Map(resources.map(r=>[r.id,r]));
 const rows=[];
 function add(record,kind,changed){
  if(!record||(kind==='appointment'&&record.status!=='已预约'))return;
  const start=kind==='appointment'?epoch(record.date,record.time):record.startTime;
  const end=kind==='appointment'?start+Number(record.duration||60)*60000:record.endTime;
  if(kind==='timer'&&end<=now)return;
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start){if(changed)throw Error('Invalid occupancy interval');return;}
  const plan=record.resourcePlan;
  if(changed&&kind==='timer'&&!Array.isArray(plan))throw Error('Missing timer resource plan');
  const staff=kind==='appointment'&&record.guestArrangements?.length
   ? record.guestArrangements.map(guest=>({id:guest.staffId,start,end:start+Number(guest.duration)*60000}))
   : [{id:record.staffId,start:Math.max(start,Number(record.staffAssignedAt)||start),end}];
  rows.push({record,kind,changed,start,end,staff,plan:Array.isArray(plan)?plan:[]});
 }
 const keys=new Set(changes.map(c=>c.kind+':'+c.id));
 for(const a of appointments)if(!keys.has('appointment:'+a.id))add(a,'appointment',false);
 for(const t of timers)if(!keys.has('timer:'+t.id))add(t,'timer',false);
 for(const c of changes)add(c.after,c.kind,true);
 const overlap=(a,b)=>a.start<b.end&&b.start<a.end;
 for(const a of rows.filter(x=>x.changed)){
  for(const p of a.plan)if(!rooms.has(p.resourceId)||rooms.get(p.resourceId).enabled===false||!Number.isFinite(p.start)||!Number.isFinite(p.end)||p.end<=p.start)throw Error('Invalid resource occupancy');
  for(const b of rows){if(a===b)continue;
   if(a.staff.some(staff=>staff.id&&b.staff.some(other=>staff.id===other.id&&overlap(staff,other))))throw Error('Staff occupancy conflict');
   for(const p of a.plan)for(const q of b.plan){const pe={start:p.start,end:Math.min(p.end,a.end)},qe={start:q.start,end:Math.min(q.end,b.end)};if(pe.end<=pe.start||qe.end<=qe.start)continue;
    if(overlap(pe,qe)&&(p.resourceId===q.resourceId||(rooms.get(p.resourceId)?.room==='couple'&&rooms.get(q.resourceId)?.room==='couple'&&(!p.group||p.group!==q.group))))throw Error('Resource occupancy conflict');
   }
  }
 }
}
export function occupancyKeys(changes,dayAt){const keys=new Set();for(const c of changes)for(const r of [c.before,c.after]){if(!r)continue;const days=new Set();if(c.kind==='appointment')days.add(r.date);else {if(!Number.isFinite(r.startTime)||!Number.isFinite(r.endTime)||r.endTime<=r.startTime)throw Error('Invalid timer interval');if(r.endTime-r.startTime>7*86400000)throw Error('Timer interval too long');for(let t=r.startTime;t<r.endTime;t+=3600000)days.add(dayAt(t));days.add(dayAt(r.endTime-1));}for(const day of days){if(!/^\d{4}-\d{2}-\d{2}$/.test(day))throw Error('Invalid occupancy date');keys.add('date_'+day);if(r.staffId)keys.add('staff_'+day+'_'+encodeURIComponent(r.staffId));for(const p of r.resourcePlan||[])keys.add('resource_'+day+'_'+encodeURIComponent(p.resourceId));}}if(keys.size>100||[...keys].some(k=>k.length>1400))throw Error('Too many occupancy markers');return [...keys].sort();}
export async function readOccupancyMarkers(tx,keys,ref){return Promise.all(keys.map(async key=>{const r=ref(key),s=await tx.get(r),n=s.exists()?s.data().revision:0;if(!Number.isSafeInteger(n)||n<0||n>=Number.MAX_SAFE_INTEGER)throw Error('Invalid occupancy revision');return {ref:r,key,revision:n+1};}));}
