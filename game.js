const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const W = canvas.width;
const H = canvas.height;
const TILE = 32;
const WORLD_W = 96;
const WORLD_H = 96;

const keys = new Set();
const player = { x: 48 * TILE, y: 48 * TILE };
const camera = { x: player.x, y: player.y };
const crystals = [
  { x: 23 * TILE, y: 24 * TILE, collected: false },
  { x: 58 * TILE, y: 18 * TILE, collected: false },
  { x: 72 * TILE, y: 67 * TILE, collected: false },
  { x: 31 * TILE, y: 75 * TILE, collected: false },
  { x: 82 * TILE, y: 38 * TILE, collected: false }
];
const npcs = [
  { name: "Luma", x: 45 * TILE, y: 46 * TILE, color: "#ffb4dc", phase: 0.2 },
  { name: "Bramble", x: 65 * TILE, y: 56 * TILE, color: "#87f5aa", phase: 1.8 },
  { name: "Ondine", x: 26 * TILE, y: 51 * TILE, color: "#96d2ff", phase: 3.4 }
];

let message = "Retrouve les 5 cristaux lunaires.";
let messageUntil = 0;
let questComplete = false;
let lastTime = 0;

function hash2(x, y) {
  let value = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) >>> 0;
  value = (value ^ (value >>> 13));
  value = Math.imul(value, 1274126177) >>> 0;
  value = (value ^ (value >>> 16)) >>> 0;
  return value / 4294967295;
}

function worldTile(x, y) {
  if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return "water";
  const water = Math.abs(hash2(x, y) - 0.5);
  const ridge = Math.sin(x * 0.16) + Math.cos(y * 0.13);
  if (ridge + hash2(x + 100, y - 70) * 1.4 < -1.55) return "water";
  if (water < 0.055 && ridge < -0.2) return "water";
  if (hash2(x * 3, y * 3) > 0.86) return "stone";
  if (hash2(x + 50, y + 50) > 0.69) return "forest";
  return "grass";
}

function blocked(x, y) {
  return ["water", "stone"].includes(worldTile(Math.floor(x / TILE), Math.floor(y / TILE)));
}

function setMessage(text, seconds = 4) {
  message = text;
  messageUntil = performance.now() + seconds * 1000;
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function loadSave() {
  try {
    const data = JSON.parse(localStorage.getItem("monde-des-fees-save"));
    if (!data) return;
    player.x = data.player[0];
    player.y = data.player[1];
    data.crystals.forEach((collected, i) => crystals[i].collected = collected);
  } catch (_) {}
}

function saveGame() {
  localStorage.setItem("monde-des-fees-save", JSON.stringify({
    player: [player.x, player.y],
    crystals: crystals.map(crystal => crystal.collected)
  }));
  setMessage("Progression sauvegardee.");
}

function interact() {
  const npc = npcs
    .map(item => ({ item, d: distance(player, item) }))
    .filter(entry => entry.d < 68)
    .sort((a, b) => a.d - b.d)[0];
  if (!npc) {
    setMessage("Personne a proximite.");
    return;
  }
  const remaining = crystals.filter(crystal => !crystal.collected).length;
  setMessage(remaining
    ? `${npc.item.name}: il reste ${remaining} cristal${remaining > 1 ? "ux" : ""} a trouver.`
    : `${npc.item.name}: le Royaume des Fees brille a nouveau!`);
}

function update(dt, time) {
  let dx = 0;
  let dy = 0;
  if (keys.has("ArrowRight") || keys.has("d")) dx++;
  if (keys.has("ArrowLeft") || keys.has("q") || keys.has("a")) dx--;
  if (keys.has("ArrowDown") || keys.has("s")) dy++;
  if (keys.has("ArrowUp") || keys.has("z") || keys.has("w")) dy--;
  if (dx || dy) {
    const length = Math.hypot(dx, dy);
    dx = dx / length * 210 * dt;
    dy = dy / length * 210 * dt;
    if (!blocked(player.x + dx, player.y)) player.x += dx;
    if (!blocked(player.x, player.y + dy)) player.y += dy;
    player.x = Math.max(16, Math.min(WORLD_W * TILE - 16, player.x));
    player.y = Math.max(16, Math.min(WORLD_H * TILE - 16, player.y));
  }

  for (const crystal of crystals) {
    if (!crystal.collected && distance(player, crystal) < 42) {
      crystal.collected = true;
      const remaining = crystals.filter(item => !item.collected).length;
      setMessage(remaining ? "Cristal lunaire capture!" : "La lumiere est restauree!");
      questComplete = remaining === 0;
    }
  }

  camera.x += (player.x - camera.x) * Math.min(1, dt * 5);
  camera.y += (player.y - camera.y) * Math.min(1, dt * 5);
  for (const npc of npcs) npc.y = npc.baseY + Math.sin(time * 0.0008 + npc.phase) * 2;
}

function drawWorld(time) {
  const camX = camera.x - W / 2;
  const camY = camera.y - H / 2;
  const startX = Math.max(0, Math.floor(camX / TILE) - 1);
  const startY = Math.max(0, Math.floor(camY / TILE) - 1);
  const endX = Math.min(WORLD_W, Math.ceil((camX + W) / TILE) + 1);
  const endY = Math.min(WORLD_H, Math.ceil((camY + H) / TILE) + 1);

  for (let ty = startY; ty < endY; ty++) {
    for (let tx = startX; tx < endX; tx++) {
      const tile = worldTile(tx, ty);
      const x = tx * TILE - camX;
      const y = ty * TILE - camY;
      ctx.fillStyle = tile === "water" ? "#468ebc"
        : tile === "stone" ? "#768780"
        : tile === "forest" ? "#4e915f" : "#7eb563";
      ctx.fillRect(x, y, TILE, TILE);

      if (tile === "grass" && hash2(tx, ty) > 0.82) {
        ctx.fillStyle = "#f5d764";
        ctx.beginPath(); ctx.arc(x + 8, y + 10, 2, 0, Math.PI * 2); ctx.fill();
      } else if (tile === "forest") {
        ctx.fillStyle = "#316945";
        ctx.beginPath(); ctx.arc(x + 16, y + 15, 10, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#5ba65b";
        ctx.beginPath(); ctx.arc(x + 12, y + 12, 6, 0, Math.PI * 2); ctx.fill();
      } else if (tile === "stone") {
        ctx.fillStyle = "#9ca79e";
        ctx.beginPath();
        ctx.moveTo(x + 8, y + 23); ctx.lineTo(x + 13, y + 10);
        ctx.lineTo(x + 23, y + 14); ctx.lineTo(x + 25, y + 23); ctx.fill();
      }
    }
  }

  for (const crystal of crystals) {
    if (crystal.collected) continue;
    const x = crystal.x - camX;
    const y = crystal.y - camY;
    const pulse = 3 + Math.round(Math.sin(time / 180) * 2);
    ctx.fillStyle = "#ffdcfa";
    ctx.beginPath(); ctx.arc(x, y, pulse + 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#c882ff";
    ctx.beginPath(); ctx.arc(x, y, pulse, 0, Math.PI * 2); ctx.fill();
  }

  let nearest = null;
  let nearestDistance = Infinity;
  for (const npc of npcs) {
    if (npc.baseY === undefined) npc.baseY = npc.y;
    const d = distance(player, npc);
    if (d < nearestDistance) { nearest = npc; nearestDistance = d; }
    const x = npc.x - camX;
    const y = npc.y - camY;
    ctx.fillStyle = npc.color;
    ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
  }

  const px = player.x - camX;
  const py = player.y - camY;
  ctx.fillStyle = "#fff";
  ctx.beginPath(); ctx.arc(px, py, 16, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#aa78e6";
  ctx.beginPath(); ctx.arc(px, py, 12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffe1aa";
  ctx.beginPath(); ctx.arc(px - 5, py - 3, 4, 0, Math.PI * 2); ctx.fill();

  if (nearest && nearestDistance < 68) {
    ctx.font = "16px system-ui";
    const text = "E - parler";
    const width = ctx.measureText(text).width;
    const x = nearest.x - camX;
    const y = nearest.y - camY - 24;
    ctx.fillStyle = "rgba(45,55,70,.95)";
    ctx.beginPath();
    ctx.roundRect(x - width / 2 - 8, y - 12, width + 16, 24, 5);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.fillText(text, x, y + 5);
  }
}

function drawHUD() {
  ctx.fillStyle = "rgba(32,40,58,.85)";
  ctx.beginPath(); ctx.roundRect(12, 12, 270, 72, 8); ctx.fill();
  ctx.fillStyle = "#ffdcaa";
  ctx.font = "28px system-ui";
  ctx.textAlign = "left";
  ctx.fillText("Cristaux lunaires", 24, 41);
  ctx.fillStyle = "#fff";
  const collected = crystals.filter(crystal => crystal.collected).length;
  ctx.fillText(`${collected} / ${crystals.length}`, 24, 70);

  if (performance.now() < messageUntil) {
    ctx.font = "20px system-ui";
    const width = ctx.measureText(message).width;
    ctx.fillStyle = "rgba(45,55,70,.95)";
    ctx.beginPath();
    ctx.roundRect(W / 2 - width / 2 - 12, H - 52, width + 24, 34, 8);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.fillText(message, W / 2, H - 29);
  }

  ctx.font = "16px system-ui";
  ctx.fillStyle = "rgba(210,220,230,.95)";
  ctx.textAlign = "right";
  ctx.fillText("ZQSD / Fleches  E: parler", W - 12, H - 12);
}

function drawMinimap() {
  const size = 130;
  const x0 = W - size - 12;
  const y0 = 12;
  ctx.fillStyle = "#192330";
  ctx.fillRect(x0 - 3, y0 - 3, size + 6, size + 6);
  const step = size / WORLD_W;
  for (let ty = 0; ty < WORLD_H; ty += 2) {
    for (let tx = 0; tx < WORLD_W; tx += 2) {
      const tile = worldTile(tx, ty);
      ctx.fillStyle = tile === "water" ? "#4b7d9b"
        : tile === "forest" ? "#4a7d52" : "#739b5f";
      ctx.fillRect(x0 + tx * step, y0 + ty * step, step * 2 + 1, step * 2 + 1);
    }
  }
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(x0 + player.x / TILE * step, y0 + player.y / TILE * step, 3, 0, Math.PI * 2);
  ctx.fill();
}

function loop(time) {
  const dt = Math.min((time - lastTime) / 1000 || 0, 0.05);
  lastTime = time;
  update(dt, time);
  drawWorld(time);
  drawHUD();
  drawMinimap();
  requestAnimationFrame(loop);
}

window.addEventListener("keydown", event => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"," ","w","a","s","d","q","z","e"].includes(key)) event.preventDefault();
  keys.add(key);
  if (key === "e") interact();
  if (key === "F5") { event.preventDefault(); saveGame(); }
  if (key === "F9") { event.preventDefault(); loadSave(); setMessage("Progression chargee."); }
});
window.addEventListener("keyup", event => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  keys.delete(key);
});

for (const button of document.querySelectorAll("[data-key]")) {
  const key = button.dataset.key;
  button.addEventListener("pointerdown", event => { event.preventDefault(); keys.add(key); });
  button.addEventListener("pointerup", () => keys.delete(key));
  button.addEventListener("pointercancel", () => keys.delete(key));
  button.addEventListener("pointerleave", () => keys.delete(key));
}
document.querySelector("[data-action='interact']").addEventListener("pointerdown", interact);

loadSave();
messageUntil = performance.now() + 8000;
requestAnimationFrame(loop);
