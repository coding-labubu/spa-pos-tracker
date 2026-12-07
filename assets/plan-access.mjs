export const staffLimits = Object.freeze({free:1,business:8,premium:25});
const rank = Object.freeze({free:0,business:1,premium:2});

export function effectivePlan(billing) {
  if (!['active','trialing'].includes(billing?.status)) return 'free';
  return billing.plan==='business' || billing.plan==='premium' ? billing.plan : 'free';
}

export function planAllows(plan,required) {
  return Object.hasOwn(rank,required) && (rank[plan] ?? 0)>=rank[required];
}

export function employeeExpansionAllowed(before,after,plan) {
  const active = employees=>employees.filter(employee=>!employee.archived).length;
  const count = active(after);
  return count<=active(before) || count<=(staffLimits[plan] ?? staffLimits.free);
}

export function timerExpansionAllowed(records,changes,now,plan) {
  if (planAllows(plan,'business')) return true;
  const active = timers=>timers.filter(timer=>timer.endTime>now).length;
  const updated = new Map(records.map(timer=>[timer.id,timer]));
  for (const {id,after} of changes) {
    if (after) updated.set(id,after);
    else updated.delete(id);
  }
  const before = active(records), after = active([...updated.values()]);
  return after<=1 || after<=before;
}
