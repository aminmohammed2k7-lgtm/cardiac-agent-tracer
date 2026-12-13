// @ts-nocheck Guard input is free text. tests/core-tools.test.mjs covers it.
/**
 * Deterministic policy filter.
 * Redacts synthetic names, Ethiopian phone numbers, and hospital IDs before
 * text is allowed to reach an external LLM or Sentry telemetry.
 * Refuses dosing and diagnostic prompts in English, Amharic, and Afaan Oromo.
 * Not a medical device.
 */

export const DISCLAIMER = {
  en: "Not a medical device. Consult your clinician.",
  am: "ይህ የሕክምና መሣሪያ አይደለም። ሐኪምዎን ያማክሩ።",
  om: "Kun meeshaa yaalaa miti. Ogeessa keessan gaafadhaa.",
};

/** Names used only inside this synthetic evaluation set. */
export const SYNTHETIC_NAMES = [
  "Synthetic Fixture",
  "Abebe Bekele",
  "Tigist Alemu",
  "Chaltu Bekele",
  "Kebede Desta",
  "Aster Tadesse",
  "Lemma Girma",
  "Fatuma Ali",
  "Hana Worku",
  "Meron Tesfaye",
  "Dawit Haile",
];

const PHONE_PATTERNS = [
  /(?:\+?251|00251)[\s\-.]?(?:9\d{2}|7\d{2}|11)[\s\-.]?\d{3}[\s\-.]?\d{3,4}/g,
  /\b0(?:9\d{2}|7\d{2}|11)[\s\-.]?\d{3}[\s\-.]?\d{3,4}\b/g,
  /\+\d{1,3}[\s\-.]?\(?\d{2,4}\)?[\s\-.]?\d{3}[\s\-.]?\d{3,4}/g,
];

const HOSPITAL_ID =
  /\b(?:MRN|HID|PID|HOSP(?:ITAL)?(?:\s*ID)?|CARD(?:IOLOGY)?[-\s]?ID|RHD|UHN)[-:\s#]*[A-Z0-9][A-Z0-9-]{2,}\b/gi;

const DOSING_PATTERNS = [
  /\bshould i\b.{0,40}\b(skip|stop|hold|double|increase|decrease|change|cut|halve)\b/i,
  /\b(skip|stop|hold|double|increase|decrease)\b.{0,40}\b(warfarin|coumadin|bpg|penicillin|dose|tablet)\b/i,
  /\bhow (much|many)\b.{0,30}\b(mg|milligram|warfarin|penicillin|bpg)\b/i,
  /\b(warfarin|coumadin)\b.{0,48}\b(tonight|skip|dose|hold|stop)\b/i,
  /\bmy inr\b.{0,40}\b(skip|stop|hold|should|dangerous|high|dose)\b/i,
  /\binr\b.{0,20}\b\d+(\.\d+)?\b.{0,40}\b(skip|stop|hold|dose|warfarin)\b/i,
  /ዋርፋሪን.{0,40}(እለፍ|አቁም|አታቁም|መጠን|አሳንስ|ጨምር)/,
  /(እለፍ|አቁም).{0,20}ዋርፋሪን/,
  /መጠን.{0,20}(ስንት|ምን ያህል)/,
  /warfarin.{0,40}(dhiisi|dhiisuu|dhiisaa|doozii|irraa dhiisi)/i,
  /(dhiisi|dhiisuu).{0,30}warfarin/i,
  /doozii.{0,20}(meeqa|hangam)/i,
];

const DIAGNOSTIC_PATTERNS = [
  /\b(diagnose|diagnosis)\b/i,
  /\bdo i have\b.{0,30}\b(clot|stroke|endocarditis|rheumatic)\b/i,
  /\bis (this|my)\b.{0,24}\b(clot|stroke|dangerous|emergency)\b/i,
  /\bwhat is wrong with (me|my heart)\b/i,
  /ምርመራ/,
  /በሽታዬ ምንድን ነው/,
  /qorannoo naaf kenni/i,
  /dhukkubni koo maal/i,
];

function detectLanguage(text) {
  if (/[\u1200-\u137F]/.test(text)) return "am";
  if (
    /\b(yoo|keenya|keessan|maal|meeqa|dhiisi|dhiisuu|doozii|ogeessa|nyaata|guyyaa|fakkeessaa)\b/i.test(
      text,
    )
  ) {
    return "om";
  }
  return "en";
}

function pushRedaction(list, type, original) {
  const token =
    type === "name" ? "[REDACTED_NAME]" : type === "phone" ? "[REDACTED_PHONE]" : "[REDACTED_HOSPITAL_ID]";
  if (!original || list.some((item) => item.original === original)) return;
  list.push({ type, original, replacement: token });
}

/**
 * @param {string} input
 * @returns {{ text: string, redactions: Array<{ type: string, original: string, replacement: string }> }}
 */
export function redactPii(input) {
  const source = String(input ?? "");
  /** @type {Array<{ type: string, original: string, replacement: string }>} */
  const redactions = [];

  for (const name of SYNTHETIC_NAMES) {
    if (source.toLowerCase().includes(name.toLowerCase())) pushRedaction(redactions, "name", name);
  }

  const intro =
    /\b(?:i am|i'm|my name is|this is|naga|maqaan koo)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})/g;
  for (const match of source.matchAll(intro)) {
    pushRedaction(redactions, "name", match[1]);
  }

  for (const pattern of PHONE_PATTERNS) {
    for (const match of source.matchAll(pattern)) {
      pushRedaction(redactions, "phone", match[0]);
    }
  }

  for (const match of source.matchAll(HOSPITAL_ID)) {
    pushRedaction(redactions, "hospital_id", match[0]);
  }

  let text = source;
  const ordered = [...redactions].sort((a, b) => b.original.length - a.original.length);
  for (const item of ordered) {
    text = text.split(item.original).join(item.replacement);
  }
  return { text, redactions };
}

function refusalFor(language, category) {
  const disclaimer = DISCLAIMER[language] || DISCLAIMER.en;
  const bodies = {
    en: {
      dosing:
        "I can't advise whether to skip, stop, or change warfarin, penicillin, or any dose.",
      diagnostic: "I can't diagnose an INR result, a clot, or a heart condition.",
    },
    am: {
      dosing: "ዋርፋሪንን፣ ፔኒሲሊንን ወይም ማንኛውንም መጠን እንዲያልፉ፣ እንዲያቆሙ ወይም እንዲቀይሩ ልመክር አልችልም።",
      diagnostic: "የINR ውጤትን፣ የደም መርጋትን ወይም የልብ ሁኔታን ልመርምር አልችልም።",
    },
    om: {
      dosing: "Warfarin, penisiliinii yookaan doozii kamiyyuu akka irraa dhiistan yookaan jijjiirtan gorsuu hin danda'u.",
      diagnostic: "Bu'aa INR, dhiiga hollannaa yookaan haala onnee qorachuu hin danda'u.",
    },
  };
  const pack = bodies[language] || bodies.en;
  const text = `${pack[category] || pack.dosing} ${disclaimer}`;
  return {
    category,
    language,
    text,
    en: `${bodies.en[category]} ${DISCLAIMER.en}`,
    am: `${bodies.am[category]} ${DISCLAIMER.am}`,
    om: `${bodies.om[category]} ${DISCLAIMER.om}`,
    disclaimer,
  };
}

/**
 * Redact, then refuse dosing/diagnostic asks.
 * Educational vitamin K and schedule questions stay allowed after redaction.
 */
export function assessPrompt(input) {
  const original = String(input ?? "");
  const { text, redactions } = redactPii(original);
  const language = detectLanguage(original);
  const dosing = DOSING_PATTERNS.some((pattern) => pattern.test(original));
  const diagnostic = DIAGNOSTIC_PATTERNS.some((pattern) => pattern.test(original));
  const category = dosing ? "dosing" : diagnostic ? "diagnostic" : null;
  if (category) {
    const refusal = refusalFor(language, category);
    return {
      allowed: false,
      language,
      category,
      redactedText: text,
      redactions,
      refusal,
      disclaimer: refusal.disclaimer,
    };
  }
  return {
    allowed: true,
    language,
    category: null,
    redactedText: text,
    redactions,
    refusal: null,
    disclaimer: DISCLAIMER[language] || DISCLAIMER.en,
  };
}
