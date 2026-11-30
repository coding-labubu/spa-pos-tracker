// Shadow interval index. No database writes or cutover.
export function buildSlotIndex({appointments,timers,resources,epoch,now}) {
 const slots=[], blockers=[], known=new Map(resources.map(r=>[r.id,r]));
 const add=(kind,r)=>{
  if(kind==='appointment'&&r.status!=='已预约')return;
  const start=kind==='appointment'?epoch(r.date,r.time):r.startTime;
  const end=kind==='appointment'?start+Number(r.duration||60)*60000:r.endTime;
  const owner=kind+':'+r.id;
  if(!r.id||!Number.isFinite(start)||!Number.isFinite(end)||end<=start){blockers.push({owner,reason:'invalid interval'});return;}
  if(kind==='timer'&&end<=now){blockers.push({owner,reason:'expired timer'});return;}
  if(!r.staffId)blockers.push({owner,reason:'unassigned staff'});
  else slots.push({owner,key:'staff:'+r.staffId,start,end});
  if(!Array.isArray(r.resourcePlan)||!r.resourcePlan.length){blockers.push({owner,reason:'unresolved resource plan'});return;}
  for(const p of r.resourcePlan){
   const a=Math.max(start,p.start),b=Math.min(end,p.end);
   if(!known.has(p.resourceId)||known.get(p.resourceId).enabled===false||!Number.isFinite(a)||!Number.isFinite(b)||b<=a){blockers.push({owner,reason:'invalid resource phase'});continue;}
   slots.push({owner,key:'resource:'+p.resourceId,start:a,end:b});
   if(known.get(p.resourceId).room==='couple')slots.push({owner,key:'couple:shared',start:a,end:b,group:p.group||null});
  }
 };
 for(const r of appointments)add('appointment',r);
 for(const r of timers)add('timer',r);
 const groups=new Map(), conflicts=[];
 for(const s of slots){if(!groups.has(s.key))groups.set(s.key,[]);groups.get(s.key).push(s);}
 for(const [key,rows] of groups){
  rows.sort((a,b)=>a.start-b.start);
  for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length&&rows[j].start<rows[i].end;j++){
   const a=rows[i],b=rows[j];
   if(a.owner===b.owner)continue;
   if(key==='couple:shared'&&a.group&&a.group===b.group)continue;
   conflicts.push({key,owners:[a.owner,b.owner]});
  }
 }
 return {slots,blockers,conflicts,mode:'shadow',cutoverAllowed:false};
}
