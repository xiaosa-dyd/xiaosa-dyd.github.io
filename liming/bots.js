'use strict';
/* ============================================================
   黎明之下 —— AI / 机器人
   匪徒与友军：视野、听觉、避障寻路、掩体射击、尸体保留
   ============================================================ */

const Bots = {
  list: [],
  group: null,
  init: function () {
    if (this.group) scene.remove(this.group);
    this.list.length = 0;
    this.group = new THREE.Group();
    scene.add(this.group);
  },
  clear: function () {
    for (let i = 0; i < this.list.length; i++) {
      if (this.list[i].obj) this.group.remove(this.list[i].obj);
    }
    this.list.length = 0;
  },
  aliveOf: function (team) {
    let n = 0;
    for (let i = 0; i < this.list.length; i++) {
      if (this.list[i].alive && this.list[i].team === team) n++;
    }
    return n;
  },
  spawn: function (x, z, team, opts) {
    opts = opts || {};
    const b = {
      x: x, z: z, y: 0, yaw: 0,
      team: team,                      /* 0 = 玩家阵营 1 = 敌对 */
      hp: opts.hp || 100, maxHp: opts.hp || 100,
      armor: opts.armor || 0,
      alive: true,
      def: opts.def || WEAPON_BY_ID[pick(['m4a1', 'ak47', 'mp5', 'm870', 'scar', 'mk14'])],
      skill: opts.skill === undefined ? 0.5 : opts.skill,
      speed: opts.speed || rnd(2.7, 3.5),
      objective: opts.objective || null,
      hold: !!opts.hold,
      role: opts.role || '',
      aggro: 0,
      target: null, lastSeen: null, reactT: 0, fireCd: 0,
      reloadT: 0, ammo: 30, strafeDir: Math.random() < 0.5 ? 1 : -1, strafeT: 0,
      stuckT: 0, hitFlash: 0, walkT: 0, deadT: 12, spawnT: 0.45,
      patrolPoint: null, loot: opts.loot || 0
    };
    b.y = groundAt(x, z, 20);
    b.ammo = Math.max(1, b.def.mag);
    b.obj = buildBotModel(b);
    b.obj.position.set(x, b.y, z);
    b.obj.rotation.y = Math.random() * Math.PI * 2;
    b.yaw = b.obj.rotation.y;
    this.group.add(b.obj);
    b.takeDamage = function (dmg, part, from, byPlayer) { botTakeDamage(b, dmg, part, from, byPlayer); };
    this.list.push(b);
    return b;
  },
  update: function (dt, ctx) {
    ctx = ctx || {};
    for (let i = 0; i < this.list.length; i++) {
      const b = this.list[i];
      if (!b.alive) { updateDead(b, dt); continue; }
      updateBot(b, dt, ctx);
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      if (!this.list[i].alive && this.list[i].deadT <= 0) {
        this.group.remove(this.list[i].obj);
        this.list.splice(i, 1);
      }
    }
  },
  /* 玩家射击命中判定 */
  raycast: function (origin, dir, maxDist) {
    let best = null;
    for (let i = 0; i < this.list.length; i++) {
      const b = this.list[i];
      if (!b.alive) continue;
      const headC = { x: b.x, y: b.y + 1.62, z: b.z };
      const bodyC = { x: b.x, y: b.y + 1.02, z: b.z };
      const t1 = raySphere(origin, dir, headC, 0.23);
      const t2 = raySphere(origin, dir, bodyC, 0.42);
      let t = -1, part = null;
      if (t1 > 0) { t = t1; part = 'head'; }
      if (t2 > 0 && (t < 0 || t2 < t)) { t = t2; part = 'body'; }
      if (t > 0 && t < maxDist && (!best || t < best.dist)) best = { dist: t, bot: b, part: part };
    }
    return best;
  }
};

function raySphere(o, d, c, r) {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - cc;
  if (disc < 0) return -1;
  const sq = Math.sqrt(disc);
  let t = -b - sq;
  if (t < 0.05) t = -b + sq;
  return t > 0.05 ? t : -1;
}

/* ---------------- 模型 ---------------- */
const GEO_SPH = new THREE.SphereGeometry(1, 10, 8);

function buildBotModel(b) {
  const g = new THREE.Group();
  /* 0 = 玩家阵营（蓝）／1 = 匪徒（红）／2 = 敌对雇佣兵（军绿，和匪徒也互相开火） */
  const cloth = b.team === 1 ? 0x6b3b32 : (b.team === 2 ? 0x4a5138 : 0x3a4a5c);
  const vest = b.team === 1 ? 0x352622 : (b.team === 2 ? 0x2c3124 : 0x2b3440);
  const M = {
    cloth: new THREE.MeshLambertMaterial({ color: cloth }),
    vest: new THREE.MeshLambertMaterial({ color: vest }),
    skin: new THREE.MeshLambertMaterial({ color: 0x9a7a5e }),
    gun: new THREE.MeshLambertMaterial({ color: 0x2a2e31 })
  };
  function bx(w, h, d, x, y, z, m) {
    const mesh = new THREE.Mesh(GEO_BOX, m);
    mesh.scale.set(w, h, d); mesh.position.set(x, y, z);
    g.add(mesh); return mesh;
  }
  const legL = bx(0.17, 0.86, 0.19, -0.13, 0.43, 0, M.vest);
  const legR = bx(0.17, 0.86, 0.19, 0.13, 0.43, 0, M.vest);
  bx(0.52, 0.62, 0.30, 0, 1.18, 0, M.cloth);
  bx(0.56, 0.38, 0.34, 0, 1.22, 0, M.vest);
  const head = new THREE.Mesh(GEO_SPH, M.skin);
  head.scale.setScalar(0.155); head.position.set(0, 1.66, 0); g.add(head);
  bx(0.31, 0.14, 0.34, 0, 1.76, 0, M.vest);
  const armL = bx(0.13, 0.5, 0.14, -0.31, 1.14, -0.1, M.cloth);
  const armR = bx(0.13, 0.5, 0.14, 0.31, 1.14, -0.12, M.cloth);
  const gun = bx(0.08, 0.1, 0.75, 0.22, 1.16, -0.42, M.gun);
  b.parts = {
    legL: legL, legR: legR, armL: armL, armR: armR, head: head, gun: gun,
    flashMats: [M.cloth, M.vest, M.skin, M.gun]
  };
  return g;
}

function updateDead(b, dt) {
  b.deadT -= dt;
  if (!b.obj) return;
  const t = clamp((12 - b.deadT) * 5, 0, 1);
  b.obj.rotation.x = -Math.PI / 2 * t;
  b.obj.position.y = b.y + 0.16 * t;
}

function updateBotVisual(b, dt, moving) {
  b.walkT += dt * (moving ? 9 : 2.5);
  const sw = Math.sin(b.walkT) * (moving ? 0.55 : 0.04);
  if (b.parts) {
    b.parts.legL.rotation.x = sw;
    b.parts.legR.rotation.x = -sw;
    b.parts.armL.rotation.x = -sw * 0.6;
    b.parts.armR.rotation.x = -0.4 + sw * 0.15;
  }
  if (b.obj) {
    b.obj.position.x = b.x;
    b.obj.position.z = b.z;
    b.obj.position.y = b.y + (moving ? Math.abs(Math.sin(b.walkT)) * 0.035 : 0);
    b.obj.rotation.y = lerpAngle(b.obj.rotation.y, b.yaw, Math.min(1, dt * 9));
  }
  if (b.hitFlash > 0) {
    b.hitFlash -= dt * 5;
    const on = b.hitFlash > 0;
    b.parts.flashMats.forEach(function (m) {
      m.emissive.setHex(on ? 0x771d18 : 0x000000);
    });
  }
  /* 生成淡入：别再「啪」一下凭空出现 */
  if (b.spawnT > 0) {
    b.spawnT -= dt;
    const o = clamp(1 - b.spawnT / 0.45, 0, 1);
    b.parts.flashMats.forEach(function (m) {
      m.transparent = o < 0.999;
      m.opacity = o;
      m.needsUpdate = true;
    });
    if (b.obj) b.obj.scale.setScalar(0.88 + 0.12 * o);
  } else if (b.parts && b.parts.flashMats[0] && b.parts.flashMats[0].transparent) {
    b.parts.flashMats.forEach(function (m) { m.transparent = false; m.opacity = 1; m.needsUpdate = true; });
    if (b.obj) b.obj.scale.setScalar(1);
  }
}

/* ---------------- 伤害 ---------------- */
function botTakeDamage(b, dmg, part, from, byPlayer) {
  if (!b.alive) return;
  let real = dmg;
  if (b.armor > 0) {
    const abs = Math.min(b.armor, dmg * 0.5);
    b.armor -= abs; real = dmg - abs;
  }
  b.hp -= real;
  b.hitFlash = 1;
  b.aggro = Math.max(b.aggro, 0.9);
  if (from) b.lastSeen = { x: from.x, z: from.z, y: from.y || 0 };
  if (b.hp <= 0) {
    b.hp = 0;
    b.alive = false;
    b.deadT = 12;
    b.killedByPlayer = !!byPlayer;
    if (hooks.onKill) hooks.onKill(b, from, !!byPlayer);
  }
}

/* ---------------- 警觉：枪声 / 围攻 ---------------- */
Bots.alert = function (x, z, radius) {
  for (let i = 0; i < this.list.length; i++) {
    const b = this.list[i];
    if (!b.alive || b.team === 0) continue;
    if (dist2D(b.x, b.z, x, z) > (radius || 95)) continue;
    b.aggro = Math.max(b.aggro, 0.8);
    b.lastSeen = { x: x + rnd(-3, 3), z: z + rnd(-3, 3), y: 0 };
    b.reactT = Math.min(b.reactT, 0.35);
  }
};

Bots.hunt = function (x, z, n) {
  const arr = this.list.filter(function (b) { return b.alive && b.team !== 0; });
  arr.sort(function (a, c) { return dist2D(a.x, a.z, x, z) - dist2D(c.x, c.z, x, z); });
  const pickN = Math.min(n || 2, arr.length);
  for (let i = 0; i < pickN; i++) {
    const b = arr[i];
    b.hold = false;
    b.aggro = Math.max(b.aggro, 0.72);
    b.lastSeen = { x: x + rnd(-9, 9), z: z + rnd(-9, 9), y: 0 };
  }
};

/* ---------------- 感知 ---------------- */
function botEye(b) { return { x: b.x, y: b.y + 1.62, z: b.z }; }

function canSee(b, tx, ty, tz) {
  const e = botEye(b);
  const dx = tx - e.x, dy = ty - e.y, dz = tz - e.z;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (dist < 0.6) return true;
  const dir = { x: dx / dist, y: dy / dist, z: dz / dist };
  return rayWorld(e, dir, Math.max(0.1, dist - 0.25)) < 0;
}

/* 玩家是否看得见某个点：刷怪时用来避免「凭空闪现在眼前」 */
function playerCanSee(x, y, z) {
  if (typeof P === 'undefined' || !P.alive) return false;
  const e = { x: P.pos.x, y: P.pos.y + (P.eyeNow || 1.62), z: P.pos.z };
  const dx = x - e.x, dy = (y || 0) - e.y, dz = z - e.z;
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (d < 0.5) return true;
  const dir = { x: dx / d, y: dy / d, z: dz / d };
  return rayWorld(e, dir, d - 0.3) < 0;
}
window.playerCanSee = playerCanSee;

function lerpAngle(a, b, t) {  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/* ---------------- 避障移动 ---------------- */
const _botPos = { x: 0, y: 0, z: 0 };
function steerTo(b, tx, tz, dt, speedMul) {
  let dx = tx - b.x, dz = tz - b.z;
  const len = Math.sqrt(dx * dx + dz * dz);
  if (len < 0.7) return false;
  let dirx = dx / len, dirz = dz / len;
  const headY = b.y + 1.7;
  const probe = 1.8;
  const angles = [0, 0.45, -0.45, 0.95, -0.95, 1.5, -1.5, 2.2, -2.2];
  let found = false;
  for (let i = 0; i < angles.length; i++) {
    const a = angles[i];
    const rx = dirx * Math.cos(a) - dirz * Math.sin(a);
    const rz = dirx * Math.sin(a) + dirz * Math.cos(a);
    if (!blocking(b.x + rx * probe, b.z + rz * probe, 0.45, b.y + 0.05, headY)) {
      dirx = rx; dirz = rz; found = true; break;
    }
  }
  if (!found) { dirx = -dirx; dirz = -dirz; }
  const step = b.speed * (speedMul || 1) * dt;
  _botPos.x = b.x; _botPos.y = b.y; _botPos.z = b.z;
  moveWithCollision(_botPos, dirx * step, dirz * step, 0.4, headY);
  const moved = Math.abs(_botPos.x - b.x) + Math.abs(_botPos.z - b.z);
  b.x = _botPos.x; b.z = _botPos.z;
  b.yaw = Math.atan2(-dirx, -dirz);
  if (moved < step * 0.25) b.stuckT += dt; else b.stuckT = Math.max(0, b.stuckT - dt * 0.5);
  return true;
}

/* ---------------- 主 AI ---------------- */
function updateBot(b, dt, ctx) {
  /* 收集敌人 */
  const enemies = [];
  if (b.team !== 0 && ctx.playerAlive !== false && P.alive) {
    enemies.push({ x: P.pos.x, y: P.pos.y, z: P.pos.z, isPlayer: true, dist: dist2D(b.x, b.z, P.pos.x, P.pos.z) });
  }
  for (let i = 0; i < Bots.list.length; i++) {
    const o = Bots.list[i];
    if (!o.alive || o.team === b.team) continue;
    enemies.push({ x: o.x, y: o.y, z: o.z, bot: o, isPlayer: false, dist: dist2D(b.x, b.z, o.x, o.z) });
  }
  enemies.sort(function (a, c) { return a.dist - c.dist; });

  /* 室内大图（安全区）：一个 2 公里的大厅里 230 米对射太离谱，视距收到 130 米 */
  const VIEW = (world.map && world.map.indoor) ? 62 : 175;
  let seen = null;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.dist > VIEW) continue;
    if (canSee(b, e.x, e.y + 1.45, e.z)) { seen = e; break; }
  }
  if (seen) {
    /* 注意：enemies 每帧都重建，不能拿对象引用比“是否换目标”，否则反应时间永远重置、一枪不放 */
    const tKey = seen.bot ? seen.bot : 'player';
    if (b.tKey !== tKey) {
      b.tKey = tKey;
      b.reactT = 0.42 + (1 - b.skill) * 0.75;
    }
    b.target = seen;
    b.lastSeen = { x: seen.x, z: seen.z, y: seen.y };
    b.aggro = 1;
  } else {
    b.aggro = Math.max(0, b.aggro - dt * 0.15);
  }

  if (b.fireCd > 0) b.fireCd -= dt;
  if (b.reactT > 0) b.reactT -= dt;
  if (b.strafeT > 0) b.strafeT -= dt; else { b.strafeT = rnd(1.1, 2.8); b.strafeDir *= -1; }
  if (b.reloadT > 0) {
    b.reloadT -= dt;
    if (b.reloadT <= 0) b.ammo = Math.max(1, b.def.mag);
  }

  let moving = false;
  if (seen) {
    b.yaw = Math.atan2(-(seen.x - b.x), -(seen.z - b.z));
    const dist = seen.dist;
    const optimal = b.def.cls === 'SG' ? 7 : ((b.def.cls === 'SR' || b.def.cls === 'DMR') ? 26 : 12);
    if (dist > optimal * 1.8) {
      moving = steerTo(b, seen.x, seen.z, dt, 1.0);
    } else if (dist < optimal * 0.5 && b.def.cls !== 'SG') {
      moving = steerTo(b, b.x * 2 - seen.x, b.z * 2 - seen.z, dt, 0.9);
    } else {
      const px = -(seen.z - b.z), pz = (seen.x - b.x);
      const pl = Math.max(0.001, Math.sqrt(px * px + pz * pz));
      moving = steerTo(b, b.x + px / pl * b.strafeDir * 4, b.z + pz / pl * b.strafeDir * 4, dt, 0.7);
      b.yaw = Math.atan2(-(seen.x - b.x), -(seen.z - b.z));
    }
    if (b.reactT <= 0 && b.reloadT <= 0 && b.fireCd <= 0 && dist < 85) botShoot(b, seen, dist);
    if (b.ammo <= 0 && b.reloadT <= 0) {
      b.reloadT = b.def.reload * 1.25;
      b.fireCd = Math.max(b.fireCd, b.def.reload * 1.25);
    }
  } else if (b.lastSeen && b.aggro > 0.25) {
    moving = steerTo(b, b.lastSeen.x, b.lastSeen.z, dt, 1.1);
    b.yaw = Math.atan2(-(b.lastSeen.x - b.x), -(b.lastSeen.z - b.z));
    if (dist2D(b.x, b.z, b.lastSeen.x, b.lastSeen.z) < 3) b.lastSeen = null;
  } else {
    let obj = b.objective;
    if (!obj || b.hold) {
      if (!b.patrolPoint || dist2D(b.x, b.z, b.patrolPoint.x, b.patrolPoint.z) < 4) {
        const pts = world.map ? world.map.patrol : [];
        b.patrolPoint = pts.length ? pick(pts) : { x: rnd(-40, 40), z: rnd(-40, 40) };
      }
      obj = b.patrolPoint;
    }
    moving = steerTo(b, obj.x, obj.z, dt, 0.55);
  }

  if (b.stuckT > 1.5) {
    b.stuckT = 0;
    b.patrolPoint = { x: b.x + rnd(-16, 16), z: b.z + rnd(-16, 16) };
    b.objective = null;
    b.lastSeen = null;
  }

  const g = groundAt(b.x, b.z, b.y + 0.7);
  b.y = lerp(b.y, g, Math.min(1, dt * 12));
  updateBotVisual(b, dt, moving);
}

/* ---------------- 开火 ---------------- */
function botShoot(b, seen, dist) {
  window.__botShots = (window.__botShots || 0) + 1;
  const def = b.def;
  if (b.ammo <= 0) return;
  b.ammo--;
  const interval = 60 / def.rpm;
  b.burst = (b.burst || 0) + 1;
  const burstLen = 5 + Math.floor(b.skill * 9);
  if (b.burst >= burstLen) {
    b.burst = 0;
    b.fireCd = rnd(0.85, 1.9);
  } else {
    b.fireCd = interval * (def.auto ? rnd(0.9, 1.2) : rnd(1.6, 2.6));
  }

  const e = botEye(b);
  const aimY = seen.isPlayer ? (P.pos.y + 1.32) : (seen.y + 1.32);
  const dir = new THREE.Vector3(seen.x - e.x, aimY - e.y, seen.z - e.z).normalize();

  /* 弹道收紧：人机也基本打在准心里，不再到处乱飘 */
  let spread = 0.030 + (1 - b.skill) * 0.055 + dist * 0.0014;
  if (P.crouch) spread *= 0.9;
  const mv = Math.sqrt(P.vel.x * P.vel.x + P.vel.z * P.vel.z);
  spread *= 1 + mv * 0.012;
  const ang = Math.random() * Math.PI * 2;
  const r = Math.sqrt(Math.random()) * spread;
  const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, dir).normalize();
  dir.addScaledVector(right, Math.cos(ang) * r).addScaledVector(up, Math.sin(ang) * r).normalize();

  let hitDist = rayWorld(e, dir, 140);
  if (hitDist < 0) hitDist = 140;

  if (seen.isPlayer && P.alive) {
    const headC = { x: P.pos.x, y: P.pos.y + P.eyeNow, z: P.pos.z };
    const bodyC = { x: P.pos.x, y: P.pos.y + 1.0, z: P.pos.z };
    let t = raySphere(e, dir, headC, 0.24);
    let head = true;
    const t2 = raySphere(e, dir, bodyC, 0.40);
    if (t2 > 0 && (t < 0 || t2 < t)) { t = t2; head = false; }
    if (t > 0 && t < hitDist) {
      /* 室内大图：大厅里没有遮挡，命中系数再压一档，不然开局就被秒 */
      const dmgK = (world.map && world.map.indoor) ? 0.17 : 0.30;
      const dmg = def.dmg * (head ? 1.7 : 1.0) * dmgK;
      damagePlayer(dmg, { x: b.x, z: b.z });
      spawnBlood({ x: headC.x, y: headC.y, z: headC.z });
      hitDist = t;
    }
  } else if (seen.bot) {
    const tb = Bots.raycast(e, dir, hitDist);
    if (tb && tb.dist < hitDist) {
      tb.bot.takeDamage(def.dmg * 0.52 * (tb.part === 'head' ? 1.7 : 1), tb.part, b);
      spawnBlood({ x: e.x + dir.x * tb.dist, y: e.y + dir.y * tb.dist, z: e.z + dir.z * tb.dist });
      hitDist = tb.dist;
    }
  }

  const end = { x: e.x + dir.x * hitDist, y: e.y + dir.y * hitDist, z: e.z + dir.z * hitDist };
  spawnTracer({ x: e.x + dir.x * 0.7, y: e.y - 0.12, z: e.z + dir.z * 0.7 }, end, 0xffaa55);
  AudioSys.distantShot(def, distTo(P.pos, b));
  if (b.parts) b.parts.armR.rotation.x = -1.0;
}

function distTo(p, b) {
  return Math.sqrt((p.x - b.x) * (p.x - b.x) + (p.z - b.z) * (p.z - b.z));
}

AudioSys.distantShot = function (def, dist) {
  if (!this.ready) return;
  if (dist > 90) return;
  const gain = clamp(0.3 - dist * 0.0028, 0.02, 0.3);
  this._noiseBurst(0.12, 1100, 0.8, gain);
};
