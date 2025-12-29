## Dev setup

### Requirements

- Node.js (use the version defined by your environment/tooling; this repo is plain Node + ESM)

### Install + run

From the repo root:

- `npm install`
- `npm run start` (or `node server/server.js`)
- Open `http://localhost:4177`

### `.env` in development

- Copy `env.example` → `.env`
- Only add local secrets to `.env` (never commit)
- See `docs/product/configuration/environment.md`

### Debugging

- Server logs go to stdout
- Browser console is the primary client debug tool (no bundler)

Useful env vars:

- `DEBUG_LOG=1` (server)
- `DEBUG_LOG_CLIENT=1` (injects `window.__DEBUG_LOG__=true` into the app shell)








