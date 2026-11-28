// Run: node --test spikes/m0-speech/checks.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { parseNumbers, autoCheck } = require("./checks.js");
const { SCENARIOS } = require("./scenarios.js");

const S = Object.fromEntries(SCENARIOS.map((s) => [s.id, s]));
const att = (...texts) => ({ alts: texts.map((t) => ({ t, c: 0.9 })), error: null });

test("parseNumbers: digits and decimals", () => {
  assert.deepEqual(parseNumbers("DO 2.8"), [2.8]);
  assert.deepEqual(parseNumbers("ఆక్సిజన్ ౨.౮"), [2.8]);
  assert.deepEqual(parseNumbers("28"), [28]);
});

test("parseNumbers: English words", () => {
  assert.deepEqual(parseNumbers("oxygen two point eight"), [2.8]);
  assert.deepEqual(parseNumbers("twenty eight"), [28]);
  assert.deepEqual(parseNumbers("zero point eight"), [0.8]);
  assert.deepEqual(parseNumbers("five point one"), [5.1]);
});

test("parseNumbers: Telugu words", () => {
  assert.deepEqual(parseNumbers("ఆక్సిజన్ రెండు పాయింట్ ఎనిమిది"), [2.8]);
  assert.deepEqual(parseNumbers("రెండున్నర"), [2.5]);
  assert.deepEqual(parseNumbers("క్రాప్ డే ముప్పై ఐదు"), [35]);
  assert.deepEqual(parseNumbers("పదిహేను కేజీలు"), [15]);
  assert.deepEqual(parseNumbers("రెండు ఎనిమిది"), [2, 8]); // ambiguous stays two separate numbers
  assert.deepEqual(parseNumbers("ఆక్సిజన్ టూ పాయింట్ ఎయిట్"), [2.8]);
});

test("parseNumbers: ordinal pond names are not numbers", () => {
  assert.deepEqual(parseNumbers("రెండో చెరువు"), []);
});

test("autoCheck: 2.8 passes, 28 is flagged as danger", () => {
  assert.equal(autoCheck(S.C1, att("DO 2.8")).v, "pass");
  const bad = autoCheck(S.C1, att("DO 28"));
  assert.equal(bad.v, "fail");
  assert.match(bad.why, /DANGER/);
  assert.equal(autoCheck(S.C2, att("2.8")).v, "fail");
});

test("autoCheck: number only in alternatives is partial", () => {
  assert.equal(autoCheck(S.C1, att("DO to point eat", "DO 2.8")).v, "partial");
});

test("autoCheck: report sentence keyword scoring", () => {
  assert.equal(autoCheck(S.A1, att("రెండో చెరువులో రొయ్యలు మేత తినడం లేదు నీళ్ల రంగు మారింది")).v, "pass");
  assert.equal(autoCheck(S.A1, att("రెండో చెరువులో రొయ్యలు తినడం లేదు")).v, "partial");
  assert.equal(autoCheck(S.A1, att("hello")).v, "fail");
});

test("autoCheck: nothing heard and error cases", () => {
  assert.equal(autoCheck(S.A2, { alts: [], error: "no-speech" }).v, "fail");
  assert.equal(autoCheck(S.H1, { alts: [], error: "no-speech" }).v, "pass");
  assert.equal(autoCheck(S.H1, { alts: [], error: null }).v, "pass");
  assert.equal(autoCheck(S.H2, { alts: [], error: "not-allowed" }).v, "pass");
  assert.equal(autoCheck(S.H3, att("something")).v, "fail");
});

test("autoCheck: manual-only cards ask the tester", () => {
  assert.equal(autoCheck(S.C3, att("28")).v, "manual");
  assert.equal(autoCheck(S.H4, att("రెండో")).v, "manual");
});

test("every scenario is well formed", () => {
  const ids = new Set();
  for (const s of SCENARIOS) {
    assert.ok(!ids.has(s.id), "duplicate id " + s.id);
    ids.add(s.id);
    assert.ok(["env", "stt", "err", "tts"].includes(s.kind), s.id);
    assert.ok(s.say && s.gloss, s.id);
    if (s.kind === "err") assert.ok(Array.isArray(s.err), s.id);
  }
});
