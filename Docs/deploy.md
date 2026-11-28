# Live link (optional bonus)

The app is one Docker image, described for Render in [`render.yaml`](../render.yaml).
**The live link must be HTTPS** (Render gives you one): browsers allow the microphone only on HTTPS or localhost.

## One click on Render

> `render.yaml` must be on the branch Render deploys (by default `main`). If it is still only on `overnight`,
> merge `overnight` into `main` first, or pick the `overnight` branch on Render's page.

1. Press this button (opens Render):

   [![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/bharatvamsi34/aquarakshak)

2. **Sign in** to Render (use “Sign in with GitHub”). Allow Render to read the `aquarakshak` repository if asked.
3. Render shows the Blueprint with one web service, **aquarakshak** (Docker, free plan). Press **Apply** / **Deploy Blueprint**.
   Nothing needs to be filled in.
4. Wait for the first build (about 5 minutes). When the service shows **Live**, open its `https://aquarakshak-….onrender.com` URL.
5. On an Android phone, open that URL in **Chrome** and allow the microphone.

That's it. No keys are needed.

## Good to know

- **Free plan sleeps** after about 15 minutes without visits; the next visit takes up to a minute to wake it.
  Open the link a minute before judging or before recording the demo video.
- **Free plan has no disk**: when the service restarts, the diary goes back to the sample data. That is fine for a demo.
  For a lasting diary, use a paid plan and uncomment the `disk:` block in `render.yaml` (mounted at `/data`).
- **Optional Sarvam voice**: in the Render dashboard → the service → **Environment** → add `SARVAM_API_KEY`
  as a secret. Never put the key in the repo.
- Before sharing the link, tap **Reset demo** so judges start from the sample data.

## Other hosts

Railway and Fly.io work the same way: build from the `Dockerfile`, expose the port the platform gives in `PORT`
(the server reads it), and optionally mount a volume at `/data`.
