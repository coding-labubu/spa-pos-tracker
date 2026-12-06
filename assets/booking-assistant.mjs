// A voice parser can provide the same dated request and per-guest arrangements.
export function normalizeBookingRequest(input) {
  const time = String(input.time || ''), date = String(input.date || '');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !/^\d{4}-\d{2}-\d{2}$/.test(date)
      || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date
      || !Array.isArray(input.arrangements) || input.arrangements.length<1 || input.arrangements.length>30) return null;

  const arrangements = input.arrangements.map((guest,index)=>({
    index,genderPreference:guest.genderPreference==='*' ? '' : String(guest.genderPreference || ''),
    serviceId:String(guest.serviceId || ''),duration:Number(guest.duration),staffId:String(guest.staffId || '')
  }));
  if (arrangements.some(guest=>!['','male','female'].includes(guest.genderPreference) || !guest.serviceId || !Number.isInteger(guest.duration) || guest.duration<15 || guest.duration>720)) return null;
  const [hours,minutes] = time.split(':').map(Number);
  const maxWait = input.maxWait==null ? 180 : Number(input.maxWait);
  if (!Number.isInteger(maxWait) || maxWait<0 || maxWait>180) return null;
  return {date,minute:hours*60+minutes,arrangements,maxWait};
}

const changeDay = (day,delta) => {
  const result = new Date(day+'T12:00:00Z');
  result.setUTCDate(result.getUTCDate()+delta);
  return result.toISOString().slice(0,10);
};

export function suggestBookings(request,{check,open,close,today,horizon=7}) {
  const {date,minute,arrangements,maxWait=180} = request;
  const candidate = (day,start,guests=arrangements) => ({date:day,minute:start,arrangements:guests});
  const exact = check(candidate(date,minute));
  if (exact.ok) return {problem:null,options:[{kind:'exact',sessions:[exact]}]};
  if (exact.reason==='setup') return {problem:exact.reason,options:[]};
  const options = [];
  if (arrangements.some(guest=>guest.staffId)) {
    const retained = new Set(exact.availableRequests || []);
    let replacement = check(candidate(date,minute,arrangements.map(guest=>retained.has(guest.index)?guest:{...guest,staffId:''})));
    if (!replacement.ok && retained.size) {
      replacement = check(candidate(date,minute,arrangements.map(guest=>({...guest,staffId:''}))));
    }
    if (replacement.ok) options.push({kind:'replace',sessions:[replacement]});
  }
  const longest = Math.max(...arrangements.map(guest=>guest.duration));
  const starts = [];
  for (let start=Math.ceil(open/15)*15;start+longest<=close;start+=15) starts.push(start);
  starts.sort((a,b)=>Math.abs(a-minute)-Math.abs(b-minute)||a-b);
  const firstDay = date<today ? today : date;
  for (let offset=0;offset<=horizon;offset++) {
    const day = changeDay(firstDay,offset);
    const limit = offset===0 && day===date ? 2 : 1;
    let found = 0;
    for (const start of starts) {
      if (day===date && start===minute) continue;
      const result = check(candidate(day,start));
      if (!result.ok) continue;
      options.push({kind:day===date?'sameDay':'otherDay',sessions:[result]});
      if (++found===limit) break;
    }
    if (offset>0 && options.filter(option=>option.kind==='otherDay').length>=2) break;
  }
  if (arrangements.length>1 && date>=today && minute%15===0 && minute>=open) {
    const partitions = [], seen = new Set();
    const namedFirst = [...arrangements].sort((a,b)=>Number(!!b.staffId)-Number(!!a.staffId));
    const shortFirst = [...arrangements].sort((a,b)=>a.duration-b.duration);
    for (let count=arrangements.length-1;count>=1;count--) {
      for (const order of [arrangements,[...arrangements].reverse(),namedFirst,[...namedFirst].reverse(),shortFirst]) {
        const first = order.slice(0,count), key = first.map(guest=>guest.index).sort((a,b)=>a-b).join(',');
        if (seen.has(key)) continue;
        seen.add(key);
        const early = check(candidate(date,minute,first));
        if (early.ok) partitions.push({early,second:order.slice(count)});
      }
    }
    for (let start=minute+15;start<=minute+maxWait && start<close;start+=15) {
      let split;
      for (const {early,second} of partitions) {
        const late = check(candidate(date,start,second),[early]);
        if (late.ok) {split={kind:'split',sessions:[early,late]};break;}
      }
      if (split) {options.push(split);break;}
    }
  }
  return {problem:exact.reason,options};
}

function inspectBookingOption(option,check) {
  const confirmed = [], changes = [];
  for (const wave of option.sessions) {
    const current = check(wave,confirmed);
    if (!current.ok) {
      const affected = current.guestIndexes?.length ? current.guestIndexes : [null];
      changes.push(...affected.map(index=>({wave,index,reason:current.reason})));
      break;
    }
    if (current.planKey!==wave.planKey) {
      const resources = (plan,person)=>plan.filter(segment=>segment.person===person)
        .map(({resourceId,start,end})=>[resourceId,start,end]);
      const guests = wave.booking.guestArrangements;
      const changed = guests.filter((guest,person)=>guest.staffId!==current.booking.guestArrangements[person].staffId
        || JSON.stringify(resources(wave.plan,person))!==JSON.stringify(resources(current.plan,person)));
      changes.push(...(changed.length ? changed.map(guest=>({wave,index:guest.index})) : [{wave}]));
    }
    confirmed.push(current);
  }
  return {confirmed,changes};
}

export function recheckBookingOption(option,check) {
  const {confirmed,changes} = inspectBookingOption(option,check);
  return changes.length ? null : confirmed;
}

export function bookingOptionChanges(option,check) {
  return inspectBookingOption(option,check).changes;
}

// Convert every confirmed wave into ordinary appointment records before one commit.
export function assistantBookingRows(waves,{id,contact,phone}) {
  const party = waves.length>1 ? id() : '';
  return waves.map((wave,index)=>{
    const appointmentId = id();
    const guests = wave.booking.guestArrangements;
    const plan = wave.plan.map(segment=>({...segment,group:appointmentId}));
    const arrangements = guests.map((guest,person)=>({
      staffId:guest.staffId,staffName:guest.staffName,requestedStaffId:guest.requestedStaffId,
      duration:guest.duration,serviceId:guest.serviceId,serviceName:guest.serviceName,genderPreference:guest.genderPreference || '',
      resourcePreferred:plan.find(segment=>segment.person===person)?.resourceId || ''
    }));
    const first = arrangements[0], group = arrangements.length>1;
    return {...first,id:appointmentId,date:wave.date,time:wave.booking.time,duration:wave.duration,
      custName:contact,custPhone:phone,memberId:'',note:'',showNoteOnBlock:true,status:'已预约',
      clientCount:arrangements.length,staffId:group?'':first.staffId,staffName:group?'待分配':first.staffName,
      requestedStaffId:group?'':first.requestedStaffId,
      serviceName:[...new Set(arrangements.map(guest=>guest.serviceName))].join(' · '),
      resourcePreferences:arrangements.map(guest=>guest.resourcePreferred),resourcePlan:plan,guestArrangements:group?arrangements:[],
      ...(party ? {bookingPartyId:party,bookingWave:index+1,bookingWaveCount:waves.length} : {})};
  });
}
