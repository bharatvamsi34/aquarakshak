# Acceptance audit

The brief's 10 acceptance tests, one by one, with the evidence for each.
Run everything automated with `npm test` (89 tests) and `npm run scan:secrets`; CI runs both plus the Docker check on every push.

| # | Acceptance test | Status | Evidence |
|---|---|---|---|
| 1 | Fresh clone, no `.env`, `docker compose up --build` shows the main screen | ✅ Pass | CI job **docker** on a clean checkout: "Start with one command, no keys", "Wait for /health", "Main screen and key-not-set config" all passed ([run on main](https://github.com/bharatvamsi34/aquarakshak/actions/runs/46174072814)). Also rehearsed locally from a fresh `git clone`. |
| 2 | Full Telugu flow, steps 1–7, by voice, for Pond 2 | ✅ Automated · ⏳ live phone run | `shared/engine/conversation.test.ts` "full Pond 2 flow, steps 1 to 7, by voice"; `shared/engine/m0replay.test.ts` replays **176 real Chrome transcripts** (Android + Windows, every try, incl. "partly"/"fail" cards) at the step each would be spoken; demo walk-through screenshots 02–09. **Still to do: one end-to-end spoken run on an Android phone over HTTPS** (needs your phone). |
| 3 | 2.8 never stored as 28; an ambiguous number triggers re-confirmation | ✅ Pass | `nlu.test.ts` "2.8 is read as 2.8, never 28, in every form M0 heard", "two single digits side by side are ambiguous"; `conversation.test.ts` "2.8 is never stored as 28", "an ambiguous number triggers a re-ask", "DO 28 is rejected"; `m0replay.test.ts` "every recorded 'two point eight' is held as 2.8, never 28, 2.08 or 2.0" and "'twenty eight' and 'two eight' can never become a DO reading"; server rejects DO 28 (`app.test.ts`). Screenshots 04–05. |
| 4 | Confirmed DO 2.8 mg/L shows the warning with the MPEDA source; DO 5.0 does not | ✅ Pass | `conversation.test.ts` "DO 2.8 shows the warning; DO 5.0 does not"; `safety.sweep.test.ts` checks every DO value 0–20 in steps of 0.1 for both units. Screenshot 06 (2.8: urgent card + "Source: MPEDA Better Management Practices") and 09 (5 ppm: "Not below 4 mg/L", no warning). |
| 5 | Each pond returns only its own records | ✅ Pass | `app.test.ts` "each pond's diary holds only its own records", the session test (Pond 1 untouched), the technician-summary test (no Pond 1 text) and the tech-steps test (Pond 1 has none). Every query in `server/src/repo.ts` is scoped by `pond_id`. |
| 6 | A saved entry survives a container restart | ✅ Pass | CI job **docker**: "A saved reading survives a container restart" (`docker compose restart`). `server/src/persist.test.ts` closes and reopens the database file. |
| 7 | No screen names a disease or recommends a medicine or dose | ✅ Pass | `shared/safety.sweep.test.ts` scans every string the app can show or say (source literals, JSX text, all clips, symptom labels) for disease names and dose advice; the refusal line is tested; medicine words the farmer repeats After the call are stored verbatim and flagged, never advised. |
| 8 | Demo mode is clearly labelled and drives the same flow | ✅ Pass | `web/src/conversation/demoPhrases.test.ts`: every sample phrase is understood by the same state machine at the step that offers it, and the phrases alone complete Pond 2 to a save. Screenshots 02–13 show the **DEMO MODE** panel and "tapped sample phrase (demo mode), not spoken" on every tapped turn. |
| 9 | No Sarvam key: badge reads "key not set" and nothing breaks | ✅ Pass | `server/src/sarvam.test.ts` "without a key …"; CI checks `"sarvamKeySet":false`. Screenshot 01: badges "Browser speech" and "Sarvam: key not set". |
| 10 | No secret anywhere in the repo or its history | ✅ Pass | `npm run scan:secrets` (tracked files + every commit on every branch) runs in CI and before every push. The only env file ever committed is `.env.example`, with empty values. |

## Also verified overnight

- **M0 findings fixed with tests** (`web/src/speech/browserRecognizer.browser.test.ts`): a 2-second pause no longer ends the answer on desktop; taps while the mic starts or stops are ignored; offline and a blocked mic give Telugu messages.
- **Safety** (`shared/safety.sweep.test.ts`): only the MPEDA DO rule exists; non-DO readings never change the advice; 2,000 random conversations never save anything unconfirmed.
- **Every Telugu line has an English gloss**: checked on every screen of the walk-through; the farmer's own words get a gloss built from what the app understood.

## Screenshots

Phone size (375 × 812), demo mode: [Docs/screenshots](screenshots/).
