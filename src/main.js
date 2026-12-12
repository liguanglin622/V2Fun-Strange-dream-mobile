import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/**
 * 房间异想 · 3D 动作融合
 * 背景为 AI 生成的实景房间，前景为 WebGL 实时渲染的 GLB 角色。
 * 角色站在画面中被阳光照亮的空地，动作由 GLB 内的 4 段动画驱动。
 */

const CONFIG = {
  modelUrl: 'assets/character.glb',
  image: { w: 2352, h: 1008 },
  // 角色站位（相对房间图片的归一化坐标）：脚底中心、目标身高占比
  anchor: { feetX: 0.5275, feetY: 0.8545, height: 0.645 },
  camera: { fov: 24, z: 24 },
  defaultClip: 'walk',
};

const stage = document.getElementById('stage');
const canvas = document.getElementById('view');
const loaderEl = document.getElementById('loader');
const loaderBar = document.getElementById('loaderBar');
const loaderPct = document.getElementById('loaderPct');
const errorCard = document.getElementById('errorCard');
const errorMsg = document.getElementById('errorMsg');
const groundShadow = document.getElementById('groundShadow');
const animBar = document.getElementById('animBar');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, 1, 0.1, 120);
camera.position.set(0, 0, CONFIG.camera.z);
camera.lookAt(0, 0, 0);

// PBR 环境反射：让皮肤、头发、金属扣有柔和的高光
const pmrem = new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.42;

// 灯光：右侧窗光为暖主光，左侧冷补光 + 背后轮廓光
const hemi = new THREE.HemisphereLight(0xffe3c2, 0x2a1d14, 0.5);
scene.add(hemi);

const key = new THREE.DirectionalLight(0xffd3a0, 2.0);
key.position.set(7, 9, 7);
scene.add(key);

const fill = new THREE.DirectionalLight(0x9db8d8, 0.38);
fill.position.set(-7, 3, 5);
scene.add(fill);

const rim = new THREE.DirectionalLight(0xffe0b8, 0.9);
rim.position.set(2, 5, -8);
scene.add(rim);

let model = null;
let mixer = null;
let skeleton = null;
const actions = {};
let currentClip = null;
let paused = false;
let characterRoot = null;
let skinnedMesh = null;
let baseScale = 1;
let modelHeight = 1.86;
let modelMinY = -0.93;
const clipMinY = {};
const clipGroundFix = { crawl: -0.1 };
const clipAnchor = {
  crawl: { x: 0.445, y: 0.788, h: 0.5 },
};
const clipYaw = { walk: -0.08, wave: -0.06, punch: -0.03, crawl: Math.PI / 2 - 0.16, tpose: 0 };
let yawTarget = -0.08;
let hipsBone = null;
let feetWorldY = 0;
let groundTargetY = null;

const clock = new THREE.Clock();
const _v = new THREE.Vector3();
const pointer = { x: 0, y: 0, tx: 0, ty: 0 };

/* ------------------------------ layout ------------------------------ */

function coverRect() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const ar = CONFIG.image.w / CONFIG.image.h;
  let dw, dh;
  if (vw / vh > ar) {
    dw = vw;
    dh = vw / ar;
  } else {
    dh = vh;
    dw = vh * ar;
  }
  return { vw, vh, dw, dh, ox: (vw - dw) / 2, oy: (vh - dh) / 2 };
}

function layout() {
  const { vw, vh, dw, dh, ox, oy } = coverRect();
  renderer.setSize(vw, vh, false);
  camera.aspect = vw / vh;
  camera.updateProjectionMatrix();

  if (!characterRoot) return;

  const viewH = 2 * CONFIG.camera.z * Math.tan(THREE.MathUtils.degToRad(CONFIG.camera.fov / 2));
  const worldPerPx = viewH / vh;

  const ca = clipAnchor[currentClip] || CONFIG.anchor;
  const sx = ox + (ca.feetX ?? ca.x) * dw;
  const sy = oy + (ca.feetY ?? ca.y) * dh;

  const targetPx = (ca.height ?? ca.h ?? CONFIG.anchor.height) * dh;
  baseScale = (targetPx * worldPerPx) / modelHeight;

  const wx = (sx - vw / 2) * worldPerPx;
  const wy = (vh / 2 - sy) * worldPerPx;

  feetWorldY = wy;
  const minY = clipMinY[currentClip] ?? modelMinY;
  groundTargetY = wy - minY * baseScale + (clipGroundFix[currentClip] ?? 0) * baseScale;
  characterRoot.position.x = wx;
  characterRoot.position.z = 0;
  if (characterRoot.position.y === 0) characterRoot.position.y = groundTargetY;
  characterRoot.scale.setScalar(baseScale);

  updateShadow();
}

function updateShadow() {
  const { dw, dh, ox, oy } = coverRect();
  const ca = clipAnchor[currentClip] || CONFIG.anchor;
  const sx = ox + (ca.feetX ?? ca.x) * dw;
  const sy = oy + (ca.feetY ?? ca.y) * dh;
  const targetPx = (ca.height ?? ca.h ?? CONFIG.anchor.height) * dh;
  const crawl = currentClip === 'crawl';
  groundShadow.style.left = `${sx + (crawl ? targetPx * 0.25 : 0)}px`;
  groundShadow.style.top = `${sy + (crawl ? targetPx * 0.02 : 0)}px`;
  groundShadow.style.width = `${targetPx * (crawl ? 1.9 : 0.92)}px`;
  groundShadow.style.height = `${targetPx * (crawl ? 0.42 : 0.3)}px`;
}

/* ------------------------------ model ------------------------------ */

async function loadBuffer(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0;
  if (!res.body || !total) {
    const buf = await res.arrayBuffer();
    onProgress(1);
    return buf;
  }
  const reader = res.body.getReader();
  const chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    onProgress(received / total);
  }
  const out = new Uint8Array(received);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out.buffer;
}

function prepareMaterial(mesh) {
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const mat of mats) {
    if (!mat) continue;
    mat.envMapIntensity = 0.75;
    if (mat.map) {
      mat.map.colorSpace = THREE.SRGBColorSpace;
      mat.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    }
    if ('roughness' in mat) mat.roughness = Math.max(0.62, mat.roughness ?? 0.62);
    if ('metalness' in mat) mat.metalness = Math.min(0.08, mat.metalness ?? 0);
    // 轻微暖调，贴合房间的午后光
    mat.color = new THREE.Color(0xfff0dc);
  }
}

function fitModel(root) {
  root.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(root);
  modelHeight = Math.max(0.01, box.max.y - box.min.y);
  modelMinY = box.min.y;
  console.log('[character] bbox', box.min.toArray().map((v) => +v.toFixed(3)), box.max.toArray().map((v) => +v.toFixed(3)), 'height', modelHeight.toFixed(3));
}

function setupModel(gltf) {
  model = gltf.scene;

  model.traverse((o) => {
    if (o.isBone && o.name === 'Hips') hipsBone = o;
    if (!o.isMesh) return;
    o.frustumCulled = false;
    o.castShadow = false;
    o.receiveShadow = false;
    o.material.side = THREE.FrontSide;
    if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
    prepareMaterial(o);
    if (o.isSkinnedMesh) {
      if (!skeleton) skeleton = o.skeleton;
      if (!skinnedMesh) skinnedMesh = o;
    }
    o.geometry.computeBoundingBox();
  });

  characterRoot = new THREE.Group();
  characterRoot.add(model);
  fitModel(model);
  // 面向镜头，略微侧身
  characterRoot.rotation.y = -0.08;
  yawTarget = -0.08;

  scene.add(characterRoot);

  mixer = new THREE.AnimationMixer(model);
  for (const clip of gltf.animations) {
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopRepeat, Infinity);
    actions[clip.name] = action;
  }
  console.log('[character] clips', gltf.animations.map((c) => `${c.name}:${c.duration.toFixed(2)}s`).join(', '));

  // 逐段测量蒙皮后的最低点，让每种动作都踩在地面上
  if (skinnedMesh && skinnedMesh.computeBoundingBox) {
    for (const name of Object.keys(actions)) {
      actions[name].reset().play();
      mixer.setTime(0.9);
      model.updateMatrixWorld(true);
      skinnedMesh.computeBoundingBox();
      const box = skinnedMesh.boundingBox.clone().applyMatrix4(skinnedMesh.matrixWorld);
      clipMinY[name] = box.min.y;
      actions[name].stop();
    }
    mixer.stopAllAction();
    console.log('[character] ground probe', Object.fromEntries(Object.entries(clipMinY).map(([k, v]) => [k, +v.toFixed(3)])));
  }

  layout();
  play(CONFIG.defaultClip, true);

  // 入场：轻微推近 + 淡入
  characterRoot.scale.setScalar(baseScale * 0.965);
  const start = performance.now();
  const intro = () => {
    const t = Math.min(1, (performance.now() - start) / 1400);
    const e = 1 - Math.pow(1 - t, 3);
    characterRoot.scale.setScalar(baseScale * (0.965 + 0.035 * e));
    if (t < 1) requestAnimationFrame(intro);
  };
  intro();

  canvas.classList.add('is-ready');
  groundShadow.classList.add('is-ready');
  document.body.classList.add('is-ready-page');
  loaderEl.classList.add('is-done');
  window.__ready = true;
}

function play(name, immediate = false) {
  if (!mixer || !actions[name]) {
    if (name === 'tpose') {
      if (!mixer) return;
      mixer.stopAllAction();
      if (skeleton) skeleton.pose();
      currentClip = 'tpose';
      groundTargetY = feetWorldY - modelMinY * baseScale;
      yawTarget = clipYaw.tpose;
      document.querySelectorAll('.anim-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.clip === 'tpose'));
    }
    return;
  }

  const next = actions[name];
  const prev = currentClip && currentClip !== 'tpose' ? actions[currentClip] : null;

  if (prev && prev !== next) {
    next.reset();
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    next.crossFadeFrom(prev, immediate ? 0 : 0.38, false).play();
  } else {
    next.reset().setEffectiveWeight(1).play();
  }

  currentClip = name;
  const minY = clipMinY[name] ?? modelMinY;
  groundTargetY = feetWorldY - minY * baseScale + (clipGroundFix[name] ?? 0) * baseScale;
  yawTarget = clipYaw[name] ?? -0.08;
  updateShadow();
  document.querySelectorAll('.anim-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.clip === name));
}

/* ------------------------------ ui ------------------------------ */

animBar.addEventListener('click', (e) => {
  const btn = e.target.closest('.anim-btn');
  if (!btn) return;
  paused = false;
  stage.classList.remove('is-paused');
  play(btn.dataset.clip);
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    paused = !paused;
    stage.classList.toggle('is-paused', paused);
    document.querySelectorAll('.anim-btn').forEach((b) => b.classList.remove('is-active'));
    if (!paused && currentClip) {
      document.querySelector(`.anim-btn[data-clip="${currentClip}"]`)?.classList.add('is-active');
    }
    return;
  }
  const map = { Digit1: 'walk', Digit2: 'wave', Digit3: 'punch', Digit4: 'crawl', Digit5: 'tpose' };
  if (map[e.code]) {
    paused = false;
    play(map[e.code]);
  }
});

stage.addEventListener('pointermove', (e) => {
  pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
});

stage.addEventListener('pointerleave', () => {
  pointer.tx = 0;
  pointer.ty = 0;
});

window.addEventListener('resize', layout);

function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);

  // 平滑指针
  pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 4);
  pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 4);

  stage.style.setProperty('--mx', pointer.x.toFixed(3));
  stage.style.setProperty('--my', pointer.y.toFixed(3));

  if (characterRoot) {
    const targetYaw = yawTarget + pointer.x * 0.075;
    characterRoot.rotation.y += (targetYaw - characterRoot.rotation.y) * Math.min(1, dt * 6);
    characterRoot.rotation.x = pointer.y * -0.012;

    if (groundTargetY !== null) {
      const dy = groundTargetY - characterRoot.position.y;
      if (Math.abs(dy) > 0.0005) characterRoot.position.y += dy * Math.min(1, dt * 7);
      else characterRoot.position.y = groundTargetY;
    }
  }

  if (mixer && !paused) mixer.update(dt);

  renderer.render(scene, camera);
}

/* ------------------------------ boot ------------------------------ */

async function boot() {
  try {
    const buffer = await loadBuffer(CONFIG.modelUrl, (p) => {
      const pct = Math.max(2, Math.round(p * 100));
      loaderBar.style.width = `${pct}%`;
      loaderPct.textContent = `${pct}%`;
    });
    loaderPct.textContent = '解析模型…';
    const loader = new GLTFLoader();
    loader.parse(buffer, '', setupModel, (err) => {
      throw err;
    });
    tick();
  } catch (err) {
    console.error(err);
    errorMsg.textContent = err?.message || String(err);
    errorCard.hidden = false;
    loaderEl.classList.add('is-done');
  }
}

boot();

// 方便调试 / 自动化截图
window.__app = {
  play,
  get clip() { return currentClip; },
  get paused() { return paused; },
  debug() {
    if (!skeleton || !characterRoot) return null;
    let low = Infinity, lowName = '';
    const v = new THREE.Vector3();
    for (const b of skeleton.bones) {
      b.getWorldPosition(v);
      if (v.y < low) { low = v.y; lowName = b.name; }
    }
    return {
      clip: currentClip,
      feetWorldY: +feetWorldY.toFixed(3),
      groupY: +characterRoot.position.y.toFixed(3),
      minBoneY: +low.toFixed(3),
      minBone: lowName,
      hipsY: hipsBone ? +hipsBone.getWorldPosition(new THREE.Vector3()).y.toFixed(3) : null,
      scale: +characterRoot.scale.x.toFixed(3),
    };
  },
};
