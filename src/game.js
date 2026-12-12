import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* =========================================================
   房间异想 · 2000.04.19
   叙事解谜原型：办公室 → 梦境房间 → 醒来
   ========================================================= */

const S = {
  TV_NO_REMOTE: 1,
  FIND_REMOTE: 2,
  REMOTE_DEAD: 3,
  DRAWER: 4,
  FIND_BATTERY: 5,
  TV_OFF: 6,
  PLAY_DV: 7,
  HOURGLASS: 8,
  PHOTO_BLANK: 9,
  BOOK: 10,
  PLACE: 11,
  ENDING: 12,
};

const OBJECTIVES = {
  [S.TV_NO_REMOTE]: '关掉电视',
  [S.FIND_REMOTE]: '在玩具车附近找遥控器',
  [S.REMOTE_DEAD]: '用遥控器关掉电视',
  [S.DRAWER]: '电视柜抽屉里好像有东西',
  [S.FIND_BATTERY]: '电池在哪儿？',
  [S.TV_OFF]: '用装好电池的遥控器关掉电视',
  [S.PLAY_DV]: '把 DV 片放进电视，播放录像',
  [S.HOURGLASS]: '看看电视机上的沙漏',
  [S.PHOTO_BLANK]: '看看墙上的全家福',
  [S.BOOK]: '去藤椅上那本书里找爸爸的照片',
  [S.PLACE]: '把照片碎片放回全家福',
  [S.ENDING]: '梦该醒了',
};

const GESTURE_LABEL = {
  point: '☝ 一指',
  fist: '✊ 握拳',
  peace: '✌ 二指',
  shake: '🫳 摇一摇',
  swipe: '👉 向右滑',
};

/* ----------------------------- DOM ----------------------------- */
const $ = (id) => document.getElementById(id);
const game = $('game');
const roomScene = $('roomScene');
const roomProps = $('roomProps');
const hotspotsEl = $('hotspots');
const objectiveText = $('objectiveText');
const inventoryEl = $('inventory');
const dialogEl = $('dialog');
const dialogSpeaker = $('dialogSpeaker');
const dialogText = $('dialogText');
const focusEl = $('focus');
const focusArt = $('focusArt');
const focusKicker = $('focusKicker');
const focusTitle = $('focusTitle');
const focusDesc = $('focusDesc');
const focusActions = $('focusActions');
const focusGesture = $('focusGesture');
const cineEl = $('cine');
const cineImage = $('cineImage');
const cineOsd = $('cineOsd');
const cineSub = $('cineSub');
const cineNext = $('cineNext');
const introEl = $('intro');
const introLine = $('introLine');
const crtDialog = $('crtDialog');
const crtOk = $('crtOk');
const flash = $('flash');
const toastEl = $('toast');
const loader = $('loader');
const loaderBar = $('loaderBar');
const loaderPct = $('loaderPct');
const endingEl = $('ending');
const endingLine = $('endingLine');
const endingTitle = $('endingTitle');
const gestureDock = $('gestureDock');
const gestureHead = $('gestureHead');
const gestureHeadText = $('gestureHeadText');
const gestureRequired = $('gestureRequired');
const gestureStatus = $('gestureStatus');
const gestureToggle = $('gestureToggle');

/* ----------------------------- state ----------------------------- */
const state = {
  step: 0,
  started: false,
  inventory: new Set(),
  photoComplete: false,
  photoBlank: false,
  tvOff: false,
  focusId: null,
  busy: false,
};

/* ----------------------------- room layout ----------------------------- */
const IMG = { w: 2352, h: 1008 };
const ROOM_ITEMS = {
  tv: { img: 'assets/props/tv2.png', x: 0.80, y: 0.845, w: 0.225, z: 2 },
  toycar: { img: 'assets/props/toycar.png', x: 0.318, y: 0.812, w: 0.072, z: 2 },
  photo: { img: 'assets/game/family-blank.png', x: 0.60, y: 0.345, w: 0.052, z: 1 },
  battery: { img: 'assets/props/battery.png', x: 0.292, y: 0.527, w: 0.018, z: 3 },
  book: { img: 'assets/props/book.png', x: 0.312, y: 0.532, w: 0.027, z: 4, rot: -24 },
  hourglass: { img: 'assets/props/hourglass.png', x: 0.791, y: 0.342, w: 0.04, z: 3, blend: 'hourglass' },
};
const HOTSPOTS = {
  tv: { x: 0.80, y: 0.60, w: 0.23, h: 0.42, label: '电视' },
  toycar: { x: 0.318, y: 0.79, w: 0.085, h: 0.11, label: '玩具车' },
  battery: { x: 0.292, y: 0.512, w: 0.03, h: 0.045, label: '电池' },
  hourglass: { x: 0.791, y: 0.315, w: 0.045, h: 0.07, label: '沙漏' },
  book: { x: 0.312, y: 0.512, w: 0.034, h: 0.055, label: '书' },
  photo: { x: 0.60, y: 0.25, w: 0.06, h: 0.19, label: '全家福' },
};
const propEls = {};
const hotspotEls = {};

function coverRect() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const ar = IMG.w / IMG.h;
  let dw, dh;
  if (vw / vh > ar) { dw = vw; dh = vw / ar; } else { dh = vh; dw = vh * ar; }
  return { vw, vh, dw, dh, ox: (vw - dw) / 2, oy: (vh - dh) / 2 };
}

function buildRoomProps() {
  ROOM_ITEMS.photo.img = 'assets/game/family.png';
  for (const [id, cfg] of Object.entries(ROOM_ITEMS)) {
    const el = document.createElement('div');
    el.className = 'prop' + (cfg.blend ? ` prop-${cfg.blend}` : '');
    el.dataset.id = id;
    const img = document.createElement('img');
    img.src = cfg.img;
    img.alt = '';
    el.appendChild(img);
    const reveal = () => el.classList.add('is-in');
    img.addEventListener('load', reveal, { once: true });
    if (img.complete && img.naturalWidth) requestAnimationFrame(reveal);
    roomProps.appendChild(el);
    propEls[id] = el;
  }
  const shadow = document.createElement('div');
  shadow.className = 'char-shadow';
  roomProps.appendChild(shadow);
  propEls.charShadow = shadow;

  const charHit = document.createElement('button');
  charHit.type = 'button';
  charHit.className = 'char-hit';
  charHit.setAttribute('aria-label', '和她说话');
  charHit.addEventListener('click', onCharacterClick);
  hotspotsEl.appendChild(charHit);
  propEls.charHit = charHit;

  for (const [id, cfg] of Object.entries(HOTSPOTS)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hotspot';
    btn.dataset.id = id;
    btn.setAttribute('aria-label', cfg.label);
    btn.innerHTML = '';
    btn.addEventListener('click', () => onHotspot(id));
    hotspotsEl.appendChild(btn);
    hotspotEls[id] = btn;
  }
}

function layoutRoom() {
  const { dw, dh, ox, oy } = coverRect();
  ROOM_ITEMS.photo.img = 'assets/game/family.png';
  for (const [id, cfg] of Object.entries(ROOM_ITEMS)) {
    const el = propEls[id];
    if (!el) continue;
    const w = cfg.w * dw;
    el.style.width = `${w}px`;
    el.style.left = `${ox + cfg.x * dw}px`;
    el.style.top = `${oy + cfg.y * dh}px`;
    el.style.zIndex = cfg.z;
    const base = cfg.top ? 'translate(-50%, 0)' : 'translate(-50%, -100%)';
    el.style.transform = cfg.rot ? `${base} rotate(${cfg.rot}deg)` : base;
    el.style.transformOrigin = cfg.rot ? '50% 100%' : '50% 50%';
  }
  for (const [id, cfg] of Object.entries(HOTSPOTS)) {
    const el = hotspotEls[id];
    if (!el) continue;
    el.style.left = `${ox + cfg.x * dw}px`;
    el.style.top = `${oy + cfg.y * dh}px`;
    el.style.width = `${cfg.w * dw}px`;
    el.style.height = `${cfg.h * dh}px`;
  }
  layoutCharacter();
}

/* ----------------------------- character ----------------------------- */
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 120);
camera.position.set(0, 0, 24);
camera.lookAt(0, 0, 0);

const pmrem = new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;

scene.add(new THREE.HemisphereLight(0xffe3c2, 0x2a1d14, 0.55));
const key = new THREE.DirectionalLight(0xffd3a0, 2.1);
key.position.set(7, 9, 7);
scene.add(key);
const fill = new THREE.DirectionalLight(0x9db8d8, 0.4);
fill.position.set(-7, 3, 5);
scene.add(fill);
const rim = new THREE.DirectionalLight(0xffe0b8, 0.95);
rim.position.set(2, 5, -8);
scene.add(rim);

const charRoot = new THREE.Group();
scene.add(charRoot);
let mixer = null;
let skeleton = null;
let skinnedMesh = null;
let hipsBone = null;
const actions = {};
let currentClip = '';
let baseScale = 1;
let modelHeight = 1.859;
let modelMinY = -0.857;
const clipMinY = {};
const clipGroundFix = { crawl: -0.1 };
const clipAnchor = { crawl: { x: 0.445, y: 0.788, h: 0.5 } };
const clipYaw = { walk: -0.08, wave: -0.05, punch: -0.02, crawl: Math.PI / 2 - 0.16 };
let yawTarget = -0.08;
let feetWorldY = 0;
let groundTargetY = null;
let idleUntil = 0;
const clock = new THREE.Clock();

function coverAnchor() {
  const ca = clipAnchor[currentClip] || { x: 0.5275, y: 0.8545, h: 0.645 };
  return ca;
}

function layoutCharacter() {
  if (!charRoot) return;
  const { vw, vh, dw, dh, ox, oy } = coverRect();
  renderer.setSize(vw, vh, false);
  camera.aspect = vw / vh;
  camera.updateProjectionMatrix();

  const ca = coverAnchor();
  const sx = ox + ca.x * dw;
  const sy = oy + ca.y * dh;
  const targetPx = ca.h * dh;
  const viewH = 2 * 24 * Math.tan(THREE.MathUtils.degToRad(12));
  const worldPerPx = viewH / vh;
  baseScale = (targetPx * worldPerPx) / modelHeight;
  const wx = (sx - vw / 2) * worldPerPx;
  const wy = (vh / 2 - sy) * worldPerPx;
  feetWorldY = wy;
  const minY = clipMinY[currentClip] ?? modelMinY;
  groundTargetY = wy - minY * baseScale + (clipGroundFix[currentClip] ?? 0) * baseScale;
  charRoot.position.x = wx;
  charRoot.position.z = 0;
  charRoot.scale.setScalar(baseScale);
  if (charRoot.position.y === 0) charRoot.position.y = groundTargetY;

  const hit = propEls.charHit;
  if (hit) {
    const cw = 0.22 * dw;
    const ch = 0.5 * dh;
    hit.style.width = `${cw}px`;
    hit.style.height = `${ch}px`;
    hit.style.left = `${sx}px`;
    hit.style.top = `${sy - ch * 0.78}px`;
  }

  const shadow = propEls.charShadow;
  if (shadow) {
    shadow.style.left = `${sx}px`;
    shadow.style.top = `${sy}px`;
    shadow.style.width = `${targetPx * 0.62}px`;
    shadow.style.height = `${targetPx * 0.16}px`;
  }
}

function prepareMaterial(mesh) {
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const m of mats) {
    if (!m) continue;
    m.envMapIntensity = 0.7;
    if (m.map) { m.map.colorSpace = THREE.SRGBColorSpace; m.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); }
    if ('roughness' in m) m.roughness = Math.max(0.62, m.roughness ?? 0.62);
    if ('metalness' in m) m.metalness = Math.min(0.08, m.metalness ?? 0);
    m.color = new THREE.Color(0xfff0dc);
  }
}

function setupCharacter(gltf) {
  const model = gltf.scene;
  model.traverse((o) => {
    if (o.isBone && o.name === 'Hips') hipsBone = o;
    if (!o.isMesh) return;
    o.frustumCulled = false;
    if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
    prepareMaterial(o);
    if (o.isSkinnedMesh) { if (!skeleton) skeleton = o.skeleton; if (!skinnedMesh) skinnedMesh = o; }
  });
  charRoot.add(model);
  charRoot.position.set(0, 0, 0);
  charRoot.rotation.set(0, 0, 0);
  charRoot.scale.setScalar(1);
  charRoot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  modelHeight = Math.max(0.01, box.max.y - box.min.y);
  modelMinY = box.min.y;

  mixer = new THREE.AnimationMixer(model);
  for (const clip of gltf.animations) {
    const a = mixer.clipAction(clip);
    a.setLoop(THREE.LoopRepeat, Infinity);
    actions[clip.name] = a;
  }

  if (skinnedMesh && skinnedMesh.computeBoundingBox) {
    for (const name of Object.keys(actions)) {
      actions[name].reset().play();
      mixer.setTime(0.9);
      model.updateMatrixWorld(true);
      skinnedMesh.computeBoundingBox();
      clipMinY[name] = skinnedMesh.boundingBox.clone().applyMatrix4(skinnedMesh.matrixWorld).min.y;
      actions[name].stop();
    }
    mixer.stopAllAction();
  }

  layoutRoom();
  playClip('walk', 0);
  if (actions.walk) actions.walk.timeScale = 0.45;
  canvas.classList.add('is-ready');
  loader.classList.add('is-done');
  window.__ready = true;
  setTimeout(runIntro, 500);
}

function playClip(name, fade = 0.36) {
  const next = actions[name];
  if (!next) return;
  const prev = currentClip && actions[currentClip] && currentClip !== name ? actions[currentClip] : null;
  next.reset().setEffectiveTimeScale(name === 'walk' ? 0.45 : 1).setEffectiveWeight(1);
  if (prev) next.crossFadeFrom(prev, fade, false);
  next.play();
  currentClip = name;
  yawTarget = clipYaw[name] ?? -0.08;
  const minY = clipMinY[name] ?? modelMinY;
  groundTargetY = feetWorldY - minY * baseScale + (clipGroundFix[name] ?? 0) * baseScale;
  layoutCharacter();
}

function react() {
  if (!actions.wave) return;
  playClip('wave', 0.25);
  clearTimeout(react._t);
  react._t = setTimeout(() => { if (!state.busy) playClip('walk', 0.5); }, 2600);
}

function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (mixer) mixer.update(dt);
  if (charRoot) {
    const t = performance.now() * 0.001;
    const yaw = yawTarget + Math.sin(t * 0.35) * 0.02;
    charRoot.rotation.y += (yaw - charRoot.rotation.y) * Math.min(1, dt * 3);
    if (groundTargetY !== null) {
      const dy = groundTargetY - charRoot.position.y;
      charRoot.position.y += dy * Math.min(1, dt * 6);
    }
  }
  renderer.render(scene, camera);
}

/* ----------------------------- audio-less helpers ----------------------------- */
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('is-in');
  clearTimeout(toastEl._t);
  toastEl._t = setTimeout(() => toastEl.classList.remove('is-in'), 2400);
}

const popupEl = $('popup');
const popupOk = $('popupOk');
let popupCb = null;

function showPopup(text, onClose) {
  popupEl.hidden = false;
  state.busy = true;
  popupCb = onClose || null;
}

popupOk.addEventListener('click', () => {
  popupEl.hidden = true;
  const cb = popupCb;
  popupCb = null;
  if (cb) cb();
});

function setObjective(text) {
  objectiveText.textContent = text;
  if (typeof refreshHotspots === 'function') refreshHotspots();
}

/* ----------------------------- dialogue ----------------------------- */
let dialogQueue = [];
let dialogDone = null;
let typingTimer = null;
let typingFull = '';
let typingIndex = 0;

function say(lines, onDone) {
  if (!Array.isArray(lines)) lines = [lines];
  dialogQueue = lines.slice();
  dialogDone = onDone || null;
  dialogEl.hidden = false;
  nextDialogLine();
}

function nextDialogLine() {
  if (dialogQueue.length === 0) {
    dialogEl.hidden = true;
    typingFull = '';
    const cb = dialogDone;
    dialogDone = null;
    if (cb) cb();
    return;
  }
  const item = dialogQueue.shift();
  const speaker = typeof item === 'string' ? '她' : (item.who || '她');
  const text = typeof item === 'string' ? item : item.text;
  dialogSpeaker.textContent = speaker;
  dialogSpeaker.hidden = !speaker;
  typingFull = text;
  typingIndex = 0;
  dialogText.textContent = '';
  clearInterval(typingTimer);
  typingTimer = setInterval(() => {
    typingIndex += 1;
    dialogText.textContent = typingFull.slice(0, typingIndex);
    if (typingIndex >= typingFull.length) {
      clearInterval(typingTimer);
      typingTimer = null;
    }
  }, 28);
}

dialogEl.addEventListener('click', () => {
  if (typingTimer) {
    clearInterval(typingTimer);
    typingTimer = null;
    dialogText.textContent = typingFull;
    return;
  }
  nextDialogLine();
});

/* ----------------------------- inventory ----------------------------- */
const INVENTORY_ITEMS = {
  remote: { name: '遥控器', img: 'assets/props/remote.png' },
  vhs: { name: 'DV 录像带', img: 'assets/props/vhs.png' },
  battery: { name: '电池', img: 'assets/props/battery.png' },
  fragment: { name: '照片碎片', img: 'assets/game/family-fragment.png' },
};

function addItem(id) {
  if (state.inventory.has(id)) return;
  state.inventory.add(id);
  const item = INVENTORY_ITEMS[id];
  const slot = document.createElement('div');
  slot.className = 'inv-slot';
  slot.dataset.id = id;
  slot.innerHTML = `<img src="${item.img}" alt="${item.name}" /><span>${item.name}</span>`;
  inventoryEl.appendChild(slot);
  requestAnimationFrame(() => slot.classList.add('is-in'));
  setTimeout(() => slot.classList.add('is-new'), 350);
  toast(`获得：${item.name}`);
}

/* ----------------------------- focus ----------------------------- */
function openFocus(id) {
  state.focusId = id;
  focusEl.hidden = false;
  game.classList.add('is-focusing');
  renderFocus();
}

function closeFocus() {
  state.focusId = null;
  focusEl.hidden = true;
  game.classList.remove('is-focusing');
  setGestureRequirement(null);
}

focusEl.querySelector('.focus-backdrop').addEventListener('click', closeFocus);
$('focusClose').addEventListener('click', closeFocus);

function focusButton(label, gesture, onClick, primary = false) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'focus-btn' + (primary ? ' is-primary' : '');
  btn.textContent = label;
  btn.addEventListener('click', () => { if (!state.busy) onClick(); });
  return btn;
}

function setGestureRequirement(gesture) {
  state.requiredGesture = gesture || null;
  gestureRequired.innerHTML = gesture ? `当前需要：<b>${GESTURE_LABEL[gesture]}</b>` : '当前需要：<b>—</b>';
  document.querySelectorAll('.gesture-sim button').forEach((b) => {
    b.classList.toggle('is-required', b.dataset.g === gesture);
  });
  focusGesture.innerHTML = gesture
    ? `手势：<b>${GESTURE_LABEL[gesture]}</b>　·　也可以直接点击按钮`
    : '';
}

function renderFocus() {
  const id = state.focusId;
  focusActions.innerHTML = '';
  focusArt.innerHTML = '';
  focusKicker.textContent = '';
  focusTitle.textContent = '';
  focusDesc.textContent = '';
  setGestureRequirement(null);

  if (id === 'tv') renderTV();
  else if (id === 'toycar') renderToyCar();
  else if (id === 'battery') renderBattery();
  else if (id === 'hourglass') renderHourglass();
  else if (id === 'book') renderBook();
  else if (id === 'photo') renderPhoto();
}

/* ---- TV ---- */
function renderTV() {
  const s = state.step;
  focusKicker.textContent = '道具 · 电视机';
  focusTitle.textContent = '雪花屏';
  const art = document.createElement('div');
  art.className = 'tv-wrap';
  art.innerHTML = `
    <img class="tv-sprite tv2 ${state.tvOff ? 'is-off' : ''}" src="assets/props/tv2.png" alt="旧电视柜" />
    ${s >= S.DRAWER && s < S.FIND_BATTERY ? '<img class="vhs-pop" src="assets/props/vhs.png" alt="DV 片" />' : ''}`;
  focusArt.appendChild(art);

  if (s <= S.FIND_REMOTE) {
    focusDesc.textContent = '电视机一直开着，雪花闪个不停。得先找到遥控器。';
    focusActions.appendChild(focusButton('在房间里找找', null, closeFocus, true));
    if (s === S.TV_NO_REMOTE) {
      state.step = S.FIND_REMOTE;
      setObjective(OBJECTIVES[S.FIND_REMOTE]);
      say(['遥控器不在电视旁边。', '……好像被什么东西压在下面。']);
    }
  } else if (s === S.REMOTE_DEAD) {
    focusDesc.textContent = '遥控器握在手里，对准电视按下去。';
    setGestureRequirement('point');
    focusActions.appendChild(focusButton('☝ 对准电视按下', 'point', () => {
      state.step = S.DRAWER;
      setObjective(OBJECTIVES[S.DRAWER]);
      renderFocus();
      toast('遥控器没电了');
      say(['没有反应。', '电池……没电了。', '“咔哒”一声，电视柜的抽屉弹开了一条缝。']);
    }, true));
  } else if (s === S.DRAWER) {
    focusDesc.textContent = '抽屉里躺着一盘旧 DV 片，标签上写着 2000.04.19。';
    focusActions.appendChild(focusButton('拿走 DV 片', null, () => {
      addItem('vhs');
      state.step = S.FIND_BATTERY;
      setObjective(OBJECTIVES[S.FIND_BATTERY]);
      renderFocus();
      say([{ who: '她', text: '这盘带子……我见过。' }, '可是 DV 机也没有电。']);
    }, true));
  } else if (s === S.FIND_BATTERY) {
    focusDesc.textContent = 'DV 片放进了机器。还差两节电池。';
    focusActions.appendChild(focusButton('回去找电池', null, closeFocus, true));
  } else if (s === S.TV_OFF) {
    focusDesc.textContent = '电池装进了遥控器。对准电视，按下电源键。';
    setGestureRequirement('point');
    focusActions.appendChild(focusButton('☝ 按下电源键', 'point', () => {
      state.tvOff = true;
      state.step = S.PLAY_DV;
      setObjective(OBJECTIVES[S.PLAY_DV]);
      toast('咔哒。电视关了。');
      renderFocus();
      say(['“咔哒”一声，雪花屏灭了。', '房间里一下子安静下来。', '把 DV 片推进机器吧。']);
    }, true));
  } else if (s === S.PLAY_DV) {
    focusDesc.textContent = '电视关着。把 DV 片推进机器，再按下播放。';
    setGestureRequirement('point');
    focusActions.appendChild(focusButton('☝ 播放录像', 'point', () => {
      closeFocus();
      playDV();
    }, true));
  } else {
    focusDesc.textContent = '录像已经放完了。屏幕暗着，只剩一点电流的嗡鸣。';
    focusActions.appendChild(focusButton('返回房间', null, closeFocus, true));
  }
}

/* ---- toy car ---- */
function renderToyCar() {
  focusKicker.textContent = '道具 · 玩具车';
  focusTitle.textContent = '车底下有东西';
  focusDesc.textContent = '一辆掉漆的旧玩具车。遥控器被它压住了一半。';
  const art = document.createElement('div');
  art.className = 'art-wrap';
  art.innerHTML = `<img src="assets/props/toycar.png" alt="玩具车" />
    <img class="art-under" src="assets/props/remote.png" alt="遥控器" />`;
  focusArt.appendChild(art);

  if (state.step === S.FIND_REMOTE) {
    setGestureRequirement('fist');
    focusActions.appendChild(focusButton('✊ 握拳，把车搬开', 'fist', () => {
      addItem('remote');
      state.step = S.REMOTE_DEAD;
      setObjective(OBJECTIVES[S.REMOTE_DEAD]);
      closeFocus();
      say(['遥控器被压在玩具车下面。', '上面还沾着一点灰。']);
    }, true));
  } else {
    focusActions.appendChild(focusButton('返回房间', null, closeFocus, true));
  }
}

/* ---- battery ---- */
function renderBattery() {
  focusKicker.textContent = '道具 · 电池';
  focusTitle.textContent = '藤椅上的电池';
  focusDesc.textContent = '藤椅的坐垫缝里卡着两节电池，像被谁随手塞在那儿的。';
  const art = document.createElement('div');
  art.className = 'art-wrap';
  art.innerHTML = `<img src="assets/props/battery.png" alt="电池" />`;
  focusArt.appendChild(art);

  if (state.step === S.FIND_BATTERY) {
    focusActions.appendChild(focusButton('拿起电池，装进遥控器', null, () => {
      addItem('battery');
      state.step = S.TV_OFF;
      setObjective(OBJECTIVES[S.TV_OFF]);
      closeFocus();
      say(['两节电池装进遥控器，指示灯亮了一下。', '现在可以关掉电视了。']);
    }, true));
  } else {
    focusActions.appendChild(focusButton('返回房间', null, closeFocus, true));
  }
}

/* ---- hourglass ---- */
function renderHourglass() {
  focusKicker.textContent = '道具 · 沙漏';
  focusTitle.textContent = '倒流的沙漏';
  focusDesc.textContent = '沙漏里的细沙是荧光绿的，正在一粒一粒往上走。';
  const art = document.createElement('div');
  art.className = 'art-wrap';
  art.innerHTML = `<div class="hourglass-stage">
      <span class="hg-halo"></span>
      <img src="assets/props/hourglass.png" alt="沙漏" />
      <span class="hg-sand"></span>
    </div>`;
  focusArt.appendChild(art);

  if (state.step === S.HOURGLASS) {
    setGestureRequirement('point');
    focusActions.appendChild(focusButton('☝ 一指翻转沙漏', 'point', () => {
      const stage = art.querySelector('.hourglass-stage');
      stage.classList.add('is-flipped');
      focusDesc.textContent = '沙漏翻了过来。绿色的沙没有落下，反而沿着瓶颈往上流。';
      focusActions.innerHTML = '';
      focusGesture.innerHTML = '';
      setTimeout(() => {
        closeFocus();
        playHourglassMemory();
      }, 1900);
    }, true));
  } else {
    focusActions.appendChild(focusButton('返回房间', null, closeFocus, true));
  }
}

/* ---- book ---- */
function renderBook() {
  focusKicker.textContent = '道具 · 合上的书';
  focusTitle.textContent = '《爱弥儿》';
  focusDesc.textContent = '爸爸的《爱弥儿》，一直搭在藤椅的电池上。书页之间夹着什么东西。';
  const art = document.createElement('div');
  art.className = 'art-wrap';
  art.innerHTML = `<img src="assets/props/book.png" alt="旧书" />`;
  focusArt.appendChild(art);

  if (state.step === S.BOOK) {
    setGestureRequirement('swipe');
    focusActions.appendChild(focusButton('👉 向右翻页', 'swipe', () => {
      addItem('fragment');
      state.step = S.PLACE;
      setObjective(OBJECTIVES[S.PLACE]);
      closeFocus();
      say(['书页里夹着一小块照片。', '是爸爸的脸。']);
      updatePhotoProp();
    }, true));
  } else if (state.step < S.BOOK) {
    focusDesc.textContent = '一整排爸爸的书，落着灰。现在还不是翻它们的时候。';
    focusActions.appendChild(focusButton('返回房间', null, closeFocus, true));
  } else {
    focusDesc.textContent = '《爱弥儿》还搭在藤椅上。夹着照片的那一页留着折角。';
    focusActions.appendChild(focusButton('返回房间', null, closeFocus, true));
  }
}

/* ---- photo ---- */
function renderPhoto() {
  focusKicker.textContent = '道具 · 全家福';
  focusTitle.textContent = state.photoComplete || !state.photoBlank ? '全家福' : '缺了一角的全家福';
  const art = document.createElement('div');
  art.className = 'photo-wrap';
  const src = state.photoBlank && !state.photoComplete ? 'assets/game/family-blank.png' : 'assets/game/family.png';
  art.innerHTML = `<img src="${src}" alt="全家福" />`;
  focusArt.appendChild(art);

  if (state.photoComplete) {
    focusDesc.textContent = '照片上，爸爸在笑。好像什么都没发生过。';
    focusActions.appendChild(focusButton('返回房间', null, closeFocus, true));
    return;
  }

  if (!state.photoBlank) {
    focusDesc.textContent = '照片里，爸爸、妈妈和我，都笑着。';
    focusActions.appendChild(focusButton('返回房间', null, closeFocus, true));
    return;
  }

  if (state.step >= S.PLACE) {
    focusDesc.textContent = '缺的那一角，正好是爸爸的脸。碎片就在你手里。';
    const frag = document.createElement('img');
    frag.className = 'photo-fragment';
    frag.src = 'assets/game/family-fragment.png';
    frag.alt = '照片碎片';
    art.appendChild(frag);
    requestAnimationFrame(() => {
      const img = art.querySelector('img');
      if (!img) return;
      const r = img.getBoundingClientRect();
      const ar = art.getBoundingClientRect();
      frag.style.left = `${r.left - ar.left + r.width * 0.4537}px`;
      frag.style.top = `${r.top - ar.top + r.height * 0.1189}px`;
      frag.style.width = `${r.width * 0.1782}px`;
    });
    setGestureRequirement('point');
    focusActions.appendChild(focusButton('把碎片放回去', 'point', () => {
      frag.classList.add('is-placed');
      state.photoComplete = true;
      updatePhotoProp();
      setTimeout(() => {
        closeFocus();
        finishPhoto();
      }, 900);
    }, true));
  } else {
    focusDesc.textContent = '全家福里，爸爸的脸是空的。像是被人剪掉了一样。';
    if (state.step === S.PHOTO_BLANK) {
      state.step = S.BOOK;
      setObjective(OBJECTIVES[S.BOOK]);
      say(['爸爸的脸……', '我好像在哪见过。', '藤椅上那本书……']);
    }
    focusActions.appendChild(focusButton('返回房间', null, closeFocus, true));
  }
}

/* ----------------------------- story actions ----------------------------- */
function updatePhotoProp() {
  const img = propEls.photo && propEls.photo.querySelector('img');
  if (!img) return;
  const blank = state.photoBlank && !state.photoComplete;
  img.src = blank ? 'assets/game/family-blank.png' : 'assets/game/family.png';
}

const CHAR_LINES = {
  early: ['电视一直开着，雪花的声音有点吵。', '这是梦吗？我怎么会回到这里。'],
  hourglass: ['那个沙漏，刚才还是普通的颜色。'],
  photo: ['照片里的爸爸，为什么没有脸？'],
  late: ['好像有什么东西，一直被我忘在这里。'],
};

function onCharacterClick() {
  if (!state.started || state.busy || !focusEl.hidden) return;
  const s = state.step;
  let pool = CHAR_LINES.late;
  if (s <= S.DRAWER) pool = CHAR_LINES.early;
  else if (s <= S.PLAY_DV) pool = CHAR_LINES.late;
  else if (s <= S.HOURGLASS) pool = CHAR_LINES.hourglass;
  else pool = CHAR_LINES.photo;
  const line = pool[Math.floor(Math.random() * pool.length)];
  if (Math.random() > 0.45) react();
  say([{ who: '她', text: line }]);
}

function onHotspot(id) {
  if (!state.started || state.busy) return;
  openHotspotAction(id);
}

function openHotspotAction(id) {
  if (!state.started || state.busy) return;
  if (id === 'tv') return openFocus('tv');
  if (id === 'toycar') {
    if (state.step === S.FIND_REMOTE) return openFocus('toycar');
    if (state.step < S.FIND_REMOTE) { toast('先去关电视。'); return; }
    return openFocus('toycar');
  }
  if (id === 'battery') {
    if (state.step === S.FIND_BATTERY) return openFocus('battery');
    toast('藤椅上好像放着什么东西。');
    return;
  }
  if (id === 'hourglass') {
    if (state.step === S.HOURGLASS) return openFocus('hourglass');
    toast('电视机上的沙漏，好像还没醒过来。');
    return;
  }
  if (id === 'book') {
    if (state.step === S.BOOK) return openFocus('book');
    if (state.step > S.BOOK) { toast('那本书已经看过了。'); return; }
    toast('书搭在藤椅的电池上，现在还不是翻开的时候。');
    return;
  }
  if (id === 'photo') return openFocus('photo');

}

function playDV() {
  state.busy = true;
  playCine({
    image: 'assets/game/memory-room.png',
    osd: 'PLAY ▶ 00:00:12',
    sub: '画面里，小时候的我趴在凉席上，对着镜头说：“妈妈，我错了，不要打我……下次一定考满分，我再也不玩游戏了。”',
    next: '录像结束',
    onDone: () => {
      state.step = S.HOURGLASS;
      setObjective(OBJECTIVES[S.HOURGLASS]);
      if (propEls.hourglass) propEls.hourglass.classList.add('is-glowing');
      state.busy = false;
      say(['录像结束了。', '那句话，我当年没有听懂。', '电视机上的沙漏，亮起了绿色的光。']);
    },
  });
}

function playHourglassMemory() {
  state.busy = true;
  playCine({
    image: 'assets/game/memory-desk.jpg',
    osd: 'MEM ▶ 2000.04.19',
    sub: '那一次我考了满分，举着卷子跑回家。妈妈只是看了一眼，说“知道了”。',
    next: '继续',
    onDone: () => {
      showPopup('“妈妈不要打我，我不玩游戏了，我下次一定考满分。”', () => {
        state.photoBlank = true;
        updatePhotoProp();
        state.step = S.PHOTO_BLANK;
        setObjective(OBJECTIVES[S.PHOTO_BLANK]);
        state.busy = false;
        say(['……这句话，我好像说过。', '墙上的全家福，爸爸的脸不见了。']);
      });
    },
  });
}

function playCine({ image, osd, sub, next, onDone }) {
  game.classList.add('is-cine');
  cineEl.hidden = false;
  cineImage.src = image;
  cineOsd.textContent = osd || '';
  cineSub.textContent = '';
  cineSub.classList.remove('is-in');
  cineNext.textContent = next || '继续';
  cineNext.hidden = true;
  let i = 0;
  clearInterval(playCine._t);
  setTimeout(() => {
    cineSub.classList.add('is-in');
    playCine._t = setInterval(() => {
      i += 1;
      cineSub.textContent = sub.slice(0, i);
      if (i >= sub.length) {
        clearInterval(playCine._t);
        cineNext.hidden = false;
      }
    }, 34);
  }, 700);
  cineNext.onclick = () => {
    clearInterval(playCine._t);
    cineEl.hidden = true;
    game.classList.remove('is-cine');
    onDone && onDone();
  };
}

function finishPhoto() {
  state.busy = true;
  state.step = S.ENDING;
  setObjective(OBJECTIVES[S.ENDING]);
  say([
    { who: '她', text: '终于完整了。' },
    { who: '她', text: '原来我一直都记得。' },
    { who: '她', text: '只是不敢想起来。' },
  ], () => {
    state.busy = false;
    goEnding();
  });
}

function goEnding() {
  flash.classList.add('is-on');
  setTimeout(() => {
    endingEl.hidden = false;
    endingLine.textContent = '“你以后要好好的。”';
    setTimeout(() => endingLine.classList.add('is-in'), 300);
    setTimeout(() => {
      endingLine.classList.remove('is-in');
      endingTitle.classList.add('is-in');
    }, 4200);
    setTimeout(() => flash.classList.remove('is-on'), 500);
  }, 400);
}

/* ----------------------------- gestures ----------------------------- */
class GestureController {
  constructor() {
    this.video = $('gestureVideo');
    this.overlay = $('gestureOverlay');
    this.ctx = this.overlay.getContext('2d');
    this.enabled = false;
    this.landmarker = null;
    this.lastEmit = 0;
    this.prevX = null;
    this.dirChanges = 0;
    this.lastDir = 0;
    this.lastMove = 0;
  }

  async enable() {
    if (this.enabled || this.pending) return;
    this.pending = true;
    try {
      gestureStatus.textContent = '请求摄像头权限…';
      const stream = await Promise.race([
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 } }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('camera timeout')), 9000)),
      ]);
      this.video.srcObject = stream;
      await this.video.play();
      gestureStatus.textContent = '载入手势模型…';
      const vision = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14');
      const fileset = await vision.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
      this.landmarker = await vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
          delegate: 'GPU',
        },
        numHands: 1,
        runningMode: 'VIDEO',
      });
      this.enabled = true;
      gestureStatus.textContent = '已开启 · 举起手试试';
      gestureDock.classList.add('is-live');
      gestureToggle.classList.add('is-live');
      this.loop();
    } catch (err) {
      console.warn('[gesture]', err);
      gestureStatus.textContent = '摄像头不可用 · 用模拟按钮';
      gestureDock.classList.remove('is-live');
      gestureToggle.classList.remove('is-live');
      gestureDock.classList.add('is-open');
    } finally {
      this.pending = false;
    }
  }

  loop() {
    if (!this.enabled) return;
    const v = this.video;
    if (v.readyState >= 2) {
      const now = performance.now();
      let res = null;
      try { res = this.landmarker.detectForVideo(v, now); } catch (e) { /* ignore */ }
      this.ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
      if (res && res.landmarks && res.landmarks.length) {
        this.draw(res.landmarks[0]);
        this.trackMotion(res.landmarks[0], now);
        const g = this.classify(res.landmarks[0]);
        if (g) this.emit(g, now);
      }
    }
    requestAnimationFrame(() => this.loop());
  }

  draw(lm) {
    const c = this.ctx;
    const w = this.overlay.width, h = this.overlay.height;
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(237,188,130,0.9)';
    for (const p of lm) {
      c.beginPath();
      c.arc(p.x * w, p.y * h, 2.4, 0, Math.PI * 2);
      c.fill();
    }
    c.strokeStyle = 'rgba(246,237,225,0.55)';
    c.lineWidth = 1.5;
    const links = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
    for (const [a, b] of links) {
      c.beginPath();
      c.moveTo(lm[a].x * w, lm[a].y * h);
      c.lineTo(lm[b].x * w, lm[b].y * h);
      c.stroke();
    }
  }

  classify(lm) {
    const tips = [8, 12, 16, 20];
    const pips = [6, 10, 14, 18];
    const ext = tips.map((t, i) => lm[t].y < lm[pips[i]].y - 0.015);
    const count = ext.filter(Boolean).length;
    if (count === 0) return 'fist';
    if (count === 1 && ext[0]) return 'point';
    if (count === 2 && ext[0] && ext[1]) return 'peace';
    return null;
  }

  trackMotion(lm, now) {
    const x = lm[9].x;
    if (this.prevX !== null) {
      const dx = x - this.prevX;
      if (Math.abs(dx) > 0.02) {
        const dir = Math.sign(dx);
        if (this.lastDir && dir !== this.lastDir && now - this.lastMove < 500) this.dirChanges += 1;
        this.lastDir = dir;
        this.lastMove = now;
        if (dx > 0.12 && this.emitSwipe !== true) { this.emitSwipe = true; this.emit('swipe', now); setTimeout(() => (this.emitSwipe = false), 1200); }
      }
      if (this.dirChanges >= 3 && now - this.lastMove < 700) {
        this.dirChanges = 0;
        this.emit('shake', now);
      }
      if (now - this.lastMove > 1200) this.dirChanges = 0;
    }
    this.prevX = x;
  }

  emit(g, now) {
    if (now - this.lastEmit < 900) return;
    this.lastEmit = now;
    handleGesture(g);
  }
}

const gestures = new GestureController();

function handleGesture(g) {
  if (!state.started) {
    if (g === 'point' && !crtDialog.hidden) { crtOk.click(); return; }
    if (g === 'point') { $('skipIntro').click(); return; }
    return;
  }
  const req = state.requiredGesture;
  if (req && g === req) {
    const btn = focusActions.querySelector('.focus-btn.is-primary');
    if (!focusEl.hidden && btn) { btn.click(); return; }
    if (g === 'point' && !crtDialog.hidden) { crtOk.click(); return; }
  }
  if (g === 'point' && !crtDialog.hidden) { crtOk.click(); return; }
  if (!focusEl.hidden) {
    if (req) toast(`这个动作需要 ${GESTURE_LABEL[req]}`);
    else toast('这里用不上这个手势');
    return;
  }
  toast('在道具上使用手势试试');
}

gestureHead.addEventListener('click', () => {
  gestureDock.classList.toggle('is-open');
  gestureHeadText.textContent = gestureDock.classList.contains('is-open') ? '手势识别' : '开启手势';
  if (gestureDock.classList.contains('is-open')) gestures.enable();
});

gestureToggle.addEventListener('click', () => {
  gestureDock.classList.add('is-open');
  gestureHeadText.textContent = '手势识别';
  gestures.enable();
});

document.querySelectorAll('.gesture-sim button').forEach((b) => {
  b.addEventListener('click', () => handleGesture(b.dataset.g));
});

/* ----------------------------- intro ----------------------------- */
const INTRO_LINES = [
  '凌晨两点十七分。',
  '办公室只剩下显示器的光。',
  '她趴在桌上，睡着了。',
];
let introIdx = 0;
let introTimer = null;

function typeIntro(text) {
  introLine.textContent = '';
  let i = 0;
  clearInterval(introTimer);
  introTimer = setInterval(() => {
    i += 1;
    introLine.textContent = text.slice(0, i);
    if (i >= text.length) clearInterval(introTimer);
  }, 55);
}

function runIntro() {
  typeIntro(INTRO_LINES[0]);
  const advance = () => {
    introIdx += 1;
    if (introIdx < INTRO_LINES.length) {
      typeIntro(INTRO_LINES[introIdx]);
      setTimeout(advance, 2300);
    } else {
      crtDialog.hidden = false;
    }
  };
  setTimeout(advance, 2600);
}

function startGame() {
  crtDialog.hidden = true;
  flash.classList.add('is-on');
  setTimeout(() => {
    introEl.classList.add('is-gone');
    roomScene.style.visibility = 'visible';
    state.started = true;
    state.step = S.TV_NO_REMOTE;
    setObjective(OBJECTIVES[S.TV_NO_REMOTE]);
    refreshHotspots();
    setTimeout(() => flash.classList.remove('is-on'), 250);
    setTimeout(() => {
      say(['……这是 2000 年。', '我的房间。']);
    }, 900);
  }, 600);
}

crtOk.addEventListener('click', startGame);
$('skipIntro').addEventListener('click', () => {
  clearInterval(introTimer);
  startGame();
});

/* ----------------------------- hotspots refresh ----------------------------- */
function refreshHotspots() {
  const s = state.step;
  const active = {
    tv: s >= S.TV_NO_REMOTE && s <= S.PLAY_DV,
    toycar: s === S.FIND_REMOTE,
    battery: s === S.FIND_BATTERY,
    hourglass: s === S.HOURGLASS,
    book: s >= S.BOOK && s <= S.PLACE,
    photo: s >= S.PHOTO_BLANK,
  };
  for (const [id, el] of Object.entries(hotspotEls)) {
    const on = !!active[id];
    el.classList.toggle('is-visible', on);
    el.classList.toggle('is-dim', !on);
    el.style.pointerEvents = on ? 'auto' : 'none';
  }
  if (propEls.battery) propEls.battery.classList.toggle('is-hidden', state.inventory.has('battery') || s > S.PLAY_DV);
  if (propEls.hourglass) propEls.hourglass.classList.toggle('is-glowing', s >= S.HOURGLASS);
  if (propEls.tv) propEls.tv.classList.toggle('is-off', state.tvOff);
  if (propEls.photo && state.photoBlank) updatePhotoProp();
}



/* ----------------------------- 手机全屏 / 横屏 ----------------------------- */
async function goFullscreen() {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    }
  } catch (err) { /* iOS 等不支持时忽略 */ }
  try {
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock('landscape');
    }
  } catch (err) { /* 需要用户手势或不支持时忽略 */ }
}

$('fsBtn')?.addEventListener('click', goFullscreen);
$('rotateGo')?.addEventListener('click', goFullscreen);

/* ----------------------------- hint / restart ----------------------------- */
$('hintBtn').addEventListener('click', () => {
  const hints = {
    [S.TV_NO_REMOTE]: '电视一直开着。先找找能关掉它的东西。',
    [S.FIND_REMOTE]: '遥控器被玩具车压住了，试着把它搬开。',
    [S.REMOTE_DEAD]: '回到电视前，用遥控器对准它按一下。',
    [S.DRAWER]: '电视柜的抽屉弹开了，看看里面。',
    [S.FIND_BATTERY]: '电池就在藤椅上，点它拿起来。',
    [S.TV_OFF]: '电池已经装进遥控器了，回到电视前按下电源键。',
    [S.PLAY_DV]: '电视已经关了，把 DV 片推进机器再按播放。',
    [S.HOURGLASS]: '点电视机上的沙漏，用 ☝ 一指翻转它。',
    [S.PHOTO_BLANK]: '墙上的全家福，爸爸的脸是空的。',
    [S.BOOK]: '去藤椅，翻开搭在电池上的《爱弥儿》。',
    [S.PLACE]: '把找到的碎片放回全家福。',
  };
  toast(hints[state.step] || '继续吧。');
});

$('restartBtn').addEventListener('click', () => location.reload());
$('restartGame').addEventListener('click', () => location.reload());

/* ----------------------------- boot ----------------------------- */
function loadBuffer(url, onProgress) {
  return fetch(url).then(async (res) => {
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
    for (const c of chunks) { out.set(c, off); off += c.length; }
    return out.buffer;
  });
}

async function boot() {
  buildRoomProps();
  layoutRoom();
  refreshHotspots();
  requestAnimationFrame(tick);

  try {
    const buf = await loadBuffer('assets/character.glb', (p) => {
      const pct = Math.max(2, Math.round(p * 100));
      loaderBar.style.width = `${pct}%`;
      loaderPct.textContent = `${pct}%`;
    });
    loaderPct.textContent = '解析模型…';
    new GLTFLoader().parse(buf, '', setupCharacter, (err) => { throw err; });
  } catch (err) {
    console.error(err);
    loaderPct.textContent = '模型加载失败';
    loader.classList.add('is-done');
    setTimeout(runIntro, 400);
  }
}

window.addEventListener('resize', layoutRoom);


window.__game = { state, focus: openFocus, gesture: handleGesture, steps: S, popup: showPopup };
boot();
