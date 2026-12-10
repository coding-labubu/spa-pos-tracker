const DEFAULT_STORE_TIME_ZONE = "America/Los_Angeles";

function resolveStoreTimeZone(value) {
  const candidate = typeof value === "string" ? value.trim() : "";
  if (!candidate) return DEFAULT_STORE_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate }).format(0);
    return candidate;
  } catch {
    return DEFAULT_STORE_TIME_ZONE;
  }
}

function storeClock(now = new Date(), timeZone = DEFAULT_STORE_TIME_ZONE) {
  const zone = resolveStoreTimeZone(timeZone);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
      hourCycle: "h23"
    }).formatToParts(now).map(part => [part.type, part.value])
  );
  return {
    timeZone: zone,
    date: `${parts.year}-${parts.month}-${parts.day}`,
    localDateTime: `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`
  };
}

module.exports = { DEFAULT_STORE_TIME_ZONE, resolveStoreTimeZone, storeClock };
