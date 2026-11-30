// Synchronous validation inside existing ledger transaction.
export function validateReservations({appointments,changed,resources,timers,capacity}) {
 const active=a=>a.status==='已预约';
 const minute=t=>{if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(t))throw Error('Invalid appointment time');const [h,m]=t.split(':').map(Number);return h*60+m;};
 const duration=a=>{const n=Number(a.duration);if(!Number.isInteger(n)||n<15||n>720)throw Error('Invalid appointment duration');return n;};
 const overlap=(a,b)=>a.start<b.end&&b.start<a.end;
 const room=id=>resources.find(r=>r.id===id);
 for(const a of changed.filter(active)){
  const start=minute(a.time),end=start+duration(a);
  if(start%15||end>1440||!Number.isInteger(Number(a.clientCount))||Number(a.clientCount)<1||Number(a.clientCount)>30)throw Error('Invalid appointment interval or capacity');
  const err=capacity(a);if(err)throw Error(err);
  for(const b of appointments.filter(b=>b.id!==a.id&&active(b)&&b.date===a.date&&a.staffId&&b.staffId===a.staffId))if(start<minute(b.time)+duration(b)&&end>minute(b.time))throw Error('Staff reservation conflict');
  const plan=a.resourcePlan||[];
  const others=[...appointments.filter(b=>b.id!==a.id&&active(b)).flatMap(b=>b.resourcePlan||[]),...timers.flatMap(t=>(t.resourcePlan||[]).map(p=>({...p,end:Math.min(p.end,t.endTime)})))];
  for(let i=0;i<plan.length;i++){
   const p=plan[i],r=room(p.resourceId);if(!r||r.enabled===false||!Number.isFinite(p.start)||!Number.isFinite(p.end)||p.end<=p.start)throw Error('Invalid resource reservation');
   if([...others,...plan.slice(0,i)].some(q=>overlap(p,q)&&(p.resourceId===q.resourceId||(r.room==='couple'&&room(q.resourceId)?.room==='couple'&&(!p.group||p.group!==q.group)))))throw Error('Resource reservation conflict');
  }
 }
}
