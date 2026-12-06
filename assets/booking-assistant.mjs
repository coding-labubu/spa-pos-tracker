// Structured scheduling API. A future voice parser can provide the same request.
export function normalizeBookingRequest(input) {
  const guests = Number(input.guests);
  const duration = Number(input.duration);
  const time = String(input.time || '');
  const date = String(input.date || '');
  const staffIds = Array.isArray(input.staffIds) ? [...input.staffIds] : [];
  if (!Number.isInteger(guests) || guests<1 || guests>30
      || !Number.isInteger(duration) || duration<15 || duration>720
      || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
      || !/^\d{4}-\d{2}-\d{2}$/.test(date)
      || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date
      || !input.serviceId || staffIds.length>guests || new Set(staffIds).size!==staffIds.length) return null;
  const [hours,minutes] = time.split(':').map(Number);
  return {date,minute:hours*60+minutes,guests,duration,serviceId:input.serviceId,staffIds};
}

const changeDay = (day,delta) => {
  const result = new Date(day+'T12:00:00Z');
  result.setUTCDate(result.getUTCDate()+delta);
  return result.toISOString().slice(0,10);
};

export function suggestBookings(request,{check,open,close,today,horizon=7}) {
  const {date,minute,guests,duration,staffIds} = request;
  const candidate = (day,start,count=guests,names=staffIds) => ({
    date:day,minute:start,guests:count,duration,serviceId:request.serviceId,staffIds:names
  });
  const exact = check(candidate(date,minute));
  if (exact.ok) return {problem:null,options:[{kind:'exact',sessions:[exact]}]};
  if (exact.reason==='setup') return {problem:exact.reason,options:[]};
  const options = [];
  if (staffIds.length) {
    const retained = exact.availableRequests || [];
    let replacement = check(candidate(date,minute,guests,retained));
    if (!replacement.ok && retained.length) replacement = check(candidate(date,minute,guests,[]));
    if (replacement.ok) options.push({kind:'replace',sessions:[replacement]});
  }
  const starts = [];
  for (let start=Math.ceil(open/15)*15;start+duration<=close;start+=15) starts.push(start);
  starts.sort((a,b)=>Math.abs(a-minute)-Math.abs(b-minute)||a-b);
  const firstDay = date<today ? today : date;
  for (let offset=0;offset<=horizon;offset++) {
    const day = changeDay(firstDay,offset);
    const count = offset===0 && day===date ? 2 : 1;
    let found = 0;
    for (const start of starts) {
      if (day===date && start===minute) continue;
      const result = check(candidate(day,start));
      if (!result.ok) continue;
      options.push({kind:day===date?'sameDay':'otherDay',sessions:[result]});
      if (++found===count) break;
    }
    if (offset>0 && options.filter(option=>option.kind==='otherDay').length>=2) break;
  }
  if (guests>1 && date>=today && minute%15===0 && minute>=open && minute+duration<=close) {
    const partitions = [];
    for (let first=guests-1;first>=1;first--) {
      // Try either end of the named list first so a late therapist can move to wave two.
      const maxFirst = Math.min(first,staffIds.length);
      const minFirst = Math.max(0,staffIds.length-(guests-first));
      for (let namedCount=maxFirst;namedCount>=minFirst;namedCount--) {
        const nameOrders = namedCount>0 && namedCount<staffIds.length
          ? [staffIds,[...staffIds].reverse()] : [staffIds];
        for (const names of nameOrders) {
          const early = check(candidate(date,minute,first,names.slice(0,namedCount)));
          if (early.ok) partitions.push({early,secondNames:names.slice(namedCount)});
        }
      }
    }
    for (let start=minute+15;start<=minute+180 && start+duration<=close;start+=15) {
      let split;
      for (const {early,secondNames} of partitions) {
        const late = check(candidate(date,start,guests-early.guests,secondNames),[early]);
        if (late.ok) {split={kind:'split',sessions:[early,late]};break;}
      }
      if (split) {options.push(split);break;}
    }
  }
  return {problem:exact.reason,options};
}
