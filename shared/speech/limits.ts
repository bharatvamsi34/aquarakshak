// Size limits for the Sarvam speech endpoints, shared by the server (which enforces them) and the app
// (which never sends what would be refused).

/** Longest recording sent for listening. Sarvam's REST speech-to-text accepts at most 30 s per request. */
export const MAX_STT_SECONDS = 30;
/** Longest text sent for speaking. Sarvam charges per character (₹2 per 1,000 with bulbul v4 flash),
 *  so one request costs at most ₹0.40. Longer lines are spoken from the clips instead. */
export const MAX_TTS_CHARS = 200;
/** Largest upload accepted for listening. 25 s of 32 kbps Opus is about 100 KB. */
export const MAX_STT_BYTES = 1_000_000;
