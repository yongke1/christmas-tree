import * as THREE from 'three';

/** Number of photos in public/photos (1.jpg … N.jpg). */
export const TOTAL_NUMBERED_PHOTOS = 9;

declare global {
  interface Window {
    /** set by the single-file build: photos inlined as data URLs */
    __PHOTOS__?: string[];
    __SINGLE_FILE__?: boolean;
  }
}

// 相对 base，兼容 GitHub Pages 子路径（vite base: './'）
const BASE = import.meta.env.BASE_URL;

export const PHOTO_PATHS: string[] = window.__PHOTOS__?.length
  ? window.__PHOTOS__
  : Array.from({ length: TOTAL_NUMBERED_PHOTOS }, (_, i) => `${BASE}photos/${i + 1}.jpg`);

/** The order prints come up in when you pinch. Newest two first, then the rest. */
export const PHOTO_ORDER: number[] = (() => {
  const all = Array.from({ length: PHOTO_PATHS.length }, (_, i) => i);
  const newest = all.slice(-2);
  return [...newest, ...all.slice(0, -2)];
})();

export const CONFIG = {
  counts: {
    foliage: 40000,
    photos: 120,
    gifts: 120,
    lights: 340,
    snow: 1600,
  },
  tree: {
    height: 22,
    radius: 9.4,
    /** y of the cone base (cone is centred on 0, apex at +height/2) */
    baseY: -11,
  },
  colors: {
    deep: '#042a1d',
    mid: '#148552',
    bright: '#8bf0b8',
    gold: '#ffd27a',
    warm: '#ffe9c4',
    snow: '#dbe9ff',
    /** polaroid paper, one colour per photo index */
    borders: ['#f3e8d4', '#ecdcc0', '#e9dfef', '#f0d9dc', '#dceadb', '#d8e4ef', '#eedbc6'],
    bulbs: ['#ffd9a0', '#ffb35c', '#ff5a4e', '#37d68a', '#8fd3ff', '#ff7ada', '#ffe9c0'],
    gifts: ['#c0392b', '#ffd27a', '#2f6fb5', '#2f8f5b', '#b07cc6', '#f4f1e8'],
  },
};

/** Slight concave cone profile: 0 at the base, 1 at the apex. */
export function coneRadius(t: number) {
  return CONFIG.tree.radius * Math.pow(1 - THREE.MathUtils.clamp(t, 0, 1), 1.12);
}

/** Branches are never a perfect cone: small angular + tier wobble. */
export function branchRadius(t: number, theta: number) {
  const wobble =
    1 +
    0.075 * Math.sin(theta * 3 + t * 2.2) +
    0.045 * Math.sin(theta * 7 - t * 3.1) +
    0.025 * Math.sin(t * 46.0);
  return coneRadius(t) * wobble;
}

/** Height for a normalised t (0 = base, 1 = apex). */
export function coneY(t: number) {
  return CONFIG.tree.baseY + t * CONFIG.tree.height;
}

/** Sample a point inside the cone volume, biased towards the outer needles. */
export function sampleCone(rng: () => number, bias = 0.32) {
  // area-correct sampling: more points where the cone is wide
  const t = 1 - Math.sqrt(1 - rng());
  const maxR = branchRadius(t, rng() * Math.PI * 2);
  const r = maxR * (1 - bias + bias * Math.pow(rng(), 0.35));
  const theta = rng() * Math.PI * 2;
  // the lowest branches droop towards the ground
  const droop = t < 0.08 ? ((0.08 - t) / 0.08) * (r / Math.max(maxR, 0.001)) * 1.4 : 0;
  const y = coneY(t) + (rng() - 0.5) * 0.5 - droop;
  const depth = maxR > 0.001 ? r / maxR : 0; // 0 at the needle tips, 1 at the trunk
  return { t, r, theta, y, depth, x: Math.cos(theta) * r, z: Math.sin(theta) * r };
}

export type PhotoOrnament = {
  chaos: THREE.Vector3;
  target: THREE.Vector3;
  chaosQuat: THREE.Quaternion;
  targetQuat: THREE.Quaternion;
  scale: number;
  delay: number;
  bob: { phase: number; speed: number; amp: number };
  textureIndex: number;
};

const mulberry32 = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Deterministic ornament layout so re-renders never reshuffle the tree. */
export function buildPhotoOrnaments(): PhotoOrnament[] {
  const rng = mulberry32(20241225);
  const { height } = CONFIG.tree;
  const list: PhotoOrnament[] = [];

  for (let i = 0; i < CONFIG.counts.photos; i++) {
    // keep the very top free for the star
    const t = 0.16 + (1 - Math.sqrt(1 - rng())) * 0.73;
    const theta = rng() * Math.PI * 2;
    const r = branchRadius(t, theta) + 0.15;
    const target = new THREE.Vector3(Math.cos(theta) * r, coneY(t), Math.sin(theta) * r);

    const outward = Math.atan2(target.x, target.z);
    const targetQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler((rng() - 0.5) * 0.26 - 0.06, outward, (rng() - 0.5) * 0.26, 'YXZ'),
    );

    const radius = 10 + rng() * 17;
    const phi = rng() * Math.PI * 2;
    const chaos = new THREE.Vector3(
      Math.cos(phi) * radius,
      (rng() - 0.5) * 22,
      Math.sin(phi) * radius,
    );

    const textureIndex = i % PHOTO_PATHS.length;
    // the newest prints hang a little larger so they are easy to spot
    const newest = textureIndex >= PHOTO_PATHS.length - 2;
    const big = rng() < 0.05;
    const scale = (big ? 1.05 + rng() * 0.4 : 0.4 + rng() * 0.3) * (newest ? 1.55 : 1);

    list.push({
      chaos,
      target,
      chaosQuat: new THREE.Quaternion().setFromEuler(
        new THREE.Euler(rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2),
      ),
      targetQuat,
      scale,
      delay: rng(),
      bob: { phase: rng() * Math.PI * 2, speed: 0.4 + rng() * 0.5, amp: 0.04 + rng() * 0.05 },
      textureIndex,
    });
  }

  // subtle spacing: nothing sits higher than the star
  return list.filter((o) => o.target.y < height / 2 - 1.2);
}
