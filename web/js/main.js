import {
  ELEMENTS,
  WEAPONS,
  getSkinsForElement,
  ProgressionStore
} from './gameData.js';
import { soundEngine } from './soundEngine.js';
import { assetLoader } from './assetLoader.js';
import { LobbyPedestalRenderer } from './clayCharacters.js';
import { GameEngine } from './gameEngine.js';

assetLoader.preloadAll();

const progression = new ProgressionStore();
soundEngine.enabled = progression.profile.soundEnabled;

const screens = {
  menu: document.getElementById('screen-menu'),
  loadout: document.getElementById('screen-loadout'),
  game: document.getElementById('screen-game')
};

const menuPreview = new LobbyPedestalRenderer(document.getElementById('menu-preview-canvas'));
const loadoutPreview = new LobbyPedestalRenderer(document.getElementById('loadout-preview-canvas'));

let bannerTimer = null;
const hudBanner = document.getElementById('hud-banner');
const hudGoalBtn = document.getElementById('hud-goal');
const hudGoalText = document.getElementById('hud-goal-text');
const missionDrawer = document.getElementById('mission-drawer');
const missionDrawerTitle = document.getElementById('mission-drawer-title');
const missionDrawerList = document.getElementById('mission-drawer-list');

let currentMission = null;
let missionDrawerOpen = false;
let lastChecklistKey = '';

function setMissionDrawerOpen(open) {
  missionDrawerOpen = open;
  missionDrawer.classList.toggle('hidden', !open);
  hudGoalBtn.classList.toggle('open', open);
  hudGoalBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open && lastHudSnapshot) renderMissionChecklist(lastHudSnapshot);
}

let activeBannerText = '';
let activeBannerUntil = 0;

function showBanner(text, ms = 1800) {
  activeBannerText = text;
  activeBannerUntil = performance.now() + ms;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => {
    activeBannerText = '';
    activeBannerUntil = 0;
    if (lastHudSnapshot) renderStatusSlot(lastHudSnapshot);
  }, ms);
  if (lastHudSnapshot) renderStatusSlot(lastHudSnapshot);
}

// MARK: - Concise, Scannable, Pausable Mission Briefing Card (6s bar + Pause toggle + Start button)

const briefingEl = document.getElementById('floor-briefing');
const briefProgressFill = document.getElementById('brief-progress-fill');
const btnBriefPause = document.getElementById('btn-brief-pause');
const btnBriefStart = document.getElementById('btn-brief-start');
let briefingRaf = null;
let briefingElapsed = 0;
let briefingLastMs = 0;
let briefingPaused = false;
const BRIEFING_DURATION_MS = 6000;

function iconForObjective(obj, biome) {
  if (!obj) return '🎯';
  if (obj.type === 'keycardCourier') return '🔑';
  if (obj.type === 'sniperOverwatch') return '🎯';
  if (obj.type === 'ghostHeist') return '👻';
  if (obj.type === 'hostageRescue') return '🆘';
  if (obj.type === 'sabotage') return obj.miniGame === 'keypad' ? '🔐' : (obj.miniGame === 'conduit' ? '🛸' : '⚡');
  if (obj.type === 'assassination') return '🎯';
  if (obj.type === 'speedExtraction') return '⏱️';
  if (obj.type === 'boss') return biome === 'alien' ? '👽' : '👑';
  return '⚔️';
}

function closeBriefingOverlay(triggerEngine = true) {
  if (briefingRaf) { cancelAnimationFrame(briefingRaf); briefingRaf = null; }
  briefingPaused = false;
  btnBriefPause.classList.remove('paused');
  btnBriefPause.textContent = '⏸ PAUSE';
  briefingEl.classList.add('hidden');
  if (triggerEngine && engine.state === 'BRIEFING') engine.finishBriefing();
}

function showFloorBriefing(data) {
  currentMission = data;
  lastChecklistKey = '';
  missionDrawerTitle.textContent = data.title;
  hudGoalBtn.classList.remove('pulse');
  requestAnimationFrame(() => hudGoalBtn.classList.add('pulse'));
  renderMissionChecklist({ objectiveDone: false, freedHostages: 0, discoveredCode: null, hacksDone: 0, artifactsCollected: 0, relaysDisabled: 0, overwatchDisabled: false, snipersRemaining: 0, hasCourierKeycard: false });

  if (data.isReplay) { closeBriefingOverlay(false); return; }

  document.getElementById('brief-floor-badge').textContent = data.title;
  document.getElementById('brief-target-icon').textContent = iconForObjective(data.objective, data.biome);
  document.getElementById('brief-mission-title').textContent = data.shortObjective || 'COMPLETE OBJECTIVE';

  briefingElapsed = 0;
  briefingPaused = false;
  briefingLastMs = performance.now();
  btnBriefPause.classList.remove('paused');
  btnBriefPause.textContent = '⏸ PAUSE';
  briefProgressFill.style.width = '0%';
  briefingEl.classList.remove('hidden');

  if (briefingRaf) cancelAnimationFrame(briefingRaf);
  const tick = (now) => {
    const delta = Math.min(100, now - briefingLastMs);
    briefingLastMs = now;
    if (!briefingPaused) briefingElapsed += delta;
    const pct = Math.min(100, (briefingElapsed / BRIEFING_DURATION_MS) * 100);
    briefProgressFill.style.width = `${pct}%`;
    if (briefingElapsed >= BRIEFING_DURATION_MS || engine.state !== 'BRIEFING') {
      closeBriefingOverlay(true);
      return;
    }
    briefingRaf = requestAnimationFrame(tick);
  };
  briefingRaf = requestAnimationFrame(tick);
}

btnBriefPause.addEventListener('click', (e) => {
  e.stopPropagation();
  soundEngine.unlock();
  soundEngine.play('uiTap', 0.65);
  briefingPaused = !briefingPaused;
  btnBriefPause.classList.toggle('paused', briefingPaused);
  btnBriefPause.textContent = briefingPaused ? '▶ RESUME' : '⏸ PAUSE';
});

btnBriefStart.addEventListener('click', (e) => {
  e.stopPropagation();
  soundEngine.unlock();
  soundEngine.play('uiTap', 0.8);
  closeBriefingOverlay(true);
});

function renderMissionChecklist(h) {
  if (!currentMission) return;
  const obj = currentMission.objective || {};
  const key = `${currentMission.title}|${h.objectiveDone}|${h.freedHostages}|${h.discoveredCode || ''}|${h.hacksDone}|${h.artifactsCollected}|${h.relaysDisabled}|${h.overwatchDisabled}|${h.snipersRemaining}|${h.hasCourierKeycard}`;
  if (key === lastChecklistKey) return;
  lastChecklistKey = key;

  const items = currentMission.checklist || [];
  missionDrawerList.innerHTML = items.map((line, idx) => {
    let done = false;
    let suffix = '';
    const isLast = idx === items.length - 1;
    if (isLast) {
      done = false;
    } else if (obj.type === 'keycardCourier') {
      if (idx === 0) {
        done = Boolean(h.hasCourierKeycard);
        suffix = done ? ' ✓' : '';
      } else if (idx === 1) {
        done = (h.hacksDone || 0) >= (obj.targetHacks || 1);
        suffix = ` (${h.hacksDone || 0}/${obj.targetHacks || 1})`;
      } else {
        done = (h.artifactsCollected || 0) >= (obj.targetArtifacts || 1);
        suffix = ` (${h.artifactsCollected || 0}/${obj.targetArtifacts || 1})`;
      }
    } else if (obj.type === 'sniperOverwatch') {
      if (idx === 0) {
        done = Boolean(h.overwatchDisabled) || (h.snipersRemaining === 0 && (h.hacksDone || 0) > 0);
        suffix = done ? ' ✓' : ` (${h.snipersRemaining || 0} active)`;
      } else if (idx === 1) {
        done = (h.artifactsCollected || 0) >= (obj.targetArtifacts || 1);
      }
    } else if (obj.type === 'boss') {
      if (idx === 0) {
        done = (h.relaysDisabled || 0) >= (obj.targetRelays || 2);
        suffix = ` (${h.relaysDisabled || 0}/${obj.targetRelays || 2})`;
      } else if (idx === 1) {
        done = Boolean(h.objectiveDone);
      }
    } else if (obj.type === 'hostageRescue') {
      if (idx === 0 && (obj.targetHacks || 0) > 0) {
        done = (h.hacksDone || 0) >= obj.targetHacks;
        suffix = ` (${h.hacksDone || 0}/${obj.targetHacks})`;
      } else {
        done = (h.freedHostages || 0) >= (obj.targetRescues || 1);
        suffix = ` (${h.freedHostages || 0}/${obj.targetRescues || 1})`;
      }
    } else if (obj.type === 'sabotage' && obj.miniGame === 'keypad') {
      if (idx === 0) {
        done = Boolean(h.discoveredCode);
        if (h.discoveredCode) suffix = ` (${h.discoveredCode})`;
      } else if (idx === 1) {
        done = (h.hacksDone || 0) >= (obj.targetHacks || 1);
      } else {
        done = (h.artifactsCollected || 0) >= (obj.targetArtifacts || 1);
      }
    } else if (idx === 0 && (obj.targetHacks || 0) > 0) {
      done = (h.hacksDone || 0) >= obj.targetHacks;
      suffix = ` (${h.hacksDone || 0}/${obj.targetHacks})`;
    } else if ((obj.targetArtifacts || 0) > 0) {
      done = (h.artifactsCollected || 0) >= obj.targetArtifacts;
      suffix = ` (${h.artifactsCollected || 0}/${obj.targetArtifacts})`;
    } else {
      done = Boolean(h.objectiveDone);
    }
    return `<li class="${done ? 'done' : ''}"><span class="mission-check-icon">${done ? '✓' : '○'}</span><span>${line}${suffix}</span></li>`;
  }).join('');
}

// MARK: - Zero-Allocation Floating Combat Popups & Clamped World-Space DOM Labels

const combatPopupNodes = Array.from(document.querySelectorAll('#combat-popup-layer .combat-popup'));
let combatPopupCursor = 0;

function showCombatPopup({ x, y, text, color }) {
  if (!combatPopupNodes.length) return;
  const el = combatPopupNodes[combatPopupCursor % combatPopupNodes.length];
  combatPopupCursor += 1;
  el.textContent = text;
  el.style.color = color || '#4cf5a6';
  el.style.setProperty('--px', `${Math.round(x - 24)}px`);
  el.style.setProperty('--py', `${Math.round(y - 12)}px`);
  el.classList.remove('hidden', 'pop-anim');
  requestAnimationFrame(() => el.classList.add('pop-anim'));
}

const worldLabelNodes = Array.from(document.querySelectorAll('#world-label-layer .world-label'));
function renderWorldLabels(labels) {
  const n = Math.min(worldLabelNodes.length, labels ? labels.length : 0);
  for (let i = 0; i < worldLabelNodes.length; i++) {
    const el = worldLabelNodes[i];
    if (i < n) {
      const item = labels[i];
      if (el._txt !== item.text) { el._txt = item.text; el.textContent = item.text; }
      const cls = `world-label tone-${item.tone || 'cyan'}`;
      if (el._cls !== cls) { el._cls = cls; el.className = cls; }
      const rx = Math.round(item.x);
      const ry = Math.round(item.y);
      if (el._x !== rx || el._y !== ry) {
        el._x = rx;
        el._y = ry;
        el.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -100%)`;
      }
    } else if (el._cls !== 'world-label hidden') {
      el._cls = 'world-label hidden';
      el.className = 'world-label hidden';
      el._x = null;
      el._y = null;
    }
  }
}

// MARK: - Interactive Breaker Box (Real Catenary/Verlet Cable Physics) & Memory Key-Routing Matrix Mini-Games

const modalWire = document.getElementById('modal-minigame-wire');
const modalMatrix = document.getElementById('modal-minigame-matrix');
const modalJammer = document.getElementById('modal-minigame-jammer');
const modalKeypad = document.getElementById('modal-minigame-keypad');
const modalConduit = document.getElementById('modal-minigame-conduit');
let miniGameInterval = null;
let miniGameFinishTimer = null;
let matrixLockoutTimer = null;
let matrixFlashTimer = null;
let breakerRaf = 0;
let jammerRaf = 0;

function closeAllMiniGames() {
  clearInterval(miniGameInterval);
  clearTimeout(miniGameFinishTimer);
  clearTimeout(matrixLockoutTimer);
  clearTimeout(matrixFlashTimer);
  if (breakerRaf) { cancelAnimationFrame(breakerRaf); breakerRaf = 0; }
  if (jammerRaf) { cancelAnimationFrame(jammerRaf); jammerRaf = 0; }
  miniGameInterval = null;
  miniGameFinishTimer = null;
  matrixLockoutTimer = null;
  matrixFlashTimer = null;
  modalWire.classList.add('hidden');
  if (modalMatrix) modalMatrix.classList.add('hidden');
  if (modalJammer) modalJammer.classList.add('hidden');
  modalKeypad.classList.add('hidden');
  modalConduit.classList.add('hidden');
}

function finishMiniGame(success) {
  closeAllMiniGames();
  engine.missionCtrl.completeMiniGame(success);
}

// HARD FIX: Cleanly closes overlay, unlocks input (inputLocked = false), restores state = 'PLAYING', refunds partial progress!
function abortMiniGame() {
  closeAllMiniGames();
  keys.clear();
  joyTouchId = null;
  resetJoystickVisual();
  engine.missionCtrl.abortMiniGame();
}

function openMiniGameModal(cfg) {
  closeAllMiniGames();
  keys.clear();
  joyTouchId = null;
  resetJoystickVisual();
  if (cfg.type === 'keypad') openKeypadMiniGame(cfg.passcode || '4829', cfg.discoveredCode);
  else if (cfg.type === 'conduit') openConduitMiniGame();
  else if (cfg.type === 'jammer') openJammerMiniGame(cfg);
  else if (cfg.type === 'matrix') openMatrixMiniGame(cfg);
  else openBreakerCableMiniGame(cfg);
}

// Industrial Recessed Breaker Box: Multi-Segment Bezier/Catenary Cables with Immediate Cut-Point Separation,
// Verlet Gravity Droop/Swing Physics, Exposed Copper Tips & Bursting Spark Particles
function openBreakerCableMiniGame(cfg = {}) {
  const palette = [
    { id: 'cyan', label: 'CYAN', freq: '420V', color: '#38e8ff', glow: '#93f4ff', sag: 12 },
    { id: 'amber', label: 'AMBER', freq: '680V', color: '#ffb703', glow: '#ffe184', sag: 14 },
    { id: 'crimson', label: 'CRIMSON', freq: '910V', color: '#ff425e', glow: '#ff96a8', sag: 11 },
    { id: 'emerald', label: 'EMERALD', freq: '240V', color: '#4cf5a6', glow: '#a9fbd4', sag: 13 }
  ];
  const targetCount = 2;
  const order = [...palette].sort(() => Math.random() - 0.5).slice(0, targetCount);
  const displayWires = [...palette].sort(() => Math.random() - 0.5);
  let stepIdx = 0;
  let timeLeft = 11.0;
  let locked = false;

  const kickerEl = document.getElementById('mg-wire-kicker');
  if (kickerEl) kickerEl.textContent = '⚡ INDUSTRIAL BREAKER BOX · 480V';
  const orderEl = document.getElementById('mg-wire-order');
  if (orderEl) orderEl.textContent = `SNIP IN ORDER: ${order.map(w => w.label).join(' → ')}`;
  const timerEl = document.getElementById('mg-wire-timer');
  timerEl.textContent = `${timeLeft.toFixed(1)}s`;

  const ledPwr = document.getElementById('breaker-led-pwr');
  const ledLoad = document.getElementById('breaker-led-load');
  if (ledPwr) ledPwr.className = 'breaker-led live';
  if (ledLoad) ledLoad.className = 'breaker-led warn';

  modalWire.classList.remove('hidden');

  const canvas = document.getElementById('breaker-cable-canvas');
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 2));
  const rect = canvas.getBoundingClientRect();
  const W = Math.max(210, Math.round(rect.width || 226));
  const H = Math.max(196, Math.round(rect.height || 208));
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const leftX = 16;
  const rightX = W - 16;
  // Exact 1-to-1 vertical center alignment with the 4 right-side quick-snip buttons!
  const slotH = H / displayWires.length;

  const cables = displayWires.map((w, idx) => {
    const y0 = Math.round(slotH * (idx + 0.5));
    const ctrlX = W * (0.47 + (idx % 2 === 0 ? -0.04 : 0.04));
    const ctrlY = y0 + w.sag;
    return {
      ...w,
      idx,
      y0,
      p0: { x: leftX, y: y0 },
      p1: { x: ctrlX, y: ctrlY },
      p2: { x: rightX, y: y0 },
      cut: false,
      wrongCut: false,
      leftRope: null,
      rightRope: null,
      btnEl: null
    };
  });

  const sparks = [];

  function sampleQuad(c, t) {
    const u = 1 - t;
    return {
      x: u * u * c.p0.x + 2 * u * t * c.p1.x + t * t * c.p2.x,
      y: u * u * c.p0.y + 2 * u * t * c.p1.y + t * t * c.p2.y
    };
  }

  function buildVerletHalf(c, tStart, tEnd, segments, kickX, kickY) {
    const pts = [];
    const curlDir = kickX < 0 ? 1 : -1;
    for (let i = 0; i <= segments; i++) {
      const f = i / segments;
      const t = tStart + (tEnd - tStart) * f;
      const p = sampleQuad(c, t);
      const freeWeight = f * f;
      // Gentle outward + downward kick with soft natural bend so severed ends drape loosely!
      const px = p.x + kickX * freeWeight * 1.15;
      const py = p.y + kickY * freeWeight * 1.45;
      pts.push({
        x: px,
        y: py,
        ox: px - kickX * freeWeight * 0.72,
        oy: py - kickY * freeWeight * 0.72,
        pinned: i === 0,
        curlBias: curlDir * Math.sin(f * Math.PI) * 185
      });
    }
    let segLen = 0;
    for (let i = 0; i < segments; i++) {
      segLen += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    }
    return { pts, restLen: Math.max(4, segLen / segments) };
  }

  function spawnSparks(x, y, color) {
    for (let i = 0; i < 24; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 48 + Math.random() * 145;
      sparks.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        life: 0.32 + Math.random() * 0.34,
        maxLife: 0.66,
        color: i % 3 === 0 ? '#ffffff' : (i % 2 === 0 ? '#fde047' : color)
      });
    }
  }

  function stepRope(rope, dt) {
    if (!rope) return;
    // Softer gravity + subtle lateral wire-stiffness curl so cut cables drape in loose curves instead of stiff vertical lines!
    const grav = 680 * dt * dt;
    const damp = 0.976;
    for (let i = 1; i < rope.pts.length; i++) {
      const p = rope.pts[i];
      if (p.pinned) continue;
      const vx = (p.x - p.ox) * damp;
      const vy = (p.y - p.oy) * damp;
      p.ox = p.x;
      p.oy = p.y;
      p.x += vx + (p.curlBias || 0) * dt * dt;
      p.y += vy + grav;
    }
    for (let iter = 0; iter < 4; iter++) {
      for (let i = 0; i < rope.pts.length - 1; i++) {
        const a = rope.pts[i];
        const b = rope.pts[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const diff = (dist - rope.restLen) / dist;
        if (a.pinned) {
          b.x -= dx * diff;
          b.y -= dy * diff;
        } else {
          a.x += dx * diff * 0.5;
          a.y += dy * diff * 0.5;
          b.x -= dx * diff * 0.5;
          b.y -= dy * diff * 0.5;
        }
      }
      for (const p of rope.pts) {
        if (p.pinned) continue;
        if (p.y > H - 6) p.y = H - 6;
        if (p.x < 8) p.x = 8;
        if (p.x > W - 8) p.x = W - 8;
      }
    }
  }

  function traceSmoothRopePath(pts, offsetY = 0) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y + offsetY);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) * 0.5;
      const my = (pts[i].y + pts[i + 1].y) * 0.5 + offsetY;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y + offsetY, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y + offsetY);
  }

  function drawRope(rope, color, glow) {
    if (!rope || rope.pts.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.lineWidth = 8.5;
    traceSmoothRopePath(rope.pts, 2);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 5.5;
    traceSmoothRopePath(rope.pts, 0);
    ctx.stroke();

    ctx.strokeStyle = glow;
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = 0.65;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Exposed copper strands at the severed tip
    const tip = rope.pts[rope.pts.length - 1];
    const prev = rope.pts[rope.pts.length - 2];
    const ang = Math.atan2(tip.y - prev.y, tip.x - prev.x);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.0;
    for (const spread of [-0.28, 0, 0.28]) {
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(tip.x + Math.cos(ang + spread) * 7.5, tip.y + Math.sin(ang + spread) * 7.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawLug(x, y) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(x - 7, y - 8, 14, 16);
    ctx.fillStyle = '#d99b26';
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x - 3, y - 2);
    ctx.lineTo(x + 3, y + 2);
    ctx.stroke();
  }

  function drawBreakerCanvas(now, dt) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#09101d';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#141f33';
    ctx.fillRect(6, 6, 20, H - 12);
    ctx.fillRect(W - 26, 6, 20, H - 12);
    ctx.strokeStyle = 'rgba(148,163,184,0.12)';
    ctx.lineWidth = 1;
    for (let x = 44; x < W - 36; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 10);
      ctx.lineTo(x, H - 10);
      ctx.stroke();
    }

    const humT = now * 0.004;
    for (const c of cables) {
      drawLug(c.p0.x, c.p0.y);
      drawLug(c.p2.x, c.p2.y);

      if (!c.cut) {
        const humY = Math.sin(humT + c.idx * 1.4) * 1.2;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(0,0,0,0.65)';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(c.p0.x, c.p0.y + 3);
        ctx.quadraticCurveTo(c.p1.x, c.p1.y + humY + 3, c.p2.x, c.p2.y + 3);
        ctx.stroke();
        ctx.strokeStyle = c.color;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(c.p0.x, c.p0.y);
        ctx.quadraticCurveTo(c.p1.x, c.p1.y + humY, c.p2.x, c.p2.y);
        ctx.stroke();
        ctx.strokeStyle = c.glow;
        ctx.lineWidth = 1.8;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.moveTo(c.p0.x, c.p0.y - 1.2);
        ctx.quadraticCurveTo(c.p1.x, c.p1.y + humY - 1.2, c.p2.x, c.p2.y - 1.2);
        ctx.stroke();
        ctx.restore();
      } else {
        stepRope(c.leftRope, dt);
        stepRope(c.rightRope, dt);
        drawRope(c.leftRope, c.color, c.glow);
        drawRope(c.rightRope, c.color, c.glow);
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      s.vy += 420 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y > H - 4) { s.y = H - 4; s.vy *= -0.35; s.vx *= 0.7; }
      const alpha = Math.max(0, Math.min(1, s.life / s.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 0.025, s.y - s.vy * 0.025);
      ctx.stroke();
      ctx.restore();
    }
  }

  function cutCable(cable, cutT = 0.5) {
    if (locked || cable.cut) return;
    const tClamped = Math.max(0.28, Math.min(0.72, cutT));
    const cutPt = sampleQuad(cable, tClamped);
    cable.cut = true;
    // Leave an immediate visible scissor gap (tClamped - 0.08 vs tClamped + 0.08) + downward droop kick!
    cable.leftRope = buildVerletHalf(cable, 0, Math.max(0.14, tClamped - 0.08), 8, -4.6, 5.2);
    cable.rightRope = buildVerletHalf(cable, 1, Math.min(0.86, tClamped + 0.08), 8, 4.6, 5.2);
    spawnSparks(cutPt.x, cutPt.y, cable.color);
    soundEngine.play('wireSnip', 0.95);

    if (cable.btnEl) {
      cable.btnEl.classList.add('cut');
      cable.btnEl.innerHTML = `<span>${cable.label}</span><small>CUT</small>`;
    }

    // Immediately redraw canvas synchronously so severed cable halves sync 100% with the CUT button!
    drawBreakerCanvas(performance.now(), 0.018);

    if (cable.id === order[stepIdx].id) {
      stepIdx += 1;
      if (stepIdx === 1 && ledLoad) ledLoad.className = 'breaker-led tripped';
      if (stepIdx >= order.length) {
        locked = true;
        if (ledPwr) ledPwr.className = 'breaker-led tripped';
        if (ledLoad) ledLoad.className = 'breaker-led tripped';
        clearInterval(miniGameInterval);
        miniGameFinishTimer = setTimeout(() => finishMiniGame(true), 620);
      }
    } else {
      cable.wrongCut = true;
      locked = true;
      soundEngine.play('keypadError', 0.88);
      clearInterval(miniGameInterval);
      miniGameFinishTimer = setTimeout(() => finishMiniGame(false), 450);
    }
  }

  let lastTs = performance.now();
  function renderBreakerFrame(now) {
    const dt = Math.min(0.032, Math.max(0.008, (now - lastTs) / 1000));
    lastTs = now;
    drawBreakerCanvas(now, dt);
    breakerRaf = requestAnimationFrame(renderBreakerFrame);
  }
  breakerRaf = requestAnimationFrame(renderBreakerFrame);

  canvas.onpointerdown = (ev) => {
    if (locked) return;
    ev.preventDefault();
    const b = canvas.getBoundingClientRect();
    const cx = ((ev.clientX - b.left) / Math.max(1, b.width)) * W;
    const cy = ((ev.clientY - b.top) / Math.max(1, b.height)) * H;
    let bestCable = null;
    let bestDist = 24;
    let bestT = 0.5;
    for (const c of cables) {
      if (c.cut) continue;
      for (let i = 1; i <= 19; i++) {
        const t = i / 20;
        const p = sampleQuad(c, t);
        const d = Math.hypot(cx - p.x, cy - p.y);
        if (d < bestDist) {
          bestDist = d;
          bestCable = c;
          bestT = t;
        }
      }
    }
    if (bestCable) cutCable(bestCable, bestT);
  };

  const listEl = document.getElementById('mg-wire-list');
  listEl.innerHTML = '';
  cables.forEach(c => {
    const btn = document.createElement('button');
    btn.className = 'breaker-snip-btn';
    btn.dataset.wireId = c.id;
    btn.style.borderColor = c.color;
    btn.innerHTML = `<span style="color:${c.color}">${c.label}</span><small>✂ ${c.freq}</small>`;
    btn.addEventListener('click', () => cutCable(c, 0.48 + Math.random() * 0.04));
    c.btnEl = btn;
    listEl.appendChild(btn);
  });

  miniGameInterval = setInterval(() => {
    timeLeft = Math.max(0, timeLeft - 0.1);
    timerEl.textContent = `${timeLeft.toFixed(1)}s`;
    if (timeLeft <= 0) finishMiniGame(false);
  }, 100);
}

// Mainframe Memory-Recall Orthogonal Key-Routing Matrix Mini-Game (Strictly Orthogonal ↑↓←→ · Zero Diagonal Jumps!)
function openMatrixMiniGame(cfg = {}) {
  const labels = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C1', 'C2', 'C3'];
  // Pre-validated orthogonal 4-node perimeter/L paths that route cleanly AROUND center B2 (idx=4) firewalls!
  const orthoPaths = [
    [0, 1, 2, 5], [2, 1, 0, 3], [6, 3, 0, 1], [8, 5, 2, 1],
    [0, 3, 6, 7], [2, 5, 8, 7], [6, 7, 8, 5], [8, 7, 6, 3],
    [1, 0, 3, 6], [1, 2, 5, 8], [7, 6, 3, 0], [7, 8, 5, 2]
  ];
  const seq = [...orthoPaths[Math.floor(Math.random() * orthoPaths.length)]];
  const seqSet = new Set(seq);
  // Always place B2 (idx=4) as a crimson firewall + 1 off-path firewall so player routes orthogonally around B2!
  const offPath = [0, 1, 2, 3, 5, 6, 7, 8].filter(i => !seqSet.has(i)).sort(() => Math.random() - 0.5);
  const firewalls = new Set([4, offPath[0]]);

  const routed = [];
  let stepIdx = 0;
  let timeLeft = 14.0;
  let memorizing = true;
  let boardLocked = false;
  let finished = false;

  const kickerEl = document.getElementById('mg-matrix-kicker');
  const titleEl = document.getElementById('mg-matrix-title');
  const timerEl = document.getElementById('mg-matrix-timer');
  const seqEl = document.getElementById('mg-matrix-seq');
  const lockEl = document.getElementById('mg-matrix-lockout');
  const boardEl = document.getElementById('mg-matrix-board');
  const svgEl = document.getElementById('matrix-trace-svg');
  const gridEl = document.getElementById('mg-matrix-grid');
  const peekBtn = document.getElementById('btn-matrix-peek');

  if (kickerEl) kickerEl.textContent = '📡 MAINFRAME · KEY ROUTING';
  if (titleEl) titleEl.textContent = 'MEMORIZE ROUTE (1.5s)';
  timerEl.textContent = `${timeLeft.toFixed(1)}s`;
  lockEl.classList.add('hidden');
  boardEl.classList.remove('locked');
  if (peekBtn) peekBtn.disabled = true;

  function isOrthoAdjacent(a, b) {
    const ar = Math.floor(a / 3), ac = a % 3;
    const br = Math.floor(b / 3), bc = b % 3;
    return (Math.abs(ar - br) + Math.abs(ac - bc)) === 1;
  }

  function nodeCenter(idx) {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    return { x: 54 + col * 96, y: 54 + row * 96 };
  }

  function renderTraceSvg() {
    svgEl.innerHTML = '';
    const ns = 'http://www.w3.org/2000/svg';
    if (memorizing) {
      for (let i = 0; i < seq.length - 1; i++) {
        const a = nodeCenter(seq[i]);
        const b = nodeCenter(seq[i + 1]);
        const line = document.createElementNS(ns, 'line');
        line.setAttribute('x1', String(a.x));
        line.setAttribute('y1', String(a.y));
        line.setAttribute('x2', String(b.x));
        line.setAttribute('y2', String(b.y));
        line.setAttribute('stroke', 'rgba(255, 214, 71, 0.78)');
        line.setAttribute('stroke-width', '5');
        line.setAttribute('stroke-dasharray', '9 7');
        line.setAttribute('stroke-linecap', 'round');
        svgEl.appendChild(line);
      }
    }
    for (let i = 0; i < routed.length - 1; i++) {
      const a = nodeCenter(routed[i]);
      const b = nodeCenter(routed[i + 1]);
      const line = document.createElementNS(ns, 'line');
      line.setAttribute('x1', String(a.x));
      line.setAttribute('y1', String(a.y));
      line.setAttribute('x2', String(b.x));
      line.setAttribute('y2', String(b.y));
      line.setAttribute('stroke', routed.length === seq.length ? '#4cf5a6' : '#38e8ff');
      line.setAttribute('stroke-width', '6');
      line.setAttribute('stroke-linecap', 'round');
      svgEl.appendChild(line);
    }
  }

  function renderSequenceBar() {
    seqEl.innerHTML = '';
    seq.forEach((cellIdx, i) => {
      const chip = document.createElement('span');
      const revealed = memorizing || i < stepIdx;
      chip.className = 'matrix-seq-chip' + (i < stepIdx ? ' done' : (i === stepIdx && !memorizing ? ' active' : ''));
      chip.textContent = revealed ? `${i + 1}:${labels[cellIdx]}` : `${i + 1}:?`;
      seqEl.appendChild(chip);
    });
  }

  const nodeButtons = [];
  function refreshNodeClasses() {
    nodeButtons.forEach((btn, idx) => {
      const seqPos = seq.indexOf(idx);
      const isFirewall = firewalls.has(idx);
      const isRouted = routed.includes(idx);
      const showStep = seqPos >= 0 && (memorizing || isRouted);
      btn.className = 'matrix-node'
        + (isFirewall ? ' firewall' : '')
        + (showStep ? ' target' : '')
        + (memorizing && seqPos >= 0 ? ' memorize' : '')
        + (isRouted ? ' routed' : '');
      const stepEl = btn.querySelector('.node-step');
      if (stepEl) stepEl.classList.toggle('hidden', !showStep);
    });
  }

  function beginMemorizeFlash(durationMs, label) {
    memorizing = true;
    if (titleEl) titleEl.textContent = label;
    if (peekBtn) peekBtn.disabled = true;
    renderSequenceBar();
    refreshNodeClasses();
    renderTraceSvg();
    clearTimeout(matrixFlashTimer);
    matrixFlashTimer = setTimeout(() => {
      memorizing = false;
      if (!finished) {
        if (titleEl) titleEl.textContent = 'RECALL & TRACE 1→4';
        if (peekBtn) peekBtn.disabled = false;
        renderSequenceBar();
        refreshNodeClasses();
        renderTraceSvg();
      }
    }, durationMs);
  }

  function triggerLockout(btn, reasonText) {
    boardLocked = true;
    timeLeft = Math.max(0.5, timeLeft - 0.9);
    timerEl.textContent = `${timeLeft.toFixed(1)}s`;
    btn.classList.add('wrong');
    boardEl.classList.add('locked');
    lockEl.textContent = reasonText;
    lockEl.classList.remove('hidden');
    soundEngine.play('keypadError', 0.85);
    clearTimeout(matrixLockoutTimer);
    matrixLockoutTimer = setTimeout(() => {
      boardLocked = false;
      btn.classList.remove('wrong');
      boardEl.classList.remove('locked');
      lockEl.classList.add('hidden');
    }, 900);
  }

  gridEl.innerHTML = '';
  for (let idx = 0; idx < 9; idx++) {
    const seqPos = seq.indexOf(idx);
    const isFirewall = firewalls.has(idx);
    const btn = document.createElement('button');
    btn.dataset.nodeIdx = String(idx);
    btn.dataset.nodeLabel = labels[idx];
    if (isFirewall) {
      btn.dataset.role = 'firewall';
      btn.innerHTML = `<span>🛡️</span><span style="font-size:10px">${labels[idx]}</span>`;
    } else if (seqPos >= 0) {
      btn.dataset.role = 'target';
      btn.dataset.step = String(seqPos + 1);
      btn.innerHTML = `<span class="node-step">${seqPos + 1}</span><span>${labels[idx]}</span>`;
    } else {
      btn.dataset.role = 'decoy';
      btn.innerHTML = `<span>${labels[idx]}</span>`;
    }

    btn.addEventListener('click', () => {
      if (finished || boardLocked || memorizing) return;
      // Enforce orthogonal-only step from the previous routed node (blocks diagonal jumps across B2!)
      const prevIdx = routed.length > 0 ? routed[routed.length - 1] : null;
      if (isFirewall) {
        triggerLockout(btn, '🛡️ FIREWALL HIT · LOCKED 0.9s');
        return;
      }
      if (prevIdx !== null && !isOrthoAdjacent(prevIdx, idx)) {
        triggerLockout(btn, '⚠ NO DIAGONAL JUMPS · MOVE ↑↓←→');
        return;
      }
      if (idx === seq[stepIdx]) {
        routed.push(idx);
        stepIdx += 1;
        soundEngine.play('keypadBeep', 0.85);
        renderSequenceBar();
        refreshNodeClasses();
        renderTraceSvg();
        if (stepIdx >= seq.length) {
          finished = true;
          clearInterval(miniGameInterval);
          clearTimeout(matrixFlashTimer);
          if (peekBtn) peekBtn.disabled = true;
          miniGameFinishTimer = setTimeout(() => finishMiniGame(true), 260);
        }
      } else if (!routed.includes(idx)) {
        triggerLockout(btn, '⚠ WRONG NODE · LOCKED 0.9s');
      }
    });

    nodeButtons.push(btn);
    gridEl.appendChild(btn);
  }

  if (peekBtn) {
    peekBtn.onclick = () => {
      if (finished || boardLocked || memorizing || timeLeft <= 2.2) return;
      timeLeft = Math.max(0.6, timeLeft - 1.5);
      timerEl.textContent = `${timeLeft.toFixed(1)}s`;
      soundEngine.play('keypadBeep', 0.6);
      beginMemorizeFlash(900, 'PEEKING ROUTE (0.9s)');
    };
  }

  modalMatrix.classList.remove('hidden');
  beginMemorizeFlash(1500, 'MEMORIZE ROUTE (1.5s)');

  miniGameInterval = setInterval(() => {
    if (memorizing) return;
    timeLeft = Math.max(0, timeLeft - 0.1);
    timerEl.textContent = `${timeLeft.toFixed(1)}s`;
    if (timeLeft <= 0) finishMiniGame(false);
  }, 100);
}

// Overwatch Directional Signal-Jammer Console (Distinct from 3x3 Mainframe Matrix!)
function openJammerMiniGame(cfg = {}) {
  const bands = [
    { name: 'CH-1 · OPTIC', zoneStart: 0.24, zoneWidth: 0.24, speed: 1.05, pos: 0.08, dir: 1, locked: false },
    { name: 'CH-2 · LASER', zoneStart: 0.48, zoneWidth: 0.21, speed: 1.32, pos: 0.90, dir: -1, locked: false },
    { name: 'CH-3 · COMMS', zoneStart: 0.34, zoneWidth: 0.19, speed: 1.55, pos: 0.15, dir: 1, locked: false }
  ];
  let activeBand = 0;
  let timeLeft = 15.0;
  let finished = false;

  const kickerEl = document.getElementById('mg-jammer-kicker');
  const titleEl = document.getElementById('mg-jammer-title');
  const timerEl = document.getElementById('mg-jammer-timer');
  const statusEl = document.getElementById('mg-jammer-status');
  const wrapEl = document.getElementById('mg-jammer-channels');
  const lockBtn = document.getElementById('btn-jammer-lock');

  if (kickerEl) kickerEl.textContent = cfg.isRelay ? '⚡ RELAY · SIGNAL JAMMER' : '📡 OVERWATCH · SIGNAL JAMMER';
  if (titleEl) titleEl.textContent = 'LOCK 3 BLIND-SPOT BANDS';
  if (statusEl) statusEl.textContent = 'TAP LOCK WHEN NEEDLE ENTERS GREEN ZONE';
  timerEl.textContent = `${timeLeft.toFixed(1)}s`;

  wrapEl.innerHTML = '';
  const rowEls = bands.map((b, idx) => {
    const row = document.createElement('div');
    row.className = 'jammer-row' + (idx === 0 ? ' active' : '');
    row.innerHTML = `
      <div class="jammer-row-head"><span>${b.name}</span><strong class="jammer-state">${idx === 0 ? 'SCANNING' : 'STANDBY'}</strong></div>
      <div class="jammer-track">
        <div class="jammer-zone" style="left:${Math.round(b.zoneStart * 100)}%;width:${Math.round(b.zoneWidth * 100)}%"></div>
        <div class="jammer-needle" style="left:${Math.round(b.pos * 100)}%"></div>
      </div>
    `;
    wrapEl.appendChild(row);
    return {
      row,
      stateEl: row.querySelector('.jammer-state'),
      needleEl: row.querySelector('.jammer-needle')
    };
  });

  function attemptLock() {
    if (finished || activeBand >= bands.length) return;
    const b = bands[activeBand];
    const inZone = b.pos >= b.zoneStart - 0.025 && b.pos <= (b.zoneStart + b.zoneWidth + 0.025);
    if (inZone) {
      b.locked = true;
      rowEls[activeBand].row.classList.remove('active', 'miss');
      rowEls[activeBand].row.classList.add('locked');
      rowEls[activeBand].stateEl.textContent = '✓ JAMMED';
      soundEngine.play('keypadBeep', 0.95);
      activeBand += 1;
      if (activeBand >= bands.length) {
        finished = true;
        clearInterval(miniGameInterval);
        if (jammerRaf) { cancelAnimationFrame(jammerRaf); jammerRaf = 0; }
        if (statusEl) statusEl.textContent = '✓ ALL 3 BANDS JAMMED!';
        miniGameFinishTimer = setTimeout(() => finishMiniGame(true), 280);
      } else {
        rowEls[activeBand].row.classList.add('active');
        rowEls[activeBand].stateEl.textContent = 'SCANNING';
        if (statusEl) statusEl.textContent = `BAND ${activeBand}/3 LOCKED · NEXT CHANNEL!`;
      }
    } else {
      timeLeft = Math.max(0.6, timeLeft - 1.0);
      timerEl.textContent = `${timeLeft.toFixed(1)}s`;
      b.dir *= -1;
      rowEls[activeBand].row.classList.add('miss');
      if (statusEl) statusEl.textContent = '⚠ MISSED WINDOW (-1.0s) · TRY AGAIN';
      soundEngine.play('keypadError', 0.85);
      setTimeout(() => rowEls[activeBand]?.row.classList.remove('miss'), 260);
    }
  }

  lockBtn.onclick = attemptLock;
  modalJammer.classList.remove('hidden');

  let lastNow = performance.now();
  function stepJammer(now) {
    if (finished) return;
    const dt = Math.min(0.04, Math.max(0.004, (now - lastNow) / 1000));
    lastNow = now;
    const b = bands[activeBand];
    if (b && !b.locked) {
      b.pos += b.dir * b.speed * dt;
      if (b.pos >= 0.96) { b.pos = 0.96; b.dir = -1; }
      else if (b.pos <= 0.04) { b.pos = 0.04; b.dir = 1; }
      rowEls[activeBand].needleEl.style.left = `${(b.pos * 100).toFixed(1)}%`;
    }
    jammerRaf = requestAnimationFrame(stepJammer);
  }
  jammerRaf = requestAnimationFrame(stepJammer);

  miniGameInterval = setInterval(() => {
    timeLeft = Math.max(0, timeLeft - 0.1);
    timerEl.textContent = `${timeLeft.toFixed(1)}s`;
    if (timeLeft <= 0) finishMiniGame(false);
  }, 100);
}

function openKeypadMiniGame(expectedCode, discoveredCode) {
  let entered = '';
  const disp = document.getElementById('mg-keypad-display');
  const hint = document.getElementById('mg-keypad-hint');
  hint.textContent = discoveredCode ? `PIN: ${discoveredCode}` : 'FIND PIN NOTE';
  hint.style.borderColor = discoveredCode ? 'rgba(76,245,166,0.65)' : 'rgba(255,183,3,0.65)';
  hint.style.color = discoveredCode ? '#4cf5a6' : '#ffd166';

  const updateDisp = () => { disp.textContent = (entered + '____').slice(0, 4).split('').join(' '); };
  updateDisp();

  const grid = document.getElementById('mg-keypad-grid');
  grid.innerHTML = '';
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'ENTER'].forEach(k => {
    const btn = document.createElement('button');
    btn.className = 'keypad-key' + (k === 'CLR' ? ' key-clr' : k === 'ENTER' ? ' key-ok' : '');
    btn.textContent = k;
    btn.addEventListener('click', () => {
      if (k === 'CLR') { entered = ''; soundEngine.play('keypadBeep', 0.5); updateDisp(); return; }
      if (k === 'ENTER') {
        if (entered === String(expectedCode)) finishMiniGame(true);
        else { soundEngine.play('keypadError', 0.9); finishMiniGame(false); }
        return;
      }
      if (entered.length < 4) {
        entered += k;
        soundEngine.play('keypadBeep', 0.75);
        updateDisp();
        if (entered.length === 4 && entered === String(expectedCode)) setTimeout(() => finishMiniGame(true), 120);
      }
    });
    grid.appendChild(btn);
  });
  modalKeypad.classList.remove('hidden');
}

function openConduitMiniGame() {
  const angles = [1, 2, 3].map(() => (1 + Math.floor(Math.random() * 5)) * 60);
  let timeLeft = 14.0;
  const timerEl = document.getElementById('mg-conduit-timer');
  timerEl.textContent = `${timeLeft.toFixed(1)}s`;
  const ringEls = [0, 1, 2].map(i => document.getElementById(`conduit-ring-${i}`));
  const renderRings = () => ringEls.forEach((el, i) => {
    el.style.transform = `rotate(${angles[i]}deg)`;
    el.classList.toggle('aligned', (angles[i] % 360) === 0);
  });
  renderRings();
  ringEls.forEach((el, i) => {
    el.onclick = (e) => {
      e.stopPropagation();
      angles[i] = (angles[i] + 60) % 360;
      soundEngine.play('alienPing', 0.7);
      renderRings();
      if (angles.every(a => (a % 360) === 0)) setTimeout(() => finishMiniGame(true), 160);
    };
  });
  modalConduit.classList.remove('hidden');
  miniGameInterval = setInterval(() => {
    timeLeft = Math.max(0, timeLeft - 0.1);
    timerEl.textContent = `${timeLeft.toFixed(1)}s`;
    if (timeLeft <= 0) finishMiniGame(false);
  }, 100);
}

document.getElementById('btn-wire-abort').addEventListener('click', abortMiniGame);
const btnMatrixAbort = document.getElementById('btn-matrix-abort');
if (btnMatrixAbort) btnMatrixAbort.addEventListener('click', abortMiniGame);
const btnJammerAbort = document.getElementById('btn-jammer-abort');
if (btnJammerAbort) btnJammerAbort.addEventListener('click', abortMiniGame);
document.getElementById('btn-keypad-abort').addEventListener('click', abortMiniGame);
document.getElementById('btn-conduit-abort').addEventListener('click', abortMiniGame);

// MARK: - Game Engine Wiring

const liftFadeOverlay = document.getElementById('lift-fade-overlay');
let lastLiftFadeStr = '0';

const engine = new GameEngine(document.getElementById('game-canvas'), {
  onBanner: (txt, ms) => showBanner(txt, ms),
  onMissionBrief: (data) => showFloorBriefing(data),
  onMiniGameOpen: (cfg) => openMiniGameModal(cfg),
  onRecenterVisible: (show) => document.getElementById('btn-recenter').classList.toggle('hidden', !show),
  onHUD: (h) => renderHUD(h),
  onWorldLabels: (labels) => renderWorldLabels(labels),
  onLiftFade: (alpha) => {
    if (!liftFadeOverlay) return;
    const s = Math.max(0, Math.min(1, alpha || 0)).toFixed(2);
    if (lastLiftFadeStr !== s) {
      lastLiftFadeStr = s;
      liftFadeOverlay.style.opacity = s;
    }
  },
  onPopup: (p) => showCombatPopup(p),
  onHandlerShopOpen: (info) => openHandlerShopModal(info),
  onPerkOffer: (floorCleared, perks) => showPerkModal(floorCleared, perks),
  onPlayerDowned: (info) => openDownedModal(info),
  onRunFinished: (victory, reason, run, forfeited = false) => finishRun(victory, reason, run, forfeited)
});

// Expose debug handle for automated browser verification!
window.__SHADOW_STEP__ = { engine, progression, abortMiniGame, openMiniGameModal };

// MARK: - Screen Routing

let currentScreen = 'menu';
function setScreen(name) {
  currentScreen = name;
  Object.entries(screens).forEach(([k, el]) => el.classList.toggle('hidden', k !== name));
  menuPreview.active = (name === 'menu');
  loadoutPreview.active = (name === 'loadout');
  if (name === 'menu') {
    pendingPurchase = null;
    closeBriefingOverlay(false);
    closeAllMiniGames();
    refreshMenu();
  }
  if (name === 'loadout') {
    pendingPurchase = null;
    browseElementId = progression.profile.element;
    refreshLoadout();
  }
}

// MARK: - Main Menu (5 Sequential Contracts + Grounded Non-Human Pedestal)

function refreshMenu() {
  const p = progression.profile;
  const lo = progression.loadout;
  const contract = progression.selectedContract;
  const unlocked = progression.isContractUnlocked(contract.number);

  document.getElementById('menu-level').textContent = `LV ${p.level}`;
  document.getElementById('menu-cash').textContent = `$${p.cash.toLocaleString()}`;
  document.getElementById('contract-picker').classList.toggle('locked', !unlocked);

  document.getElementById('menu-contract-badge').textContent = `${contract.badge} · 5 FLOORS`;
  document.getElementById('menu-contract-badge').style.color = unlocked ? contract.accent : '#ff8ea0';
  document.getElementById('menu-contract-lock').classList.toggle('hidden', unlocked);
  document.getElementById('menu-contract-name').textContent = contract.name;
  document.getElementById('menu-contract-sub').textContent = unlocked
    ? `${contract.subtitle} · Boss: ${contract.bossName}`
    : `🔒 Defeat Contract ${contract.number - 1} Boss to unlock`;

  document.getElementById('menu-tag-element').textContent = `${lo.element.icon} ${lo.element.skillName}`;
  document.getElementById('menu-tag-element').style.color = lo.element.color;
  document.getElementById('menu-tag-skin').textContent = `${lo.skin.glyph} T${lo.skin.tier} ${lo.skin.name}`;
  document.getElementById('menu-tag-weapon').textContent = `${lo.weapon.icon} ${lo.weapon.name}`;
  document.getElementById('menu-subtitle').style.color = contract.accent;

  const startBtn = document.getElementById('btn-start');
  startBtn.disabled = !unlocked;
  startBtn.classList.toggle('btn-locked', !unlocked);
  if (unlocked) {
    startBtn.style.background = lo.element.color;
    startBtn.textContent = `▶ START ${contract.name}`;
  } else {
    startBtn.style.background = '';
    startBtn.textContent = `🔒 COMPLETE CONTRACT ${contract.number - 1} TO UNLOCK`;
  }

  document.getElementById('stat-contracts').textContent = p.totalContractsCleared;
  document.getElementById('stat-kos').textContent = p.totalKOs;
  document.getElementById('stat-ghosts').textContent = p.ghostFloorsCleared;
  document.getElementById('btn-sound').textContent = p.soundEnabled ? '🔊' : '🔇';
  menuPreview.setLoadout(lo);
}

// MARK: - 5x4 Element-Locked Non-Human Loadout (Switching Elements Auto-Loads That Element's Form!)

let activeLoadoutTab = 'elements';
let browseElementId = progression.profile.element;
let pendingPurchase = null; // { category: 'elements'|'skins'|'weapons', item }

function getPreviewLoadout() {
  if (pendingPurchase) {
    const { category, item } = pendingPurchase;
    if (category === 'elements') return progression.getLoadout({ elementId: item.id });
    if (category === 'weapons') return progression.getLoadout({ weaponId: item.id });
    if (category === 'skins') return progression.getLoadout({ elementId: item.elementId, skinTier: item.tier });
  }
  if (activeLoadoutTab === 'skins') return progression.getLoadout({ elementId: browseElementId });
  return progression.loadout;
}

function refreshPurchaseBar() {
  const bar = document.getElementById('purchase-confirm-bar');
  const badge = document.getElementById('preview-badge');
  if (!pendingPurchase) {
    bar.classList.add('hidden');
    badge.classList.add('hidden');
    return;
  }
  const { category, item } = pendingPurchase;
  const p = progression.profile;
  const elemLocked = category === 'skins' && !progression.isElementUnlocked(item.elementId);
  const meetsLvl = p.level >= (item.reqLevel || 1);
  const canBuy = category === 'elements'
    ? progression.canUnlockElement(item)
    : category === 'weapons'
      ? progression.canUnlockWeapon(item)
      : progression.canUnlockSkin(item);

  badge.textContent = `👁 PREVIEWING ${item.name.toUpperCase()}`;
  badge.classList.remove('hidden');

  document.getElementById('pc-kicker').textContent = category === 'skins'
    ? `TIER ${item.tier} ${ELEMENTS[item.elementId].name.toUpperCase()} FORM`
    : category === 'weapons' ? 'WEAPON PREVIEW' : 'ELEMENT PREVIEW';
  document.getElementById('pc-name').textContent = `${item.glyph || item.icon || '✨'} ${item.name}`;
  document.getElementById('pc-desc').textContent = item.subtitle || item.summary || '';

  const buyBtn = document.getElementById('btn-pc-buy');
  buyBtn.disabled = !canBuy;
  if (elemLocked) buyBtn.textContent = `UNLOCK ${ELEMENTS[item.elementId].name.toUpperCase()} FIRST`;
  else if (!meetsLvl) buyBtn.textContent = `REQ LV ${item.reqLevel}`;
  else if (!canBuy) buyBtn.textContent = `NEED $${item.cost}`;
  else buyBtn.textContent = `UNLOCK $${item.cost}`;

  bar.classList.remove('hidden');
}

function refreshLoadout() {
  const p = progression.profile;
  const eqLo = progression.loadout;
  const pvLo = getPreviewLoadout();

  document.getElementById('loadout-level').textContent = `LV ${p.level}`;
  document.getElementById('loadout-xp-fill').style.width = `${Math.round(progression.levelProgress * 100)}%`;
  document.getElementById('loadout-cash').textContent = `$${p.cash.toLocaleString()}`;

  document.getElementById('slot-element').textContent = `${pvLo.element.icon} ${pvLo.element.name}`;
  document.getElementById('slot-element').style.color = pvLo.element.color;
  document.getElementById('slot-skin').textContent = `T${pvLo.skin.tier} ${pvLo.skin.name}`;
  document.getElementById('slot-weapon').textContent = `${pvLo.weapon.icon} ${pvLo.weapon.name}`;

  const playable = progression.playableContract;
  const deployBtn = document.getElementById('btn-deploy');
  deployBtn.style.background = eqLo.element.color;
  deployBtn.textContent = `▶ DEPLOY ${playable.name}`;

  loadoutPreview.setLoadout(pvLo);
  refreshPurchaseBar();

  document.querySelectorAll('.tab-btn').forEach(btn => {
    const active = btn.dataset.tab === activeLoadoutTab;
    btn.classList.toggle('active', active);
    btn.style.background = active ? pvLo.element.color : '';
    btn.style.color = active ? '#060b16' : '';
  });

  const elemBar = document.getElementById('loadout-elem-bar');
  elemBar.classList.toggle('hidden', activeLoadoutTab !== 'skins');
  if (activeLoadoutTab === 'skins') {
    elemBar.querySelectorAll('.elem-filter-btn').forEach(btn => {
      const eid = btn.dataset.elem;
      const active = eid === browseElementId;
      const eColor = ELEMENTS[eid]?.color || '#ff5a26';
      btn.classList.toggle('active', active);
      btn.style.background = active ? eColor : '';
      btn.style.borderColor = active ? eColor : '';
    });
  }

  const list = document.getElementById('loadout-list');
  list.innerHTML = '';

  const items = activeLoadoutTab === 'elements'
    ? Object.values(ELEMENTS)
    : activeLoadoutTab === 'weapons'
      ? Object.values(WEAPONS)
      : getSkinsForElement(browseElementId);

  items.forEach(item => {
    const unlocked = activeLoadoutTab === 'elements'
      ? progression.isElementUnlocked(item.id)
      : activeLoadoutTab === 'weapons'
        ? progression.isWeaponUnlocked(item.id)
        : progression.isSkinUnlocked(item);
    const equipped = activeLoadoutTab === 'elements'
      ? p.element === item.id
      : activeLoadoutTab === 'weapons'
        ? p.weapon === item.id
        : (p.element === item.elementId && p.tierByElement[item.elementId] === item.tier);
    const isPreviewing = pendingPurchase && pendingPurchase.category === activeLoadoutTab && pendingPurchase.item.id === item.id;
    const accent = activeLoadoutTab === 'elements' ? item.color : (activeLoadoutTab === 'skins' ? item.swatchB : pvLo.element.color);

    const card = document.createElement('div');
    card.className = 'loadout-card' + (equipped ? ' equipped' : '') + (isPreviewing ? ' previewing' : '');
    if (equipped) card.style.borderColor = accent;

    const leadHTML = activeLoadoutTab === 'skins'
      ? `<div class="skin-swatch" style="background:linear-gradient(135deg,${item.swatchA},${item.swatchB})">${item.glyph}</div>`
      : `<div class="item-icon" style="background:rgba(255,255,255,0.10)">${item.icon}</div>`;

    let actionHTML = '';
    if (equipped) actionHTML = `<span class="pill-action" style="background:${accent};color:#060b16">EQUIPPED</span>`;
    else if (unlocked) actionHTML = `<span class="pill-action pill-equip">EQUIP</span>`;
    else if (isPreviewing) actionHTML = `<span class="pill-action pill-buy">👁 VIEWING</span>`;
    else {
      const req = (item.reqLevel || 1) > p.level ? `LV ${item.reqLevel} · ` : '';
      actionHTML = `<span class="pill-lock">${req}$${item.cost}<br>PREVIEW</span>`;
    }

    const titleText = activeLoadoutTab === 'elements'
      ? `${item.name} · ${item.skillName}`
      : activeLoadoutTab === 'weapons'
        ? `${item.name} <span class="elem-lv-tag" style="color:${accent}">${item.badge}</span>`
        : `<span class="tier-chip" style="color:${accent}">TIER ${item.tier}</span>${item.name}`;

    card.innerHTML = `
      ${leadHTML}
      <div class="card-info">
        <div class="card-title">${titleText}</div>
        <div class="card-desc">${item.summary || item.subtitle || ''}</div>
        ${activeLoadoutTab === 'elements' ? `<div class="card-sub" style="color:${accent}">✦ ${item.passive}</div>` : ''}
      </div>
      <div class="card-actions-col">${actionHTML}</div>
    `;

    card.addEventListener('click', () => {
      soundEngine.unlock();
      if (unlocked) {
        pendingPurchase = null;
        if (activeLoadoutTab === 'elements') {
          progression.equipElement(item.id);
          browseElementId = item.id;
        } else if (activeLoadoutTab === 'weapons') {
          progression.equipWeapon(item.id);
        } else {
          progression.equipSkin(item);
        }
        soundEngine.play('uiTap', 0.85);
      } else {
        pendingPurchase = { category: activeLoadoutTab, item };
        soundEngine.play('uiTap', 0.65);
      }
      refreshLoadout();
    });
    list.appendChild(card);
  });
}

document.querySelectorAll('.elem-filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    browseElementId = btn.dataset.elem;
    pendingPurchase = null;
    if (progression.isElementUnlocked(browseElementId)) progression.equipElement(browseElementId);
    soundEngine.play('uiTap', 0.65);
    refreshLoadout();
  });
});

document.getElementById('btn-pc-cancel').addEventListener('click', () => {
  soundEngine.play('uiTap', 0.6);
  pendingPurchase = null;
  refreshLoadout();
});

document.getElementById('btn-pc-buy').addEventListener('click', () => {
  if (!pendingPurchase) return;
  soundEngine.unlock();
  const res = progression.purchaseAndEquip(pendingPurchase.category, pendingPurchase.item);
  if (res.ok) {
    soundEngine.play('hackComplete', 0.95);
    pendingPurchase = null;
    refreshLoadout();
  }
});

// MARK: - HUD Rendering (Compact Portrait <=15% Height · Single Non-Stacking Status Slot)

const hudFloor = document.getElementById('hud-floor');
const hudGuards = document.getElementById('hud-guards');
const hudReinfBadge = document.getElementById('hud-reinf-badge');
const hudCash = document.getElementById('hud-cash');
const hudCombo = document.getElementById('hud-combo');
const hudComboBar = document.getElementById('hud-combo-bar');
const hudComboFill = document.getElementById('hud-combo-fill');
const hudBoss = document.getElementById('hud-boss');
const hudBossName = document.getElementById('boss-name-text');
const hudBossPips = document.getElementById('boss-pips');
const hudHack = document.getElementById('hud-hack');
const hudHackLabel = document.getElementById('hack-label');
const hudHackPct = document.getElementById('hack-pct');
const hudHackFill = document.getElementById('hack-fill');
const hudSubStatus = document.getElementById('hud-sub-status');
const joyHint = document.getElementById('joy-hint');
const suspicionVignette = document.getElementById('suspicion-vignette');
const slowmoVignette = document.getElementById('slowmo-vignette');
const redAlertOverlay = document.getElementById('red-alert-overlay');
const hudStatusSlot = document.getElementById('hud-status-slot');
const statusSlotText = document.getElementById('status-slot-text');
const statusSlotTrack = document.getElementById('status-slot-track');
const statusSlotFill = document.getElementById('status-slot-fill');
const hudHpPill = document.getElementById('hud-hp-pill');
const hudHpFill = document.getElementById('hud-hp-fill');
const hudHpText = document.getElementById('hud-hp-text');
const hudArmorTrack = document.getElementById('hud-armor-track');
const hudArmorFill = document.getElementById('hud-armor-fill');
const hudArmorBadge = document.getElementById('hud-armor-badge');
const hudGhostBadge = document.getElementById('hud-ghost-badge');
const hudSpeedTimer = document.getElementById('hud-speed-timer');
const btnFuseCut = document.getElementById('btn-fuse-cut');
const btnSkill = document.getElementById('btn-skill');
const skillCue = document.getElementById('skill-cue');
const skillIcon = document.getElementById('skill-icon');
const skillLabel = document.getElementById('skill-label');
const skillSub = document.getElementById('skill-sub');

let lastHudSnapshot = null;

const hudCache = {
  floor: '', guards: -1, cash: -1, goal: '', hpText: '', hpPct: -1,
  suspOp: '-1', statusKey: '', subText: ''
};

function renderStatusSlot(h) {
  if (!hudStatusSlot) return;
  const now = performance.now();
  const inLivePlay = h.state === 'PLAYING';
  const redOn = inLivePlay && (h.redAlertRem || 0) > 0.05;
  const bodyOn = inLivePlay && !redOn && (h.bodyAlertRem || 0) > 0.05;
  const bannerOn = inLivePlay && !redOn && !bodyOn && activeBannerText && now < activeBannerUntil;

  if (redOn) {
    const sec = h.redAlertRem.toFixed(1);
    const key = `red:${sec}`;
    if (hudCache.statusKey !== key) {
      hudCache.statusKey = key;
      hudStatusSlot.className = 'hud-pill status-slot red';
      statusSlotText.textContent = `🚨 RED ALERT · ${sec}s`;
      statusSlotTrack.classList.remove('hidden');
      statusSlotFill.style.width = `${Math.min(100, (h.redAlertRem / 11.5) * 100)}%`;
    }
  } else if (bodyOn) {
    const sec = h.bodyAlertRem.toFixed(1);
    const lbl = h.bodyAlertLabel || 'BODY FOUND';
    const key = `body:${lbl}:${sec}`;
    if (hudCache.statusKey !== key) {
      hudCache.statusKey = key;
      hudStatusSlot.className = 'hud-pill status-slot amber';
      statusSlotText.textContent = `⚠ ${lbl} · ${sec}s`;
      statusSlotTrack.classList.remove('hidden');
      statusSlotFill.style.width = `${Math.min(100, (h.bodyAlertRem / Math.max(1, h.bodyAlertMax || 12)) * 100)}%`;
    }
  } else if (bannerOn) {
    const key = `info:${activeBannerText}`;
    if (hudCache.statusKey !== key) {
      hudCache.statusKey = key;
      hudStatusSlot.className = 'hud-pill status-slot info';
      statusSlotText.textContent = activeBannerText;
      statusSlotTrack.classList.add('hidden');
    }
  } else if (hudCache.statusKey !== 'hidden') {
    hudCache.statusKey = 'hidden';
    hudStatusSlot.className = 'hud-pill status-slot hidden';
  }
}

function renderHUD(h) {
  lastHudSnapshot = h;
  const floorLabel = h.floorShort || h.floorHeader;
  if (hudCache.floor !== floorLabel) { hudCache.floor = floorLabel; hudFloor.textContent = floorLabel; }
  if (hudCache.guards !== h.guardsRemaining) { hudCache.guards = h.guardsRemaining; hudGuards.textContent = String(h.guardsRemaining ?? 0); }
  if (hudReinfBadge) {
    const rCount = h.reinforcementsAlive || 0;
    hudReinfBadge.classList.toggle('hidden', rCount <= 0);
    if (rCount > 0) hudReinfBadge.textContent = `+${rCount}`;
  }
  if (hudCache.cash !== h.cash) { hudCache.cash = h.cash; hudCash.textContent = `$${h.cash.toLocaleString()}`; }

  if (h.combo > 1.05) {
    hudCombo.textContent = `x${h.combo.toFixed(1)}`;
    hudCombo.classList.remove('hidden');
    hudComboBar.classList.remove('hidden');
    hudComboFill.style.width = `${Math.max(0, Math.min(100, h.comboRatio * 100))}%`;
  } else {
    hudCombo.classList.add('hidden');
    hudComboBar.classList.add('hidden');
  }

  const goalStr = h.objectiveText || 'COMPLETE OBJECTIVE';
  if (hudCache.goal !== goalStr) { hudCache.goal = goalStr; hudGoalText.textContent = goalStr; }
  hudGoalBtn.classList.toggle('goal-ready', h.objectiveDone);
  if (missionDrawerOpen) renderMissionChecklist(h);

  const hpPct = Math.round(Math.max(0, Math.min(100, (h.hp / Math.max(1, h.maxHp)) * 100)));
  if (hudCache.hpPct !== hpPct) {
    hudCache.hpPct = hpPct;
    hudHpFill.style.width = `${hpPct}%`;
    hudHpFill.classList.toggle('mid', hpPct <= 60 && hpPct > 35);
    hudHpFill.classList.toggle('low', hpPct <= 35);
    hudHpPill.classList.toggle('low', hpPct <= 40);
    hudHpText.textContent = `${Math.ceil(h.hp)}`;
  }

  const hasArmor = h.armor > 0.5;
  hudArmorTrack.classList.toggle('hidden', !hasArmor);
  hudArmorBadge.classList.toggle('hidden', !hasArmor);
  if (hasArmor) {
    hudArmorFill.style.width = `${Math.min(100, (h.armor / Math.max(1, h.maxArmor)) * 100)}%`;
    hudArmorBadge.textContent = `🛡️${Math.ceil(h.armor)}`;
  }

  hudGhostBadge.classList.toggle('hidden', !h.isGhostHeist);
  if (h.speedTimerRem > 0.01) {
    hudSpeedTimer.classList.remove('hidden');
    hudSpeedTimer.textContent = `⏱ ${h.speedTimerRem.toFixed(1)}s`;
    hudSpeedTimer.classList.toggle('urgent', h.speedTimerRem <= 12);
  } else {
    hudSpeedTimer.classList.add('hidden');
  }
  btnFuseCut.classList.toggle('hidden', !(h.nearbyFuseBox && h.state === 'PLAYING'));

  // Screen-wide GPU-composited red blinking alarm vignette during BOTH Red Alert AND Body Found (clears instantly on safe / lift!)
  const inLivePlay = h.state === 'PLAYING';
  const alertRem = inLivePlay ? Math.max(h.redAlertRem || 0, h.bodyAlertRem || 0) : 0;
  const redAlertOn = alertRem > 0.05;
  redAlertOverlay.classList.toggle('hidden', !redAlertOn);
  redAlertOverlay.classList.toggle('alarm-urgent', redAlertOn && alertRem <= 3.0);
  redAlertOverlay.classList.toggle('alarm-spike', redAlertOn && (h.alarmSpikeRem || 0) > 0.05);
  renderStatusSlot(h);

  const dmgOpacity = h.damageFlashRem > 0.01 ? Math.min(0.85, h.damageFlashRem * 2.4) : 0;
  const suspOp = Math.max(dmgOpacity, h.suspicion > 0.12 ? Math.min(0.68, h.suspicion * 0.72) : 0).toFixed(2);
  if (hudCache.suspOp !== suspOp) {
    hudCache.suspOp = suspOp;
    suspicionVignette.style.opacity = suspOp;
  }
  slowmoVignette.classList.toggle('hidden', !h.skillAiming);

  if (h.bossMaxHp > 0 && h.bossHp > 0) {
    hudBoss.classList.remove('hidden');
    hudBossName.textContent = (h.bossName || 'BOSS').toUpperCase();
    if (hudBossPips.childElementCount !== h.bossMaxHp) {
      hudBossPips.innerHTML = Array.from({ length: h.bossMaxHp }, () => '<span class="boss-pip"></span>').join('');
    }
    Array.from(hudBossPips.children).forEach((el, i) => el.classList.toggle('filled', i < h.bossHp));
  } else {
    hudBoss.classList.add('hidden');
  }

  if (h.isHacking && inLivePlay) {
    hudHack.classList.remove('hidden');
    hudHackLabel.textContent = h.interactLabel || '💻 ACCESSING';
    const pct = Math.round(h.hackProgress * 100);
    hudHackPct.textContent = `${pct}%`;
    hudHackFill.style.width = `${pct}%`;
  } else {
    hudHack.classList.add('hidden');
  }

  // Rebalanced Elemental Skill Button (HOLD AIM cue + pulse highlight when charges ready!)
  const charges = h.skillCharges ?? 3;
  const maxCharges = h.skillMaxCharges ?? 3;
  const ready = !h.isGhostHeist && charges > 0 && h.skillRem <= 0.05;
  btnSkill.style.borderColor = h.skillCancelled ? '#ff4d6d' : h.element.color;
  btnSkill.classList.toggle('aiming', Boolean(h.skillAiming) && !h.skillCancelled);
  btnSkill.classList.toggle('cancelled', Boolean(h.skillAiming) && Boolean(h.skillCancelled));
  btnSkill.classList.toggle('ghost-disabled', h.isGhostHeist);
  btnSkill.classList.toggle('ready-pulse', ready && !h.skillAiming);
  btnSkill.disabled = !ready && !h.skillAiming;
  if (skillCue) {
    skillCue.classList.toggle('hidden', !ready || Boolean(h.skillAiming));
  }

  if (h.isGhostHeist) {
    skillIcon.textContent = '👻'; skillLabel.textContent = 'LOCKED'; skillSub.textContent = 'GHOST';
  } else if (h.skillAiming) {
    skillIcon.textContent = h.skillCancelled ? '✕' : '🎯';
    skillLabel.textContent = h.skillCancelled ? 'CANCEL' : 'RELEASE';
    skillSub.textContent = `${charges}/${maxCharges}`;
  } else if (charges <= 0) {
    skillIcon.textContent = `${(h.skillRechargeRem || 0).toFixed(1)}`;
    skillLabel.textContent = h.element.shortLabel;
    skillSub.textContent = `0/${maxCharges}`;
  } else if (h.skillRem > 0.05) {
    skillIcon.textContent = `${h.skillRem.toFixed(1)}`;
    skillLabel.textContent = h.element.shortLabel;
    skillSub.textContent = `⚡${charges}/${maxCharges}`;
  } else {
    skillIcon.textContent = h.element.icon;
    skillLabel.textContent = h.element.shortLabel;
    skillSub.textContent = `⚡${charges}/${maxCharges}`;
  }

  // Hide world interaction hints cleanly whenever a modal (MAINFRAME, BREAKER BOX, KEYPAD, SHOP, PERK, PAUSE) is open!
  const modalBlockingHints = h.state === 'MINIGAME' || h.state === 'PAUSED' || h.state === 'EXIT_SHOP'
    || h.state === 'PERK' || h.state === 'DOWNED' || h.state === 'FINISHED' || h.state === 'BRIEFING';

  let subTxt = '';
  let subCol = '#ffffff';
  if (!modalBlockingHints) {
    if (h.state === 'BOSS_REVEAL') {
      subTxt = `👑 ${(h.bossName || 'BOSS').toUpperCase()} · TAP`;
      subCol = '#ff6b78';
    } else if (h.state === 'EXITING') {
      subTxt = '▲ BOARDING LIFT';
      subCol = '#4cf5a6';
    } else if (h.state === 'EXIT_ASCEND') {
      subTxt = '▲ ASCENDING';
      subCol = '#38e8ff';
    } else if (h.skillAiming) {
      subTxt = h.skillCancelled ? '✕ CANCEL' : '🎯 RELEASE TO FIRE';
      subCol = h.skillCancelled ? '#ff6b78' : h.element.color;
    } else if (h.lockerInside) {
      subTxt = '🚪 HIDDEN · MOVE';
      subCol = '#4cf5a6';
    } else if (h.nearbyFuseBox) {
      subTxt = '✂️ CUT FUSE';
      subCol = '#ffe866';
    } else if (h.nearbyInteractPrompt) {
      subTxt = h.nearbyInteractPrompt;
      subCol = '#38e8ff';
    } else if (h.inSafeZone) {
      subTxt = '🛡️ SAFE FOYER';
      subCol = '#4cf5a6';
    } else if (h.inBush) {
      subTxt = '🌿 IN FOLIAGE';
      subCol = '#4cf5a6';
    } else if (h.lowGrav) {
      subTxt = '🪐 LOW-G';
      subCol = '#c084fc';
    } else if (h.blackoutRem > 0.1) {
      subTxt = `⚡ DIMMED ${h.blackoutRem.toFixed(1)}s`;
      subCol = '#ffe033';
    }
  }
  if (hudCache.subText !== subTxt) {
    hudCache.subText = subTxt;
    hudSubStatus.textContent = subTxt;
    hudSubStatus.style.color = subCol;
  }
  // Auto-hide bottom joystick hint after 3 seconds of movement OR while an active status/modal is showing
  if (joyHint) {
    joyHint.classList.toggle('auto-hidden', modalBlockingHints || (h.playerMoveSeconds || 0) >= 3.0 || Boolean(subTxt));
  }
}

// MARK: - Modals (Pause, Post-Floor Sunglasses Handler Suitcase Shop, Downed, Perks, Summary)

const modalPause = document.getElementById('modal-pause');
const modalHandlerShop = document.getElementById('modal-handler-shop');
const handlerSuitcase = document.getElementById('handler-suitcase');
const modalDowned = document.getElementById('modal-downed');
const modalPerk = document.getElementById('modal-perk');
const modalSummary = document.getElementById('modal-summary');

const BANDAGE_COST = 65, ARMOR_COST = 115, STIM_COST = 90;
function totalAvailableFunds() { return (progression.profile.cash || 0) + (engine.run?.cash || 0); }
function spendAvailableFunds(cost) {
  if (totalAvailableFunds() < cost) return false;
  const fromRun = Math.min(engine.run?.cash || 0, cost);
  if (engine.run) engine.run.cash -= fromRun;
  const rem = cost - fromRun;
  if (rem > 0) { progression.profile.cash = Math.max(0, progression.profile.cash - rem); progression.save(); }
  return true;
}

function refreshHandlerShop() {
  const banked = Math.max(0, Math.round(progression.profile.cash || 0));
  const runCash = Math.max(0, Math.round(engine.run?.cash || 0));
  const funds = banked + runCash;
  const hp = Math.ceil(engine.run?.hp || 0), maxHp = engine.run?.maxHp || 100;
  const armor = Math.ceil(engine.run?.armor || 0), maxArmor = engine.run?.maxArmor || 50;
  const charges = engine.skillCharges ?? 3;
  const maxCharges = engine.skillMaxCharges ?? 3;

  const hpEl = document.getElementById('handler-hp-val');
  hpEl.textContent = `${hp}/${maxHp}`;
  hpEl.className = hp <= 40 ? 'crimson' : 'emerald';
  document.getElementById('handler-armor-val').textContent = `${armor}/${maxArmor}`;
  document.getElementById('handler-funds-val').textContent = `$${funds.toLocaleString()}`;
  const splitEl = document.getElementById('handler-funds-split');
  if (splitEl) splitEl.textContent = `Banked Vault: $${banked.toLocaleString()} + Run Loot: $${runCash.toLocaleString()}`;

  const bandageMaxed = hp >= maxHp;
  const armorMaxed = armor >= maxArmor;
  const stimMaxed = hp >= maxHp && charges >= maxCharges;

  const btnBandage = document.getElementById('btn-handler-bandage');
  const btnArmor = document.getElementById('btn-handler-armor');
  const btnStim = document.getElementById('btn-handler-stim');
  const priceBandage = document.getElementById('price-handler-bandage');
  const priceArmor = document.getElementById('price-handler-armor');
  const priceStim = document.getElementById('price-handler-stim');

  btnBandage.disabled = bandageMaxed || funds < BANDAGE_COST;
  btnBandage.classList.toggle('maxed', bandageMaxed);
  if (priceBandage) priceBandage.textContent = bandageMaxed ? 'FULL HP' : `$${BANDAGE_COST}`;

  btnArmor.disabled = armorMaxed || funds < ARMOR_COST;
  btnArmor.classList.toggle('maxed', armorMaxed);
  if (priceArmor) priceArmor.textContent = armorMaxed ? 'MAXED' : `$${ARMOR_COST}`;

  btnStim.disabled = stimMaxed || funds < STIM_COST;
  btnStim.classList.toggle('maxed', stimMaxed);
  if (priceStim) priceStim.textContent = stimMaxed ? 'MAXED' : `$${STIM_COST}`;
}

function openHandlerShopModal(info = {}) {
  setMissionDrawerOpen(false);
  closeAllMiniGames();
  keys.clear();
  joyTouchId = null;
  resetJoystickVisual();

  const floorNum = info.floorCleared || engine.run?.floorIndex || 1;
  document.getElementById('handler-floor-badge').textContent = `▲ LIFT INTERVAL · FLOOR ${floorNum} CLEARED`;
  const hBadge = document.getElementById('handler-hostage-badge');
  if ((info.hostagesBoarded || 0) > 0) {
    hBadge.textContent = `🏃 ${info.hostagesBoarded} IN LIFT`;
    hBadge.classList.remove('hidden');
  } else {
    hBadge.classList.add('hidden');
  }
  const quotes = [
    '"Clean extraction. Gear up before the doors open."',
    '"Security gets tighter upstairs. Check the case."',
    '"Cash is scarce—spend it where it saves your hide."'
  ];
  document.getElementById('handler-quote').textContent = quotes[(floorNum - 1) % quotes.length];

  refreshHandlerShop();
  handlerSuitcase.classList.remove('open');
  modalHandlerShop.classList.remove('hidden');
  soundEngine.play('uiTap', 0.8);
  requestAnimationFrame(() => {
    setTimeout(() => handlerSuitcase.classList.add('open'), 80);
  });
}

document.getElementById('btn-handler-bandage').addEventListener('click', () => {
  if (spendAvailableFunds(BANDAGE_COST)) { engine.applyBandage(); refreshHandlerShop(); }
});
document.getElementById('btn-handler-armor').addEventListener('click', () => {
  if (spendAvailableFunds(ARMOR_COST)) { engine.applyProtectiveGear(); refreshHandlerShop(); }
});
document.getElementById('btn-handler-stim').addEventListener('click', () => {
  if (spendAvailableFunds(STIM_COST)) { engine.applyFieldStim(); refreshHandlerShop(); }
});
document.getElementById('btn-handler-ascend').addEventListener('click', () => {
  soundEngine.play('uiTap', 0.85);
  handlerSuitcase.classList.remove('open');
  modalHandlerShop.classList.add('hidden');
  engine.finishHandlerShopAndAscend();
});
btnFuseCut.addEventListener('click', (e) => {
  e.stopPropagation();
  soundEngine.unlock();
  soundEngine.play('uiTap', 0.8);
  engine.interactNearbyFuseBox();
});

let lastDownedInfo = null;
function openDownedModal(info) {
  setMissionDrawerOpen(false);
  closeAllMiniGames();
  const banked = Math.max(0, Math.round(progression.profile.cash || 0));
  const runLoot = Math.max(0, Math.round(info.runCash ?? engine.run?.cash ?? 0));
  const totalFunds = banked + runLoot;
  const cost = engine.getReplayCost ? engine.getReplayCost(banked) : (info.replayCost || 100);
  lastDownedInfo = { ...info, replayCost: cost, runLoot, banked };

  document.getElementById('downed-sub').textContent = `Downed on Floor ${info.floorIndex} by ${info.source}.`;
  const runLootEl = document.getElementById('downed-run-loot');
  const bankEl = document.getElementById('downed-bank-funds');
  const noteEl = document.getElementById('downed-note');
  if (runLootEl) runLootEl.textContent = `$${runLoot.toLocaleString()}`;
  if (bankEl) bankEl.textContent = `$${banked.toLocaleString()}`;
  document.getElementById('downed-funds').textContent = `$${totalFunds.toLocaleString()}`;
  if (noteEl) {
    noteEl.textContent = runLoot > 0
      ? `Forfeiting loses $${runLoot.toLocaleString()} unbanked run loot & Floor ${info.floorIndex} progress. Your $${banked.toLocaleString()} Banked Vault stays safe.`
      : `Forfeiting resets Floor ${info.floorIndex} progress. Your $${banked.toLocaleString()} Banked Vault stays safe.`;
  }

  const btn = document.getElementById('btn-replay-floor');
  btn.textContent = totalFunds >= cost
    ? `💰 REPLAY FLOOR ($${cost.toLocaleString()})`
    : `💰 NEED $${cost.toLocaleString()}`;
  btn.disabled = totalFunds < cost;

  const forfeitBtn = document.getElementById('btn-forfeit-contract');
  if (forfeitBtn) {
    forfeitBtn.textContent = `✕ FORFEIT RUN LOOT ($${runLoot.toLocaleString()})`;
  }
  modalDowned.classList.remove('hidden');
}

document.getElementById('btn-replay-floor').addEventListener('click', () => {
  if (!lastDownedInfo || totalAvailableFunds() < lastDownedInfo.replayCost) return;
  const cost = lastDownedInfo.replayCost;
  const fromRun = Math.min(engine.floorStartSnapshot?.cash || 0, cost);
  const fromBank = cost - fromRun;
  if (fromBank > 0) { progression.profile.cash = Math.max(0, progression.profile.cash - fromBank); progression.save(); }
  soundEngine.play('hackComplete', 0.9);
  modalDowned.classList.add('hidden');
  engine.replayCurrentFloor(fromRun);
});
document.getElementById('btn-forfeit-contract').addEventListener('click', () => {
  soundEngine.play('uiTap', 0.7);
  modalDowned.classList.add('hidden');
  engine.forfeitContract(lastDownedInfo?.source || 'Security');
});

function showPerkModal(floorCleared, perks) {
  setMissionDrawerOpen(false);
  document.getElementById('perk-header').textContent = `FLOOR ${floorCleared} CLEARED`;
  const wrap = document.getElementById('perk-cards');
  wrap.innerHTML = '';
  perks.forEach(pk => {
    const btn = document.createElement('button');
    btn.className = 'perk-card';
    btn.style.borderColor = pk.tint;
    btn.innerHTML = `<div class="perk-icon" style="background:${pk.tint}26">${pk.icon}</div><div class="perk-text"><div class="perk-title">${pk.title}</div><div class="perk-desc">${pk.desc}</div></div>`;
    btn.addEventListener('click', () => { soundEngine.play('uiTap', 0.9); modalPerk.classList.add('hidden'); engine.selectPerkAndAdvance(pk.id); });
    wrap.appendChild(btn);
  });
  modalPerk.classList.remove('hidden');
}

function finishRun(victory, reason, run, forfeited = false) {
  setMissionDrawerOpen(false);
  closeBriefingOverlay(false);
  closeAllMiniGames();
  modalHandlerShop.classList.add('hidden');
  modalDowned.classList.add('hidden');

  const res = progression.recordRun({
    contractNumber: run.contractNumber || 1,
    victory,
    cashEarned: forfeited ? 0 : run.cash,
    xpEarned: forfeited ? 0 : run.xp,
    kos: run.kos,
    hacks: run.hacks,
    ghostFloors: run.ghostFloors,
    maxCombo: run.maxCombo
  });

  document.getElementById('sum-icon').textContent = victory ? '🏆' : '💀';
  document.getElementById('sum-title').textContent = victory ? 'CONTRACT COMPLETE' : (forfeited ? 'CONTRACT FORFEITED' : 'MISSION FAILED');
  document.getElementById('sum-sub').textContent = victory ? `${engine.contract?.name || 'Contract'} cleared!` : (reason || 'Contract failed');

  const unlockEl = document.getElementById('sum-unlock-contract');
  if (res.newlyUnlockedContract) {
    unlockEl.textContent = `🔓 UNLOCKED ${res.newlyUnlockedContract.badge}: ${res.newlyUnlockedContract.name}!`;
    unlockEl.classList.remove('hidden');
  } else unlockEl.classList.add('hidden');

  const lvlEl = document.getElementById('sum-levelup');
  if (res.levelsGained > 0) {
    lvlEl.textContent = `★ LEVEL UP → LV ${res.newLevel}! (+$${res.levelsGained * 50})`;
    lvlEl.classList.remove('hidden');
  } else lvlEl.classList.add('hidden');

  document.getElementById('sum-cash').textContent = `+$${(forfeited ? 0 : run.cash).toLocaleString()}`;
  document.getElementById('sum-xp').textContent = `+${forfeited ? 0 : run.xp} XP`;
  document.getElementById('sum-floors').textContent = `${run.floorsCleared}/${run.totalFloors}`;
  document.getElementById('sum-kos').textContent = run.kos;
  document.getElementById('sum-hacks').textContent = run.hacks;
  document.getElementById('sum-ghosts').textContent = run.ghostFloors;
  document.getElementById('sum-combo').textContent = `x${run.maxCombo.toFixed(1)}`;
  document.getElementById('sum-lvl-label').textContent = `AGENT LEVEL ${progression.profile.level}`;
  document.getElementById('sum-xp-text').textContent = `${progression.profile.xp} / ${progression.xpRequired()} XP`;
  document.getElementById('sum-xp-fill').style.width = `${Math.round(progression.levelProgress * 100)}%`;

  const retryBtn = document.getElementById('btn-sum-retry');
  retryBtn.textContent = res.newlyUnlockedContract ? `▶ PLAY ${res.newlyUnlockedContract.name}` : (victory ? '▶ PLAY AGAIN' : '▶ RETRY CONTRACT');
  retryBtn.style.background = progression.loadout.element.color;
  modalSummary.classList.remove('hidden');
}

function startPlay() {
  const contract = progression.selectedContract;
  if (!progression.isContractUnlocked(contract.number)) { soundEngine.play('keypadError', 0.6); return; }
  soundEngine.unlock();
  soundEngine.play('uiTap', 0.9);
  modalPause.classList.add('hidden');
  modalHandlerShop.classList.add('hidden');
  modalDowned.classList.add('hidden');
  modalPerk.classList.add('hidden');
  modalSummary.classList.add('hidden');
  closeAllMiniGames();
  setMissionDrawerOpen(false);
  setScreen('game');
  engine.startNewContract(progression.loadout, contract);
}

function togglePauseModal() {
  if (engine.state === 'PLAYING') {
    engine.pauseGame();
    setMissionDrawerOpen(false);
    modalPause.classList.remove('hidden');
  } else if (engine.state === 'PAUSED') {
    modalPause.classList.add('hidden');
    engine.resumeGame();
  }
}

// MARK: - UI Buttons

document.getElementById('btn-sound').addEventListener('click', () => {
  soundEngine.unlock();
  progression.profile.soundEnabled = !progression.profile.soundEnabled;
  progression.save();
  soundEngine.enabled = progression.profile.soundEnabled;
  refreshMenu();
  soundEngine.play('uiTap', 0.7);
});
document.getElementById('btn-contract-prev').addEventListener('click', () => { soundEngine.unlock(); progression.cycleContract(-1); soundEngine.play('uiTap', 0.75); refreshMenu(); });
document.getElementById('btn-contract-next').addEventListener('click', () => { soundEngine.unlock(); progression.cycleContract(1); soundEngine.play('uiTap', 0.75); refreshMenu(); });
document.getElementById('btn-start').addEventListener('click', startPlay);
document.getElementById('btn-loadout').addEventListener('click', () => { soundEngine.unlock(); soundEngine.play('uiTap', 0.8); setScreen('loadout'); });
document.getElementById('btn-loadout-back').addEventListener('click', () => { soundEngine.play('uiTap', 0.7); setScreen('menu'); });
document.getElementById('btn-deploy').addEventListener('click', () => { progression.selectContract(progression.playableContract.number); startPlay(); });

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    activeLoadoutTab = btn.dataset.tab;
    pendingPurchase = null;
    if (activeLoadoutTab === 'skins') browseElementId = progression.profile.element;
    soundEngine.play('uiTap', 0.6);
    refreshLoadout();
  });
});

document.getElementById('btn-pause').addEventListener('click', () => { soundEngine.unlock(); togglePauseModal(); });
document.getElementById('btn-resume').addEventListener('click', () => { modalPause.classList.add('hidden'); engine.resumeGame(); });
document.getElementById('btn-restart').addEventListener('click', startPlay);
document.getElementById('btn-abort').addEventListener('click', () => { modalPause.classList.add('hidden'); engine.setPlayState('IDLE'); setScreen('menu'); });

hudGoalBtn.addEventListener('click', (e) => { e.stopPropagation(); soundEngine.unlock(); soundEngine.play('uiTap', 0.7); setMissionDrawerOpen(!missionDrawerOpen); });
document.getElementById('btn-mission-close').addEventListener('click', (e) => { e.stopPropagation(); soundEngine.play('uiTap', 0.6); setMissionDrawerOpen(false); });
document.getElementById('btn-recenter').addEventListener('click', () => { soundEngine.play('uiTap', 0.7); engine.cameraCtrl.recenter(); });

document.getElementById('btn-sum-retry').addEventListener('click', startPlay);
document.getElementById('btn-sum-loadout').addEventListener('click', () => { modalSummary.classList.add('hidden'); engine.setPlayState('IDLE'); setScreen('loadout'); });
document.getElementById('btn-sum-menu').addEventListener('click', () => { modalSummary.classList.add('hidden'); engine.setPlayState('IDLE'); setScreen('menu'); });

// MARK: - Rebalanced Elemental Skill Button (Quick Tap = Short-Range Tactical Cast · Press & Hold = 0.3× Slow-Mo Ground-Arc Aim!)

let skillTouchId = null, skillOrigin = { x: 0, y: 0 }, skillMouseDown = false, skillHoldTimer = null, skillEnteredAim = false;

function startSkillPress(cx, cy) {
  skillOrigin = { x: cx, y: cy };
  skillEnteredAim = false;
  clearTimeout(skillHoldTimer);
  skillHoldTimer = setTimeout(() => {
    if (engine.state === 'PLAYING' && (skillTouchId !== null || skillMouseDown) && !skillEnteredAim) {
      if (engine.beginSkillAim()) {
        skillEnteredAim = true;
        engine.pushHUD(true);
      }
    }
  }, 165);
}

function moveSkillPress(cx, cy) {
  const dx = cx - skillOrigin.x, dy = cy - skillOrigin.y, dist = Math.hypot(dx, dy);
  if (!skillEnteredAim && dist >= 14) {
    clearTimeout(skillHoldTimer);
    if (engine.beginSkillAim()) skillEnteredAim = true;
  }
  if (skillEnteredAim && engine.skillAim.active) {
    engine.updateSkillAimVector(dist > 1 ? dx / dist : 0, dist > 1 ? -dy / dist : 0, dist);
    engine.pushHUD(true);
  }
}

function endSkillPress() {
  clearTimeout(skillHoldTimer);
  if (skillEnteredAim && engine.skillAim.active) {
    engine.releaseSkillAim();
  } else if (engine.state === 'PLAYING') {
    engine.triggerAutoElementSkill();
  }
  skillEnteredAim = false;
  engine.pushHUD(true);
}

btnSkill.addEventListener('touchstart', (e) => {
  if (engine.state !== 'PLAYING' || skillTouchId !== null) return;
  e.preventDefault(); e.stopPropagation(); soundEngine.unlock();
  const t = e.changedTouches[0];
  skillTouchId = t.identifier;
  startSkillPress(t.clientX, t.clientY);
}, { passive: false });

btnSkill.addEventListener('touchmove', (e) => {
  if (skillTouchId === null) return;
  e.preventDefault(); e.stopPropagation();
  for (const t of Array.from(e.changedTouches)) {
    if (t.identifier === skillTouchId) moveSkillPress(t.clientX, t.clientY);
  }
}, { passive: false });

function endSkillTouch(e) {
  if (skillTouchId === null) return;
  for (const t of Array.from(e.changedTouches)) {
    if (t.identifier === skillTouchId) {
      skillTouchId = null;
      endSkillPress();
    }
  }
}
btnSkill.addEventListener('touchend', endSkillTouch, { passive: false });
btnSkill.addEventListener('touchcancel', endSkillTouch, { passive: false });

btnSkill.addEventListener('mousedown', (e) => {
  if (e.button !== 0 || engine.state !== 'PLAYING') return;
  e.preventDefault(); e.stopPropagation(); soundEngine.unlock();
  skillMouseDown = true;
  startSkillPress(e.clientX, e.clientY);
});

// MARK: - Strict Two-Finger Camera + Unstuck Floating Joystick (1-Finger Move Only, 2-Finger Orbit/Pan/Zoom!)

const gameCanvas = document.getElementById('game-canvas');
const joyBase = document.getElementById('joy-base');
const joyKnob = document.getElementById('joy-knob');
const JOY_MAX_R = 46;

let joyTouchId = null, joyOrigin = { x: 0, y: 0 }, joyMaxDrag = 0, joyStartMs = 0;
let camTouches = new Map(), twoFingerPrev = null, twoFingerOrigin = null, twoFingerEngaged = { pan: false, orbit: false, zoom: false };
let wasTwoFingerCam = false, lastTouchTime = 0;

function isCameraGestureBlocked() {
  return currentScreen !== 'game'
    || engine.state !== 'PLAYING'
    || engine.lockerState?.mode !== 'none'
    || engine.ventAnim?.mode !== 'none';
}

function resetJoystickVisual() {
  joyBase.classList.remove('active');
  joyKnob.style.transform = 'translate(-50%, -50%)';
}

function positionJoystickOrigin(x, y) {
  joyBase.style.left = `${x}px`;
  joyBase.style.top = `${y}px`;
  joyBase.classList.add('active');
  joyKnob.style.transform = 'translate(-50%, -50%)';
}

function updateJoystickKnob(dx, dy) {
  joyBase.classList.add('active');
  joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
}

function forceResetControls() {
  keys.clear();
  joyTouchId = null;
  camTouches.clear();
  twoFingerPrev = null;
  twoFingerOrigin = null;
  twoFingerEngaged = { pan: false, orbit: false, zoom: false };
  wasTwoFingerCam = false;
  mouseMode = null;
  if (skillMouseDown) { skillMouseDown = false; engine.cancelSkillAim(); }
  if (keyAiming) { keyAiming = false; engine.cancelSkillAim(); }
  resetJoystickVisual();
  engine.setJoystick(0, 0, false);
  engine.cameraCtrl.isPanning = false;
}
window.addEventListener('blur', forceResetControls);
document.addEventListener('visibilitychange', () => { if (document.hidden) forceResetControls(); });

function twoFingerMetrics() {
  const pts = Array.from(camTouches.values());
  if (pts.length !== 2) return null;
  const a = pts[0], b = pts[1], dx = b.x - a.x, dy = b.y - a.y;
  return { dist: Math.max(16, Math.hypot(dx, dy)), angle: Math.atan2(dy, dx), midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2 };
}

gameCanvas.addEventListener('touchstart', (e) => {
  lastTouchTime = performance.now();
  if (currentScreen !== 'game') return;
  if (engine.state === 'BOSS_REVEAL') { e.preventDefault(); engine.skipBossReveal(); return; }
  if (engine.state !== 'PLAYING') return;
  e.preventDefault(); soundEngine.unlock();

  // Strictly require EXACTLY 2 simultaneous touches on the canvas (ignores skill/HUD button touches!)
  if (e.targetTouches.length === 2 && !isCameraGestureBlocked()) {
    wasTwoFingerCam = true;
    if (joyTouchId !== null) {
      joyTouchId = null;
      resetJoystickVisual();
      engine.setJoystick(0, 0, false);
    }
    camTouches.clear();
    for (const t of Array.from(e.targetTouches)) {
      camTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
    }
    twoFingerPrev = twoFingerMetrics();
    twoFingerOrigin = twoFingerPrev ? { ...twoFingerPrev } : null;
    twoFingerEngaged = { pan: false, orbit: false, zoom: false };
    engine.cameraCtrl.isPanning = true;
    return;
  }

  // If >2 touches, pause both joystick and camera to prevent erratic jump
  if (e.targetTouches.length > 2) {
    wasTwoFingerCam = true;
    camTouches.clear();
    twoFingerPrev = null;
    twoFingerOrigin = null;
    engine.cameraCtrl.isPanning = false;
    return;
  }

  // Single-finger touch: ONLY unstuck floating movement joystick (NEVER rotates or pans camera!)
  if (wasTwoFingerCam) return;
  const t = e.changedTouches[0];
  if (t && joyTouchId === null && camTouches.size === 0 && e.targetTouches.length === 1) {
    joyTouchId = t.identifier;
    joyOrigin = { x: t.clientX, y: t.clientY };
    joyMaxDrag = 0;
    joyStartMs = performance.now();
    positionJoystickOrigin(t.clientX, t.clientY);
    engine.setJoystick(0, 0, true);
  }
}, { passive: false });

gameCanvas.addEventListener('touchmove', (e) => {
  lastTouchTime = performance.now();
  if (currentScreen !== 'game' || engine.state !== 'PLAYING') return;
  e.preventDefault();

  // Strictly require EXACTLY 2 active canvas touches + deadzone thresholds for any camera orbit/zoom/pan!
  if (e.targetTouches.length === 2 && camTouches.size === 2 && !isCameraGestureBlocked()) {
    for (const t of Array.from(e.changedTouches)) {
      if (camTouches.has(t.identifier)) camTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
    }
    const cur = twoFingerMetrics();
    if (twoFingerPrev && twoFingerOrigin && cur) {
      let totalAng = cur.angle - twoFingerOrigin.angle;
      if (totalAng > Math.PI) totalAng -= Math.PI * 2;
      if (totalAng < -Math.PI) totalAng += Math.PI * 2;
      const totalPan = Math.hypot(cur.midX - twoFingerOrigin.midX, cur.midY - twoFingerOrigin.midY);
      const totalZoom = Math.abs(cur.dist - twoFingerOrigin.dist);

      if (!twoFingerEngaged.orbit && Math.abs(totalAng) > 0.055) twoFingerEngaged.orbit = true;
      if (!twoFingerEngaged.pan && totalPan > 6) twoFingerEngaged.pan = true;
      if (!twoFingerEngaged.zoom && totalZoom > 7) twoFingerEngaged.zoom = true;

      if (twoFingerEngaged.orbit) {
        let dAngle = cur.angle - twoFingerPrev.angle;
        if (dAngle > Math.PI) dAngle -= Math.PI * 2;
        if (dAngle < -Math.PI) dAngle += Math.PI * 2;
        engine.cameraCtrl.applyOrbitDelta(dAngle);
      }
      if (twoFingerEngaged.zoom) {
        engine.cameraCtrl.applyZoomRatio(cur.dist / twoFingerPrev.dist);
      }
      if (twoFingerEngaged.pan) {
        engine.cameraCtrl.applyFreePanDelta(cur.midX - twoFingerPrev.midX, cur.midY - twoFingerPrev.midY);
      }
    }
    twoFingerPrev = cur;
    return;
  }

  // If 1 finger remains from a 2-finger gesture, ignore until all fingers lift (NEVER 1-finger pan!)
  if (wasTwoFingerCam) return;

  for (const t of Array.from(e.changedTouches)) {
    if (t.identifier === joyTouchId) {
      let dx = t.clientX - joyOrigin.x, dy = t.clientY - joyOrigin.y;
      const dist = Math.hypot(dx, dy);
      if (dist > joyMaxDrag) joyMaxDrag = dist;
      if (dist > JOY_MAX_R) { dx = (dx / dist) * JOY_MAX_R; dy = (dy / dist) * JOY_MAX_R; }
      updateJoystickKnob(dx, dy);
      engine.setJoystick(dx / JOY_MAX_R, -dy / JOY_MAX_R, true);
    }
  }
}, { passive: false });

function handleTouchEnd(e) {
  lastTouchTime = performance.now();
  for (const t of Array.from(e.changedTouches)) {
    if (t.identifier === joyTouchId) {
      // Generous mobile thumb tap window (<28px drag, <480ms) so tapping 3D Fuse Boxes always works!
      const wasShortTap = joyMaxDrag < 28 && (performance.now() - joyStartMs) < 480;
      joyTouchId = null;
      resetJoystickVisual();
      engine.setJoystick(0, 0, false);
      if (wasShortTap && engine.state === 'PLAYING') {
        engine.tryTapFuseBox(t.clientX, t.clientY);
      }
    }
    if (camTouches.has(t.identifier)) {
      camTouches.delete(t.identifier);
    }
  }
  if (e.targetTouches.length === 0) {
    joyTouchId = null;
    camTouches.clear();
    twoFingerPrev = null;
    twoFingerOrigin = null;
    twoFingerEngaged = { pan: false, orbit: false, zoom: false };
    wasTwoFingerCam = false;
    resetJoystickVisual();
    engine.setJoystick(0, 0, false);
    engine.cameraCtrl.isPanning = false;
  } else if (camTouches.size !== 2) {
    twoFingerPrev = null;
    twoFingerOrigin = null;
    engine.cameraCtrl.isPanning = false;
  }
}
gameCanvas.addEventListener('touchend', handleTouchEnd, { passive: false });
gameCanvas.addEventListener('touchcancel', handleTouchEnd, { passive: false });

// MARK: - Desktop Controls (WASD, Shift Crouch, Click/E Fuse-Box, Hold Space/F Slow-Mo Aim, P/Esc Pause, Right/Middle Drag Cam)

const keys = new Set();
let keyAiming = false, lastMouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

function syncKeyboardMove() {
  if (currentScreen !== 'game' || engine.state !== 'PLAYING' || joyTouchId !== null) return;
  let dx = 0, dy = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) dy += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) dy -= 1;
  const held = dx !== 0 || dy !== 0;
  if (held) { const l = Math.hypot(dx, dy); dx /= l; dy /= l; }
  engine.setCrouch(keys.has('ShiftLeft') || keys.has('ShiftRight'));
  engine.setJoystick(dx, dy, held);
}

window.addEventListener('keydown', (e) => {
  if (currentScreen !== 'game') return;

  if (engine.state === 'BRIEFING') {
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); closeBriefingOverlay(true); }
    else if (e.code === 'KeyP') { e.preventDefault(); btnBriefPause.click(); }
    return;
  }
  if (engine.state === 'BOSS_REVEAL') {
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') { e.preventDefault(); engine.skipBossReveal(); }
    return;
  }
  if (engine.state === 'MINIGAME' && e.code === 'Escape') {
    e.preventDefault(); abortMiniGame(); return;
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (engine.state === 'PLAYING' && engine.skillAim.active) {
      keyAiming = false; skillMouseDown = false; engine.cancelSkillAim(); engine.pushHUD(true); return;
    }
    if (engine.state === 'PLAYING' || engine.state === 'PAUSED') {
      e.preventDefault(); togglePauseModal(); return;
    }
  }
  if (engine.state !== 'PLAYING') return;

  if ((e.code === 'Space' || e.code === 'KeyF') && !e.repeat && !keyAiming) {
    e.preventDefault(); soundEngine.unlock();
    if (engine.beginSkillAim()) {
      keyAiming = true;
      const dx = lastMouse.x - window.innerWidth / 2, dy = lastMouse.y - window.innerHeight / 2, dist = Math.hypot(dx, dy);
      if (dist > 18) engine.updateSkillAimVector(dx / dist, -dy / dist, dist);
      engine.pushHUD(true);
    }
    return;
  }
  if (e.code === 'KeyJ' && !e.repeat) { soundEngine.unlock(); engine.triggerWeaponAttack(); return; }
  if (e.code === 'KeyE' && !e.repeat && engine.nearbyFuseBox) {
    soundEngine.unlock();
    engine.interactNearbyFuseBox();
    return;
  }
  if (e.code === 'KeyR') engine.cameraCtrl.recenter();
  if (e.code === 'KeyQ') engine.cameraCtrl.applyOrbitDelta(0.24);
  if (e.code === 'KeyE') engine.cameraCtrl.applyOrbitDelta(-0.24);

  keys.add(e.code);
  syncKeyboardMove();
});

window.addEventListener('keyup', (e) => {
  if ((e.code === 'Space' || e.code === 'KeyF') && keyAiming) {
    keyAiming = false; engine.releaseSkillAim(); engine.pushHUD(true);
  }
  keys.delete(e.code);
  syncKeyboardMove();
});

let mouseMode = null, mouseLast = { x: 0, y: 0 };
gameCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
gameCanvas.addEventListener('mousedown', (e) => {
  if (performance.now() - lastTouchTime < 700) return; // Ignore synthetic mouse events fired after touch!
  if (currentScreen !== 'game') return;
  if (engine.state === 'BOSS_REVEAL') { engine.skipBossReveal(); return; }
  if (engine.state !== 'PLAYING') return;
  soundEngine.unlock();
  if (e.button === 2) mouseMode = 'orbit';
  else if (e.button === 1) { mouseMode = 'pan'; engine.cameraCtrl.isPanning = true; }
  else if (e.button === 0) {
    // Clicking a Fuse Box opens the animated wire-cutting mini-game!
    if (!engine.tryTapFuseBox(e.clientX, e.clientY)) {
      engine.triggerWeaponAttack();
    }
  }
  mouseLast = { x: e.clientX, y: e.clientY };
});

window.addEventListener('mousemove', (e) => {
  if (performance.now() - lastTouchTime < 700) return;
  lastMouse = { x: e.clientX, y: e.clientY };
  if (currentScreen !== 'game' || engine.state !== 'PLAYING') return;
  if (skillMouseDown) {
    moveSkillPress(e.clientX, e.clientY);
    return;
  }
  if (keyAiming && engine.skillAim.active) {
    const dx = e.clientX - window.innerWidth / 2, dy = e.clientY - window.innerHeight / 2, dist = Math.hypot(dx, dy);
    engine.updateSkillAimVector(dist > 1 ? dx / dist : 0, dist > 1 ? -dy / dist : 0, Math.max(24, dist));
    engine.pushHUD(true); return;
  }
  if (mouseMode === 'orbit') { engine.cameraCtrl.applyOrbitDelta((e.clientX - mouseLast.x) * -0.0085); mouseLast = { x: e.clientX, y: e.clientY }; }
  else if (mouseMode === 'pan') { engine.cameraCtrl.applyFreePanDelta(e.clientX - mouseLast.x, e.clientY - mouseLast.y); mouseLast = { x: e.clientX, y: e.clientY }; }
});

window.addEventListener('mouseup', () => {
  if (skillMouseDown) { skillMouseDown = false; endSkillPress(); }
  if (mouseMode) { mouseMode = null; engine.cameraCtrl.isPanning = false; }
});

gameCanvas.addEventListener('wheel', (e) => {
  if (currentScreen !== 'game' || engine.state !== 'PLAYING') return;
  e.preventDefault();
  engine.cameraCtrl.applyZoomRatio(e.deltaY > 0 ? 0.90 : 1.11);
}, { passive: false });

if ('serviceWorker' in navigator) {
  let swReloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!swReloaded) {
      swReloaded = true;
      window.location.reload();
    }
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js?v=23')
      .then((reg) => { reg.update().catch(() => {}); })
      .catch(() => {});
  });
}

setScreen('menu');
