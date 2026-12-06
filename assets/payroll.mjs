export const payrollFields = ['base','commission','bonus','cashTip','cardTip','otherTip','tax','room'];

export function payrollNet(amounts) {
  return amounts.base + amounts.commission + amounts.bonus + amounts.cashTip
    + amounts.cardTip + amounts.otherTip - amounts.tax - amounts.room;
}

export function payrollCents(value) {
  const number = Number(value);
  const cents = Math.round(number * 100);
  return Number.isFinite(number) && number >= 0 && cents <= 100000000 && Math.abs(number * 100 - cents) < 1e-6
    ? cents : null;
}

export function payrollOverlaps(statement, from, to) {
  return statement.status !== 'superseded' && statement.from <= to && statement.to >= from;
}

export function validPayrollSignature(image) {
  return typeof image === 'string' && image.length >= 64 && image.length <= 150000
    && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(image);
}

export function bookingRequestReward(rule, item) {
  if (!rule?.enabled || !item.timerId || !item.requestedStaffId || item.requestedStaffId !== item.servingStaffId) return null;
  const value = payrollCents(rule.value);
  if (!value || !['fixed','percent'].includes(rule.mode) || (rule.mode === 'percent' && value > 10000)) return null;
  const serviceCents = Math.max(0, Math.round(Number(item.finalPrice ?? item.price ?? 0) * 100));
  const cents = rule.mode === 'fixed' ? value : Math.round(serviceCents * value / 10000);
  return Number.isSafeInteger(cents) && cents > 0 ? {staffId:item.requestedStaffId,cents} : null;
}

export function bookingRequestRewardRows(orders, staffId, from, to) {
  return orders.filter(order => order.bookingRequestReward?.staffId === staffId && order.date >= from && order.date <= to)
    .filter(order => Number.isSafeInteger(order.bookingRequestReward.cents) && order.bookingRequestReward.cents > 0)
    .map(order => ({id:order.id,date:order.date,service:order.bookingRequestReward.service,cents:order.bookingRequestReward.cents}))
    .sort((a,b)=>a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

export function bookingRequestRewardTotal(rows) {
  return (rows || []).reduce((total,row)=>total+row.cents,0);
}
