import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import * as SkeletonUtils from '../vendor/SkeletonUtils.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';

// Shadow Step — Unified GLB AssetLoader (Three.js r170 GLTFLoader + SkeletonUtils + MeshoptDecoder)
// Handles caching, skeleton-safe cloning, Box3 auto-grounding/scaling, elemental tinting,
// AnimationMixer playback, and Node-headless safety for scripts/verify_layouts.mjs.

export const MODEL_PATHS = {
  // Non-human elemental characters (characters/)
  foxChimera:         'characters/fox_chimera.glb',
  frostLynx:          'characters/frost_lynx.glb',
  stagGuardian:       'characters/stag_guardian.glb',
  elementalConstruct: 'characters/elemental_construct.glb',
  thunderbird:        'characters/thunderbird.glb',
  magmaLantern:       'characters/magma_lantern.glb',

  // Enemies & autonomous units (enemies/)
  guardTrooper:       'enemies/guard_trooper.glb',
  exoBot:             'enemies/exo_bot.glb',
  scoutFalcon:        'enemies/scout_falcon.glb',
  trackerHound:       'enemies/tracker_hound.glb',
  turretDrone:        'enemies/turret_drone.glb',

  // Biome-specific architectural props (props/)
  officeDesk:         'props/office_desk.glb',
  computerScreen:     'props/computer_screen.glb',
  officeChair:        'props/office_chair.glb',
  pottedPlant:        'props/potted_plant.glb',
  schoolDesk:         'props/school_desk.glb',
  bookcase:           'props/bookcase.glb',
  books:              'props/books.glb',
  jungleTree:         'props/jungle_tree.glb',
  jungleRocks:        'props/jungle_rocks.glb',
  jungleFoliage:      'props/jungle_foliage.glb',
  alienDish:          'props/alien_dish.glb',
  alienTurret:        'props/alien_turret.glb',
  cargoCrate:         'props/cargo_crate.glb'
};

// Map non-human skin bodyForms to their animated CC0 GLB silhouette (null keeps bespoke sculpted rig!)
export function getCharacterGLBSpec(skin) {
  const form = skin?.bodyForm || 'fire_lantern';
  const map = {
    fire_lantern:         null, // Bespoke sculpted Magma Spirit Lantern with flame crown & glowing grin
    fire_stalker:         { path: MODEL_PATHS.foxChimera,         height: 0.96, nativeHeight: 2.05, rotY: Math.PI, yLift: 0,    tint: 0x5c1d16, emissive: 0xff4d1f, emissiveIntensity: 0.45 },
    fire_fox_chimera:     { path: MODEL_PATHS.foxChimera,         height: 1.08, nativeHeight: 2.05, rotY: Math.PI, yLift: 0,    tint: 0x7a2414, emissive: 0xff6b26, emissiveIntensity: 0.52 },
    fire_brute:           { path: MODEL_PATHS.elementalConstruct, height: 1.46, nativeHeight: 4.20, rotY: Math.PI, yLift: 0,    tint: 0x5c1814, emissive: 0xff3b1f, emissiveIntensity: 0.48 },
    fire_kitsune_dragon:  { path: MODEL_PATHS.stagGuardian,       height: 1.42, nativeHeight: 2.75, rotY: Math.PI, yLift: 0,    tint: 0x992814, emissive: 0xffb732, emissiveIntensity: 0.55 },

    ice_wisp:             null, // Bespoke floating Frost-Crystal Wisp with orbiting shards
    ice_prowler:          { path: MODEL_PATHS.foxChimera,         height: 0.98, nativeHeight: 2.05, rotY: Math.PI, yLift: 0,    tint: 0x204a72, emissive: 0x56d8ff, emissiveIntensity: 0.48 },
    ice_mantis_lynx:      { path: MODEL_PATHS.frostLynx,          height: 1.18, nativeHeight: 2.55, rotY: Math.PI, yLift: 0,    tint: 0x2b6290, emissive: 0x7de8ff, emissiveIntensity: 0.52 },
    ice_shard_stalker:    { path: MODEL_PATHS.elementalConstruct, height: 1.44, nativeHeight: 4.20, rotY: Math.PI, yLift: 0,    tint: 0x1a304d, emissive: 0x4de8ff, emissiveIntensity: 0.50 },
    ice_aurora_seraph:    { path: MODEL_PATHS.thunderbird,        height: 1.38, nativeHeight: 33.7, rotY: Math.PI, yLift: 0.34, tint: 0x4862c4, emissive: 0x7df3ff, emissiveIntensity: 0.58 },

    thunder_beetle:       null, // Bespoke Sparking Coil-Beetle Wisp with curved tesla pincers
    thunder_chaser:       { path: MODEL_PATHS.foxChimera,         height: 1.02, nativeHeight: 2.05, rotY: Math.PI, yLift: 0,    tint: 0x243f70, emissive: 0xffd633, emissiveIntensity: 0.50 },
    thunder_raijin_lynx:  { path: MODEL_PATHS.stagGuardian,       height: 1.30, nativeHeight: 2.75, rotY: Math.PI, yLift: 0,    tint: 0x29447a, emissive: 0x5ce8ff, emissiveIntensity: 0.52 },
    thunder_bird:         { path: MODEL_PATHS.thunderbird,        height: 1.36, nativeHeight: 33.7, rotY: Math.PI, yLift: 0.26, tint: 0x2b4a8c, emissive: 0xffc82e, emissiveIntensity: 0.56 },
    thunder_wyvern:       { path: MODEL_PATHS.stagGuardian,       height: 1.44, nativeHeight: 2.75, rotY: Math.PI, yLift: 0,    tint: 0x252e68, emissive: 0xffe033, emissiveIntensity: 0.58 },

    mag_orb:              null, // Bespoke Ferro-Core Orb with singularity eye & orbiting shards
    mag_sentry:           { path: MODEL_PATHS.elementalConstruct, height: 1.36, nativeHeight: 4.20, rotY: Math.PI, yLift: 0.04, tint: 0x352b54, emissive: 0xa855f7, emissiveIntensity: 0.50 },
    mag_golem:            { path: MODEL_PATHS.elementalConstruct, height: 1.46, nativeHeight: 4.20, rotY: Math.PI, yLift: 0,    tint: 0x2e234a, emissive: 0xc04dff, emissiveIntensity: 0.54 },
    mag_vortex:           { path: MODEL_PATHS.elementalConstruct, height: 1.50, nativeHeight: 4.20, rotY: Math.PI, yLift: 0.04, tint: 0x261d45, emissive: 0xd98cff, emissiveIntensity: 0.58 },
    mag_singularity_titan:{ path: MODEL_PATHS.elementalConstruct, height: 1.54, nativeHeight: 4.20, rotY: Math.PI, yLift: 0.04, tint: 0x21143d, emissive: 0xd46bff, emissiveIntensity: 0.62 }
  };
  return form in map ? map[form] : null;
}

export function getEnemyGLBSpec(archetype, biome) {
  if (archetype === 'eliteTracker' && biome === 'jungle') {
    return { path: MODEL_PATHS.trackerHound, height: 0.96, nativeHeight: 2.05, rotY: Math.PI, tint: 0x4b5563, emissive: 0xff7b26, emissiveIntensity: 0.35 };
  }
  if (archetype === 'detectorDrone') {
    if (biome === 'jungle') return { path: MODEL_PATHS.scoutFalcon, height: 1.0, nativeHeight: 33.7, rotY: Math.PI, yLift: 1.05, tint: 0x526175, emissive: 0xffd647, emissiveIntensity: 0.42 };
    return { path: MODEL_PATHS.turretDrone, height: 0.92, rotY: Math.PI, yLift: biome === 'industrial' ? 0.08 : 0.72, tint: biome === 'alien' ? 0x35205c : 0x2c3a4f, emissive: biome === 'alien' ? 0xc04dff : 0x38e8ff, emissiveIntensity: 0.48 };
  }
  if (archetype === 'bossWarden') {
    const em = biome === 'alien' ? 0xc04dff : (biome === 'industrial' ? 0xff5a26 : (biome === 'jungle' ? 0x4cf59e : 0xff3b5c));
    return { path: MODEL_PATHS.exoBot, height: 2.35, nativeHeight: 4.20, rotY: Math.PI, tint: 0x23263d, emissive: em, emissiveIntensity: 0.50 };
  }
  if (biome === 'industrial' || biome === 'alien' || archetype === 'shieldGuard') {
    const tint = biome === 'alien' ? 0x322859 : (biome === 'industrial' ? 0x594232 : 0x293952);
    const em = biome === 'alien' ? 0x4dffea : (biome === 'industrial' ? 0xff9f43 : 0x38e8ff);
    return { path: MODEL_PATHS.exoBot, height: archetype === 'shieldGuard' ? 1.72 : 1.56, nativeHeight: 4.20, rotY: Math.PI, tint, emissive: em, emissiveIntensity: 0.34 };
  }
  const tint = biome === 'jungle' ? 0x2e4a2b : (biome === 'academy' ? 0x3d362c : 0x2c3c54);
  return { path: MODEL_PATHS.guardTrooper, height: 1.62, nativeHeight: 1.82, rotY: 0, tint, emissive: 0x1d2b40, emissiveIntensity: 0.22 };
}

class AssetLoader {
  constructor(basePath = './models/') {
    this.basePath = basePath;
    this.loader = new GLTFLoader();
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    this.cache = new Map();       // relPath -> { scene, animations }
    this.pending = new Map();     // relPath -> Promise
    this.loadedCount = 0;
  }

  get isBrowser() {
    return typeof window !== 'undefined' && typeof fetch === 'function';
  }

  load(relPath) {
    if (!this.isBrowser) return Promise.resolve(null);
    if (this.cache.has(relPath)) return Promise.resolve(this.cache.get(relPath));
    if (this.pending.has(relPath)) return this.pending.get(relPath);

    const url = `${this.basePath}${relPath}`;
    const prom = new Promise((resolve) => {
      this.loader.load(
        url,
        (gltf) => {
          this.cache.set(relPath, gltf);
          this.pending.delete(relPath);
          this.loadedCount += 1;
          resolve(gltf);
        },
        undefined,
        (err) => {
          console.warn(`[AssetLoader] Fallback to procedural mesh for ${url}:`, err?.message || err);
          this.pending.delete(relPath);
          resolve(null);
        }
      );
    });
    this.pending.set(relPath, prom);
    return prom;
  }

  preloadAll() {
    if (!this.isBrowser) return Promise.resolve([]);
    // Only preload the 8 lightweight architectural prop GLBs actually attached in gameplay (~110KB total vs 5.5MB!)
    const activeProps = [
      MODEL_PATHS.officeDesk,
      MODEL_PATHS.computerScreen,
      MODEL_PATHS.schoolDesk,
      MODEL_PATHS.books,
      MODEL_PATHS.cargoCrate,
      MODEL_PATHS.jungleTree,
      MODEL_PATHS.jungleFoliage,
      MODEL_PATHS.alienDish
    ];
    return Promise.all(activeProps.map(p => this.load(p)));
  }

  buildInstanceFromGltf(gltf, opts = {}) {
    const cloned = SkeletonUtils.clone(gltf.scene);

    // Use fast MeshLambertMaterial + frustum culling on static props for 60 FPS mobile & laptop GPUs!
    cloned.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = false;
      node.receiveShadow = true;
      node.frustumCulled = !node.isSkinnedMesh;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      const nextMats = mats.map((m) => {
        if (!m) return m;
        const c = new THREE.MeshLambertMaterial({
          color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
          map: m.map || null,
          vertexColors: !!m.vertexColors,
          transparent: !!m.transparent,
          opacity: m.opacity ?? 1
        });
        if (opts.tint !== undefined && c.color) {
          c.color.lerp(new THREE.Color(opts.tint), opts.tintStrength ?? 0.48);
        }
        if (opts.emissive !== undefined && c.emissive) {
          c.emissive.setHex(opts.emissive);
          c.emissiveIntensity = opts.emissiveIntensity ?? 0.35;
        }
        return c;
      });
      node.material = Array.isArray(node.material) ? nextMats : nextMats[0];
    });

    // Attach AnimationMixer BEFORE measuring bounds so skeletal pose is initialized cleanly!
    let mixer = null;
    const actions = {};
    if (gltf.animations && gltf.animations.length > 0) {
      mixer = new THREE.AnimationMixer(cloned);
      for (const clip of gltf.animations) {
        actions[clip.name.toLowerCase()] = mixer.clipAction(clip);
      }
    }

    let currentAction = null;
    const playClip = (keywords = ['idle', 'survey', 'standing']) => {
      if (!mixer) return;
      const names = Object.keys(actions);
      if (!names.length) return;
      let match = null;
      for (const kw of keywords) {
        const found = names.find(n => n.includes(kw));
        if (found) { match = actions[found]; break; }
      }
      if (!match) match = actions[names[0]];
      if (match && match !== currentAction) {
        if (currentAction) currentAction.fadeOut(0.18);
        match.reset().fadeIn(0.18).play();
        currentAction = match;
      }
    };
    if (mixer) {
      playClip(['idle', 'survey', 'standing']);
      mixer.update(0.05);
    }

    const wrapper = new THREE.Group();
    cloned.updateMatrixWorld(true);
    const targetH = opts.height || 1.5;

    if (opts.nativeHeight) {
      // Exact deterministic scaling for SkinnedMesh rigs (avoids Three.js unposed bone Box3 distortion!)
      const scale = targetH / opts.nativeHeight;
      cloned.scale.setScalar(scale);
      cloned.position.set(0, opts.yLift || 0, 0);
    } else {
      const box = new THREE.Box3().setFromObject(cloned);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const maxY = Math.max(0.05, size.y);
      const scale = targetH / maxY;
      cloned.scale.setScalar(scale);
      cloned.position.set(
        -center.x * scale,
        -box.min.y * scale + (opts.yLift || 0),
        -center.z * scale
      );
    }

    if (opts.rotY) wrapper.rotation.y = opts.rotY;
    wrapper.add(cloned);

    return { group: wrapper, mixer, actions, playClip };
  }

  // Mounts a GLB cleanly into `mountParent` once loaded (synchronously if cached!), hiding fallback meshes smoothly.
  attachToRig(mountParent, relPath, opts = {}, onReady = null) {
    if (!this.isBrowser) return;
    const apply = (gltf) => {
      if (!gltf) return;
      const inst = this.buildInstanceFromGltf(gltf, opts);
      mountParent.add(inst.group);
      if (onReady) onReady(inst);
    };
    if (this.cache.has(relPath)) {
      apply(this.cache.get(relPath));
    } else {
      this.load(relPath).then(apply);
    }
  }
}

export const assetLoader = new AssetLoader('./models/');
