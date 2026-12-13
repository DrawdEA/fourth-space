# fourth space

A little city to work in. Walk High Street, step into a café, library, co-work, milk tea bar or rooftop, and work next to other people.

## Run

```
npm install
npm start          # http://localhost:3333
```

Open it in two tabs (or a phone on the same wifi) to see multiplayer.

## Deploy

### Cloudflare (what the live site runs on)

```
node tools/build-cf.mjs     # builds dist/: the site as plain files, with three.js copied in and the security headers in dist/_headers
npx wrangler deploy         # with more than one Cloudflare account: CLOUDFLARE_ACCOUNT_ID=<id> npx wrangler deploy
```

Cloudflare serves the files in `dist/` itself. `cf/worker.js` answers only `/ws` and `/healthz`, and one Durable Object holds the shared world, so everyone is in the same copy of it. The world's logic is `realtime.js`, the same file the Node server uses. `npx wrangler dev` runs the whole thing locally.

### Private rooms

Fort Co-work's door opens a small panel: rent a private room, type an invite key, or walk into the open floor. A private room is a
conference room (`room` in `public/js/zones.js`) reached by a six-character key; the invite is the link `/?room=KEY`. A room has no
npcs and holds 16 people. Nothing is stored: a key is a room for as long as someone is in it, and whoever opens the link next opens
the same room again.

Each room is its own world on the server, so rooms scale sideways instead of filling one process. The client connects to
`/ws?room=KEY`: on Cloudflare that is one Durable Object per key, on a Node host one small in-memory world per key (`MAX_ROOMS`, default 500).

### Voice

People in a private room can talk. The button at the top right joins the call (the browser asks for the microphone), then mutes and
unmutes; the × leaves. A dot by a name means that person is in the call: grey when muted, glowing while they talk.

The sound goes straight between the browsers in the call (WebRTC, `public/js/voice.js`). The server only passes the handshakes along
(`rtc` in `realtime.js`) and only inside private rooms. Everyone in a call is connected to everyone else, so a call holds 8 people.
Two things to know before a real launch: people in a call can learn each other's IP address, and there is no relay (TURN) server, so
two people who are both on strict networks will not connect to each other.

### Any Node host


Any host that runs a long-lived Node process with websockets works (Fly.io, Render, Railway, a VPS). Put it behind HTTPS; browsers need that for the socket and the audio on a real domain.

```
docker build -t fourth-space .
docker run -p 8080:8080 fourth-space
```

State is in memory, so run one instance. `/healthz` returns `ok`. On SIGTERM the server closes sockets cleanly and open tabs reconnect by themselves.

Settings (environment variables, all optional):

| Variable | Default | What it does |
| --- | --- | --- |
| `PORT` | 3333 (8080 in Docker) | port to listen on |
| `ALLOWED_ORIGINS` | same host | comma-separated origins allowed to open the socket, e.g. `https://fourthspace.app` |
| `TRUST_PROXY` | off | set to `1` behind a load balancer so limits use the visitor's address |
| `MAX_CLIENTS` / `MAX_PER_ZONE` / `MAX_PER_IP` | 400 / 80 / 40 | connection limits (per address is generous on purpose: a campus or a mobile carrier is one address). A full place gives the visitor a private copy instead of an error |
| `WEATHER` | real | `sim`, or pin with `clear`, `cloudy`, `rain`, `storm` |

What the server does for you: gzip and ETag caching for every file, a content security policy, origin check on the socket, per-connection rate limits, and every incoming message rebuilt field by field before it is stored or relayed.

## Connection

Built for tabs that sit open for hours on wifi, phones and laptops that sleep.

- **Dropping and coming back.** When the socket is lost, everyone stays where they are on screen and the tab reconnects at once (then a little slower each try, up to 8 s apart). Only after 6 s without the server are the others taken away. Coming back to the tab or getting the network back retries straight away.
- **Same person, new socket.** Each tab has a private key it shows the server when it joins. If it comes back while the server still holds its old socket (a changed network does not close the old one), the server hands the person over to the new socket instead of ignoring it.
- **Silent sockets.** The server says something every 2.5 s. A socket that is open but silent for about 18 s is closed by the tab and replaced.
- **Background tabs.** Browsers slow a hidden tab's timers to as little as once a minute, so the server only gives up on someone after 6 minutes of nothing. The Node server also pings every 30 s, which the browser answers by itself.
- **Movement.** Positions go out ten times a second with the sender's clock on them; the server passes them on twenty times a second. Other people are drawn about 0.15 s in the past (up to 0.5 s on a bad line), gliding between reports, so uneven arrival does not show as stop-and-go.
- **Voice handshakes** have their own, larger message allowance, separate from everyday traffic.

## Brand

Name: `fourth space`, lowercase, two words. The mark is four windows with the fourth one lit (`public/icon.svg`). One typeface (Figtree), dark neutral panels, one accent (`--acc`, the lit-window yellow). Controls use line icons; emoji are kept for things with meaning (reactions, drinks, status, places, weather). `node tools/build-brand.mjs` redraws the app icons and the share image.

## World clock and weather

Time of day and weather are the same for every player. The clock is BGC time (UTC+8). Weather is the real sky over BGC, pulled from open-meteo.com every 10 minutes (no API key), with a simulated fallback. For testing in the browser: `?wx=storm&h=20`.

## Look

A miniature-city diorama: full-resolution smooth render, one pastel palette, soft shadows, contact shading, distance haze and tilt-shift blur (all in `public/js/engine.js`). One overview camera; sitting eases it into a close-up. Slower devices step the effects down automatically; `?q=0..3` pins a quality step (0 = best). Boxes that never move are fused into a few meshes shortly after a place loads, which keeps draw calls low on phones.

It is built to sit open for hours beside real work, so it draws no more than it has to: about 60 frames a second at most, half that while the window is in the background or you have sat untouched for 30 seconds (`?norest` turns that off), and shadows are redrawn every other frame.

## Layout

- `server.js`: static files + websocket relay, one room per zone, last 30 chat lines per zone. Clients send only what changed; the server sends each place one batch ten times a second
- `public/js/zones.js`: the street and the five interiors
- `public/js/game.js`: movement, doors, regulars (bots), multiplayer, main loop
- `public/js/ui.js`: profile, hover cards, chat, music dock, pomodoro / to-do / calendar
- `public/js/music.js`: radio streams, generated lofi station, ambience, sound effects
- `public/sfx/kit.mp3`: every sound effect in one file (54 recordings). `tools/build-sfx.mjs` builds it and prints the table of where each sound sits; swap a sound by editing the list at the top of that script
- `public/js/avatar.js`, `engine.js`, `state.js`: characters, rendering, shared state
- `public/models/people/`: the character models (13 people, one shared rig; idle / walk / sit come from the files, arms are aimed in code, skin / hair / top / bottoms can be recoloured)
- `prototype/`: the earlier single-file prototype

## Before a public launch

- Radio streams come from SomaFM. Ask them before a commercial launch, or keep only the built-in generated station.
- Device marks are stylised hints, not official logos. Check trademark use.
- No moderation yet beyond a chat rate limit and input cleaning: no word filter, no report or block, no admin tools.
- No accounts. Profiles, tasks and settings live in the browser's local storage.
- The calendar is a local agenda, not synced to Google or Apple Calendar.
- One server process holds everything in memory. Past a few hundred people it needs rooms split across processes.
- No analytics or error reporting.

## Credits

Emoji graphics: Twemoji (CC-BY 4.0). Radio: SomaFM. Weather: Open-Meteo. People: "Mini Characters" by Kenney, kenney.nl (CC0; files and licence in `public/models/people/`). Sound effects: "Interface Sounds", "UI Audio", "Impact Sounds" and "RPG Audio" by Kenney (CC0; licence in `public/sfx/`).
