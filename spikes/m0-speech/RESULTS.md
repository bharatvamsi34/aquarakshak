# M0 results: Telugu speech in the browser

Tested 28 Nov 2026 with the 82-card runner in this folder.
Devices: Android 10 phone, Chrome 158, and Windows laptop, Chrome 158. All 82 cards on both.

## Verdict

**Browser speech passes on Android Chrome, the main target, for both listening and speaking.**
Per the build brief, the Sarvam adapter therefore stays at M6 and is the first thing cut if time slips.

| Check | Android Chrome | Windows Chrome |
|---|---|---|
| Speech recognition `te-IN` | Works | Works |
| Telugu voice for speech output | "Telugu India" (`te_IN`, on device), all 9 output cards judged clear | **None installed**: browser default voice only, all 9 output cards judged "partly" |
| 2.8 never stored as 28 | Held on every try, incl. noise, distance, second speaker | Held on every try, incl. noise, distance, second speaker |
| Noise and distance (G) | 8 of 8 pass | 6 pass, 2 partly |
| Mic blocked (H2) | Empty result, no error | Clear `not-allowed` error |

Card totals on the tester's verdicts (of 82): Android 71 pass, 6 partly, 5 fail. Windows 61 pass, 20 partly, 1 fail (9 of the partials are speech output with no Telugu voice). The fails and partials are covered in the table below.

## What works

- **Numbers come back as digits**: "2.8", "28", "7.5", "8.2", "0.8", "4.0", "4.8mg", "15 కేజీలు", "క్రాప్ డే 35".
  Spoken Telugu numbers (రెండు పాయింట్ ఎనిమిది) also arrive as "2.8".
- **Yes / no words** అవును, కాదు, సరే, లేదు, వద్దు, ఓకే, ఎస్, నో, హా అండి all recognised.
- **Off-feed cue** తినడం లేదు recognised on every try, even when other words were wrong.
- **Noise (G) all passed on Android**: fan, aerator sound, arm's length, background talk.
- **Telugu speech output on Android** is clear, including "ఆక్సిజన్ 2.8 mg/L" read from digits and English farm words.

## Weak spots and the design rule each one sets

| # | Finding | Rule for M2 / M3 |
|---|---|---|
| 1 | Empty first try is common on Android (about 1 in 5 taps returned nothing, no error) | Treat an empty result as a failed turn: re-ask in Telugu, after two failures show large buttons |
| 2 | Recognition stops after a ~2 s pause | Ask one short question per turn; never treat a cut-off phrase as complete without confirmation |
| 3 | One-syllable "హా" misheard (హ, హో) | Saves and readings need a clear yes word or a tap on a large Yes button |
| 4 | "ppm" heard as పేటీఎం (Paytm) on Android | Unit question shows mg/L and ppm buttons; voice is optional there |
| 5 | Misheard words: మేత → మీద, prawns → ఫ్రాన్స్, రొయ్యలు → రియల్, aerator → ఏరియా / రేడియేటర్ (Windows), strong accent much worse | Keyword matching must tolerate these; transcript always shown and editable; pond and values always confirmed |
| 6 | "రెండు ఎనిమిది" got "28" as an alternative | A number not spoken with "point" is read back and confirmed before use |
| 7 | "రెండున్నర" got "2:30" as an alternative | Parser maps the half forms itself and ignores clock-style text for readings |
| 8 | Mic blocked and airplane mode gave **no clear error**: just an empty or aborted result | Check `navigator.onLine` and mic permission ourselves and show a clear Telugu message plus demo mode |
| 9 | Rapid tapping left the recogniser stuck for several taps | One recogniser at a time; ignore taps while starting or stopping |
| 10 | Confidence scores are low and Windows gives 0 for alternatives | Never use confidence as a pass/fail threshold |
| 11 | With fan noise on Windows, "DO" was heard as vivo / జియో / అయ్యో, while 2.8 stayed right | Never rely on the parameter word alone; the app asks which reading it is and confirms it |
| 12 | Alternatives for "2.8" included 2.08 and 2.0 (top result was always 2.8) | Use only the top result, then read the value back digit by digit and confirm |

## Risk to note

A judge running the app on a Windows laptop will **not hear Telugu**: there is no Telugu voice.
The screen still shows every line in Telugu with an English gloss. The demo video should be recorded on the Android phone.
Sarvam does not fix this for judges running the app locally: they will have no `SARVAM_API_KEY`, so they get browser speech.
It only helps on the live link (deployed with our key) and in the video. That supports keeping Sarvam at M6, not earlier.
