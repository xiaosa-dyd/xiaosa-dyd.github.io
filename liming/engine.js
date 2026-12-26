'use strict';
/* ============================================================
   黎明之下 (BEFORE DAWN) —— 引擎层 v2
   PBR 材质 / 程序化贴图 / 实时阴影 / 高画质渲染
   玩家控制：蹲、趴、左右探头、开镜、腰射
   ============================================================ */

let scene, camera, renderer, clock, sunLight, fillLight, interiorLight, indoorAmb;
const world = { boxes: [], map: null, group: null, size: 0, water: null };
const keys = Object.create(null);
let pointerLocked = false;
let inputEnabled = false;
let botRaycastFn = null;

const hooks = {
  onDamage: null, onKill: null, onShot: null, onReload: null, onPickup: null,
  onDeath: null, onTick: null, onKey: null, onUnlock: null, onLock: null
};

const QP = (typeof location !== 'undefined' && location.search) ? new URLSearchParams(location.search) : null;
const LOW_Q = !!(QP && QP.get('q') === 'low');

const Engine3 = {
  settings: { sens: 1.0, volume: 0.55, fov: 80, quality: 'high', res: '1080', fsr: 'quality', shake: true }
};

/* ---------------- 玩家状态 ---------------- */
const P = {
  pos: new THREE.Vector3(0, 0, 0),
  vel: new THREE.Vector3(0, 0, 0),
  yaw: 0, pitch: 0,
  hp: 100, armor: 0, maxHp: 100, alive: true,
  grounded: true, crouch: false, prone: false, sprinting: false,
  lean: 0, leanTarget: 0,
  radius: 0.42, height: 1.78, eye: 1.62, eyeNow: 1.62,
  slots: [], slot: 0, switchT: 0,
  fireCd: 0, reloadT: 0, reloadTotal: 0, ads: 0, adsWant: 0,
  recoilP: 0, recoilY: 0, spreadKick: 0,
  bobT: 0, stepPhase: 0, dip: 0, dipV: 0, jumpT: 0, jumpBuffer: 0, coyote: 0.1, spacePrev: false,
  searchT: 0, searchCb: null,
  skillCd: [0, 0, 0], sprintT: 0, adrenT: 0, meleeT: 0,
  kills: 0, shots: 0, hits: 0, headshots: 0,
  money: 0, meds: 1, carry: 0, roundKills: 0,
  shake: 0, hurtFlash: 0, invuln: 0,
  hasBomb: false, extraAmmo: {}
};

/* ============================================================
   渲染初始化
   ============================================================ */
function detectGPU() {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) return String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    return String(gl.getParameter(gl.RENDERER) || '');
  } catch (e) { return ''; }
}

/* 画质档位：影子分辨率 / 渲染倍率上限 / 各向异性过滤 */
const QUALITY = {
  low: { shadow: 0, cap: 1.0, aniso: 1, label: '低' },
  mid: { shadow: 1024, cap: 1.25, aniso: 4, label: '中' },
  high: { shadow: 2048, cap: 1.7, aniso: 8, label: '高' },
  ultra: { shadow: 4096, cap: 2.0, aniso: 16, label: '极高' }
};

/* 超分辨率（FSR 风格）：以低于屏幕的分辨率渲染，再由 GPU 放大 + 锐化，换帧数 */
function fsrScale() {
  const f = Engine3.settings.fsr || 'off';
  return f === 'quality' ? 0.85 : (f === 'balanced' ? 0.72 : (f === 'performance' ? 0.58 : 1));
}

function setResolution(r) {
  Engine3.settings.res = r;
  applyRenderQuality(Engine3.settings.quality);
}

function setFsr(f) {
  Engine3.settings.fsr = f;
  applyRenderQuality(Engine3.settings.quality);
}

function applyRenderQuality(q) {
  const cfg = QUALITY[q] || QUALITY.mid;
  Engine3.settings.quality = q;
  if (!renderer) return;
  const dpr = window.devicePixelRatio || 1;
  const resCap = Engine3.settings.res === '4k' ? 2 : 1.25;
  const pr = Math.min(dpr, Math.min(cfg.cap, resCap)) * fsrScale();
  renderer.setPixelRatio(Math.max(0.5, pr));
  renderer.shadowMap.enabled = cfg.shadow > 0;
  renderer.shadowMap.type = cfg.shadow >= 2048 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  if (sunLight) {
    const sm = cfg.shadow || 512;
    sunLight.shadow.mapSize.set(sm, sm);
    if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
    sunLight.castShadow = cfg.shadow > 0;
  }
  if ('toneMappingExposure' in renderer) renderer.toneMappingExposure = (q === 'ultra' || q === 'high') ? 1.0 : 0.94;
  if (renderer.domElement) {
    /* 低分辨率放大后用一点对比度/饱和补偿，边缘不至于糊成一片 */
    const on = (Engine3.settings.fsr || 'off') !== 'off';
    renderer.domElement.style.filter = on ? 'contrast(1.07) saturate(1.05)' : 'none';
  }
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (scene) {
    const aniso = Math.min(cfg.aniso, renderer.capabilities.getMaxAnisotropy());
    scene.traverse(function (o) {
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : null;
      if (mats) mats.forEach(function (m) {
        if (!m) return;
        if (m.map) { m.map.anisotropy = aniso; m.map.needsUpdate = true; }
        m.needsUpdate = true;
      });
    });
  }
}

function initEngine() {
  const holder = document.getElementById('game');
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', stencil: false });
  renderer.setPixelRatio(LOW_Q ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if ('outputEncoding' in renderer) renderer.outputEncoding = THREE.sRGBEncoding;
  if ('toneMapping' in renderer) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
  }
  holder.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(80, window.innerWidth / window.innerHeight, 0.05, 4200);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  /* 环境光：天空 / 地面反射色 */
  const hemi = new THREE.HemisphereLight(0xdce9ff, 0x6a727a, 0.42);
  scene.add(hemi);

  /* 主光 + 阴影 */
  sunLight = new THREE.DirectionalLight(0xfff1da, 0.95);
  sunLight.position.set(70, 120, 50);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  const d = 95;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 420;
  sunLight.shadow.bias = -0.0012;
  sunLight.shadow.normalBias = 0.035;
  scene.add(sunLight);
  scene.add(sunLight.target);

  /* 室内补光：角色进入建筑时自动点亮头顶，屋里不再漆黑 */
  interiorLight = new THREE.PointLight(0xffeccc, 0, 26, 2);
  interiorLight.visible = false;
  scene.add(interiorLight);

  /* 环境补光，压掉纯阴影区的死黑 */
  scene.add(new THREE.AmbientLight(0xc4d2e0, 0.30));
  /* 室内图专用补光（平时强度 0，进室内地图才点亮） */
  indoorAmb = new THREE.AmbientLight(0xbcc9d6, 0);
  scene.add(indoorAmb);

  /* 补光（无阴影） */
  fillLight = new THREE.DirectionalLight(0x9dc0e0, 0.12);
  fillLight.position.set(-80, 40, -60);
  scene.add(fillLight);

  /* 显卡检测 + 画质分档 */
  Engine3.gpu = detectGPU();
  Engine3.soft = /swiftshader|software|llvmpipe|basic render|microsoft basic/i.test(Engine3.gpu || '');
  var initialQ = (LOW_Q || Engine3.soft) ? 'low' : (Engine3.settings.quality || 'mid');
  applyRenderQuality(initialQ);
  clock = new THREE.Clock();
  window.addEventListener('resize', onResize);
  bindInput();
  initEffects();
  AudioSys.init();
}

function onResize() {
  if (!renderer) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

/* ============================================================
   程序化贴图
   ============================================================ */
const texCache = new Map();
function hexStr(c) { return '#' + new THREE.Color(c).getHexString(); }

function makeTexture(kind, color, seed) {
  const S = 192;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = hexStr(color);
  g.fillRect(0, 0, S, S);

  /* 颗粒噪点 */
  const img = g.getImageData(0, 0, S, S);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * (kind === 'snow' ? 6 : (kind === 'ground' ? 9 : (kind === 'sand' ? 12 : 18)));
    d[i] = clamp(d[i] + n, 0, 255);
    d[i + 1] = clamp(d[i + 1] + n, 0, 255);
    d[i + 2] = clamp(d[i + 2] + n, 0, 255);
  }
  g.putImageData(img, 0, 0);

  if (kind === 'container') {
    for (let x = 0; x < S; x += 10) {
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x, 0, 3, S);
      g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(x + 4, 0, 2, S);
    }
    for (let i = 0; i < 26; i++) {
      g.fillStyle = 'rgba(120,60,25,' + (0.04 + Math.random() * 0.12) + ')';
      g.fillRect(Math.random() * S, Math.random() * S, 6 + Math.random() * 26, 3 + Math.random() * 14);
    }
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 4; g.strokeRect(2, 2, S - 4, S - 4);
  } else if (kind === 'wood') {
    for (let y = 0; y < S; y += 22) {
      g.fillStyle = 'rgba(0,0,0,0.30)'; g.fillRect(0, y, S, 3);
      g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, y + 3, S, 2);
    }
    for (let i = 0; i < 30; i++) {
      g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 1;
      const y = Math.random() * S;
      g.beginPath(); g.moveTo(0, y); g.lineTo(S, y + (Math.random() - 0.5) * 8); g.stroke();
    }
  } else if (kind === 'metal') {
    for (let i = 0; i < 60; i++) {
      g.fillStyle = 'rgba(255,255,255,' + (0.02 + Math.random() * 0.06) + ')';
      g.fillRect(Math.random() * S, Math.random() * S, 20 + Math.random() * 50, 1);
    }
    for (let i = 0; i < 18; i++) {
      g.fillStyle = 'rgba(120,70,30,' + (0.05 + Math.random() * 0.12) + ')';
      g.beginPath(); g.arc(Math.random() * S, Math.random() * S, 3 + Math.random() * 9, 0, 7); g.fill();
    }
  } else if (kind === 'concrete' || kind === 'ground') {
    for (let y = 0; y < S; y += 48) {
      g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(0, y, S, 2);
    }
    for (let x = 0; x < S; x += 64) {
      g.fillStyle = 'rgba(0,0,0,0.1)'; g.fillRect(x, 0, 2, S);
    }
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = 'rgba(0,0,0,' + (0.04 + Math.random() * 0.08) + ')'; g.lineWidth = 1 + Math.random();
      g.beginPath();
      let x = Math.random() * S, y = Math.random() * S;
      g.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (Math.random() - 0.5) * 26; y += (Math.random() - 0.5) * 26; g.lineTo(x, y); }
      g.stroke();
    }
  } else if (kind === 'sand' || kind === 'sandbag') {
    for (let i = 0; i < 260; i++) {
      g.fillStyle = 'rgba(255,235,190,' + (0.02 + Math.random() * 0.07) + ')';
      g.fillRect(Math.random() * S, Math.random() * S, 2, 2);
    }
    if (kind === 'sandbag') {
      for (let y = 0; y < S; y += 32) {
        g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, y, S, 2);
        for (let x = 0; x < S; x += 40) {
          g.fillStyle = 'rgba(0,0,0,0.14)';
          g.fillRect(x + (y / 32 % 2) * 20, y, 2, 32);
        }
      }
    }
  } else if (kind === 'snow') {
    for (let i = 0; i < 90; i++) {
      g.fillStyle = 'rgba(255,255,255,' + (0.08 + Math.random() * 0.15) + ')';
      g.beginPath(); g.arc(Math.random() * S, Math.random() * S, 4 + Math.random() * 16, 0, 7); g.fill();
    }
  } else if (kind === 'rock') {
    for (let i = 0; i < 70; i++) {
      g.fillStyle = 'rgba(0,0,0,' + (0.04 + Math.random() * 0.12) + ')';
      g.beginPath(); g.arc(Math.random() * S, Math.random() * S, 2 + Math.random() * 10, 0, 7); g.fill();
    }
  }

  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if ('encoding' in t) t.encoding = THREE.sRGBEncoding;
  t.userData.seed = seed;
  return t;
}

function getTexture(kind, color) {
  const key = kind + '_' + color;
  if (!texCache.has(key)) texCache.set(key, makeTexture(kind, color));
  return texCache.get(key);
}

/* ---------------- 材质 ---------------- */
const matCache = new Map();
function getMat(color, kind) {
  const key = color + '_' + (kind || 'wall');
  if (matCache.has(key)) return matCache.get(key);

  const tex = getTexture(kind || 'concrete', color);
  let rough = 0.92, metal = 0.04;
  if (kind === 'metal') { rough = 0.52; metal = 0.18; }
  else if (kind === 'container') { rough = 0.68; metal = 0.10; }
  else if (kind === 'tank') { rough = 0.55; metal = 0.14; }
  else if (kind === 'crate') { rough = 0.9; metal = 0.02; }
  else if (kind === 'rock') { rough = 0.98; metal = 0.0; }
  else if (kind === 'sandbag') { rough = 0.96; metal = 0.0; }

  const m = new THREE.MeshStandardMaterial({
    map: tex, roughness: rough, metalness: metal,
    flatShading: kind === 'rock'
  });
  matCache.set(key, m);
  return m;
}

const GEO_BOX = new THREE.BoxGeometry(1, 1, 1);
const GEO_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const GEO_ROCK = new THREE.IcosahedronGeometry(0.5, 0);

/* ============================================================
   地图构建
   ============================================================ */
function loadMap(def) {
  if (world.group) {
    scene.remove(world.group);
  }
  world.boxes.length = 0;
  world.group = new THREE.Group();
  world.map = def;
  world.size = def.size;
  world.water = def.water || null;

  const col = def.colors;
  scene.background = new THREE.Color(col.sky);
  /* 室内图：雾更近、室外图按图幅放大 */
  scene.fog = new THREE.Fog(col.fog, def.indoor ? 70 : 95, col.fogFar || 240);
  if (sunLight) sunLight.color.setHex(col.sun || 0xffeccd);
  if (indoorAmb) indoorAmb.intensity = def.indoor ? 0.78 : 0;
  if (sunLight) sunLight.intensity = def.indoor ? 0.16 : 0.95;

  /* 天穹：半径随图幅放大，2000×2000 的图也不会穿帮 */
  const skyR = Math.max(700, def.size * 1.25);
  const skyGeo = new THREE.SphereGeometry(skyR, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      cTop: { value: new THREE.Color(col.sky) },
      cMid: { value: new THREE.Color(col.fog) },
      cBot: { value: new THREE.Color(col.ground).lerp(new THREE.Color(col.sky), 0.35) }
    },
    vertexShader: 'varying float vY; void main(){ vY = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cBot; varying float vY; void main(){ float t = clamp(vY,0.0,1.0); vec3 c = t<0.5 ? mix(cBot,cMid,t*2.0) : mix(cMid,cTop,(t-0.5)*2.0); gl_FragColor = vec4(c,1.0); }'
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  world.group.add(sky);

  /* 太阳 */
  const sunTex = (function () {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const gx = c.getContext('2d');
    const grd = gx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,250,230,1)');
    grd.addColorStop(0.25, 'rgba(255,225,160,0.65)');
    grd.addColorStop(1, 'rgba(255,190,110,0)');
    gx.fillStyle = grd; gx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  sunSprite.scale.set(70, 70, 1);
  const sunK = Math.max(1, def.size / 300);
  sunSprite.position.set(430 * sunK, 330 * sunK, 300 * sunK);
  world.group.add(sunSprite);

  /* 地面（带贴图） */
  const gTex = makeTexture(def.id === 'dune' ? 'sand' : (def.id === 'snow' ? 'snow' : 'ground'), col.ground);
  const tile = def.id === 'snow' ? 5 : 3.2;
  const rep = Math.max(10, Math.round(def.size * 3 / tile));
  gTex.repeat.set(rep, rep);
  gTex.anisotropy = 4;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(def.size * 3, def.size * 3),
    new THREE.MeshStandardMaterial({ map: gTex, roughness: 0.95, metalness: 0.02, color: 0xffffff })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  world.group.add(ground);

  /* 水面 */
  if (def.water) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(420, def.size * 2),
      new THREE.MeshStandardMaterial({ color: 0x16303c, roughness: 0.15, metalness: 0.6, transparent: true, opacity: 0.94 }));
    w.rotation.x = -Math.PI / 2;
    w.position.set(def.water.x + 210, def.water.level, 0);
    world.group.add(w);
    addCollider(def.water.x + 3, 0, 6, def.size * 2, 3);
  }

  /* 静态物件：同材质合并成一个网格，1000 个方块只占十几条 drawcall */
  const useShadow = renderer.shadowMap.enabled;
  mergeBlocks(def, useShadow);

  world.buildings = def.buildings || [];
  buildInteriorLamps();
  if (def.indoor) buildIndoorLights(def);

  /* 程序化道具散布：油桶 / 木箱 / 托盘 / 轮胎 / 碎石，撑起场景细节 */
  scatterProps(def);

  scene.add(world.group);
}

function mergeBlocks(def, useShadow) {
  /* 静态方块按「颜色 + 材质 + 几何」分桶，每桶一个 InstancedMesh：
     一张 2000×2000 的室内图 3000 个方块也只占十几条 drawcall，且不会因为几何合并出错 */
  const buckets = new Map();
  const mtx = new THREE.Matrix4();
  const vPos = new THREE.Vector3(), vQuat = new THREE.Quaternion(), vScl = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  def.blocks.forEach(function (b) {
    let w = b.w, d = b.d;
    const rot = b.rot || 0;
    if (Math.abs(Math.sin(rot)) > 0.7) { const t = w; w = d; d = t; }
    const geoType = b.round ? 'c' : (b.kind === 'rock' ? 'r' : 'b');
    const key = b.color + '|' + (b.kind || 'wall') + '|' + geoType;
    let g = buckets.get(key);
    if (!g) { g = { color: b.color, kind: b.kind || 'wall', geoType: geoType, items: [] }; buckets.set(key, g); }
    g.items.push({ x: b.x, y: b.y + b.h / 2, z: b.z, w: w, h: b.h, d: d, rot: rot });
    addCollider(b.x, b.z, w, d, b.h, b.y);
  });

  buckets.forEach(function (g) {
    const base = g.geoType === 'c' ? GEO_CYL : (g.geoType === 'r' ? GEO_ROCK : GEO_BOX);
    const mat = getMat(g.color, g.kind);
    const geo = base.clone();
    const im = new THREE.InstancedMesh(geo, mat, g.items.length);
    g.items.forEach(function (it, i) {
      vPos.set(it.x, it.y, it.z);
      vQuat.setFromAxisAngle(up, it.rot);
      vScl.set(it.w, it.h, it.d);
      mtx.compose(vPos, vQuat, vScl);
      im.setMatrixAt(i, mtx);
    });
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = useShadow;
    im.receiveShadow = useShadow;
    im.frustumCulled = false;
    world.group.add(im);
  });
}

/* 把一个 Group 里所有「标准材质」子网格烘焙成单网格（顶点色），drawcall 直接砍掉九成
   用于物资箱 / 尸体盒这种实例很多的小模型 */
let bakedMat = null;
function bakeGroupMeshes(g) {
  if (!bakedMat) bakedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.18 });
  const parts = [];
  g.children.slice().forEach(function (o) {
    if (o.isMesh && o.material && o.material.isMeshStandardMaterial) parts.push(o);
  });
  if (parts.length < 2) return g;
  let total = 0;
  const geos = [];
  parts.forEach(function (p) {
    let geo = p.geometry.clone();
    if (geo.index) { const nd = geo.toNonIndexed(); geo.dispose(); geo = nd; }
    p.updateMatrix();
    geo.applyMatrix4(p.matrix);
    const cnt = geo.attributes.position.count;
    const col = new Float32Array(cnt * 3);
    const c = p.material.color || new THREE.Color(0x888888);
    for (let i = 0; i < cnt; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(geo);
    total += cnt;
    g.remove(p);
  });
  if (!geos.length) return g;
  const posArr = new Float32Array(total * 3), nrmArr = new Float32Array(total * 3);
  const uvArr = new Float32Array(total * 2), colArr = new Float32Array(total * 3);
  let off = 0;
  geos.forEach(function (geo) {
    posArr.set(geo.attributes.position.array, off * 3);
    nrmArr.set(geo.attributes.normal.array, off * 3);
    if (geo.attributes.uv) uvArr.set(geo.attributes.uv.array, off * 2);
    colArr.set(geo.attributes.color.array, off * 3);
    off += geo.attributes.position.count;
    geo.dispose();
  });
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(nrmArr, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  merged.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  merged.computeBoundingSphere();
  const mesh = new THREE.Mesh(merged, bakedMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return g;
}

function buildInteriorLamps() {
  const list = world.buildings || [];
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffeccb });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    const n = Math.max(1, Math.round(b.w * b.d / 150));
    for (let k = 0; k < n; k++) {
      const lx = b.x + (k % 2 ? 1 : -1) * b.w * 0.22;
      const lz = b.z + ((k / 2 | 0) % 2 ? 1 : -1) * b.d * 0.22;
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.5), lampMat);
      lamp.position.set(lx, b.h - 0.5, lz);
      world.group.add(lamp);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 4.5), glowMat);
      glow.rotation.x = -Math.PI / 2;
      glow.position.set(lx, b.h - 0.58, lz);
      world.group.add(glow);
    }
  }
}

/* 室内大图（安全区）：顶灯阵列 + 少量真实点光，避免屋里一片死黑 */
function buildIndoorLights(def) {
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff1d4 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffe3ad, transparent: true, opacity: 0.10, depthWrite: false, side: THREE.DoubleSide });
  const pts = [];
  const span = def.size * 0.9;
  const step = Math.max(200, Math.round(def.size / 6));
  for (let x = -span / 2; x <= span / 2; x += step) {
    for (let z = -span / 2; z <= span / 2; z += step) pts.push([x, z]);
  }
  /* 顶灯与地面光晕用 InstancedMesh，几十盏灯也只有 2 条 drawcall */
  const lampGeo = new THREE.BoxGeometry(11, 0.6, 2.6);
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, pts.length);
  const glowGeo = new THREE.PlaneGeometry(30, 30);
  const glows = new THREE.InstancedMesh(glowGeo, glowMat, pts.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qx = new THREE.Quaternion();
  qx.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  pts.forEach(function (p, i) {
    m4.compose(new THREE.Vector3(p[0], 14.4, p[1]), q, new THREE.Vector3(1, 1, 1));
    lamps.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3(p[0], 14.0, p[1]), qx, new THREE.Vector3(1, 1, 1));
    glows.setMatrixAt(i, m4);
  });
  lamps.instanceMatrix.needsUpdate = true;
  glows.instanceMatrix.needsUpdate = true;
  world.group.add(lamps);
  /* 光晕叠层在集显上很吃填充率，室内只留顶灯本体 */
  glows.visible = false;
  const spots = [[-640, -640], [640, -640], [-640, 640], [640, 640], [0, 0], [0, -760], [0, 760]];
  spots.forEach(function (p) {
    const l = new THREE.PointLight(0xffe8c0, 0.85, Math.round(def.size * 0.45), 2);
    l.position.set(p[0], 11.5, p[1]);
    world.group.add(l);
  });
}

function hashSeed(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function mkRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function spotFree(x, z, r) {
  const half = world.size / 2 - 5;
  if (Math.abs(x) > half || Math.abs(z) > half) return false;
  const sp = world.map.spawn;
  if (sp && Math.hypot(x - sp.x, z - sp.z) < 13) return false;
  for (let i = 0; i < world.boxes.length; i++) {
    const b = world.boxes[i];
    if (x + r > b.minX - 0.7 && x - r < b.maxX + 0.7 && z + r > b.minZ - 0.7 && z - r < b.maxZ + 0.7) return false;
  }
  return true;
}

function scatterProps(def) {
  const R = mkRng(hashSeed(def.id + '_props'));
  const useShadow = renderer.shadowMap.enabled;
  const dark = new THREE.MeshStandardMaterial({ color: 0x22262a, roughness: 0.9, metalness: 0.05 });
  const blackish = new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 0.95, metalness: 0.02 });
  const palette = {
    rust: { barrel: [0x5a6b4a, 0x8a4a2a, 0x4a5a6a], crate: 0x6b5439, rock: 0x4a4f54 },
    dune: { barrel: [0x7a6a4a, 0x9a6a3a, 0x6a6f5a], crate: 0x7a6446, rock: 0x8a7a5e },
    snow: { barrel: [0x7f8a96, 0x8a6a4a, 0x5a6672], crate: 0x6a7b88, rock: 0x9aa6b2 }
  }[def.id] || { barrel: [0x5a6b4a], crate: 0x6b5439, rock: 0x4a4f54 };

  function addMesh(geo, mat, x, y, z, sx, sy, sz, ry) {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    if (ry) m.rotation.y = ry;
    m.castShadow = useShadow;
    m.receiveShadow = useShadow;
    world.group.add(m);
    return m;
  }

  const total = def.size > 1500 ? 90 : (def.size > 500 ? 210 : 130);
  let placed = 0;
  for (let attempt = 0; attempt < total * 6 && placed < total; attempt++) {
    const x = (R() - 0.5) * (world.size - 12);
    const z = (R() - 0.5) * (world.size - 12);
    const roll = R();
    const rot = R() * Math.PI * 2;

    if (roll < 0.3) {
      /* 油桶（可当掩体） */
      const r = 0.34, h = 0.95;
      if (!spotFree(x, z, r + 0.4)) continue;
      const c = palette.barrel[(R() * palette.barrel.length) | 0];
      addMesh(GEO_CYL, getMat(c, 'tank'), x, h / 2, z, r * 2, h, r * 2, rot);
      addMesh(GEO_CYL, blackish, x, h * 0.92, z, r * 1.9, 0.06, r * 1.9, rot);
      addCollider(x, z, r * 1.8, r * 1.8, h);
    } else if (roll < 0.55) {
      /* 木箱 */
      const s = 0.85 + R() * 0.55;
      if (!spotFree(x, z, s * 0.8)) continue;
      addMesh(GEO_BOX, getMat(palette.crate, 'crate'), x, s / 2, z, s, s, s, rot);
      addCollider(x, z, s, s, s);
    } else if (roll < 0.72) {
      /* 托盘（矮，可跨） */
      if (!spotFree(x, z, 0.8)) continue;
      addMesh(GEO_BOX, getMat(0x7a6242, 'wood'), x, 0.07, z, 1.25, 0.14, 0.95, rot);
    } else if (roll < 0.85) {
      /* 轮胎堆 */
      if (!spotFree(x, z, 0.9)) continue;
      for (let k = 0; k < 2 + ((R() * 3) | 0); k++) {
        addMesh(GEO_CYL, dark, x + (R() - 0.5) * 0.12, 0.14 + k * 0.28, z + (R() - 0.5) * 0.12, 0.82, 0.27, 0.82, R() * 3);
      }
      addCollider(x, z, 0.9, 0.9, 0.9);
    } else {
      /* 碎石堆 / 雪堆 */
      const s = 0.7 + R() * 1.5;
      if (!spotFree(x, z, s * 0.6)) continue;
      addMesh(GEO_ROCK, getMat(palette.rock, 'rock'), x, s * 0.32, z, s, s * 0.8, s * 1.15, rot);
      if (s > 1.15) addCollider(x, z, s * 0.9, s, s * 0.7);
    }
    placed++;
  }
}

function addCollider(x, z, w, d, h, y) {
  y = y || 0;
  world.boxes.push({
    minX: x - w / 2, maxX: x + w / 2,
    minZ: z - d / 2, maxZ: z + d / 2,
    minY: y, maxY: y + h
  });
}

/* ============================================================
   射线 / 碰撞
   ============================================================ */
function rayBox(ox, oy, oz, dx, dy, dz, b) {
  let tmin = 0, tmax = 1e9;
  if (Math.abs(dx) < 1e-8) { if (ox < b.minX || ox > b.maxX) return -1; }
  else {
    let t1 = (b.minX - ox) / dx, t2 = (b.maxX - ox) / dx;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
  }
  if (Math.abs(dy) < 1e-8) { if (oy < b.minY || oy > b.maxY) return -1; }
  else {
    let t1 = (b.minY - oy) / dy, t2 = (b.maxY - oy) / dy;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
  }
  if (Math.abs(dz) < 1e-8) { if (oz < b.minZ || oz > b.maxZ) return -1; }
  else {
    let t1 = (b.minZ - oz) / dz, t2 = (b.maxZ - oz) / dz;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
  }
  if (tmax < tmin || tmax < 0) return -1;
  return tmin;
}

function rayWorld(origin, dir, maxDist) {
  let best = maxDist, hit = false;
  const ox = origin.x, oy = origin.y, oz = origin.z;
  const dx = dir.x, dy = dir.y, dz = dir.z;
  for (let i = 0; i < world.boxes.length; i++) {
    const t = rayBox(ox, oy, oz, dx, dy, dz, world.boxes[i]);
    if (t >= 0 && t < best) { best = t; hit = true; }
  }
  return hit ? best : -1;
}

function losClear(from, to) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (len < 0.001) return true;
  return rayWorld(from, { x: dx / len, y: dy / len, z: dz / len }, Math.max(0.1, len - 0.15)) < 0;
}

function blocking(x, z, r, feetY, headY) {
  for (let i = 0; i < world.boxes.length; i++) {
    const b = world.boxes[i];
    if (b.maxY <= feetY + 0.62) continue;
    if (b.minY >= headY) continue;
    if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) return b;
  }
  return null;
}

function groundAt(x, z, fromY) {
  let g = 0;
  for (let i = 0; i < world.boxes.length; i++) {
    const b = world.boxes[i];
    if (b.maxY > fromY) continue;
    if (x > b.minX - 0.3 && x < b.maxX + 0.3 && z > b.minZ - 0.3 && z < b.maxZ + 0.3) {
      if (b.maxY > g) g = b.maxY;
    }
  }
  return g;
}

function moveWithCollision(pos, dx, dz, radius, headY) {
  const feet = pos.y;
  if (dx !== 0) {
    pos.x += dx;
    let b = blocking(pos.x, pos.z, radius, feet, headY);
    let guard = 0;
    while (b && guard++ < 4) {
      if (dx > 0) pos.x = b.minX - radius - 0.001; else pos.x = b.maxX + radius + 0.001;
      b = blocking(pos.x, pos.z, radius, feet, headY);
      if (guard > 2) break;
    }
  }
  if (dz !== 0) {
    pos.z += dz;
    let b = blocking(pos.x, pos.z, radius, feet, headY);
    let guard = 0;
    while (b && guard++ < 4) {
      if (dz > 0) pos.z = b.minZ - radius - 0.001; else pos.z = b.maxZ + radius + 0.001;
      b = blocking(pos.x, pos.z, radius, feet, headY);
      if (guard > 2) break;
    }
  }
  const lim = world.size / 2 - 1.2;
  pos.x = clamp(pos.x, -lim, lim);
  pos.z = clamp(pos.z, -lim, lim);
}

/* ============================================================
   输入
   ============================================================ */
/* ---------------- 战术技能（X / C / V） ---------------- */
const SKILL_DEF = [
  { key: 'x', label: '战术冲刺', cd: 22, desc: '4 秒内移速 +60%' },
  { key: 'c', label: '肾上腺素', cd: 30, desc: '回血 30，6 秒内射速 +18%' },
  { key: 'v', label: '应急修补', cd: 40, desc: '修复护甲 +45' }
];

function useSkill(i) {
  if (!P.alive || !inputEnabled) return false;
  const d = SKILL_DEF[i];
  if (!d) return false;
  if ((P.skillCd[i] || 0) > 0) { AudioSys.dry(); return false; }
  P.skillCd[i] = d.cd;
  if (i === 0) P.sprintT = 4;
  if (i === 1) { P.adrenT = 6; P.hp = Math.min(100, P.hp + 30); }
  if (i === 2) { P.armor = Math.min(P.armorMax || 100, (P.armor || 0) + 45); }
  AudioSys.click();
  if (hooks.onSkill) hooks.onSkill(i, d);
  return true;
}

function bindInput() {
  window.addEventListener('keydown', function (e) {
    const raw = e.key.toLowerCase();
    const k = (window.KB && KB.toLogical) ? KB.toLogical(raw) : raw;
    if ([' ', 'tab'].indexOf(k) >= 0) e.preventDefault();
    if (keys[k]) { /* 连发键不重复触发 */ }
    keys[k] = true;
    if (k === 'r') tryReload();
    const medOpen = !!window.__medOpen;
    if (k === '1' && !medOpen) switchSlot(0);
    if (k === '2' && !medOpen) switchSlot(1);
    if (k === '3' && !medOpen) switchSlot(2);
    if (k === 'z' && inputEnabled) toggleProne();
    if (hooks.onKey) hooks.onKey(k, e);
  });
  window.addEventListener('keyup', function (e) {
    const raw = e.key.toLowerCase();
    keys[(window.KB && KB.toLogical) ? KB.toLogical(raw) : raw] = false;
  });

  const cv = renderer.domElement;
  /* 开火绑在 window 上：HUD 的手部/准星 canvas 覆盖层也不会吞掉点击 */
  function uiHit(t) {
    return !!(t && t.closest && t.closest('button,#inv,#meds,#loot,#keys,#pause,#shop,#wh,.obox,.medpanel'));
  }
  window.addEventListener('mousedown', function (e) {
    if (uiHit(e.target)) return;
    if (!pointerLocked && !P.freeLook) { requestLock(true); return; }
    if (e.button === 0) {
      keys['mouse0'] = true; P.trigger = true;
      /* 按下立刻打一枪：极短点击（自动化/触控板）不会因为跨帧漏掉；射速节流在 tryFire 里 */
      const d0 = curDef();
      if (d0 && inputEnabled) {
        if (!d0.auto) { if (!P.semiLatch) { tryFire(); P.semiLatch = true; } }
        else tryFire();
      }
    }
    if (e.button === 2) { P.adsWant = 1; }
  });
  window.addEventListener('mouseup', function (e) {
    if (e.button === 0) { keys['mouse0'] = false; P.trigger = false; }
    if (e.button === 2) { P.adsWant = 0; }
  });
  window.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('wheel', function (e) {
    if (!pointerLocked && !P.freeLook) return;
    if (!inputEnabled || uiHit(e.target)) return;
    e.preventDefault();
    if (hooks.onWheel) hooks.onWheel(e.deltaY > 0 ? 1 : -1);
  }, { passive: false });
  document.addEventListener('mousemove', function (e) {
    if (!inputEnabled) return;
    /* 鼠标锁不上时（内嵌浏览器 / 策略拦截）退化为“指针在窗口里移动也能转身” */
    if (!pointerLocked && !P.freeLook) return;
    const zoomFactor = 1 / (1 + (curDef() ? (curDef().zoom - 1) * P.ads : 0));
    const s = 0.0021 * (Engine3.settings.sens || 1) * zoomFactor * (pointerLocked ? 1 : 0.85);
    P.yaw -= e.movementX * s;
    P.pitch -= e.movementY * s;
    P.pitch = clamp(P.pitch, -1.45, 1.45);
    if (P.yaw > Math.PI) P.yaw -= Math.PI * 2;
    if (P.yaw < -Math.PI) P.yaw += Math.PI * 2;
  });
  document.addEventListener('pointerlockchange', function (e) {
    /* 任何元素拿到锁定都算成功（canvas / body / 外壳容器） */
    pointerLocked = !!(document.pointerLockElement || document.mozPointerLockElement);
    if (pointerLocked) { lockFails = 0; if (hooks.onLock) hooks.onLock(); }
    else {
      lastUnlockT = performance.now();
      P.trigger = false;
      document.body.classList.remove('locked');
      if (hooks.onUnlock) hooks.onUnlock();
    }
  });
  document.addEventListener('pointerlockerror', function () { noteLockFail(); });
  /* 部分浏览器回退到 moz 事件 */
  document.addEventListener('mozpointerlockerror', function () { noteLockFail(); });
}

/* 一次失败只记一次：promise reject 与 error 事件经常同时来 */
let lastFailT = 0;
function noteLockFail(err) {
  const now = performance.now();
  if (now - lastFailT < 450) return;
  lastFailT = now;
  lockFails++;
  /* 连续两次锁不上：当前环境（内嵌浏览器 / 策略）不允许锁定鼠标，切免锁定瞄准 */
  if (lockFails >= 2 && !P.freeLook) {
    P.freeLook = true;
    document.body.classList.add('nolock');
  }
  if (hooks.onLockFail) hooks.onLockFail(lockFails, err);
}

let lastUnlockT = 0, lockFails = 0, lockPending = 0;

function lockElement() {
  /* 优先 canvas；canvas 被覆盖层挡住/策略限制时退回 body */
  return renderer && renderer.domElement ? renderer.domElement : document.body;
}

function requestLock(retry) {
  if (!renderer) return;
  if (lockPending && performance.now() - lockPending < 900) return;   /* 防止重复请求互相打断 */
  lockPending = performance.now();
  const el = lockElement();
  if (!el || !el.requestPointerLock) {
    noteLockFail();
    return;
  }
  /* Chrome 退出锁定后有约 1.2 秒冷却，这段时间内请求必然失败 */
  const wait = 1250 - (performance.now() - lastUnlockT);
  if (wait > 0 && !retry) {
    const el2 = el;
    setTimeout(function () { if (!document.pointerLockElement) requestLock(true); }, Math.min(wait + 60, 1300));
    return;
  }
  try { el.focus && el.focus(); } catch (e) { }
  let p = null;
  try {
    /* 关掉系统加速：大部分浏览器会回退，但支持时手感更线性 */
    p = el.requestPointerLock({ unadjustedMovement: false });
  } catch (e) {
    try { p = el.requestPointerLock(); } catch (e2) { p = null; }
  }
  if (p && p.then) {
    p.then(function () {
      pointerLocked = true;
      if (hooks.onLock) hooks.onLock();
    }).catch(function (err) {
      /* 已经被锁上就不算失败 */
      if (document.pointerLockElement) return;
      /* body 再试一次（某些外壳只允许顶层元素锁定） */
      if (el !== document.body) {
        try {
          const p2 = document.body.requestPointerLock();
          if (p2 && p2.catch) p2.catch(function (e2) { noteLockFail(e2); });
          return;
        } catch (e) { }
      }
      noteLockFail(err);
    });
  } else if (!document.pointerLockElement) {
    /* 老浏览器没有 Promise，靠 pointerlockerror 事件兜底 */
    setTimeout(function () {
      if (!document.pointerLockElement) noteLockFail();
    }, 400);
  }
}

/* 供外部/自检使用 */
if (typeof window !== 'undefined') {
  window.__ptr = { lock: function () { requestLock(true); }, state: function () { return !!document.pointerLockElement; } };
}

function toggleProne() {
  if (!P.alive) return;
  P.prone = !P.prone;
  if (P.prone) P.adsWant = 0;
}

/* ============================================================
   玩家
   ============================================================ */
function spawnPlayer(x, z, yaw, loadout) {
  P.pos.set(x, groundAt(x, z, 30), z);
  P.vel.set(0, 0, 0);
  P.yaw = yaw || 0;
  P.pitch = 0;
  P.hp = 100; P.armor = 0; P.alive = true;
  P.grounded = true; P.crouch = false; P.prone = false;
  P.lean = 0; P.leanTarget = 0;
  P.kills = 0; P.shots = 0; P.hits = 0; P.headshots = 0;
  P.fireCd = 0; P.reloadT = 0; P.ads = 0; P.adsWant = 0;
  P.recoilP = 0; P.recoilY = 0; P.spreadKick = 0;
  P.slots = []; P.slot = 0; P.switchT = 0;
  P.shake = 0; P.hurtFlash = 0; P.invuln = 0;
  P.skillCd = [0, 0, 0]; P.sprintT = 0; P.adrenT = 0; P.meleeT = 0;
  P.meds = 1; P.hasBomb = false; P.carry = 0;
  P.eyeNow = 1.62;
  if (loadout) {
    const pDef = WEAPON_BY_ID[loadout.primary] || WEAPONS[0];
    P.slots.push({ def: pDef, ammo: pDef.mag, reserve: pDef.reserve });
    const sDef = WEAPON_BY_ID[loadout.secondary] || WEAPON_BY_ID['glock'];
    P.slots.push({ def: sDef, ammo: sDef.mag, reserve: sDef.reserve });
    P.slots.push({ def: MELEE, ammo: -1, reserve: -1 });
  }
  camera.position.set(x, P.pos.y + P.eyeNow, z);
  buildViewModel();
}

function curW() { return P.slots[P.slot] || null; }
function curDef() { const w = curW(); return w ? w.def : null; }

function switchSlot(i) {
  if (!P.alive || P.switchT > 0) return;
  if (i >= P.slots.length || i === P.slot) return;
  P.slot = i;
  P.switchT = 0.4;
  P.reloadT = 0;
  P.ads = 0; P.adsWant = 0;
  P.prone = false;
  buildViewModel();
  AudioSys.click();
}

function equipWeapon(def, slotIndex) {
  slotIndex = slotIndex === undefined ? 0 : slotIndex;
  const st = { def: def, ammo: def.mag, reserve: def.reserve };
  if (slotIndex === 1) {
    if (P.slots[1]) P.slots[1] = st; else P.slots.push(st);
  } else {
    P.slots[0] = st;
    P.slot = 0;
  }
  P.switchT = 0.4;
  P.prone = false;
  buildViewModel();
}

function tryReload() {
  const w = curW();
  if (!w || !P.alive || w.def.cls === 'MELEE') return;
  if (P.reloadT > 0) return;
  if (w.ammo >= w.def.mag || w.reserve <= 0) return;
  P.reloadTotal = w.def.reload;
  P.reloadT = w.def.reload;
  P.adsWant = 0;
  AudioSys.reload();
  if (hooks.onReload) hooks.onReload(w.def);
}

function finishReload() {
  const w = curW();
  if (!w) return;
  const need = w.def.mag - w.ammo;
  const give = Math.min(need, w.reserve);
  w.ammo += give;
  w.reserve -= give;
  if (P.infAmmo) w.reserve = Math.max(w.reserve, w.def.reserve);
}

function currentSpread() {
  const def = curDef();
  if (!def || def.cls === 'MELEE') return 0;
  const adsF = P.ads;
  /* 子弹别再乱飞：腰射收紧，开镜几乎贴准星 */
  let base = lerp(def.spread * 0.68, def.ads * 0.72, adsF);
  const speed = Math.sqrt(P.vel.x * P.vel.x + P.vel.z * P.vel.z);
  base += speed * 0.15 * (1 - adsF * 0.6);
  if (!P.grounded) base += 1.6;
  if (P.crouch) base *= 0.72;
  if (P.prone) base *= 0.5;
  base += Math.abs(P.lean) * 0.6;
  base += P.spreadKick;
  return base;
}

/* 搜箱动作：枪口下压、身体俯身，动画结束后回调弹出搜索面板 */
function searchAnim(cb) {
  P.searchT = 0.8;
  P.searchCb = cb;
  P.trigger = false;
}

function tryFire() {
  const w = curW();
  if (!w || !P.alive) return;
  const def = w.def;
  if (P.switchT > 0 || P.reloadT > 0) return;
  if (P.fireCd > 0) return;
  if (def.cls === 'MELEE') { meleeAttack(); P.fireCd = 0.55; return; }
  if (w.ammo <= 0) { AudioSys.dry(); P.fireCd = 0.22; tryReload(); return; }

  P.fireCd = (60 / def.rpm) / (P.adrenT > 0 ? 1.18 : 1);
  w.ammo--;
  P.shots++;

  const origin = new THREE.Vector3(camera.position.x, camera.position.y, camera.position.z);
  const baseDir = new THREE.Vector3();
  camera.getWorldDirection(baseDir);
  const spreadRad = currentSpread() * Math.PI / 180;
  const pellets = def.pellets || 1;
  let anyHit = false;

  for (let i = 0; i < pellets; i++) {
    const dir = baseDir.clone();
    if (spreadRad > 0.0001) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * spreadRad;
      const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
      const up = new THREE.Vector3().crossVectors(right, dir).normalize();
      dir.addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
    }
    const res = traceShot(origin, dir, 460);
    const end = origin.clone().addScaledVector(dir, res.dist);
    spawnTracer(muzzleWorldPos(), end, def.cls === 'SR' ? 0xaad4ff : 0xffc46a, def.cls === 'SR' ? 1.6 : 1.1);
    if (res.bot) {
      anyHit = true;
      const dmg = def.dmg * (res.part === 'head' ? def.head : 1);
      res.bot.takeDamage(dmg, res.part, origin, true);
      spawnBlood(end);
      if (res.part === 'head' && res.bot.hp <= 0) P.headshots++;
    } else if (res.dist < 459) {
      spawnImpact(end, res.normal);
    }
  }
  if (anyHit) { P.hits++; flashHitMarker(); AudioSys.hit(); }

  const kick = def.recoil * (1 - P.ads * 0.4) * (P.prone ? 0.6 : (P.crouch ? 0.85 : 1));
  P.recoilP += kick * 0.55 + Math.random() * 0.12;
  P.recoilY += (Math.random() - 0.5) * kick * 0.4;
  P.settleT = 0.1;                      /* 刚开完枪，先别急着回正 */
  P.spreadKick = Math.min(P.spreadKick + kick * 0.40, 4.2);
  P.shake = Math.min(P.shake + kick * 0.02, 0.16);

  AudioSys.shot(def);
  showMuzzleFlash();
  vmKick = 0.85;
  if (hooks.onShot) hooks.onShot(def);
}

function meleeAttack() {
  const origin = camera.position.clone();
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const res = traceShot(origin, dir, 2.8);
  spawnTracer(muzzleWorldPos(), origin.clone().addScaledVector(dir, res.dist), 0xffffff);
  if (res.bot) {
    res.bot.takeDamage(65 * (res.part === 'head' ? 1.5 : 1), res.part, origin, true);
    spawnBlood(origin.clone().addScaledVector(dir, res.dist));
    flashHitMarker();
    AudioSys.hit();
  }
  AudioSys.melee();
  P.meleeT = 0.34;
  if (hooks.onShot) hooks.onShot(MELEE);
}

function traceShot(origin, dir, maxDist) {
  const tw = rayWorld(origin, dir, maxDist);
  let dist = tw > 0 ? tw : maxDist;
  let normal = null;
  if (tw > 0) {
    const p = origin.clone().addScaledVector(dir, tw);
    for (let i = 0; i < world.boxes.length; i++) {
      const b = world.boxes[i];
      if (p.x > b.minX - 0.06 && p.x < b.maxX + 0.06 && p.z > b.minZ - 0.06 && p.z < b.maxZ + 0.06 &&
        (Math.abs(p.y - b.maxY) < 0.14 || Math.abs(p.y - b.minY) < 0.14)) {
        normal = new THREE.Vector3(0, p.y > b.minY + 0.1 ? 1 : -1, 0); break;
      }
    }
  }
  let botHit = null;
  if (botRaycastFn) {
    const bh = botRaycastFn(origin, dir, dist);
    if (bh) { dist = bh.dist; botHit = bh; }
  }
  return { dist: dist, bot: botHit ? botHit.bot : null, part: botHit ? botHit.part : null, normal: normal };
}

/* ---------------- 每帧更新 ---------------- */
function updatePlayer(dt) {
  if (!P.alive) return;

  if (P.fireCd > 0) P.fireCd -= dt;
  if (P.switchT > 0) P.switchT -= dt;
  if (P.invuln > 0) P.invuln -= dt;
  if (P.reloadT > 0) {
    P.reloadT -= dt;
    if (P.reloadT <= 0) { P.reloadT = 0; finishReload(); }
  }
  P.spreadKick = Math.max(0, P.spreadKick - dt * 9);

  const f = (keys['w'] ? 1 : 0) - (keys['s'] ? 1 : 0);
  const r = (keys['d'] ? 1 : 0) - (keys['a'] ? 1 : 0);

  /* 姿态：Shift 蹲 / Z 趴 / Ctrl 冲刺 */
  P.crouch = !!keys['shift'] && !P.prone;
  const wantSprint = !!keys['control'] && f > 0 && !P.crouch && !P.prone && P.ads < 0.3;
  P.sprinting = wantSprint;
  P.height = P.prone ? 0.62 : (P.crouch ? 1.28 : 1.78);

  const def = curDef();
  const wSpeed = def ? def.speed : 1;
  let speed = 4.9 * wSpeed;
  if (P.sprinting) speed *= 1.45;
  if (P.sprintT > 0) { P.sprintT -= dt; speed *= 1.6; }
  if (P.adrenT > 0) P.adrenT -= dt;
  for (let si = 0; si < 3; si++) if (P.skillCd[si] > 0) P.skillCd[si] = Math.max(0, P.skillCd[si] - dt);
  if (P.rigSlots >= 8 && def && def.cls !== 'MELEE') speed *= 1.03;
  if (P.stimT > 0) { P.stimT -= dt; speed *= 1.18; }
  if (P.crouch) speed *= 0.5;
  if (P.prone) speed *= 0.22;
  if (P.ads > 0.5) speed *= 0.6;

  let mx = 0, mz = 0;
  if (f || r) {
    const len = Math.sqrt(f * f + r * r);
    const fx = -Math.sin(P.yaw) * f / len + Math.cos(P.yaw) * r / len;
    const fz = -Math.cos(P.yaw) * f / len - Math.sin(P.yaw) * r / len;
    mx = fx * speed; mz = fz * speed;
  }
  const accel = P.grounded ? 13 : 3.5;
  P.vel.x = lerp(P.vel.x, mx, Math.min(1, accel * dt));
  P.vel.z = lerp(P.vel.z, mz, Math.min(1, accel * dt));

  /* 跳跃：起跳缓冲 + 土狼时间 + 长按跳更高 + 落地缓冲 */
  const jumpDown = !!keys[' '];
  if (jumpDown && !P.spacePrev && (P.grounded || P.coyote > 0)) P.jumpBuffer = 0.16;
  P.spacePrev = jumpDown;
  P.jumpBuffer = Math.max(0, P.jumpBuffer - dt);
  P.coyote = P.grounded ? 0.1 : Math.max(0, P.coyote - dt);
  if (P.jumpBuffer > 0 && P.coyote > 0 && !P.crouch && !P.prone) {
    P.vel.y = 6.3;
    P.grounded = false;
    P.jumpBuffer = 0;
    P.coyote = 0;
    P.jumpT = 0.2;
    P.dipV -= 1.1;
  }
  if (P.jumpT > 0) P.jumpT -= dt;

  const headY = P.pos.y + P.height;
  moveWithCollision(P.pos, P.vel.x * dt, P.vel.z * dt, P.radius, headY);

  /* 长按空格减速更慢，形成可变跳跃高度；下落略快，落地更干脆 */
  const gravUp = jumpDown ? 14.5 : 20.5;
  const gravDown = 24.0;
  P.vel.y -= (P.vel.y > 0 ? gravUp : gravDown) * dt;
  let ny = P.pos.y + P.vel.y * dt;
  const g = groundAt(P.pos.x, P.pos.z, P.pos.y + 0.62);
  if (ny <= g) {
    ny = g;
    if (P.vel.y < -4) {
      P.dipV += Math.max(-2.6, P.vel.y * 0.11);
      if (P.vel.y < -9) { P.shake = Math.min(0.2, -P.vel.y * 0.006); if (AudioSys.land) AudioSys.land(); }
    }
    P.vel.y = 0;
    P.grounded = true;
  } else P.grounded = false;
  P.pos.y = ny;

  /* 落地/起跳的镜头下沉弹簧 */
  P.dipV += (-P.dip * 130 - P.dipV * 15) * dt;
  P.dip = clamp(P.dip + P.dipV * dt, -0.3, 0.14);

  /* 键盘转身兜底：鼠标锁不上（内嵌浏览器/被策略拦截）时也能玩 */
  if (inputEnabled && !pointerLocked) {
    const turn = (keys['arrowright'] ? 1 : 0) - (keys['arrowleft'] ? 1 : 0);
    const tilt = (keys['arrowup'] ? 1 : 0) - (keys['arrowdown'] ? 1 : 0);
    if (turn) P.yaw -= turn * dt * 2.4;
    if (tilt) P.pitch = clamp(P.pitch + tilt * dt * 1.6, -1.45, 1.45);
  }

  /* 探头 */
  P.leanTarget = clamp((keys['e'] ? 1 : 0) - (keys['q'] ? 1 : 0), -1, 1);
  P.lean = lerp(P.lean, P.leanTarget * (P.prone ? 0.35 : 1), Math.min(1, dt * 10));

  /* 搜箱计时 */
  if (P.searchT > 0) {
    P.searchT -= dt;
    if (P.searchT <= 0 && P.searchCb) { const cb = P.searchCb; P.searchCb = null; cb(); }
  }

  /* 视点高度 */
  let targetEye = P.prone ? 0.42 : (P.crouch ? 1.02 : 1.62);
  if (Math.abs(P.lean) > 0.15) targetEye -= Math.abs(P.lean) * 0.08;
  P.eyeNow = lerp(P.eyeNow, targetEye, Math.min(1, dt * 14));

  P.ads = lerp(P.ads, P.adsWant ? 1 : 0, Math.min(1, dt * 12));
  /* 后坐回正：刚打完的 0.1 秒先按住不动（枪口停一下），再平滑回正，避免“抽搐式”弹回 */
  P.settleT = Math.max(0, (P.settleT || 0) - dt);
  const rec = P.settleT > 0 ? 1.2 : 5.4;
  P.recoilP = lerp(P.recoilP, 0, Math.min(1, dt * rec));
  P.recoilY = lerp(P.recoilY, 0, Math.min(1, dt * (P.settleT > 0 ? 1.4 : 6.2)));
  if (P.recoilP > 9) P.recoilP = 9;
  if (P.recoilP < -2) P.recoilP = -2;
  P.shake = Math.max(0, P.shake - dt * 1.6);

  if (P.trigger && inputEnabled) {
    if (def && def.auto) tryFire();
    else if (!P.semiLatch) { tryFire(); P.semiLatch = true; }
  }
  if (!P.trigger) P.semiLatch = false;

  /* 摄像机 */
  const bobSpeed = P.grounded ? Math.sqrt(P.vel.x * P.vel.x + P.vel.z * P.vel.z) : 0;
  P.bobT += dt * bobSpeed * 1.5;
  const bobAmp = P.prone ? 0.004 : (P.ads > 0.6 ? 0.008 : 0.03);
  const bobY = Math.sin(P.bobT * 2) * bobAmp * Math.min(bobSpeed / 5, 1);
  const shakeX = (Math.random() - 0.5) * P.shake;
  const shakeY = (Math.random() - 0.5) * P.shake;

  const rightX = Math.cos(P.yaw), rightZ = -Math.sin(P.yaw);
  const leanOff = P.lean * 0.38 * (1 - P.ads * 0.45);

  camera.position.set(
    P.pos.x + rightX * leanOff + shakeX,
    P.pos.y + P.eyeNow + bobY + P.dip + shakeY,
    P.pos.z + rightZ * leanOff + shakeX * 0.4
  );
  camera.rotation.y = P.yaw + P.recoilY * 0.01;
  camera.rotation.x = clamp(P.pitch + P.recoilP * 0.01, -1.5, 1.5);
  camera.rotation.z = -P.lean * 0.16;

  const baseFov = Engine3.settings.fov || 80;
  const targetFov = baseFov / (1 + (def ? (def.zoom - 1) * P.ads : 0)) * (P.sprinting ? 1.05 : 1);
  camera.fov = lerp(camera.fov, targetFov, Math.min(1, dt * 12));
  camera.updateProjectionMatrix();

  /* 阳光跟随玩家（保证阴影质量） */
  if (sunLight) {
    sunLight.position.set(P.pos.x + 70, 120, P.pos.z + 50);
    sunLight.target.position.set(P.pos.x, 0, P.pos.z);
    sunLight.target.updateMatrixWorld();
  }

  /* 室内补光：进建筑自动点亮头顶 */
  if (interiorLight) {
    let inside = null;
    const bl = world.buildings || [];
    for (let i = 0; i < bl.length; i++) {
      const b = bl[i];
      if (Math.abs(P.pos.x - b.x) < b.w / 2 - 0.3 && Math.abs(P.pos.z - b.z) < b.d / 2 - 0.3 && P.pos.y < b.h - 0.4) { inside = b; break; }
    }
    const tgt = inside ? 2.4 : 0;
    interiorLight.intensity = lerp(interiorLight.intensity, tgt, Math.min(1, dt * 5));
    interiorLight.visible = interiorLight.intensity > 0.04;
    if (inside) interiorLight.position.set(P.pos.x, Math.min(inside.h - 0.8, P.pos.y + 2.4), P.pos.z);
  }

  updateViewModel(dt);
  P.hurtFlash = Math.max(0, P.hurtFlash - dt * 1.8);
}

function damagePlayer(dmg, fromPos) {
  if (!P.alive || P.invuln > 0) return;
  let real = dmg;
  if (P.headDur > 0) {
    const ha = Math.min(P.headDur, dmg * 0.22);
    P.headDur -= ha;
    real -= ha;
  }
  if (P.armor > 0) {
    const absorbed = Math.min(P.armor, dmg * 0.55);
    P.armor -= absorbed;
    real = dmg - absorbed;
  }
  P.hp -= real;
  P.hurtFlash = Math.min(1, P.hurtFlash + dmg / 45);
  P.shake = Math.min(0.4, P.shake + dmg * 0.004);
  if (hooks.onDamage) hooks.onDamage(dmg, fromPos);
  if (P.hp <= 0) {
    P.hp = 0;
    P.alive = false;
    if (hooks.onDeath) hooks.onDeath(fromPos);
  }
}

function healPlayer(v) { P.hp = Math.min(P.maxHp, P.hp + v); }

/* ============================================================
   特效
   ============================================================ */
let fx = null;

function initEffects() {
  fx = { tracers: [], impacts: [], blood: [] };
  /* 曳光弹：细长的加色圆柱，比 Line 粗得多，肉眼可见 */
  for (let i = 0; i < 34; i++) {
    const geo = new THREE.CylinderGeometry(0.035, 0.02, 1, 5, 1, true);
    geo.translate(0, 0.5, 0);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      color: 0xffc46a, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide
    }));
    mesh.visible = false;
    mesh.frustumCulled = false;
    scene.add(mesh);
    fx.tracers.push({ line: mesh, life: 0 });
  }
  /* 枪口闪光点光源 */
  fx.muzzleLight = new THREE.PointLight(0xffcc7a, 0, 16, 2);
  fx.muzzleLight.visible = false;
  scene.add(fx.muzzleLight);

  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g2 = c.getContext('2d');
  const grd = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,245,215,1)');
  grd.addColorStop(0.3, 'rgba(255,190,90,0.9)');
  grd.addColorStop(1, 'rgba(255,120,40,0)');
  g2.fillStyle = grd; g2.fillRect(0, 0, 64, 64);
  fx.impactTex = new THREE.CanvasTexture(c);
  for (let i = 0; i < 44; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: fx.impactTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    sp.visible = false;
    scene.add(sp);
    fx.impacts.push({ sp: sp, life: 0 });
  }

  const c2 = document.createElement('canvas'); c2.width = c2.height = 64;
  const g3 = c2.getContext('2d');
  const grd2 = g3.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd2.addColorStop(0, 'rgba(190,25,25,0.95)');
  grd2.addColorStop(1, 'rgba(110,0,0,0)');
  g3.fillStyle = grd2; g3.fillRect(0, 0, 64, 64);
  fx.bloodTex = new THREE.CanvasTexture(c2);
  for (let i = 0; i < 24; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: fx.bloodTex, transparent: true, depthWrite: false }));
    sp.visible = false;
    scene.add(sp);
    fx.blood.push({ sp: sp, life: 0 });
  }
}

function spawnTracer(a, b, color, thick) {
  const t = fx.tracers.find(function (x) { return x.life <= 0; });
  if (!t) return;
  const m = t.line;
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.01;
  m.position.set(a.x, a.y, a.z);
  m.lookAt(b.x, b.y, b.z);
  m.rotateX(Math.PI / 2);
  m.scale.set(thick || 1, len, thick || 1);
  m.material.color.setHex(color || 0xffc46a);
  m.material.opacity = 0.85;
  m.visible = true;
  t.life = 0.11;
}

function spawnImpact(p) {
  const it = fx.impacts.find(function (x) { return x.life <= 0; });
  if (!it) return;
  it.sp.position.copy(p);
  it.sp.scale.set(0.32, 0.32, 0.32);
  it.sp.material.opacity = 1;
  it.sp.visible = true;
  it.life = 0.14;
}

function spawnBlood(p) {
  const it = fx.blood.find(function (x) { return x.life <= 0; });
  if (!it) return;
  it.sp.position.set(p.x, p.y, p.z);
  it.sp.scale.set(0.45, 0.45, 0.45);
  it.sp.material.opacity = 0.95;
  it.sp.visible = true;
  it.life = 0.28;
}

function updateEffects(dt) {
  for (let i = 0; i < fx.tracers.length; i++) {
    const t = fx.tracers[i];
    if (t.life > 0) {
      t.life -= dt;
      t.line.material.opacity = Math.max(0, t.life / 0.11) * 0.9;
      if (t.life <= 0) t.line.visible = false;
    }
  }
  for (let i = 0; i < fx.impacts.length; i++) {
    const it = fx.impacts[i];
    if (it.life > 0) {
      it.life -= dt;
      it.sp.material.opacity = Math.max(0, it.life / 0.14);
      it.sp.scale.multiplyScalar(1 + dt * 4);
      if (it.life <= 0) it.sp.visible = false;
    }
  }
  for (let i = 0; i < fx.blood.length; i++) {
    const it = fx.blood[i];
    if (it.life > 0) {
      it.life -= dt;
      it.sp.material.opacity = Math.max(0, it.life / 0.28) * 0.9;
      it.sp.scale.multiplyScalar(1 + dt * 2.2);
      if (it.life <= 0) it.sp.visible = false;
    }
  }
}

/* ============================================================
   第一人称武器模型
   ============================================================ */
let vm = null, vmFlash = null, muzzleLocal = new THREE.Vector3(0, 0, -0.9);
let vmKick = 0;

function buildViewModel() {
  if (vm) { camera.remove(vm); vm = null; }
  const def = curDef();
  if (!def) return;
  vm = new THREE.Group();
  const base = new THREE.Color(def.color || 0x33383d).multiplyScalar(0.62);
  const dark = new THREE.MeshStandardMaterial({ color: base, roughness: 0.62, metalness: 0.35 });
  const darker = new THREE.MeshStandardMaterial({ color: 0x0d1013, roughness: 0.45, metalness: 0.55 });
  const accent = new THREE.MeshStandardMaterial({ color: 0x191d21, roughness: 0.4, metalness: 0.65 });
  const skin = new THREE.MeshStandardMaterial({ color: 0x8a6a52, roughness: 0.85, metalness: 0 });

  function bx(w, h, d, x, y, z, m) {
    const mesh = new THREE.Mesh(GEO_BOX, m || dark);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    vm.add(mesh);
    return mesh;
  }
  const cls = def.cls;
  if (cls === 'MELEE') {
    /* 战术刀：刀身 + 血槽 + 刀尖斜切 + 护手 + 缠绳刀柄 + 尾锤 */
    const steel = new THREE.MeshStandardMaterial({ color: 0x9fa8b0, roughness: 0.28, metalness: 0.86 });
    const edge = new THREE.MeshStandardMaterial({ color: 0xd7e2ea, roughness: 0.12, metalness: 0.95 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 0.92, metalness: 0.05 });
    const wrap = new THREE.MeshStandardMaterial({ color: 0x2a2f26, roughness: 0.95 });
    bx(0.048, 0.014, 0.40, 0.015, -0.022, -0.36, steel);          /* 刀身 */
    bx(0.012, 0.010, 0.37, 0.038, -0.020, -0.355, edge);           /* 刃口高光 */
    bx(0.036, 0.004, 0.30, 0.015, -0.010, -0.34, edge);            /* 血槽 */
    const tip = bx(0.048, 0.014, 0.10, 0.015, -0.020, -0.60, steel); /* 刀尖 */
    tip.rotation.y = 0.0; tip.scale.x *= 0.55;
    bx(0.12, 0.018, 0.035, 0.015, -0.024, -0.165, rubber);         /* 护手 */
    bx(0.042, 0.052, 0.17, 0.015, -0.030, -0.075, rubber);         /* 刀柄 */
    for (let i = 0; i < 4; i++) bx(0.048, 0.056, 0.012, 0.015, -0.030, -0.145 + i * 0.032, wrap);
    bx(0.05, 0.05, 0.03, 0.015, -0.032, 0.018, steel);             /* 尾锤 */
    muzzleLocal.set(0.015, -0.02, -0.62);
  } else if (cls === 'PISTOL') {
    bx(0.07, 0.09, 0.32, 0, 0, -0.24);
    bx(0.06, 0.16, 0.09, 0, -0.11, -0.10, darker);
    bx(0.05, 0.05, 0.1, 0, 0.005, -0.42, accent);
    muzzleLocal.set(0, 0.01, -0.47);
  } else if (cls === 'SR' || cls === 'DMR') {
    bx(0.075, 0.10, 1.05, 0, 0, -0.5);
    bx(0.045, 0.045, 0.55, 0, 0.02, -1.15, darker);
    bx(0.06, 0.18, 0.12, 0, -0.13, -0.24, darker);
    bx(0.09, 0.09, 0.34, 0, 0.11, -0.55, darker);
    bx(0.02, 0.02, 0.36, 0, 0.11, -0.55, accent);
    bx(0.06, 0.13, 0.34, 0, -0.05, 0.05, darker);
    muzzleLocal.set(0, 0.02, -1.44);
  } else if (cls === 'LMG') {
    bx(0.1, 0.13, 1.0, 0, 0, -0.46);
    bx(0.05, 0.05, 0.6, 0, 0.02, -1.1, darker);
    bx(0.14, 0.2, 0.26, 0, -0.14, -0.3, darker);
    bx(0.07, 0.16, 0.36, 0, -0.06, 0.06, darker);
    muzzleLocal.set(0, 0.02, -1.42);
  } else if (cls === 'SG') {
    bx(0.085, 0.11, 0.9, 0, 0, -0.42);
    bx(0.06, 0.06, 0.5, 0, 0.005, -1.0, darker);
    bx(0.075, 0.075, 0.34, 0, -0.07, -0.78, accent);
    bx(0.07, 0.14, 0.34, 0, -0.05, 0.04, darker);
    muzzleLocal.set(0, 0.005, -1.28);
  } else {
    const len = cls === 'SMG' ? 0.72 : 0.92;
    bx(0.085, 0.12, len, 0, 0, -len / 2 - 0.10);
    bx(0.076, 0.10, len * 0.62, 0, 0.004, -len - 0.02, dark);
    bx(0.03, 0.028, len * 0.5, 0, 0.048, -len - 0.02, accent);
    bx(0.042, 0.042, 0.34, 0, 0.014, -len - 0.30, darker);
    bx(0.052, 0.05, 0.07, 0, 0.014, -len - 0.50, darker);
    bx(0.016, 0.05, 0.028, 0, 0.075, -len - 0.28, accent);
    bx(0.058, 0.16, 0.095, 0, -0.135, -0.20, darker);
    bx(0.05, 0.19, 0.085, 0, -0.155, -0.345, accent);
    bx(0.06, 0.105, 0.30, 0, -0.028, 0.15, darker);
    bx(0.07, 0.115, 0.055, 0, -0.02, 0.30, darker);
    bx(0.05, 0.05, 0.17, 0, 0.082, -0.30, accent);
    muzzleLocal.set(0, 0.014, -len - 0.54);
  }
  /* 第一人称手臂：作战服袖子 + 战术手套（带指节、腕带，受光才有立体感） */
  const sleeve = new THREE.MeshBasicMaterial({ color: 0x1d231a });
  const cuff = new THREE.MeshBasicMaterial({ color: 0x14180f });
  const glove = new THREE.MeshBasicMaterial({ color: 0x101315 });
  const gloveHi = new THREE.MeshBasicMaterial({ color: 0x1c2226 });
  function rbox(w, h, d, x, y, z, rx, m) {
    const mesh = new THREE.Mesh(GEO_BOX, m || dark);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.rotation.x = rx || 0;
    vm.add(mesh);
    return mesh;
  }
  /* 圆柱前臂：从画面下方连到两只手（避免出现断开的方板） */
  const armGeo = new THREE.CylinderGeometry(0.5, 0.62, 1, 10, 1);
  function limb(a, b, r, m) {
    const from = new THREE.Vector3(a[0], a[1], a[2]);
    const to = new THREE.Vector3(b[0], b[1], b[2]);
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    const mesh = new THREE.Mesh(armGeo, m);
    mesh.scale.set(r * 2, len, r * 2);
    mesh.position.copy(from).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    /* 前臂圆柱容易在近距离糊成一根亮管子，这里只保留手套（见 rbox），手臂不画 */
    return mesh;
  }
  if (cls === 'MELEE') {
    /* 反握刀柄：右手握拳包住刀柄，前臂从右下伸入 */
    limb([0.016, -0.048, -0.078], [0.135, -0.300, 0.060], 0.036, sleeve);
    limb([0.135, -0.300, 0.060], [0.300, -0.700, 0.300], 0.030, sleeve);
    rbox(0.078, 0.105, 0.115, 0.014, -0.052, -0.076, 0.10, glove);
    rbox(0.084, 0.030, 0.040, 0.014, -0.020, -0.088, 0, gloveHi);   /* 指节 */
    rbox(0.086, 0.026, 0.036, 0.014, -0.062, -0.150, 0, sleeve);    /* 腕带 */
    rbox(0.030, 0.048, 0.070, 0.048, -0.070, -0.120, 0.25, gloveHi); /* 拇指 */
    rbox(0.024, 0.030, 0.028, 0.070, -0.038, -0.120, 0, glove);
  } else {
    /* 右手：握把 */
    limb([0.024, -0.150, -0.160], [0.150, -0.380, 0.020], 0.036, sleeve);
    limb([0.150, -0.380, 0.020], [0.300, -0.760, 0.330], 0.030, sleeve);
    rbox(0.074, 0.100, 0.112, 0.020, -0.134, -0.190, 0.12, glove);
    rbox(0.060, 0.048, 0.058, 0.006, -0.100, -0.236, 0, glove);
    rbox(0.062, 0.020, 0.100, 0.020, -0.086, -0.196, 0.12, gloveHi);  /* 指节护片 */
    rbox(0.086, 0.026, 0.034, 0.018, -0.108, -0.176, 0, sleeve);      /* 腕带 */
    /* 左手：护木 */
    limb([-0.014, -0.116, -0.470], [-0.175, -0.380, -0.170], 0.034, sleeve);
    limb([-0.175, -0.380, -0.170], [-0.320, -0.740, 0.090], 0.028, sleeve);
    rbox(0.072, 0.074, 0.122, -0.004, -0.106, -0.502, 0.10, glove);
    rbox(0.058, 0.020, 0.100, -0.004, -0.070, -0.502, 0.10, gloveHi);
    rbox(0.084, 0.024, 0.032, -0.002, -0.082, -0.488, 0, sleeve);
  }

  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffdd88, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending
  });
  vmFlash = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), flashMat);
  vmFlash.position.copy(muzzleLocal);
  vmFlash.rotation.y = Math.PI / 2;
  vm.add(vmFlash);

  if (cls === 'MELEE') {
    vm.scale.setScalar(0.40);
    vm.position.set(0.18, -0.16, -0.34);
  } else {
    vm.scale.setScalar(0.30);
    vm.position.set(0.175, -0.155, -0.44);
  }
  vm.rotation.y = -0.02;
  camera.add(vm);
  vmKick = 0;
  buildBodyModel();
}

/* 低头时能看到的身体和双腿 */
let vmBody = null;
function buildBodyModel() {
  if (vmBody) { camera.remove(vmBody); vmBody = null; }
  if (!camera) return;
  vmBody = new THREE.Group();
  const pants = new THREE.MeshStandardMaterial({ color: 0x252d20, roughness: 0.97, metalness: 0.02 });
  const knee = new THREE.MeshStandardMaterial({ color: 0x161b13, roughness: 0.95, metalness: 0.02 });
  const boot = new THREE.MeshStandardMaterial({ color: 0x0f1215, roughness: 0.86, metalness: 0.06 });
  const belt = new THREE.MeshStandardMaterial({ color: 0x1e2224, roughness: 0.8, metalness: 0.15 });
  function leg(sx) {
    const th = new THREE.Mesh(GEO_BOX, pants);
    th.scale.set(0.125, 0.40, 0.15);
    th.position.set(sx * 0.115, -0.72, -0.12);
    th.rotation.x = -0.08;
    vmBody.add(th);
    const kn = new THREE.Mesh(GEO_BOX, knee);
    kn.scale.set(0.135, 0.13, 0.16);
    kn.position.set(sx * 0.115, -0.90, -0.10);
    vmBody.add(kn);
    const sh = new THREE.Mesh(GEO_BOX, pants);
    sh.scale.set(0.105, 0.30, 0.135);
    sh.position.set(sx * 0.115, -1.10, -0.16);
    sh.rotation.x = 0.06;
    vmBody.add(sh);
    const b = new THREE.Mesh(GEO_BOX, boot);
    b.scale.set(0.135, 0.11, 0.30);
    b.position.set(sx * 0.115, -1.27, -0.24);
    vmBody.add(b);
  }
  leg(-1); leg(1);
  const beltM = new THREE.Mesh(GEO_BOX, belt);
  beltM.scale.set(0.335, 0.10, 0.22);
  beltM.position.set(0, -0.55, -0.10);
  vmBody.add(beltM);
  camera.add(vmBody);
}

function muzzleWorldPos() {
  if (!vm) return camera.position.clone();
  const v = muzzleLocal.clone();
  vm.localToWorld(v);
  return v;
}

function showMuzzleFlash() {
  if (!vmFlash) return;
  vmFlash.material.opacity = 1;
  vmFlash.scale.setScalar(rnd(0.8, 1.5));
  vmFlash.rotation.z = Math.random() * Math.PI;
}

function updateViewModel(dt) {
  if (vmBody) {
    vmBody.visible = P.alive && !P.prone && P.pitch < -0.58 && P.ads < 0.6;
    if (vmBody.visible) {
      const sw = Math.sin(P.bobT * 2) * 0.05;
      vmBody.position.y = P.dip * 0.4 + sw * 0.2;
    }
  }
  if (!vm) return;
  const def = curDef();
  const isMelee = def && def.cls === 'MELEE';
  const hipPos = isMelee ? new THREE.Vector3(0.18, -0.16, -0.34) : new THREE.Vector3(0.175, -0.155, -0.44);
  const adsPos = isMelee ? new THREE.Vector3(0.10, -0.11, -0.30) : new THREE.Vector3(0, -0.085, -0.34);
  const target = hipPos.clone().lerp(adsPos, P.ads);
  if (P.sprinting) target.y -= 0.07;
  if (P.prone) target.y -= 0.02;

  const bob = Math.sin(P.bobT * 2) * 0.012 * (1 - P.ads * 0.8);
  const bob2 = Math.cos(P.bobT) * 0.01 * (1 - P.ads * 0.8);

  vmKick = lerp(vmKick, 0, Math.min(1, dt * 12));
  if (P.searchT > 0) {
    const k = Math.max(0, Math.min(1, P.searchT / 0.8));
    const dip = Math.sin((1 - k) * Math.PI);
    target.y -= 0.26 * dip;
    target.z += 0.05 * dip;
    vm.rotation.x = -0.55 * dip;
  }
  vm.position.lerp(target, Math.min(1, dt * 14));
  vm.position.z += vmKick * 0.09;
  vm.position.y += bob + vmKick * 0.012;

  const reloadOff = P.reloadT > 0 ? Math.sin((1 - P.reloadT / Math.max(0.01, P.reloadTotal)) * Math.PI) * 0.14 : 0;
  vm.position.y -= reloadOff;
  const switchOff = P.switchT > 0 ? (P.switchT / 0.4) * 0.3 : 0;
  vm.position.y -= switchOff;

  vm.rotation.z = lerp(vm.rotation.z, P.lean * 0.1 + (P.prone ? 0.06 : 0), dt * 8);
  vm.rotation.x = lerp(vm.rotation.x, vmKick * 0.14 - reloadOff * 0.8, dt * 14);
  vm.rotation.y = lerp(vm.rotation.y, bob2 * 0.3, dt * 10);

  /* 小刀挥砍：斜劈 + 前刺，不再只是「贴图不动」 */
  if (P.meleeT > 0) {
    P.meleeT -= dt;
    const k = Math.max(0, Math.min(1, P.meleeT / 0.34));
    const sw = Math.sin((1 - k) * Math.PI);
    vm.rotation.z -= sw * 0.85;
    vm.rotation.x -= sw * 0.45;
    vm.position.x -= sw * 0.14;
    vm.position.z -= sw * 0.12;
  }

  if (vmFlash && vmFlash.material.opacity > 0) {
    vmFlash.material.opacity = Math.max(0, vmFlash.material.opacity - dt * 18);
  }
}

/* ============================================================
   音效
   ============================================================ */
const AudioSys = {
  ctx: null, master: null, noise: null, ready: false,
  init: function () {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = Engine3.settings.volume;
      this.master.connect(this.ctx.destination);
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sr * 0.7, sr);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      this.ready = true;
    } catch (e) { }
  },
  resume: function () { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
  setVolume: function (v) { if (this.master) this.master.gain.value = v; },
  _noiseBurst: function (dur, freq, q, gain, type) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = rnd(0.9, 1.15);
    const f = this.ctx.createBiquadFilter();
    f.type = type || 'lowpass';
    f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + dur + 0.02);
  },
  _tone: function (freq, dur, gain, type, slideTo) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  },
  shot: function (def) {
    const cls = def.cls;
    if (cls === 'SR') { this._noiseBurst(0.42, 1400, 0.7, 0.55); this._tone(110, 0.3, 0.35, 'triangle', 45); }
    else if (cls === 'SG') { this._noiseBurst(0.32, 900, 0.6, 0.55); this._tone(80, 0.22, 0.4, 'triangle', 35); }
    else if (cls === 'LMG') { this._noiseBurst(0.18, 1200, 0.8, 0.42); this._tone(95, 0.14, 0.3, 'square', 40); }
    else if (cls === 'PISTOL') { this._noiseBurst(0.14, 1800, 0.9, 0.35); this._tone(150, 0.1, 0.22, 'triangle', 60); }
    else if (cls === 'SMG') { this._noiseBurst(0.1, 2200, 1.0, 0.28); this._tone(190, 0.07, 0.16, 'square', 70); }
    else { this._noiseBurst(0.16, 1600, 0.8, 0.38); this._tone(130, 0.12, 0.26, 'triangle', 55); }
  },
  dry: function () { this._tone(900, 0.05, 0.1, 'square', 500); },
  hit: function () { this._tone(1400, 0.07, 0.14, 'sine', 900); },
  reload: function () { this._tone(320, 0.09, 0.12, 'square', 220); },
  click: function () { this._tone(700, 0.04, 0.08, 'square', 500); },
  melee: function () { this._noiseBurst(0.12, 3000, 1.2, 0.18, 'highpass'); },
  land: function () { this._noiseBurst(0.1, 400, 0.7, 0.18); },
  pickup: function () { this._tone(660, 0.08, 0.14, 'sine', 990); },
  beep: function () { this._tone(880, 0.1, 0.16, 'square', 880); },
  alarm: function () { this._tone(520, 0.35, 0.2, 'sawtooth', 300); },
  explosion: function () { this._noiseBurst(0.9, 500, 0.6, 0.7); this._tone(60, 0.8, 0.5, 'triangle', 25); },
  hurt: function () { this._noiseBurst(0.18, 700, 0.7, 0.2); }
};
