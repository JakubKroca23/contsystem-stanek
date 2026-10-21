import { createServer } from "node:http";
import { parse } from "node:url";
import next from "next";
import { WebSocketServer } from "ws";
import { attachLiveWsHub } from "./lib/live-ws-hub.mjs";

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOSTNAME || "0.0.0.0";
const port = parseInt(process.env.PORT || "3000", 10);
const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/$/, "");
const wsPath = `${basePath}/api/live/ws`;
const warmPath = `${basePath}/api/live/state`;

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

await app.prepare();

const server = createServer((req, res) => {
  const parsed = parse(req.url, true);
  handle(req, res, parsed);
});

const wss = new WebSocketServer({ noServer: true });
let hubReady = false;

function boothLive() {
  return globalThis.__boothLive;
}

function requireBoothLive() {
  const live = boothLive();
  if (!live) throw new Error("Live bridge is not registered");
  return live;
}

server.on("upgrade", (req, socket, head) => {
  const { pathname } = parse(req.url);
  if (pathname === wsPath && hubReady) {
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req);
    });
  } else {
    socket.destroy();
  }
});

await new Promise((resolve) => {
  server.listen(port, hostname, resolve);
});

const warmUrl = `http://127.0.0.1:${port}${warmPath}`;
const warmResponse = await fetch(warmUrl);
if (!warmResponse.ok) {
  throw new Error(`Live bridge warm-up failed: ${warmResponse.status} ${warmResponse.statusText}`);
}

attachLiveWsHub({
  wss,
  getSceneState: () => requireBoothLive().getLiveState(),
  isValidViewToken: (token) => requireBoothLive().isValidViewToken(token),
  subscribeLive: (fn) => requireBoothLive().subscribeLive(fn),
  publicLiveState: (state) => requireBoothLive().publicLiveState(state),
});
hubReady = true;

console.log(`> ready http://${hostname}:${port} ws ${wsPath}`);
