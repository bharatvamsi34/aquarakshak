// M0 speech test scenarios. kind: env | stt | err | tts
// kw: list of word groups; each group passes if ANY of its variants appears in the best transcript.
// num: number that must be found; notNum: number that must NOT be found (e.g. 2.8 must never become 28).
// err: acceptable outcomes for failure tests ("none" = ended with no transcript and no error).

const REPORT = "రెండో చెరువులో రొయ్యలు మేత తినడం లేదు, నీళ్ల రంగు మారింది.";
const REPORT_GLOSS = "Prawns in Pond 2 are off-feed; water colour changed.";
const KW_REPORT = [
  ["రెండో", "రెండవ", "2", "rendo"],
  ["చెరువు", "cheruvu", "pond"],
  ["రొయ్య", "royya", "prawn"],
  ["మేత", "feed", "metha"],
  ["రంగు", "colour", "color", "rangu", "కలర్"],
];
const KW_YES = ["అవును", "avunu", "yes"];
const KW_NO = ["కాదు", "kaadu", "no"];
const OXY = ["oxygen", "ఆక్సిజన్", "do", "డీవో", "డీఓ", "డిఓ", "డి ఓ", "డివో", "డి వో"];
const DO28 = { say: "DO two point eight", gloss: "DO 2.8 (English words)", num: 2.8, notNum: 28, kw: [OXY] };
const TE28 = { say: "ఆక్సిజన్ రెండు పాయింట్ ఎనిమిది", gloss: "Oxygen two point eight (Telugu numbers)", num: 2.8, notNum: 28, kw: [OXY] };
const REP = { say: REPORT, gloss: REPORT_GLOSS, kw: KW_REPORT };

const GROUPS = {
  S: { name: "S · Setup check", setup: "Automatic check of this browser. Pick the Telugu voice if there is one." },
  A: { name: "A · Core flow", setup: "Quiet room. Your normal voice. Phone at normal distance." },
  B: { name: "B · Word variants", setup: "Quiet room. Normal voice. Telugu mixed with English farm words." },
  C: { name: "C · Numbers", setup: "Quiet room. Say the number clearly but naturally, the way a farmer would." },
  D: { name: "D · Yes and no", setup: "Quiet room. Say only the word, as if answering the app's question." },
  E: { name: "E · Speaking style", setup: "Quiet room. Change HOW you speak, exactly as each card says." },
  F: { name: "F · Different speaker", setup: "Hand the phone to someone else (ideally an older person or a woman). They read the phrase." },
  G: { name: "G · Noise and distance", setup: "Make the noise each card asks for: fan on full, or an aerator / pump sound from YouTube on another device." },
  H: { name: "H · Failure cases", setup: "Do exactly what the card says. We are checking that the failure is clear, not that it works." },
  I: { name: "I · Telugu speech output", setup: "Volume up. Press Play. Judge: would a farmer understand this at the pond?" },
};

const SCENARIOS = [
  { id: "S1", g: "S", kind: "env", say: "Browser check", gloss: "Mic allowed, speech recognition present, Telugu voice present" },

  { id: "A1", g: "A", kind: "stt", ...REP },
  { id: "A2", g: "A", kind: "stt", say: "అవును", gloss: "Yes", kw: [KW_YES] },
  { id: "A3", g: "A", kind: "stt", say: "కాదు", gloss: "No", kw: [KW_NO] },
  { id: "A4", g: "A", kind: "stt", say: "Oxygen two point eight", gloss: "English words", num: 2.8, notNum: 28, kw: [OXY] },
  { id: "A5", g: "A", kind: "stt", ...TE28 },
  { id: "A6", g: "A", kind: "stt", say: "రెండో చెరువు", gloss: "Pond 2", kw: [KW_REPORT[0], KW_REPORT[1]] },
  { id: "A7", g: "A", kind: "stt", say: "రెండు రోజుల నుంచి", gloss: "Since two days", num: 2, kw: [["రోజు", "day", "roju"]] },
  { id: "A8", g: "A", kind: "stt", say: "నిన్న పది కేజీలు మేత వేశాను", gloss: "Yesterday I gave 10 kg feed", num: 10, kw: [["కేజీ", "kg", "kilo", "కిలో"], ["మేత", "feed"]] },
  { id: "A9", g: "A", kind: "stt", say: "ఆక్సిజన్ టెస్ట్ చేయలేదు", gloss: "I did not test oxygen", kw: [OXY, ["టెస్ట్", "test"], ["లేదు", "ledu", "not"]] },
  { id: "A10", g: "A", kind: "stt", say: "మీటర్ లో mg per litre అని ఉంది", gloss: "The meter shows mg per litre", kw: [["mg", "ఎంజీ", "ఎం జి", "milligram", "మిల్లీగ్రా"], ["litre", "liter", "లీటర్", "లీటరు"]] },
  { id: "A11", g: "A", kind: "stt", say: "ppm", gloss: "Unit: ppm", kw: [["ppm", "పీపీఎం", "పిపిఎం", "p p m", "పీ పీ ఎం"]] },

  { id: "B1", g: "B", kind: "stt", say: "రొయ్యలు feed తినడం లేదు", gloss: "Prawns not eating feed", kw: [["రొయ్య", "royya", "prawn"], ["feed", "ఫీడ్", "మేత"]] },
  { id: "B2", g: "B", kind: "stt", say: "Prawns feed తినడం లేదు", gloss: "Prawns not eating feed", kw: [["prawn", "ప్రాన్", "రొయ్య"], ["feed", "ఫీడ్", "మేత"]] },
  { id: "B3", g: "B", kind: "stt", say: "రెండో tank లో నీళ్ల colour మారింది", gloss: "Water colour changed in tank 2", kw: [["tank", "ట్యాంక్", "ట్యాంకు"], ["colour", "color", "కలర్", "రంగు"]] },
  { id: "B4", g: "B", kind: "stt", say: "Pond two", gloss: "Pond 2 (English)", kw: [["pond", "పాండ్", "పాండు"], ["two", "2", "టు", "టూ", "రెండు"]] },
  { id: "B5", g: "B", kind: "stt", say: "ఒకటో చెరువు", gloss: "Pond 1", kw: [["ఒకటో", "ఒకటవ", "మొదటి", "1"], ["చెరువు", "pond"]] },
  { id: "B6", g: "B", kind: "stt", say: "తూర్పు చెరువు", gloss: "East pond", kw: [["తూర్పు", "east", "ఈస్ట్"]] },
  { id: "B7", g: "B", kind: "stt", say: "పడమర చెరువు", gloss: "West pond", kw: [["పడమర", "west", "వెస్ట్"]] },
  { id: "B8", g: "B", kind: "stt", say: "check tray లో మేత మిగిలింది", gloss: "Feed left over in the check tray", kw: [["check", "చెక్"], ["tray", "ట్రే"]] },
  { id: "B9", g: "B", kind: "stt", say: "DO తక్కువగా ఉంది", gloss: "DO is low", kw: [OXY, ["తక్కువ", "low"]] },
  { id: "B10", g: "B", kind: "stt", say: "నీళ్లు ఆకుపచ్చగా ఉన్నాయి", gloss: "Water is green", kw: [["ఆకుపచ్చ", "green", "గ్రీన్"]] },
  { id: "B11", g: "B", kind: "stt", say: "aerator పని చేస్తోంది", gloss: "Aerator is working", kw: [["aerator", "ఏరేటర్", "ఎరేటర్", "ఏరియేటర్"]] },

  { id: "C1", g: "C", kind: "stt", ...DO28 },
  { id: "C2", g: "C", kind: "stt", say: "twenty eight", gloss: "28. Must NOT become 2.8", num: 28, notNum: 2.8 },
  { id: "C3", g: "C", kind: "stt", say: "రెండు ఎనిమిది", gloss: "\"two eight\": ambiguous on purpose. Just record what comes out." },
  { id: "C4", g: "C", kind: "stt", say: "pH seven point five", gloss: "pH 7.5", num: 7.5, notNum: 75 },
  { id: "C5", g: "C", kind: "stt", say: "పీహెచ్ ఎనిమిది పాయింట్ రెండు", gloss: "pH 8.2 (Telugu numbers)", num: 8.2, notNum: 82 },
  { id: "C6", g: "C", kind: "stt", say: "రెండున్నర", gloss: "Two and a half (2.5)", num: 2.5 },
  { id: "C7", g: "C", kind: "stt", say: "ఆక్సిజన్ నాలుగు", gloss: "Oxygen 4", num: 4, kw: [OXY] },
  { id: "C8", g: "C", kind: "stt", say: "five point one", gloss: "5.1", num: 5.1, notNum: 51 },
  { id: "C9", g: "C", kind: "stt", say: "పదిహేను కేజీలు", gloss: "15 kg", num: 15 },
  { id: "C10", g: "C", kind: "stt", say: "zero point eight", gloss: "0.8", num: 0.8, notNum: 8 },
  { id: "C11", g: "C", kind: "stt", say: "నాలుగు పాయింట్ సున్నా", gloss: "4.0", num: 4 },
  { id: "C12", g: "C", kind: "stt", say: "క్రాప్ డే ముప్పై ఐదు", gloss: "Crop day 35", num: 35 },
  { id: "C13", g: "C", kind: "stt", say: "four point eight mg", gloss: "4.8 mg", num: 4.8, notNum: 48 },

  { id: "D1", g: "D", kind: "stt", say: "ఔను", gloss: "Yes (variant)", kw: [["ఔను", "అవును", "avunu", "aunu", "yes"]] },
  { id: "D2", g: "D", kind: "stt", say: "హా అండి", gloss: "Yes sir (colloquial)", kw: [["హా", "హాం", "ha", "అండి"]] },
  { id: "D3", g: "D", kind: "stt", say: "సరే", gloss: "Okay", kw: [["సరే", "sare", "సరి"]] },
  { id: "D4", g: "D", kind: "stt", say: "yes", gloss: "Yes (English)", kw: [["yes", "ఎస్", "యస్", "ఎస్"]] },
  { id: "D5", g: "D", kind: "stt", say: "ok", gloss: "Okay (English)", kw: [["ok", "ఓకే", "ఒకే", "okay"]] },
  { id: "D6", g: "D", kind: "stt", say: "లేదు", gloss: "No / not", kw: [["లేదు", "ledu"]] },
  { id: "D7", g: "D", kind: "stt", say: "వద్దు", gloss: "Don't / no", kw: [["వద్దు", "vaddu"]] },
  { id: "D8", g: "D", kind: "stt", say: "no", gloss: "No (English)", kw: [["no", "నో"]] },
  { id: "D9", g: "D", kind: "stt", say: "అవును, రెండో చెరువే", gloss: "Yes, Pond 2 itself", kw: [KW_YES, KW_REPORT[0]] },
  { id: "D10", g: "D", kind: "stt", say: "కాదు, ఒకటో చెరువు", gloss: "No, Pond 1", kw: [KW_NO, ["ఒకటో", "ఒకటవ", "మొదటి", "1"]] },

  { id: "E1", g: "E", kind: "stt", how: "Say it FAST", ...REP },
  { id: "E2", g: "E", kind: "stt", how: "Say it SLOWLY", ...REP },
  { id: "E3", g: "E", kind: "stt", how: "Say it SOFTLY, almost a whisper", ...REP },
  { id: "E4", g: "E", kind: "stt", how: "Say it LOUDLY, like calling across the pond", ...REP },
  { id: "E5", g: "E", kind: "stt", how: "PAUSE for 2 seconds after రెండో చెరువులో, then finish", ...REP },
  { id: "E6", g: "E", kind: "stt", how: "Say it in your strongest village / Godavari accent", ...REP },
  { id: "E7", g: "E", kind: "stt", how: "Say it FAST", ...DO28 },
  { id: "E8", g: "E", kind: "stt", how: "Say it SLOWLY", ...TE28 },
  { id: "E9", g: "E", kind: "stt", how: "Very short and quick, like a real answer", say: "హా", gloss: "Yes (one syllable)", kw: [["హా", "హాం", "ha"]] },

  { id: "F1", g: "F", kind: "stt", ...REP },
  { id: "F2", g: "F", kind: "stt", ...DO28 },
  { id: "F3", g: "F", kind: "stt", ...TE28 },
  { id: "F4", g: "F", kind: "stt", say: "అవును", gloss: "Yes", kw: [KW_YES] },
  { id: "F5", g: "F", kind: "stt", say: "కాదు", gloss: "No", kw: [KW_NO] },

  { id: "G1", g: "G", kind: "stt", how: "Fan on full, close to the phone", ...REP },
  { id: "G2", g: "G", kind: "stt", how: "Fan on full, close to the phone", ...DO28 },
  { id: "G3", g: "G", kind: "stt", how: "Play an aerator / pump sound loudly on another device", ...REP },
  { id: "G4", g: "G", kind: "stt", how: "Aerator / pump sound playing", ...TE28 },
  { id: "G5", g: "G", kind: "stt", how: "Aerator / pump sound playing", say: "అవును", gloss: "Yes", kw: [KW_YES] },
  { id: "G6", g: "G", kind: "stt", how: "Hold the phone at arm's length, no noise", ...REP },
  { id: "G7", g: "G", kind: "stt", how: "Hold the phone at arm's length, no noise", ...DO28 },
  { id: "G8", g: "G", kind: "stt", how: "Someone else talks in the background while you speak", ...REP },

  { id: "H1", g: "H", kind: "err", how: "Tap the mic and say NOTHING. Wait until it stops.", say: "(silence)", gloss: "Expect: no-speech, or nothing heard", err: ["no-speech", "none"] },
  { id: "H2", g: "H", kind: "err", how: "Block the mic: tap the lock/settings icon left of the address → Microphone → Block. Then tap the mic here. Afterwards set it back to Allow.", say: "(mic blocked)", gloss: "Expect: not-allowed", err: ["not-allowed", "service-not-allowed", "audio-capture"] },
  { id: "H3", g: "H", kind: "err", how: "Turn on airplane mode (Wi-Fi off too), tap the mic and speak. Turn it off afterwards.", say: REPORT, gloss: "Expect: network error", err: ["network", "service-not-allowed", "language-not-supported"] },
  { id: "H4", g: "H", kind: "stt", how: "Start speaking, then tap the mic again HALFWAY to stop. Pass if the page shows what it got and does not freeze.", say: REPORT, gloss: REPORT_GLOSS },
  { id: "H5", g: "H", kind: "stt", how: "Tap the mic, stop, and tap again quickly 3–4 times, then say the phrase. Pass if it still works.", say: "అవును", gloss: "Yes" },

  { id: "I1", g: "I", kind: "tts", say: "రెండో చెరువు గురించేనా?", gloss: "Do you mean Pond 2?" },
  { id: "I2", g: "I", kind: "tts", say: "ఎప్పటి నుంచి?", gloss: "Since when?" },
  { id: "I3", g: "I", kind: "tts", say: "చివరిసారి ఎంత మేత వేశారు?", gloss: "How much feed did you give last time?" },
  { id: "I4", g: "I", kind: "tts", say: "ఆక్సిజన్ లేదా పీహెచ్ పరీక్ష చేశారా?", gloss: "Did you test oxygen or pH?" },
  { id: "I5", g: "I", kind: "tts", say: "మీరు చెప్పింది రెండు పాయింట్ ఎనిమిది. సరేనా?", gloss: "You said two point eight. Correct?" },
  { id: "I6", g: "I", kind: "tts", say: "ఆక్సిజన్ 2.8 mg/L", gloss: "Digits as written: does it say 'two point eight', not 'twenty eight'?" },
  { id: "I7", g: "I", kind: "tts", say: "ఆక్సిజన్ చాలా తక్కువగా ఉంది. ఏరేటర్లు పని చేస్తున్నాయో చూడండి, మళ్ళీ కొలవండి, టెక్నీషియన్‌కు ఫోన్ చేయండి.", gloss: "Oxygen is very low. Check the aerators, measure again, call the technician." },
  { id: "I8", g: "I", kind: "tts", say: "ఈ వివరాలు చెరువు డైరీలో సేవ్ చేయనా?", gloss: "Save these details to the pond diary?" },
  { id: "I9", g: "I", kind: "tts", say: "Pond 1 East, crop day 35, feed 10 kg, check tray లో మేత మిగిలింది.", gloss: "English farm words inside a Telugu voice" },
];

if (typeof module !== "undefined") module.exports = { SCENARIOS, GROUPS };
