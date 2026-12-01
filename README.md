# AI Tutor

[Try a voice lesson](https://ai-tutor-demo.dtelecom.org/)

Choose a language to practice and a second language for explanations. Tessa teaches greetings, ordering at a café, and asking for directions in short spoken exercises. The tutor uses dTelecom for the room, recognition and speech synthesis. OpenRouter supplies the language model. A server-side wallet pays for usage through the x402 gateway. Students need a browser and a microphone.

The practice and explanation languages are English, Spanish, Japanese, French, German, Italian and Portuguese. Beginner lessons unlock in order. Progress is saved in the student's browser. The tutor uses bilingual SSML to pronounce vocabulary and switches recognition to the target language for repetition. For a starter that uses a dTelecom Cloud API key, see the [Python voice-agent starter](https://github.com/dTelecom/dtelecom-voice-agent-starter).

## Run locally

Use Node.js 22.14 or later with npm. Install the dependencies from the lockfile.

```sh
cp .env.example .env
chmod 600 .env
npm ci
```

Set the following in `.env`.

| Variable | Purpose |
| --- | --- |
| `WALLET_PRIVATE_KEY` | Server-side EVM key for the gateway account. Fund a dedicated wallet with native USDC on Base for automatic top-ups, or provision its gateway balance in advance. |
| `OPENROUTER_API_KEY` | Server-side key for the tutor's language model. OpenRouter bills LLM usage separately. |
| `GATEWAY_URL` | Defaults to `https://x402.dtelecom.org`. |
| `LLM_MODEL` | Optional OpenRouter model override. Defaults to `openai/gpt-6-luna`. |
| `TUTOR_AUTO_TOP_UP` | Defaults to `true`. A new or underfunded gateway account can purchase $1 of credits when a lesson starts. Set to `false` to use existing credits only. |
| `MEMORY_DB_PATH` | Optional path to the agent's SQLite memory database. Defaults to `./data/memory.db`. |

Run `npm run dev`, open [localhost:3001](http://localhost:3001), choose a lesson and allow microphone access. Each lesson starts its own worker. The server passes the worker time-limited room and speech grants and keeps the wallet key in the web process.

## Deploy manually with Docker

Configure `.env` on the Docker host. The Compose service listens on `127.0.0.1:3000`. Configure the host's HTTPS reverse proxy to send the tutor hostname to that address. The public site needs HTTPS for browser microphone access.

From the checked-out revision, build and start a tagged image:

```sh
export TUTOR_IMAGE="dtelecom-ai-tutor:$(git rev-parse --short HEAD)"
docker compose build app
docker compose up -d --no-build app
docker compose logs --tail=50 app
```

For an update, record the running image with `docker inspect --format '{{.Config.Image}}' "$(docker compose ps -q app)"`, check out the desired revision and repeat the build and start commands. To roll back, set `TUTOR_IMAGE` to that previous local tag and run `docker compose up -d --no-build app`. The Compose volume mounted at `/app/data` persists across container replacement. Keep the same Compose project name to reuse it.

After an update, open the hosted tutor, start a lesson, hear the greeting, speak, and leave after receiving a reply. The web page can load even if the worker cannot join or the wallet needs funding.

## Payments and retries

The browser requests microphone permission before requesting a paid session. A start request ID lets a retry reuse the same room. The server records start attempts and pending purchases in `data/tutor-starts.db` on the persistent volume. If a payment acknowledgement is lost, check the [gateway account and payment records](https://x402.dtelecom.org/docs.md) before authorizing another purchase. A funded gateway balance remains usable while a purchase is awaiting reconciliation.

## Development

### Diagnose a lesson stuck on “Preparing”

Open the browser developer console before joining and keep its log across navigation. On the Docker host run `docker compose logs -f app | grep -F '[Tutor startup]'`. Filter both outputs by the same room name.

1. In the browser, `subscription-check` shows whether the tutor is present and its audio is already subscribed. A later subscription emits `audio-subscribed`. If the SDK reports a failed tutor subscription, `tutor-subscription-failed` includes its track ID and reason code.
2. The browser logs `client-ready-sent` when its publish call succeeds. A failed attempt logs `client-ready-send-failed` with the attempt count and error type.
3. In Docker, look for `waiting-for-client-ready`, then `client-ready-accepted` or `client-ready-ignored` with a reason. A worker that exits before accepting readiness logs `stopped-before-client-ready`.
4. After acceptance, the worker logs `greeting-requested` and the outcome of its speech call. The browser logs `first-tutor-status` when it processes the first status update. Confirm audible playback in the browser.

### Run checks

```sh
npm run typecheck
npm test
npm run build
```

The session route issues the x402 room and speech grants. The worker in `agent/tutor-agent.ts` joins the room, listens for student speech, and sends audio and transcript updates back to the browser. Lesson content and objectives are in `lessons/` and `lib/languages.ts`.

[Agent SDK](https://github.com/dTelecom/agents-js) · [x402 client](https://github.com/dTelecom/x402-client) · [Speech languages and voices](https://docs.dtelecom.org/ai/languages-and-voices/)

## License

Apache-2.0
