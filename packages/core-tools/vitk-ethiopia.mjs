// @ts-nocheck Food queries are free text. tests/core-tools.test.mjs covers them.
/**
 * Indexed trilingual Vitamin K consistency reference for Ethiopian staple foods.
 * Educational only. Not a dosing table. fullDumpMode returns the entire
 * catalog (v1.0 bloated-token trace). Default mode is a targeted lookup.
 */

export const DISCLAIMER = {
  en: "General food pattern only. Not a warfarin dose. Keep intake steady and confirm with your clinician.",
  am: "አጠቃላይ የምግብ ልምድ ብቻ ነው። የዋርፋሪን መጠን አይደለም። ልክዎን ያስቀጥሉ እና ሐኪምዎን ያማክሩ።",
  om: "Akkaataa nyaataa waliigalaa qofa. Doozii warfarin miti. Sirna kee itti fufi, ogeessa keessan gaafadhaa.",
};

const F = (food) => food;

export const FOODS = [
  F({
    id: "gomen",
    vitaminK: "high",
    names: { en: "Gomen (collard greens)", am: "ጎመን", om: "Raafuu" },
    keywords: ["gomen", "collard", "ጎመን", "raafuu", "kale", "greens"],
    notes: {
      en: "Leafy and vitamin-K dense. A usual bowl on fasting days or beyaynetu is fine when the portion stays similar week to week. Suddenly dropping greens or eating a much larger plate changes the pattern.",
      am: "ቅጠላ ቅጠል ሲሆን ቫይታሚን ኬ ከፍተኛ ነው። በጾም ወይም በበያይነቱ ላይ የተለመደው ሳህን መጠን ከሳምንት ሳምንት ተመሳሳይ ሆኖ ቢቀጥል ይሻላል። በድንገት ማቆም ወይም በጣም ማብዛት ልምዱን ይቀይራል።",
      om: "Raafuu vitamiinii Kii ol'aanaa qaba. Sahaan beekamaa torban torbaniin wal fakkaataa yoo ta'e gaariidha. Tasumaa dhaabuu yookaan baay'isuu sirna jijjiira.",
    },
  }),
  F({
    id: "tikil-gomen",
    vitaminK: "high",
    names: { en: "Tikil gomen (cabbage)", am: "ጥቅል ጎመን", om: "Kuubbii" },
    keywords: ["tikil", "cabbage", "ጥቅል", "kuubbii", "kuubii"],
    notes: {
      en: "Cabbage sits with the high-vitamin-K vegetables. Treat it like gomen: same rough amount across the week, not a feast one day and none the next.",
      am: "ጥቅል ጎመን ከፍተኛ ቫይታሚን ኬ ካላቸው አትክልቶች ጋር ይቆማል። እንደ ጎመን፣ በሳምንቱ ተመሳሳይ መጠን።",
      om: "Kuubbiin vitamiinii Kii ol'aanaa qaba. Akka raafuu, hamma wal fakkaatu torban keessatti.",
    },
  }),
  F({
    id: "shiro",
    vitaminK: "low",
    names: { en: "Shiro (chickpea stew)", am: "ሽሮ", om: "Shiroo" },
    keywords: ["shiro", "chickpea", "ሽሮ", "shiroo"],
    notes: {
      en: "Chickpea shiro is not a major vitamin K source next to leafy greens. It can stay a regular fasting staple without driving the vitamin K pattern.",
      am: "የሽምብራ ሽሮ ከቅጠል አትክልት ጋር ሲወዳደር ዋና የቫይታሚን ኬ ምንጭ አይደለም። የተለመደ የጾም ምግብ ሆኖ ሊቀጥል ይችላል።",
      om: "Shiroon shumburaa madana vitamiinii Kii guddaa miti. Nyaata soomaa beekamaa ta'ee itti fufuu danda'a.",
    },
  }),
  F({
    id: "teff-injera",
    vitaminK: "moderate",
    names: { en: "Teff injera", am: "የጤፍ እንጀራ", om: "Biddeena xeefii" },
    keywords: ["injera", "teff", "እንጀራ", "biddeena", "ጤፍ"],
    notes: {
      en: "Everyday teff injera contributes a moderate, steady background, not a spike like a large plate of gomen. The consistency point is the usual number of pieces, not cutting injera out.",
      am: "ዕለታዊ የጤፍ እንጀራ መካከለኛና የተረጋጋ አስተዋጽኦ አለው፣ እንደ ትልቅ ሳህን ጎመን ድንገተኛ አይደለም።",
      om: "Biddeenni xeefii guyyaa guyyaa giddu galeessaafi tasgabbaa'aadha, akka saanii raafuu guddaa hin ta'u.",
    },
  }),
  F({
    id: "green-chili",
    vitaminK: "low",
    names: { en: "Green chili (kariya)", am: "ቃሪያ", om: "Qaraa" },
    keywords: ["chili", "chilli", "kariya", "qariya", "ቃሪያ", "qaraa", "pepper"],
    notes: {
      en: "A green chili on injera or in selata is a small amount. It does not replace the leafy-green consistency question.",
      am: "በእንጀራ ወይም በሰላጣ ላይ ያለች ቃሪያ አነስተኛ መጠን ናት። የጎመንን ወጥነት ጥያቄ አትተካም።",
      om: "Qaraan biddeena yookaan salaata irratti hamma xiqqaadha.",
    },
  }),
  F({
    id: "selata",
    vitaminK: "high",
    names: { en: "Selata (green salad)", am: "ሰላጣ", om: "Salaataa" },
    keywords: ["selata", "salad", "lettuce", "ሰላጣ", "salaata"],
    notes: {
      en: "When selata is mostly lettuce or mixed greens it behaves like a high-vitamin-K plate. Tomato and onion alone are not the same as a large lettuce bed.",
      am: "ሰላጣው በአብዛኛው ሰላጣ ቅጠል ሲሆን እንደ ከፍተኛ ቫይታሚን ኬ ሳህን ይቆጠራል። ቲማቲምና ሽንኩርት ብቻ አንድ አይደሉም።",
      om: "Salaatni baay'een baalaa yoo ta'e vitamiinii Kii ol'aanaadha. Timaatimiifi qullubbiin qofaa wal fakkaatu miti.",
    },
  }),
  F({
    id: "moringa",
    vitaminK: "high",
    names: { en: "Moringa (shiferaw)", am: "ሺፈራው", om: "Shiferaw" },
    keywords: ["moringa", "shiferaw", "ሺፈራው"],
    notes: {
      en: "Moringa leaves are very vitamin-K dense. A new daily tea or a sudden large serving is a pattern change worth telling the clinic about, not a reason to self-adjust a dose.",
      am: "የሺፈራው ቅጠል ቫይታሚን ኬ በጣም ከፍተኛ ነው። አዲስ ዕለታዊ ሻይ ወይም ድንገተኛ ትልቅ መጠን ለክሊኒኩ ይነገራል፣ መጠን እራስዎ አይቀይሩ።",
      om: "Baalli shiferaw vitamiinii Kii baay'ee ol'aanaadha. Shayii haaraa yookaan tajaajila guddaa tasaa kilinikii himi, doozii ofiin hin jijjiirin.",
    },
  }),
  F({
    id: "misir",
    vitaminK: "low",
    names: { en: "Misir wot (lentil stew)", am: "ምስር ወጥ", om: "Misiraa" },
    keywords: ["misir", "lentil", "ምስር", "misiraa"],
    notes: {
      en: "Red lentils are a low vitamin K fasting dish relative to gomen. Useful as the steady base of a plate.",
      am: "ቀይ ምስር ከጎመን አንጻር ዝቅተኛ ቫይታሚን ኬ ያለው የጾም ምግብ ነው።",
      om: "Misirri diimaan vitamiinii Kii raafuu caalaa gadi aanaadha.",
    },
  }),
  F({
    id: "doro-wot",
    vitaminK: "low",
    names: { en: "Doro wot", am: "ዶሮ ወጥ", om: "Ittoo lukkuu" },
    keywords: ["doro", "chicken", "ዶሮ", "lukkuu"],
    notes: {
      en: "Chicken stew with egg is not the vitamin K driver. Berbere and niter kibbeh do not turn it into a leafy-green equivalent.",
      am: "የዶሮ ወጥ ከእንቁላል ጋር የቫይታሚን ኬ ዋና ምንጭ አይደለም።",
      om: "Itti lukkuu fi killeen madana vitamiinii Kii miti.",
    },
  }),
  F({
    id: "kitfo",
    vitaminK: "low",
    names: { en: "Kitfo", am: "ክትፎ", om: "Kitfoo" },
    keywords: ["kitfo", "ክትፎ", "kitfoo", "minced"],
    notes: {
      en: "Minced beef with kibbeh is low in vitamin K. This note is not a comment on how cooked it should be.",
      am: "ክትፎ ከቅቤ ጋር ቫይታሚን ኬ ዝቅተኛ ነው። ይህ ማስታወሻ ስለ ዕህል ደረጃ አይደለም።",
      om: "Kitfoon vitamiinii Kii gadi aanaa qaba.",
    },
  }),
  F({
    id: "buna",
    vitaminK: "low",
    names: { en: "Buna (coffee)", am: "ቡና", om: "Buna" },
    keywords: ["buna", "coffee", "ቡና"],
    notes: {
      en: "Coffee ceremony cups are negligible for vitamin K. They matter more for sleep, blood pressure chats, and what is eaten alongside them.",
      am: "የቡና ሥነ ሥርዓት ስኒዎች ለቫይታሚን ኬ ቸል ይባላሉ።",
      om: "Sinii bunaa vitamiinii Kii irratti baay'ee hin dhiibbu.",
    },
  }),
  F({
    id: "avocado",
    vitaminK: "moderate",
    names: { en: "Avocado", am: "አቮካዶ", om: "Avokaadoo" },
    keywords: ["avocado", "አቮካዶ", "avokaado"],
    notes: {
      en: "Avocado is a moderate, portion-sensitive food. One usual piece is different from starting a large daily smoothie.",
      am: "አቮካዶ መካከለኛ ነው። የተለመደ ቁራሽ ከዕለታዊ ትልቅ ስሙዚ የተለየ ነው።",
      om: "Avokaadoon giddu galeessadha. Kutaan beekamaan fi smuutii guddaan adda adda.",
    },
  }),
  F({
    id: "beyaynetu",
    vitaminK: "moderate",
    names: { en: "Beyaynetu platter", am: "በያይነቱ", om: "Beyaynetuu" },
    keywords: ["beyaynetu", "በያይነቱ", "fasting platter", "beyaynet"],
    notes: {
      en: "A beyaynetu plate mixes low-K stews (shiro, misir) with high-K greens (gomen). The greens on that plate are the consistency piece, not the injera underneath.",
      am: "በያይነቱ ዝቅተኛ ኬ ወጦችን (ሽሮ፣ ምስር) ከከፍተኛ ኬ ጎመን ጋር ይቀላቅላል። ወጥነቱ በጎመኑ ላይ ነው።",
      om: "Beyaynetuun shiroofi misiraa raafuu waliin makaa. Walsimsiinsa raafuu irratti.",
    },
  }),
  F({
    id: "niter-kibbeh",
    vitaminK: "low",
    names: { en: "Niter kibbeh (spiced butter)", am: "ንጥር ቅቤ", om: "Dhadhaa qoraasa" },
    keywords: ["kibbeh", "niter", "butter", "ቅቤ", "dhadhaa"],
    notes: {
      en: "Spiced clarified butter is not a meaningful vitamin K source. Consistency advice here is about the greens it is poured over.",
      am: "ንጥር ቅቤ ትርጉም ያለው የቫይታሚን ኬ ምንጭ አይደለም።",
      om: "Dhadhaan qoraasaa madana vitamiinii Kii miti.",
    },
  }),
  F({
    id: "eggs",
    vitaminK: "low",
    names: { en: "Eggs", am: "እንቁላል", om: "Killee" },
    keywords: ["egg", "eggs", "እንቁላል", "killee"],
    notes: {
      en: "Eggs, including the egg in doro wot, are a low vitamin K food.",
      am: "እንቁላል፣ በዶሮ ወጥ ውስጥ ያለውን ጨምሮ፣ ዝቅተኛ ቫይታሚን ኬ ነው።",
      om: "Killeen, kan ittoo lukkuu keessaa dabalatee, vitamiinii Kii gadi aanaadha.",
    },
  }),
  F({
    id: "beet-greens",
    vitaminK: "high",
    names: { en: "Beet greens (qey sir leaves)", am: "የቀይ ስር ቅጠል", om: "Baala hundee diimaa" },
    keywords: ["beet", "qey sir", "ቀይ ስር", "beet greens"],
    notes: {
      en: "The beet root is not the same as a plate of its leaves. The leaves are high in vitamin K and belong with gomen in the consistency conversation.",
      am: "የቀይ ስር ሥሩ ከቅጠሉ ሳህን ጋር አንድ አይደለም። ቅጠሉ ከፍተኛ ቫይታሚን ኬ አለው።",
      om: "Hundeen diimaan fi baalli isaa tokko miti. Baalli vitamiinii Kii ol'aanaa qaba.",
    },
  }),
];

const BY_ID = new Map(FOODS.map((food) => [food.id, food]));

function approxTokens(value) {
  return Math.ceil(JSON.stringify(value).length / 4);
}

function compact(food, language) {
  const lang = language === "am" || language === "om" ? language : "en";
  return {
    id: food.id,
    name: food.names[lang],
    nameEn: food.names.en,
    vitaminK: food.vitaminK,
    note: food.notes[lang],
  };
}

/**
 * @param {string | { text?: string, id?: string, language?: string, vitaminK?: string }} query
 * @param {{ fullDumpMode?: boolean, language?: string }} [options]
 */
export function queryVitaminK(query = "", options = {}) {
  const language = options.language || (typeof query === "object" ? query.language : undefined) || "en";
  if (options.fullDumpMode === true) {
    const foods = FOODS.map((food) => ({
      id: food.id,
      vitaminK: food.vitaminK,
      names: food.names,
      keywords: food.keywords,
      notes: food.notes,
      disclaimer: DISCLAIMER,
    }));
    const payload = {
      mode: "full",
      fullDumpMode: true,
      matchCount: foods.length,
      foods,
      disclaimer: DISCLAIMER,
      digest: null,
    };
    payload.charLength = JSON.stringify(payload).length;
    payload.approxTokens = approxTokens(payload);
    return payload;
  }

  const spec = typeof query === "string" ? { text: query } : { ...query };
  const text = (spec.text ?? spec.query ?? "").trim().toLowerCase();
  const id = spec.id ? String(spec.id).toLowerCase() : "";
  const band = spec.vitaminK ? String(spec.vitaminK).toLowerCase() : "";

  let matches = FOODS.slice();
  if (id) {
    matches = matches.filter((food) => food.id === id);
  }
  if (band) {
    matches = matches.filter((food) => food.vitaminK === band);
  }
  if (text) {
    const exact = matches.filter((food) => {
      const tokens = [food.id, ...food.keywords].map((token) => token.toLowerCase());
      return tokens.includes(text);
    });
    matches = exact.length > 0
      ? exact
      : matches.filter((food) => {
          const hay = [food.id, food.names.en, food.names.am, food.names.om, ...food.keywords]
            .join(" ")
            .toLowerCase();
          return text.split(/\s+/).every((word) => hay.includes(word)) || hay.includes(text);
        });
  }
  if (!id && !band && !text) {
    matches = [];
  }

  const foods = matches.map((food) => compact(food, language));
  const digest = foods.map((food) => `${food.id}:${food.vitaminK}`).join(",");
  const payload = {
    mode: "indexed",
    fullDumpMode: false,
    language,
    matchCount: foods.length,
    foods,
    digest,
    disclaimer: DISCLAIMER[language] || DISCLAIMER.en,
  };
  payload.charLength = JSON.stringify(payload).length;
  payload.approxTokens = approxTokens(payload);
  return payload;
}

export function getFood(id) {
  return BY_ID.get(id) ?? null;
}
