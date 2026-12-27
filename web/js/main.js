import {
  ELEMENTS,
  WEAPONS,
  SKINS,
  MAX_ELEMENT_LEVEL,
  elementUpgradeCost,
  getElementStats,
  ProgressionStore
} from './gameData.js';
import { soundEngine } from './soundEngine.js';
import { GameEngine, NinjaPreviewRenderer } from './gameEngine.js';

const progression = new ProgressionStore();
soundEngine.enabled = progression.profile.soundEnabled;

// DOM References
const screens = {
  menu: document.getElementById('screen-menu'),
  loadout: document.getElementById('screen-loadout'),
  game: document.getElementById('screen-game')
};

const menuPreview = new NinjaPreviewRenderer(document.getElementById('menu-preview-canvas'));
const loadoutPreview = new NinjaPreviewRenderer(document.getElementById('loadout-preview-canvas'));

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

function setMissionBrief(data) {
  currentMission = data;
  lastChecklistKey = '';
  missionDrawerTitle.textContent = data.title;
  missionDrawerText.textContent = data.brief;
  // Pulse the always-pinned top-right goal badge so the player notices it's clickable!
  hudGoalBtn.classList.remove('pulse');
  void hudGoalBtn.offsetWidth;
  hudGoalBtn.classList.add('pulse');
  renderMissionChecklist({ kos: 0, hacks: 0, objectiveDone: false, bossHp: data.objective?.type === 'boss' ? 4 : 0 });
}

function renderMissionChecklist(h) {
  if (!currentMission) return;
  const obj = currentMission.objective || {};
  const key = `${currentMission.title}|${h.kos}|${h.hacks}|${h.objectiveDone}|${h.bossHp}`;
  if (key === lastChecklistKey) return;
  lastChecklistKey = key;

  const items = currentMission.checklist || [];
  missionDrawerList.innerHTML = items.map((line, idx) => {
    let done = false;
    let suffix = '';
    if (idx === 0) {
      if (obj.type === 'elimination' || obj.type === 'hybrid') {
        done = (h.kos || 0) >= (obj.targetKOs || 1);
        suffix = ` (${Math.min(h.kos || 0, obj.targetKOs)}/${obj.targetKOs})`;
      } else if (obj.type === 'dataHeist') {
        done = (h.hacks || 0) >= (obj.targetHacks || 1);
        suffix = ` (${Math.min(h.hacks || 0, obj.targetHacks)}/${obj.targetHacks})`;
      } else if (obj.type === 'boss') {
        done = h.objectiveDone;
      }
    } else if (idx === 1 && obj.type === 'hybrid') {
      done = (h.hacks || 0) >= (obj.targetHacks || 1);
      suffix = ` (${Math.min(h.hacks || 0, obj.targetHacks)}/${obj.targetHacks})`;
    }
    const icon = done ? '✓' : '○';
    return `<li class="${done ? 'done' : ''}"><span class="mission-check-icon">${icon}</span><span>${line}${suffix}</span></li>`;
  }).join('');
}

function showBanner(text, ms = 1900) {
  hudBanner.textContent = text;
  hudBanner.classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => hudBanner.classList.add('hidden'), ms);
}

const engine = new GameEngine(document.getElementById('game-canvas'), {
  onBanner: (txt) => showBanner(txt),
  onMissionBrief: (data) => setMissionBrief(data),
  onRecenterVisible: (show) => {
    document.getElementById('btn-recenter').classList.toggle('hidden', !show);
  },
  onHUD: (h) => renderHUD(h),
  onPerkOffer: (floorCleared, perks) => showPerkModal(floorCleared, perks),
  onRunFinished: (victory, reason, run) => finishRun(victory, reason, run)
});

// MARK: - Screen Routing

let currentScreen = 'menu';
function setScreen(name) {
  currentScreen = name;
  Object.entries(screens).forEach(([k, el]) => el.classList.toggle('hidden', k !== name));
  menuPreview.active = (name === 'menu');
  loadoutPreview.active = (name === 'loadout');
  if (name === 'menu') refreshMenu();
  if (name === 'loadout') refreshLoadout();
}

// MARK: - Main Menu Rendering

function refreshMenu() {
  const p = progression.profile;
  const lo = progression.loadout;
  document.getElementById('menu-level').textContent = `LV ${p.level}`;
  document.getElementById('menu-cash').textContent = `$${p.cash.toLocaleString()}`;
  document.getElementById('menu-tag-skin').textContent = lo.skin.name;
  document.getElementById('menu-tag-weapon').textContent = lo.weapon.name;
  document.getElementById('menu-tag-skill').textContent = `${lo.element.skillName} Lv.${lo.elementLevel}`;
  document.getElementById('menu-tag-skill').style.color = lo.element.color;
  document.getElementById('menu-subtitle').style.color = lo.element.color;
  document.getElementById('btn-start').style.background = lo.element.color;
  document.getElementById('stat-contracts').textContent = p.totalContractsCleared;
  document.getElementById('stat-kos').textContent = p.totalKOs;
  document.getElementById('stat-ghosts').textContent = p.ghostFloorsCleared;
  document.getElementById('btn-sound').textContent = p.soundEnabled ? '🔊' : '🔇';
  menuPreview.setLoadout(lo);
}

// MARK: - Loadout Rendering (Strict 1 Skin / 1 Weapon / 1 Element + Lv 1-5 Skill Upgrades!)

let activeLoadoutTab = 'elements';
function refreshLoadout() {
  const p = progression.profile;
  const lo = progression.loadout;
  document.getElementById('loadout-level').textContent = `LV ${p.level}`;
  document.getElementById('loadout-xp-fill').style.width = `${Math.round(progression.levelProgress * 100)}%`;
  document.getElementById('loadout-cash').textContent = `$${p.cash.toLocaleString()}`;
  document.getElementById('slot-skin').textContent = lo.skin.name;
  document.getElementById('slot-weapon').textContent = lo.weapon.name;
  document.getElementById('slot-skill').textContent = `${lo.element.skillName} Lv.${lo.elementLevel}`;
  document.getElementById('slot-skill').style.color = lo.element.color;
  document.getElementById('btn-deploy').style.background = lo.element.color;
  loadoutPreview.setLoadout(lo);

  document.querySelectorAll('.tab-btn').forEach(btn => {
    const active = btn.dataset.tab === activeLoadoutTab;
    btn.classList.toggle('active', active);
    btn.style.background = active ? lo.element.color : '';
    btn.style.color = active ? '#0b0e16' : '';
  });

  const list = document.getElementById('loadout-list');
  list.innerHTML = '';

  const items = activeLoadoutTab === 'elements' ? Object.values(ELEMENTS)
    : activeLoadoutTab === 'weapons' ? Object.values(WEAPONS)
    : Object.values(SKINS);

  const equippedId = activeLoadoutTab === 'elements' ? p.equippedElement
    : activeLoadoutTab === 'weapons' ? p.equippedWeapon
    : p.equippedSkin;

  for (const item of items) {
    const unlocked = progression.isUnlocked(activeLoadoutTab, item.id);
    const equipped = equippedId === item.id;
    const canBuy = progression.canUnlock(activeLoadoutTab, item);
    const accent = activeLoadoutTab === 'elements' ? item.color
      : activeLoadoutTab === 'skins' ? item.swatchB
      : lo.element.color;

    const card = document.createElement('div');
    card.className = `loadout-card ${equipped ? 'equipped' : ''}`;
    if (equipped) card.style.borderColor = accent;

    const leftVisual = activeLoadoutTab === 'skins'
      ? `<div class="skin-swatch" style="background:linear-gradient(135deg,${item.swatchA} 52%,${item.swatchB} 52%)"></div>`
      : `<div class="item-icon" style="background:${accent}26;color:${accent}">${item.icon}</div>`;

    let title = item.name;
    let desc = item.subtitle || item.summary || '';
    let sub = '';
    let upgradeHTML = '';

    if (activeLoadoutTab === 'elements') {
      const eLv = progression.getElementLevel(item.id);
      const eStats = getElementStats(item.id, eLv);
      title = `${item.name} · ${item.skillName} ${unlocked ? `<span class="elem-lv-tag" style="color:${accent}">LV ${eLv}/${MAX_ELEMENT_LEVEL}</span>` : ''}`;
      desc = `${item.active} (${item.lookTag})`;
      sub = `${eStats.summary} · ${item.passive}`;

      if (unlocked) {
        if (eLv < MAX_ELEMENT_LEVEL) {
          const upCost = elementUpgradeCost(eLv);
          const canUp = progression.canUpgradeElement(item.id);
          upgradeHTML = `<button class="btn-upgrade ${canUp ? 'ready' : ''}" data-upgrade="${item.id}">⬆ UPGRADE $${upCost}</button>`;
        } else {
          upgradeHTML = `<span class="pill-max">★ MAX LV</span>`;
        }
      }
    } else if (activeLoadoutTab === 'weapons') {
      sub = item.badge;
    }

    let actionHTML = '';
    if (equipped) {
      actionHTML = `<span class="pill-action" style="background:${accent};color:#0b0e16">EQUIPPED</span>`;
    } else if (unlocked) {
      actionHTML = `<span class="pill-action pill-equip">EQUIP</span>`;
    } else if (canBuy) {
      actionHTML = `<span class="pill-action pill-buy">UNLOCK $${item.cost}</span>`;
    } else {
      actionHTML = `<span class="pill-lock">LV ${item.reqLevel}<br>$${item.cost}</span>`;
    }

    card.innerHTML = `
      ${leftVisual}
      <div class="card-info">
        <div class="card-title">${title}</div>
        <div class="card-desc">${desc}</div>
        ${sub ? `<div class="card-sub" style="color:${accent}">${sub}</div>` : ''}
      </div>
      <div class="card-actions-col">
        ${actionHTML}
        ${upgradeHTML}
      </div>
    `;

    card.addEventListener('click', (e) => {
      const upBtn = e.target.closest('[data-upgrade]');
      soundEngine.unlock();
      if (upBtn) {
        e.stopPropagation();
        if (progression.upgradeElement(upBtn.dataset.upgrade)) {
          soundEngine.play('levelUp');
          refreshLoadout();
        } else {
          soundEngine.play('shieldBlock', 0.45);
        }
        return;
      }
      const res = progression.unlockOrEquip(activeLoadoutTab, item);
      if (res.ok) {
        soundEngine.play(res.purchased ? 'levelUp' : 'uiTap');
        refreshLoadout();
      } else {
        soundEngine.play('shieldBlock', 0.45);
      }
    });
    list.appendChild(card);
  }
}

// MARK: - Live HUD Rendering

function renderHUD(h) {
  document.getElementById('hud-floor').textContent = h.floorHeader;
  document.getElementById('hud-cash').textContent = `$${h.cash.toLocaleString()}`;
  const comboEl = document.getElementById('hud-combo');
  if (h.combo > 1.05) {
    comboEl.textContent = `x${h.combo.toFixed(1)}`;
    comboEl.classList.remove('hidden');
  } else {
    comboEl.classList.add('hidden');
  }
  const comboBar = document.getElementById('hud-combo-bar');
  comboBar.classList.toggle('hidden', h.comboRatio <= 0.02);
  document.getElementById('hud-combo-fill').style.width = `${Math.max(0, Math.min(100, h.comboRatio * 100))}%`;

  hudGoalText.textContent = h.objectiveText;
  hudGoalBtn.classList.toggle('goal-ready', h.objectiveDone);
  renderMissionChecklist(h);

  // Boss HP
  const bossWrap = document.getElementById('hud-boss');
  if (h.bossMaxHp > 0 && h.bossHp > 0) {
    bossWrap.classList.remove('hidden');
    const pips = document.getElementById('boss-pips');
    let html = '';
    for (let i = 0; i < h.bossMaxHp; i++) {
      html += `<span class="boss-pip ${i < h.bossHp ? 'filled' : ''}"></span>`;
    }
    pips.innerHTML = html;
  } else {
    bossWrap.classList.add('hidden');
  }

  // Hack Progress
  const hackEl = document.getElementById('hud-hack');
  if (h.isHacking) {
    hackEl.classList.remove('hidden');
    document.getElementById('hack-pct').textContent = `${Math.round(h.hackProgress * 100)}%`;
    document.getElementById('hack-fill').style.width = `${Math.round(h.hackProgress * 100)}%`;
  } else {
    hackEl.classList.add('hidden');
  }

  // Status sub-line
  const subStatus = document.getElementById('hud-sub-status');
  if (h.blackoutRem > 0.05) {
    subStatus.textContent = `⚡ BLACKOUT ${h.blackoutRem.toFixed(1)}s`;
    subStatus.style.color = '#ffd64d';
  } else if (h.invisRem > 0.05) {
    subStatus.textContent = `💧 MIST VEIL ${h.invisRem.toFixed(1)}s`;
    subStatus.style.color = '#00f0ff';
  } else if (h.inHideLocker) {
    subStatus.textContent = '🗄️ HIDDEN IN LOCKER';
    subStatus.style.color = '#4cf5a6';
  } else if (h.highAlertActive) {
    subStatus.textContent = '⚠ GUARDS ON HIGH ALERT';
    subStatus.style.color = '#ff7847';
  } else {
    subStatus.textContent = '';
  }

  // Single Equipped Active Skill Button
  const btn = document.getElementById('btn-skill');
  const ready = h.skillRem <= 0.01;
  btn.disabled = !ready;
  btn.style.borderColor = ready ? h.element.color : 'rgba(255,255,255,0.22)';
  btn.style.boxShadow = ready ? `0 0 18px ${h.element.color}66` : 'none';
  document.getElementById('skill-icon').textContent = ready ? h.element.icon : h.skillRem.toFixed(1);
  document.getElementById('skill-icon').style.fontSize = ready ? '24px' : '16px';
  document.getElementById('skill-label').textContent = `${h.element.shortLabel} L${h.elementLevel}`;

  // Suspicion Vignette
  const vig = document.getElementById('suspicion-vignette');
  vig.style.opacity = h.suspicion > 0.15 ? String(Math.min(0.85, h.suspicion * 0.85)) : '0';
}

// MARK: - Perk Modal & Run Summary

function showPerkModal(floorCleared, perks) {
  document.getElementById('perk-header').textContent = `FLOOR ${floorCleared} CLEARED`;
  const container = document.getElementById('perk-cards');
  container.innerHTML = '';
  for (const pk of perks) {
    const btn = document.createElement('button');
    btn.className = 'perk-card';
    btn.style.borderColor = `${pk.tint}88`;
    btn.innerHTML = `
      <div class="perk-icon" style="background:${pk.tint}26">${pk.icon}</div>
      <div class="perk-body">
        <div class="perk-title">${pk.title}</div>
        <div class="perk-desc">${pk.desc}</div>
      </div>
    `;
    btn.addEventListener('click', () => {
      soundEngine.play('uiTap');
      document.getElementById('modal-perk').classList.add('hidden');
      engine.selectPerkAndAdvance(pk.id);
    });
    container.appendChild(btn);
  }
  document.getElementById('modal-perk').classList.remove('hidden');
}

function finishRun(victory, reason, run) {
  const finalCash = victory ? run.cash + 350 : run.cash;
  const finalXP = victory ? run.xp + 140 : Math.max(20, run.xp);
  const { levelsGained, newLevel } = progression.recordRun({
    victory,
    cashEarned: finalCash,
    xpEarned: finalXP,
    kos: run.kos,
    hacks: run.hacks,
    ghostFloors: run.ghostFloors,
    maxCombo: run.maxCombo
  });
  if (levelsGained > 0) soundEngine.play('levelUp');

  document.getElementById('sum-icon').textContent = victory ? '🏆' : '⚠️';
  document.getElementById('sum-title').textContent = victory ? 'CONTRACT COMPLETE' : 'COMPROMISED';
  document.getElementById('sum-sub').textContent = reason || 'All 5 architectural floors infiltrated';

  const lvlBanner = document.getElementById('sum-levelup');
  if (levelsGained > 0) {
    lvlBanner.textContent = `LEVEL UP! NOW LV ${newLevel} (+$${levelsGained * 100} BONUS)`;
    lvlBanner.classList.remove('hidden');
  } else {
    lvlBanner.classList.add('hidden');
  }

  document.getElementById('sum-cash').textContent = `+$${finalCash}`;
  document.getElementById('sum-xp').textContent = `+${finalXP} XP`;
  document.getElementById('sum-floors').textContent = `${run.floorsCleared}/${run.totalFloors}`;
  document.getElementById('sum-kos').textContent = run.kos;
  document.getElementById('sum-hacks').textContent = run.hacks;
  document.getElementById('sum-ghosts').textContent = run.ghostFloors;
  document.getElementById('sum-combo').textContent = `x${run.maxCombo.toFixed(1)}`;
  document.getElementById('sum-lvl-label').textContent = `AGENT LEVEL ${progression.profile.level}`;
  document.getElementById('sum-xp-text').textContent = `${progression.profile.xp} / ${progression.xpRequired()} XP`;
  document.getElementById('sum-xp-fill').style.width = `${Math.round(progression.levelProgress * 100)}%`;
  document.getElementById('btn-sum-retry').textContent = victory ? 'NEXT CONTRACT' : 'RETRY CONTRACT';
  document.getElementById('btn-sum-retry').style.background = progression.loadout.element.color;
  document.getElementById('modal-summary').classList.remove('hidden');
}

// MARK: - Touch Isolation: Floating Joystick + Simultaneous 2-Finger Orbit/Pinch + Top-Half Scout Pan

const gameCanvas = document.getElementById('game-canvas');
const joyBase = document.getElementById('joy-base');
const joyKnob = document.getElementById('joy-knob');
const joyHint = document.getElementById('joy-hint');
const MAX_JOY_R = 54;

let joyTouchId = null;
let joyOrigin = { x: 0, y: 0 };
let joyCommitted = false;

let panTouchId = null;
let panLastY = 0;

let pinchActive = false;
let prevPinchDist = 0;
let prevPinchAngle = 0;

function resetJoystickVisual() {
  joyBase.style.left = '50%';
  joyBase.style.top = '';
  joyBase.style.bottom = '46px';
  joyBase.style.transform = 'translateX(-50%)';
  joyBase.classList.remove('active');
  joyKnob.style.transform = 'translate(-50%, -50%)';
  joyHint.style.opacity = '0.62';
}

function updateJoystickVisual(ox, oy, kx, ky) {
  joyBase.style.bottom = 'auto';
  joyBase.style.left = `${ox}px`;
  joyBase.style.top = `${oy}px`;
  joyBase.style.transform = 'translate(-50%, -50%)';
  joyBase.classList.add('active');
  joyKnob.style.transform = `translate(calc(-50% + ${kx - ox}px), calc(-50% + ${ky - oy}px))`;
  joyHint.style.opacity = '0.22';
}

function cancelJoystick() {
  joyTouchId = null;
  joyCommitted = false;
  engine.setJoystick(0, 0, false);
  resetJoystickVisual();
}

gameCanvas.addEventListener('touchstart', (e) => {
  if (engine.phase !== 'playing') return;
  e.preventDefault();
  soundEngine.unlock();

  const touches = Array.from(e.touches);
  // Two-finger simultaneous pinch + 360° twist orbit
  if (touches.length >= 2) {
    if (joyTouchId !== null && !joyCommitted) cancelJoystick();
    if (joyTouchId === null) {
      panTouchId = null;
      engine.cameraCtrl.isPanning = false;
      pinchActive = true;
      const [a, b] = touches;
      prevPinchDist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
      prevPinchAngle = Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX);
    }
    return;
  }

  // Single touch
  const t = e.changedTouches[0];
  if (!t) return;
  const inBottomHalf = t.clientY >= window.innerHeight * 0.50;
  if (inBottomHalf && joyTouchId === null && !pinchActive) {
    joyTouchId = t.identifier;
    joyOrigin = { x: t.clientX, y: t.clientY };
    joyCommitted = false;
    updateJoystickVisual(t.clientX, t.clientY, t.clientX, t.clientY);
  } else if (!inBottomHalf && panTouchId === null && joyTouchId === null && !pinchActive) {
    panTouchId = t.identifier;
    panLastY = t.clientY;
    engine.cameraCtrl.isPanning = true;
  }
}, { passive: false });

gameCanvas.addEventListener('touchmove', (e) => {
  if (engine.phase !== 'playing') return;
  e.preventDefault();

  const touches = Array.from(e.touches);
  if (pinchActive && touches.length >= 2 && !joyCommitted) {
    const [a, b] = touches;
    const dist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
    const angle = Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX);
    if (prevPinchDist > 5) engine.cameraCtrl.applyZoomRatio(dist / prevPinchDist);
    let dAngle = angle - prevPinchAngle;
    while (dAngle > Math.PI) dAngle -= Math.PI * 2;
    while (dAngle < -Math.PI) dAngle += Math.PI * 2;
    engine.cameraCtrl.applyOrbitDelta(dAngle);
    prevPinchDist = dist;
    prevPinchAngle = angle;
    return;
  }

  for (const t of e.changedTouches) {
    if (t.identifier === joyTouchId) {
      const dx = t.clientX - joyOrigin.x;
      const dy = t.clientY - joyOrigin.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= 10) joyCommitted = true;
      const clamped = Math.min(dist, MAX_JOY_R);
      const nx = dist > 0.01 ? (dx / dist) * (clamped / MAX_JOY_R) : 0;
      const ny = dist > 0.01 ? -(dy / dist) * (clamped / MAX_JOY_R) : 0;
      const kx = joyOrigin.x + (dist > 0.01 ? (dx / dist) * clamped : 0);
      const ky = joyOrigin.y + (dist > 0.01 ? (dy / dist) * clamped : 0);
      engine.setJoystick(nx, ny, true);
      updateJoystickVisual(joyOrigin.x, joyOrigin.y, kx, ky);
    } else if (t.identifier === panTouchId && !joyCommitted) {
      const deltaY = t.clientY - panLastY;
      panLastY = t.clientY;
      engine.cameraCtrl.applyScoutVerticalDelta(deltaY);
    }
  }
}, { passive: false });

function handleTouchEnd(e) {
  for (const t of e.changedTouches) {
    if (t.identifier === joyTouchId) cancelJoystick();
    if (t.identifier === panTouchId) {
      panTouchId = null;
      engine.cameraCtrl.isPanning = false;
    }
  }
  if (e.touches.length < 2) pinchActive = false;
}
gameCanvas.addEventListener('touchend', handleTouchEnd, { passive: false });
gameCanvas.addEventListener('touchcancel', handleTouchEnd, { passive: false });

// Desktop Mouse + Keyboard Fallback (for testing on Windows laptop browser too)
const keys = new Set();
window.addEventListener('keydown', (e) => {
  if (engine.phase !== 'playing') return;
  keys.add(e.code);
  if (e.code === 'Space') { e.preventDefault(); engine.triggerActiveSkill(); }
  if (e.code === 'KeyQ') engine.cameraCtrl.applyOrbitDelta(0.18);
  if (e.code === 'KeyE') engine.cameraCtrl.applyOrbitDelta(-0.18);
  syncKeyboardMove();
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (engine.phase === 'playing') syncKeyboardMove();
});
function syncKeyboardMove() {
  let dx = 0, dy = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) dy += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) dy -= 1;
  const held = dx !== 0 || dy !== 0;
  engine.setJoystick(dx, dy, held);
}
gameCanvas.addEventListener('wheel', (e) => {
  if (engine.phase !== 'playing') return;
  e.preventDefault();
  engine.cameraCtrl.applyZoomRatio(e.deltaY > 0 ? 0.92 : 1.08);
}, { passive: false });

// Mouse drag joystick fallback on desktop
let mouseJoy = false;
gameCanvas.addEventListener('mousedown', (e) => {
  if (engine.phase !== 'playing') return;
  soundEngine.unlock();
  if (e.button === 0 && e.clientY >= window.innerHeight * 0.45) {
    mouseJoy = true;
    joyOrigin = { x: e.clientX, y: e.clientY };
    updateJoystickVisual(e.clientX, e.clientY, e.clientX, e.clientY);
  }
});
window.addEventListener('mousemove', (e) => {
  if (!mouseJoy || engine.phase !== 'playing') return;
  const dx = e.clientX - joyOrigin.x, dy = e.clientY - joyOrigin.y;
  const dist = Math.hypot(dx, dy), clamped = Math.min(dist, MAX_JOY_R);
  const nx = dist > 0.01 ? (dx / dist) * (clamped / MAX_JOY_R) : 0;
  const ny = dist > 0.01 ? -(dy / dist) * (clamped / MAX_JOY_R) : 0;
  engine.setJoystick(nx, ny, true);
  updateJoystickVisual(joyOrigin.x, joyOrigin.y, joyOrigin.x + nx * MAX_JOY_R, joyOrigin.y - ny * MAX_JOY_R);
});
window.addEventListener('mouseup', () => {
  if (mouseJoy) { mouseJoy = false; cancelJoystick(); }
});

// MARK: - Button Wiring

function launchRun() {
  soundEngine.unlock();
  soundEngine.play('uiTap');
  document.getElementById('modal-pause').classList.add('hidden');
  document.getElementById('modal-perk').classList.add('hidden');
  document.getElementById('modal-summary').classList.add('hidden');
  setMissionDrawerOpen(false);
  setScreen('game');
  resetJoystickVisual();
  engine.startNewContract(progression.loadout);
}

hudGoalBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  soundEngine.unlock();
  soundEngine.play('uiTap');
  setMissionDrawerOpen(!missionDrawerOpen);
});
document.getElementById('btn-mission-close').addEventListener('click', (e) => {
  e.stopPropagation();
  soundEngine.play('uiTap');
  setMissionDrawerOpen(false);
});
missionDrawer.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
hudGoalBtn.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

document.getElementById('btn-start').addEventListener('click', launchRun);
document.getElementById('btn-deploy').addEventListener('click', launchRun);
document.getElementById('btn-loadout').addEventListener('click', () => {
  soundEngine.unlock(); soundEngine.play('uiTap'); setScreen('loadout');
});
document.getElementById('btn-loadout-back').addEventListener('click', () => {
  soundEngine.play('uiTap'); setScreen('menu');
});
document.getElementById('btn-sound').addEventListener('click', () => {
  progression.profile.soundEnabled = !progression.profile.soundEnabled;
  progression.save();
  soundEngine.enabled = progression.profile.soundEnabled;
  soundEngine.unlock();
  soundEngine.play('uiTap');
  refreshMenu();
});

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    soundEngine.play('uiTap');
    activeLoadoutTab = btn.dataset.tab;
    refreshLoadout();
  });
});

document.getElementById('btn-skill').addEventListener('click', (e) => {
  e.stopPropagation();
  soundEngine.unlock();
  engine.triggerActiveSkill();
});
document.getElementById('btn-recenter').addEventListener('click', (e) => {
  e.stopPropagation();
  soundEngine.play('uiTap');
  engine.cameraCtrl.recenter();
});
document.getElementById('btn-pause').addEventListener('click', () => {
  soundEngine.play('uiTap');
  setMissionDrawerOpen(false);
  engine.phase = 'paused';
  document.getElementById('modal-pause').classList.remove('hidden');
});
document.getElementById('btn-resume').addEventListener('click', () => {
  soundEngine.play('uiTap');
  document.getElementById('modal-pause').classList.add('hidden');
  engine.phase = 'playing';
});
document.getElementById('btn-restart').addEventListener('click', launchRun);
document.getElementById('btn-abort').addEventListener('click', () => {
  soundEngine.play('uiTap');
  document.getElementById('modal-pause').classList.add('hidden');
  engine.phase = 'idle';
  setScreen('menu');
});

document.getElementById('btn-sum-retry').addEventListener('click', launchRun);
document.getElementById('btn-sum-loadout').addEventListener('click', () => {
  soundEngine.play('uiTap');
  document.getElementById('modal-summary').classList.add('hidden');
  engine.phase = 'idle';
  setScreen('loadout');
});
document.getElementById('btn-sum-menu').addEventListener('click', () => {
  soundEngine.play('uiTap');
  document.getElementById('modal-summary').classList.add('hidden');
  engine.phase = 'idle';
  setScreen('menu');
});

// Register offline PWA Service Worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// Initial boot
setScreen('menu');
