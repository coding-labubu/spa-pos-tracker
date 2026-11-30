import {occupancyKeys,validateOccupancy} from './occupancy-engine.mjs';
// Revision markers are historical counters, never leases. Never delete them.
export function inspectOccupancy({appointments,timers,resources,epoch,dayAt,now}) {
 const issues=[], keys=new Set(), changes=[];
 for(const [kind,rows] of [['appointment',appointments],['timer',timers]]) for(const r of rows){
  if(kind==='appointment'&&r.status!=='已预约')continue;
  if(kind==='timer'&&Number.isFinite(r.endTime)&&r.endTime<=now){issues.push({kind,id:r.id,reason:'expired-active-session'});continue;}
  const c={kind,id:r.id,after:r};
  try{const start=kind==='appointment'?epoch(r.date,r.time):r.startTime;const end=kind==='appointment'?start+Number(r.duration||60)*60000:r.endTime;if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)throw Error('Invalid interval');for(const k of occupancyKeys([c],dayAt))keys.add(k);changes.push(c);}catch(e){issues.push({kind,id:r.id,reason:e.message});}
 }
 for(const c of changes){try{validateOccupancy({changes:[c],appointments,timers,resources,epoch,now});}catch(e){issues.push({kind:c.kind,id:c.id,reason:e.message});}}
 return {keys:[...keys].sort(),issues};
}
export function markerStatus(key,data){return data===undefined?'missing':data.id===key&&Number.isSafeInteger(data.revision)&&data.revision>0?'valid':'invalid';}
