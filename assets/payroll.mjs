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
