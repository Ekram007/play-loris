# Loris (লরিজ) — 6-Player Multiplayer Card Game

A real-time 6-player (3v3) Bangladeshi **Loris** trick-taking card game built for web and mobile, featuring authentic rules, smart AI bots, and live multiplayer rooms.

**Play Live:** https://play.loris-game.workers.dev

## Features
- **Authentic 6-Player 3v3 Rules:** Alternating teams (`A / B / A / B / A / B`), 48-card deck (`3`–`A` with `3♣` replaced by the Supreme Joker), 8 tricks per hand.
- **Complete Bidding & Contracts:** Bids `4`–`8`, automatic Full Sweep (`±16`) on Bid `8`, 6–0 Full Sweep call, Opponent Double (`±2×Bid`), and 7th-Card Blind Partner Trump.
- **Loris Card Rules:** Joker locked on Trick 1 & Trick 8 (forced by Trick 7), mandatory trump on Joker lead, mandatory over-trump on trump lead, zero-sum `±32` number-line scoring, and Minus-Team Penalty Deal.
- **Real-Time Multiplayer + AI Fill:** Create or join a room with a shareable code; empty seats are automatically filled by AI bots.

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4
- **Backend:** Cloudflare Workers + SQLite-backed Durable Objects (WebSocket Hibernation API)

## Local Development
```bash
npm install
npm run dev
```

## Build & Deploy
```bash
npm run typecheck
npm run build
npx wrangler deploy
```
