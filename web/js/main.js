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
}

function showBanner(text, ms = 1800) {
  hudBanner.textContent = text;
  hudBanner.classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => hudBanner.classList.add('hidden'), ms);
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
  void hudGoalBtn.offsetWidth;
  hudGoalBtn.classList.add('pulse');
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

// MARK: - Zero-Allocation Floating Combat Popups (4 Pre-Allocated DOM Nodes)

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
  void el.offsetWidth;
  el.classList.add('pop-anim');
}

// MARK: - Interactive Fuse-Box & Sabotage Mini-Games (Animated Two-Half Severable Wires!)

const modalWire = document.getElementById('modal-minigame-wire');
const modalKeypad = document.getElementById('modal-minigame-keypad');
const modalConduit = document.getElementById('modal-minigame-conduit');
let miniGameInterval = null;
let miniGameFinishTimer = null;

function closeAllMiniGames() {
  clearInterval(miniGameInterval);
  clearTimeout(miniGameFinishTimer);
  miniGameInterval = null;
  miniGameFinishTimer = null;
  modalWire.classList.add('hidden');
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
  else openWireMiniGame(cfg);
}

function openWireMiniGame(cfg = {}) {
  const isFuseBox = Boolean(cfg.isFuseBox);
  const palette = [
    { id: 'cyan', label: 'CYAN', freq: '420Hz', color: '#38e8ff' },
    { id: 'amber', label: 'AMBER', freq: '680Hz', color: '#ffb703' },
    { id: 'crimson', label: 'CRIMSON', freq: '910Hz', color: '#ff425e' },
    { id: 'emerald', label: 'EMERALD', freq: '240Hz', color: '#4cf5a6' }
  ];
  const targetCount = isFuseBox ? 2 : 3;
  const order = [...palette].sort(() => Math.random() - 0.5).slice(0, targetCount);
  const displayWires = [...palette].sort(() => Math.random() - 0.5);
  let stepIdx = 0;
  let timeLeft = isFuseBox ? 10.0 : 12.0;
  let locked = false;

  document.getElementById('mg-wire-kicker').textContent = isFuseBox ? '✂️ FUSE BOX · POWER BREAKER' : '📡 ALARM MAINFRAME · CIRCUIT CUT';
  document.getElementById('mg-wire-title').textContent = isFuseBox ? 'SNIP 2 POWER WIRES' : 'SNIP 3 ALARM WIRES';
  document.getElementById('mg-wire-order').textContent = `SNIP IN ORDER: ${order.map(w => w.label).join(' → ')}`;
  const timerEl = document.getElementById('mg-wire-timer');
  timerEl.textContent = `${timeLeft.toFixed(1)}s`;

  const listEl = document.getElementById('mg-wire-list');
  listEl.innerHTML = '';
  displayWires.forEach(w => {
    const btn = document.createElement('button');
    btn.className = 'wire-btn';
    btn.dataset.wireId = w.id;
    btn.innerHTML = `
      <span class="wire-label-tag" style="color:${w.color}">${w.label}</span>
      <span class="wire-track">
        <span class="wire-half wire-half-l" style="--wire-col:${w.color}"></span>
        <span class="wire-half wire-half-r" style="--wire-col:${w.color}"></span>
        <span class="wire-spark"></span>
      </span>
      <span class="wire-status-tag">${w.freq}</span>
    `;
    btn.addEventListener('click', () => {
      if (locked || btn.classList.contains('cut')) return;
      soundEngine.play('wireSnip', 0.95);
      if (w.id === order[stepIdx].id) {
        btn.classList.add('cut');
        const statusEl = btn.querySelector('.wire-status-tag');
        if (statusEl) statusEl.textContent = 'CUT';
        stepIdx += 1;
        if (stepIdx >= order.length) {
          locked = true;
          clearInterval(miniGameInterval);
          // Brief 340ms showcase so player visibly sees the final wire split into two dangling halves + spark!
          miniGameFinishTimer = setTimeout(() => finishMiniGame(true), 340);
        }
      } else {
        locked = true;
        btn.classList.add('cut');
        soundEngine.play('keypadError', 0.85);
        clearInterval(miniGameInterval);
        miniGameFinishTimer = setTimeout(() => finishMiniGame(false), 260);
      }
    });
    listEl.appendChild(btn);
  });

  modalWire.classList.remove('hidden');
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
document.getElementById('btn-keypad-abort').addEventListener('click', abortMiniGame);
document.getElementById('btn-conduit-abort').addEventListener('click', abortMiniGame);

// MARK: - Game Engine Wiring

const engine = new GameEngine(document.getElementById('game-canvas'), {
  onBanner: (txt, ms) => showBanner(txt, ms),
  onMissionBrief: (data) => showFloorBriefing(data),
  onMiniGameOpen: (cfg) => openMiniGameModal(cfg),
  onRecenterVisible: (show) => document.getElementById('btn-recenter').classList.toggle('hidden', !show),
  onHUD: (h) => renderHUD(h),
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

// MARK: - HUD Rendering

const hudFloor = document.getElementById('hud-floor');
const hudGuards = document.getElementById('hud-guards');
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
const suspicionVignette = document.getElementById('suspicion-vignette');
const slowmoVignette = document.getElementById('slowmo-vignette');
const redAlertOverlay = document.getElementById('red-alert-overlay');
const hudRedAlert = document.getElementById('hud-red-alert');
const hudRedAlertSec = document.getElementById('red-alert-sec');
const hudRedAlertFill = document.getElementById('red-alert-fill');
const hudBodyAlert = document.getElementById('hud-body-alert');
const hudBodyAlertLabel = document.getElementById('body-alert-label');
const hudBodyAlertSec = document.getElementById('body-alert-sec');
const hudBodyAlertFill = document.getElementById('body-alert-fill');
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
const skillIcon = document.getElementById('skill-icon');
const skillLabel = document.getElementById('skill-label');
const skillSub = document.getElementById('skill-sub');

const hudCache = {
  floor: '', guards: -1, cash: -1, goal: '', hpText: '', hpPct: -1,
  suspOp: '-1', redSec: '', bodySec: ''
};

function renderHUD(h) {
  if (hudCache.floor !== h.floorHeader) { hudCache.floor = h.floorHeader; hudFloor.textContent = h.floorHeader; }
  if (hudCache.guards !== h.guardsRemaining) { hudCache.guards = h.guardsRemaining; hudGuards.textContent = String(h.guardsRemaining ?? 0); }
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

  const goalStr = `GOAL: ${h.objectiveText}`;
  if (hudCache.goal !== goalStr) { hudCache.goal = goalStr; hudGoalText.textContent = goalStr; }
  hudGoalBtn.classList.toggle('goal-ready', h.objectiveDone);
  renderMissionChecklist(h);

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

  const redAlertOn = h.redAlertRem > 0.05;
  redAlertOverlay.classList.toggle('hidden', !redAlertOn);
  hudRedAlert.classList.toggle('hidden', !redAlertOn);
  if (redAlertOn) {
    const rs = `${h.redAlertRem.toFixed(1)}s`;
    if (hudCache.redSec !== rs) {
      hudCache.redSec = rs;
      hudRedAlertSec.textContent = rs;
      hudRedAlertFill.style.width = `${Math.min(100, (h.redAlertRem / 11.5) * 100)}%`;
    }
  }

  const bodyAlertOn = h.bodyAlertRem > 0.05;
  hudBodyAlert.classList.toggle('hidden', !bodyAlertOn);
  if (bodyAlertOn) {
    const bs = `${h.bodyAlertRem.toFixed(1)}s`;
    if (hudCache.bodySec !== bs) {
      hudCache.bodySec = bs;
      hudBodyAlertLabel.textContent = h.bodyAlertLabel || 'BODY FOUND';
      hudBodyAlertSec.textContent = bs;
      hudBodyAlertFill.style.width = `${Math.min(100, (h.bodyAlertRem / Math.max(1, h.bodyAlertMax || 12)) * 100)}%`;
    }
  }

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

  if (h.isHacking) {
    hudHack.classList.remove('hidden');
    hudHackLabel.textContent = h.interactLabel || '💻 ACCESSING';
    const pct = Math.round(h.hackProgress * 100);
    hudHackPct.textContent = `${pct}%`;
    hudHackFill.style.width = `${pct}%`;
  } else {
    hudHack.classList.add('hidden');
  }

  // Rebalanced Elemental Skill Button (shows remaining charges 3/3 + hold-to-aim ground-arc state!)
  const charges = h.skillCharges ?? 3;
  const maxCharges = h.skillMaxCharges ?? 3;
  const ready = !h.isGhostHeist && charges > 0 && h.skillRem <= 0.05;
  btnSkill.style.borderColor = h.skillCancelled ? '#ff4d6d' : h.element.color;
  btnSkill.classList.toggle('aiming', Boolean(h.skillAiming) && !h.skillCancelled);
  btnSkill.classList.toggle('cancelled', Boolean(h.skillAiming) && Boolean(h.skillCancelled));
  btnSkill.classList.toggle('ghost-disabled', h.isGhostHeist);
  btnSkill.disabled = !ready && !h.skillAiming;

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

  if (h.state === 'BOSS_REVEAL') {
    hudSubStatus.textContent = `👑 ${(h.bossName || 'BOSS').toUpperCase()} AWAKENING · TAP/SPACE TO SKIP`;
    hudSubStatus.style.color = '#ff6b78';
  } else if (h.state === 'EXITING') {
    hudSubStatus.textContent = '▲ BOARDING EXIT LIFT...';
    hudSubStatus.style.color = '#4cf5a6';
  } else if (h.state === 'EXIT_ASCEND') {
    hudSubStatus.textContent = '▲ LIFT ASCENDING TO NEXT FLOOR...';
    hudSubStatus.style.color = '#38e8ff';
  } else if (h.skillAiming) {
    hudSubStatus.textContent = h.skillCancelled ? '✕ RELEASE TO CANCEL' : `🎯 0.3× AIM · ${h.element.skillName.toUpperCase()} (DRAG CENTER TO CANCEL)`;
    hudSubStatus.style.color = h.skillCancelled ? '#ff6b78' : h.element.color;
  } else if (h.lockerInside) {
    hudSubStatus.textContent = '🚪 INSIDE LOCKER · MOVE TO EXIT';
    hudSubStatus.style.color = '#4cf5a6';
  } else if (h.nearbyFuseBox) {
    hudSubStatus.textContent = '✂️ TAP FUSE BOX OR PRESS CUT FUSE TO SNIP WIRES';
    hudSubStatus.style.color = '#ffe866';
  } else if (h.nearbyInteractPrompt) {
    hudSubStatus.textContent = h.nearbyInteractPrompt;
    hudSubStatus.style.color = '#38e8ff';
  } else if (h.inSafeZone) {
    hudSubStatus.textContent = '🛡️ SAFE FOYER · ENEMIES CANNOT SPOT YOU HERE';
    hudSubStatus.style.color = '#4cf5a6';
  } else if (h.inBush) {
    hudSubStatus.textContent = '🌿 HIDDEN IN FOLIAGE';
    hudSubStatus.style.color = '#4cf5a6';
  } else if (h.lowGrav) {
    hudSubStatus.textContent = '🪐 LOW-G · SILENT STEPS';
    hudSubStatus.style.color = '#c084fc';
  } else if (h.blackoutRem > 0.1) {
    hudSubStatus.textContent = `⚡ ROOM DIMMED · VISION SHRUNK (${h.blackoutRem.toFixed(1)}s)`;
    hudSubStatus.style.color = '#ffe033';
  } else {
    hudSubStatus.textContent = '';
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
  const funds = totalAvailableFunds();
  const hp = Math.ceil(engine.run?.hp || 0), maxHp = engine.run?.maxHp || 100;
  const armor = Math.ceil(engine.run?.armor || 0), maxArmor = engine.run?.maxArmor || 50;
  const hpEl = document.getElementById('handler-hp-val');
  hpEl.textContent = `${hp}/${maxHp}`;
  hpEl.className = hp <= 40 ? 'crimson' : 'emerald';
  document.getElementById('handler-armor-val').textContent = `${armor}/${maxArmor}`;
  document.getElementById('handler-funds-val').textContent = `$${funds.toLocaleString()}`;
  document.getElementById('btn-handler-bandage').disabled = funds < BANDAGE_COST || hp >= maxHp;
  document.getElementById('btn-handler-armor').disabled = funds < ARMOR_COST || armor >= maxArmor;
  document.getElementById('btn-handler-stim').disabled = funds < STIM_COST || (hp >= maxHp && (engine.skillCharges >= engine.skillMaxCharges));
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
  lastDownedInfo = info;
  setMissionDrawerOpen(false);
  closeAllMiniGames();
  const funds = totalAvailableFunds(), cost = info.replayCost;
  document.getElementById('downed-sub').textContent = `Downed on Floor ${info.floorIndex} (${info.source}).`;
  document.getElementById('downed-funds').textContent = `$${funds.toLocaleString()}`;
  const btn = document.getElementById('btn-replay-floor');
  btn.textContent = funds >= cost ? `💰 REPLAY FLOOR ($${cost})` : `💰 NEED $${cost}`;
  btn.disabled = funds < cost;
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
let camTouches = new Map(), twoFingerPrev = null, wasTwoFingerCam = false, lastTouchTime = 0;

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
  if (pts.length < 2) return null;
  const a = pts[0], b = pts[1], dx = b.x - a.x, dy = b.y - a.y;
  return { dist: Math.max(12, Math.hypot(dx, dy)), angle: Math.atan2(dy, dx), midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2 };
}

gameCanvas.addEventListener('touchstart', (e) => {
  lastTouchTime = performance.now();
  if (currentScreen !== 'game') return;
  if (engine.state === 'BOSS_REVEAL') { e.preventDefault(); engine.skipBossReveal(); return; }
  if (engine.state !== 'PLAYING') return;
  e.preventDefault(); soundEngine.unlock();

  // Strictly enforce 2-finger camera: if >=2 touches exist on canvas, cancel floating joystick and switch to 2-finger orbit/pan/zoom!
  if (e.touches.length >= 2) {
    wasTwoFingerCam = true;
    if (joyTouchId !== null) {
      joyTouchId = null;
      resetJoystickVisual();
      engine.setJoystick(0, 0, false);
    }
    camTouches.clear();
    for (const t of Array.from(e.touches)) {
      camTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
    }
    twoFingerPrev = twoFingerMetrics();
    engine.cameraCtrl.isPanning = true;
    return;
  }

  // Single-finger touch: ONLY unstuck floating movement joystick (NEVER rotates or pans camera on 1 finger!)
  if (wasTwoFingerCam) return;
  const t = e.changedTouches[0];
  if (t && joyTouchId === null && camTouches.size === 0) {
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

  // Strictly require >= 2 active touches for any camera orbit/zoom/pan!
  if (e.touches.length >= 2 && camTouches.size >= 2) {
    for (const t of Array.from(e.changedTouches)) {
      if (camTouches.has(t.identifier)) camTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
    }
    const cur = twoFingerMetrics();
    if (twoFingerPrev && cur) {
      let dAngle = cur.angle - twoFingerPrev.angle;
      if (dAngle > Math.PI) dAngle -= Math.PI * 2;
      if (dAngle < -Math.PI) dAngle += Math.PI * 2;
      engine.cameraCtrl.applyOrbitDelta(dAngle);
      engine.cameraCtrl.applyZoomRatio(cur.dist / twoFingerPrev.dist);
      engine.cameraCtrl.applyFreePanDelta(cur.midX - twoFingerPrev.midX, cur.midY - twoFingerPrev.midY);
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
  if (e.touches.length === 0) {
    joyTouchId = null;
    camTouches.clear();
    twoFingerPrev = null;
    wasTwoFingerCam = false;
    resetJoystickVisual();
    engine.setJoystick(0, 0, false);
    engine.cameraCtrl.isPanning = false;
  } else if (camTouches.size < 2) {
    twoFingerPrev = null;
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
    navigator.serviceWorker.register('./sw.js?v=20')
      .then((reg) => { reg.update().catch(() => {}); })
      .catch(() => {});
  });
}

setScreen('menu');
