const locales = {
  zh: 'zh-CN',
  en: 'en-US',
  'zh-TW': 'zh-TW',
  es: 'es-US',
  vi: 'vi-VN',
  ja: 'ja-JP',
  ko: 'ko-KR',
  th: 'th-TH'
};

export function regionalLocale(language) {
  return Object.hasOwn(locales, language) ? locales[language] : locales.en;
}

function formatDateTime(value, timeZone, locale, hour12, fields) {
  if (value == null || value === '') return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const options = { timeZone, calendar: 'gregory', hour12, ...fields };
  try {
    return new Intl.DateTimeFormat(locale, options).format(date);
  } catch (error) {
    if (!(error instanceof RangeError) || timeZone === 'America/Los_Angeles') {
      throw error;
    }
    return new Intl.DateTimeFormat(locale, {
      ...options,
      timeZone: 'America/Los_Angeles'
    }).format(date);
  }
}

export function regionalTimestamp(value, timeZone, locale, hour12 = false) {
  return formatDateTime(value, timeZone, locale, hour12, {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

export function regionalClock(value, timeZone, locale, hour12 = false) {
  return formatDateTime(value, timeZone, locale, hour12, {
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function regionalMoney(value, locale, currency = 'USD') {
  if (value == null || value === '') return '';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '';

  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency
  }).format(amount);
}
