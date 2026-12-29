import {
  CONTRACTS,
  ELEMENTS,
  WEAPONS,
  SKINS,
  ProgressionStore
} from './gameData.js';
import { soundEngine } from './soundEngine.js';
import { LobbyPedestalRenderer } from './clayCharacters.js';
import { GameEngine } from './gameEngine.js';

const progression = new ProgressionStore();
soundEngine.enabled = progression.profile.soundEnabled;

// DOM References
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
const missionDrawerText = document.getElementById('mission-drawer-text');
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

function showBanner(text, ms = 1900) {
  hudBanner.textContent = text;
  hudBanner.classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => hudBanner.classList.add('hidden'), ms);
}

// MARK: - 3-Second Blueprint Tactical Floor Briefing Interval

const briefingEl = document.getElementById('floor-briefing');
const briefProgressFill = document.getElementById('brief-progress-fill');
let briefingRaf = null;
let briefingStartMs = 0;
const BRIEFING_MS = 3000;

function missionMetaForBrief(obj, biome) {
  if (!obj) return { icon: '🎯', heading: 'TACTICAL INFILTRATION', tags: ['STEALTH'] };
  if (obj.type === 'ghostHeist') {
    const item = biome === 'alien' ? 'STAR CORE' : 'ARTIFACT';
    return {
      icon: '👻',
      heading: `GHOST HEIST · STEAL ${item}`,
      tags: ['NO KILLS ALLOWED', 'SKILLS DISABLED', 'PURE STEALTH']
    };
  }
  if (obj.type === 'hostageRescue') {
    const who = biome === 'alien' ? 'ABDUCTED CREW' : 'HOSTAGES';
    return {
      icon: '🆘',
      heading: `ESCORT · ${obj.targetRescues || 2} ${who}`,
      tags: ['LIVE ESCORT CHAIN', 'CROUCH ON FREEZE', 'STAY UNSEEN']
    };
  }
  if (obj.type === 'sabotage') {
    if (obj.miniGame === 'keypad') {
      return {
        icon: '🔐',
        heading: 'SABOTAGE · PASSWORD HUNT',
        tags: ['FIND 4-DIGIT PIN', 'KEYPAD OVERRIDE', 'HOLD-TO-AIM READY']
      };
    }
    if (obj.miniGame === 'conduit') {
      return {
        icon: '🛸',
        heading: 'ALIEN CONDUIT ALIGNMENT',
        tags: ['ROTATE GLYPH RINGS', 'LOW-G & TRACTOR GRIDS', 'ENDGAME']
      };
    }
    return {
      icon: '⚡',
      heading: 'SABOTAGE · WIRE-CUTTING',
      tags: ['SNIP ORDER CLUE', 'TIMED CIRCUIT', 'HOLD-TO-AIM READY']
    };
  }
  if (obj.type === 'assassination') {
    return {
      icon: '🎯',
      heading: 'VIP ASSASSINATION HUNT',
      tags: ['NEUTRALIZE VIP', 'ELITE TRACKERS', 'EXTRACT VIA LIFT']
    };
  }
  if (obj.type === 'speedExtraction') {
    return {
      icon: '⏱️',
      heading: `SPEED EXTRACTION · ${obj.timeLimit || 50}s`,
      tags: ['GRAB DATA CORE', 'BEAT LOCKDOWN', 'USE VENTS']
    };
  }
  if (obj.type === 'boss') {
    return {
      icon: biome === 'alien' ? '👽' : '👑',
      heading: biome === 'alien' ? 'BOSS · THE ARCHON COMMANDER' : 'FINAL BOSS SHOWDOWN',
      tags: obj.targetRelays > 0 ? ['DISABLE 2 DECK RELAYS', 'SHATTER SHIELD DOME', 'BOSS FLOOR'] : ['FLANK SHIELD', 'DODGE HAZARDS', 'UNLOCK NEXT CONTRACT']
    };
  }
  return { icon: '⚔️', heading: 'TACTICAL CLEARANCE', tags: ['STEALTH TAKEDOWNS'] };
}

function closeBriefingOverlay(triggerEngine = true) {
  if (briefingRaf) {
    cancelAnimationFrame(briefingRaf);
    briefingRaf = null;
  }
  briefingEl.classList.add('hidden');
  if (triggerEngine && engine.phase === 'briefing') {
    engine.finishBriefing();
  }
}

function showFloorBriefing(data) {
  currentMission = data;
  lastChecklistKey = '';
  missionDrawerTitle.textContent = data.title;
  missionDrawerText.textContent = data.brief;
  hudGoalBtn.classList.remove('pulse');
  void hudGoalBtn.offsetWidth;
  hudGoalBtn.classList.add('pulse');
  renderMissionChecklist({
    objectiveDone: false,
    freedHostages: 0,
    discoveredCode: null
  });

  if (data.isReplay) {
    closeBriefingOverlay(false);
    return;
  }

  const meta = missionMetaForBrief(data.objective, data.biome);
  document.getElementById('brief-contract').textContent = `CONTRACT ${engine.contract?.number || 1} · ${data.contractName}`;
  document.getElementById('brief-floor-tag').textContent = `FLOOR ${data.floorIndex}/${data.totalFloors}`;
  document.getElementById('brief-target-icon').textContent = meta.icon;
  document.getElementById('brief-zone').textContent = data.zoneName;
  document.getElementById('brief-mission-title').textContent = meta.heading;
  document.getElementById('brief-desc').textContent = data.brief;
  document.getElementById('brief-tags').innerHTML = meta.tags
    .map(t => `<span class="brief-tag">${t}</span>`)
    .join('');

  briefProgressFill.style.width = '0%';
  briefingEl.classList.remove('hidden');
  briefingStartMs = performance.now();

  if (briefingRaf) cancelAnimationFrame(briefingRaf);
  const tick = (now) => {
    const elapsed = now - briefingStartMs;
    const pct = Math.min(100, (elapsed / BRIEFING_MS) * 100);
    briefProgressFill.style.width = `${pct}%`;
    if (elapsed >= BRIEFING_MS || engine.phase !== 'briefing') {
      closeBriefingOverlay(true);
      return;
    }
    briefingRaf = requestAnimationFrame(tick);
  };
  briefingRaf = requestAnimationFrame(tick);
}

briefingEl.addEventListener('click', () => {
  soundEngine.unlock();
  soundEngine.play('uiTap', 0.7);
  closeBriefingOverlay(true);
});

function renderMissionChecklist(h) {
  if (!currentMission) return;
  const obj = currentMission.objective || {};
  const key = `${currentMission.title}|${h.objectiveDone}|${h.freedHostages}|${h.discoveredCode || ''}|${h.bossHp}`;
  if (key === lastChecklistKey) return;
  lastChecklistKey = key;

  const items = currentMission.checklist || [];
  missionDrawerList.innerHTML = items.map((line, idx) => {
    let done = false;
    let suffix = '';
    if (idx === 0) {
      if (obj.type === 'hostageRescue') {
        done = (h.freedHostages || 0) >= (obj.targetRescues || 1);
        suffix = ` (${h.freedHostages || 0}/${obj.targetRescues || 1})`;
      } else if (obj.type === 'sabotage' && obj.miniGame === 'keypad') {
        done = Boolean(h.discoveredCode);
        if (h.discoveredCode) suffix = ` (PIN: ${h.discoveredCode})`;
      } else {
        done = Boolean(h.objectiveDone);
      }
    } else if (idx === 1 && obj.type === 'sabotage' && obj.miniGame === 'keypad') {
      done = Boolean(h.objectiveDone);
    }
    return `<li class="${done ? 'done' : ''}"><span class="mission-check-icon">${done ? '✓' : '○'}</span><span>${line}${suffix}</span></li>`;
  }).join('');
}

// MARK: - Interactive Sabotage Mini-Games (Wire-Cutting / 4-Digit Keypad / Alien Conduit)

const modalWire = document.getElementById('modal-minigame-wire');
const modalKeypad = document.getElementById('modal-minigame-keypad');
const modalConduit = document.getElementById('modal-minigame-conduit');
let miniGameInterval = null;

function closeAllMiniGames() {
  clearInterval(miniGameInterval);
  miniGameInterval = null;
  modalWire.classList.add('hidden');
  modalKeypad.classList.add('hidden');
  modalConduit.classList.add('hidden');
}

function finishMiniGame(success) {
  closeAllMiniGames();
  engine.missionCtrl.completeMiniGame(success);
}

function abortMiniGame() {
  closeAllMiniGames();
  if (engine.missionCtrl.activeMiniGame) {
    engine.missionCtrl.activeMiniGame.terminal.progress = 0;
    engine.missionCtrl.activeMiniGame = null;
  }
  engine.phase = 'playing';
  engine.pushHUD(true);
}

function openMiniGameModal(cfg) {
  closeAllMiniGames();
  if (cfg.type === 'keypad') {
    openKeypadMiniGame(cfg.passcode || '4829', cfg.discoveredCode);
  } else if (cfg.type === 'conduit') {
    openConduitMiniGame();
  } else {
    openWireMiniGame();
  }
}

// 1) Wire-Cutting Mini-Game
function openWireMiniGame() {
  const palette = [
    { id: 'cyan', label: 'CYAN', freq: '420Hz', color: '#38e8ff' },
    { id: 'amber', label: 'AMBER', freq: '680Hz', color: '#ffb703' },
    { id: 'crimson', label: 'CRIMSON', freq: '910Hz', color: '#ff425e' },
    { id: 'emerald', label: 'EMERALD', freq: '240Hz', color: '#4cf5a6' }
  ];
  const order = [...palette].sort(() => Math.random() - 0.5).slice(0, 3);
  const displayWires = [...palette].sort(() => Math.random() - 0.5);
  let stepIdx = 0;
  let timeLeft = 12.0;

  document.getElementById('mg-wire-order').textContent =
    `SNIP ORDER: ${order.map(w => `${w.label} (${w.freq})`).join(' → ')}`;
  const timerEl = document.getElementById('mg-wire-timer');
  timerEl.textContent = `${timeLeft.toFixed(1)}s`;

  const listEl = document.getElementById('mg-wire-list');
  listEl.innerHTML = '';
  displayWires.forEach(w => {
    const btn = document.createElement('button');
    btn.className = 'wire-btn';
    btn.innerHTML = `<span>${w.label}</span><span class="wire-line" style="background:${w.color};color:${w.color}"></span><span>${w.freq}</span>`;
    btn.addEventListener('click', () => {
      if (btn.classList.contains('cut')) return;
      soundEngine.play('wireSnip', 0.95);
      if (w.id === order[stepIdx].id) {
        btn.classList.add('cut');
        stepIdx += 1;
        if (stepIdx >= order.length) {
          finishMiniGame(true);
        }
      } else {
        finishMiniGame(false);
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

// 2) Environmental 4-Digit Keypad Mini-Game
function openKeypadMiniGame(expectedCode, discoveredCode) {
  let entered = '';
  const disp = document.getElementById('mg-keypad-display');
  const hint = document.getElementById('mg-keypad-hint');
  hint.textContent = discoveredCode ? `FOUND PIN: ${discoveredCode}` : 'FIND GLOWING PIN NOTE';
  hint.style.borderColor = discoveredCode ? 'rgba(76,245,166,0.65)' : 'rgba(255,183,3,0.65)';
  hint.style.color = discoveredCode ? '#4cf5a6' : '#ffd166';

  const updateDisp = () => {
    const padded = (entered + '____').slice(0, 4).split('').join(' ');
    disp.textContent = padded;
  };
  updateDisp();

  const grid = document.getElementById('mg-keypad-grid');
  grid.innerHTML = '';
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'ENTER'];
  keys.forEach(k => {
    const btn = document.createElement('button');
    btn.className = 'keypad-key' + (k === 'CLR' ? ' key-clr' : k === 'ENTER' ? ' key-ok' : '');
    btn.textContent = k;
    btn.addEventListener('click', () => {
      if (k === 'CLR') {
        entered = '';
        soundEngine.play('keypadBeep', 0.5);
        updateDisp();
        return;
      }
      if (k === 'ENTER') {
        if (entered === String(expectedCode)) {
          finishMiniGame(true);
        } else {
          soundEngine.play('keypadError', 0.9);
          finishMiniGame(false);
        }
        return;
      }
      if (entered.length < 4) {
        entered += k;
        soundEngine.play('keypadBeep', 0.75);
        updateDisp();
        if (entered.length === 4 && entered === String(expectedCode)) {
          setTimeout(() => finishMiniGame(true), 140);
        }
      }
    });
    grid.appendChild(btn);
  });

  modalKeypad.classList.remove('hidden');
}

// 3) Contract 5 Alien Energy Conduit Alignment Mini-Game
function openConduitMiniGame() {
  const angles = [
    (1 + Math.floor(Math.random() * 5)) * 60,
    (1 + Math.floor(Math.random() * 5)) * 60,
    (1 + Math.floor(Math.random() * 5)) * 60
  ];
  let timeLeft = 14.0;
  const timerEl = document.getElementById('mg-conduit-timer');
  timerEl.textContent = `${timeLeft.toFixed(1)}s`;

  const ringEls = [0, 1, 2].map(i => document.getElementById(`conduit-ring-${i}`));
  const renderRings = () => {
    ringEls.forEach((el, i) => {
      const aligned = (angles[i] % 360) === 0;
      el.style.transform = `rotate(${angles[i]}deg)`;
      el.classList.toggle('aligned', aligned);
    });
  };
  renderRings();

  ringEls.forEach((el, i) => {
    el.onclick = (e) => {
      e.stopPropagation();
      angles[i] = (angles[i] + 60) % 360;
      soundEngine.play('alienPing', 0.7);
      renderRings();
      if (angles.every(a => (a % 360) === 0)) {
        setTimeout(() => finishMiniGame(true), 180);
      }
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
  onBriefingComplete: () => closeBriefingOverlay(false),
  onMiniGameOpen: (cfg) => openMiniGameModal(cfg),
  onRecenterVisible: (show) => {
    document.getElementById('btn-recenter').classList.toggle('hidden', !show);
  },
  onHUD: (h) => renderHUD(h),
  onPerkOffer: (floorCleared, perks) => showPerkModal(floorCleared, perks),
  onLowHpOffer: () => openSupplyModal(),
  onPlayerDowned: (info) => openDownedModal(info),
  onRunFinished: (victory, reason, run, forfeited = false) => finishRun(victory, reason, run, forfeited)
});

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
    refreshLoadout();
  }
}

// MARK: - Main Menu (5 Strict Sequential Contracts + Grounded 3D Pedestal)

function refreshMenu() {
  const p = progression.profile;
  const lo = progression.loadout;
  const contract = progression.selectedContract;
  const unlocked = progression.isContractUnlocked(contract.number);

  document.getElementById('menu-level').textContent = `LV ${p.level}`;
  document.getElementById('menu-cash').textContent = `$${p.cash.toLocaleString()}`;

  const picker = document.getElementById('contract-picker');
  picker.classList.toggle('locked', !unlocked);

  document.getElementById('menu-contract-badge').textContent = `${contract.badge} · 5 FLOORS`;
  document.getElementById('menu-contract-badge').style.color = unlocked ? contract.accent : '#ff8ea0';
  document.getElementById('menu-contract-lock').classList.toggle('hidden', unlocked);
  document.getElementById('menu-contract-name').textContent = contract.name;
  document.getElementById('menu-contract-sub').textContent = unlocked
    ? `${contract.subtitle} · Boss: ${contract.bossName}`
    : `🔒 Defeat Contract ${contract.number - 1} Boss to unlock · ${contract.subtitle}`;

  document.getElementById('menu-tag-skin').textContent = lo.skin.name;
  document.getElementById('menu-tag-weapon').textContent = `${lo.weapon.icon} ${lo.weapon.name}`;
  document.getElementById('menu-tag-element').textContent = `${lo.element.icon} ${lo.element.skillName}`;
  document.getElementById('menu-tag-element').style.color = lo.element.color;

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

// MARK: - Strict Single-Slot Loadout (1 Skill, 1 Weapon, 1 Skin + Live Pedestal Preview)

let activeLoadoutTab = 'elements';
let pendingPurchase = null; // { category: 'elements'|'weapons'|'skins', item }

function getPreviewLoadout() {
  if (!pendingPurchase) return progression.loadout;
  const { category, item } = pendingPurchase;
  if (category === 'elements') return progression.getLoadout({ elementId: item.id });
  if (category === 'weapons') return progression.getLoadout({ weaponId: item.id });
  if (category === 'skins') return progression.getLoadout({ skinId: item.id });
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
  const catLabel = category === 'skins' ? 'SKIN' : category === 'weapons' ? 'WEAPON' : 'ACTIVE SKILL';
  const meetsLvl = progression.profile.level >= (item.reqLevel || 1);
  const canBuy = progression.canUnlock(category, item);

  badge.textContent = `👁 PREVIEWING ${item.name.toUpperCase()}`;
  badge.classList.remove('hidden');

  document.getElementById('pc-kicker').textContent = `PREVIEWING LOCKED ${catLabel}`;
  document.getElementById('pc-name').textContent = `${item.icon || '✨'} ${item.name}`;
  document.getElementById('pc-desc').textContent = item.subtitle || item.summary || '';

  const buyBtn = document.getElementById('btn-pc-buy');
  buyBtn.disabled = !canBuy;
  if (!meetsLvl) {
    buyBtn.textContent = `REQ LV ${item.reqLevel}`;
  } else if (!canBuy) {
    buyBtn.textContent = `NEED $${item.cost}`;
  } else {
    buyBtn.textContent = `UNLOCK $${item.cost}`;
  }

  bar.classList.remove('hidden');
}

function refreshLoadout() {
  const p = progression.profile;
  const eqLo = progression.loadout;
  const pvLo = getPreviewLoadout();

  document.getElementById('loadout-level').textContent = `LV ${p.level}`;
  document.getElementById('loadout-xp-fill').style.width = `${Math.round(progression.levelProgress * 100)}%`;
  document.getElementById('loadout-cash').textContent = `$${p.cash.toLocaleString()}`;

  document.getElementById('slot-skin').textContent = pvLo.skin.name;
  document.getElementById('slot-weapon').textContent = pvLo.weapon.name;
  document.getElementById('slot-element').textContent = `${pvLo.element.icon} ${pvLo.element.skillName}`;
  document.getElementById('slot-element').style.color = pvLo.element.color;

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
    btn.style.color = active ? '#0b0e16' : '';
  });

  const list = document.getElementById('loadout-list');
  list.innerHTML = '';

  const items = activeLoadoutTab === 'elements'
    ? Object.values(ELEMENTS)
    : activeLoadoutTab === 'weapons'
      ? Object.values(WEAPONS)
      : Object.values(SKINS);

  items.forEach(item => {
    const unlocked = progression.isUnlocked(activeLoadoutTab, item.id);
    const equipped = activeLoadoutTab === 'elements'
      ? p.equippedElement === item.id
      : activeLoadoutTab === 'weapons'
        ? p.equippedWeapon === item.id
        : p.equippedSkin === item.id;
    const isPreviewing = pendingPurchase && pendingPurchase.category === activeLoadoutTab && pendingPurchase.item.id === item.id;
    const accent = activeLoadoutTab === 'elements' ? item.color : (activeLoadoutTab === 'skins' ? item.swatchB : pvLo.element.color);

    const card = document.createElement('div');
    card.className = 'loadout-card' + (equipped ? ' equipped' : '') + (isPreviewing ? ' previewing' : '');
    if (equipped) card.style.borderColor = accent;

    let leadHTML = '';
    if (activeLoadoutTab === 'skins') {
      leadHTML = `<div class="skin-swatch" style="background:linear-gradient(135deg,${item.swatchA},${item.swatchB})"></div>`;
    } else {
      leadHTML = `<div class="item-icon" style="background:rgba(255,255,255,0.10)">${item.icon}</div>`;
    }

    let actionHTML = '';
    if (equipped) {
      actionHTML = `<span class="pill-action" style="background:${accent};color:#0b0e16">EQUIPPED</span>`;
    } else if (unlocked) {
      actionHTML = `<span class="pill-action pill-equip">EQUIP</span>`;
    } else if (isPreviewing) {
      actionHTML = `<span class="pill-action pill-buy">👁 VIEWING</span>`;
    } else {
      const req = (item.reqLevel || 1) > p.level ? `LV ${item.reqLevel} · ` : '';
      actionHTML = `<span class="pill-lock">${req}$${item.cost}<br>TAP PREVIEW</span>`;
    }

    const titleText = activeLoadoutTab === 'elements'
      ? `${item.name} · ${item.skillName}`
      : activeLoadoutTab === 'weapons'
        ? `${item.name} <span class="elem-lv-tag" style="color:${accent}">${item.badge}</span>`
        : item.name;
    const descText = item.summary || item.subtitle || '';
    const subText = activeLoadoutTab === 'elements' ? `✦ ${item.passive} · ${item.cooldown}s CD` : '';

    card.innerHTML = `
      ${leadHTML}
      <div class="card-info">
        <div class="card-title">${titleText}</div>
        <div class="card-desc">${descText}</div>
        ${subText ? `<div class="card-sub" style="color:${accent}">${subText}</div>` : ''}
      </div>
      <div class="card-actions-col">${actionHTML}</div>
    `;

    card.addEventListener('click', () => {
      soundEngine.unlock();
      if (unlocked) {
        pendingPurchase = null;
        progression.equip(activeLoadoutTab, item);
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
const btnLowSupply = document.getElementById('btn-low-supply');
const btnSkill = document.getElementById('btn-skill');
const skillIcon = document.getElementById('skill-icon');
const skillLabel = document.getElementById('skill-label');
const skillSub = document.getElementById('skill-sub');

function renderHUD(h) {
  hudFloor.textContent = h.floorHeader;
  hudCash.textContent = `$${h.cash.toLocaleString()}`;

  if (h.combo > 1.05) {
    hudCombo.textContent = `x${h.combo.toFixed(1)}`;
    hudCombo.classList.remove('hidden');
    hudComboBar.classList.remove('hidden');
    hudComboFill.style.width = `${Math.max(0, Math.min(100, h.comboRatio * 100))}%`;
  } else {
    hudCombo.classList.add('hidden');
    hudComboBar.classList.add('hidden');
  }

  hudGoalText.textContent = `GOAL: ${h.objectiveText}`;
  hudGoalBtn.classList.toggle('goal-ready', h.objectiveDone);
  renderMissionChecklist(h);

  // Health & Armor
  const hpPct = Math.max(0, Math.min(100, (h.hp / Math.max(1, h.maxHp)) * 100));
  hudHpFill.style.width = `${hpPct}%`;
  hudHpFill.classList.toggle('mid', hpPct <= 60 && hpPct > 35);
  hudHpFill.classList.toggle('low', hpPct <= 35);
  hudHpPill.classList.toggle('low', hpPct <= 40);
  hudHpText.textContent = `${Math.ceil(h.hp)}`;

  const hasArmor = h.armor > 0.5;
  hudArmorTrack.classList.toggle('hidden', !hasArmor);
  hudArmorBadge.classList.toggle('hidden', !hasArmor);
  if (hasArmor) {
    hudArmorFill.style.width = `${Math.min(100, (h.armor / Math.max(1, h.maxArmor)) * 100)}%`;
    hudArmorBadge.textContent = `🛡️${Math.ceil(h.armor)}`;
  }

  // Ghost Heist & Speed Extraction Badges
  hudGhostBadge.classList.toggle('hidden', !h.isGhostHeist);
  if (h.speedTimerRem > 0.01) {
    hudSpeedTimer.classList.remove('hidden');
    hudSpeedTimer.textContent = `⏱ ${h.speedTimerRem.toFixed(1)}s`;
    hudSpeedTimer.classList.toggle('urgent', h.speedTimerRem <= 12);
  } else {
    hudSpeedTimer.classList.add('hidden');
  }

  btnLowSupply.classList.toggle('hidden', !h.lowHpAvailable);

  // Red Alert & Body-Found Alert
  const redAlertOn = h.redAlertRem > 0.05;
  redAlertOverlay.classList.toggle('hidden', !redAlertOn);
  hudRedAlert.classList.toggle('hidden', !redAlertOn);
  if (redAlertOn) {
    hudRedAlertSec.textContent = `${h.redAlertRem.toFixed(1)}s`;
    hudRedAlertFill.style.width = `${Math.min(100, (h.redAlertRem / 11.5) * 100)}%`;
  }

  const bodyAlertOn = h.bodyAlertRem > 0.05;
  hudBodyAlert.classList.toggle('hidden', !bodyAlertOn);
  if (bodyAlertOn) {
    hudBodyAlertLabel.textContent = h.bodyAlertLabel || 'BODY ALERT';
    hudBodyAlertSec.textContent = `${h.bodyAlertRem.toFixed(1)}s`;
    hudBodyAlertFill.style.width = `${Math.min(100, (h.bodyAlertRem / Math.max(1, h.bodyAlertMax || 12)) * 100)}%`;
  }

  const dmgOpacity = h.damageFlashRem > 0.01 ? Math.min(0.85, h.damageFlashRem * 2.4) : 0;
  suspicionVignette.style.opacity = Math.max(dmgOpacity, h.suspicion > 0.12 ? Math.min(0.68, h.suspicion * 0.72) : 0);
  slowmoVignette.classList.toggle('hidden', !h.skillAiming);

  // Boss HP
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

  // Interaction Progress Bar
  if (h.isHacking) {
    hudHack.classList.remove('hidden');
    hudHackLabel.textContent = h.interactLabel || '💻 INTERACTING';
    const pct = Math.round(h.hackProgress * 100);
    hudHackPct.textContent = `${pct}%`;
    hudHackFill.style.width = `${pct}%`;
  } else {
    hudHack.classList.add('hidden');
  }

  // Hold-to-Aim Elemental Skill Button
  const ready = h.skillRem <= 0.05 && !h.isGhostHeist;
  btnSkill.style.borderColor = h.skillCancelled ? '#ff4757' : h.element.color;
  btnSkill.classList.toggle('aiming', h.skillAiming && !h.skillCancelled);
  btnSkill.classList.toggle('cancelled', h.skillAiming && h.skillCancelled);
  btnSkill.classList.toggle('ghost-disabled', h.isGhostHeist);
  btnSkill.disabled = !ready && !h.skillAiming;

  if (h.isGhostHeist) {
    skillIcon.textContent = '👻';
    skillLabel.textContent = 'LOCKED';
    skillSub.textContent = 'GHOST';
  } else if (h.skillAiming) {
    skillIcon.textContent = h.skillCancelled ? '✕' : h.element.icon;
    skillLabel.textContent = h.skillCancelled ? 'CANCEL' : 'RELEASE';
    skillSub.textContent = h.skillCancelled ? 'CENTER' : '0.3× AIM';
  } else if (h.skillRem > 0.05) {
    skillIcon.textContent = `${h.skillRem.toFixed(1)}`;
    skillLabel.textContent = h.element.shortLabel;
    skillSub.textContent = 'COOLING';
  } else {
    skillIcon.textContent = h.element.icon;
    skillLabel.textContent = h.element.shortLabel;
    skillSub.textContent = 'HOLD AIM';
  }

  // Bottom Status Readout
  if (h.skillAiming) {
    hudSubStatus.textContent = h.skillCancelled ? '✕ RELEASE TO CANCEL SKILL' : `🎯 0.3× SLOW-MO AIM · RELEASE TO CAST ${h.element.skillName.toUpperCase()}`;
    hudSubStatus.style.color = h.skillCancelled ? '#ff6b78' : h.element.color;
  } else if (h.lockerInside) {
    hudSubStatus.textContent = '🚪 SEALED INSIDE LOCKER · MOVE TO EXIT';
    hudSubStatus.style.color = '#4cf5a6';
  } else if (h.inBush) {
    hudSubStatus.textContent = '🌿 CONCEALED IN FOLIAGE';
    hudSubStatus.style.color = '#4cf5a6';
  } else if (h.lowGrav) {
    hudSubStatus.textContent = '🪐 LOW-G ZONE · SILENT STEPS · LONG DASH';
    hudSubStatus.style.color = '#c084fc';
  } else if (h.blackoutRem > 0.1) {
    hudSubStatus.textContent = `⚡ BLACKOUT ${h.blackoutRem.toFixed(1)}s`;
    hudSubStatus.style.color = '#ffe033';
  } else if (h.freedHostages > 0) {
    hudSubStatus.textContent = `🆘 ESCORTING ${h.freedHostages} IN FORMATION`;
    hudSubStatus.style.color = '#4cf5a6';
  } else {
    hudSubStatus.textContent = '';
  }
}

// MARK: - Modals (Pause, Field Supply, Downed Replay, Perks, Run Summary)

const modalPause = document.getElementById('modal-pause');
const modalSupply = document.getElementById('modal-supply');
const modalDowned = document.getElementById('modal-downed');
const modalPerk = document.getElementById('modal-perk');
const modalSummary = document.getElementById('modal-summary');

const BANDAGE_COST = 80;
const ARMOR_COST = 140;

function totalAvailableFunds() {
  return (progression.profile.cash || 0) + (engine.run?.cash || 0);
}

function spendAvailableFunds(cost) {
  if (totalAvailableFunds() < cost) return false;
  const fromRun = Math.min(engine.run?.cash || 0, cost);
  if (engine.run) engine.run.cash -= fromRun;
  const rem = cost - fromRun;
  if (rem > 0) {
    progression.profile.cash = Math.max(0, progression.profile.cash - rem);
    progression.save();
  }
  return true;
}

function refreshSupplyModal() {
  const funds = totalAvailableFunds();
  const hp = Math.ceil(engine.run?.hp || 0);
  const maxHp = engine.run?.maxHp || 100;
  const armor = Math.ceil(engine.run?.armor || 0);

  document.getElementById('supply-hp-val').textContent = `${hp}/${maxHp}`;
  document.getElementById('supply-funds-val').textContent = `$${funds.toLocaleString()}`;

  const btnBandage = document.getElementById('btn-buy-bandage');
  btnBandage.disabled = funds < BANDAGE_COST || hp >= maxHp;

  const btnArmor = document.getElementById('btn-buy-armor');
  btnArmor.disabled = funds < ARMOR_COST || armor >= (engine.run?.maxArmor || 50);
}

function openSupplyModal() {
  if (engine.phase !== 'playing' && engine.phase !== 'lowHpShop') return;
  engine.phase = 'lowHpShop';
  engine.setJoystick(0, 0, false);
  setMissionDrawerOpen(false);
  refreshSupplyModal();
  modalSupply.classList.remove('hidden');
}

document.getElementById('btn-low-supply').addEventListener('click', () => {
  soundEngine.unlock();
  soundEngine.play('uiTap', 0.8);
  openSupplyModal();
});
document.getElementById('btn-buy-bandage').addEventListener('click', () => {
  if (spendAvailableFunds(BANDAGE_COST)) {
    engine.applyBandage();
    refreshSupplyModal();
  }
});
document.getElementById('btn-buy-armor').addEventListener('click', () => {
  if (spendAvailableFunds(ARMOR_COST)) {
    engine.applyProtectiveGear();
    refreshSupplyModal();
  }
});
document.getElementById('btn-supply-resume').addEventListener('click', () => {
  soundEngine.play('uiTap', 0.8);
  modalSupply.classList.add('hidden');
  engine.resumeFromModal();
});

let lastDownedInfo = null;
function openDownedModal(info) {
  lastDownedInfo = info;
  setMissionDrawerOpen(false);
  closeAllMiniGames();
  const funds = totalAvailableFunds();
  const cost = info.replayCost;
  document.getElementById('downed-sub').textContent = `Health reached zero on Floor ${info.floorIndex} (${info.source}).`;
  document.getElementById('downed-funds').textContent = `$${funds.toLocaleString()}`;
  const btnReplay = document.getElementById('btn-replay-floor');
  btnReplay.textContent = funds >= cost ? `💰 REPLAY FLOOR ($${cost})` : `💰 NEED $${cost} TO REPLAY`;
  btnReplay.disabled = funds < cost;
  modalDowned.classList.remove('hidden');
}

document.getElementById('btn-replay-floor').addEventListener('click', () => {
  if (!lastDownedInfo) return;
  const cost = lastDownedInfo.replayCost;
  if (totalAvailableFunds() < cost) return;
  const fromRun = Math.min(engine.floorStartSnapshot?.cash || 0, cost);
  const fromBank = cost - fromRun;
  if (fromBank > 0) {
    progression.profile.cash = Math.max(0, progression.profile.cash - fromBank);
    progression.save();
  }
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
    btn.innerHTML = `
      <div class="perk-icon" style="background:${pk.tint}26">${pk.icon}</div>
      <div class="perk-text">
        <div class="perk-title">${pk.title}</div>
        <div class="perk-desc">${pk.desc}</div>
      </div>
    `;
    btn.addEventListener('click', () => {
      soundEngine.play('uiTap', 0.9);
      modalPerk.classList.add('hidden');
      engine.selectPerkAndAdvance(pk.id);
    });
    wrap.appendChild(btn);
  });
  modalPerk.classList.remove('hidden');
}

function finishRun(victory, reason, run, forfeited = false) {
  setMissionDrawerOpen(false);
  closeBriefingOverlay(false);
  closeAllMiniGames();
  modalSupply.classList.add('hidden');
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
  document.getElementById('sum-sub').textContent = victory
    ? `${engine.contract?.name || 'Contract'} cleared!`
    : (reason || 'Contract failed');

  const unlockEl = document.getElementById('sum-unlock-contract');
  if (res.newlyUnlockedContract) {
    unlockEl.textContent = `🔓 UNLOCKED ${res.newlyUnlockedContract.badge}: ${res.newlyUnlockedContract.name}!`;
    unlockEl.classList.remove('hidden');
  } else {
    unlockEl.classList.add('hidden');
  }

  const lvlEl = document.getElementById('sum-levelup');
  if (res.levelsGained > 0) {
    lvlEl.textContent = `★ LEVEL UP → LV ${res.newLevel}! (+$${res.levelsGained * 120} BONUS)`;
    lvlEl.classList.remove('hidden');
  } else {
    lvlEl.classList.add('hidden');
  }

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
  retryBtn.textContent = res.newlyUnlockedContract
    ? `▶ PLAY ${res.newlyUnlockedContract.name}`
    : (victory ? '▶ PLAY AGAIN' : '▶ RETRY CONTRACT');
  retryBtn.style.background = progression.loadout.element.color;
  modalSummary.classList.remove('hidden');
}

function startPlay() {
  const contract = progression.selectedContract;
  if (!progression.isContractUnlocked(contract.number)) {
    soundEngine.play('keypadError', 0.6);
    return;
  }
  soundEngine.unlock();
  soundEngine.play('uiTap', 0.9);
  modalPause.classList.add('hidden');
  modalSupply.classList.add('hidden');
  modalDowned.classList.add('hidden');
  modalPerk.classList.add('hidden');
  modalSummary.classList.add('hidden');
  closeAllMiniGames();
  setMissionDrawerOpen(false);
  setScreen('game');
  engine.startNewContract(progression.loadout, contract);
}

// MARK: - Button Listeners

document.getElementById('btn-sound').addEventListener('click', () => {
  soundEngine.unlock();
  progression.profile.soundEnabled = !progression.profile.soundEnabled;
  progression.save();
  soundEngine.enabled = progression.profile.soundEnabled;
  refreshMenu();
  soundEngine.play('uiTap', 0.7);
});

document.getElementById('btn-contract-prev').addEventListener('click', () => {
  soundEngine.unlock();
  progression.cycleContract(-1);
  soundEngine.play('uiTap', 0.75);
  refreshMenu();
});

document.getElementById('btn-contract-next').addEventListener('click', () => {
  soundEngine.unlock();
  progression.cycleContract(1);
  soundEngine.play('uiTap', 0.75);
  refreshMenu();
});

document.getElementById('btn-start').addEventListener('click', startPlay);
document.getElementById('btn-loadout').addEventListener('click', () => {
  soundEngine.unlock();
  soundEngine.play('uiTap', 0.8);
  setScreen('loadout');
});
document.getElementById('btn-loadout-back').addEventListener('click', () => {
  soundEngine.play('uiTap', 0.7);
  setScreen('menu');
});
document.getElementById('btn-deploy').addEventListener('click', () => {
  const playable = progression.playableContract;
  progression.selectContract(playable.number);
  startPlay();
});

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    activeLoadoutTab = btn.dataset.tab;
    pendingPurchase = null;
    soundEngine.play('uiTap', 0.6);
    refreshLoadout();
  });
});

document.getElementById('btn-pause').addEventListener('click', () => {
  if (engine.phase !== 'playing') return;
  engine.phase = 'paused';
  engine.setJoystick(0, 0, false);
  setMissionDrawerOpen(false);
  modalPause.classList.remove('hidden');
});
document.getElementById('btn-resume').addEventListener('click', () => {
  modalPause.classList.add('hidden');
  engine.resumeFromModal();
});
document.getElementById('btn-restart').addEventListener('click', startPlay);
document.getElementById('btn-abort').addEventListener('click', () => {
  modalPause.classList.add('hidden');
  engine.phase = 'idle';
  setScreen('menu');
});

hudGoalBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  soundEngine.unlock();
  soundEngine.play('uiTap', 0.7);
  setMissionDrawerOpen(!missionDrawerOpen);
});
document.getElementById('btn-mission-close').addEventListener('click', (e) => {
  e.stopPropagation();
  soundEngine.play('uiTap', 0.6);
  setMissionDrawerOpen(false);
});
document.getElementById('btn-recenter').addEventListener('click', () => {
  soundEngine.play('uiTap', 0.7);
  engine.cameraCtrl.recenter();
});

document.getElementById('btn-sum-retry').addEventListener('click', startPlay);
document.getElementById('btn-sum-loadout').addEventListener('click', () => {
  modalSummary.classList.add('hidden');
  engine.phase = 'idle';
  setScreen('loadout');
});
document.getElementById('btn-sum-menu').addEventListener('click', () => {
  modalSummary.classList.add('hidden');
  engine.phase = 'idle';
  setScreen('menu');
});

// MARK: - Hold-to-Aim Elemental Skill Button (Touch + Mouse)

let skillTouchId = null;
let skillOrigin = { x: 0, y: 0 };

btnSkill.addEventListener('touchstart', (e) => {
  if (engine.phase !== 'playing') return;
  e.preventDefault();
  e.stopPropagation();
  soundEngine.unlock();
  const t = e.changedTouches[0];
  if (!t) return;
  if (engine.beginSkillAim()) {
    skillTouchId = t.identifier;
    const rect = btnSkill.getBoundingClientRect();
    skillOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    engine.pushHUD(true);
  }
}, { passive: false });

btnSkill.addEventListener('touchmove', (e) => {
  if (skillTouchId === null) return;
  e.preventDefault();
  e.stopPropagation();
  const t = Array.from(e.changedTouches).find(x => x.identifier === skillTouchId);
  if (!t) return;
  const dx = t.clientX - skillOrigin.x;
  const dy = t.clientY - skillOrigin.y;
  const dist = Math.hypot(dx, dy);
  const nx = dist > 1 ? dx / dist : 0;
  const ny = dist > 1 ? -dy / dist : 0;
  engine.updateSkillAimVector(nx, ny, dist);
  engine.pushHUD(true);
}, { passive: false });

const endSkillTouch = (e) => {
  if (skillTouchId === null) return;
  const t = Array.from(e.changedTouches).find(x => x.identifier === skillTouchId);
  if (!t) return;
  e.preventDefault();
  e.stopPropagation();
  skillTouchId = null;
  engine.releaseSkillAim();
  engine.pushHUD(true);
};
btnSkill.addEventListener('touchend', endSkillTouch, { passive: false });
btnSkill.addEventListener('touchcancel', (e) => {
  if (skillTouchId === null) return;
  skillTouchId = null;
  engine.cancelSkillAim();
  engine.pushHUD(true);
}, { passive: false });

// Mouse Hold-to-Aim on the skill button for Desktop users
let skillMouseDown = false;
btnSkill.addEventListener('mousedown', (e) => {
  if (e.button !== 0 || engine.phase !== 'playing') return;
  e.preventDefault();
  e.stopPropagation();
  soundEngine.unlock();
  if (engine.beginSkillAim()) {
    skillMouseDown = true;
    const rect = btnSkill.getBoundingClientRect();
    skillOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    engine.pushHUD(true);
  }
});

// MARK: - Unrestricted 3D Camera + Floating Joystick Touch Controls

const gameCanvas = document.getElementById('game-canvas');
const joyBase = document.getElementById('joy-base');
const joyKnob = document.getElementById('joy-knob');
const JOY_MAX_R = 54;

let joyTouchId = null;
let joyOrigin = { x: 0, y: 0 };
let camTouches = new Map();
let twoFingerPrev = null;
let oneFingerPanId = null;
let oneFingerLast = { x: 0, y: 0 };

function resetJoystickVisual() {
  joyBase.classList.remove('active');
  joyBase.style.left = '50%';
  joyBase.style.top = '';
  joyBase.style.bottom = 'calc(var(--safe-bottom) + 46px)';
  joyBase.style.transform = 'translateX(-50%)';
  joyKnob.style.transform = 'translate(-50%, -50%)';
}

function updateJoystickVisual(cx, cy, dx, dy) {
  joyBase.classList.add('active');
  joyBase.style.left = `${cx}px`;
  joyBase.style.top = `${cy}px`;
  joyBase.style.bottom = 'auto';
  joyBase.style.transform = 'translate(-50%, -50%)';
  joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
}

function twoFingerMetrics() {
  const pts = Array.from(camTouches.values());
  if (pts.length < 2) return null;
  const a = pts[0], b = pts[1];
  const dx = b.x - a.x, dy = b.y - a.y;
  return {
    dist: Math.max(12, Math.hypot(dx, dy)),
    angle: Math.atan2(dy, dx),
    midX: (a.x + b.x) / 2,
    midY: (a.y + b.y) / 2
  };
}

gameCanvas.addEventListener('touchstart', (e) => {
  if (currentScreen !== 'game' || engine.phase !== 'playing') return;
  e.preventDefault();
  soundEngine.unlock();
  const h = window.innerHeight;

  for (const t of Array.from(e.changedTouches)) {
    const inBottomHalf = t.clientY > h * 0.52;
    if (joyTouchId === null && camTouches.size === 0 && oneFingerPanId === null && inBottomHalf) {
      joyTouchId = t.identifier;
      joyOrigin = { x: t.clientX, y: t.clientY };
      updateJoystickVisual(t.clientX, t.clientY, 0, 0);
      engine.setJoystick(0, 0, true);
    } else {
      camTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
      if (camTouches.size === 1) {
        oneFingerPanId = t.identifier;
        oneFingerLast = { x: t.clientX, y: t.clientY };
        engine.cameraCtrl.isPanning = true;
      } else if (camTouches.size >= 2) {
        oneFingerPanId = null;
        twoFingerPrev = twoFingerMetrics();
        engine.cameraCtrl.isPanning = true;
      }
    }
  }
}, { passive: false });

gameCanvas.addEventListener('touchmove', (e) => {
  if (currentScreen !== 'game' || engine.phase !== 'playing') return;
  e.preventDefault();

  for (const t of Array.from(e.changedTouches)) {
    if (t.identifier === joyTouchId) {
      let dx = t.clientX - joyOrigin.x;
      let dy = t.clientY - joyOrigin.y;
      const dist = Math.hypot(dx, dy);
      if (dist > JOY_MAX_R) {
        dx = (dx / dist) * JOY_MAX_R;
        dy = (dy / dist) * JOY_MAX_R;
      }
      updateJoystickVisual(joyOrigin.x, joyOrigin.y, dx, dy);
      engine.setJoystick(dx / JOY_MAX_R, -dy / JOY_MAX_R, true);
    } else if (camTouches.has(t.identifier)) {
      camTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
      if (camTouches.size === 1 && t.identifier === oneFingerPanId) {
        const pdx = t.clientX - oneFingerLast.x;
        const pdy = t.clientY - oneFingerLast.y;
        oneFingerLast = { x: t.clientX, y: t.clientY };
        engine.cameraCtrl.applyFreePanDelta(pdx, pdy);
      }
    }
  }

  // Simultaneous Two-Finger Free Pan + Pinch Zoom + 360° Twist Orbit!
  if (camTouches.size >= 2) {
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
  }
}, { passive: false });

function handleTouchEnd(e) {
  for (const t of Array.from(e.changedTouches)) {
    if (t.identifier === joyTouchId) {
      joyTouchId = null;
      resetJoystickVisual();
      engine.setJoystick(0, 0, false);
    }
    if (camTouches.has(t.identifier)) {
      camTouches.delete(t.identifier);
      if (t.identifier === oneFingerPanId) oneFingerPanId = null;
    }
  }
  if (camTouches.size < 2) twoFingerPrev = null;
  if (camTouches.size === 0) engine.cameraCtrl.isPanning = false;
}
gameCanvas.addEventListener('touchend', handleTouchEnd, { passive: false });
gameCanvas.addEventListener('touchcancel', handleTouchEnd, { passive: false });

// MARK: - Desktop Controls (WASD + Shift Crouch + Hold Space/F Slow-Mo Aim + Right-Drag Orbit + Middle/Alt-Drag Free Pan + Wheel Zoom)

const keys = new Set();
let keyAiming = false;
let lastMouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

function syncKeyboardMove() {
  if (currentScreen !== 'game' || engine.phase !== 'playing' || joyTouchId !== null) return;
  let dx = 0, dy = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) dy += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) dy -= 1;
  const held = dx !== 0 || dy !== 0;
  if (held) {
    const l = Math.hypot(dx, dy);
    dx /= l; dy /= l;
  }
  engine.setCrouch(keys.has('ShiftLeft') || keys.has('ShiftRight'));
  engine.setJoystick(dx, dy, held);
}

window.addEventListener('keydown', (e) => {
  if (currentScreen !== 'game') return;

  if (engine.phase === 'briefing' && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) {
    e.preventDefault();
    closeBriefingOverlay(true);
    return;
  }
  if (engine.phase === 'miniGame' && e.code === 'Escape') {
    e.preventDefault();
    abortMiniGame();
    return;
  }
  if (e.code === 'Escape' && engine.phase === 'playing') {
    if (engine.skillAim.active) {
      keyAiming = false;
      skillMouseDown = false;
      engine.cancelSkillAim();
      engine.pushHUD(true);
      return;
    }
    engine.phase = 'paused';
    engine.setJoystick(0, 0, false);
    modalPause.classList.remove('hidden');
    return;
  }

  if (engine.phase !== 'playing') return;

  if ((e.code === 'Space' || e.code === 'KeyF') && !e.repeat && !keyAiming) {
    e.preventDefault();
    soundEngine.unlock();
    if (engine.beginSkillAim()) {
      keyAiming = true;
      const dx = lastMouse.x - window.innerWidth / 2;
      const dy = lastMouse.y - window.innerHeight / 2;
      const dist = Math.hypot(dx, dy);
      if (dist > 18) engine.updateSkillAimVector(dx / dist, -dy / dist, dist);
      engine.pushHUD(true);
    }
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
    keyAiming = false;
    engine.releaseSkillAim();
    engine.pushHUD(true);
  }
  keys.delete(e.code);
  syncKeyboardMove();
});

// Desktop Mouse: Right-Drag 360° Orbit, Middle-Drag or Alt+Left-Drag Free Pan, Wheel Zoom, Skill Mouse Aim
let mouseMode = null; // 'orbit' | 'pan' | null
let mouseLast = { x: 0, y: 0 };

gameCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
gameCanvas.addEventListener('mousedown', (e) => {
  if (currentScreen !== 'game' || engine.phase !== 'playing') return;
  soundEngine.unlock();
  if (e.button === 2) {
    mouseMode = 'orbit';
  } else if (e.button === 1 || (e.button === 0 && e.altKey)) {
    mouseMode = 'pan';
    engine.cameraCtrl.isPanning = true;
  }
  mouseLast = { x: e.clientX, y: e.clientY };
});

window.addEventListener('mousemove', (e) => {
  lastMouse = { x: e.clientX, y: e.clientY };
  if (currentScreen !== 'game' || engine.phase !== 'playing') return;

  if (skillMouseDown) {
    const dx = e.clientX - skillOrigin.x;
    const dy = e.clientY - skillOrigin.y;
    const dist = Math.hypot(dx, dy);
    engine.updateSkillAimVector(dist > 1 ? dx / dist : 0, dist > 1 ? -dy / dist : 0, dist);
    engine.pushHUD(true);
    return;
  }
  if (keyAiming && engine.skillAim.active) {
    const dx = e.clientX - window.innerWidth / 2;
    const dy = e.clientY - window.innerHeight / 2;
    const dist = Math.hypot(dx, dy);
    engine.updateSkillAimVector(dist > 1 ? dx / dist : 0, dist > 1 ? -dy / dist : 0, Math.max(24, dist));
    engine.pushHUD(true);
    return;
  }
  if (mouseMode === 'orbit') {
    engine.cameraCtrl.applyOrbitDelta((e.clientX - mouseLast.x) * -0.0085);
    mouseLast = { x: e.clientX, y: e.clientY };
  } else if (mouseMode === 'pan') {
    engine.cameraCtrl.applyFreePanDelta(e.clientX - mouseLast.x, e.clientY - mouseLast.y);
    mouseLast = { x: e.clientX, y: e.clientY };
  }
});

window.addEventListener('mouseup', () => {
  if (skillMouseDown) {
    skillMouseDown = false;
    engine.releaseSkillAim();
    engine.pushHUD(true);
  }
  if (mouseMode) {
    mouseMode = null;
    engine.cameraCtrl.isPanning = false;
  }
});

gameCanvas.addEventListener('wheel', (e) => {
  if (currentScreen !== 'game' || engine.phase !== 'playing') return;
  e.preventDefault();
  engine.cameraCtrl.applyZoomRatio(e.deltaY > 0 ? 0.90 : 1.11);
}, { passive: false });

// Register PWA Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

// Initial Boot
setScreen('menu');
