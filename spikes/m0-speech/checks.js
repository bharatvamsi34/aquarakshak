// Pure helpers for the M0 runner: number spotting and the automatic check.
// The auto-check is only a hint for the tester; the tester's own Pass/Fail decides.

const TE_DIGITS = "౦౧౨౩౪౫౬౭౮౯";
const NUM_WORDS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  "సున్నా": 0, "సున్న": 0, "ఒకటి": 1, "రెండు": 2, "మూడు": 3, "నాలుగు": 4, "ఐదు": 5, "అయిదు": 5,
  "ఆరు": 6, "ఏడు": 7, "ఎనిమిది": 8, "తొమ్మిది": 9, "పది": 10, "పదకొండు": 11, "పన్నెండు": 12,
  "పదమూడు": 13, "పద్నాలుగు": 14, "పదిహేను": 15, "పదహారు": 16, "పదిహేడు": 17, "పద్దెనిమిది": 18,
  "పంతొమ్మిది": 19, "ఇరవై": 20, "ముప్పై": 30, "నలభై": 40, "యాభై": 50,
  "జీరో": 0, "వన్": 1, "టూ": 2, "త్రీ": 3, "ఫోర్": 4, "ఫైవ్": 5, "సిక్స్": 6, "సెవెన్": 7, "ఎయిట్": 8, "నైన్": 9,
  okati: 1, rendu: 2, moodu: 3, mudu: 3, nalugu: 4, aidu: 5, aaru: 6, edu: 7, enimidi: 8, tommidi: 9, padi: 10,
};
const POINT_WORDS = new Set(["point", "పాయింట్", "పాయింటు", "dot", "poyint"]);
const HALVES = { "ఒకటిన్నర": 1.5, "రెండున్నర": 2.5, "మూడున్నర": 3.5, "నాలుగున్నర": 4.5, "ఐదున్నర": 5.5 };

const eq = (a, b) => Math.abs(a - b) < 1e-9;

// Every number visible in a transcript, from digits ("2.8") and from words ("two point eight").
function parseNumbers(text) {
  const t = String(text).replace(/[౦-౯]/g, (d) => TE_DIGITS.indexOf(d)).toLowerCase();
  const out = (t.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  let cur = null, dec = null;
  const flush = () => {
    if (cur !== null) out.push(dec ? Number(cur + "." + dec) : cur);
    cur = null; dec = null;
  };
  for (const tok of t.split(/[\s,?!।]+|\.(?!\d)/)) {
    if (Object.hasOwn(HALVES, tok)) { flush(); out.push(HALVES[tok]); continue; }
    if (POINT_WORDS.has(tok)) { if (cur !== null && dec === null) dec = ""; continue; }
    if (!Object.hasOwn(NUM_WORDS, tok)) { flush(); continue; }
    const v = NUM_WORDS[tok];
    if (dec !== null) { if (v < 10) { dec += v; continue; } flush(); cur = v; continue; }
    if (cur === null) cur = v;
    else if (cur >= 20 && cur % 10 === 0 && v < 10) cur += v;
    else { flush(); cur = v; }
  }
  flush();
  return out;
}

const hasWord = (text, variants) => variants.some((w) => text.includes(w.toLowerCase()));

// Returns { v: pass | partial | fail | manual, why, nums } for one attempt, or null.
function autoCheck(s, att) {
  if (!att) return null;
  if (s.kind === "err") {
    const outcome = att.error || (att.alts.length ? "transcript" : "none");
    const ok = s.err.includes(outcome);
    return { v: ok ? "pass" : "fail", why: (ok ? "expected outcome: " : "got: ") + outcome, nums: [] };
  }
  if (!att.alts.length) return { v: "fail", why: att.error ? "error: " + att.error : "nothing heard", nums: [] };
  const best = att.alts[0].t.toLowerCase();
  const nums = parseNumbers(best);
  const kw = s.kw || [];
  const why = [];
  let v = "pass";
  if (kw.length) {
    const hit = kw.filter((g) => hasWord(best, g)).length;
    why.push(`words ${hit}/${kw.length}`);
    if (hit < kw.length) v = hit ? "partial" : "fail";
  }
  if (s.num !== undefined) {
    const ok = nums.some((n) => eq(n, s.num));
    const inAlt = !ok && att.alts.slice(1).some((a) => parseNumbers(a.t).some((n) => eq(n, s.num)));
    why.push(ok ? `number ${s.num} ✓` : inAlt ? `number ${s.num} only in alternatives` : `number ${s.num} ✗ (got ${nums.join(", ") || "none"})`);
    if (!ok) v = inAlt && v !== "fail" ? "partial" : "fail";
  }
  if (s.notNum !== undefined && nums.some((n) => eq(n, s.notNum))) {
    why.push(`DANGER: heard ${s.notNum}`);
    v = "fail";
  }
  if (!kw.length && s.num === undefined) { v = "manual"; why.push("judge it yourself"); }
  return { v, why: why.join(" · "), nums };
}

if (typeof module !== "undefined") module.exports = { parseNumbers, autoCheck, eq };
