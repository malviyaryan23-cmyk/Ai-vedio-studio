
# AI Video Studio (Web + Android-installable PWA)

A starter application for generating multi-scene AI videos from one prompt. It uses:
- React + Vite frontend (works on desktop and mobile browsers; installable as a PWA on Android)
- Node.js + Express backend
- Runway Dev API through the official `@runwayml/sdk`
- FFmpeg to join generated clips into one MP4

## Important limits
- This is a working integration scaffold, not a hosted production service. You must deploy the backend and frontend and add your own Runway Dev API key.
- The video model generates short clips, not one native 10-minute clip. The server splits the requested runtime into 5-second scenes, generates them sequentially, then joins them.
- 10 minutes means up to 120 generations. This can take a long time and may cost a substantial amount. Check current model rates and account limits before generating.
- Image references are assigned across scenes one at a time. Using multiple reference images does not guarantee perfect character consistency; it is best-effort.
- The first version exports video only. Hindi voiceover, music, subtitles, account login, payments, and cloud project history are not included yet.
- Only use images and prompts you have permission to use.

## Requirements
- Node.js 20+
- FFmpeg available on the server (or use the included `ffmpeg-static` package)
- A Runway Dev account and API key

## Run locally
1. Copy `server/.env.example` to `server/.env`.
2. Put your Runway API key in `RUNWAYML_API_SECRET`. Never put it in the frontend.
3. Install dependencies:
   ```bash
   cd server && npm install
   ```
4. Start backend:
   ```bash
   npm run dev
   ```
5. In another terminal:
   ```bash
   cd client && npm install
   npm run dev
   ```
6. Open the Vite URL printed in the terminal. The frontend expects the backend at `http://localhost:8787`.

## Production deployment
- Deploy `server` to a Node host with sufficient request duration, disk space, and FFmpeg support.
- Deploy `client` to a static host. Set `VITE_API_BASE` to the deployed backend URL at build time.
- Set backend `CLIENT_ORIGIN` to your deployed frontend URL.
- For production public access, add user authentication, quotas, billing, abuse monitoring, persistent object storage, and a background job queue before opening it to everyone. The demo includes a simple IP rate limit only.

## Android
The client is an installable PWA. Deploy it over HTTPS, open it in Chrome on Android, then choose **Install app** / **Add to Home screen**. This produces an app-like install, not a Play Store APK. A native APK can be wrapped later with Capacitor.

## API notes
The integration follows Runway Dev's official Node SDK examples for `textToVideo.create()` and `imageToVideo.create()`, using `waitForTaskOutput()`. Model availability, limits, pricing, and response fields can change; verify the current docs if the provider changes its API.
