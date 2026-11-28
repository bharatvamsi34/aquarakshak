# Live link (optional bonus)

The app is one Docker image with a SQLite file on a volume, so any host that runs a Dockerfile works.
**The live link must be HTTPS**: browsers allow the microphone only on HTTPS (or localhost).

## Render (example)

1. Push the repo to GitHub (public).
2. Render → New → Web Service → connect the repo. Runtime: **Docker** (it finds the `Dockerfile`).
3. Instance port: `8080`. Health check path: `/health`.
4. Add a **persistent disk** mounted at `/data` (otherwise the diary resets on every deploy; that is acceptable for a demo).
5. Environment: nothing is required. To demo Sarvam, add `SARVAM_API_KEY` as a **secret** environment variable
   in the host's dashboard, never in the repo.
6. Open the `https://…onrender.com` URL in Chrome on an Android phone and allow the microphone.

Railway and Fly.io work the same way: build from the Dockerfile, expose 8080, mount a volume at `/data`.

## Before sharing the link

- Tap **Reset demo** so judges start from the sample data.
- If the clips have been recorded or generated, check a Windows laptop speaks Telugu (Conversation shows “Voice: recorded Telugu”).
