const http = require("node:http");
const crypto = require("node:crypto");
const { WebSocketServer, WebSocket } = require("ws");

const PORT = Number(process.env.PORT || 3000);
const MAX_PLAYERS_PER_ROOM = 8;
const rooms = new Map();
const clients = new Map();

const characters = new Set([
  "Kameron", "Fabian", "Julian", "Zlatan", "Sebastian", "Monaco"
]);

function roomFor(code) {
  if (!rooms.has(code)) rooms.set(code, new Map());
  return rooms.get(code);
}

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}

function broadcast(room, data, except = null) {
  for (const client of room.values()) {
    if (client.ws !== except) send(client.ws, data);
  }
}

function publicPlayer(player) {
  return {
    id: player.id,
    name: player.name,
    character: player.character,
    x: player.x, y: player.y, z: player.z,
    yaw: player.yaw,
    health: player.health,
    weapon: player.weapon,
    score: player.score,
    alive: player.alive
  };
}

function leave(ws) {
  const info = clients.get(ws);
  if (!info) return;
  const room = rooms.get(info.room);
  if (room) {
    room.delete(info.id);
    broadcast(room, { type: "player-left", id: info.id });
    if (room.size === 0) rooms.delete(info.room);
  }
  clients.delete(ws);
}

function validNumber(n, min, max) {
  return Number.isFinite(n) && n >= min && n <= max;
}

const server = http.createServer((req, res) => {
  if (req.url === "/health" || req.url === "/") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({
      name: "BLACKOUT: THE LAST NIGHT multiplayer server",
      status: "online",
      rooms: rooms.size,
      players: clients.size
    }));
    return;
  }
  res.writeHead(404);
  res.end("Not found");
});

const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });

wss.on("connection", (ws) => {
  ws.isAlive = true;
  ws.on("pong", () => { ws.isAlive = true; });

  ws.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return send(ws, { type: "error", message: "Invalid JSON" }); }

    if (msg.type === "join") {
      if (clients.has(ws)) return send(ws, { type: "error", message: "Already joined a room" });
      const roomCode = String(msg.room || "BLACKOUT").trim().toUpperCase().slice(0, 16);
      const name = String(msg.name || "Survivor").trim().slice(0, 18);
      const character = characters.has(msg.character) ? msg.character : "Kameron";
      const room = roomFor(roomCode);
      if (room.size >= MAX_PLAYERS_PER_ROOM) return send(ws, { type: "error", message: "That room is full (8 players max)" });

      const id = crypto.randomUUID();
      const player = {
        id, ws, name, character,
        x: 0, y: 0, z: 0, yaw: 0,
        health: 100, weapon: "pistol", score: 0, alive: true,
        lastUpdate: 0
      };
      room.set(id, player);
      clients.set(ws, { id, room: roomCode });
      send(ws, {
        type: "joined",
        id,
        room: roomCode,
        maxPlayers: MAX_PLAYERS_PER_ROOM,
        players: [...room.values()].filter(p => p.id !== id).map(publicPlayer)
      });
      broadcast(room, { type: "player-joined", player: publicPlayer(player) }, ws);
      return;
    }

    const info = clients.get(ws);
    if (!info) return send(ws, { type: "error", message: "Join a room first" });
    const room = rooms.get(info.room);
    const player = room && room.get(info.id);
    if (!player) return;

    if (msg.type === "state") {
      const now = Date.now();
      if (now - player.lastUpdate < 25) return;
      player.lastUpdate = now;
      if (validNumber(msg.x, -10000, 10000)) player.x = msg.x;
      if (validNumber(msg.y, -10000, 10000)) player.y = msg.y;
      if (validNumber(msg.z, -10000, 10000)) player.z = msg.z;
      if (validNumber(msg.yaw, -100000, 100000)) player.yaw = msg.yaw;
      if (typeof msg.weapon === "string" && ["pistol", "rifle", "shotgun"].includes(msg.weapon)) player.weapon = msg.weapon;
      broadcast(room, { type: "player-state", player: publicPlayer(player) }, ws);
      return;
    }

    if (msg.type === "shoot") {
      const weapon = ["pistol", "rifle", "shotgun"].includes(msg.weapon) ? msg.weapon : player.weapon;
      broadcast(room, {
        type: "player-shot",
        id: player.id,
        weapon,
        origin: safeVector(msg.origin),
        direction: safeVector(msg.direction)
      });
      return;
    }

    if (msg.type === "damage") {
      const target = room.get(String(msg.targetId || ""));
      const amount = Math.max(0, Math.min(50, Number(msg.amount) || 0));
      if (!target || target.id === player.id || amount <= 0) return;
      target.health = Math.max(0, target.health - amount);
      target.alive = target.health > 0;
      broadcast(room, { type: "player-damaged", id: target.id, health: target.health, alive: target.alive });
      return;
    }

    if (msg.type === "score") {
      const delta = Math.max(0, Math.min(10000, Number(msg.delta) || 0));
      player.score += delta;
      broadcast(room, { type: "player-score", id: player.id, score: player.score });
    }
  });

  ws.on("close", () => leave(ws));
  ws.on("error", () => leave(ws));
});

function safeVector(v) {
  if (!v || typeof v !== "object") return { x: 0, y: 0, z: 0 };
  return {
    x: validNumber(v.x, -10000, 10000) ? v.x : 0,
    y: validNumber(v.y, -10000, 10000) ? v.y : 0,
    z: validNumber(v.z, -10000, 10000) ? v.z : 0
  };
}

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000);

wss.on("close", () => clearInterval(heartbeat));

server.listen(PORT, "0.0.0.0", () => {
  console.log(`BLACKOUT multiplayer server listening on ${PORT}`);
});
