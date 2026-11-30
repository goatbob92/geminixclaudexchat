/**
 * Chalk Expression & Notebook Engine
 * Pure ES module (browser + Node compatible) for evaluating mixed prose,
 * variables, units, currencies, data sizes, CSS units, percentages, and timezones.
 */

// Base currency rates relative to 1 USD (updated offline baseline)
export const CURRENCY_RATES = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  JPY: 154.5,
  CAD: 1.40,
  AUD: 1.54,
  CHF: 0.88,
  CNY: 7.24,
  INR: 84.4,
  KRW: 1395,
  SGD: 1.34,
  HKD: 7.78,
  MXN: 20.3,
  BRL: 5.95,
  SEK: 10.9,
  NOK: 11.0,
  BTC: 0.0000105,
  ETH: 0.00028,
};

export const CURRENCY_SYMBOLS = {
  $: 'USD',
  '€': 'EUR',
  '£': 'GBP',
  '¥': 'JPY',
  '₹': 'INR',
  '₩': 'KRW',
  '₿': 'BTC',
};

export const DISPLAY_SYMBOLS = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  INR: '₹',
  KRW: '₩',
  BTC: '₿',
};

// Canonical dimensions: money (USD), data (bytes), time (seconds), length (meters), mass (grams), css (px)
const UNIT_DEFS = {
  // Data (SI decimal + IEC binary)
  byte: { dims: { data: 1 }, factor: 1, label: 'B' },
  bytes: { dims: { data: 1 }, factor: 1, label: 'B' },
  bit: { dims: { data: 1 }, factor: 0.125, label: 'bit' },
  bits: { dims: { data: 1 }, factor: 0.125, label: 'bits' },
  kb: { dims: { data: 1 }, factor: 1e3, label: 'KB' },
  mb: { dims: { data: 1 }, factor: 1e6, label: 'MB' },
  gb: { dims: { data: 1 }, factor: 1e9, label: 'GB' },
  tb: { dims: { data: 1 }, factor: 1e12, label: 'TB' },
  pb: { dims: { data: 1 }, factor: 1e15, label: 'PB' },
  kib: { dims: { data: 1 }, factor: 1024, label: 'KiB' },
  mib: { dims: { data: 1 }, factor: 1024 ** 2, label: 'MiB' },
  gib: { dims: { data: 1 }, factor: 1024 ** 3, label: 'GiB' },
  tib: { dims: { data: 1 }, factor: 1024 ** 4, label: 'TiB' },

  // Bandwidth (data / time)
  bps: { dims: { data: 1, time: -1 }, factor: 0.125, label: 'bps' },
  kbps: { dims: { data: 1, time: -1 }, factor: 125, label: 'kbps' },
  mbps: { dims: { data: 1, time: -1 }, factor: 125e3, label: 'Mbps' },
  gbps: { dims: { data: 1, time: -1 }, factor: 125e6, label: 'Gbps' },
  'b/s': { dims: { data: 1, time: -1 }, factor: 1, label: 'B/s' },
  'kb/s': { dims: { data: 1, time: -1 }, factor: 1e3, label: 'KB/s' },
  'mb/s': { dims: { data: 1, time: -1 }, factor: 1e6, label: 'MB/s' },
  'gb/s': { dims: { data: 1, time: -1 }, factor: 1e9, label: 'GB/s' },
  'tb/s': { dims: { data: 1, time: -1 }, factor: 1e12, label: 'TB/s' },

  // Time / Duration
  ms: { dims: { time: 1 }, factor: 0.001, label: 'ms' },
  s: { dims: { time: 1 }, factor: 1, label: 's' },
  sec: { dims: { time: 1 }, factor: 1, label: 's' },
  secs: { dims: { time: 1 }, factor: 1, label: 's' },
  second: { dims: { time: 1 }, factor: 1, label: 's' },
  seconds: { dims: { time: 1 }, factor: 1, label: 's' },
  min: { dims: { time: 1 }, factor: 60, label: 'min' },
  mins: { dims: { time: 1 }, factor: 60, label: 'min' },
  minute: { dims: { time: 1 }, factor: 60, label: 'min' },
  minutes: { dims: { time: 1 }, factor: 60, label: 'min' },
  h: { dims: { time: 1 }, factor: 3600, label: 'h' },
  hr: { dims: { time: 1 }, factor: 3600, label: 'hr' },
  hrs: { dims: { time: 1 }, factor: 3600, label: 'hr' },
  hour: { dims: { time: 1 }, factor: 3600, label: 'hr' },
  hours: { dims: { time: 1 }, factor: 3600, label: 'hr' },
  d: { dims: { time: 1 }, factor: 86400, label: 'd' },
  day: { dims: { time: 1 }, factor: 86400, label: 'days' },
  days: { dims: { time: 1 }, factor: 86400, label: 'days' },
  wk: { dims: { time: 1 }, factor: 604800, label: 'wk' },
  week: { dims: { time: 1 }, factor: 604800, label: 'weeks' },
  weeks: { dims: { time: 1 }, factor: 604800, label: 'weeks' },
  mo: { dims: { time: 1 }, factor: 2592000, label: 'mo' },
  month: { dims: { time: 1 }, factor: 2592000, label: 'mo' },
  months: { dims: { time: 1 }, factor: 2592000, label: 'mo' },
  yr: { dims: { time: 1 }, factor: 31536000, label: 'yr' },
  year: { dims: { time: 1 }, factor: 31536000, label: 'yr' },
  years: { dims: { time: 1 }, factor: 31536000, label: 'yr' },

  // Length
  mm: { dims: { length: 1 }, factor: 0.001, label: 'mm' },
  cm: { dims: { length: 1 }, factor: 0.01, label: 'cm' },
  m: { dims: { length: 1 }, factor: 1, label: 'm' },
  meter: { dims: { length: 1 }, factor: 1, label: 'm' },
  meters: { dims: { length: 1 }, factor: 1, label: 'm' },
  km: { dims: { length: 1 }, factor: 1000, label: 'km' },
  inch: { dims: { length: 1 }, factor: 0.0254, label: 'in' },
  inches: { dims: { length: 1 }, factor: 0.0254, label: 'in' },
  ft: { dims: { length: 1 }, factor: 0.3048, label: 'ft' },
  foot: { dims: { length: 1 }, factor: 0.3048, label: 'ft' },
  feet: { dims: { length: 1 }, factor: 0.3048, label: 'ft' },
  yd: { dims: { length: 1 }, factor: 0.9144, label: 'yd' },
  yard: { dims: { length: 1 }, factor: 0.9144, label: 'yd' },
  yards: { dims: { length: 1 }, factor: 0.9144, label: 'yd' },
  mi: { dims: { length: 1 }, factor: 1609.344, label: 'mi' },
  mile: { dims: { length: 1 }, factor: 1609.344, label: 'mi' },
  miles: { dims: { length: 1 }, factor: 1609.344, label: 'mi' },

  // Mass
  mg: { dims: { mass: 1 }, factor: 0.001, label: 'mg' },
  g: { dims: { mass: 1 }, factor: 1, label: 'g' },
  gram: { dims: { mass: 1 }, factor: 1, label: 'g' },
  grams: { dims: { mass: 1 }, factor: 1, label: 'g' },
  kg: { dims: { mass: 1 }, factor: 1000, label: 'kg' },
  oz: { dims: { mass: 1 }, factor: 28.349523125, label: 'oz' },
  lb: { dims: { mass: 1 }, factor: 453.59237, label: 'lb' },
  lbs: { dims: { mass: 1 }, factor: 453.59237, label: 'lbs' },

  // CSS (16px root default)
  px: { dims: { css: 1 }, factor: 1, label: 'px' },
  rem: { dims: { css: 1 }, factor: 16, label: 'rem' },
  em: { dims: { css: 1 }, factor: 16, label: 'em' },
  pt: { dims: { css: 1 }, factor: 96 / 72, label: 'pt' },
};

// Temperature units handled specially
const TEMP_UNITS = new Set(['c', 'f', 'k', 'celsius', 'fahrenheit', 'kelvin', '°c', '°f']);

export const TIMEZONE_ALIASES = {
  utc: 'UTC',
  gmt: 'UTC',
  pt: 'America/Los_Angeles',
  pst: 'America/Los_Angeles',
  pdt: 'America/Los_Angeles',
  sf: 'America/Los_Angeles',
  la: 'America/Los_Angeles',
  seattle: 'America/Los_Angeles',
  mt: 'America/Denver',
  mst: 'America/Denver',
  mdt: 'America/Denver',
  denver: 'America/Denver',
  ct: 'America/Chicago',
  cst: 'America/Chicago',
  cdt: 'America/Chicago',
  chicago: 'America/Chicago',
  austin: 'America/Chicago',
  et: 'America/New_York',
  est: 'America/New_York',
  edt: 'America/New_York',
  nyc: 'America/New_York',
  ny: 'America/New_York',
  toronto: 'America/Toronto',
  london: 'Europe/London',
  uk: 'Europe/London',
  bst: 'Europe/London',
  paris: 'Europe/Paris',
  berlin: 'Europe/Berlin',
  cet: 'Europe/Berlin',
  cest: 'Europe/Berlin',
  ist: 'Asia/Kolkata',
  india: 'Asia/Kolkata',
  bangalore: 'Asia/Kolkata',
  sgt: 'Asia/Singapore',
  singapore: 'Asia/Singapore',
  jst: 'Asia/Tokyo',
  tokyo: 'Asia/Tokyo',
  kst: 'Asia/Seoul',
  seoul: 'Asia/Seoul',
  aest: 'Australia/Sydney',
  sydney: 'Australia/Sydney',
  nz: 'Pacific/Auckland',
};

const TZ_LABELS = {
  'UTC': 'UTC',
  'America/Los_Angeles': 'PT',
  'America/Denver': 'MT',
  'America/Chicago': 'CT',
  'America/New_York': 'ET',
  'America/Toronto': 'ET',
  'Europe/London': 'London',
  'Europe/Paris': 'Paris',
  'Europe/Berlin': 'Berlin',
  'Asia/Kolkata': 'IST',
  'Asia/Singapore': 'SGT',
  'Asia/Tokyo': 'JST',
  'Asia/Seoul': 'KST',
  'Australia/Sydney': 'Sydney',
  'Pacific/Auckland': 'NZ',
};

function cleanDims(dims) {
  const out = {};
  for (const [k, v] of Object.entries(dims || {})) {
    if (v !== 0) out[k] = v;
  }
  return out;
}

function dimsEqual(a, b) {
  const ca = cleanDims(a);
  const cb = cleanDims(b);
  const keysA = Object.keys(ca);
  const keysB = Object.keys(cb);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k) => ca[k] === cb[k]);
}

function isDimensionless(dims) {
  return Object.keys(cleanDims(dims)).length === 0;
}

function makeQuantity(value, dims = {}, displayUnit = null, meta = {}) {
  return {
    kind: 'quantity',
    value,
    dims: cleanDims(dims),
    displayUnit,
    meta,
  };
}

function makeEpoch(epochMs, unit = 's') {
  const isMs = unit === 'ms';
  const stamp = isMs ? Math.trunc(epochMs) : Math.floor(epochMs / 1000);
  return {
    kind: 'epoch',
    value: stamp,
    epochMs,
    unit: isMs ? 'ms' : 's',
    formatted: String(stamp),
  };
}

function normalizeTempUnit(u) {
  const lower = u.toLowerCase().replace('°', '');
  if (lower === 'c' || lower === 'celsius') return 'C';
  if (lower === 'f' || lower === 'fahrenheit') return 'F';
  if (lower === 'k' || lower === 'kelvin') return 'K';
  return null;
}

function convertTemp(val, fromUnit, toUnit) {
  let kelvin;
  if (fromUnit === 'C') kelvin = val + 273.15;
  else if (fromUnit === 'F') kelvin = (val - 32) * (5 / 9) + 273.15;
  else kelvin = val;

  if (toUnit === 'C') return kelvin - 273.15;
  if (toUnit === 'F') return (kelvin - 273.15) * (9 / 5) + 32;
  return kelvin;
}

function getTimezoneOffsetMs(date, timeZone) {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = {};
  for (const part of dtf.formatToParts(date)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  const asUTC = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour === 24 ? 0 : parts.hour,
    parts.minute,
    parts.second
  );
  return asUTC - date.getTime();
}

function wallTimeToDate(year, month, day, hour, minute, timeZone) {
  const guessUTC = Date.UTC(year, month - 1, day, hour, minute, 0);
  const offset = getTimezoneOffsetMs(new Date(guessUTC), timeZone);
  return new Date(guessUTC - offset);
}

function getWallDateParts(nowDate, timeZone) {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = {};
  for (const part of dtf.formatToParts(nowDate)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  return parts;
}

export function formatTimeInZone(epochMs, timeZone, includeDate = false) {
  const d = new Date(epochMs);
  const str12 = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(d);
  const str24 = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(d);
  const label = TZ_LABELS[timeZone] || timeZone.split('/').pop().replace(/_/g, ' ');
  if (includeDate) {
    const dateStr = new Intl.DateTimeFormat('en-US', {
      timeZone,
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(d);
    return `${dateStr}, ${str12} ${label} (${str24})`;
  }
  return `${str12} ${label} (${str24})`;
}

export function formatNumber(n, decimals = null) {
  if (!Number.isFinite(n)) return 'NaN';
  if (Math.abs(n) < 1e-12) n = 0;

  if (decimals !== null) {
    return n.toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }

  const abs = Math.abs(n);
  if (abs >= 1e9 || (abs > 0 && abs < 1e-4)) {
    // Use compact precision for tiny rates like $0.000003 vs normal numbers
    if (abs < 1 && abs >= 1e-6) {
      return Number(n.toFixed(6)).toString();
    }
    return n.toLocaleString('en-US', { maximumSignificantDigits: 6 });
  }
  if (Number.isInteger(n)) {
    return n.toLocaleString('en-US');
  }
  // Up to 4 decimals cleanly stripped
  return Number(n.toFixed(4)).toLocaleString('en-US', {
    maximumFractionDigits: 4,
  });
}

export function formatValue(val) {
  if (!val) return '';
  if (val.kind === 'error') return val.message;
  if (val.kind === 'radix' || val.kind === 'epoch') return val.formatted;
  if (val.kind === 'time') {
    return formatTimeInZone(val.epochMs, val.timeZone, Boolean(val.includeDate));
  }
  if (val.kind === 'date') {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: val.timeZone || undefined,
    }).format(new Date(val.epochMs));
  }
  if (val.kind === 'percent') {
    const pct = val.value * 100;
    const prefix = val.meta?.signed && pct > 0 ? '+' : '';
    return `${prefix}${formatNumber(pct)}%`;
  }
  if (val.kind === 'temp') {
    return `${formatNumber(val.value)} °${val.unit}`;
  }
  if (val.kind === 'quantity') {
    // Currency formatting
    if (dimsEqual(val.dims, { money: 1 })) {
      const code = val.displayUnit && CURRENCY_RATES[val.displayUnit] ? val.displayUnit : 'USD';
      const converted = val.value * CURRENCY_RATES[code];
      const sym = DISPLAY_SYMBOLS[code];
      const abs = Math.abs(converted);
      const sign = converted < 0 ? '-' : '';
      let minDec = 2;
      let maxDec = 2;
      const hasSubCent = Math.abs(converted * 100 - Math.round(converted * 100)) > 1e-6;
      if (code === 'JPY' || code === 'KRW') {
        minDec = 0;
        maxDec = 0;
      } else if (code === 'BTC') {
        minDec = 2;
        maxDec = 6;
      } else if (abs > 0 && abs < 0.0001) {
        minDec = 2;
        maxDec = 8;
      } else if (abs > 0 && abs < 0.01) {
        minDec = 2;
        maxDec = 6;
      } else if (abs < 10 && hasSubCent) {
        minDec = 2;
        maxDec = 4;
      }
      const formattedNum = Math.abs(converted).toLocaleString('en-US', {
        minimumFractionDigits: minDec,
        maximumFractionDigits: maxDec,
      });
      return sym ? `${sign}${sym}${formattedNum}` : `${sign}${formattedNum} ${code}`;
    }

    // Compound rate formatting e.g. money / time -> $40.00/day
    if (val.dims.money === 1 && val.dims.time === -1 && val.displayUnit) {
      const m = val.displayUnit.match(/^([A-Z]{3})\/([a-zA-Z]+)$/);
      if (m && CURRENCY_RATES[m[1]] && UNIT_DEFS[m[2].toLowerCase()]) {
        const cur = m[1];
        const tUnit = UNIT_DEFS[m[2].toLowerCase()];
        const num = val.value * CURRENCY_RATES[cur] * tUnit.factor;
        const sym = DISPLAY_SYMBOLS[cur] || '';
        const dec = Math.abs(num) > 0 && Math.abs(num) < 0.01 ? 4 : 2;
        const singularMap = { days: 'day', weeks: 'week', hrs: 'hr', mins: 'min', secs: 's' };
        const unitLabel = singularMap[tUnit.label] || tUnit.label;
        return `${sym}${num.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })}${sym ? '' : ' ' + cur}/${unitLabel}`;
      }
    }

    // Standard single unit formatting
    if (val.displayUnit) {
      const def = UNIT_DEFS[val.displayUnit.toLowerCase()];
      if (def && dimsEqual(val.dims, def.dims)) {
        const displayNum = val.value / def.factor;
        // Nice readable duration expansion if user didn't force small unit
        return `${formatNumber(displayNum)} ${def.label}`.replace(/ (\bpx|\brem|\bem|\bpt)$/, '$1');
      }
    }

    // Fallback: auto-pick nice duration if dims === { time: 1 }
    if (dimsEqual(val.dims, { time: 1 })) {
      const secs = val.value;
      const abs = Math.abs(secs);
      if (abs >= 86400) return `${formatNumber(secs / 86400)} days`;
      if (abs >= 3600) {
        const h = Math.trunc(secs / 3600);
        const m = Math.round((Math.abs(secs) % 3600) / 60);
        return m > 0 && abs < 86400 && Math.abs(secs % 60) < 1e-6
          ? `${h}h ${m}m`
          : `${formatNumber(secs / 3600)} hr`;
      }
      if (abs >= 60) return `${formatNumber(secs / 60)} min`;
      if (abs < 1 && abs > 0) return `${formatNumber(secs * 1000)} ms`;
      return `${formatNumber(secs)} s`;
    }

    if (dimsEqual(val.dims, { data: 1 })) {
      const b = Math.abs(val.value);
      if (b >= 1e12) return `${formatNumber(val.value / 1e12)} TB`;
      if (b >= 1e9) return `${formatNumber(val.value / 1e9)} GB`;
      if (b >= 1e6) return `${formatNumber(val.value / 1e6)} MB`;
      if (b >= 1e3) return `${formatNumber(val.value / 1e3)} KB`;
      return `${formatNumber(val.value)} B`;
    }

    if (isDimensionless(val.dims)) {
      return formatNumber(val.value);
    }

    // Generic compound fallback (e.g. data/time or money/time)
    if (dimsEqual(val.dims, { data: 1, time: -1 })) {
      const bps = Math.abs(val.value);
      if (bps >= 1e12) return `${formatNumber(val.value / 1e12)} TB/s`;
      if (bps >= 1e9) return `${formatNumber(val.value / 1e9)} GB/s`;
      if (bps >= 1e6) return `${formatNumber(val.value / 1e6)} MB/s`;
      if (bps >= 1e3) return `${formatNumber(val.value / 1e3)} KB/s`;
      return `${formatNumber(val.value)} B/s`;
    }
    if (val.dims.money === 1 && val.dims.time === -1) {
      return `$${formatNumber(val.value * 3600)}/hr`;
    }
    return formatNumber(val.value);
  }
  return '';
}

const MATH_FUNCS = {
  sqrt: (x) => Math.sqrt(x),
  abs: (x) => Math.abs(x),
  round: (x, d = 0) => {
    const f = 10 ** d;
    return Math.round(x * f) / f;
  },
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  log: (x) => Math.log(x),
  log10: (x) => Math.log10(x),
  log2: (x) => Math.log2(x),
  pow: (a, b) => Math.pow(a, b),
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  min: (...xs) => Math.min(...xs),
  max: (...xs) => Math.max(...xs),
  avg: (...xs) => xs.reduce((a, b) => a + b, 0) / xs.length,
  clamp: (v, lo, hi) => Math.min(Math.max(v, lo), hi),
  xor: (a, b) => (Math.trunc(a) ^ Math.trunc(b)),
};

/**
 * Resolve a target unit/timezone for `... in <target>` conversions.
 */
function convertValue(val, targetRaw) {
  const target = targetRaw.trim();
  const lower = target.toLowerCase();

  // Unix epoch conversion from time/date or existing epoch
  if ((val.kind === 'time' || val.kind === 'date' || val.kind === 'epoch') && (lower === 'unix' || lower === 'epoch' || lower === 'unix_ms' || lower === 'epoch_ms')) {
    return makeEpoch(val.epochMs, lower.endsWith('_ms') ? 'ms' : 's');
  }

  // Timezone conversion from time/date, epoch, or large integer timestamp (e.g. `t + 3600 in UTC`)
  if (val.kind === 'time' || val.kind === 'date' || val.kind === 'epoch') {
    const tz = TIMEZONE_ALIASES[lower];
    if (!tz) {
      return { kind: 'error', message: `Unknown timezone "${target}"` };
    }
    return { kind: 'time', epochMs: val.epochMs, timeZone: tz, includeDate: Boolean(val.includeDate || val.kind === 'epoch') };
  }
  if (val.kind === 'quantity' && isDimensionless(val.dims) && TIMEZONE_ALIASES[lower]) {
    const n = val.value;
    if (Number.isFinite(n) && n >= 1e9 && n <= 9e15) {
      const epochMs = n >= 1e12 ? n : n * 1000;
      return { kind: 'time', epochMs, timeZone: TIMEZONE_ALIASES[lower], includeDate: true };
    }
  }

  // Radix conversion (hex / bin / oct / dec)
  if (lower === 'hex' || lower === 'bin' || lower === 'binary' || lower === 'oct' || lower === 'octal' || lower === 'dec' || lower === 'decimal') {
    if ((val.kind === 'quantity' && isDimensionless(val.dims)) || val.kind === 'radix') {
      const intVal = Math.trunc(val.value);
      const sign = intVal < 0 ? '-' : '';
      const abs = Math.abs(intVal);
      if (lower === 'hex') return { kind: 'radix', value: intVal, formatted: `${sign}0x${abs.toString(16)}` };
      if (lower === 'bin' || lower === 'binary') return { kind: 'radix', value: intVal, formatted: `${sign}0b${abs.toString(2)}` };
      if (lower === 'oct' || lower === 'octal') return { kind: 'radix', value: intVal, formatted: `${sign}0o${abs.toString(8)}` };
      return makeQuantity(val.value);
    }
    return { kind: 'error', message: `Cannot convert to ${target}` };
  }

  // Percent conversion
  if (lower === '%' || lower === 'percent' || lower === 'pct') {
    if (val.kind === 'quantity' && isDimensionless(val.dims)) {
      return { kind: 'percent', value: val.value };
    }
    if (val.kind === 'percent') return val;
  }

  // Temperature conversion
  const targetTemp = normalizeTempUnit(target);
  if (val.kind === 'temp' && targetTemp) {
    return {
      kind: 'temp',
      value: convertTemp(val.value, val.unit, targetTemp),
      unit: targetTemp,
    };
  }

  // Currency conversion
  const symCurrency = CURRENCY_SYMBOLS[target];
  const codeCurrency = CURRENCY_RATES[target.toUpperCase()] ? target.toUpperCase() : null;
  const targetCurrency = symCurrency || codeCurrency;
  if (val.kind === 'quantity' && dimsEqual(val.dims, { money: 1 }) && targetCurrency) {
    return makeQuantity(val.value, { money: 1 }, targetCurrency);
  }

  // Compound money / time conversion e.g. "$1200 / 30 days in $/day" or "USD/hr"
  const rateMatch = target.match(/^(\$|[A-Za-z]{3})\s*\/\s*([A-Za-z]+)$/);
  if (val.kind === 'quantity' && val.dims.money === 1 && val.dims.time === -1 && rateMatch) {
    const cur = CURRENCY_SYMBOLS[rateMatch[1]] || rateMatch[1].toUpperCase();
    const tu = UNIT_DEFS[rateMatch[2].toLowerCase()];
    if (CURRENCY_RATES[cur] && tu && dimsEqual(tu.dims, { time: 1 })) {
      return makeQuantity(val.value, { money: 1, time: -1 }, `${cur}/${tu.label}`);
    }
  }

  // Physical / data / CSS / time unit conversion
  const def = UNIT_DEFS[lower];
  if (val.kind === 'quantity' && def) {
    if (dimsEqual(val.dims, def.dims)) {
      return makeQuantity(val.value, val.dims, def.label);
    }
    // Special case: user wrote `512 B in bits` where `512 B` was parsed as billion if not spaced; already handled in tokenizer
    return { kind: 'error', message: `Cannot convert to ${target}` };
  }

  return { kind: 'error', message: `Unknown unit "${target}"` };
}

/**
 * Parse a time-of-day expression like "10:50am PT", "14:30 UTC", "now", "now in JST"
 */
function tryParseTimeExpression(expr, nowDate, localTz) {
  const s = expr.trim();

  // Unix epoch timestamp conversion: `1732990000 in UTC` or `1732990000000 in PT`
  const epochConv = s.match(/^(\d{10}|\d{13})\s+(?:in|to|as)\s+([A-Za-z_\/]+)$/i);
  if (epochConv) {
    const tz = TIMEZONE_ALIASES[epochConv[2].toLowerCase()];
    if (tz) {
      const rawNum = Number(epochConv[1]);
      const epochMs = epochConv[1].length === 13 ? rawNum : rawNum * 1000;
      return { kind: 'time', epochMs, timeZone: tz, includeDate: true };
    }
  }

  // "10:50am - 10:20am" or "10:50am PT - 10:20am PT"
  const timeRange = s.match(
    /^(\d{1,2}(?::\d{2})?\s*(?:am|pm)?(?:\s+[A-Za-z_]+)?)\s*-\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?(?:\s+[A-Za-z_]+)?)$/i
  );
  if (timeRange) {
    const t1 = parseSingleTimePoint(timeRange[1], nowDate, localTz);
    const t2 = parseSingleTimePoint(timeRange[2], nowDate, localTz);
    if (t1 && t2) {
      const diffSec = (t1.epochMs - t2.epochMs) / 1000;
      return makeQuantity(diffSec, { time: 1 }, null);
    }
  }

  // "<time> + <duration>" or "<time> - <duration>" (optionally followed by "in <tz>")
  const convSplit = s.match(/^(.+?)\s+(?:in|to|as)\s+([A-Za-z_\/]+)$/i);
  let core = s;
  let targetTz = null;
  let targetEpoch = null;
  if (convSplit) {
    const convLower = convSplit[2].toLowerCase();
    const maybeTz = TIMEZONE_ALIASES[convLower];
    if (maybeTz) {
      core = convSplit[1].trim();
      targetTz = maybeTz;
    } else if (convLower === 'unix' || convLower === 'epoch' || convLower === 'unix_ms' || convLower === 'epoch_ms') {
      core = convSplit[1].trim();
      targetEpoch = convLower;
    }
  }

  const timeArith = core.match(/^(.+?)\s*([+-])\s*(\d+(?:\.\d+)?\s*(?:h|hr|hrs|hour|hours|m|min|mins|minute|minutes|s|sec|secs|d|day|days))$/i);
  if (timeArith) {
    const base = parseSingleTimePoint(timeArith[1], nowDate, localTz);
    const durMatch = timeArith[3].match(/^(\d+(?:\.\d+)?)\s*([a-z]+)$/i);
    if (base && durMatch) {
      const num = parseFloat(durMatch[1]);
      let unitKey = durMatch[2].toLowerCase();
      if (unitKey === 'm') unitKey = 'min';
      const def = UNIT_DEFS[unitKey];
      if (def && dimsEqual(def.dims, { time: 1 })) {
        const deltaMs = (timeArith[2] === '+' ? 1 : -1) * num * def.factor * 1000;
        const nextEpoch = base.epochMs + deltaMs;
        if (targetEpoch) {
          return makeEpoch(nextEpoch, targetEpoch.endsWith('_ms') ? 'ms' : 's');
        }
        return {
          kind: 'time',
          epochMs: nextEpoch,
          timeZone: targetTz || base.timeZone,
        };
      }
    }
  }

  const single = parseSingleTimePoint(core, nowDate, localTz);
  if (single) {
    if (targetEpoch) {
      return makeEpoch(single.epochMs, targetEpoch.endsWith('_ms') ? 'ms' : 's');
    }
    if (targetTz) {
      return { kind: 'time', epochMs: single.epochMs, timeZone: targetTz };
    }
    return single;
  }

  return null;
}

function parseSingleTimePoint(raw, nowDate, localTz) {
  const s = raw.trim();
  if (/^now$/i.test(s)) {
    return { kind: 'time', epochMs: nowDate.getTime(), timeZone: localTz };
  }
  const nowTz = s.match(/^now\s+(?:in\s+)?([A-Za-z_]+)$/i);
  if (nowTz && TIMEZONE_ALIASES[nowTz[1].toLowerCase()]) {
    return {
      kind: 'time',
      epochMs: nowDate.getTime(),
      timeZone: TIMEZONE_ALIASES[nowTz[1].toLowerCase()],
    };
  }

  const m = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s+([A-Za-z_]+))?$/i);
  if (!m) return null;
  // Require either ":mm" or "am/pm" so plain "10" isn't treated as a time
  if (!m[2] && !m[3]) return null;

  let hour = parseInt(m[1], 10);
  const minute = m[2] ? parseInt(m[2], 10) : 0;
  const ampm = m[3] ? m[3].toLowerCase() : null;
  const tzName = m[4] ? TIMEZONE_ALIASES[m[4].toLowerCase()] : localTz;
  if (m[4] && !tzName) return null;
  if (minute > 59 || hour > 24) return null;

  if (ampm === 'pm' && hour < 12) hour += 12;
  if (ampm === 'am' && hour === 12) hour = 0;
  if (!ampm && hour > 23) return null;

  const parts = getWallDateParts(nowDate, tzName);
  const d = wallTimeToDate(parts.year, parts.month, parts.day, hour, minute, tzName);
  return { kind: 'time', epochMs: d.getTime(), timeZone: tzName };
}

/**
 * Parse natural percentage phrases & date phrases before general AST
 */
function trySpecialPhrases(expr, evalSub, nowDate, localTz) {
  const s = expr.trim();

  // "from A to B" -> % change
  const fromTo = s.match(/^from\s+(.+?)\s+to\s+(.+)$/i);
  if (fromTo) {
    const a = evalSub(fromTo[1]);
    const b = evalSub(fromTo[2]);
    if (a?.kind === 'quantity' && b?.kind === 'quantity' && dimsEqual(a.dims, b.dims) && a.value !== 0) {
      return { kind: 'percent', value: (b.value - a.value) / a.value, meta: { signed: true } };
    }
  }

  // "A as % of B" / "A as a % of B"
  const asPct = s.match(/^(.+?)\s+as\s+(?:a\s+)?%\s+of\s+(.+)$/i);
  if (asPct) {
    const a = evalSub(asPct[1]);
    const b = evalSub(asPct[2]);
    if (a?.kind === 'quantity' && b?.kind === 'quantity' && dimsEqual(a.dims, b.dims) && b.value !== 0) {
      return { kind: 'percent', value: a.value / b.value };
    }
  }

  // "today" or "today + 14 days" or "today - 3 weeks"
  const todayMatch = s.match(/^today(?:\s*([+-])\s*(\d+)\s*(d|day|days|wk|week|weeks|mo|month|months|yr|year|years))?$/i);
  if (todayMatch) {
    const parts = getWallDateParts(nowDate, localTz);
    const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0));
    if (todayMatch[1]) {
      const sign = todayMatch[1] === '+' ? 1 : -1;
      const amt = parseInt(todayMatch[2], 10) * sign;
      const u = todayMatch[3].toLowerCase();
      if (u.startsWith('wk') || u.startsWith('week')) d.setUTCDate(d.getUTCDate() + amt * 7);
      else if (u.startsWith('mo')) d.setUTCMonth(d.getUTCMonth() + amt);
      else if (u.startsWith('y')) d.setUTCFullYear(d.getUTCFullYear() + amt);
      else d.setUTCDate(d.getUTCDate() + amt);
    }
    return { kind: 'date', epochMs: d.getTime(), timeZone: 'UTC' };
  }

  return null;
}

/**
 * Tokenize an arithmetic/unit expression cleanly.
 */
function tokenize(input) {
  const tokens = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Currency prefix symbols
    if (CURRENCY_SYMBOLS[ch]) {
      tokens.push({ type: 'CURRENCY_SYM', value: CURRENCY_SYMBOLS[ch] });
      i++;
      continue;
    }

    // Hex / Binary / Octal literals
    if (input.slice(i, i + 2).toLowerCase() === '0x' && /[0-9a-fA-F]/.test(input[i + 2] || '')) {
      let j = i + 2;
      while (j < input.length && /[0-9a-fA-F_]/.test(input[j])) j++;
      const num = parseInt(input.slice(i + 2, j).replace(/_/g, ''), 16);
      tokens.push({ type: 'NUMBER', value: num });
      i = j;
      continue;
    }
    if (input.slice(i, i + 2).toLowerCase() === '0b' && /[01]/.test(input[i + 2] || '')) {
      let j = i + 2;
      while (j < input.length && /[01_]/.test(input[j])) j++;
      const num = parseInt(input.slice(i + 2, j).replace(/_/g, ''), 2);
      tokens.push({ type: 'NUMBER', value: num });
      i = j;
      continue;
    }
    if (input.slice(i, i + 2).toLowerCase() === '0o' && /[0-7]/.test(input[i + 2] || '')) {
      let j = i + 2;
      while (j < input.length && /[0-7_]/.test(input[j])) j++;
      const num = parseInt(input.slice(i + 2, j).replace(/_/g, ''), 8);
      tokens.push({ type: 'NUMBER', value: num });
      i = j;
      continue;
    }

    // Numbers (including thousands commas like 1,200.50 and scale suffixes k/M/B)
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(input[i + 1] || ''))) {
      let j = i;
      let hasDot = false;
      while (j < input.length) {
        const c = input[j];
        if (/[0-9_]/.test(c)) {
          j++;
        } else if (c === '.' && !hasDot) {
          hasDot = true;
          j++;
        } else if (
          c === ',' &&
          !hasDot &&
          /^\d{3}(?!\d)/.test(input.slice(j + 1))
        ) {
          j++;
        } else {
          break;
        }
      }
      const rawNum = input.slice(i, j).replace(/[,_]/g, '');
      let num = parseFloat(rawNum);
      if (Number.isNaN(num)) {
        throw new Error(`Invalid number "${rawNum}"`);
      }

      // Check immediate suffix k, K, M, B (not part of a longer unit word like km, KB, MB, MiB, ms)
      const next = input[j] || '';
      const afterNext = input[j + 1] || '';
      if ((next === 'k' || next === 'K') && !/[a-zA-Z]/.test(afterNext)) {
        num *= 1e3;
        j++;
      } else if (next === 'M' && !/[a-zA-Z]/.test(afterNext)) {
        num *= 1e6;
        j++;
      } else if (next === 'B' && !/[a-zA-Z]/.test(afterNext)) {
        // Attached uppercase B like 2.5B -> billion
        num *= 1e9;
        j++;
      }

      tokens.push({ type: 'NUMBER', value: num });
      i = j;
      continue;
    }

    // Line ref @2
    if (ch === '@' && /[0-9]/.test(input[i + 1] || '')) {
      let j = i + 1;
      while (j < input.length && /[0-9]/.test(input[j])) j++;
      tokens.push({ type: 'LINEREF', value: parseInt(input.slice(i + 1, j), 10) });
      i = j;
      continue;
    }

    // Degree temp e.g. °C or °F
    if (ch === '°' && /[cfkCFK]/.test(input[i + 1] || '')) {
      tokens.push({ type: 'IDENT', value: input.slice(i, i + 2) });
      i += 2;
      continue;
    }

    // Bitwise shift operators <<, >>
    if ((ch === '<' && input[i + 1] === '<') || (ch === '>' && input[i + 1] === '>')) {
      tokens.push({ type: 'OP', value: ch + ch });
      i += 2;
      continue;
    }

    // Operators & punctuation
    if ('+-*/^%&|(),'.includes(ch)) {
      if (ch === '*' && input[i + 1] === '*') {
        tokens.push({ type: 'OP', value: '^' });
        i += 2;
      } else if (ch === '%') {
        tokens.push({ type: 'PERCENT', value: '%' });
        i++;
      } else if ('(),'.includes(ch)) {
        tokens.push({ type: ch, value: ch });
        i++;
      } else {
        tokens.push({ type: 'OP', value: ch });
        i++;
      }
      continue;
    }

    // Identifiers / words / units (including compound like MB/s, GB/s)
    if (/[a-zA-Z_]/.test(ch)) {
      let j = i;
      while (j < input.length && /[a-zA-Z0-9_]/.test(input[j])) j++;
      const word = input.slice(i, j);

      // Check compound bandwidth unit like B/s, KB/s, MB/s, GB/s, TB/s
      if (
        /^(b|kb|mb|gb|tb)$/i.test(word) &&
        input[j] === '/' &&
        input[j + 1]?.toLowerCase() === 's' &&
        !/[a-zA-Z]/.test(input[j + 2] || '')
      ) {
        tokens.push({ type: 'IDENT', value: `${word}/s` });
        i = j + 2;
        continue;
      }

      if (word.toLowerCase() === 'mod') {
        tokens.push({ type: 'OP', value: 'mod' });
        i = j;
        continue;
      }

      // Standalone M / k / K right after "/" (like $3/M or $15/1M)
      tokens.push({ type: 'IDENT', value: word });
      i = j;
      continue;
    }

    throw new Error(`Unexpected character "${ch}"`);
  }

  return tokens;
}

/**
 * Evaluate a tokenized expression with recursive descent.
 */
function parseAndEvalTokens(tokens, ctx) {
  let pos = 0;
  const peek = (offset = 0) => tokens[pos + offset];
  const consume = () => tokens[pos++];

  function parseExpression() {
    // Handle "<percent> of <expr>"
    let left = parseBitOr();
    if (
      peek()?.type === 'IDENT' &&
      peek().value.toLowerCase() === 'of'
    ) {
      consume();
      const right = parseExpression();
      if (left.kind === 'percent' && right.kind === 'quantity') {
        return makeQuantity(left.value * right.value, right.dims, right.displayUnit);
      }
      if (left.kind === 'quantity' && isDimensionless(left.dims) && right.kind === 'quantity') {
        return makeQuantity(left.value * right.value, right.dims, right.displayUnit);
      }
      throw new Error('Invalid "of" expression');
    }
    return left;
  }

  function parseBitOr() {
    let left = parseBitAnd();
    while (peek()?.type === 'OP' && peek().value === '|') {
      consume();
      const right = parseBitAnd();
      left = applyBitwise(left, right, '|');
    }
    return left;
  }

  function parseBitAnd() {
    let left = parseShift();
    while (peek()?.type === 'OP' && peek().value === '&') {
      consume();
      const right = parseShift();
      left = applyBitwise(left, right, '&');
    }
    return left;
  }

  function parseShift() {
    let left = parseAddSub();
    while (peek()?.type === 'OP' && (peek().value === '<<' || peek().value === '>>')) {
      const op = consume().value;
      const right = parseAddSub();
      left = applyBitwise(left, right, op);
    }
    return left;
  }

  function parseAddSub() {
    let left = parseMulDiv();
    while (peek()?.type === 'OP' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseMulDiv();
      left = applyAddSub(left, right, op);
    }
    return left;
  }

  function parseMulDiv() {
    let left = parsePower();
    while (true) {
      const t = peek();
      if (t?.type === 'OP' && (t.value === '*' || t.value === '/' || t.value === 'mod')) {
        const op = consume().value;
        const right = parsePower();
        left = applyMulDiv(left, right, op);
      } else if (
        // Implicit multiplication: `2 (3+4)` or `2 tokens` or `45k $3/M`
        t &&
        (t.type === '(' || t.type === 'CURRENCY_SYM' || (t.type === 'IDENT' && !isKeywordStop(t.value)))
      ) {
        // Wait: if previous is dimensionless number and next is a unit IDENT (like `4 GB`), attach unit!
        if (t.type === 'IDENT' && left.kind === 'quantity' && isDimensionless(left.dims)) {
          const u = t.value;
          const lower = u.toLowerCase();
          if (lower === 'm' && peek(1)?.type === 'IDENT' && peek(1).value.toLowerCase() === 'in') {
            // handled normally as meter
          }
          // Single-letter B after space (like `512 B`) -> bytes!
          if (u === 'B') {
            consume();
            left = makeQuantity(left.value, { data: 1 }, 'B');
            continue;
          }
          if (UNIT_DEFS[lower]) {
            consume();
            const def = UNIT_DEFS[lower];
            left = makeQuantity(left.value * def.factor, def.dims, def.label);
            continue;
          }
          if (TEMP_UNITS.has(lower)) {
            consume();
            left = { kind: 'temp', value: left.value, unit: normalizeTempUnit(u) };
            continue;
          }
          if (CURRENCY_RATES[u.toUpperCase()]) {
            consume();
            const code = u.toUpperCase();
            left = makeQuantity(left.value / CURRENCY_RATES[code], { money: 1 }, code);
            continue;
          }
        }
        // Otherwise implicit multiplication (e.g. `2(3+4)` or `3 tokens`)
        const right = parsePower();
        left = applyMulDiv(left, right, '*');
      } else {
        break;
      }
    }
    return left;
  }

  function isKeywordStop(word) {
    const l = word.toLowerCase();
    return l === 'in' || l === 'to' || l === 'as' || l === 'of';
  }

  function parsePower() {
    let base = parseUnary();
    if (peek()?.type === 'OP' && peek().value === '^') {
      consume();
      const exp = parsePower();
      if (base.kind !== 'quantity' || exp.kind !== 'quantity' || !isDimensionless(exp.dims)) {
        throw new Error('Exponent must be a plain number');
      }
      if (!isDimensionless(base.dims)) {
        const newDims = {};
        for (const [k, v] of Object.entries(base.dims)) newDims[k] = v * exp.value;
        return makeQuantity(Math.pow(base.value, exp.value), newDims, null);
      }
      return makeQuantity(Math.pow(base.value, exp.value));
    }
    return base;
  }

  function parseUnary() {
    if (peek()?.type === 'OP' && peek().value === '-') {
      consume();
      const v = parseUnary();
      if (v.kind === 'quantity') return makeQuantity(-v.value, v.dims, v.displayUnit);
      if (v.kind === 'percent') return { kind: 'percent', value: -v.value };
      if (v.kind === 'temp') return { kind: 'temp', value: -v.value, unit: v.unit };
      throw new Error('Cannot negate value');
    }
    if (peek()?.type === 'OP' && peek().value === '+') {
      consume();
      return parseUnary();
    }
    return parsePostfix();
  }

  function parsePostfix() {
    let val = parsePrimary();
    while (peek()) {
      const t = peek();
      if (t.type === 'PERCENT') {
        consume();
        if (val.kind !== 'quantity' || !isDimensionless(val.dims)) {
          throw new Error('Percent must follow a number');
        }
        val = { kind: 'percent', value: val.value / 100 };
        continue;
      }
      // Postfix currency symbol e.g. `100$`
      if (t.type === 'CURRENCY_SYM' && val.kind === 'quantity' && isDimensionless(val.dims)) {
        consume();
        const code = t.value;
        val = makeQuantity(val.value / CURRENCY_RATES[code], { money: 1 }, code);
        continue;
      }
      // Postfix unit / scale / currency e.g. `4 GB`, `500 EUR`, `1440px`
      if (t.type === 'IDENT' && !isKeywordStop(t.value) && val.kind === 'quantity' && isDimensionless(val.dims)) {
        const u = t.value;
        const lower = u.toLowerCase();
        if (u === 'B') {
          consume();
          val = makeQuantity(val.value, { data: 1 }, 'B');
          continue;
        }
        if (u === 'M') {
          consume();
          val = makeQuantity(val.value * 1e6);
          continue;
        }
        if (u === 'k' || u === 'K') {
          consume();
          val = makeQuantity(val.value * 1e3);
          continue;
        }
        if (UNIT_DEFS[lower]) {
          consume();
          const def = UNIT_DEFS[lower];
          val = makeQuantity(val.value * def.factor, def.dims, def.label);
          continue;
        }
        if (TEMP_UNITS.has(lower)) {
          consume();
          val = { kind: 'temp', value: val.value, unit: normalizeTempUnit(u) };
          continue;
        }
        if (CURRENCY_RATES[u.toUpperCase()]) {
          consume();
          const code = u.toUpperCase();
          val = makeQuantity(val.value / CURRENCY_RATES[code], { money: 1 }, code);
          continue;
        }
      }
      break;
    }
    return val;
  }

  function parsePrimary() {
    const t = peek();
    if (!t) throw new Error('Unexpected end of expression');

    if (t.type === 'NUMBER') {
      consume();
      return makeQuantity(t.value);
    }

    if (t.type === 'CURRENCY_SYM') {
      consume();
      const code = t.value;
      const nextVal = parseUnary();
      if (nextVal.kind !== 'quantity' || !isDimensionless(nextVal.dims)) {
        throw new Error('Currency symbol must precede a number');
      }
      return makeQuantity(nextVal.value / CURRENCY_RATES[code], { money: 1 }, code);
    }

    if (t.type === 'LINEREF') {
      consume();
      const refVal = ctx.lineValues[t.value - 1];
      if (!refVal || refVal.kind === 'error') {
        throw new Error(`Line ${t.value} has no numeric value`);
      }
      ctx.usedLineRefs?.add(t.value);
      return refVal;
    }

    if (t.type === '(') {
      consume();
      const inner = parseExpression();
      if (peek()?.type !== ')') throw new Error('Missing closing parenthesis');
      consume();
      return inner;
    }

    if (t.type === 'IDENT') {
      const name = consume().value;
      const lower = name.toLowerCase();

      // Function call: sqrt(...)
      if (peek()?.type === '(' && MATH_FUNCS[lower]) {
        consume();
        const args = [];
        if (peek()?.type !== ')') {
          args.push(parseExpression());
          while (peek()?.type === ',') {
            consume();
            args.push(parseExpression());
          }
        }
        if (peek()?.type !== ')') throw new Error(`Missing ")" in ${name}()`);
        consume();
        const rawNums = args.map((a) => {
          if (a.kind !== 'quantity') throw new Error(`${name}() expects numeric arguments`);
          return a.value;
        });
        const res = MATH_FUNCS[lower](...rawNums);
        // Preserve unit for min/max/avg if all args share dims
        if ((lower === 'min' || lower === 'max' || lower === 'avg') && args.length > 0) {
          const first = args[0];
          if (args.every((a) => dimsEqual(a.dims, first.dims))) {
            return makeQuantity(res, first.dims, first.displayUnit);
          }
        }
        return makeQuantity(res);
      }

      // `line 2` reference
      if (lower === 'line' && peek()?.type === 'NUMBER') {
        const lineNum = consume().value;
        const refVal = ctx.lineValues[lineNum - 1];
        if (!refVal || refVal.kind === 'error') {
          throw new Error(`Line ${lineNum} has no numeric value`);
        }
        ctx.usedLineRefs?.add(lineNum);
        return refVal;
      }

      // Standalone scale token after `/` like `$3/M`
      if (name === 'M') return makeQuantity(1e6);
      if (name === 'k' || name === 'K') return makeQuantity(1e3);

      // Bare unit (e.g. `$3/hr` or `120 / day`)
      if (UNIT_DEFS[lower] && !ctx.vars[name] && !ctx.vars[lower]) {
        const def = UNIT_DEFS[lower];
        return makeQuantity(def.factor, def.dims, def.label);
      }

      // Aggregate keywords: sum, total, avg, mean, count, prev
      if (lower === 'sum' || lower === 'total') {
        return computeBlockAggregate(ctx.blockValues, 'sum');
      }
      if (lower === 'avg' || lower === 'mean') {
        return computeBlockAggregate(ctx.blockValues, 'avg');
      }
      if (lower === 'count') {
        return makeQuantity(ctx.blockValues.length);
      }
      if (lower === 'prev') {
        if (!ctx.lastValue) throw new Error('No previous value');
        if (ctx.prevLine) ctx.usedLineRefs?.add(ctx.prevLine);
        return ctx.lastValue;
      }

      // Built-in constants
      if (lower === 'pi') return makeQuantity(Math.PI);
      if (lower === 'e') return makeQuantity(Math.E);

      // User variables (case-sensitive first, then lowercase)
      if (Object.prototype.hasOwnProperty.call(ctx.vars, name)) {
        ctx.usedVars?.add(name);
        return ctx.vars[name];
      }
      if (Object.prototype.hasOwnProperty.call(ctx.vars, lower)) {
        ctx.usedVars?.add(lower);
        return ctx.vars[lower];
      }

      throw new Error(`Undefined "${name}"`);
    }

    throw new Error(`Unexpected token "${t.value}"`);
  }

  const res = parseExpression();
  if (pos < tokens.length) {
    throw new Error(`Unexpected "${tokens[pos].value}"`);
  }
  return res;
}

function applyBitwise(left, right, op) {
  const lOk = (left.kind === 'quantity' && isDimensionless(left.dims)) || left.kind === 'radix';
  const rOk = (right.kind === 'quantity' && isDimensionless(right.dims)) || right.kind === 'radix';
  if (!lOk || !rOk) {
    throw new Error('Bitwise operators require plain numbers');
  }
  const a = Math.trunc(left.value);
  const b = Math.trunc(right.value);
  let out = 0;
  if (op === '&') out = a & b;
  else if (op === '|') out = a | b;
  else if (op === '<<') out = a << b;
  else if (op === '>>') out = a >> b;
  return makeQuantity(out);
}

function applyAddSub(left, right, op) {
  const sign = op === '+' ? 1 : -1;
  if (left.kind === 'radix') left = makeQuantity(left.value);
  if (right.kind === 'radix') right = makeQuantity(right.value);

  // Epoch +/- seconds/ms or duration (e.g. `t + 3600` or `t + 1 hr`)
  if (left.kind === 'epoch' && right.kind === 'quantity') {
    let deltaMs = 0;
    if (dimsEqual(right.dims, { time: 1 })) {
      deltaMs = sign * right.value * 1000;
    } else if (isDimensionless(right.dims)) {
      deltaMs = sign * right.value * (left.unit === 'ms' ? 1 : 1000);
    } else {
      throw new Error('Incompatible units for ' + op);
    }
    const nextMs = left.epochMs + deltaMs;
    return makeEpoch(nextMs, left.unit);
  }

  // A +/- 15%
  if (left.kind === 'quantity' && right.kind === 'percent') {
    return makeQuantity(left.value * (1 + sign * right.value), left.dims, left.displayUnit);
  }
  if (left.kind === 'percent' && right.kind === 'percent') {
    return { kind: 'percent', value: left.value + sign * right.value };
  }
  if (left.kind === 'quantity' && right.kind === 'quantity') {
    if (dimsEqual(left.dims, right.dims)) {
      return makeQuantity(
        left.value + sign * right.value,
        left.dims,
        left.displayUnit || right.displayUnit
      );
    }
    throw new Error('Incompatible units for ' + op);
  }
  throw new Error('Cannot ' + op + ' these values');
}

function applyMulDiv(left, right, op) {
  if (left.kind === 'radix') left = makeQuantity(left.value);
  if (right.kind === 'radix') right = makeQuantity(right.value);
  const lv = left.kind === 'percent' ? left.value : left.value;
  const rv = right.kind === 'percent' ? right.value : right.value;
  const lDims = left.kind === 'quantity' ? left.dims : {};
  const rDims = right.kind === 'quantity' ? right.dims : {};

  if (left.kind !== 'quantity' && left.kind !== 'percent') {
    throw new Error('Invalid operand');
  }
  if (right.kind !== 'quantity' && right.kind !== 'percent') {
    throw new Error('Invalid operand');
  }

  if ((op === '/' || op === 'mod') && rv === 0) {
    throw new Error('Division by zero');
  }

  if (op === 'mod') {
    if (!dimsEqual(lDims, rDims) && !isDimensionless(rDims)) {
      throw new Error('Incompatible units for mod');
    }
    return makeQuantity(lv % rv, lDims, left.displayUnit);
  }

  const newDims = { ...lDims };
  for (const [k, d] of Object.entries(rDims)) {
    newDims[k] = (newDims[k] || 0) + (op === '*' ? d : -d);
  }

  const cleaned = cleanDims(newDims);
  let displayUnit = null;
  if (dimsEqual(cleaned, lDims) && left.displayUnit) displayUnit = left.displayUnit;
  else if (dimsEqual(cleaned, rDims) && right.displayUnit) displayUnit = right.displayUnit;
  else if (
    op === '/' &&
    dimsEqual(cleaned, { money: 1, time: -1 }) &&
    left.displayUnit &&
    right.displayUnit
  ) {
    const singularMap = { days: 'day', weeks: 'week', hrs: 'hr', mins: 'min', secs: 's' };
    const rUnit = singularMap[right.displayUnit] || right.displayUnit;
    displayUnit = `${left.displayUnit}/${rUnit}`;
  }

  return makeQuantity(op === '*' ? lv * rv : lv / rv, cleaned, displayUnit);
}

function computeBlockAggregate(blockValues, mode) {
  const nums = blockValues.filter((v) => v && v.kind === 'quantity');
  if (nums.length === 0) return makeQuantity(0);
  // Prefer the dimension of the most recent typed value (or most recent value overall)
  // so setup scalars like `tokens = 45k` above `$0.135 + $20` don't hijack `sum`.
  const lastTyped = [...nums].reverse().find((v) => !isDimensionless(v.dims));
  const anchor = lastTyped || nums[nums.length - 1];
  const compatible = nums.filter((v) => dimsEqual(v.dims, anchor.dims));
  if (compatible.length === 0) return makeQuantity(0);
  const total = compatible.reduce((acc, v) => acc + v.value, 0);
  if (mode === 'avg') {
    return makeQuantity(total / compatible.length, anchor.dims, anchor.displayUnit);
  }
  return makeQuantity(total, anchor.dims, anchor.displayUnit);
}

/**
 * Check if a line looks like plain prose rather than a math expression.
 */
function looksLikeMath(expr) {
  if (!expr) return false;
  if (/[0-9$€£¥₹₩₿=+\-*/^%@]/.test(expr)) return true;
  if (/^(sum|total|avg|mean|count|prev|now|today|pi|e)\b/i.test(expr.trim())) return true;
  if (/\b(in|to|as)\s+[A-Za-z_°%]+$/i.test(expr.trim())) return true;
  return false;
}

/**
 * Handle compound height like `5 ft 10 in` or compound duration `2h 15m` before tokenizing.
 */
function preprocessCompoundLiterals(s, convertTarget = null) {
  // `2h 15m 30s` -> `(2 hr + 15 min + 30 s)`
  let out = s.replace(
    /\b(\d+(?:\.\d+)?)\s*h(?:rs?|ours?)?\s+(\d+(?:\.\d+)?)\s*m(?:ins?|inutes?)?(?:\s+(\d+(?:\.\d+)?)\s*s(?:ecs?|econds?)?)?\b/gi,
    (_, h, m, sec) => `(${h} hr + ${m} min${sec ? ` + ${sec} s` : ''})`
  );
  // `5 ft 10 in` -> `(5 ft + 10 in)`
  out = out.replace(
    /\b(\d+(?:\.\d+)?)\s*(?:ft|feet|foot)\s+(\d+(?:\.\d+)?)\s*(?:in|inch|inches)\b/gi,
    (_, ft, inch) => `(${ft} ft + ${inch} inch)`
  );
  // Disambiguate `Nm` as `N min` when expression already uses time units or converts to time
  const targetIsTime =
    convertTarget &&
    UNIT_DEFS[convertTarget.toLowerCase()] &&
    dimsEqual(UNIT_DEFS[convertTarget.toLowerCase()].dims, { time: 1 });
  const hasTimeContext =
    targetIsTime ||
    /\b\d+(?:\.\d+)?\s*(?:h|hr|hrs|hour|hours|min|mins|minute|minutes|ms|sec|secs|second|seconds)\b/i.test(out);
  const hasLengthContext =
    /\b\d+(?:\.\d+)?\s*(?:mm|cm|km|ft|yd|mi|inch|inches|mile|miles|meter|meters)\b/i.test(out);
  if (hasTimeContext && !hasLengthContext) {
    out = out.replace(/\b(\d+(?:\.\d+)?)\s*m\b/g, '$1 min');
  }
  return out;
}

/**
 * Evaluate a single expression string (without assignment/label).
 */
export function evaluateExpression(rawExpr, ctx) {
  const expr = rawExpr.trim();
  if (!expr) return null;

  // 1. Check time/timezone expressions first (e.g. `10:50am PT in UTC`, `now in JST`)
  const timeVal = tryParseTimeExpression(expr, ctx.now, ctx.localTz);
  if (timeVal) return timeVal;

  // 2. Check special natural-language phrases (`from A to B`, `A as % of B`, `today + 14 days`)
  const special = trySpecialPhrases(expr, (sub) => evaluateExpression(sub, ctx), ctx.now, ctx.localTz);
  if (special) return special;

  // 3. Check trailing unit conversion: `<expr> in <unit>` or `<expr> to <unit>`
  let coreExpr = expr;
  let convertTarget = null;
  const convMatch = expr.match(/^(.+?)\s+(?:in|to)\s+([°$€£¥₹₩₿A-Za-z0-9_/%]+)$/i);
  if (convMatch && !/^from\b/i.test(expr)) {
    const candidate = convMatch[2].trim();
    const lower = candidate.toLowerCase();
    const isRate = /^(\$|[A-Za-z]{3})\/[A-Za-z]+$/.test(candidate);
    const isRadix = lower === 'hex' || lower === 'bin' || lower === 'binary' || lower === 'oct' || lower === 'octal' || lower === 'dec' || lower === 'decimal';
    const isEpoch = lower === 'unix' || lower === 'epoch' || lower === 'unix_ms' || lower === 'epoch_ms';
    if (
      UNIT_DEFS[lower] ||
      TEMP_UNITS.has(lower) ||
      CURRENCY_RATES[candidate.toUpperCase()] ||
      CURRENCY_SYMBOLS[candidate] ||
      TIMEZONE_ALIASES[lower] ||
      lower === '%' ||
      lower === 'percent' ||
      isRadix ||
      isEpoch ||
      isRate
    ) {
      coreExpr = convMatch[1].trim();
      convertTarget = candidate;
    }
  }

  const preprocessed = preprocessCompoundLiterals(coreExpr, convertTarget);
  const tokens = tokenize(preprocessed);
  if (tokens.length === 0) return null;

  let result = parseAndEvalTokens(tokens, ctx);
  if (convertTarget) {
    result = convertValue(result, convertTarget);
  }
  return result;
}

/**
 * Evaluate an entire multi-line Chalk document.
 * Returns { lines: LineResult[], variables: Record<string, Value>, grandTotal: Value|null }
 */
export function evaluateDocument(text, options = {}) {
  const now = options.now instanceof Date ? options.now : new Date();
  const localTz = options.localTz || Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Los_Angeles';

  const rawLines = text.split(/\r?\n/);
  const vars = {};
  const varDefLines = {};
  const lineValues = [];
  let blockValues = [];
  let lastValue = null;
  let lastValueLine = null;
  const results = [];

  for (let idx = 0; idx < rawLines.length; idx++) {
    const raw = rawLines[idx];
    const trimmed = raw.trim();

    // Blank line resets contiguous block
    if (!trimmed) {
      blockValues = [];
      lastValue = null;
      lastValueLine = null;
      lineValues.push(null);
      results.push({ lineNumber: idx + 1, raw, kind: 'blank', formatted: '' });
      continue;
    }

    // Divider line
    if (/^(-{3,}|={3,})$/.test(trimmed)) {
      blockValues = [];
      lastValue = null;
      lastValueLine = null;
      lineValues.push(null);
      results.push({ lineNumber: idx + 1, raw, kind: 'divider', formatted: '' });
      continue;
    }

    // Comment line
    if (trimmed.startsWith('//') || trimmed.startsWith('--')) {
      lineValues.push(null);
      results.push({ lineNumber: idx + 1, raw, kind: 'comment', formatted: '' });
      continue;
    }

    // Markdown Heading (# Section)
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      blockValues = [];
      lastValue = null;
      lastValueLine = null;
      lineValues.push(null);
      results.push({
        lineNumber: idx + 1,
        raw,
        kind: 'heading',
        level: headingMatch[1].length,
        title: headingMatch[2],
        formatted: '',
      });
      continue;
    }

    // Prose lead-in ending with `:` (e.g. "From last trip ($1,200) to total:")
    if (trimmed.endsWith(':') && !trimmed.includes('=')) {
      lineValues.push(null);
      results.push({ lineNumber: idx + 1, raw, kind: 'prose', formatted: '' });
      continue;
    }

    // Strip inline trailing comment `  // note` (careful not to strip `https://`)
    let cleanLine = trimmed.replace(/\s+\/\/.*$/, '').trim();

    // Assignment: `var_name = expr`
    let assignVar = null;
    let label = null;
    let exprToEval = cleanLine;

    const assignMatch = cleanLine.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/);
    if (assignMatch) {
      assignVar = assignMatch[1];
      exprToEval = assignMatch[2].trim();
    } else {
      // Label prefix: `With tax + tip: subtotal + 28%`, `Per person (4): prev / 4`, `4G speed: 12 Mbps`
      const labelMatch = !/^https?:\/\//i.test(cleanLine) && cleanLine.match(/^([A-Za-z0-9][^:=]{0,120}):\s+(.+)$/);
      if (labelMatch) {
        label = labelMatch[1].trim();
        exprToEval = labelMatch[2].trim();
        // Also expose sanitized snake_case variable if it starts with a letter
        const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
        if (slug && /^[a-z]/.test(slug)) assignVar = slug;
      }
    }

    const usedVars = new Set();
    const usedLineRefs = new Set();
    const ctx = {
      vars,
      lineValues,
      blockValues,
      lastValue,
      prevLine: lastValueLine,
      now,
      localTz,
      usedVars,
      usedLineRefs,
    };
    let val = null;
    let evalError = null;

    try {
      val = evaluateExpression(exprToEval, ctx);
    } catch (err) {
      evalError = err.message;
    }

    if (evalError) {
      // Distinguish real math attempt vs plain English prose (even on `Note: plain prose`)
      const isAssignment = Boolean(assignMatch);
      const hasMathSymbols = /[=+\-*/^%()@$€£¥₹₩₿]/.test(exprToEval);
      const hasLeadingNum = /^\d/.test(exprToEval);
      const hasConvPhrase = /\b(in|to|as)\s+[A-Za-z°%]+$/i.test(exprToEval);
      const looksPureProse = !isAssignment && !hasMathSymbols && !hasLeadingNum && !hasConvPhrase;
      if (looksPureProse) {
        lineValues.push(null);
        results.push({ lineNumber: idx + 1, raw, kind: 'prose', formatted: '' });
        continue;
      }
      const errVal = { kind: 'error', message: evalError };
      lineValues.push(errVal);
      results.push({
        lineNumber: idx + 1,
        raw,
        kind: 'error',
        error: evalError,
        formatted: evalError,
      });
      continue;
    }

    if (!val) {
      lineValues.push(null);
      results.push({ lineNumber: idx + 1, raw, kind: 'prose', formatted: '' });
      continue;
    }

    if (val.kind === 'error') {
      lineValues.push(val);
      results.push({
        lineNumber: idx + 1,
        raw,
        kind: 'error',
        error: val.message,
        formatted: val.message,
      });
      continue;
    }

    // Valid evaluated value!
    lineValues.push(val);
    lastValue = val;
    lastValueLine = idx + 1;
    if (assignVar) {
      vars[assignVar] = val;
      varDefLines[assignVar] = idx + 1;
    }

    const isAggregateLine = /^(sum|total|avg|mean|count)\b/i.test(exprToEval);
    if (isAggregateLine) {
      // Aggregate line concludes the current block so a following `sum` starts fresh
      blockValues = [val];
    } else if (val.kind === 'quantity') {
      blockValues.push(val);
    }

    const formatted = formatValue(val);
    let badge = '=';
    if (isAggregateLine) badge = '∑';
    else if (/\s+(in|to|as)\s+/i.test(exprToEval)) badge = '→';
    else if (val.kind === 'time' || val.kind === 'date') badge = '◷';

    results.push({
      lineNumber: idx + 1,
      raw,
      kind: isAggregateLine ? 'aggregate' : assignMatch ? 'assign' : 'result',
      badge,
      varName: assignVar,
      label,
      deps: [...usedVars],
      refLines: [...usedLineRefs],
      value: val,
      formatted,
    });
  }

  // Compute section subtotals for headings (# Section)
  for (let i = 0; i < results.length; i++) {
    if (results[i].kind === 'heading') {
      const sectionVals = [];
      for (let j = i + 1; j < results.length; j++) {
        if (results[j].kind === 'heading' && results[j].level <= results[i].level) break;
        if (results[j].kind === 'aggregate') continue;
        if (results[j].value?.kind === 'quantity') {
          sectionVals.push(results[j].value);
        }
      }
      if (sectionVals.length >= 2) {
        const lastTyped = [...sectionVals].reverse().find((v) => !isDimensionless(v.dims));
        const anchor = lastTyped || sectionVals[sectionVals.length - 1];
        const compatible = sectionVals.filter((v) => dimsEqual(v.dims, anchor.dims));
        if (compatible.length >= 2) {
          const sum = compatible.reduce((a, v) => a + v.value, 0);
          const sub = makeQuantity(sum, anchor.dims, anchor.displayUnit);
          results[i].subtotal = formatValue(sub);
          results[i].subtotalValue = sub;
        }
      }
    }
  }

  return {
    lines: results,
    variables: vars,
    varDefLines,
  };
}

/**
 * Summarize compatible numeric values across a slice of evaluated lines (for selection totals).
 */
export function summarizeLineRange(linesSlice) {
  const vals = (linesSlice || [])
    .filter((l) => l && l.kind !== 'aggregate' && l.value?.kind === 'quantity')
    .map((l) => l.value);
  if (vals.length < 2) return null;

  const lastTyped = [...vals].reverse().find((v) => !isDimensionless(v.dims));
  const anchor = lastTyped || vals[vals.length - 1];
  const compatible = vals.filter((v) => dimsEqual(v.dims, anchor.dims));
  if (compatible.length < 2) return null;

  const sum = compatible.reduce((a, v) => a + v.value, 0);
  const avg = sum / compatible.length;
  return {
    count: compatible.length,
    sum: formatValue(makeQuantity(sum, anchor.dims, anchor.displayUnit)),
    avg: formatValue(makeQuantity(avg, anchor.dims, anchor.displayUnit)),
  };
}
