// Canvas renderer: board, terrain art, unit silhouettes, initiative strip,
// side panel with combat forecast, battle log and all overlay screens.
// Layout is a fixed 1280x720 stage; input-controls.js hit-tests the
// buttons registered here each frame.
import { CAMPAIGN } from "./campaign-maps.js";
import { CLASSES } from "./units.js";
import { TERRAIN, key, unitAt, attackableTiles } from "./board-terrain.js";
import { activeUnit, unitById } from "./game-state.js";
import { isMuted } from "./audio-synth.js";

export const BOARD = { x: 28, y: 108, tw: 70, th: 66 };
export const PANEL = { x: 818, y: 60, w: 434, h: 652 };
const INK = "#f2ead8";
const DIM = "#b9c2cf";
const GOLD = "#e8b64c";
const TEAL = "#2fa08c";
const RUST = "#d96b43";

export const tileCenter = (x, y) => ({
  cx: BOARD.x + (x + 0.5) * BOARD.tw,
  cy: BOARD.y + (y + 0.5) * BOARD.th,
});
export function tileFromPixel(px, py) {
  const x = Math.floor((px - BOARD.x) / BOARD.tw);
  const y = Math.floor((py - BOARD.y) / BOARD.th);
  if (x < 0 || y < 0 || x >= 11 || y >= 8) return null;
  return { x, y };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function panelBox(ctx, x, y, w, h, fill = "rgba(24,32,44,0.92)") {
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = "rgba(232,182,76,0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}
function text(ctx, str, x, y, size = 14, colour = INK, align = "left", weight = "") {
  ctx.font = `${weight} ${size}px Georgia, serif`.trim();
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(str, x, y);
}
function wrapText(ctx, str, x, y, maxW, size = 14, colour = INK, lh = 19) {
  ctx.font = `${size}px Georgia, serif`;
  const words = String(str).split(" ");
  let line = "", yy = y;
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      text(ctx, line, x, yy, size, colour);
      line = word; yy += lh;
    } else line = test;
  }
  if (line) text(ctx, line, x, yy, size, colour);
  return yy + lh;
}
function button(ctx, state, id, x, y, w, h, label, opts = {}) {
  const disabled = !!opts.disabled;
  const active = !!opts.active;
  rr(ctx, x, y, w, h, 8);
  ctx.fillStyle = disabled ? "#2a3240" : active ? "#8a6420" : opts.fill || "#274b5e";
  ctx.fill();
  ctx.strokeStyle = active ? GOLD : "rgba(242,234,216,0.35)";
  ctx.lineWidth = active ? 2.5 : 1.2;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 6, opts.size || 16,
    disabled ? "#7c8798" : INK, "center", "bold");
  if (!disabled) state.buttons.push({ id, x, y, w, h });
}

// Deterministic speckle so tiles have texture without flickering.
function speckle(ctx, x, y, w, h, seed, colour, n = 7) {
  ctx.fillStyle = colour;
  for (let i = 0; i < n; i++) {
    const px = x + ((Math.sin(seed * 127.1 + i * 311.7) * 43758.5) % 1 + 1) % 1 * w;
    const py = y + ((Math.sin(seed * 269.5 + i * 183.3) * 28001.8) % 1 + 1) % 1 * h;
    ctx.fillRect(px, py, 2.4, 2.4);
  }
}

const TILE_FILL = {
  ".": ["#7d9b57", "#74924f"], F: ["#4d7a45", "#456f3e"], H: ["#a08b5e", "#978153"],
  R: ["#2e6f8e", "#2a6784"], B: ["#8a6a44", "#7f613d"], U: ["#8d8a7c", "#827f71"],
  "=": ["#b09a6d", "#a68f62"], S: ["#6e5546", "#644c3f"],
};

function drawTerrainIcon(ctx, ch, x, y, w, h, time) {
  const cx = x + w / 2, cy = y + h / 2;
  ctx.save();
  if (ch === "F") {
    for (const [ox, oy, s] of [[-16, 8, 1], [14, 10, 0.85], [0, -6, 1.15]]) {
      ctx.fillStyle = "#5a4028";
      ctx.fillRect(cx + ox - 2.5, cy + oy + 8 * s, 5, 9 * s);
      ctx.fillStyle = "#2e5c33";
      for (let i = 0; i < 3; i++) {
        const tw = (26 - i * 6) * s, ty = cy + oy + 10 * s - i * 11 * s;
        ctx.beginPath();
        ctx.moveTo(cx + ox - tw / 2, ty);
        ctx.lineTo(cx + ox + tw / 2, ty);
        ctx.lineTo(cx + ox, ty - 16 * s);
        ctx.closePath(); ctx.fill();
      }
    }
  } else if (ch === "H") {
    ctx.fillStyle = "#7d6a45";
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy + 18); ctx.lineTo(cx - 4, cy - 20); ctx.lineTo(cx + 16, cy + 18);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#8f7a50";
    ctx.beginPath();
    ctx.moveTo(cx - 2, cy + 18); ctx.lineTo(cx + 14, cy - 12); ctx.lineTo(cx + 28, cy + 18);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#f4efe2";
    ctx.beginPath();
    ctx.moveTo(cx - 11, cy - 8); ctx.lineTo(cx - 4, cy - 20); ctx.lineTo(cx + 3, cy - 8);
    ctx.lineTo(cx - 1, cy - 4); ctx.lineTo(cx - 5, cy - 9); ctx.lineTo(cx - 8, cy - 4);
    ctx.closePath(); ctx.fill();
  } else if (ch === "R") {
    ctx.strokeStyle = "rgba(190,230,245,0.75)";
    ctx.lineWidth = 2.4;
    for (let row = 0; row < 3; row++) {
      const yy = y + 14 + row * 20;
      const off = Math.sin(time * 1.6 + row * 1.7 + x * 0.05) * 4;
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const px = x + 6 + i * (w - 12) / 4 + off;
        const py = yy + Math.sin(i * 1.9 + time * 2) * 2.6;
        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  } else if (ch === "B") {
    ctx.fillStyle = "#6f5433";
    for (let i = 0; i < 4; i++) ctx.fillRect(x + 3, y + 6 + i * (h - 10) / 4, w - 6, 3);
    ctx.fillStyle = "#59422a";
    ctx.fillRect(x + 5, y + 2, 6, h - 4);
    ctx.fillRect(x + w - 11, y + 2, 6, h - 4);
  } else if (ch === "U") {
    ctx.fillStyle = "#a9a695";
    ctx.fillRect(cx - 24, cy - 6, 9, 24);
    ctx.fillRect(cx - 27, cy - 12, 15, 7);
    ctx.fillRect(cx + 12, cy - 16, 9, 34);
    ctx.fillRect(cx + 9, cy - 21, 15, 7);
    ctx.fillStyle = "#7c7a6c";
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy + 18); ctx.lineTo(cx + 2, cy + 4); ctx.lineTo(cx + 12, cy + 18);
    ctx.closePath(); ctx.fill();
  } else if (ch === "=") {
    ctx.strokeStyle = "rgba(90,72,44,0.8)";
    ctx.lineWidth = 3;
    ctx.setLineDash([9, 8]);
    ctx.beginPath(); ctx.moveTo(x + 4, cy); ctx.lineTo(x + w - 4, cy); ctx.stroke();
    ctx.setLineDash([]);
  } else if (ch === "S") {
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(cx, cy + 12, 24, 10, 0, 0, Math.PI * 2); ctx.stroke();
    drawFlame(ctx, cx, cy + 8, 1.25, time);
    ctx.fillStyle = "#4c3a30";
    ctx.fillRect(cx - 28, cy - 14, 7, 28);
    ctx.fillRect(cx + 21, cy - 14, 7, 28);
  }
  ctx.restore();
}

function drawFlame(ctx, cx, cy, s, time) {
  const flick = Math.sin(time * 9 + cx) * 2;
  ctx.fillStyle = "#e86a2a";
  ctx.beginPath();
  ctx.moveTo(cx - 8 * s, cy);
  ctx.quadraticCurveTo(cx - 9 * s, cy - 16 * s, cx + flick, cy - 26 * s);
  ctx.quadraticCurveTo(cx + 9 * s, cy - 15 * s, cx + 8 * s, cy);
  ctx.quadraticCurveTo(cx, cy + 5 * s, cx - 8 * s, cy);
  ctx.fill();
  ctx.fillStyle = "#f7c948";
  ctx.beginPath();
  ctx.moveTo(cx - 4 * s, cy);
  ctx.quadraticCurveTo(cx, cy - 13 * s, cx + 4 * s, cy);
  ctx.quadraticCurveTo(cx, cy + 3 * s, cx - 4 * s, cy);
  ctx.fill();
}

// Distinct flat-vector silhouette per class. s = overall scale (~1 on board).
export function drawUnitFigure(ctx, classId, cx, cy, s, hero, time = 0) {
  const main = hero ? "#1f7a6d" : "#a8432b";
  const dark = hero ? "#14544b" : "#6e2b1b";
  const accent = hero ? GOLD : "#e08a4c";
  const skin = hero ? "#eec39a" : "#c98d64";
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.lineJoin = "round";

  if (classId === "hound") {
    ctx.fillStyle = dark;
    for (const lx of [-14, -6, 8, 15]) ctx.fillRect(lx - 2.5, 8, 5, 13);
    ctx.fillStyle = main;
    ctx.beginPath(); ctx.ellipse(0, 2, 21, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(20, -6, 10, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = dark;
    ctx.beginPath(); // snout + ears + tail
    ctx.moveTo(26, -8); ctx.lineTo(36, -3); ctx.lineTo(26, 1); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(13, -12); ctx.lineTo(17, -22); ctx.lineTo(21, -11); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = dark; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-20, -2); ctx.quadraticCurveTo(-30, -12, -27, -20); ctx.stroke();
    ctx.strokeStyle = accent; ctx.lineWidth = 3.4; // spiked collar
    ctx.beginPath(); ctx.moveTo(12, -12); ctx.lineTo(15, 2); ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(22, -8, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return;
  }

  const big = classId === "brute" || classId === "boss";
  const wHalf = big ? 17 : 12.5;

  // cloak / cape behind
  if (["skirmisher", "boss", "shaman", "pyre"].includes(classId)) {
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-wHalf - 3, 22); ctx.lineTo(0, -16); ctx.lineTo(wHalf + 3, 22);
    ctx.closePath(); ctx.fill();
  }
  // legs
  ctx.fillStyle = "#3a3f4a";
  ctx.fillRect(-wHalf + 2, 12, 8, 12);
  ctx.fillRect(wHalf - 10, 12, 8, 12);
  // torso
  ctx.fillStyle = main;
  ctx.beginPath();
  ctx.moveTo(-wHalf, 16); ctx.lineTo(-wHalf + 2, -8); ctx.lineTo(wHalf - 2, -8);
  ctx.lineTo(wHalf, 16); ctx.closePath(); ctx.fill();
  ctx.fillStyle = accent;
  ctx.fillRect(-wHalf + 1, 8, wHalf * 2 - 2, 4); // belt / sash
  // head
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, -16, 8.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#26221f";
  ctx.beginPath(); ctx.arc(-3, -16, 1.5, 0, Math.PI * 2); ctx.arc(3, -16, 1.5, 0, Math.PI * 2); ctx.fill();

  if (classId === "warden") {
    ctx.fillStyle = "#9fb4c4"; // helmet + plume
    ctx.beginPath(); ctx.arc(0, -18, 9.5, Math.PI, 0); ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.moveTo(-2, -27); ctx.quadraticCurveTo(6, -34, 12, -28);
    ctx.quadraticCurveTo(4, -27, 0, -24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#7d97ab"; // tower shield
    rr(ctx, -30, -12, 19, 38, 6); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = TEAL;
    ctx.beginPath(); ctx.arc(-20.5, 2, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#dfe7ee"; ctx.lineWidth = 4; // sword
    ctx.beginPath(); ctx.moveTo(15, 6); ctx.lineTo(27, -16); ctx.stroke();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(11, 1); ctx.lineTo(18, 8); ctx.stroke();
  } else if (classId === "longbow") {
    ctx.fillStyle = dark; // hood
    ctx.beginPath();
    ctx.moveTo(-10, -10); ctx.quadraticCurveTo(-11, -28, 2, -29);
    ctx.quadraticCurveTo(12, -24, 10, -10); ctx.quadraticCurveTo(0, -15, -10, -10);
    ctx.fill();
    ctx.strokeStyle = "#7a5230"; ctx.lineWidth = 3.6; // bow
    ctx.beginPath(); ctx.arc(17, -2, 19, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = "#e8e3d8"; ctx.lineWidth = 1.4;
    const bx = 17 + 19 * Math.cos(1.25), by = 19 * Math.sin(1.25);
    ctx.beginPath(); ctx.moveTo(bx, -2 - by); ctx.lineTo(bx, -2 + by); ctx.stroke();
    ctx.strokeStyle = "#d8c9a3"; ctx.lineWidth = 2.4; // arrow
    ctx.beginPath(); ctx.moveTo(2, -4); ctx.lineTo(30, -4); ctx.stroke();
    ctx.fillStyle = "#dfe7ee";
    ctx.beginPath(); ctx.moveTo(30, -7); ctx.lineTo(37, -4); ctx.lineTo(30, -1); ctx.closePath(); ctx.fill();
  } else if (classId === "pyre") {
    ctx.fillStyle = "#7a4a21"; // pointed hat
    ctx.beginPath();
    ctx.moveTo(-13, -20); ctx.quadraticCurveTo(-2, -46, 9, -44);
    ctx.quadraticCurveTo(6, -30, 13, -20); ctx.closePath(); ctx.fill();
    ctx.fillStyle = GOLD; ctx.fillRect(-13, -22, 26, 4);
    ctx.strokeStyle = "#6b4a2a"; ctx.lineWidth = 4; // staff
    ctx.beginPath(); ctx.moveTo(16, 20); ctx.lineTo(20, -24); ctx.stroke();
    drawFlame(ctx, 20, -24, 0.75, time);
  } else if (classId === "medic") {
    ctx.fillStyle = "#f0ead8"; // coat + cap
    ctx.beginPath();
    ctx.moveTo(-wHalf, 16); ctx.lineTo(-wHalf + 2, -6); ctx.lineTo(wHalf - 2, -6);
    ctx.lineTo(wHalf, 16); ctx.closePath(); ctx.fill();
    ctx.fillStyle = TEAL; ctx.fillRect(-9, -27, 18, 6);
    ctx.fillStyle = "#c0392b"; // cross satchel
    rr(ctx, 8, 2, 17, 15, 3); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillRect(14.5, 4.5, 4, 10); ctx.fillRect(11.5, 7.5, 10, 4);
    ctx.fillStyle = "#c0392b"; // chest cross
    ctx.fillRect(-2, -4, 4, 11); ctx.fillRect(-5.5, -0.5, 11, 4);
  } else if (classId === "skirmisher") {
    ctx.fillStyle = dark; // hood shadow
    ctx.beginPath(); ctx.arc(0, -17, 10.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.strokeStyle = "#dfe7ee"; ctx.lineWidth = 3.4; // twin daggers
    ctx.beginPath(); ctx.moveTo(-14, 4); ctx.lineTo(-25, -8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14, 4); ctx.lineTo(25, -8); ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(0, 2, 3.4, 0, Math.PI * 2); ctx.fill();
  } else if (classId === "brute") {
    ctx.fillStyle = "#8a8f96"; // horned helm
    ctx.beginPath(); ctx.arc(0, -18, 10, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = "#e8e3d8"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-9, -22); ctx.quadraticCurveTo(-20, -26, -19, -34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(9, -22); ctx.quadraticCurveTo(20, -26, 19, -34); ctx.stroke();
    ctx.strokeStyle = "#6b4a2a"; ctx.lineWidth = 5; // maul
    ctx.beginPath(); ctx.moveTo(16, 14); ctx.lineTo(28, -14); ctx.stroke();
    ctx.fillStyle = "#7c7f85";
    rr(ctx, 18, -28, 20, 15, 3); ctx.fill();
    ctx.fillStyle = RUST; ctx.fillRect(-wHalf, -8, wHalf * 2, 6); // rust plate
  } else if (classId === "spearman") {
    ctx.fillStyle = "#8a8f96";
    ctx.beginPath(); ctx.arc(0, -18, 9.5, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = "#7a5230"; ctx.lineWidth = 3.6; // spear
    ctx.beginPath(); ctx.moveTo(14, 20); ctx.lineTo(24, -34); ctx.stroke();
    ctx.fillStyle = "#dfe7ee";
    ctx.beginPath(); ctx.moveTo(21, -30); ctx.lineTo(27, -42); ctx.lineTo(28, -29); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#7d5a3a"; // round shield
    ctx.beginPath(); ctx.arc(-17, 4, 12, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = RUST; ctx.lineWidth = 3; ctx.stroke();
  } else if (classId === "slinger") {
    ctx.fillStyle = RUST; ctx.fillRect(-9, -25, 18, 5); // headband
    ctx.strokeStyle = "#5a4028"; ctx.lineWidth = 2.6; // sling
    ctx.beginPath(); ctx.moveTo(12, -6);
    ctx.quadraticCurveTo(28, -22, 22, -30); ctx.stroke();
    ctx.fillStyle = "#9a958a";
    ctx.beginPath(); ctx.arc(22, -30, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#7d5a3a"; // stone pouch
    rr(ctx, -22, 6, 13, 12, 4); ctx.fill();
  } else if (classId === "shaman" || classId === "boss") {
    ctx.strokeStyle = "#e8e3d8"; ctx.lineWidth = 3.6; // antlers
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 6, -24);
      ctx.quadraticCurveTo(dir * 16, -32, dir * 15, -42);
      ctx.moveTo(dir * 11, -30); ctx.lineTo(dir * 19, -36);
      ctx.stroke();
    }
    ctx.strokeStyle = "#5a4028"; ctx.lineWidth = 4; // charm staff
    ctx.beginPath(); ctx.moveTo(17, 20); ctx.lineTo(21, -22); ctx.stroke();
    drawFlame(ctx, 21, -22, classId === "boss" ? 0.95 : 0.65, time);
    if (classId === "boss") {
      ctx.fillStyle = GOLD;
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawHpBar(ctx, x, y, w, frac, hero) {
  ctx.fillStyle = "rgba(10,14,20,0.75)";
  rr(ctx, x - 1, y - 1, w + 2, 8, 3); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? (hero ? "#57c785" : "#e08a4c") : frac > 0.25 ? "#e8b64c" : "#e04c3c";
  if (frac > 0) { rr(ctx, x, y, Math.max(3, w * frac), 6, 3); ctx.fill(); }
}

function drawBoard(ctx, state) {
  const { x: bx, y: by, tw, th } = BOARD;
  panelBox(ctx, bx - 8, by - 8, tw * 11 + 16, th * 8 + 16, "rgba(18,24,34,0.95)");

  const active = activeUnit(state);
  const attackTiles = state.phase === "battle" && active && !active.acted
    ? attackableTiles(state, active, state.reachable) : new Set();
  const hoverUnit = unitAt(state, state.hover.x, state.hover.y);

  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 11; x++) {
      const ch = state.rows[y][x];
      const px = bx + x * tw, py = by + y * th;
      const fills = TILE_FILL[ch];
      ctx.fillStyle = fills[(x + y) % 2];
      ctx.fillRect(px, py, tw, th);
      speckle(ctx, px, py, tw, th, x * 13 + y * 71, "rgba(0,0,0,0.10)");
      speckle(ctx, px, py, tw, th, x * 31 + y * 17, "rgba(255,255,255,0.07)", 5);
      drawTerrainIcon(ctx, ch, px, py, tw, th, state.time);
      ctx.strokeStyle = "rgba(20,26,18,0.35)";
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, tw - 1, th - 1);

      // movement range: translucent so terrain stays readable
      if (state.reachable?.has(key(x, y)) && !(active && x === active.x && y === active.y)) {
        ctx.fillStyle = state.mode === "dash" ? "rgba(232,182,76,0.34)" : "rgba(64,156,255,0.34)";
        ctx.fillRect(px + 2, py + 2, tw - 4, th - 4);
        ctx.strokeStyle = state.mode === "dash" ? "rgba(232,182,76,0.85)" : "rgba(120,190,255,0.85)";
        ctx.lineWidth = 1.6;
        ctx.strokeRect(px + 2.5, py + 2.5, tw - 5, th - 5);
      }
      // area-ability splash preview
      if (state.forecast?.areaTiles?.some(([tx, ty]) => tx === x && ty === y)) {
        ctx.fillStyle = "rgba(255,122,40,0.42)";
        ctx.fillRect(px + 2, py + 2, tw - 4, th - 4);
        ctx.strokeStyle = "#ffb066"; ctx.lineWidth = 2;
        ctx.strokeRect(px + 2.5, py + 2.5, tw - 5, th - 5);
      }
    }
  }

  // red attack-range ring on enemies the active unit can strike
  if (active && active.hero && state.phase === "battle") {
    for (const u of state.units) {
      if (!u.alive || u.hero) continue;
      if (!attackTiles.has(key(u.x, u.y))) continue;
      const { cx, cy } = tileCenter(u.x, u.y);
      ctx.strokeStyle = "rgba(255,84,64,0.95)";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(cx, cy + 16, 27, 12, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = "rgba(255,150,130,0.8)";
      ctx.lineWidth = 2;
      const px = bx + u.x * tw, py = by + u.y * th;
      for (const [ox, oy, dx, dy] of [[4, 4, 1, 1], [tw - 4, 4, -1, 1], [4, th - 4, 1, -1], [tw - 4, th - 4, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(px + ox + dx * 11, py + oy);
        ctx.lineTo(px + ox, py + oy);
        ctx.lineTo(px + ox, py + oy + dy * 11);
        ctx.stroke();
      }
    }
  }

  // path preview
  if (state.path && state.path.length > 1) {
    ctx.strokeStyle = "#ffe9a8";
    ctx.lineWidth = 4;
    ctx.setLineDash([1, 9]);
    ctx.lineCap = "round";
    ctx.beginPath();
    state.path.forEach((p, i) => {
      const { cx, cy } = tileCenter(p.x, p.y);
      i === 0 ? ctx.moveTo(cx, cy + 14) : ctx.lineTo(cx, cy + 14);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const dest = state.path[state.path.length - 1];
    const { cx, cy } = tileCenter(dest.x, dest.y);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(cx, cy + 14, 15, 7, 0, 0, Math.PI * 2); ctx.stroke();
  }

  // units, back to front
  const sorted = [...state.units].filter((u) => u.alive).sort((a, b) => a.py - b.py);
  for (const u of sorted) {
    const { cx, cy } = tileCenter(u.px + u.lungeX, u.py + u.lungeY);
    const isActive = active && u.id === active.id && state.phase === "battle";
    // ground ring: side colour, gold pulse for the active unit
    ctx.strokeStyle = isActive ? GOLD : u.hero ? "rgba(47,160,140,0.9)" : "rgba(217,107,67,0.9)";
    ctx.lineWidth = isActive ? 3.5 : 2.4;
    const pulse = isActive ? Math.sin(state.time * 5) * 2 : 0;
    ctx.beginPath(); ctx.ellipse(cx, cy + 20, 24 + pulse, 10 + pulse * 0.4, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath(); ctx.ellipse(cx, cy + 21, 20, 8, 0, 0, Math.PI * 2); ctx.fill();

    const bob = state.freeze ? 0 : Math.sin(state.time * 2.4 + u.id * 1.7) * 1.6;
    const scale = u.classId === "boss" ? 1.18 : u.classId === "brute" ? 1.08 : 1;
    if (u.flash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.75, u.flash);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.ellipse(cx, cy - 4, 24, 30, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    drawUnitFigure(ctx, u.classId, cx, cy - 2 + bob, scale, u.hero, state.time);

    // name + hp
    text(ctx, u.name, cx, cy - 40, 12.5, u.hero ? "#c9f2e4" : "#ffd9c4", "center", "bold");
    drawHpBar(ctx, cx - 22, cy - 36, 44, u.hp / u.maxHp, u.hero);
    text(ctx, `${u.hp}`, cx + 27, cy - 29, 12, INK, "left", "bold");
    // status icons
    let sx = cx - 24;
    const icons = [];
    if (u.status.burn > 0) icons.push(["BURN", "#ff8c42"]);
    if (u.status.guard > 0) icons.push(["GUARD", GOLD]);
    if (u.status.slowed > 0) icons.push(["SLOW", "#9fd0ff"]);
    for (const [label, colour] of icons) {
      ctx.font = "bold 9.5px Georgia, serif";
      const wdt = ctx.measureText(label).width + 8;
      rr(ctx, sx, cy + 24, wdt, 13, 4);
      ctx.fillStyle = "rgba(12,16,24,0.85)"; ctx.fill();
      text(ctx, label, sx + wdt / 2, cy + 34, 9.5, colour, "center", "bold");
      sx += wdt + 3;
    }
    if (u.hero && u.cooldown > 0) {
      text(ctx, `cd ${u.cooldown}`, cx + 24, cy + 34, 11, DIM, "left");
    }
  }

  // cursor + hover
  if (state.phase === "battle") {
    const c = state.cursor;
    const px = bx + c.x * tw, py = by + c.y * th;
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.6;
    for (const [ox, oy, dx, dy] of [[3, 3, 1, 1], [tw - 3, 3, -1, 1], [3, th - 3, 1, -1], [tw - 3, th - 3, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(px + ox + dx * 13, py + oy);
      ctx.lineTo(px + ox, py + oy);
      ctx.lineTo(px + ox, py + oy + dy * 13);
      ctx.stroke();
    }
    if (hoverUnit && hoverUnit.id !== state.selectedId) {
      const { cx, cy } = tileCenter(hoverUnit.x, hoverUnit.y);
      ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(cx, cy + 20, 28, 12, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }

  // particles + floating numbers
  for (const p of state.particles) {
    const { cx, cy } = tileCenter(p.x, p.y);
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(cx, cy, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of state.floaters) {
    const { cx, cy } = tileCenter(f.x, f.y);
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.font = `bold ${f.big ? 30 : 22}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.lineWidth = 4; ctx.strokeStyle = "rgba(10,12,18,0.85)";
    ctx.strokeText(f.text, cx, cy);
    ctx.fillStyle = f.colour;
    ctx.fillText(f.text, cx, cy);
  }
  ctx.globalAlpha = 1;

  // phase banner
  if (state.banner && (state.freeze || state.time < state.banner.until)) {
    const label = state.banner.text;
    ctx.font = "bold 21px Georgia, serif";
    const wdt = ctx.measureText(label).width + 44;
    const x = bx + (tw * 11 - wdt) / 2, y = by + 10;
    rr(ctx, x, y, wdt, 38, 9);
    ctx.fillStyle = state.banner.kind === "enemy" ? "rgba(110,36,22,0.92)" : "rgba(16,74,64,0.92)";
    ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, label, x + wdt / 2, y + 26, 21, INK, "center", "bold");
  }
}

function drawInitiative(ctx, state) {
  const x = BOARD.x - 8, y = 60, w = BOARD.tw * 11 + 16, h = 42;
  panelBox(ctx, x, y, w, h);
  text(ctx, "TURN ORDER", x + 12, y + 27, 13, GOLD, "left", "bold");
  const order = state.queue.map((id) => unitById(state, id)).filter(Boolean);
  if (!order.length) return;
  const chipW = Math.min(62, (w - 118) / order.length);
  order.forEach((u, i) => {
    const cx = x + 112 + i * chipW + chipW / 2;
    const isActive = i === state.activePos && state.phase === "battle";
    const done = i < state.activePos;
    rr(ctx, cx - chipW / 2 + 2, y + 4, chipW - 4, h - 8, 7);
    ctx.fillStyle = isActive ? "rgba(232,182,76,0.30)" : u.hero ? "rgba(31,122,109,0.35)" : "rgba(168,67,43,0.35)";
    ctx.fill();
    ctx.strokeStyle = isActive ? GOLD : "rgba(242,234,216,0.25)";
    ctx.lineWidth = isActive ? 2.4 : 1;
    ctx.stroke();
    ctx.save();
    if (!u.alive || done) ctx.globalAlpha = 0.38;
    drawUnitFigure(ctx, u.classId, cx, y + 20, 0.42, u.hero, state.time);
    ctx.restore();
    if (!u.alive) {
      ctx.strokeStyle = "#ff6b5e"; ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx - 9, y + 8); ctx.lineTo(cx + 9, y + 32);
      ctx.moveTo(cx + 9, y + 8); ctx.lineTo(cx - 9, y + 32);
      ctx.stroke();
    }
    drawHpBar(ctx, cx - 14, y + h - 11, 28, u.hp / u.maxHp, u.hero);
  });
}

function drawForecast(ctx, state, x, y, w) {
  const f = state.forecast;
  panelBox(ctx, x, y, w, 196, "rgba(34,26,20,0.95)");
  text(ctx, "COMBAT FORECAST", x + 14, y + 26, 15, GOLD, "left", "bold");
  if (!f) {
    wrapText(ctx,
      "Hover an enemy inside the red ring to preview damage, hit chance, " +
      "crit and the counterattack — before you commit. Blue tiles are " +
      "movement; the dotted line is the path.",
      x + 14, y + 52, w - 28, 14.5, DIM, 20);
    const t = TERRAIN[state.rows[state.hover.y]?.[state.hover.x]];
    if (t) {
      text(ctx, `Terrain: ${t.name}`, x + 14, y + 148, 15, INK, "left", "bold");
      wrapText(ctx, t.blurb, x + 14, y + 170, w - 28, 13.5, DIM, 18);
    }
    return;
  }
  if (f.heal || f.guard) {
    text(ctx, `${f.source.name} → ${f.target.name}`, x + 14, y + 54, 17, INK, "left", "bold");
    text(ctx, f.heal ? `Heal +${f.amount} HP, cleanse burn/slow` : "Guard: half damage for 2 rounds",
      x + 14, y + 84, 16, "#8fe388", "left", "bold");
    wrapText(ctx, "Click to confirm, Esc to cancel.", x + 14, y + 116, w - 28, 14, DIM, 19);
    return;
  }
  if (f.area) {
    text(ctx, `${f.attacker.name} — ${f.abilityName}`, x + 14, y + 54, 17, INK, "left", "bold");
    let yy = y + 82;
    if (!f.targets.length) {
      text(ctx, "No enemies in the splash. Move the target.", x + 14, yy, 15, DIM);
    }
    for (const t of f.targets.slice(0, 4)) {
      text(ctx, `${t.defender.name}: ${t.dmg} dmg · ${t.hit}% hit · ${t.crit}% crit` +
        (t.lethal ? "  ☠ LETHAL" : ""),
        x + 14, yy, 15.5, t.lethal ? "#ff9a8a" : INK, "left", t.lethal ? "bold" : "");
      yy += 24;
    }
    wrapText(ctx, f.note || "Click to unleash, Esc to cancel.", x + 14, yy + 4, w - 28, 13.5, DIM, 18);
    return;
  }
  text(ctx, `${f.attacker.name} → ${f.defender.name}`, x + 14, y + 54, 17, INK, "left", "bold");
  if (f.lethal) {
    rr(ctx, x + w - 112, y + 34, 96, 26, 6);
    ctx.fillStyle = "#a02c1e"; ctx.fill();
    text(ctx, "☠ LETHAL", x + w - 64, y + 53, 15, "#fff", "center", "bold");
  }
  const stats = [
    ["DMG", `${f.dmg}`, "#ffd166"],
    ["HIT", `${f.hit}%`, f.hit >= 75 ? "#8fe388" : f.hit >= 55 ? "#ffd166" : "#ff9a8a"],
    ["CRIT", `${f.crit}%`, INK],
  ];
  stats.forEach(([label, value, colour], i) => {
    const sx = x + 14 + i * ((w - 28) / 3);
    text(ctx, label, sx, y + 82, 13, DIM, "left", "bold");
    text(ctx, value, sx, y + 114, 30, colour, "left", "bold");
  });
  text(ctx, f.counter
    ? `Counter: ${f.counter.dmg} dmg · ${f.counter.hit}% hit${f.counter.lethal ? " — could kill you!" : ""}`
    : "No counterattack (out of their range)",
    x + 14, y + 140, 15, f.counter?.lethal ? "#ff9a8a" : DIM, "left", f.counter ? "bold" : "");
  let yy = y + 162;
  for (const reason of f.reasons.slice(0, 2)) {
    text(ctx, "• " + reason, x + 14, yy, 13.5, DIM);
    yy += 18;
  }
}

function drawPanel(ctx, state) {
  const { x, y, w, h } = PANEL;
  panelBox(ctx, x, y, w, h);
  const active = activeUnit(state);
  const shown = unitById(state, state.selectedId) || active;
  if (!shown) return;
  const cls = CLASSES[shown.classId];
  const px = x + 16, pw = w - 32;

  // portrait + identity
  rr(ctx, px, y + 14, 104, 118, 10);
  ctx.fillStyle = shown.hero ? "rgba(31,122,109,0.30)" : "rgba(168,67,43,0.30)";
  ctx.fill();
  ctx.strokeStyle = shown.hero ? TEAL : RUST; ctx.lineWidth = 2; ctx.stroke();
  drawUnitFigure(ctx, shown.classId, px + 52, y + 82, 1.55, shown.hero, state.time);
  text(ctx, shown.name, px + 118, y + 42, 26, INK, "left", "bold");
  text(ctx, cls.name + (shown.hero ? "" : " · Rustborn"), px + 118, y + 66, 16, shown.hero ? "#7fd4c1" : "#ffb59a");
  text(ctx, `HP ${shown.hp} / ${shown.maxHp}`, px + 118, y + 94, 17, INK, "left", "bold");
  drawHpBar(ctx, px + 118, y + 102, 180, shown.hp / shown.maxHp, shown.hero);
  const ap = shown.id === active?.id
    ? `Move ${shown.moved ? "spent" : "ready"} · Action ${shown.acted ? "spent" : "ready"}`
    : `Acts at speed ${shown.speed}`;
  text(ctx, ap, px + 118, y + 128, 14, GOLD);
  text(ctx, `ATK ${shown.atk}   DEF ${shown.def}   MOV ${shown.movePts}   SPD ${shown.speed}   RNG ${shown.range[0]}–${shown.range[1]}`,
    px, y + 156, 15.5, INK, "left", "bold");
  wrapText(ctx, `${cls.weapon}. ${cls.trait}`, px, y + 178, pw, 13.5, DIM, 17);

  // action buttons (only meaningful on a hero activation)
  const myTurn = state.phase === "battle" && active && active.hero && !state.busy;
  const by = y + 216;
  button(ctx, state, "attack", px, by, 128, 42, "⚔ Attack",
    { disabled: !myTurn || active.acted, active: state.mode === "attack" });
  const ability = cls.ability;
  const cd = active && active.hero ? active.cooldown : 0;
  button(ctx, state, "ability", px + 138, by, 168, 42,
    ability ? `✦ ${ability.name}${cd > 0 ? ` (${cd})` : ""}` : "✦ Ability",
    { disabled: !myTurn || active.acted || !ability || cd > 0,
      active: ["ability", "dash", "guard", "heal"].includes(state.mode), size: 15 });
  button(ctx, state, "wait", px + 316, by, 86, 42, "Wait ⏭",
    { disabled: !myTurn });
  const hint = !myTurn
    ? (state.phase === "battle" ? "Enemy is acting…" : "")
    : state.mode === "attack" ? "Click a red-ringed enemy to strike."
    : state.mode === "ability" ? "Click a tile to target the splash."
    : state.mode === "heal" ? "Click an ally to heal."
    : state.mode === "guard" ? "Click an adjacent ally to guard."
    : state.mode === "dash" ? "Dash: click a gold tile to move again."
    : "Blue tiles: move. Red ring: attack. Hover for forecast.";
  text(ctx, hint, px, by + 64, 14, GOLD);
  if (ability) wrapText(ctx, ability.blurb, px, by + 84, pw, 13, DIM, 16);

  drawForecast(ctx, state, px, y + 330, pw);

  // terrain legend
  const ly = y + 540;
  text(ctx, "TERRAIN", px, ly, 13, GOLD, "left", "bold");
  const legend = [
    ["F", "Forest −25% hit"], ["H", "Hill +range/hit"], ["U", "Ruins −20% hit"],
    ["R", "River: bridge only"], ["=", "Road: fast"], ["S", "Shrine: seize"],
  ];
  legend.forEach(([ch, label], i) => {
    const lx = px + (i % 2) * (pw / 2);
    const yy = ly + 10 + Math.floor(i / 2) * 30;
    ctx.fillStyle = TILE_FILL[ch][0];
    rr(ctx, lx, yy, 34, 24, 4); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.rect(lx, yy, 34, 24); ctx.clip();
    drawTerrainIcon(ctx, ch, lx - 18, yy - 21, 70, 66, state.time);
    ctx.restore();
    text(ctx, label, lx + 42, yy + 17, 13.5, DIM);
  });
}

function drawLog(ctx, state) {
  const x = BOARD.x - 8, y = 644, w = BOARD.tw * 11 + 16, h = 68;
  panelBox(ctx, x, y, w, h);
  text(ctx, "BATTLE LOG", x + 12, y + 22, 13, GOLD, "left", "bold");
  const colours = {
    info: DIM, hit: INK, crit: "#ffd166", miss: "#9fd0ff", good: "#8fe388",
    hurt: "#ff9a8a", ability: "#ffb066", objective: "#ffe9a8",
  };
  // three most recent lines, newest last, sized to read at a glance
  const lines = state.log.slice(-3);
  lines.forEach((entry, i) => {
    const yy = y + 22 + (i + 1) * 14.5;
    ctx.font = "14px Georgia, serif";
    let str = "› " + entry.text;
    while (ctx.measureText(str).width > w - 24 && str.length > 8) str = str.slice(0, -2);
    text(ctx, str, x + 12, yy, 14, colours[entry.kind] || DIM);
  });
}

function drawTopBar(ctx, state) {
  panelBox(ctx, 20, 8, 1240, 46);
  text(ctx, "⚔ EMBERLINE TACTICS", 36, 39, 24, GOLD, "left", "bold");
  const map = CAMPAIGN[state.mapIdx];
  text(ctx, `${map.name}  ·  Round ${state.round}`, 470, 30, 16, INK, "left", "bold");
  text(ctx, `Objective: ${map.objective}`, 470, 48, 13.5, DIM);
  text(ctx, state.difficulty.toUpperCase(), 1052, 38, 14, DIM, "right", "bold");
  button(ctx, state, "help", 1072, 15, 82, 32, "? Help", { size: 14 });
  button(ctx, state, "mute", 1164, 15, 82, 32, isMuted() ? "🔇 Muted" : "🔊 Sound", { size: 14 });
}

function overlayPanel(ctx, w, h) {
  ctx.fillStyle = "rgba(8,11,17,0.62)";
  ctx.fillRect(0, 0, 1280, 720);
  const x = (1280 - w) / 2, y = (720 - h) / 2;
  panelBox(ctx, x, y, w, h, "rgba(22,30,42,0.97)");
  return { x, y };
}

function drawTitle(ctx, state) {
  const { x, y } = overlayPanel(ctx, 760, 560);
  text(ctx, "EMBERLINE TACTICS", 640, y + 84, 52, GOLD, "center", "bold");
  text(ctx, "Five heroes. Three battlefields. Every shot previewed, every miss explained.",
    640, y + 118, 17, DIM, "center");
  ["warden", "longbow", "pyre", "medic", "skirmisher"].forEach((id, i) => {
    const cx = 640 + (i - 2) * 128;
    drawUnitFigure(ctx, id, cx, y + 196, 1.5, true, state.time);
    text(ctx, CLASSES[id].name, cx, y + 248, 15, INK, "center", "bold");
  });
  wrapText(ctx,
    "Units act in initiative order. Move on blue tiles, strike red-ringed " +
    "enemies, and always read the forecast first: forests and ruins give " +
    "cover, hills give height, and a friend beside your target means a flank.",
    x + 70, y + 286, 620, 16, INK, 23);
  text(ctx, "DIFFICULTY", 640, y + 372, 14, GOLD, "center", "bold");
  ["story", "standard", "hard"].forEach((d, i) => {
    button(ctx, state, "diff-" + d, 640 + (i - 1) * 170 - 76, y + 386, 152, 44,
      d[0].toUpperCase() + d.slice(1), { active: state.difficulty === d });
  });
  button(ctx, state, "start", 640 - 150, y + 452, 300, 56, "▶  Start Campaign",
    { size: 21, fill: "#8a6420" });
  text(ctx, "Mouse or keyboard: arrows/WASD · Enter · Esc · Tab · 1–3 · Space",
    640, y + 536, 14, DIM, "center");
}

function drawBrief(ctx, state) {
  const map = CAMPAIGN[state.mapIdx];
  const { x, y } = overlayPanel(ctx, 680, 420);
  text(ctx, map.name, 640, y + 70, 34, GOLD, "center", "bold");
  text(ctx, `Objective: ${map.objective}`, 640, y + 104, 18, INK, "center", "bold");
  wrapText(ctx, map.brief, x + 60, y + 148, 560, 17, DIM, 25);
  const heroes = state.units.filter((u) => u.hero);
  heroes.forEach((u, i) => {
    const cx = 640 + (i - 2) * 112;
    drawUnitFigure(ctx, u.classId, cx, y + 268, 1.15, true, state.time);
    text(ctx, `${u.name} ${u.hp}/${u.maxHp}`, cx, y + 312, 14, INK, "center");
  });
  if (state.mapIdx > 0) {
    text(ctx, "The party rests between maps and recovers 40% HP.",
      640, y + 340, 14.5, "#8fe388", "center");
  }
  button(ctx, state, "begin", 640 - 130, y + 352, 260, 50, "▶  Begin Battle",
    { size: 20, fill: "#8a6420" });
}

function drawEndScreen(ctx, state) {
  const won = state.phase === "victory" || state.phase === "campaign";
  const { x, y } = overlayPanel(ctx, 620, 430);
  text(ctx, state.phase === "campaign" ? "🏆 THE EMBER DIES DOWN"
    : won ? "🏆 VICTORY" : "💀 DEFEAT",
    640, y + 78, 42, won ? GOLD : "#ff9a8a", "center", "bold");
  text(ctx, state.phase === "campaign"
    ? "The shrine is cold, the road is open, and the five walk home."
    : won ? `${CAMPAIGN[state.mapIdx].name} is yours.`
    : "The Rustborn keep the field… this time.",
    640, y + 114, 17, DIM, "center");
  const standing = state.units.filter((u) => u.hero && u.alive);
  const mvp = [...state.units].filter((u) => u.hero)
    .sort((a, b) => b.damageDealt - a.damageDealt)[0];
  const rows = [
    ["Rounds fought", `${state.round}`],
    ["Heroes standing", `${standing.length} / 5`],
    ["Rustborn defeated", `${state.stats.kills}`],
    ["Damage dealt", `${state.stats.damage}`],
    ["MVP", mvp ? `${mvp.name} the ${CLASSES[mvp.classId].name} (${mvp.damageDealt} dmg, ${mvp.kills} kills)` : "—"],
  ];
  rows.forEach(([label, value], i) => {
    const yy = y + 162 + i * 34;
    text(ctx, label, x + 90, yy, 17, DIM);
    text(ctx, value, x + 530, yy, 17, INK, "right", "bold");
  });
  standing.forEach((u, i) => {
    drawUnitFigure(ctx, u.classId, 640 + (i - (standing.length - 1) / 2) * 92,
      y + 356, 0.95, true, state.time);
  });
  if (state.phase === "victory") {
    button(ctx, state, "next", 640 - 260, y + 368, 240, 48, "▶  Next Map", { size: 19, fill: "#8a6420" });
    button(ctx, state, "restart", 640 + 20, y + 368, 240, 48, "↻  Restart Campaign", { size: 17 });
  } else {
    button(ctx, state, "restart", 640 - 140, y + 368, 280, 48,
      state.phase === "defeat" ? "↻  Try Again" : "↻  Play Again", { size: 19, fill: "#8a6420" });
  }
}

function drawHelp(ctx, state) {
  const { x, y } = overlayPanel(ctx, 700, 520);
  text(ctx, "HOW TO PLAY", 640, y + 58, 32, GOLD, "center", "bold");
  const lines = [
    "Turn order: fastest first, heroes and Rustborn interleaved (top strip).",
    "Each activation: one move (blue tiles, path previewed) + one action.",
    "Attack: click a red-ringed enemy. Hover first — the forecast shows",
    "damage, hit %, crit %, counterattack and every modifier behind them.",
    "Terrain: forest/ruins = cover, hill = height + range, river needs",
    "the bridge, roads are fast, the shrine can be seized to win map 3.",
    "Flanking: an ally beside your target adds +15% hit (Skirmisher: backstab).",
    "Abilities have cooldowns: Shield Wall, Volley, Fireball (burns),",
    "Field Dressing (heal + cleanse), Dash (move again).",
    "Status: BURN hurts each round, GUARD halves damage, SLOW stops movement.",
    "Keys: arrows/WASD cursor · Enter confirm · Esc cancel · Tab cycle",
    "heroes · 1 attack · 2 ability · 3 / Space wait.",
  ];
  lines.forEach((line, i) => text(ctx, line, x + 56, y + 104 + i * 30, 16.5, INK));
  button(ctx, state, "help", 640 - 90, y + 452, 180, 44, "Close", { size: 17 });
}

export function render(ctx, state) {
  state.buttons = [];
  ctx.save();
  if (state.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  const grad = ctx.createLinearGradient(0, 0, 0, 720);
  grad.addColorStop(0, "#1b2534");
  grad.addColorStop(1, "#10151d");
  ctx.fillStyle = grad;
  ctx.fillRect(-12, -12, 1304, 744);

  drawTopBar(ctx, state);
  drawInitiative(ctx, state);
  drawBoard(ctx, state);
  drawPanel(ctx, state);
  drawLog(ctx, state);

  if (state.mapIdx === 0 && state.phase === "battle" && state.round === 1 && !state.shot) {
    const x = BOARD.x + 6, y = BOARD.y + BOARD.th * 8 - 58;
    panelBox(ctx, x, y, 470, 50, "rgba(16,40,36,0.92)");
    text(ctx, "Tutorial: blue = move, red ring = can attack, hover = forecast.",
      x + 14, y + 22, 14.5, "#c9f2e4", "left", "bold");
    text(ctx, "Forests give cover; the bridge is the only way across.",
      x + 14, y + 42, 14, DIM);
  }

  if (state.phase === "title") drawTitle(ctx, state);
  else if (state.phase === "brief") drawBrief(ctx, state);
  else if (["victory", "defeat", "campaign"].includes(state.phase)) drawEndScreen(ctx, state);
  if (state.showHelp) drawHelp(ctx, state);
  ctx.restore();
}
