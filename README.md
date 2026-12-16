# BLACKOUT: THE LAST NIGHT — Multiplayer Server

A small Node.js + WebSocket server starter for real-time multiplayer rooms.

## What it does
- Creates joinable room codes (default room: `BLACKOUT`)
- Supports up to 8 connected players per room
- Syncs player position, rotation, weapon, health, and score
- Relays shooting events to other players
- Includes a health-check URL at `/health`
- Supports the six character names: Kameron, Fabian, Julian, Zlatan, Sebastian, Monaco

## Run locally
Install Node.js 20 or newer, then:

```bash
npm install
npm start
```

The server listens on port 3000 by default.

## Deploy to Render
1. Create a GitHub repository and upload these files.
2. In Render, choose **New +** → **Web Service** and connect that repository.
3. Set **Build Command** to `npm install`.
4. Set **Start Command** to `npm start`.
5. Choose a Node runtime and deploy.
6. When deployment finishes, open `https://YOUR-SERVICE.onrender.com/health`.
7. The WebSocket address for the game client is `wss://YOUR-SERVICE.onrender.com`.

## Message protocol

Join:
```json
{"type":"join","room":"BLACKOUT","name":"Player 1","character":"Monaco"}
```

Position update:
```json
{"type":"state","x":1.2,"y":0,"z":4.5,"yaw":1.57,"weapon":"rifle"}
```

Shoot event:
```json
{"type":"shoot","weapon":"rifle","origin":{"x":0,"y":1.6,"z":0},"direction":{"x":0,"y":0,"z":-1}}
```

Damage another player:
```json
{"type":"damage","targetId":"PLAYER_UUID","amount":10}
```

Add score:
```json
{"type":"score","delta":100}
```

## Important
This is the network-server foundation, not a finished game or a publicly deployed server. It relays player state and events; the game client must connect to it and render remote players. Zombie AI, authoritative hit detection, persistence, matchmaking, anti-cheat, and production security still need to be added before a public release. Hosting requires a Render account and deployment approval.
