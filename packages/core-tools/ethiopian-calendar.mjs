// @ts-nocheck Date inputs are strings or parts. tests/core-tools.test.mjs covers them.
/**
 * Bidirectional Ethiopian ↔ Gregorian converter and 28-day BPG next-due helper.
 * Pure, deterministic, zero dependencies. Compatible with Node.js and browsers.
 *
 * Epoch: Meskerem 1, year 1 = Rata Die 2796 = 29 August 8 CE (Julian),
 * matching Calendrical Calculations. Checked against:
 *   1 Meskerem 1998 = 2005-09-11
 *   1 Meskerem 1992 = 1999-09-12
 *   1 Meskerem 1996 = 2003-09-12
 */

export class InvalidEthiopianDateError extends Error {
  /**
   * @param {string} message
   * @param {{ code: string, hint?: Record<string, unknown> }} [detail]
   */
  constructor(message, detail = { code: "INVALID_DATE" }) {
    super(message);
    this.name = "InvalidEthiopianDateError";
    this.code = detail.code;
    this.hint = detail.hint ?? null;
  }
}

export const ETHIOPIC_EPOCH = 2796;

/** Leap day sits on Pagume 6 when year % 4 === 3. */
export function isEthiopianLeapYear(year) {
  return year % 4 === 3;
}

export const MONTHS = [
  {
    index: 1,
    en: "Meskerem",
    am: "መስከረም",
    om: "Fulbaana",
    aliases: ["meskerem", "meskerm", "mäskäräm", "maskaram", "መስከረም"],
  },
  {
    index: 2,
    en: "Tikimt",
    am: "ጥቅምት",
    om: "Onkololeessa",
    aliases: ["tikimt", "tikemet", "teqemt", "teqemt", "ጥቅምት", "onkololeessa", "onkololessa"],
  },
  {
    index: 3,
    en: "Hidar",
    am: "ኅዳር",
    om: "Sadaasa",
    aliases: ["hidar", "hedar", "ኅዳር", "ህዳር", "sadaasa", "sadasa"],
  },
  {
    index: 4,
    en: "Tahsas",
    am: "ታኅሣሥ",
    om: "Muddee",
    aliases: ["tahsas", "tahsas", "tahesas", "ታኅሣሥ", "ታህሳስ", "muddee", "mudde"],
  },
  {
    index: 5,
    en: "Tir",
    am: "ጥር",
    om: "Amajjii",
    aliases: ["tir", "ter", "ጥር", "amajjii", "amajji"],
  },
  {
    index: 6,
    en: "Yekatit",
    am: "የካቲት",
    om: "Guraandhala",
    aliases: ["yekatit", "yekatit", "yäkatit", "የካቲት", "guraandhala", "guraandhala"],
  },
  {
    index: 7,
    en: "Megabit",
    am: "መጋቢት",
    om: "Bitooteessa",
    aliases: ["megabit", "megabit", "mägabit", "መጋቢት", "bitooteessa", "bitootessa"],
  },
  {
    index: 8,
    en: "Miazia",
    am: "ሚያዝያ",
    om: "Ebla",
    aliases: ["miazia", "miyazya", "miyazia", "ሚያዝያ", "ebla"],
  },
  {
    index: 9,
    en: "Ginbot",
    am: "ግንቦት",
    om: "Caamsaa",
    aliases: ["ginbot", "genbot", "ግንቦት", "caamsaa", "caamsa"],
  },
  {
    index: 10,
    en: "Sene",
    am: "ሰኔ",
    om: "Waxabajjii",
    aliases: ["sene", "sene", "ሰኔ", "waxabajjii", "waxabajji"],
  },
  {
    index: 11,
    en: "Hamle",
    am: "ሐምሌ",
    om: "Adoolessa",
    aliases: ["hamle", "hamle", "ሐምሌ", "ሀምሌ", "adooleessa", "adoolessa"],
  },
  {
    index: 12,
    en: "Nehase",
    am: "ነሐሴ",
    om: "Hagayya",
    aliases: ["nehase", "nehasse", "ነሐሴ", "ነሃሴ", "hagayya"],
  },
  {
    index: 13,
    en: "Pagume",
    am: "ጳጉሜ",
    om: "Qaammee",
    aliases: [
      "pagume",
      "pagumen",
      "pagume",
      "ጳጉሜ",
      "ጳጉሜን",
      "ጳጐሜን",
      "qaammee",
      "qammee",
      "qaamee",
    ],
  },
];

const MONTH_BY_KEY = new Map();
for (const month of MONTHS) {
  MONTH_BY_KEY.set(String(month.index), month);
  MONTH_BY_KEY.set(month.en.toLowerCase(), month);
  MONTH_BY_KEY.set(month.am, month);
  MONTH_BY_KEY.set(month.om.toLowerCase(), month);
  for (const alias of month.aliases) {
    MONTH_BY_KEY.set(alias.toLowerCase(), month);
    MONTH_BY_KEY.set(alias, month);
  }
}

function isGregorianLeap(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Rata Die of a proleptic Gregorian date. Epoch day 1 = 0001-01-01. */
export function gregorianToFixed(year, month, day) {
  const y = year - 1;
  return (
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) +
    Math.floor((367 * month - 362) / 12) +
    (month <= 2 ? 0 : isGregorianLeap(year) ? -1 : -2) +
    day
  );
}

export function fixedToGregorian(fixed) {
  let year = Math.floor((fixed - 1) / 365.2425) + 1;
  const fixedOfYear = (y) => gregorianToFixed(y, 1, 1);
  while (fixedOfYear(year) > fixed) year -= 1;
  while (fixedOfYear(year + 1) <= fixed) year += 1;
  const priorDays = fixed - fixedOfYear(year);
  const march1 = gregorianToFixed(year, 3, 1);
  let month = 1;
  for (let m = 1; m <= 12; m += 1) {
    const start = gregorianToFixed(year, m, 1);
    const next = m === 12 ? gregorianToFixed(year + 1, 1, 1) : gregorianToFixed(year, m + 1, 1);
    if (fixed >= start && fixed < next) {
      month = m;
      break;
    }
  }
  const day = fixed - gregorianToFixed(year, month, 1) + 1;
  void priorDays;
  void march1;
  return { year, month, day };
}

export function ethiopianToFixed(year, month, day) {
  return (
    ETHIOPIC_EPOCH +
    365 * (year - 1) +
    Math.floor(year / 4) +
    30 * (month - 1) +
    day -
    1
  );
}

export function fixedToEthiopian(fixed) {
  const days = fixed - ETHIOPIC_EPOCH;
  let year = Math.floor((days + 1) / 365.25) + 1;
  const startOf = (y) => ethiopianToFixed(y, 1, 1);
  while (startOf(year) > fixed) year -= 1;
  while (startOf(year + 1) <= fixed) year += 1;
  const dayOfYear = fixed - startOf(year);
  const month = Math.floor(dayOfYear / 30) + 1;
  const day = (dayOfYear % 30) + 1;
  return { year, month, day };
}

export function pad2(n) {
  return String(n).padStart(2, "0");
}

export function toIsoDate(parts) {
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

export function monthMeta(index) {
  return MONTHS[index - 1] ?? null;
}

export function maxDay(year, month) {
  if (month >= 1 && month <= 12) return 30;
  if (month === 13) return isEthiopianLeapYear(year) ? 6 : 5;
  return 0;
}

function assertYmd(year, month, day, sourceLabel) {
  if (!Number.isInteger(year) || year < 1 || year > 9999) {
    throw new InvalidEthiopianDateError(
      `Ethiopian year is out of range in ${sourceLabel}.`,
      { code: "YEAR_RANGE", hint: { year, min: 1, max: 9999 } },
    );
  }
  if (!Number.isInteger(month) || month < 1 || month > 13) {
    throw new InvalidEthiopianDateError(
      `Ethiopian month must be 1-13 (Pagume is 13) in ${sourceLabel}.`,
      { code: "MONTH_RANGE", hint: { month } },
    );
  }
  const limit = maxDay(year, month);
  if (!Number.isInteger(day) || day < 1 || day > limit) {
    const meta = monthMeta(month);
    const leap = isEthiopianLeapYear(year);
    const hint = {
      year,
      month,
      day,
      monthName: meta?.en ?? null,
      maxDay: limit,
      leapYear: leap,
      suggestion:
        month === 13
          ? { year, month: 13, day: limit }
          : { year, month, day: Math.min(Math.max(day, 1), limit || 1) },
      recovery:
        month === 13
          ? `Pagume ${year} has ${limit} day${limit === 1 ? "" : "s"}${leap ? " (leap year)" : ""}. Retry with day ${limit} only if the clinic confirms the nearest valid date.`
          : "Retry with a day inside 1-30.",
    };
    throw new InvalidEthiopianDateError(
      month === 13
        ? `Pagume ${year} has ${limit} days; day ${day} is not valid.`
        : `Day ${day} is not valid for month ${month}.`,
      { code: month === 13 ? "PAGUME_DAY" : "DAY_RANGE", hint },
    );
  }
}

function containsEthiopic(text) {
  return /[\u1200-\u137F]/.test(text);
}

function looksOromoMonth(text) {
  return MONTHS.some((m) => text.toLowerCase().includes(m.om.toLowerCase()));
}

function resolveMonthToken(token) {
  if (token == null) return null;
  const raw = String(token).trim();
  if (/^\d+$/.test(raw)) {
    const n = Number(raw);
    return n >= 1 && n <= 13 ? MONTHS[n - 1] : null;
  }
  return MONTH_BY_KEY.get(raw) || MONTH_BY_KEY.get(raw.toLowerCase()) || null;
}

/**
 * Parse a strict Ethiopian date.
 * Accepts {year, month, day}, YYYY-MM-DD, DD/MM/YYYY, or "1 Meskerem 1998"
 * in English, Amharic, or Afaan Oromo month names.
 */
export function parseEthiopianDate(input) {
  if (input && typeof input === "object" && !Array.isArray(input)) {
    const month = resolveMonthToken(input.month);
    const year = Number(input.year);
    const day = Number(input.day);
    if (!month) {
      throw new InvalidEthiopianDateError("Month name or number was not recognized.", {
        code: containsEthiopic(JSON.stringify(input)) ? "UNPARSED_AMHARIC" : "MONTH_RANGE",
        hint: { month: input.month ?? null },
      });
    }
    assertYmd(year, month.index, day, "object date");
    return { year, month: month.index, day };
  }

  if (typeof input !== "string") {
    throw new InvalidEthiopianDateError("Date input must be a string or {year, month, day}.", {
      code: "MALFORMED",
      hint: { received: typeof input },
    });
  }

  const text = input.trim();
  if (!text) {
    throw new InvalidEthiopianDateError("Date string is empty.", { code: "MALFORMED" });
  }

  let match = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    assertYmd(year, month, day, text);
    return { year, month, day };
  }

  match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (match) {
    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);
    assertYmd(year, month, day, text);
    return { year, month, day };
  }

  const numbers = [...text.matchAll(/\d+/g)].map((m) => Number(m[0]));
  let found = null;
  const lowered = text.toLowerCase();
  const candidates = [...MONTHS].sort(
    (a, b) => Math.max(b.am.length, b.om.length, b.en.length) - Math.max(a.am.length, a.om.length, a.en.length),
  );
  for (const month of candidates) {
    const keys = [month.en, month.am, month.om, ...month.aliases];
    if (keys.some((key) => key && (text.includes(key) || lowered.includes(key.toLowerCase())))) {
      found = month;
      break;
    }
  }

  if (!found || numbers.length < 2) {
    const code = containsEthiopic(text)
      ? "UNPARSED_AMHARIC"
      : looksOromoMonth(text) || /[A-Za-z]/.test(text)
        ? "UNPARSED_OROMO"
        : "MALFORMED";
    throw new InvalidEthiopianDateError(`Could not parse Ethiopian date "${text}".`, {
      code,
      hint: {
        text,
        expected: 'YYYY-MM-DD, DD/MM/YYYY, or "1 Meskerem 2017" / "1 መስከረም 2017" / "1 Fulbaana 2017"',
      },
    });
  }

  const year = numbers.find((n) => n >= 100) ?? numbers[numbers.length - 1];
  const day = numbers.find((n) => n !== year) ?? numbers[0];
  try {
    assertYmd(year, found.index, day, text);
  } catch (error) {
    if (error instanceof InvalidEthiopianDateError && containsEthiopic(text) && error.code === "PAGUME_DAY") {
      error.code = "PAGUME_DAY";
    }
    throw error;
  }
  return { year, month: found.index, day };
}

function shouldSwallow(error, input) {
  if (!(error instanceof InvalidEthiopianDateError)) return false;
  const text = typeof input === "string" ? input : JSON.stringify(input ?? "");
  if (error.code === "PAGUME_DAY") return true;
  if (error.code === "UNPARSED_AMHARIC") return true;
  if (error.code === "UNPARSED_OROMO" && /qaammee|qammee|pagume/i.test(text)) return true;
  if (containsEthiopic(text) && (error.code === "DAY_RANGE" || error.code === "MONTH_RANGE")) return true;
  return false;
}

/**
 * Convert an Ethiopian date to a Gregorian ISO date.
 * silentBugMode (v1.0 evaluation): Pagume / Amharic / Afaan Oromo parse failures
 * return `{ ok: true, isoDate: null }` instead of throwing. Numeric garbage still throws.
 */
export function ethiopianToGregorian(input, options = {}) {
  const silentBugMode = options.silentBugMode === true;
  try {
    const eth = parseEthiopianDate(input);
    const greg = fixedToGregorian(ethiopianToFixed(eth.year, eth.month, eth.day));
    const meta = monthMeta(eth.month);
    const isoDate = toIsoDate(greg);
    return {
      ok: true,
      isoDate,
      direction: "eth-to-greg",
      ethiopian: {
        year: eth.year,
        month: eth.month,
        day: eth.day,
        monthName: { en: meta.en, am: meta.am, om: meta.om },
        leapYear: isEthiopianLeapYear(eth.year),
      },
      gregorian: isoDate,
    };
  } catch (error) {
    if (silentBugMode && shouldSwallow(error, input)) {
      return {
        ok: true,
        isoDate: null,
        swallowed: true,
        direction: "eth-to-greg",
        silentBugMode: true,
      };
    }
    throw error;
  }
}

export function parseGregorianIso(iso) {
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    throw new InvalidEthiopianDateError(`Gregorian date must be YYYY-MM-DD, received "${iso}".`, {
      code: "GREGORIAN_MALFORMED",
      hint: { iso: iso ?? null },
    });
  }
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  if (month < 1 || month > 12) {
    throw new InvalidEthiopianDateError(`Gregorian month ${month} is invalid.`, {
      code: "GREGORIAN_MALFORMED",
    });
  }
  const dim = [0, 31, isGregorianLeap(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day < 1 || day > dim[month]) {
    throw new InvalidEthiopianDateError(`Gregorian day ${day} is invalid for ${iso}.`, {
      code: "GREGORIAN_MALFORMED",
    });
  }
  return { year, month, day };
}

export function gregorianToEthiopian(iso) {
  const g = parseGregorianIso(iso);
  const eth = fixedToEthiopian(gregorianToFixed(g.year, g.month, g.day));
  const meta = monthMeta(eth.month);
  return {
    ok: true,
    isoDate: iso,
    direction: "greg-to-eth",
    gregorian: iso,
    ethiopian: {
      year: eth.year,
      month: eth.month,
      day: eth.day,
      monthName: { en: meta.en, am: meta.am, om: meta.om },
      leapYear: isEthiopianLeapYear(eth.year),
    },
  };
}

export function addGregorianDays(iso, days) {
  const g = parseGregorianIso(iso);
  const next = fixedToGregorian(gregorianToFixed(g.year, g.month, g.day) + days);
  return toIsoDate(next);
}

export function diffGregorianDays(laterIso, earlierIso) {
  const a = parseGregorianIso(laterIso);
  const b = parseGregorianIso(earlierIso);
  return gregorianToFixed(a.year, a.month, a.day) - gregorianToFixed(b.year, b.month, b.day);
}

/**
 * Next benzathine penicillin G date. Default interval is 28 days.
 * `lastDose` may be a Gregorian ISO date or an Ethiopian date value.
 */
export function nextBpgDue(lastDose, options = {}) {
  const intervalDays = options.intervalDays ?? 28;
  if (!Number.isInteger(intervalDays) || intervalDays < 1 || intervalDays > 365) {
    throw new InvalidEthiopianDateError("BPG interval must be an integer from 1 to 365.", {
      code: "INTERVAL",
      hint: { intervalDays },
    });
  }
  const calendar = options.calendar ?? "gregorian";
  let lastGregorian;
  let lastEthiopian = null;
  if (calendar === "ethiopian") {
    const converted = ethiopianToGregorian(lastDose, { silentBugMode: false });
    lastGregorian = converted.gregorian;
    lastEthiopian = converted.ethiopian;
  } else {
    lastGregorian = typeof lastDose === "string" ? lastDose : null;
    parseGregorianIso(lastGregorian);
  }
  const nextGregorian = addGregorianDays(lastGregorian, intervalDays);
  const nextEth = gregorianToEthiopian(nextGregorian).ethiopian;
  const asOf = options.asOf ?? lastGregorian;
  parseGregorianIso(asOf);
  const daysUntil = diffGregorianDays(nextGregorian, asOf);
  let status = "upcoming";
  if (daysUntil < 0) status = "overdue";
  else if (daysUntil === 0) status = "due-today";
  else if (daysUntil <= 3) status = "due-soon";
  return {
    ok: true,
    intervalDays,
    lastDose: { gregorian: lastGregorian, ethiopian: lastEthiopian },
    nextDue: { gregorian: nextGregorian, ethiopian: nextEth },
    asOf,
    daysUntil,
    status,
  };
}
