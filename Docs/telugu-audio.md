# Pre-recorded Telugu audio (M3 proposal, built)

## Problem

M0 testing showed that **Windows Chrome has no Telugu voice**. A judge running the app on a laptop
would see Telugu text but hear nothing. A Sarvam key would fix that, but judges run the app **without keys**.

## Proposal

Ship a small set of **pre-recorded Telugu clips** in the repo, and build every spoken line from them.

- **121 clips** in total, listed by the app itself (`GET /api/clips`, or the recorder page):
  - every fixed question, warning and next step (e.g. ఎప్పటి నుంచి?, the low-oxygen warning, ఈ వివరాలు చెరువు డైరీలో సేవ్ చేయనా?)
  - **numbers**: సున్నా to పంతొమ్మిది, the tens ఇరవై to తొంభై, and పాయింట్, so any reading is spoken digit by digit
    (2.8 → రెండు · పాయింట్ · ఎనిమిది) and any feed amount naturally (24 → ఇరవై · నాలుగు)
  - units (ఎం జి పర్ లీటర్, పి పి ఎం …), parameters (ఆక్సిజన్, పీహెచ్ …), pond names (ఒకటో చెరువు, రెండో చెరువు …)
  - relative days (ఈ రోజు, నిన్న, మొన్న, … రోజుల క్రితం) so history is spoken without dates
- Each `Line` in `shared/speech/lines.ts` is a list of parts with clip ids. Composed lines (recall, read-back,
  confirmation) are joined from these clips, so **no line ever needs text-to-speech for a number**.

### How the app chooses a voice, per line

1. all parts recorded → play the clips (any device, no key)
2. else the device's Telugu voice (Android Chrome has one)
3. else play the recorded parts (numbers, units, pond names) and skip free text such as the farmer's own words
4. else silent; the screen always shows Telugu with an English gloss

The Conversation screen shows which voice is in use.

## Two ways to fill the clips

Both write `web/public/audio/te/<clip id>.<ext>` and rebuild `manifest.json`; the files are committed.

1. **Record them yourself** (about 25 minutes):
   `npm run record`, open `http://localhost:8080/#/record`, press ● Rec, read the line, ▶ to check, Save.
   The page jumps to the next missing clip. A native coastal-Telugu voice sounds most natural to farmers.
2. **Generate them once with Sarvam text-to-speech** (M6 script), using a key on your machine only.
   The key is never committed and the judges never need it.

## Not in scope

Uploading or transcribing a technician's call audio (roadmap only, per the brief).
