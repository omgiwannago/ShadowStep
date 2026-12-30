import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export type ModelCategory = 'characters' | 'enemies' | 'props';

export interface ModelInstanceOptions {
  height?: number;
  nativeHeight?: number;
  rotY?: number;
  yLift?: number;
  tint?: number;
  tintStrength?: number;
  emissive?: number;
  emissiveIntensity?: number;
}

export interface LoadedModelInstance {
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  actions: Record<string, THREE.AnimationAction>;
  playClip: (keywords?: string[]) => void;
}

export const MODEL_PATHS = {
  // Characters (public/models/characters/)
  foxChimera: 'characters/fox_chimera.glb',
  frostLynx: 'characters/frost_lynx.glb',
  stagGuardian: 'characters/stag_guardian.glb',
  elementalConstruct: 'characters/elemental_construct.glb',
  thunderbird: 'characters/thunderbird.glb',
  magmaLantern: 'characters/magma_lantern.glb',

  // Enemies (public/models/enemies/)
  guardTrooper: 'enemies/guard_trooper.glb',
  exoBot: 'enemies/exo_bot.glb',
  scoutFalcon: 'enemies/scout_falcon.glb',
  trackerHound: 'enemies/tracker_hound.glb',
  turretDrone: 'enemies/turret_drone.glb',

  // Biome Props (public/models/props/)
  officeDesk: 'props/office_desk.glb',
  computerScreen: 'props/computer_screen.glb',
  officeChair: 'props/office_chair.glb',
  pottedPlant: 'props/potted_plant.glb',
  schoolDesk: 'props/school_desk.glb',
  bookcase: 'props/bookcase.glb',
  books: 'props/books.glb',
  jungleTree: 'props/jungle_tree.glb',
  jungleRocks: 'props/jungle_rocks.glb',
  jungleFoliage: 'props/jungle_foliage.glb',
  alienDish: 'props/alien_dish.glb',
  alienTurret: 'props/alien_turret.glb',
  cargoCrate: 'props/cargo_crate.glb',
} as const;

export type ModelKey = keyof typeof MODEL_PATHS;

export class AssetLoader {
  private readonly basePath: string;
  private readonly loader = new GLTFLoader();
  private readonly cache = new Map<string, GLTF>();
  private readonly pending = new Map<string, Promise<GLTF | null>>();

  constructor(basePath = '/models/') {
    this.basePath = basePath;
    this.loader.setMeshoptDecoder(MeshoptDecoder);
  }

  public load(relPath: string): Promise<GLTF | null> {
    const cached = this.cache.get(relPath);
    if (cached) return Promise.resolve(cached);
    const inFlight = this.pending.get(relPath);
    if (inFlight) return inFlight;

    const url = `${this.basePath}${relPath}`;
    const prom = new Promise<GLTF | null>((resolve) => {
      this.loader.load(
        url,
        (gltf) => {
          this.cache.set(relPath, gltf);
          this.pending.delete(relPath);
          resolve(gltf);
        },
        undefined,
        (err) => {
          console.warn(`[AssetLoader] Failed to load ${url}:`, err);
          this.pending.delete(relPath);
          resolve(null);
        }
      );
    });
    this.pending.set(relPath, prom);
    return prom;
  }

  public preloadAll(): Promise<(GLTF | null)[]> {
    const uniquePaths = Array.from(new Set(Object.values(MODEL_PATHS)));
    return Promise.all(uniquePaths.map((p) => this.load(p)));
  }

  public instantiate(gltf: GLTF, opts: ModelInstanceOptions = {}): LoadedModelInstance {
    const cloned = SkeletonUtils.clone(gltf.scene);

    cloned.traverse((node) => {
      if (!(node as THREE.Mesh).isMesh) return;
      const mesh = node as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;

      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const nextMats = mats.map((m) => {
        if (!m) return m;
        let c: THREE.MeshStandardMaterial;
        if ((m as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
          const basic = m as THREE.MeshBasicMaterial;
          c = new THREE.MeshStandardMaterial({
            color: basic.color ? basic.color.clone() : new THREE.Color(0xffffff),
            map: basic.map ?? null,
            vertexColors: !!basic.vertexColors,
            transparent: !!basic.transparent,
            opacity: basic.opacity ?? 1,
            roughness: 0.72,
            metalness: 0.14,
          });
        } else {
          c = m.clone() as THREE.MeshStandardMaterial;
        }
        if (opts.tint !== undefined && c.color) {
          c.color.lerp(new THREE.Color(opts.tint), opts.tintStrength ?? 0.48);
        }
        if (opts.emissive !== undefined && c.emissive) {
          c.emissive.setHex(opts.emissive);
          c.emissiveIntensity = opts.emissiveIntensity ?? 0.35;
        }
        return c;
      });
      mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
    });

    let mixer: THREE.AnimationMixer | null = null;
    const actions: Record<string, THREE.AnimationAction> = {};
    if (gltf.animations.length > 0) {
      mixer = new THREE.AnimationMixer(cloned);
      for (const clip of gltf.animations) {
        actions[clip.name.toLowerCase()] = mixer.clipAction(clip);
      }
    }

    let currentAction: THREE.AnimationAction | null = null;
    const playClip = (keywords: string[] = ['idle', 'survey', 'standing']): void => {
      if (!mixer) return;
      const names = Object.keys(actions);
      if (!names.length) return;
      let match: THREE.AnimationAction | null = null;
      for (const kw of keywords) {
        const found = names.find((n) => n.includes(kw));
        if (found) {
          match = actions[found];
          break;
        }
      }
      if (!match) match = actions[names[0]];
      if (match && match !== currentAction) {
        currentAction?.fadeOut(0.18);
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
    const targetH = opts.height ?? 1.5;

    if (opts.nativeHeight) {
      const scale = targetH / opts.nativeHeight;
      cloned.scale.setScalar(scale);
      cloned.position.set(0, opts.yLift ?? 0, 0);
    } else {
      const box = new THREE.Box3().setFromObject(cloned);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = targetH / Math.max(0.05, size.y);
      cloned.scale.setScalar(scale);
      cloned.position.set(
        -center.x * scale,
        -box.min.y * scale + (opts.yLift ?? 0),
        -center.z * scale
      );
    }
    if (opts.rotY) wrapper.rotation.y = opts.rotY;
    wrapper.add(cloned);

    return { group: wrapper, mixer, actions, playClip };
  }

  public async loadInstance(key: ModelKey, opts: ModelInstanceOptions = {}): Promise<LoadedModelInstance | null> {
    const gltf = await this.load(MODEL_PATHS[key]);
    return gltf ? this.instantiate(gltf, opts) : null;
  }
}

export const assetLoader = new AssetLoader('/models/');
