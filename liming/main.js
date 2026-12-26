'use strict';
/* ============================================================
   黎明之下 (BEFORE DAWN) —— 主逻辑
   大厅 / 搜打撤模式 / 拆弹爆破模式 / HUD / 雷达
   ============================================================ */

const $ = function (id) { return document.getElementById(id); };

const UI = {
  hud: $('hud'), menu: $('menu'), pause: $('pause'), buy: $('buy'), result: $('result'),
  timer: $('timer'), objective: $('objective'), scoreline: $('scoreline'),
  headfill: $('headfill'), headnum: $('headnum'), hpfill: $('hpfill'), armfill: $('armfill'), hpnum: $('hpnum'), armnum: $('armnum'),
  medpanel: $('medpanel'), medlist: $('medlist'),
  wname: $('wname'), mag: $('mag'), res: $('res'), wstate: $('wstate'),
  feed: $('feed'), prompt: $('prompt'), toasts: $('toasts'), hitmarker: $('hitmarker'),
  vignette: $('vignette'),
  exBar: $('extractbar'), exFill: $('extractfill'), exLabel: $('extractlabel'),
  plBar: $('plantbar'), plFill: $('plantfill'), plLabel: $('plantlabel'),
  loading: $('loading'), xh: $('xh'), radar: $('radar'),
  inv: $('inv'), invBody: $('invBody'), lockHint: $('lockhint'), lootGrid: $('lootGrid'),
  loot: $('loot'), lobtt: $('lootClose'),
  shop: $('shop'), shopBody: $('shopBody'),
  exFade: $('exFade'), exFadeSub: $('exFadeSub'),
  tut: $('tut'), tutList: $('tutList')
};
const xhCtx = UI.xh.getContext('2d');
const radarCtx = UI.radar.getContext('2d');

let state = 'menu';          /* menu | playing | paused | buying | result */
let loopStarted = false;
let lastHudUpdate = 0;
let settleTimer = 0;

const selected = { mode: 'extract', map: 'rust', primary: 'm4a1', side: 'atk' };

/* ---------------- 存档 ---------------- */
const SAVE_KEY = 'before_dawn_save_v1';
let save = { money: 0, runs: 0, kills: 0, wins: 0, sens: 1, vol: 0.55, fov: 78, pack: 1, armorTier: 1, helm: 1, rig: 1, owned: ['m4a1', 'mp5', 'ak47', 'glock', 'knife'], attach: {} };
try {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw) save = Object.assign(save, JSON.parse(raw));
} catch (e) { }
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { }
}

/* ---------------- 装备 / 商店 ---------------- */
const PACKS = [
  { id: 0, name: '无背包', cap: 8000, slots: 4, price: 0, note: '4 格 · 只能带少量现金' },
  { id: 1, name: '轻型背包', cap: 25000, slots: 8, price: 5000, note: '8 格 · 携带上限 $25,000' },
  { id: 2, name: '战术背包', cap: 60000, slots: 12, price: 18000, note: '12 格 · 携带上限 $60,000' },
  { id: 3, name: '行军背包', cap: 120000, slots: 16, price: 42000, note: '16 格 · 携带上限 $120,000' }
];
const ARMORS = [
  { id: 0, name: '无护甲', armor: 0, price: 0, note: '裸装进场' },
  { id: 1, name: '轻型防弹衣', armor: 35, price: 6000, note: '护甲 35' },
  { id: 2, name: '军用防弹衣', armor: 60, price: 16000, note: '护甲 60' },
  { id: 3, name: '重型复合甲', armor: 90, price: 40000, note: '护甲 90，移动略慢' }
];
const HELMETS = [
  { id: 0, name: '无头盔', armor: 0, price: 0, note: '裸头进场' },
  { id: 1, name: '轻型头盔', armor: 25, price: 3500, note: '头部耐久 25' },
  { id: 2, name: '军用头盔', armor: 45, price: 9000, note: '头部耐久 45' },
  { id: 3, name: '重型头盔', armor: 70, price: 22000, note: '头部耐久 70，减伤更高' }
];
const RIGS = [
  { id: 0, name: '简易胸挂', slots: 4, price: 0, note: '4 个弹匣位' },
  { id: 1, name: '战术胸挂', slots: 6, price: 4500, note: '6 个弹匣位 · 药品独立携带' },
  { id: 2, name: '突击胸挂', slots: 8, price: 12000, note: '8 个弹匣位 · 换弹更快' }
];
const ITEMS = {
  medkit: { name: '医疗包', icon: '✚', kind: 'heal', hp: 60, color: '#e0705e', desc: '恢复 60 生命' },
  bandage: { name: '绷带', icon: '▤', kind: 'heal', hp: 25, color: '#cfd6dc', desc: '恢复 25 生命' },
  repair: { name: '修甲包', icon: '⛨', kind: 'repair', armor: 45, color: '#7fb6dd', desc: '修复 45 护甲耐久' },
  stim: { name: '肾上腺素', icon: '⌁', kind: 'stim', hp: 20, color: '#8fe0b0', desc: '回血 20 · 12 秒加速' }
};
const ATTACH = {
  optic: [
    { id: 'none', name: '机械瞄具', price: 0, zoom: 1, spread: 0 },
    { id: 'reddot', name: '红点镜', price: 3500, zoom: 1.15, spread: -8 },
    { id: 'scope4', name: '4 倍战术镜', price: 9000, zoom: 2.6, spread: -14 }
  ],
  muzzle: [
    { id: 'none', name: '裸枪口', price: 0, recoil: 0 },
    { id: 'comp', name: '枪口补偿器', price: 4200, recoil: -18 },
    { id: 'supp', name: '消音器', price: 7800, recoil: -8 }
  ],
  mag: [
    { id: 'none', name: '标准弹匣', price: 0, mag: 0 },
    { id: 'ext', name: '扩容弹匣', price: 3000, mag: 40 }
  ]
};

function attachOf(wid) {
  save.attach = save.attach || {};
  if (!save.attach[wid]) save.attach[wid] = { optic: 'none', muzzle: 'none', mag: 'none' };
  return save.attach[wid];
}
function attachPrice(wid) {
  const a = attachOf(wid);
  let v = 0;
  ['optic', 'muzzle', 'mag'].forEach(function (k) {
    const it = ATTACH[k].find(function (x) { return x.id === a[k]; });
    if (it) v += it.price;
  });
  return v;
}
function gearValue() {
  const w = WEAPON_BY_ID[selected.primary];
  const armor = ARMORS[save.armorTier || 0] || ARMORS[0];
  const pack = PACKS[save.pack || 0] || PACKS[0];
  const helm = HELMETS[save.helm || 0] || HELMETS[0];
  const rig = RIGS[save.rig || 0] || RIGS[0];
  return (w ? w.price : 0) + armor.price + pack.price + helm.price + rig.price + attachPrice(selected.primary);
}
function money() { return Math.round(save.money || 0); }
function spend(v) {
  if (money() < v) { toast('资金不足，还差 $' + Math.round(v - money()), '#e06a5c'); return false; }
  save.money -= v;
  persist();
  return true;
}

/* 把配件效果套到武器数据上（不改原始表） */
function moddedDef(base, wid) {
  const a = attachOf(wid);
  const op = ATTACH.optic.find(function (x) { return x.id === a.optic; }) || ATTACH.optic[0];
  const mu = ATTACH.muzzle.find(function (x) { return x.id === a.muzzle; }) || ATTACH.muzzle[0];
  const mg = ATTACH.mag.find(function (x) { return x.id === a.mag; }) || ATTACH.mag[0];
  const d = Object.assign({}, base);
  d.zoom = base.zoom * op.zoom;
  d.spread = Math.max(0.4, base.spread * (1 + op.spread / 100));
  d.recoil = Math.max(0.2, base.recoil * (1 + mu.recoil / 100));
  if (mg.mag) d.mag = mg.mag;
  return d;
}

/* ---------------- 商店界面 ---------------- */
const Shop = {
  tab: 'weapon', modW: 'm4a1', open: false,
  show: function () {
    this.open = true;
    if (typeof Tutorial !== 'undefined' && Tutorial.on) Tutorial.note('shop');
    this.render();
    UI.shop.classList.remove('hidden');
    document.querySelectorAll('#shop .shoptabs span').forEach(function (s) {
      s.classList.toggle('on', s.dataset.tab === Shop.tab);
    });
  },
  hide: function () {
    this.open = false;
    UI.shop.classList.add('hidden');
    buildMapCards();
    updateStashUI();
  },
  render: function () {
    $('shopMoney').textContent = '$' + money().toLocaleString();
    $('shopGear').textContent = gearValue().toLocaleString();
    const body = UI.shopBody;
    body.innerHTML = '';
    const self = this;

    if (this.tab === 'weapon') {
      WEAPONS.forEach(function (w) {
        if (w.cls === 'PISTOL' || w.cls === 'MELEE') return;
        const owned = (save.owned || []).indexOf(w.id) >= 0;
        const row = document.createElement('div');
        row.className = 'shoprow';
        row.innerHTML = '<div class="nm">' + w.cn + '<small>' + w.dmg + ' 伤害 · ' + w.rpm + ' 射速 · ' + (w.ammo || '') + ' · ' + w.desc + '</small></div>' +
          '<div class="pr">' + (owned ? '已拥有' : '$' + w.price.toLocaleString()) + '</div>';
        const btn = document.createElement('button');
        if (owned) {
          btn.textContent = selected.primary === w.id ? '已选择' : '选择';
          if (selected.primary === w.id) btn.className = 'on';
          btn.onclick = function () { selected.primary = w.id; self.render(); buildWeaponList(); };
          row.appendChild(btn);
          /* 已拥有的枪也能再买一把，直接进仓库（可以卖钱或换着用） */
          const btn2 = document.createElement('button');
          btn2.textContent = '再买 $' + Math.round(w.price * 0.8).toLocaleString();
          btn2.style.marginLeft = '6px';
          btn2.onclick = function () {
            if (!spend(Math.round(w.price * 0.8))) return;
            WH.add('weapon', w.id, true);
            toast('已存入仓库：' + w.cn, '#76ff9f');
            self.render();
          };
          row.appendChild(btn2);
        } else {
          btn.textContent = '购买';
          btn.onclick = function () {
            if (!spend(w.price)) return;
            save.owned = save.owned || [];
            save.owned.push(w.id);
            persist();
            toast('已购买 ' + w.cn, '#76ff9f');
            self.render();
          };
          row.appendChild(btn);
        }
        body.appendChild(row);
      });
    } else if (this.tab === 'med') {
      const list = ['medkit', 'bandage', 'repair', 'stim'];
      list.forEach(function (id) {
        const d = ITEMS[id];
        const row = document.createElement('div');
        row.className = 'shoprow';
        row.innerHTML = '<div class="nm">' + d.icon + ' ' + d.name + '<small>' + d.desc + '</small></div>' +
          '<div class="pr">$500</div>';
        const btn = document.createElement('button');
        btn.textContent = '购买';
        btn.onclick = function () {
          if (!spend(500)) return;
          save.stash = save.stash || {};
          save.stash[id] = (save.stash[id] || 0) + 1;
          persist();
          toast('已存入仓库：' + d.name, '#76ff9f');
          self.render();
        };
        row.appendChild(btn);
        body.appendChild(row);
      });
    } else if (this.tab === 'armor' || this.tab === 'pack' || this.tab === 'helm' || this.tab === 'rig') {
      const key = this.tab === 'armor' ? 'armorTier' : (this.tab === 'pack' ? 'pack' : (this.tab === 'helm' ? 'helm' : 'rig'));
      const table = { armor: ARMORS, pack: PACKS, helm: HELMETS, rig: RIGS };
      const list = table[this.tab] || [];
      list.forEach(function (it) {
        const cur = (save[key] || 0) === it.id;
        const row = document.createElement('div');
        row.className = 'shoprow';
        row.innerHTML = '<div class="nm">' + it.name + '<small>' + it.note + '</small></div>' +
          '<div class="pr">' + (cur ? '使用中' : (it.price ? '$' + it.price.toLocaleString() : '免费')) + '</div>';
        const btn = document.createElement('button');
        btn.textContent = cur ? '已装备' : (it.id < (save[key] || 0) ? '切换' : '购买');
        if (cur) btn.className = 'own';
        btn.onclick = function () {
          if (cur) return;
          if ((save[key] || 0) > it.id) {
            /* 换回便宜的旧件：把贵的塞进仓库，别白买 */
            const old = save[key] || 0;
            save[key] = it.id;
            if (old > 0) WH.add(self.tab, old, true);
            persist(); self.render(); updateStashUI(); return;
          }
          if (!spend(it.price)) return;
          const old = save[key] || 0;
          if (old > 0 && old !== it.id) WH.add(self.tab, old, true);
          save[key] = it.id;
          persist();
          toast('已装备 ' + it.name + '（旧件已进仓库）', '#76ff9f');
          updateStashUI();
          self.render();
        };
        row.appendChild(btn);
        body.appendChild(row);
      });
    } else {
      /* 改枪 */
      const pick = document.createElement('div');
      pick.className = 'modpick';
      (save.owned || []).forEach(function (id) {
        const w = WEAPON_BY_ID[id];
        if (!w) return;
        const s = document.createElement('span');
        s.textContent = w.name;
        if (self.modW === id) s.className = 'on';
        s.onclick = function () { self.modW = id; self.render(); };
        pick.appendChild(s);
      });
      body.appendChild(pick);

      const wid = this.modW;
      const cur = attachOf(wid);
      const rows = [
        { key: 'optic', label: '瞄具' },
        { key: 'muzzle', label: '枪口' },
        { key: 'mag', label: '弹匣' }
      ];
      rows.forEach(function (r) {
        const row = document.createElement('div');
        row.className = 'shoprow';
        row.innerHTML = '<div class="nm">' + r.label + '<small>' + ATTACH[r.key].map(function (x) { return x.name; }).join(' / ') + '</small></div>';
        ATTACH[r.key].forEach(function (opt) {
          const btn = document.createElement('button');
          btn.textContent = opt.name;
          if (cur[r.key] === opt.id) btn.className = 'on';
          btn.onclick = function () {
            if (cur[r.key] === opt.id) return;
            if (opt.price) { if (!spend(opt.price)) return; }
            cur[r.key] = opt.id;
            persist();
            toast('已改装：' + opt.name, '#76ff9f');
            self.render();
          };
          row.appendChild(btn);
        });
        body.appendChild(row);
      });
    }
  }
};

/* ---------------- 提示 / 信息流 ---------------- */
function toast(text, color) {
  const d = document.createElement('div');
  d.className = 'toast';
  d.textContent = text;
  if (color) d.style.color = color;
  UI.toasts.appendChild(d);
  setTimeout(function () { d.remove(); }, 2200);
}
let feedItems = [];
function addFeed(killer, victim, byPlayer) {
  const d = document.createElement('div');
  d.className = 'feedrow';
  d.innerHTML = '<span class="' + (byPlayer ? 'k' : '') + '">' + killer + '</span> → <span class="' + (byPlayer ? 'v' : '') + '">' + victim + '</span>';
  UI.feed.appendChild(d);
  feedItems.push(d);
  while (feedItems.length > 5) { feedItems.shift().remove(); }
  setTimeout(function () { d.remove(); const i = feedItems.indexOf(d); if (i >= 0) feedItems.splice(i, 1); }, 5000);
}
let hitMarkerT = 0;
function flashHitMarker() { hitMarkerT = 0.14; }

/* ============================================================
   开场剧情 CG：用引擎实拍的镜头飞行 + 字幕
   ============================================================ */
const STORY = [
  { t: 0.0, text: '2071 年，最后一场战争把天空烧成了铁锈色。' },
  { t: 5.0, text: '西特工程场的塔吊下，还散落着上一批「清道夫」留下的行囊。' },
  { t: 10.5, text: '你在一座半塌的仓房里醒过来，腕上的终端只剩两行字：' },
  { t: 15.0, text: '「带走能带走的。活着走出去。」' },
  { t: 20.0, text: '工厂那边的战备区还亮着灯，冻港的雪已经下到第三个月。' },
  { t: 25.5, text: '三轮车、狙击镜、止痛针——所有东西都得自己去抢。' },
  { t: 30.0, text: '天亮之前，别让任何人看清你的脸。' }
];

const CG = {
  on: false, t: 0, dur: 36, idx: -1, look: null,
  play: function () {
    AudioSys.resume();
    this.on = true; this.t = 0; this.idx = -1;
    state = 'cg';
    inputEnabled = false;
    hideAll();
    UI.hud.classList.add('hidden');
    UI.menu.classList.add('hidden');
    $('cg').classList.remove('hidden');
    $('cgTitle').style.opacity = 0;
    $('cgText').style.opacity = 0;
    document.body.classList.remove('locked');
    if (document.exitPointerLock) { try { document.exitPointerLock(); } catch (e) { } }
    if (!window.__loopStarted) { window.__loopStarted = true; loop(); }
  },
  /* 镜头路径：按地图尺寸缩放，任何图都能飞 */
  path: function (k) {
    const s = (world.size || 300) / 300;
    const shots = [
      { p: [-120 * s, 46 * s, 120 * s], l: [10 * s, 6, -10 * s] },
      { p: [-60 * s, 22 * s, 66 * s], l: [-20 * s, 3, 20 * s] },
      { p: [-10 * s, 9 * s, 30 * s], l: [20 * s, 2, -20 * s] },
      { p: [40 * s, 16 * s, -30 * s], l: [10 * s, 4, -70 * s] },
      { p: [90 * s, 40 * s, -80 * s], l: [-10 * s, 4, -20 * s] },
      { p: [60 * s, 70 * s, 80 * s], l: [0, 0, 0] }
    ];
    const seg = (shots.length - 1) * k;
    const i = Math.min(shots.length - 2, Math.floor(seg));
    const f = seg - i;
    const a = shots[i], b = shots[i + 1];
    const e = f * f * (3 - 2 * f);
    return {
      p: [a.p[0] + (b.p[0] - a.p[0]) * e, a.p[1] + (b.p[1] - a.p[1]) * e, a.p[2] + (b.p[2] - a.p[2]) * e],
      l: [a.l[0] + (b.l[0] - a.l[0]) * e, a.l[1] + (b.l[1] - a.l[1]) * e, a.l[2] + (b.l[2] - a.l[2]) * e]
    };
  },
  tick: function (dt) {
    if (!this.on) return;
    this.t += dt;
    const k = Math.min(1, this.t / this.dur);
    const cam = this.path(k);
    camera.position.set(cam.p[0] + Math.sin(this.t * 0.35) * 1.2, cam.p[1], cam.p[2]);
    if (!this.look) this.look = new THREE.Vector3();
    this.look.set(cam.l[0], cam.l[1], cam.l[2]);
    camera.lookAt(this.look);

    /* 标题 0~4 秒 */
    $('cgTitle').style.opacity = (this.t > 0.6 && this.t < 4.4) ? 1 : 0;

    /* 字幕 */
    let cur = -1;
    for (let i = 0; i < STORY.length; i++) if (this.t >= STORY[i].t) cur = i;
    const next = cur + 1 < STORY.length ? STORY[cur + 1].t : this.dur;
    const el = $('cgText');
    if (cur >= 0 && this.t < next - 0.4) {
      if (this.idx !== cur) { this.idx = cur; el.textContent = STORY[cur].text; }
      el.style.opacity = 1;
    } else {
      el.style.opacity = 0;
    }

    if (this.t >= this.dur) this.end();
  },
  end: function () {
    this.on = false;
    $('cg').classList.add('hidden');
    $('cgText').style.opacity = 0;
    $('cgTitle').style.opacity = 0;
    save.cgSeen = true;
    persist();
    /* 回大厅 */
    state = 'menu';
    UI.menu.classList.remove('hidden');
    camera.position.set(0, 26, 70);
    camera.lookAt(0, 0, 0);
  }
};
window.CG = CG;

/* ---------------- 引擎钩子 ---------------- */
function installHooks() {
  hooks.onKill = function (bot, from, byPlayer) {
    const enemyName = bot.team === 2 ? '雇佣兵' : '匪徒';
    if (byPlayer && bot.team !== 0) {
      P.kills++;
      P.roundKills = (P.roundKills || 0) + 1;
      addFeed('你', enemyName, true);
    } else if (bot.team !== 0) {
      /* AI 之间互相击杀（雇佣兵打匪徒 / 匪徒打雇佣兵）也会进击杀栏 */
      addFeed(from && from.bot ? (from.bot.team === 2 ? '雇佣兵' : '匪徒') : '友军', enemyName, false);
    } else {
      addFeed('匪徒', '友军', false);
    }
    if (selected.mode === 'bomb' && byPlayer && bot.team !== 0) {
      P.money = Math.min(16000, P.money + 300);
    }
    /* 搜打撤 / 练习：被打死的人先倒地，1.2 秒后化成可搜索的背包 */
    if ((selected.mode === 'extract' || selected.mode === 'practice') && bot.team !== 0) {
      bot.deadT = 1.2;
      setTimeout(function () {
        if (selected.mode !== 'extract' && selected.mode !== 'practice') return;
        if (Ext.done) return;
        dropBotCorpse(bot);
      }, 1250);
    }
  };
  /* 联机真人队友阵亡：同样留下遗物背包 */
  hooks.onPeerDown = function (p) {
    if (selected.mode !== 'extract' && selected.mode !== 'practice') return;
    if (Ext.done) return;
    const cx = p.mesh ? p.mesh.position.x : P.pos.x;
    const cz = p.mesh ? p.mesh.position.z : P.pos.z;
    dropPeerCorpse({ name: p.name, x: cx, z: cz });
    toast((p.name || '队友') + ' 倒下了 · 他的遗物可以搜', '#e0705e');
  };
  hooks.onDeath = function () {
    if (state !== 'playing') return;
    if (selected.mode === 'extract') Ext.finish(false, '你被击倒了');
    else if (selected.mode === 'practice') {
      setTimeout(function () {
        if (selected.mode !== 'practice' || state !== 'playing') return;
        Ext.respawn();
      }, 1200);
    }
    else if (selected.mode === 'tutorial') {
      setTimeout(function () {
        if (!Tutorial.on) return;
        P.hp = 100; P.alive = true;
        P.pos.set(Tutorial.spawn.x, groundAt(Tutorial.spawn.x, Tutorial.spawn.z, 30), Tutorial.spawn.z);
        toast('训练营不会真的阵亡 · 已回到出生点', '#76ff9f');
      }, 900);
    }
    else Bomb.onPlayerDeath();
  };
  hooks.onDamage = function (dmg, from) {
    AudioSys.hurt();
  };
  hooks.onUnlock = function () {
    if (Meds.open || Shop.open) return;
    if (state === 'playing') openPause();
  };
  hooks.onKey = function (k) {
    if (state === 'playing' || state === 'buying') {
      if (k === '5') { Meds.toggle(); return; }
      if (k === 'h') useMed();
      if (k === 'tab') { if (state === 'playing') Inv.show(); return; }
      if (k === 'b') {
        if (selected.mode === 'bomb') { if (state === 'buying') closeBuy(); else openBuy(); }
        else if (selected.mode === 'tutorial') { if (Shop.open) Shop.hide(); else Shop.show(); }
        else if (selected.mode === 'practice') openPracticeShop();
      }
      if (k === 'g' && selected.mode === 'practice') Ext.spawnDrill(3);
      if (k === 'x' || k === 'c' || k === 'v') {
        const idx = k === 'x' ? 0 : (k === 'c' ? 1 : 2);
        if (useSkill(idx)) toast(SKILL_DEF[idx].label + ' · ' + SKILL_DEF[idx].desc, '#7fb8ff');
        return;
      }
      if (k === 'escape') openPause();
    } else if (state === 'paused') {
      if (k === 'escape') resumeGame();
    } else if (state === 'loot') {
      if (k === 'f' || k === 'escape' || k === 'tab') LootUI.close();
    } else if (state === 'inventory') {
      if (k === 'tab' || k === 'escape') Inv.hide();
    }
    if (Meds.open && (k === '1' || k === '2' || k === '3' || k === '4')) {
      const list = (P.items || []).filter(function (x) { return ITEMS[x.id]; });
      const it = list[parseInt(k, 10) - 1];
      if (it && useItem(it.id)) Meds.hide();
      return;
    }
    if (Meds.open && k === 'escape') Meds.hide();
  };
  hooks.onLock = function () {
    document.body.classList.add('locked');
    if (UI.lockHint) UI.lockHint.classList.add('hidden');
  };
  hooks.onWheel = function (d) {
    if (state !== 'playing' || !P.slots.length) return;
    const n = P.slots.length;
    for (let i = 1; i <= n; i++) {
      const idx = ((P.slot + d * i) % n + n) % n;
      if (P.slots[idx]) { switchSlot(idx); return; }
    }
  };
  hooks.onLockFail = function (n) {
    if (UI.lockHint && state === 'playing') UI.lockHint.classList.remove('hidden');
    if (n === 2) {
      toast('这套浏览器不允许锁定鼠标 → 已切到免锁定瞄准：直接移动鼠标转身，← → ↑ ↓ 辅助；想要标准手感请按 F11 全屏，或点右上角用系统浏览器打开后重进', '#e0a03c', 7000);
    }
  };
}

/* ---------------- 大厅 ---------------- */
function buildMapCards() {
  const grid = $('mapGrid');
  grid.innerHTML = '';
  /* 每张图可以限定模式：拆弹专用图只在拆弹模式出现 */
  const avail = MAP_LIST.filter(function (m) { return !m.only || m.only === selected.mode; });
  if (!avail.some(function (m) { return m.id === selected.map; })) {
    selected.map = avail.length ? avail[0].id : 'rust';
  }
  MAP_LIST.forEach(function (m) {
    if (m.only && m.only !== selected.mode) return;
    const d = document.createElement('div');
    d.className = 'mapcard' + (selected.map === m.id ? ' on' : '');
    d.dataset.map = m.id;
    const lockTag = (m.need && selected.mode === 'extract') ? '<div class="need" style="font-size:10px;color:' + (gearValue() >= m.need ? '#76ff9f' : '#e06a5c') + ';letter-spacing:1px">战备 $' + (m.need / 1000) + 'K</div>' : '';
    d.innerHTML = '<div class="size mono">' + m.size + '</div>' + lockTag +
      '<div class="art" style="background:' + artFor(m.id) + '"></div>' +
      '<div class="info"><h4>' + m.name + '</h4><small>' + m.sub + ' · ' + m.tag + '</small></div>';
    d.onclick = function () {
      selected.map = m.id;
      buildMapCards();
      showMapDesc();
      applyModeUI();
    };
    grid.appendChild(d);
  });
  showMapDesc();
}
function artFor(id) {
  if (id === 'rust') return 'repeating-linear-gradient(90deg, #6a4426 0 14px, #3d3a36 14px 26px), linear-gradient(#1b2126, #10151a)';
  if (id === 'dune') return 'repeating-linear-gradient(0deg, #8a7047 0 10px, #6d5a39 10px 20px), linear-gradient(#3a2f20, #1b1712)';
  return 'repeating-linear-gradient(45deg, #7d8a96 0 12px, #56626d 12px 24px), linear-gradient(#20282f, #0f1418)';
}
function showMapDesc() {
  const def = MAP_LIST.find(function (m) { return m.id === selected.map; });
  const built = buildMapById(selected.map);
  $('mapDesc').textContent = built.desc;
}

const MODE_NOTES = {
  extract: '初始装备：所选主武器 + Glock-18。局内搜刮可升级装备，撤离成功才带得走。',
  bomb: '爆破模式经济局：初始仅手枪，回合开始前按 B 购买装备。'
};

function buildWeaponList() {
  const list = $('wlist');
  list.innerHTML = '';
  WEAPONS.forEach(function (w) {
    if (w.cls === 'PISTOL') return;
    const row = document.createElement('div');
    row.className = 'wrow' + (selected.primary === w.id ? ' on' : '');
    const owned = (save.owned || []).indexOf(w.id) >= 0;
    if (!owned) row.style.opacity = '.45';
    row.innerHTML = '<div>' + w.name + '<span class="cls">' + w.cls + '</span>' + (owned ? '' : '<span class="cls" style="color:#e0a03c">未购买</span>') + '</div>' +
      '<div class="st">' + w.dmg + 'dmg · ' + w.rpm + 'rpm</div>';
    row.onclick = function () {
      if ((save.owned || []).indexOf(w.id) < 0) { toast('未拥有 ' + w.name + '，去装备商店购买', '#e0a03c'); return; }
      selected.primary = w.id;
      buildWeaponList();
      showWeaponStat(w);
    };
    list.appendChild(row);
  });
  showWeaponStat(WEAPON_BY_ID[selected.primary]);
}
function showWeaponStat(w) {
  if (!w) return;
  $('wstat').innerHTML =
    '<b style="color:#e8dcc2">' + w.cn + '</b><br>' +
    '伤害 ' + w.dmg + ' ｜ 射速 ' + w.rpm + ' ｜ 弹匣 ' + w.mag + '<br>' +
    '备弹 ' + w.reserve + ' ｜ 后坐 ' + w.recoil.toFixed(2) + ' ｜ 精度 ' + w.spread + '°<br>' +
    '<span style="color:#8b949d">' + w.desc + '</span>';
}

function setupNetUI() {
  if (typeof Online === 'undefined') return;
  const em = $('netEmail'), rm = $('netRoom'), st = $('netStat');
  const join = $('netJoin'), create = $('netCreate');
  if (!em || !st) return;
  em.value = Online.email || '';

  function paint() {
    st.className = 'netstat' + (Online.status === 'on' ? ' on' : (Online.status === 'err' ? ' err' : ''));
    if (Online.status === 'on') {
      st.textContent = Online.msg + (Online.peers.size ? ' · 队友 ' + Online.peers.size + ' 人' : ' · 等待队友加入');
      join.textContent = '退出房间';
      create.style.opacity = '.5';
    } else {
      st.textContent = Online.msg || '未联机 · 当前为单机游玩';
      join.textContent = '加入房间';
      create.style.opacity = '';
    }
  }

  em.oninput = function () { Online.setEmail(em.value); };

  create.onclick = function () {
    if (Online.status === 'on') return;
    const code = ('FZ' + Math.random().toString(36).slice(2, 6)).toUpperCase();
    rm.value = code;
    connectRoom(code);
  };

  join.onclick = function () {
    if (Online.status === 'on') { Online.publish('bye', {}); Online.leave(); paint(); return; }
    const code = (rm.value || '').trim().toUpperCase();
    if (!code) { toast('先填房号，或点「创建房间」', '#e0a03c'); return; }
    connectRoom(code);
  };

  function connectRoom(code) {
    if (!Online.email) Online.setEmail('player@local');
    st.textContent = '正在连接服务器…';
    Online.connect(code, function (ok) {
      paint();
      if (ok) toast('已进入房间 ' + code + ' · 把房号告诉朋友即可一起玩', '#76ff9f');
    });
  }

  window.__paintNet = function () { paint(); };
  setInterval(paint, 1200);
  paint();
}

function applyModeUI() {
  const isBomb = selected.mode === 'bomb';
  const isExtract = selected.mode === 'extract';
  $('sidePanel').classList.toggle('hidden', !isBomb);
  $('needRow').style.display = isExtract ? '' : 'none';
  const btn = $('startBtn');
  btn.textContent = isBomb ? '开 始 对 局'
    : (selected.mode === 'tutorial' ? '开 始 训 练'
      : (selected.mode === 'practice' ? '开 始 练 习' : '开 始 行 动'));
  btn.classList.remove('disabled');
  const meta = MAP_LIST.find(function (m) { return m.id === selected.map; });
  if (isExtract && meta && meta.need && gearValue() < meta.need) {
    btn.textContent = '战备不足 · 差 $' + (meta.need - gearValue()).toLocaleString();
    btn.classList.add('disabled');
  }
}

function buildMenu() {
  document.querySelectorAll('.modecard').forEach(function (c) {
    c.onclick = function () {
      document.querySelectorAll('.modecard').forEach(function (x) { x.classList.remove('on'); });
      c.classList.add('on');
      selected.mode = c.dataset.mode;
      applyModeUI();
      buildMapCards();
    };
  });
  document.querySelectorAll('.sideopt div').forEach(function (d) {
    d.onclick = function () {
      document.querySelectorAll('.sideopt div').forEach(function (x) { x.classList.remove('on'); });
      d.classList.add('on');
      selected.side = d.dataset.side;
    };
  });
  buildMapCards();
  applyModeUI();
  if (UI.lockHint) UI.lockHint.onclick = function (e) { e.stopPropagation(); requestLock(true); };
  /* 兜底：游戏进行中点在画面任意位置都能锁鼠标（HUD 覆盖层不会吞掉点击） */
  window.addEventListener('mousedown', function (e) {
    if (state !== 'playing' || !inputEnabled) return;
    if (document.pointerLockElement) return;
    if (e.target && e.target.closest && e.target.closest('button,#inv,#meds,#loot,#keys,#pause,#shop,#wh,.obox')) return;
    requestLock(true);
  }, true);
  setupNetUI();
  buildWeaponList();
  updateStashUI();

  $('startBtn').onclick = startGame;
  $('shopBtn').onclick = function () { Shop.show(); };
  const cgb = $('cgBtn');
  if (cgb) cgb.onclick = function () { CG.play(); };
  /* 仓库入口与按钮 */
  const wb = $('warehouseBtn');
  if (wb) wb.onclick = function () { WH.show(); };
  if ($('whClose')) $('whClose').onclick = function () { WH.hide(); };
  if ($('whSort')) $('whSort').onclick = function () {
    save.wh = (save.wh || []).slice().sort(function (a, b) {
      if (a.t !== b.t) return a.t < b.t ? -1 : 1;
      return b.id - a.id;
    });
    persist(); WH.render(); toast('仓库已整理', '#76ff9f');
  };
  if ($('whExpand')) $('whExpand').onclick = function () { WH.expand(); };
  if ($('stashItems')) $('stashItems').textContent = (save.wh || []).length;
  $('shopClose').onclick = function () {
    Shop.hide();
    if (selected.mode === 'practice' && state === 'buying') { state = 'playing'; inputEnabled = true; requestLock(); }
  };
  document.querySelectorAll('#shop .shoptabs span').forEach(function (s) {
    s.onclick = function () {
      Shop.tab = s.dataset.tab;
      Shop.show();
    };
  });
  $('resumeBtn').onclick = resumeGame;
  $('restartBtn').onclick = function () { hideAll(); startGame(); };
  $('quitBtn').onclick = backToMenu;
  $('againBtn').onclick = function () { UI.result.classList.add('hidden'); startGame(); };
  $('menuBtn').onclick = backToMenu;
  $('invClose').onclick = function () { Inv.hide(); };

  /* 画质切换（本次运行有效，避免低配机器崩溃） */
  document.querySelectorAll('.qbtns span[data-q]').forEach(function (b) {
    b.onclick = function () {
      document.querySelectorAll('.qbtns span[data-q]').forEach(function (x) { x.classList.remove('on'); });
      b.classList.add('on');
      applyRenderQuality(b.dataset.q);
      toast('画质已切换：' + ({ ultra: '极高', high: '高', mid: '中', low: '低' }[b.dataset.q]));
    };
    if (b.dataset.q === Engine3.settings.quality) b.classList.add('on');
  });

  /* 超分辨率（FSR 风格）档位 */
  document.querySelectorAll('.qbtns span[data-f]').forEach(function (b) {
    b.onclick = function () {
      document.querySelectorAll('.qbtns span[data-f]').forEach(function (x) { x.classList.remove('on'); });
      b.classList.add('on');
      setFsr(b.dataset.f);
      toast('超分已切换：' + ({ off: '关闭（原生渲染）', quality: '质量（0.85×）', balanced: '平衡（0.72×）', performance: '性能（0.58×）' }[b.dataset.f]));
    };
    if (b.dataset.f === (Engine3.settings.fsr || 'off')) b.classList.add('on');
  });

  /* 分辨率切换 */
  document.querySelectorAll('.qbtns span[data-r]').forEach(function (b) {
    b.onclick = function () {
      document.querySelectorAll('.qbtns span[data-r]').forEach(function (x) { x.classList.remove('on'); });
      b.classList.add('on');
      setResolution(b.dataset.r);
      toast('分辨率已切换：' + (b.dataset.r === '4k' ? '4K（高负载）' : '1080P'));
    };
    if (b.dataset.r === Engine3.settings.res) b.classList.add('on');
  });

  /* 设置滑块 */
  const sens = $('sens'), vol = $('vol'), fov = $('fov');
  sens.value = save.sens; vol.value = save.vol; fov.value = save.fov;
  $('sensv').textContent = Number(save.sens).toFixed(2);
  $('volv').textContent = Number(save.vol).toFixed(2);
  $('fovv').textContent = save.fov;
  Engine3.settings.sens = save.sens;
  Engine3.settings.volume = save.vol;
  Engine3.settings.fov = Number(save.fov);
  sens.oninput = function () {
    save.sens = Number(sens.value); Engine3.settings.sens = save.sens;
    $('sensv').textContent = save.sens.toFixed(2); persist();
  };
  vol.oninput = function () {
    save.vol = Number(vol.value); Engine3.settings.volume = save.vol;
    AudioSys.setVolume(save.vol); $('volv').textContent = save.vol.toFixed(2); persist();
  };
  fov.oninput = function () {
    save.fov = Number(fov.value); Engine3.settings.fov = save.fov;
    $('fovv').textContent = save.fov; persist();
  };
}
function updateStashUI() {
  $('stashMoney').textContent = '$' + (save.money | 0);
  $('stashRuns').textContent = save.runs | 0;
  $('stashKills').textContent = save.kills | 0;
  const g = $('stashGear');
  if (g) g.textContent = '$' + gearValue().toLocaleString();
  const gn = $('stashGearName');
  if (gn) gn.textContent = (ARMORS[save.armorTier || 0] || ARMORS[0]).name + ' / ' + (PACKS[save.pack || 0] || PACKS[0]).name;
  const si = $('stashItems');
  if (si) si.textContent = (save.wh || []).length;
}

/* ============================================================
   仓库：三角洲风格的格子库存
   —— 装备中的东西不占格子；多出来的东西可以换装、卖掉、丢掉
   ============================================================ */
const WH_KEY = { armor: 'armorTier', helm: 'helm', rig: 'rig', pack: 'pack' };

const WH = {
  open: false, selUid: null, cols: 10,

  info: function (t, id) {
    if (t === 'armor') {
      const a = ARMORS[id]; return a && id > 0 ? { name: a.name, note: a.note || ('护甲值 +' + (a.armor || 0)), w: 3, h: 2, price: a.price, kind: '护甲' } : null;
    }
    if (t === 'helm') {
      const a = HELMETS[id]; return a && id > 0 ? { name: a.name, note: a.note || ('防护 +' + (a.prot || 0)), w: 2, h: 2, price: a.price, kind: '头盔' } : null;
    }
    if (t === 'rig') {
      const a = RIGS[id]; return a && id > 0 ? { name: a.name, note: a.note || ('胸挂 ' + a.slots + ' 格'), w: 3, h: 2, price: a.price, kind: '胸挂' } : null;
    }
    if (t === 'pack') {
      const a = PACKS[id]; return a && id > 0 ? { name: a.name, note: a.note || ('容量 $' + a.cap), w: 3, h: 3, price: a.price, kind: '背包' } : null;
    }
    if (t === 'weapon') {
      const w = WEAPON_BY_ID[id]; return w ? { name: w.cn, note: w.desc, w: 4, h: 2, price: w.price, kind: '枪械' } : null;
    }
    return null;
  },

  init: function () {
    if (!Array.isArray(save.wh)) save.wh = [];
    if (!save.whRows) save.whRows = 6;
    /* 第一次进仓库送两件起手装备，别一进去空空如也 */
    if (!save.whSeeded) {
      save.whSeeded = true;
      if (!save.wh.length) {
        save.wh.push({ u: 'seed1', t: 'pack', id: 1 });
        save.wh.push({ u: 'seed2', t: 'helm', id: 1 });
      }
      persist();
    }
  },

  /* 往仓库里塞一件（商店买重复装备 / 拆下来的旧装备都走这里） */
  add: function (t, id, quiet) {
    if (!this.info(t, id)) return;
    this.init();
    save.wh.push({ u: 'u' + (Date.now().toString(36)) + Math.floor(Math.random() * 1e4).toString(36), t: t, id: id });
    persist();
    if (!quiet) toast('已存入仓库：' + this.info(t, id).name, '#76ff9f');
    updateStashUI();
  },

  /* 首次适配排布 */
  layout: function () {
    this.init();
    const rows = save.whRows, cols = this.cols;
    const used = [];
    for (let i = 0; i < rows * cols; i++) used.push(false);
    const placed = [];
    const self = this;
    save.wh.forEach(function (it) {
      const d = self.info(it.t, it.id);
      if (!d) return;
      let px = -1, py = -1;
      for (let y = 0; y <= rows - d.h && px < 0; y++) {
        for (let x = 0; x <= cols - d.w; x++) {
          let ok = true;
          for (let dy = 0; dy < d.h && ok; dy++) for (let dx = 0; dx < d.w; dx++) {
            if (used[(y + dy) * cols + (x + dx)]) { ok = false; break; }
          }
          if (ok) { px = x; py = y; break; }
        }
      }
      if (px < 0) { px = 0; py = 0; }
      for (let dy = 0; dy < d.h; dy++) for (let dx = 0; dx < d.w; dx++) {
        const idx = (py + dy) * cols + (px + dx);
        if (idx < used.length) used[idx] = true;
      }
      placed.push({ it: it, d: d, x: px, y: py });
    });
    /* 库存溢出（扩容前塞满）时，多出来的直接卖掉换钱，不让它消失 */
    return placed;
  },

  show: function () {
    this.open = true;
    this.init();
    this.render();
    $('warehouse').classList.remove('hidden');
  },
  hide: function () {
    this.open = false;
    $('warehouse').classList.add('hidden');
    updateStashUI();
  },

  render: function () {
    this.init();
    const rows = save.whRows, cols = this.cols;
    $('whMoney').textContent = '$' + money().toLocaleString();
    $('whGear').textContent = gearValue().toLocaleString();
    $('whCap').textContent = rows * cols;
    let total = 0;
    (save.wh || []).forEach(function (it) {
      const d = WH.info(it.t, it.id); if (d) total += d.price || 0;
    });
    $('whValue').textContent = '$' + Math.round(total).toLocaleString();

    const grid = $('whGrid');
    grid.innerHTML = '';
    grid.style.gridTemplateRows = 'repeat(' + rows + ', 54px)';
    for (let i = 0; i < rows * cols; i++) {
      const c = document.createElement('div');
      c.className = 'whcell';
      grid.appendChild(c);
    }
    const self = this;
    this.layout().forEach(function (p) {
      const el = document.createElement('div');
      el.className = 'whitem t-' + p.it.t + (self.selUid === p.it.u ? ' on' : '');
      el.style.gridColumn = (p.x + 1) + ' / span ' + p.d.w;
      el.style.gridRow = (p.y + 1) + ' / span ' + p.d.h;
      el.innerHTML = '<div class="in">' + p.d.name + '</div><div class="ip">' + p.d.kind + ' · $' + Math.round(p.d.price || 0).toLocaleString() + '</div>';
      el.onclick = function () { self.selUid = p.it.u; self.render(); };
      grid.appendChild(el);
    });

    /* 右侧已装备栏 */
    const slots = [
      { k: '主武器', v: (WEAPON_BY_ID[selected.primary] || { cn: '—' }).cn },
      { k: '头盔', v: (HELMETS[save.helm || 0] || HELMETS[0]).name },
      { k: '护甲', v: (ARMORS[save.armorTier || 0] || ARMORS[0]).name },
      { k: '胸挂', v: (RIGS[save.rig || 0] || RIGS[0]).name },
      { k: '背包', v: (PACKS[save.pack || 0] || PACKS[0]).name },
      { k: '药品', v: '急救包 ×' + ((save.stash && save.stash.medkit) || 0) }
    ];
    const slotBox = $('whSlots');
    slotBox.innerHTML = '';
    slots.forEach(function (s) {
      const d = document.createElement('div');
      d.className = 'whslot';
      d.innerHTML = '<span class="sk">' + s.k + '</span><span class="sv">' + s.v + '</span>';
      slotBox.appendChild(d);
    });

    /* 详情 */
    const det = $('whDetail');
    let sel = null;
    for (let i = 0; i < (save.wh || []).length; i++) if (save.wh[i].u === this.selUid) sel = save.wh[i];
    if (!sel) {
      det.innerHTML = '<div class="whempty">点左侧格子里的物品查看详情</div>';
      return;
    }
    const d = this.info(sel.t, sel.id);
    if (!d) { det.innerHTML = '<div class="whempty">数据缺失</div>'; return; }
    det.innerHTML = '<h4>' + d.name + '</h4><div class="note">' + (d.kind || '') + ' · ' + d.w + '×' + d.h + ' 格<br>' + (d.note || '') + '</div>' +
      '<div class="price">市值 $' + Math.round(d.price || 0).toLocaleString() + ' · 出售得 $' + Math.round((d.price || 0) * 0.55).toLocaleString() + '</div>';
    const acts = document.createElement('div');
    acts.className = 'acts';
    const be = document.createElement('button');
    be.textContent = sel.t === 'weapon' ? '装备使用' : '换 上';
    be.onclick = function () { self.equip(sel); };
    const bs = document.createElement('button');
    bs.className = 'sell';
    bs.textContent = '出 售';
    bs.onclick = function () { self.sell(sel); };
    const bd = document.createElement('button');
    bd.className = 'drop';
    bd.textContent = '丢 弃';
    bd.onclick = function () { self.drop(sel); };
    acts.appendChild(be); acts.appendChild(bs); acts.appendChild(bd);
    det.appendChild(acts);
  },

  remove: function (sel) {
    const i = (save.wh || []).findIndex(function (x) { return x.u === sel.u; });
    if (i >= 0) save.wh.splice(i, 1);
    if (this.selUid === sel.u) this.selUid = null;
  },

  equip: function (sel) {
    const d = this.info(sel.t, sel.id);
    if (!d) return;
    if (sel.t === 'weapon') {
      save.owned = save.owned || [];
      if (save.owned.indexOf(sel.id) < 0) save.owned.push(sel.id);
      selected.primary = sel.id;
      buildWeaponList();
    } else {
      const key = WH_KEY[sel.t];
      const old = save[key] || 0;
      if (old === sel.id) { toast('已经装着了', '#e0a03c'); return; }
      save[key] = sel.id;
      this.remove(sel);
      if (old > 0) this.add(sel.t, old, true);   /* 拆下来的旧件回仓库 */
      persist();
      toast('已换上 ' + d.name, '#76ff9f');
      updateStashUI();
      this.render();
      return;
    }
    this.remove(sel);
    persist();
    toast('已装备 ' + d.name, '#76ff9f');
    updateStashUI();
    this.render();
  },

  sell: function (sel) {
    const d = this.info(sel.t, sel.id);
    if (!d) return;
    const gain = Math.round((d.price || 0) * 0.55);
    save.money = (save.money || 0) + gain;
    this.remove(sel);
    persist();
    toast('出售 ' + d.name + ' 获得 $' + gain.toLocaleString(), '#e0a03c');
    updateStashUI();
    this.render();
  },

  drop: function (sel) {
    const d = this.info(sel.t, sel.id);
    this.remove(sel);
    persist();
    toast('已丢弃 ' + (d ? d.name : '物品'), '#e06a5c');
    updateStashUI();
    this.render();
  },

  expand: function () {
    const cost = 25000;
    if ((save.whRows || 6) >= 12) { toast('仓库已扩到最大', '#e0a03c'); return; }
    if (!spend(cost)) return;
    save.whRows = (save.whRows || 6) + 2;
    persist();
    toast('仓库扩容至 ' + save.whRows * this.cols + ' 格', '#76ff9f');
    this.render();
  }
};
window.WH = WH;

/* 练习模式里随时开商店（改枪 / 换武器），关掉后回到战斗 */
function openPracticeShop() {
  if (Shop.open) {
    Shop.hide();
    if (state === 'buying') { state = 'playing'; inputEnabled = true; requestLock(); }
    return;
  }
  document.body.classList.remove('locked');
  if (document.pointerLockElement) document.exitPointerLock();
  inputEnabled = false;
  state = 'buying';
  Shop.show();
}

/* 联机进对局：
   - 已经手动进了私人房（房号不是 PUB 开头）→ 保留私人房，只广播加入
   - 否则自动进该地图的公共房（默认联机）
   房里没别人也无所谓，空位由 AI 补齐 */
function onlineJoinMatch(sp) {
  Online.mapId = selected.map;
  Online.clearPeers();
  const pub = Online.publicRoomFor(selected.map);
  const inPrivate = Online.status === 'on' && Online.room && Online.room.indexOf('PUB') !== 0;
  const here = Online.status === 'on' && Online.room === pub;
  if (inPrivate) {
    Online.publish('join', { p: [sp.x, 1, sp.z], y: sp.yaw, hp: 100, private: true });
    if (window.__netToast !== false) toast('私人房间 · ' + Online.room + '（只和你朋友一起玩）', '#76ff9f');
    return;
  }
  if (here) {
    Online.publish('join', { p: [sp.x, 1, sp.z], y: sp.yaw, hp: 100 });
    return;
  }
  Online.autoJoin(selected.map, function (ok) {
    Online.publish('join', { p: [sp.x, 1, sp.z], y: sp.yaw, hp: 100 });
    if (ok && window.__netToast !== false) {
      toast('已进入联机 · ' + Online.room +
        (Online.peers.size ? ' · 队友 ' + Online.peers.size + ' 人' : ' · 没匹配到人，空位由 AI 补齐'), '#76ff9f');
    }
  });
}
/* ---------------- 开局 / 收尾 ---------------- */
function hideAll() {
  UI.menu.classList.add('hidden');
  UI.pause.classList.add('hidden');
  UI.buy.classList.add('hidden');
  UI.result.classList.add('hidden');
  UI.inv.classList.add('hidden');
  UI.hud.classList.remove('hidden');
}

function startGame() {
  const meta = MAP_LIST.find(function (m) { return m.id === selected.map; });
  if (selected.mode === 'extract' && meta && meta.need && gearValue() < meta.need) {
    toast('战备值不足：需要 $' + meta.need.toLocaleString() + '，当前 $' + gearValue().toLocaleString(), '#e06a5c');
    return;
  }
  AudioSys.resume();
  P.practice = false;
  P.infAmmo = false;
  hideAll();
  UI.loading.classList.remove('hidden');
  requestLock();          /* 必须在点击手势内调用，确保鼠标被锁定 */

  setTimeout(function () {
    const mapDef = buildMapById(selected.map);
    loadMap(mapDef);
    Bots.init();
    botRaycastFn = function (o, dir, maxDist) { return Bots.raycast(o, dir, maxDist); };

    if (selected.mode === 'extract' || selected.mode === 'tutorial' || selected.mode === 'practice') {
      const sp = mapDef.spawn;
      P.carry = 0;
      P.money = 0;
      P.practice = selected.mode === 'practice';
      P.infAmmo = selected.mode === 'practice';
      spawnPlayer(sp.x, sp.z, sp.yaw, { primary: selected.primary, secondary: 'glock' });
      applyGear();
      if (selected.mode === 'practice') {
        /* 练习模式：不消耗、不结算，弹药管够 */
        P.slots.forEach(function (s) { if (s.def && s.def.cls !== 'MELEE') s.reserve = 9999; });
      }
      if (window.Online) onlineJoinMatch(sp);
      if (selected.mode === 'tutorial') Tutorial.start(mapDef);
      else Ext.start(mapDef);
    } else {
      const sp = selected.side === 'atk' ? mapDef.spawnBomb.atk : mapDef.spawnBomb.def;
      spawnPlayer(sp.x, sp.z, sp.yaw, { primary: 'glock', secondary: 'knife' });
      applyBasicGear();
      P.slots = [{ def: WEAPON_BY_ID['glock'], ammo: 17, reserve: 68 },
      { def: MELEE, ammo: -1, reserve: -1 }];
      P.slot = 0;
      buildViewModel();
      if (window.Online) onlineJoinMatch(sp);
      Bomb.start(mapDef);
    }

    state = 'playing';
    inputEnabled = true;
    UI.loading.classList.add('hidden');
    startLockWatch();
    if (!loopStarted) { loopStarted = true; loop(); }
  }, 60);
}

function applyBasicGear() {
  P.armorMax = 100; P.armor = P.armor || 0;
  P.headMax = 100; P.headDur = P.headDur || 0;
  P.rigSlots = 4; P.packSlots = 4;
  P.items = [{ id: 'medkit', qty: 1 }, { id: 'bandage', qty: 1 }];
  P.carryCap = 8000;
}

function applyGear() {
  const armor = ARMORS[save.armorTier || 0] || ARMORS[0];
  const helm = HELMETS[save.helm || 0] || HELMETS[0];
  P.armorMax = Math.max(1, armor.armor);
  P.armor = armor.armor;
  P.headMax = Math.max(1, helm.armor);
  P.headDur = helm.armor;
  P.rigSlots = (RIGS[save.rig || 0] || RIGS[0]).slots;
  P.packSlots = (PACKS[save.pack || 0] || PACKS[0]).slots || 4;
  P.items = [{ id: 'medkit', qty: 2 }, { id: 'bandage', qty: 3 }, { id: 'repair', qty: 1 }, { id: 'stim', qty: 1 }];
  P.carryCap = (PACKS[save.pack || 0] || PACKS[0]).cap;
  const s0 = P.slots[0];
  if (s0 && s0.def && s0.def.cls !== 'MELEE') {
    const wid = selected.primary;
    const full = WEAPON_BY_ID[wid] || s0.def;
    const d = moddedDef(full, wid);
    s0.def = d;
    s0.ammo = d.mag;
    s0.reserve = d.reserve;
    buildViewModel();
  }
}

function backToMenu() {
  state = 'menu';
  P.practice = false;
  P.infAmmo = false;
  document.body.classList.remove('locked');
  inputEnabled = false;
  if (window.Online && Online.status === 'on') { Online.publish('bye', {}); Online.clearPeers(); }
  if (document.pointerLockElement) document.exitPointerLock();
  Ext.stop();
  Bomb.stop();
  Bots.clear();
  UI.hud.classList.add('hidden');
  UI.pause.classList.add('hidden');
  UI.buy.classList.add('hidden');
  UI.result.classList.add('hidden');
  UI.menu.classList.remove('hidden');
  updateStashUI();
}

let lockWatch = null;
function startLockWatch() {
  if (lockWatch) return;
  lockWatch = setInterval(function () {
    if (state !== 'playing') return;
    const freeLook = document.body.classList.contains('nolock');
    const locked = !!document.pointerLockElement || freeLook;
    if (!locked && UI.lockHint) UI.lockHint.classList.remove('hidden');
    if (locked && UI.lockHint) UI.lockHint.classList.add('hidden');
  }, 400);
}

function openPause() {
  document.body.classList.remove('locked');
  if (window.__NO_PAUSE) { state = 'playing'; inputEnabled = true; UI.pause.classList.add('hidden'); return; }
  if (state !== 'playing' && state !== 'buying') return;
  state = 'paused';
  inputEnabled = false;
  P.trigger = false;
  UI.pause.classList.remove('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
}

function resumeGame() {
  if (state !== 'paused' && state !== 'buying') return;
  UI.pause.classList.add('hidden');
  UI.buy.classList.add('hidden');
  state = 'playing';
  inputEnabled = true;
  requestLock();
}

function itemCount(id) {
  const it = (P.items || []).find(function (x) { return x.id === id; });
  return it ? it.qty : 0;
}
function takeItem(id, n) {
  n = n || 1;
  const it = (P.items || []).find(function (x) { return x.id === id; });
  if (!it) return false;
  it.qty -= n;
  if (it.qty <= 0) P.items = P.items.filter(function (x) { return x !== it; });
  return true;
}
function addItem(id, n) {
  n = n || 1;
  P.items = P.items || [];
  const it = P.items.find(function (x) { return x.id === id; });
  if (it) { it.qty += n; return true; }
  if (P.items.length >= (P.packSlots || 4)) { toast('背包格已满', '#e06a5c'); return false; }
  P.items.push({ id: id, qty: n });
  return true;
}
function useItem(id) {
  const d = ITEMS[id];
  if (!d || itemCount(id) <= 0) { toast('没有' + (d ? d.name : '该物品'), '#e06a5c'); return false; }
  if (d.kind === 'heal') {
    if (P.hp >= 100) { toast('生命值已满'); return false; }
    takeItem(id); healPlayer(d.hp);
    toast('使用' + d.name + ' · 生命 +' + d.hp, d.color);
  } else if (d.kind === 'repair') {
    if (P.armor >= (P.armorMax || 0)) { toast('护甲耐久已满'); return false; }
    takeItem(id);
    P.armor = Math.min(P.armorMax || 100, P.armor + d.armor);
    toast('使用' + d.name + ' · 护甲 +' + d.armor, d.color);
  } else if (d.kind === 'stim') {
    takeItem(id); healPlayer(d.hp);
    P.stimT = 12;
    toast('注射' + d.name + ' · 12 秒内移动加速', d.color);
  }
  if (AudioSys.pickup) AudioSys.pickup();
  if (Meds.open) Meds.render();
  if (state === 'inventory') Inv.render();
  return true;
}
function useMed() {
  if (itemCount('medkit') > 0) { useItem('medkit'); return; }
  if (itemCount('bandage') > 0) { useItem('bandage'); return; }
  toast('没有可用的治疗物品（按 5 打开用药面板）');
}

/* 用药面板：按 5 打开，1-4 选择 */
const Meds = {
  open: false,
  show: function () {
    if (state !== 'playing') return;
    if (typeof Tutorial !== 'undefined' && Tutorial.on) Tutorial.note('med');
    this.open = true;
    window.__medOpen = 1;
    this.render();
    UI.medpanel.classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  },
  hide: function () {
    this.open = false;
    window.__medOpen = 0;
    UI.medpanel.classList.add('hidden');
    if (state === 'playing') requestLock();
  },
  toggle: function () { if (this.open) this.hide(); else this.show(); },
  render: function () {
    const self = this;
    const box = UI.medlist;
    box.innerHTML = '';
    const list = (P.items || []).filter(function (x) { return ITEMS[x.id] && ITEMS[x.id].kind !== 'ammo'; });
    if (!list.length) { box.innerHTML = '<div class="durab">背包里没有药品</div>'; return; }
    list.slice(0, 4).forEach(function (it, i) {
      const d = ITEMS[it.id];
      const row = document.createElement('div');
      row.className = 'medrow';
      row.innerHTML = '<div><span class="k">' + (i + 1) + '</span>' + d.icon + ' ' + d.name + ' ×' + it.qty + '</div><div style="color:#8b949d;font-size:11px">' + d.desc + '</div>';
      row.onclick = function () { if (useItem(it.id)) { if (Meds.open) Meds.hide(); } };
      box.appendChild(row);
    });
    if (list.length > 4) {
      const more = document.createElement('div');
      more.className = 'durab';
      more.textContent = '还有 ' + (list.length - 4) + ' 种药品未显示';
      box.appendChild(more);
    }
  }
};

/* ---------------- 搜打撤模式 ---------------- */
const Ext = {
  map: null, time: 900, crates: [], group: null, alive: true,
  waveT: 0, extractHold: 0, extractZone: null, lastPrompt: '', done: false,

  start: function (mapDef) {
    this.map = mapDef;
    this.practice = selected.mode === 'practice';
    this.time = this.practice ? 99999 : 900;
    this.done = false;
    this.alive = true;
    this.extractHold = 0;
    this.waveT = this.practice ? 10 : 26;
    this.huntT = 8;
    this.mercT = this.practice ? 6 : 22;
    this.reinforce = 10;
    this.shotsSeen = -1;
    this.power = !mapDef.requiresPower;   /* 安全区：总闸没合上之前撤离点是锁死的 */
    this.nearLever = false;
    this.group = new THREE.Group();
    scene.add(this.group);

    /* 物资箱 */
    const self = this;
    mapDef.loot.forEach(function (p) {
      self.crates.push(makeContainer(p, self.group));
    });

    /* 撤离点标记 */
    mapDef.extracts.forEach(function (e) {
      makeExtractMarker(e, self.group);
    });

    /* 初始匪徒 */
    for (let i = 0; i < 8; i++) this.spawnScav();
    /* 一支敌对的雇佣兵小队：他们会和匪徒、和你都开火（AI 互相打） */
    this.spawnSquad(this.practice ? 3 : 2);
    UI.scoreline.classList.add('hidden');
    toast(this.practice
      ? '练习模式 · 无限弹药 · 阵亡自动复活 · 按 G 刷敌人'
      : '行动开始 · 搜刮物资，前往撤离点撤离', '#e0a03c');
    P.carry = 0;
  },

  stop: function () {
    if (this.group) { scene.remove(this.group); this.group = null; }
    this.crates.forEach(function (c) { if (c.mesh && c.mesh.parent) c.mesh.parent.remove(c.mesh); });
    this.crates.length = 0;
    UI.exBar.classList.add('hidden');
  },

  spawnScav: function () {
    /* 只在「玩家看不见」的位置补人，避免敌人凭空闪现在眼前 */
    let pts = this.map.patrol.filter(function (p) {
      const d = dist2D(p.x, p.z, P.pos.x, P.pos.z);
      return d > 55 && d < 165 && !playerCanSee(p.x, 0, p.z);
    });
    if (!pts.length) pts = this.map.patrol.filter(function (p) {
      return dist2D(p.x, p.z, P.pos.x, P.pos.z) > 45 && !playerCanSee(p.x, 0, p.z);
    });
    if (!pts.length) {
      const px = P.pos.x, pz = P.pos.z;
      pts = this.map.patrol.slice().sort(function (a, b) {
        return dist2D(b.x, b.z, px, pz) - dist2D(a.x, a.z, px, pz);
      }).slice(0, 12);
    }
    if (!pts.length) return null;
    const p = pick(pts);
    const t = Math.min(3, 1 + (900 - this.time) / 420);
    return Bots.spawn(p.x + rnd(-4, 4), p.z + rnd(-4, 4), 1, {
      hp: 92 + t * 12,
      armor: t > 1.2 ? 40 : 15,
      skill: clamp(0.40 + t * 0.06, 0.40, 0.62),
      def: WEAPON_BY_ID[pick(t > 2 ? ['ak47', 'scar', 'm4a1', 'mk14', 'm870'] : ['mp5', 'm870', 'ak47', 'm4a1'])],
      speed: rnd(3.2, 3.9)
    });
  },

  /* 敌对雇佣兵：team 2，和匪徒互相开火，也打玩家 */
  spawnSquad: function (n) {
    let pts = this.map.patrol.filter(function (p) {
      const d = dist2D(p.x, p.z, P.pos.x, P.pos.z);
      return d > 60 && d < 175 && !playerCanSee(p.x, 0, p.z);
    });
    if (!pts.length) pts = this.map.patrol.filter(function (p) { return !playerCanSee(p.x, 0, p.z); });
    if (!pts.length) pts = this.map.patrol.slice();
    for (let i = 0; i < (n || 2); i++) {
      const p = pick(pts);
      Bots.spawn(p.x + rnd(-5, 5), p.z + rnd(-5, 5), 2, {
        hp: 130, armor: 50, skill: 0.55,
        def: WEAPON_BY_ID[pick(['m4a1', 'ak47', 'scar', 'mk14'])],
        speed: rnd(3.4, 4.1)
      });
    }
  },

  /* 练习模式：在准星方向附近刷一批靶子 */
  spawnDrill: function (n) {
    const yaw = P.yaw;
    for (let i = 0; i < (n || 3); i++) {
      const a = yaw + rnd(-0.5, 0.5);
      const d = rnd(14, 26);
      const x = P.pos.x - Math.sin(a) * d;
      const z = P.pos.z - Math.cos(a) * d;
      Bots.spawn(x + rnd(-2, 2), z + rnd(-2, 2), i % 3 === 2 ? 2 : 1, {
        hp: 100, armor: 20, skill: 0.45,
        def: WEAPON_BY_ID[pick(['m4a1', 'ak47', 'mp5'])]
      });
    }
    toast('已刷新 ' + (n || 3) + ' 个敌人', '#e0a03c');
  },

  update: function (dt) {
    if (this.done || !this.map) return;
    if (!this.practice) this.time -= dt;

    /* 雇佣兵小队是一次性的：打死了就不再刷新（钱和装备只能搜尸体拿） */

    /* 听见枪声：附近匪徒向声源靠拢 */
    if (this.shotsSeen !== P.shots) {
      this.shotsSeen = P.shots;
      Bots.alert(P.pos.x, P.pos.z, 125);
    }
    /* 定期围攻：让匪徒主动压上来（人机加强后压得更勤） */
    this.huntT -= dt;
    if (this.huntT <= 0) {
      this.huntT = rnd(10, 17);
      Bots.hunt(P.pos.x, P.pos.z, 3);
    }

    /* 波次增援 */
    this.waveT -= dt;
    /* 波次增援：匪徒也不是无限来，一局总共只补 10 次（练习模式不限） */
    this.waveT -= dt;
    if (this.waveT <= 0) {
      this.waveT = this.practice ? rnd(9, 16) : rnd(55, 85);
      const cap = this.practice ? 7 : 8;
      if (this.practice || this.reinforce > 0) {
        if (Bots.aliveOf(1) < cap) {
          if (!this.practice) this.reinforce--;
          this.spawnScav();
          if (Math.random() < (this.practice ? 1 : 0.5)) this.spawnScav();
        }
      }
    }

    /* 物资箱交互 */
    let near = null, nearD = 3.0;
    for (let i = 0; i < this.crates.length; i++) {
      const c = this.crates[i];
      if (c.opened) continue;
      const d = dist2D(P.pos.x, P.pos.z, c.x, c.z);
      if (d < nearD) { nearD = d; near = c; }
    }

    /* 总闸：安全区的撤离点被锁死，必须先到机房合闸 */
    this.nearLever = false;
    if (this.map.lever && !this.power) {
      const lv = this.map.lever;
      if (dist2D(P.pos.x, P.pos.z, lv.x, lv.z) < (lv.r || 6.5)) {
        this.nearLever = true;
        setPrompt('按 F 合上总闸 · ' + lv.label);
        if (keys['f']) {
          this.power = true;
          keys['f'] = false;
          if (AudioSys.pickup) AudioSys.pickup();
          toast('总闸已合上 · 撤离通道开启（气闸 / 货梯）', '#7ce0a0');
        }
      }
    }

    /* 撤离点 */
    let zone = null, zoneD = 0;
    for (let i = 0; i < this.map.extracts.length; i++) {
      const e = this.map.extracts[i];
      const d = dist2D(P.pos.x, P.pos.z, e.x, e.z);
      if (d < e.r && P.pos.y < 3) { zone = e; zoneD = d; break; }
    }
    this.extractZone = zone;

    const locked = !!(zone && this.map.requiresPower && !this.power);
    if (locked) {
      this.extractHold = 0;
      UI.exBar.classList.add('hidden');
      if (!this.nearLever) setPrompt('撤离通道已锁死 · 先去西北机房合上总闸');
    } else if (zone) {
      if (keys['f']) {
        this.extractHold += dt;
        UI.exBar.classList.remove('hidden');
        UI.exFill.style.width = Math.min(100, this.extractHold / 9 * 100) + '%';
        UI.exLabel.textContent = '正在撤离 · ' + zone.label + ' · ' + (9 - this.extractHold).toFixed(1) + 's';
        if (this.extractHold >= 9) { this.finish(true, '撤离成功'); return; }
      } else {
        this.extractHold = Math.max(0, this.extractHold - dt * 2);
        UI.exBar.classList.add('hidden');
        setPrompt('按住 F 撤离 · ' + zone.label + '（9 秒）');
      }
    } else {
      this.extractHold = 0;
      UI.exBar.classList.add('hidden');
    }

    if (near) {
      setPrompt((zone || this.nearLever) ? null : (near.isCorpse ? '按 F 搜身 · ' : '按 F 开启 · ') + near.name);
      if (keys['f'] && !zone && !this.nearLever) {
        this.openCrate(near);
        keys['f'] = false;
      }
    } else if (!zone && !this.nearLever) {
      setPrompt(null);
    }

    if (this.time <= 0) {
      this.finish(false, '撤离时间耗尽');
    }
  },

  /* 练习模式：原地满血复活，不结算 */
  respawn: function () {
    const sp = this.map.spawn;
    P.hp = P.maxHp || 100;
    P.armor = P.armorMax;
    P.headDur = P.headMax;
    P.alive = true;
    P.pos.set(sp.x, groundAt(sp.x, sp.z, 30), sp.z);
    P.yaw = sp.yaw;
    P.vel.set(0, 0, 0);
    P.invuln = 1.2;
    P.carry = 0;
    P.slots.forEach(function (s) { if (s.def && s.def.cls !== 'MELEE') { s.ammo = s.def.mag; s.reserve = 9999; } });
    camera.position.set(P.pos.x, P.pos.y + 1.62, P.pos.z);
    toast('已复活 · 继续练', '#76ff9f');
  },

  openCrate: function (c) {
    if (typeof Tutorial !== 'undefined' && Tutorial.on) Tutorial.note('loot');
    c.opened = true;
    if (c.glow) c.glow.visible = false;
    c.mesh.rotation.z = 0.06;
    if (AudioSys.pickup) AudioSys.pickup();
    /* 先播开箱动作，动画结束再弹搜索面板 */
    searchAnim(function () { LootUI.open(c); });
  },

  finish: function (success, reason) {
    if (this.done) return;
    this.done = true;
    state = 'result';
    inputEnabled = false;
    P.trigger = false;
    if (document.pointerLockElement) document.exitPointerLock();

    /* 撤离动画：黑场 + 旋转指示环 */
    const z = this.extractZone;
    if (success && UI.exFade) {
      UI.exFadeSub.textContent = (z ? z.label : '撤离点') + ' · 已脱离交火区';
      UI.exFade.classList.remove('hidden');
      setTimeout(function () { UI.exFade.classList.add('hidden'); }, 1500);
    }

    save.runs++;
    save.kills += P.kills;
    let gain = 0;
    if (success) {
      gain = P.carry;
      save.money += gain;
      save.wins++;
    }
    persist();

    if (this.practice) {
      $('resTitle').textContent = '练 习 结 束';
      $('resTitle').className = 'bigres ok';
      $('resBody').innerHTML =
        statLine('结果', reason || '退出练习') +
        statLine('击杀', P.kills + ' 人') +
        statLine('爆头', P.headshots) +
        statLine('说明', '练习模式不掉装备、不结算资金');
      UI.result.classList.remove('hidden');
      UI.exBar.classList.add('hidden');
      UI.hud.classList.add('hidden');
      return;
    }

    $('resTitle').textContent = success ? '撤 离 成 功' : '撤 离 失 败';
    $('resTitle').className = 'bigres ' + (success ? 'ok' : 'bad');
    $('resBody').innerHTML =
      statLine('结果', reason) +
      statLine('击杀', P.kills + ' 人') +
      statLine('爆头', P.headshots) +
      statLine('携带价值', '$' + Math.round(P.carry)) +
      statLine(success ? '入账' : '损失', (success ? '+' : '-') + '$' + Math.round(gain)) +
      statLine('当前资金', '$' + Math.round(save.money));
    UI.result.classList.remove('hidden');
    UI.exBar.classList.add('hidden');
    UI.hud.classList.add('hidden');
  }
};

function statLine(k, v) {
  return '<div class="statline"><span>' + k + '</span><span>' + v + '</span></div>';
}
function tierName(t) { return t >= 3 ? '高级物资' : (t === 2 ? '军用物资' : '民用物资'); }

const CONT_TYPES = {
  case: { name: '旅行箱', tier: 2, glow: 0xffc85c, col: 0x3d3730 },
  military: { name: '军用防水箱', tier: 2, glow: 0x9fe8b0, col: 0x2c3a2e },
  rare: { name: '高级旅行箱', tier: 3, glow: 0xffd98a, col: 0x6a4f22 },
  junk: { name: '杂物堆', tier: 1, glow: 0x9aa4ae, col: 0x4a4238 }
};

const CONT_METAL = new THREE.MeshStandardMaterial({ color: 0x2b3034, roughness: 0.45, metalness: 0.6 });

function makeContainer(p, parent) {
  const t = p.t || 1;
  const type = t >= 3 ? 'rare' : (t === 2 ? (Math.random() < 0.5 ? 'military' : 'case') : (Math.random() < 0.5 ? 'junk' : 'case'));
  const info = CONT_TYPES[type];
  const g = new THREE.Group();

  if (type === 'junk') {
    /* 杂物堆：几只破木箱、油布和碎料 */
    const wood = new THREE.MeshStandardMaterial({ color: 0x5d4a33, roughness: 0.95, metalness: 0.02 });
    const rust = new THREE.MeshStandardMaterial({ color: 0x7a4526, roughness: 0.85, metalness: 0.2 });
    for (let i = 0; i < 4; i++) {
      const s = 0.42 + Math.random() * 0.34;
      const b = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.8, s), i === 3 ? rust : wood);
      b.position.set((Math.random() - 0.5) * 0.9, s * 0.4 + i * 0.1, (Math.random() - 0.5) * 0.9);
      b.rotation.set(Math.random() * 0.5, Math.random() * 3, Math.random() * 0.4);
      b.castShadow = true; b.receiveShadow = true;
      g.add(b);
    }
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.06, 1.1), new THREE.MeshStandardMaterial({ color: 0x3f4a3a, roughness: 1 }));
    cloth.position.y = 0.62; cloth.rotation.y = 0.3; g.add(cloth);
  } else {
    /* 旅行箱 / 高级旅行箱 */
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.62, 0.42),
      new THREE.MeshStandardMaterial({ color: info.col, roughness: 0.62, metalness: 0.28 }));
    body.position.y = 0.33; body.castShadow = true; body.receiveShadow = true;
    g.add(body);

    /* 箱盖缝 */
    const seam = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.035, 0.44), CONT_METAL);
    seam.position.y = 0.46; g.add(seam);

    /* 四角金属护角 */
    [[-0.44, 0.12], [0.44, 0.12], [-0.44, 0.54], [0.44, 0.54]].forEach(function (c) {
      const k = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.46), CONT_METAL);
      k.position.set(c[0], c[1], 0); g.add(k);
    });

    /* 提手 */
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.026, 6, 12, Math.PI), CONT_METAL);
    handle.position.set(0, 0.64, 0); handle.rotation.z = Math.PI;
    g.add(handle);

    /* 锁扣 */
    [-0.26, 0.26].forEach(function (x) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.05), CONT_METAL);
      l.position.set(x, 0.44, 0.22); g.add(l);
    });

    if (type === 'rare') {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.64, 0.44),
        new THREE.MeshStandardMaterial({ color: 0xffcf72, roughness: 0.4, metalness: 0.55 }));
      strap.position.set(0, 0.33, 0); g.add(strap);
    }
  }

  /* 顶部微光，远处也能看见可搜刮 */
  const glow = new THREE.Mesh(new THREE.BoxGeometry(type === 'junk' ? 1.35 : 1.05, 0.03, type === 'junk' ? 1.15 : 0.45),
    new THREE.MeshBasicMaterial({ color: info.glow, transparent: true, opacity: 0.55 }));
  glow.position.y = type === 'junk' ? 0.72 : 0.66;
  g.add(glow);

  if (typeof bakeGroupMeshes === 'function') bakeGroupMeshes(g);
  g.position.set(p.x, groundAt(p.x, p.z, 20), p.z);
  g.rotation.y = Math.random() * Math.PI * 2;
  parent.add(g);
  return { mesh: g, glow: glow, x: p.x, z: p.z, tier: info.tier, type: type, name: info.name, opened: false };
}

/* ---------------- 尸体盒：打死的人变成可搜索的背包 ---------------- */
const CORPSE_COL = {
  0: { cloth: 0x2c3949, glow: 0x7fb8ff, name: '队友的背包' },
  1: { cloth: 0x5a2f28, glow: 0xffc85c, name: '匪徒的背包' },
  2: { cloth: 0x394031, glow: 0xffe08a, name: '雇佣兵的行囊' }
};

function makeCorpseBox(x, z, team, name, lootItems, tagText) {
  const col = CORPSE_COL[team] || CORPSE_COL[1];
  const g = new THREE.Group();
  /* 一只被扔在地上的行军背囊：圆筒包身 + 提手 + 拉链 + 队伍色布条 */
  const clothM = new THREE.MeshStandardMaterial({ color: col.cloth, roughness: 0.95, metalness: 0.05, flatShading: true });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.98, 14), clothM);
  body.rotation.z = Math.PI / 2; body.position.y = 0.3;
  body.castShadow = true; body.receiveShadow = true; g.add(body);
  /* 两端收口 */
  [-0.49, 0.49].forEach(function (dx) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.1, 12), clothM);
    cap.rotation.z = Math.PI / 2; cap.position.set(dx, 0.3, 0); cap.castShadow = true; g.add(cap);
  });
  /* 顶部拉链 + 提手 */
  const zip = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.035, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x0e1012, roughness: 0.6, metalness: 0.3 }));
  zip.position.set(0, 0.585, 0); g.add(zip);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 6, 12, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 0.85 }));
  handle.rotation.y = Math.PI / 2; handle.position.set(0.16, 0.6, 0); g.add(handle);
  /* 两条捆扎带 */
  [-0.22, 0.22].forEach(function (dx) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.62, 0.62), CONT_METAL);
    strap.position.set(dx, 0.3, 0); g.add(strap);
  });
  /* 队伍色布条：一眼分清谁掉的 */
  const st2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.3),
    new THREE.MeshStandardMaterial({ color: col.glow, emissive: col.glow, emissiveIntensity: 0.55, roughness: 0.6 }));
  st2.position.set(0.36, 0.52, 0.17); g.add(st2);
  /* 散落出来的战利品 */
  [[-0.12, 0.1, 0.62, 0.26, 0.18, 0xc9a44d], [0.2, 0.06, 0.55, 0.2, 0.12, 0x6f7a84], [-0.35, 0.07, 0.5, 0.16, 0.14, 0x39505f]].forEach(function (a) {
    const it = new THREE.Mesh(new THREE.BoxGeometry(a[3], a[4], a[3] * 0.8),
      new THREE.MeshStandardMaterial({ color: a[5], roughness: 0.65, metalness: 0.15 }));
    it.position.set(a[0], a[1], a[2]); it.rotation.y = a[0] * 3; g.add(it);
  });
  /* 掉落的枪，斜放在旁边 */
  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.84),
    new THREE.MeshStandardMaterial({ color: 0x1b1f22, roughness: 0.55, metalness: 0.4 }));
  gun.position.set(0.2, 0.075, -0.62); gun.rotation.set(0.05, 0.42, 0.1); gun.castShadow = true; g.add(gun);
  /* 地面的队伍色光圈，远处也能看见 */
  const glow = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.74, 28),
    new THREE.MeshBasicMaterial({ color: col.glow, transparent: true, opacity: 0.32, side: THREE.DoubleSide }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.025; g.add(glow);
  /* 竖着的小标记，方便远处定位 */
  const mark = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.5, 0.045),
    new THREE.MeshBasicMaterial({ color: col.glow, transparent: true, opacity: 0.5 }));
  mark.position.set(0.62, 0.6, -0.2); g.add(mark);

  g.position.set(x, groundAt(x, z, 20), z);
  g.rotation.y = Math.random() * Math.PI * 2;
  if (Ext.group) Ext.group.add(g); else scene.add(g);

  const c = {
    mesh: g, glow: glow, x: x, z: z, tier: team === 2 ? 3 : (team === 0 ? 2 : 1),
    type: 'corpse', isCorpse: true, name: name, opened: false, lootItems: lootItems || []
  };
  if (!Ext.crates) Ext.crates = [];
  Ext.crates.push(c);
  return c;
}

/* AI 阵亡：掉落背包（内容按它自己的装备生成） */
function dropBotCorpse(b) {
  if (!b || !Ext.map) return null;
  const col = CORPSE_COL[b.team] || CORPSE_COL[1];
  const tier = b.team === 2 ? 3 : (b.armor > 0 ? 2 : 1);
  const items = [];
  const n = b.team === 2 ? 3 : 2;
  for (let i = 0; i < n; i++) items.push(rollLoot(tier));
  /* 他手上的枪有概率整把掉出来 */
  if (b.def && b.def.cls !== 'MELEE' && Math.random() < (b.team === 2 ? 0.7 : 0.35)) {
    items.push({ type: 'weapon', def: b.def, name: b.def.cn });
  }
  if (b.armor > 0) items.push({ type: 'armor', name: '防弹衣 (+45)' });
  return makeCorpseBox(b.x, b.z, b.team, col.name, items);
}

/* 真人队友（联机幽灵）阵亡：把他的装备吐出来 */
function dropPeerCorpse(p) {
  if (!Ext.map) return null;
  const items = [];
  for (let i = 0; i < 4; i++) items.push(rollLoot(3));
  items.unshift({ type: 'cash', amount: 1500, name: '现金 $1500' });
  const nm = (p.name || '队友') + ' 的遗物';
  return makeCorpseBox(p.x || 0, p.z || 0, 0, nm, items);
}

/* ---------------- 搜刮面板 ---------------- */
const LootUI = {
  cur: null, items: [], revealed: 0, ready: false, t1: null, t2: null,
  open: function (c) {
    this.cur = c;
    this.items = [];
    this.revealed = 0;
    this.ready = false;
    const n = 2 + ((Math.random() * 2) | 0) + (c.tier >= 3 ? 1 : 0);
    if (c.lootItems && c.lootItems.length) {
      for (let i = 0; i < c.lootItems.length; i++) this.items.push(c.lootItems[i]);
    } else {
      for (let i = 0; i < n; i++) this.items.push(rollLoot(c.tier));
    }
    $('lootTitle').textContent = c.name;

    /* 先播放大镜扫描，再逐个抖出物品 */
    UI.lootGrid.innerHTML =
      '<div class="lootScan"><div class="mag">⌕</div><div class="beam"></div>' +
      '<div class="txt">' + (c.isCorpse ? '正在搜身 ' : '正在搜索 ') + c.name + '…</div></div>' +
      '<div style="font-size:12px;color:#8b949d;letter-spacing:1px">按住 F 时角色会俯身搜刮</div>';

    state = 'loot';
    inputEnabled = false;
    P.trigger = false;
    P.adsWant = 0;
    if (document.pointerLockElement) document.exitPointerLock();
    document.body.classList.remove('locked');
    UI.loot.classList.remove('hidden');

    const self = this;
    clearTimeout(this.t1); clearTimeout(this.t2);
    this.t1 = setTimeout(function () {
      self.ready = true;
      self.render();
      self.items.forEach(function (_, i) {
        setTimeout(function () { self.revealed = i + 1; self.render(); }, i * 170);
      });
    }, 1150);
  },
  render: function () {
    const grid = UI.lootGrid;
    if (!this.ready) return;
    grid.innerHTML = '';
    const self = this;
    this.items.forEach(function (it, i) {
      const d = document.createElement('div');
      const show = i < self.revealed;
      d.className = 'lootItem' + (it.taken ? ' gone' : '') + (show ? ' reveal' : '');
      if (!show) d.style.opacity = '0';
      d.innerHTML =
        '<div class="ic">' + lootIcon(it) + '</div>' +
        '<div class="nm">' + it.name + '</div>' +
        '<div class="val">' + lootValue(it) + '</div>' +
        (it.tag ? '<div class="tagline">' + it.tag + '</div>' : '');
      d.onclick = function () { self.take(i); };
      grid.appendChild(d);
    });
  },
  take: function (i) {
    const it = this.items[i];
    if (!it || it.taken) return;
    it.taken = true;
    applyLoot(it);
    if (AudioSys.pickup) AudioSys.pickup();
    this.render();
    const self = this;
    if (this.items.every(function (x) { return x.taken; })) {
      setTimeout(function () { self.close(); }, 320);
    }
  },
  close: function () {
    if (state !== 'loot') return;
    UI.loot.classList.add('hidden');
    state = 'playing';
    inputEnabled = true;
    requestLock();
  }
};

function lootIcon(it) {
  if (it.type === 'cash') return '＄';
  if (it.type === 'ammo') return '▮▮';
  if (it.type === 'meds') return '＋';
  if (it.type === 'armor') return '⛨';
  if (it.type === 'weapon') return '⌖';
  if (it.type === 'item') return ITEMS[it.itemId] ? ITEMS[it.itemId].icon : '◇';
  return '◇';
}
function lootValue(it) {
  if (it.type === 'cash') return '携带价值 +$' + it.amount;
  if (it.type === 'ammo') return '补充当前武器备弹';
  if (it.type === 'meds') return '医疗包 ×1';
  if (it.type === 'armor') return '护甲 +45';
  if (it.type === 'weapon') return '武器 · ' + (it.def ? it.def.ammo : '');
  if (it.type === 'item') return ITEMS[it.itemId] ? ITEMS[it.itemId].desc : '';
  return '';
}

function makeExtractMarker(e, parent) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(e.r - 0.7, e.r, 40),
    new THREE.MeshBasicMaterial({ color: 0x58c98a, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(e.x, 0.06, e.z);
  parent.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 26, 8, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x58c98a, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.set(e.x, 13, e.z);
  parent.add(beam);
}

function rollLoot(tier) {
  const r = Math.random();
  if (r < 0.42) {
    const amt = Math.round((180 + Math.random() * 1500) * (0.65 + tier * 0.3) / 10) * 10;
    return { type: 'cash', amount: amt, name: '现金 $' + amt };
  }
  if (r < 0.62) {
    return { type: 'ammo', name: '弹药补给' };
  }
  if (r < 0.70) return { type: 'meds', name: '医疗包' };
  if (r < 0.76) {
    const pool2 = ['bandage', 'repair', 'stim'];
    const id = pick(pool2);
    return { type: 'item', itemId: id, name: ITEMS[id].name, amount: 1 };
  }
  if (r < 0.88) return { type: 'armor', name: '防弹衣 (+45)' };
  if (r < 0.985) {
    const pool = tier >= 2 ? ['ak47', 'm4a1', 'scar', 'mk14', 'm870', 'mp5', 'vector', 'm249', 'm24'] : ['mp5', 'm870', 'glock', 'ak47'];
    const def = WEAPON_BY_ID[pick(pool)];
    return { type: 'weapon', def: def, name: def.cn };
  }
  return { type: 'cash', amount: 5000, name: '稀有物资 $5000' };
}

function applyLoot(item) {
  switch (item.type) {
    case 'cash':
      P.carry += item.amount;
      if (P.carryCap && P.carry > P.carryCap) { P.carry = P.carryCap; toast('背包已满 · 上限 $' + P.carryCap.toLocaleString(), '#e0a03c'); }
      else toast('拾取 ' + item.name, '#e0a03c');
      break;
    case 'ammo':
      var w = curW();
      if (w && w.def.cls !== 'MELEE') {
        w.reserve += Math.round(w.def.reserve * 0.5);
        toast('拾取 ' + AMMO_NAMES[w.def.ammo] + ' ×' + Math.round(w.def.reserve * 0.5));
      } else { P.carry += 150; toast('拾取 弹药（已折算 $150）'); }
      break;
    case 'meds':
      if (addItem('medkit', 1)) toast('拾取 医疗包 ×1（H 使用）');
      break;
    case 'item':
      if (addItem(item.itemId, item.amount || 1)) toast('拾取 ' + item.name, ITEMS[item.itemId] ? ITEMS[item.itemId].color : '#e0a03c');
      break;
    case 'armor':
      P.armor = Math.min(P.armorMax || 100, P.armor + 45);
      toast('拾取 防弹衣 · 护甲 +45');
      break;
    case 'weapon':
      equipWeapon(item.def, 0, true);
      toast('获得 ' + item.name, '#76ff9f');
      break;
  }
}

/* ---------------- 拆弹爆破模式 ---------------- */
const Bomb = {
  map: null, playerAtk: true, round: 1, scoreAtk: 0, scoreDef: 0,
  maxScore: 7, phase: 'buy', phaseT: 15, roundT: 100,
  planted: false, bombObj: null, bombT: 40, defuseT: 0, plantT: 0,
  carrier: null, site: null, group: null, money: 800, msg: '',
  roundEndT: 0, over: false,

  start: function (mapDef) {
    this.map = mapDef;
    this.playerAtk = selected.side === 'atk';
    this.round = 1; this.scoreAtk = 0; this.scoreDef = 0;
    this.money = 800;
    this.over = false;
    this.group = new THREE.Group();
    scene.add(this.group);
    UI.scoreline.classList.remove('hidden');
    this.startRound();
  },

  stop: function () {
    this.clearBomb();
    if (this.group) { scene.remove(this.group); this.group = null; }
    UI.scoreline.classList.add('hidden');
    UI.plBar.classList.add('hidden');
  },

  clearBomb: function () {
    if (this.bombObj) { if (this.bombObj.parent) this.bombObj.parent.remove(this.bombObj); this.bombObj = null; }
    this.planted = false;
    this.defuseT = 0;
    this.plantT = 0;
  },

  startRound: function () {
    Bots.clear();
    this.clearBomb();
    this.phase = 'buy';
    this.phaseT = 15;
    this.roundT = 100;
    this.site = pick(this.map.sites);
    P.money = this.money;

    /* 玩家阵营与出生点 */
    const atkSpawn = this.map.spawnBomb.atk;
    const defSpawn = this.map.spawnBomb.def;
    const mySpawn = this.playerAtk ? atkSpawn : defSpawn;
    P.pos.set(mySpawn.x, groundAt(mySpawn.x, mySpawn.z, 30), mySpawn.z);
    P.yaw = mySpawn.yaw; P.pitch = 0;
    P.hp = 100; P.alive = true;
    P.vel.set(0, 0, 0);
    P.hasBomb = this.playerAtk;
    P.carry = 0;
    P.roundKills = 0;
    P.fireCd = 0; P.reloadT = 0; P.switchT = 0; P.hurtFlash = 0;
    P.slots.forEach(function (s) { if (s.def.cls !== 'MELEE') { s.ammo = s.def.mag; } });
    camera.position.set(P.pos.x, P.pos.y + 1.62, P.pos.z);

    /* 队友：真人队友越多，AI 队友越少（联机时不会出现一堆假队友） */
    const peers = (window.Online && Online.status === 'on') ? Online.count() : 0;
    const allyBots = Math.max(1, 3 - peers);
    for (let i = 0; i < allyBots; i++) {
      const sp = this.playerAtk ? atkSpawn : defSpawn;
      Bots.spawn(sp.x + rnd(-5, 5), sp.z + rnd(-5, 5), 0, {
        hp: 100, armor: 45, skill: 0.45,
        role: this.playerAtk ? 'atk' : 'def',
        def: WEAPON_BY_ID[pick(['m4a1', 'ak47', 'mp5'])],
        objective: this.site
      });
    }
    /* 敌人 */
    for (let i = 0; i < 4; i++) {
      const sp = this.playerAtk ? defSpawn : atkSpawn;
      const b = Bots.spawn(sp.x + rnd(-6, 6), sp.z + rnd(-6, 6), 1, {
        hp: 100, armor: 40, skill: 0.40,
        role: this.playerAtk ? 'def' : 'atk',
        def: WEAPON_BY_ID[pick(['ak47', 'm4a1', 'm870', 'mk14'])],
        objective: i < 3 ? this.site : { x: rnd(-30, 30), z: rnd(-30, 30) }
      });
      if (!this.playerAtk && i === 0) { this.carrier = b; b.hasBomb = true; }
    }
    if (this.playerAtk) this.carrier = null;

    /* 开始购买时间 */
    UI.scoreline.textContent = '';
    this.updateScoreline();
    toast('第 ' + this.round + ' 回合 · 购买阶段（按 B 购买）', '#e0a03c');
    AudioSys.beep();
  },

  updateScoreline: function () {
    UI.scoreline.innerHTML = '进攻 <b>' + this.scoreAtk + '</b> : <i>' + this.scoreDef + '</i> 防守' +
      '　·　第 ' + this.round + ' 回合';
  },

  /* 玩家阵亡 */
  onPlayerDeath: function () {
    if (this.over) return;
    addFeed('匪徒', '你', false);
    setTimeout(function () {
      if (state !== 'playing' && state !== 'buying') return;
      /* 阵亡后以观战视角继续，直到回合结束 */
    }, 10);
  },

  plant: function () {
    this.planted = true;
    this.bombT = 40;
    this.defuseT = 0;
    const bx = P.pos.x, bz = P.pos.z;
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.28, 0.36),
      new THREE.MeshLambertMaterial({ color: 0x2a2a28 }));
    body.position.y = 0.14;
    g.add(body);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.1),
      new THREE.MeshBasicMaterial({ color: 0xff3b2f }));
    led.position.set(0, 0.32, 0);
    g.add(led);
    g.position.set(bx, groundAt(bx, bz, 20), bz);
    this.group.add(g);
    this.bombObj = g;
    this.bombLed = led;
    this.bombX = bx; this.bombZ = bz;
    P.hasBomb = false;
    this.money += 300;
    toast('炸弹已安放！守住 40 秒', '#e0705e');
    AudioSys.alarm();
  },

  defuseDone: function () {
    this.clearBomb();
    this.endRound(this.playerAtk ? 'def' : 'atk', '炸弹被拆除');
    this.money += 300;
  },

  update: function (dt) {
    if (this.over) return;

    /* 购买阶段 */
    if (this.phase === 'buy') {
      this.phaseT -= dt;
      if (this.phaseT <= 0) {
        this.phase = 'live';
        if (state === 'buying') closeBuy();
        toast('行动开始', '#e0a03c');
      }
      return;
    }

    if (this.phase === 'live') {
      this.roundT -= dt;
      if (this.roundT <= 0) { this.endRound('def', '时间到，防守方获胜'); return; }
    }

    /* 玩家安放 */
    const inSite = this.map.sites.find(function (s) { return dist2D(P.pos.x, P.pos.z, s.x, s.z) < s.r; });
    if (P.alive && P.hasBomb && !this.planted && this.phase === 'live' && inSite) {
      if (keys['f']) {
        this.plantT += dt;
        UI.plBar.classList.remove('hidden');
        UI.plFill.style.width = Math.min(100, this.plantT / 4 * 100) + '%';
        UI.plLabel.textContent = '正在安放 C4 · ' + (4 - this.plantT).toFixed(1) + 's';
        if (this.plantT >= 4) { this.plant(); UI.plBar.classList.add('hidden'); }
      } else {
        this.plantT = Math.max(0, this.plantT - dt * 2);
        UI.plBar.classList.add('hidden');
        setPrompt('按住 F 在 ' + inSite.id + ' 点安放 C4');
      }
    } else if (this.planted && !P.hasBomb) {
      UI.plBar.classList.add('hidden');
    }

    /* 玩家拆弹 */
    if (this.planted && P.alive && !this.playerAtk) {
      const d = dist2D(P.pos.x, P.pos.z, this.bombX, this.bombZ);
      if (d < 2.2) {
        if (keys['f']) {
          this.defuseT += dt;
          UI.plBar.classList.remove('hidden');
          UI.plFill.style.width = Math.min(100, this.defuseT / 7 * 100) + '%';
          UI.plLabel.textContent = '正在拆除 · ' + (7 - this.defuseT).toFixed(1) + 's';
          if (this.defuseT >= 7) { UI.plBar.classList.add('hidden'); this.defuseDone(); return; }
        } else {
          this.defuseT = Math.max(0, this.defuseT - dt * 2);
          UI.plBar.classList.add('hidden');
          setPrompt('按住 F 拆除炸弹');
        }
      }
    }

    if (this.planted) {
      this.bombT -= dt;
      /* LED 闪烁 */
      if (this.bombLed) {
        const on = Math.sin(nowMs() / (this.bombT < 10 ? 80 : 220)) > 0;
        this.bombLed.material.color.setHex(on ? 0xff2a1a : 0x3a0a06);
      }
      if (this.bombT <= 0) {
        this.bombT = 0;
        this.explode();
        return;
      }
    }

    /* AI 目标 */
    this.updateBotObjectives();

    /* 机器人安放 / 拆弹 */
    if (!this.planted && this.carrier && this.carrier.alive) {
      const c = this.carrier;
      const d = dist2D(c.x, c.z, this.site.x, this.site.z);
      if (d < this.site.r) {
        c.plantT = (c.plantT || 0) + dt;
        if (c.plantT > 4) {
          this.plantAt(c.x, c.z);
          c.hasBomb = false;
          this.carrier = null;
        }
      } else c.plantT = 0;
    }
    if (this.planted) {
      /* 防守方机器人拆弹 */
      for (let i = 0; i < Bots.list.length; i++) {
        const b = Bots.list[i];
        if (!b.alive || b.role !== 'def') continue;
        const d = dist2D(b.x, b.z, this.bombX, this.bombZ);
        if (d < 2.0) {
          b.defuseT = (b.defuseT || 0) + dt;
          if (b.defuseT > 9) { this.defuseDone(); return; }
        } else b.defuseT = 0;
      }
    }

    /* 胜负判定 */
    const atkAlive = (this.playerAtk && P.alive ? 1 : 0) + Bots.list.filter(function (b) { return b.alive && b.role === 'atk'; }).length;
    const defAlive = (!this.playerAtk && P.alive ? 1 : 0) + Bots.list.filter(function (b) { return b.alive && b.role === 'def'; }).length;

    if (atkAlive === 0 && !this.planted) { this.endRound('def', '进攻方全灭'); return; }
    if (defAlive === 0) {
      if (!this.planted) { this.endRound('atk', '防守方全灭'); return; }
      if (this.planted && this.bombT > 0) { this.endRound('atk', '防守方已无力拆弹'); return; }
    }
  },

  updateBotObjectives: function () {
    const bombPos = this.planted ? { x: this.bombX, z: this.bombZ } : this.site;
    for (let i = 0; i < Bots.list.length; i++) {
      const b = Bots.list[i];
      if (!b.alive) continue;
      if (b.role === 'atk') {
        b.objective = this.planted ? { x: this.bombX + rnd(-6, 6), z: this.bombZ + rnd(-6, 6) } : this.site;
      } else {
        b.objective = this.planted ? bombPos : { x: this.site.x + rnd(-12, 12), z: this.site.z + rnd(-12, 12) };
      }
    }
  },

  plantAt: function (x, z) {
    const old = { x: P.pos.x, z: P.pos.z };
    P.pos.x = x; P.pos.z = z;
    this.plant();
    P.pos.x = old.x; P.pos.z = old.z;
  },

  explode: function () {
    AudioSys.explosion();
    P.shake = 0.6;
    if (this.bombObj) this.bombObj.visible = false;
    /* 爆炸闪光 */
    const flash = new THREE.PointLight(0xffaa55, 8, 60);
    flash.position.set(this.bombX, 2, this.bombZ);
    scene.add(flash);
    let ft = 0;
    const iv = setInterval(function () {
      ft += 0.05;
      flash.intensity = Math.max(0, 8 * (1 - ft * 3));
      if (ft > 0.5) { clearInterval(iv); scene.remove(flash); }
    }, 50);
    this.endRound('atk', '炸弹爆炸');
  },

  endRound: function (winner, reason) {
    if (this.phase === 'end') return;
    this.phase = 'end';
    this.roundEndT = 4.5;
    this.clearBomb();
    if (winner === 'atk') this.scoreAtk++; else this.scoreDef++;
    this.updateScoreline();

    const playerWon = (winner === 'atk') === this.playerAtk;
    this.money = Math.min(16000, P.money + (playerWon ? 3000 : 1800));
    addFeed('回合', reason, false);
    toast(reason + ' · ' + (playerWon ? '我方得分' : '对方得分'), playerWon ? '#76ff9f' : '#e0705e');

    if (this.scoreAtk >= this.maxScore || this.scoreDef >= this.maxScore) {
      setTimeout(this.finishMatch.bind(this), 1800);
    } else {
      this.round++;
      setTimeout(this.startRound.bind(this), 4200);
    }
  },

  finishMatch: function () {
    this.over = true;
    state = 'result';
    inputEnabled = false;
    if (document.pointerLockElement) document.exitPointerLock();
    const win = this.scoreAtk > this.scoreDef ? this.playerAtk : !this.playerAtk;
    save.runs++;
    save.kills += P.kills;
    if (win) save.wins++;
    persist();
    $('resTitle').textContent = win ? '比 赛 胜 利' : '比 赛 失 败';
    $('resTitle').className = 'bigres ' + (win ? 'ok' : 'bad');
    $('resBody').innerHTML =
      statLine('最终比分', this.scoreAtk + ' : ' + this.scoreDef) +
      statLine('你的击杀', P.kills) +
      statLine('回合数', this.round) +
      statLine('剩余资金', '$' + Math.round(this.money));
    UI.result.classList.remove('hidden');
    UI.hud.classList.add('hidden');
  }
};

/* ---------------- 背包（Tab） ---------------- */
const Inv = {
  show: function () {
    if (state !== 'playing' || !P.alive) return;
    document.body.classList.remove('locked');
    if (typeof Tutorial !== 'undefined' && Tutorial.on) Tutorial.note('bag');
    state = 'inventory';
    inputEnabled = false;
    P.trigger = false;
    P.adsWant = 0;
    this.render();
    UI.inv.classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  },
  hide: function () {
    UI.inv.classList.add('hidden');
    if (state === 'inventory') {
      state = 'playing';
      inputEnabled = true;
      requestLock();
    }
  },
  render: function () {
    function row(k, v, hi) {
      return '<div class="statline"><span>' + k + '</span><span style="color:' + (hi || '#e0a03c') + '">' + v + '</span></div>';
    }
    const pack = PACKS[save.pack || 0] || PACKS[0];
    const helm = HELMETS[save.helm || 0] || HELMETS[0];
    const armor = ARMORS[save.armorTier || 0] || ARMORS[0];
    const rig = RIGS[save.rig || 0] || RIGS[0];
    const slots = P.packSlots || pack.slots || 4;
    let html = '';

    html += '<div class="invcols">';

    /* 左：角色 / 耐久 */
    html += '<div class="invcol" style="flex:0 0 236px">';
    html += '<div class="ptitle">角色状态</div>';
    html += row('生命', Math.round(P.hp) + ' / 100', P.hp < 35 ? '#e0705e' : '#6fd39a');
    html += row('护甲耐久', Math.round(P.armor) + ' / ' + Math.round(P.armorMax || 0), P.armor <= 0 ? '#e0705e' : '#e0a03c');
    html += row('头部耐久', Math.round(P.headDur || 0) + ' / ' + Math.round(P.headMax || 0), (P.headDur || 0) <= 0 ? '#e0705e' : '#e0a03c');
    html += row('头盔', helm.name);
    html += row('护甲', armor.name);
    html += row('胸挂', rig.name + ' · ' + (P.rigSlots || rig.slots) + ' 匣位');
    html += row('背包', pack.name + ' · ' + slots + ' 格');
    html += row('击杀', P.kills);
    if (selected.mode === 'extract') html += row('携带价值', '$' + Math.round(P.carry) + ' / $' + (P.carryCap || 0).toLocaleString());
    else html += row('资金', '$' + Math.round(P.money));

    html += '<div class="ptitle" style="margin-top:14px">武器槽 · 1/2/3 或滚轮</div>';
    for (let i = 0; i < P.slots.length; i++) {
      const s = P.slots[i];
      const on = i === P.slot;
      const ammo = s.def.cls === 'MELEE' ? '近战' : (s.ammo + ' / ' + s.reserve);
      html += '<div class="invslot' + (on ? ' on' : '') + '">' +
        '<div class="iname">' + (i + 1) + ' · ' + s.def.cn + '</div>' +
        '<div class="iammo mono">' + ammo + '</div></div>';
    }
    html += '</div>';

    /* 右：背包格 + 胸挂 */
    html += '<div class="invcol">';
    html += '<div class="ptitle">背包容量 ' + slots + ' 格 · ' + pack.name + '</div>';
    html += '<div class="ggrid">';
    const items = P.items || [];
    for (let i = 0; i < slots; i++) {
      const it = items[i];
      if (it && it.qty > 0 && ITEMS[it.id]) {
        const d = ITEMS[it.id];
        html += '<div class="gcell"><div class="gi" style="color:' + d.color + '">' + d.icon + '</div><div>' + d.name + '</div><div class="gq">×' + it.qty + '</div></div>';
      } else {
        html += '<div class="gcell empty"></div>';
      }
    }
    for (let i = items.length; i < slots; i++) html += '<div class="gcell empty"></div>';
    html += '</div>';

    /* 胸挂：弹匣 + 药品 */
    const w = curW();
    const def = w ? w.def : null;
    const mags = (def && def.cls !== 'MELEE') ? Math.floor((w.reserve || 0) / def.mag) : 0;
    html += '<div class="ptitle" style="margin-top:14px">胸挂 · ' + rig.name + '</div>';
    html += '<div class="rigrow">';
    const rigN = P.rigSlots || rig.slots || 4;
    for (let i = 0; i < rigN; i++) {
      if (i === 0 && def && def.cls !== 'MELEE') {
        html += '<div class="rigcell"><b>' + w.ammo + '</b><span>弹匣</span></div>';
      } else if (i <= mags && def && def.cls !== 'MELEE') {
        html += '<div class="rigcell"><b>' + def.mag + '</b><span>' + (def.ammo || '') + '</span></div>';
      } else {
        html += '<div class="rigcell" style="opacity:.35"><span>空</span></div>';
      }
    }
    html += '</div>';
    html += '<div class="rigrow">';
    (P.items || []).forEach(function (it) {
      const d = ITEMS[it.id];
      if (!d || it.qty <= 0) return;
      html += '<div class="rigcell" style="background:rgba(90,80,50,.18)"><b style="color:' + d.color + '">' + d.icon + '</b><span>' + d.name + ' ×' + it.qty + '</span></div>';
    });
    html += '</div>';
    html += '<div class="durab" style="margin-top:10px">药品：按 5 打开用药面板（1-4 选择）。H 快速用医疗包。</div>';
    html += '<div class="durab">小刀固定在 3 号槽的保险位，阵亡不会被敌人或队友拾取。</div>';
    html += '</div></div>';

    html += '<div class="ptitle" style="margin-top:14px">行动目标</div>';
    html += '<div style="font-size:12.5px;color:#b9c2cb;line-height:1.7">' +
      (selected.mode === 'extract'
        ? '搜刮物资箱（按 F）→ 前往撤离点（按住 F 9 秒）撤离。死亡将丢失全部携带物资。'
        : '按 B 购买装备 → 前往爆破点安放 / 拆除 C4。先赢下 7 个回合获胜。') +
      '</div>';
    UI.invBody.innerHTML = html;
  }
};

/* ---------------- 新手训练营 ---------------- */
const TUT_STEPS = [
  { id: 'move', text: 'WASD 移动，走离出生点 8 米' },
  { id: 'ads', text: '右键开镜，左键开火打空 6 发' },
  { id: 'loot', text: '走近物资箱，按 F 搜刮' },
  { id: 'bag', text: '按 Tab 打开背包（再按 Tab 关闭）' },
  { id: 'med', text: '按 5 打开用药面板，1-4 用药' },
  { id: 'shop', text: '按 B 打开装备商店，看枪械和改枪' },
  { id: 'kill', text: '击杀训练场上的敌人' }
];
const Tutorial = {
  on: false, idx: 0, flags: {}, spawn: null, shotBase: 0, bot: null, group: null,
  start: function (mapDef) {
    this.on = true; this.idx = 0; this.flags = {}; this.shotBase = P.shots;
    this.spawn = { x: P.pos.x, z: P.pos.z };
    this.group = new THREE.Group();
    scene.add(this.group);
    Ext.crates.length = 0;
    const fwd = { x: Math.sin(P.yaw), z: Math.cos(P.yaw) };
    const pts = [
      { t: 3, x: P.pos.x + fwd.x * 7 + 2.4, z: P.pos.z + fwd.z * 7 + 1.2 },
      { t: 2, x: P.pos.x + fwd.x * 11 - 3.2, z: P.pos.z + fwd.z * 11 - 1.6 }
    ];
    pts.forEach(function (q) { Ext.crates.push(makeContainer(q, Tutorial.group)); });
    Ext.map = Object.assign({}, mapDef, { extracts: [] });
    Ext.done = false; Ext.time = 6e4; Ext.waveT = 6e4; Ext.extractHold = 0; Ext.extractZone = null;
    this.bot = Bots.spawn(P.pos.x + fwd.x * 24 + 3, P.pos.z + fwd.z * 24, 1, {
      hp: 60, skill: 0, hold: true, def: WEAPON_BY_ID['ak47']
    });
    this.render();
    UI.tut.classList.remove('hidden');
    toast('训练营开始 · 按左侧清单完成科目', '#76ff9f');
  },
  note: function (k) { if (!this.on) return; this.flags[k] = true; this.check(); },
  check: function () {
    if (!this.on) return;
    const s = TUT_STEPS[this.idx];
    if (!s) return;
    let ok = false;
    if (s.id === 'move') ok = dist2D(P.pos.x, P.pos.z, this.spawn.x, this.spawn.z) > 8;
    if (s.id === 'ads') ok = (P.shots - this.shotBase) >= 6;
    if (s.id === 'loot') ok = !!this.flags.loot;
    if (s.id === 'bag') ok = !!this.flags.bag;
    if (s.id === 'med') ok = !!this.flags.med;
    if (s.id === 'shop') ok = !!this.flags.shop;
    if (s.id === 'kill') ok = P.kills >= 1;
    if (ok) {
      this.idx++;
      this.render();
      if (this.idx >= TUT_STEPS.length) this.finish();
    }
  },
  update: function () {
    if (!this.on) return;
    if (this.bot && this.bot.alive) {
      this.bot.fireCd = 9;
      this.bot.ammo = 0;
      this.bot.aggro = 0;
      this.bot.reactT = 9;
    }
    if (P.hp < 45) P.hp = Math.min(100, P.hp + 7);
    this.check();
  },
  render: function () {
    const box = UI.tutList;
    box.innerHTML = '';
    const self = this;
    TUT_STEPS.forEach(function (s, i) {
      const d = document.createElement('div');
      d.className = 'tutrow' + (i < self.idx ? ' done' : (i === self.idx ? ' now' : ''));
      d.innerHTML = '<span class="k">' + (i < self.idx ? '✓' : (i + 1)) + '</span>' + s.text;
      box.appendChild(d);
    });
  },
  finish: function () {
    this.on = false;
    UI.tut.classList.add('hidden');
    if (this.group) { scene.remove(this.group); this.group = null; }
    Ext.crates.length = 0;
    Bots.clear();
    const reward = 5000;
    save.money += reward;
    save.tutorialDone = true;
    persist();
    state = 'result';
    inputEnabled = false;
    P.trigger = false;
    if (document.pointerLockElement) document.exitPointerLock();
    $('resTitle').textContent = '训 练 完 成';
    $('resTitle').className = 'bigres ok';
    $('resBody').innerHTML =
      statLine('奖励', '+$' + reward) +
      statLine('击杀', P.kills + ' 人') +
      statLine('已解锁', '装备商店 · 买枪 / 护甲 / 胸挂 / 背包 / 改枪') +
      statLine('当前资金', '$' + Math.round(save.money));
    UI.result.classList.remove('hidden');
    UI.hud.classList.add('hidden');
  },
  stop: function () {
    this.on = false;
    UI.tut.classList.add('hidden');
    if (this.group) { scene.remove(this.group); this.group = null; }
  }
};
/* ---------------- 商店 ---------------- */
const BUY_ITEMS = (function () {
  const list = [];
  WEAPONS.forEach(function (w) {
    if (w.cls === 'PISTOL') return;
    list.push({ kind: 'weapon', def: w, name: w.name, price: w.price, desc: w.cls + ' · ' + w.dmg + 'dmg' });
  });
  return list;
})();

function openBuy() {
  if (selected.mode !== 'bomb' || Bomb.phase !== 'buy') { toast('只能在回合开始的购买阶段购买'); return; }
  state = 'buying';
  inputEnabled = false;
  P.trigger = false;
  UI.buy.classList.remove('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
  renderBuy();
}
function closeBuy() {
  UI.buy.classList.add('hidden');
  if (state === 'buying') { state = 'playing'; inputEnabled = true; requestLock(); }
}
function renderBuy() {
  $('buyMoney').textContent = '$' + Math.round(P.money);
  const grid = $('buyGrid');
  grid.innerHTML = '';
  const extras = [
    { kind: 'armor', name: '防弹衣', price: 650, desc: '护甲 +100' },
    { kind: 'ammo', name: '备弹补给', price: 200, desc: '当前武器备弹 +2 弹匣' },
    { kind: 'meds', name: '医疗包', price: 300, desc: '按 Q 回复 60 生命' }
  ];
  const all = extras.concat(BUY_ITEMS);
  all.forEach(function (it) {
    const can = P.money >= it.price;
    const d = document.createElement('div');
    d.className = 'bitem' + (can ? '' : ' cant');
    d.innerHTML = '<div class="bn">' + it.name + '</div><div class="bp">$' + it.price + '</div><div class="bd">' + it.desc + '</div>';
    d.onclick = function () {
      if (P.money < it.price) { toast('资金不足'); return; }
      P.money -= it.price;
      Bomb.money = P.money;
      if (it.kind === 'weapon') { equipWeapon(it.def, 0, true); toast('购买 ' + it.name); }
      if (it.kind === 'armor') { P.armor = 100; toast('购买 防弹衣'); }
      if (it.kind === 'ammo') {
        const w = curW();
        if (w && w.def.cls !== 'MELEE') { w.reserve += w.def.mag * 2; toast('备弹 +' + w.def.mag * 2); }
      }
      if (it.kind === 'meds') { if (addItem('medkit', 1)) toast('医疗包 +1'); }
      AudioSys.click();
      renderBuy();
    };
    grid.appendChild(d);
  });
}

/* ---------------- 提示条 ---------------- */
let promptText = '';
function setPrompt(t) {
  if (t === promptText) return;
  promptText = t;
  if (!t) { UI.prompt.classList.add('hidden'); return; }
  UI.prompt.textContent = t;
  UI.prompt.classList.remove('hidden');
}

/* ---------------- HUD 更新 ---------------- */
function hudResize() {
  /* canvas 尺寸固定，无需处理 */
}

function updateHUD(dt) {
  const hp = Math.max(0, Math.round(P.hp));
  UI.hpfill.style.width = clamp(P.hp, 0, 100) + '%';
  const aMax = P.armorMax || 100;
  UI.armfill.style.width = clamp((P.armor / aMax) * 100, 0, 100) + '%';
  if (UI.headfill) UI.headfill.style.width = clamp(((P.headDur || 0) / (P.headMax || 1)) * 100, 0, 100) + '%';
  if (UI.headnum) UI.headnum.textContent = Math.round(P.headDur || 0) + '/' + Math.round(P.headMax || 0);
  UI.hpnum.textContent = hp;
  UI.armnum.textContent = Math.round(P.armor) + '/' + Math.round(aMax);

  const w = curW();
  if (w) {
    UI.wname.textContent = w.def.cn + (w.def.cls === 'MELEE' ? '' : '  ·  ' + AMMO_NAMES[w.def.ammo]);
    if (w.def.cls === 'MELEE') {
      UI.mag.textContent = '—';
      UI.res.textContent = '';
    } else {
      UI.mag.textContent = w.ammo;
      UI.res.textContent = '/ ' + w.reserve;
    }
    UI.wstate.textContent = P.reloadT > 0 ? '换弹中…' : (w.ammo === 0 ? '按 R 换弹' : '');
  }

  /* 计时/目标 */
  if (selected.mode === 'tutorial') {
    UI.timer.textContent = '训练营';
    UI.timer.style.color = '#e0a03c';
    const cur = TUT_STEPS[Math.min(Tutorial.idx, TUT_STEPS.length - 1)];
    UI.objective.textContent = '训练进度 ' + Math.min(Tutorial.idx, TUT_STEPS.length) + '/' + TUT_STEPS.length + '　|　' + (cur ? cur.text : '训练完成');
  } else if (selected.mode === 'practice') {
    UI.timer.textContent = '练习模式';
    UI.timer.style.color = '#e0a03c';
    UI.objective.textContent = '无限弹药 · G 刷敌人 · B 商店/改枪 · F 搜箱或撤离　|　击杀 ' + P.kills +
      '　|　医疗包 ×' + itemCount('medkit') + (P.alive ? '' : '　|　复活中…');
  } else if (selected.mode === 'extract') {
    const t = Math.max(0, Ext.time);
    UI.timer.textContent = fmtTime(t);
    UI.timer.style.color = t < 120 ? '#e0705e' : '#f0e2c8';
    let nearest = null, nd = 1e9;
    const exs = Ext.map ? Ext.map.extracts : [];
    for (let i = 0; i < exs.length; i++) {
      const e = exs[i];
      const d = dist2D(P.pos.x, P.pos.z, e.x, e.z);
      if (d < nd) { nd = d; nearest = e; }
    }
    const powerTag = (Ext.map && Ext.map.requiresPower) ? ('　|　总闸 ' + (Ext.power ? '已合闸' : '未合闸')) : '';
    UI.objective.textContent = (nearest ? ('搜刮物资 · 撤离点 ' + nearest.label + ' · ' + Math.round(nd) + 'm　|　携带 $' + Math.round(P.carry) + '　|　医疗包 ×' + itemCount('medkit')) : ('携带 $' + Math.round(P.carry))) + powerTag;
  } else {
    const t = Bomb.planted ? Math.max(0, Bomb.bombT) : Math.max(0, Bomb.roundT);
    UI.timer.textContent = fmtTime(t);
    UI.timer.style.color = Bomb.planted ? '#e0705e' : '#f0e2c8';
    let obj = '';
    if (Bomb.phase === 'buy') obj = '购买阶段 · 按 B 打开商店 · ' + Math.ceil(Bomb.phaseT) + 's';
    else if (Bomb.planted) obj = Bomb.playerAtk ? '守住炸弹，别让他们拆！' : '前往 ' + Bomb.site.id + ' 点拆除炸弹';
    else obj = Bomb.playerAtk ? (P.hasBomb ? '前往 ' + Bomb.site.id + ' 点安放 C4' : '掩护队友安放 C4') : '阻止进攻方安放 C4';
    UI.objective.textContent = obj + '　|　$' + Math.round(P.money) + '　|　医疗包 ×' + itemCount('medkit');
    if (!P.alive) UI.objective.textContent = '阵亡 · 观战中 · 等待本回合结束';
  }

  /* 命中标记 */
  if (hitMarkerT > 0) {
    hitMarkerT -= dt;
    UI.hitmarker.style.opacity = Math.max(0, hitMarkerT / 0.14);
  } else UI.hitmarker.style.opacity = 0;

  /* 受伤红屏 */
  UI.vignette.style.opacity = Math.min(0.9, P.hurtFlash * 0.85 + (P.hp < 35 ? 0.18 : 0));

  /* 技能条冷却 */
  const skEls = document.querySelectorAll('#skillbar .sk');
  for (let i = 0; i < skEls.length; i++) {
    const el = skEls[i];
    const cd = P.skillCd[i] || 0;
    const def = SKILL_DEF[i];
    const mask = el.querySelector('i');
    if (mask) mask.style.transform = 'scaleY(' + clamp(cd / def.cd, 0, 1) + ')';
    el.classList.toggle('ready', cd <= 0);
    el.classList.toggle('on', (i === 0 && P.sprintT > 0) || (i === 1 && P.adrenT > 0));
  }

  /* 准星 / 雷达 */
  drawCrosshair();
  radarAcc += dt;
  if (radarAcc > 0.05) { radarAcc = 0; drawRadar(); }
}

let radarAcc = 0;

function fmtTime(t) {
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}

function drawCrosshair() {
  const c = xhCtx, S = 200, cx = S / 2, cy = S / 2;
  c.clearRect(0, 0, S, S);
  if (!P.alive) return;
  const def = curDef();
  if (!def) return;
  if (def.cls === 'SR' && P.ads > 0.75) return; /* 狙击开镜时隐藏 */

  const spread = currentSpread();
  const gap = 5 + spread * 4.4 + Math.min(24, Math.abs(P.vel.x) + Math.abs(P.vel.z)) * 1.1;
  const len = 6;
  c.strokeStyle = 'rgba(235,240,245,0.92)';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(cx, cy - gap); c.lineTo(cx, cy - gap - len);
  c.moveTo(cx, cy + gap); c.lineTo(cx, cy + gap + len);
  c.moveTo(cx - gap, cy); c.lineTo(cx - gap - len, cy);
  c.moveTo(cx + gap, cy); c.lineTo(cx + gap + len, cy);
  c.stroke();
  c.fillStyle = 'rgba(235,240,245,0.85)';
  c.fillRect(cx - 1, cy - 1, 2, 2);
}

function drawRadar() {
  const c = radarCtx, S = 360, cx = S / 2, cy = S / 2;
  const range = 75;
  const k = (S / 2) / range;
  c.clearRect(0, 0, S, S);

  /* 背景网格 */
  c.strokeStyle = 'rgba(255,255,255,0.06)';
  c.lineWidth = 1;
  for (let r = range / 3; r < range; r += range / 3) {
    c.beginPath(); c.arc(cx, cy, r * k, 0, Math.PI * 2); c.stroke();
  }

  const cyaw = Math.cos(P.yaw), syaw = Math.sin(P.yaw);
  function toScreen(wx, wz) {
    const dx = wx - P.pos.x, dz = wz - P.pos.z;
    const sx = dx * cyaw - dz * syaw;
    const sy = dx * syaw + dz * cyaw;
    return [cx + sx * k, cy + sy * k];
  }
  function inRange(wx, wz, r) {
    return Math.abs(wx - P.pos.x) < r && Math.abs(wz - P.pos.z) < r;
  }

  /* 建筑 */
  c.fillStyle = 'rgba(150,170,190,0.22)';
  for (let i = 0; i < world.boxes.length; i++) {
    const b = world.boxes[i];
    const mx = (b.minX + b.maxX) / 2, mz = (b.minZ + b.maxZ) / 2;
    if (!inRange(mx, mz, range + 20)) continue;
    const w = (b.maxX - b.minX) * k, d = (b.maxZ - b.minZ) * k;
    if (w < 1.2 && d < 1.2) continue;
    const p = toScreen(mx, mz);
    c.fillRect(p[0] - w / 2, p[1] - d / 2, w, d);
  }

  /* 撤离点 */
  if ((selected.mode === 'extract' || selected.mode === 'practice') && Ext.map) {
    Ext.map.extracts.forEach(function (e) {
      const p = toScreen(e.x, e.z);
      c.strokeStyle = '#58c98a';
      c.lineWidth = 2;
      c.beginPath(); c.arc(p[0], p[1], 7, 0, Math.PI * 2); c.stroke();
      c.fillStyle = 'rgba(88,201,138,0.2)';
      c.fill();
    });
  }
  /* 爆破点 */
  if (selected.mode === 'bomb' && Bomb.map) {
    Bomb.map.sites.forEach(function (s) {
      const p = toScreen(s.x, s.z);
      const active = Bomb.site && Bomb.site.id === s.id;
      c.strokeStyle = active ? '#e6a83c' : 'rgba(230,168,60,0.45)';
      c.lineWidth = 2;
      c.strokeRect(p[0] - 8, p[1] - 8, 16, 16);
      c.fillStyle = '#e6a83c';
      c.font = 'bold 12px Consolas';
      c.fillText(s.id, p[0] - 4, p[1] + 4);
    });
  }

  /* 敌人 / 友军 */
  for (let i = 0; i < Bots.list.length; i++) {
    const b = Bots.list[i];
    if (!b.alive) continue;
    const d = dist2D(P.pos.x, P.pos.z, b.x, b.z);
    if (d > range) continue;
    if (b.team !== 0 && d > 46) continue;
    const p = toScreen(b.x, b.z);
    c.fillStyle = b.team === 1 ? '#e05a48' : (b.team === 2 ? '#b8c24a' : '#5b9fd6');
    c.beginPath(); c.arc(p[0], p[1], 3.4, 0, Math.PI * 2); c.fill();
  }

  /* 玩家 */
  c.fillStyle = '#f2e6cc';
  c.beginPath();
  c.moveTo(cx, cy - 7);
  c.lineTo(cx - 5, cy + 5);
  c.lineTo(cx + 5, cy + 5);
  c.closePath();
  c.fill();
}

/* ---------------- 主循环 ---------------- */
let specT = 0;
function spectate(dt) {
  specT += dt * 0.25;
  const cx = Bomb.planted ? Bomb.bombX : (Bomb.site ? Bomb.site.x : 0);
  const cz = Bomb.planted ? Bomb.bombZ : (Bomb.site ? Bomb.site.z : 0);
  camera.position.set(cx + Math.cos(specT) * 24, 20, cz + Math.sin(specT) * 24);
  camera.lookAt(cx, 0.5, cz);
}

function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, clock.getDelta());

  if (state === 'playing' || state === 'buying') {
    if (state === 'playing') {
      updatePlayer(dt);
      if (!P.alive && selected.mode === 'bomb') spectate(dt);
      if (selected.mode === 'extract' || selected.mode === 'practice') Ext.update(dt);
      else if (selected.mode === 'tutorial') { Ext.update(dt); Tutorial.update(); }
      else Bomb.update(dt);
    }
    Bots.update(dt, { playerAlive: P.alive });
    updateEffects(dt);
    updateHUD(dt);
  } else if (state === 'menu') {
    /* 大厅：缓慢环绕镜头 */
  } else if (state === 'cg') {
    CG.tick(dt);
  }
  if (window.Online) Online.tick(dt);
  watchMemory(dt);
  adaptPerf(dt);
  renderer.render(scene, camera);
}

/* 自适应超分：集显跑不动就自动降一档分辨率倍率，帧率富裕再升回来 */
const FSR_STEPS = ['off', 'quality', 'balanced', 'performance'];
let perfT = 0, perfN = 0, perfCool = 0, perfJump = 0;
function adaptPerf(dt) {
  if (state !== 'playing') { perfT = 0; perfN = 0; return; }
  perfCool -= dt; perfT += dt; perfN++;
  if (perfT < 3.5) return;
  const fps = perfN / perfT;
  perfT = 0; perfN = 0;
  if (perfCool > 0) return;
  const cur = Math.max(0, FSR_STEPS.indexOf(Engine3.settings.fsr));
  /* 阈值拉开：低于 36 才降、高于 108 才升，避免在 40~50 帧之间来回切档导致卡顿 */
  if (fps < 36 && cur < FSR_STEPS.length - 1) {
    setFsr(FSR_STEPS[cur + 1]);
    perfCool = 10;
    if (perfJump++ < 1) toast('帧率偏低 · 已自动切换超分「' + ({ quality: '质量', balanced: '均衡', performance: '性能' }[FSR_STEPS[cur + 1]] || '关闭') + '」', '#e0a03c');
  } else if (fps > 108 && cur > 1) {
    setFsr(FSR_STEPS[cur - 1]);
    perfCool = 16;
  }
}

/* 内存看门狗：整个游戏压在 10GB 以内，超了就自动降画质 */
let memAcc = 0, memWarned = false;
function watchMemory(dt) {
  memAcc += dt;
  if (memAcc < 3) return;
  memAcc = 0;
  const m = performance.memory;
  if (!m) return;
  const gb = m.usedJSHeapSize / 1073741824;
  window.__memGB = Math.round(gb * 100) / 100;
  if (gb > 3.2 && Engine3.settings.quality !== 'low') {
    applyRenderQuality('mid');
    if (!memWarned) { toast('内存占用偏高，已自动降一档画质（上限 10GB）', '#e0a03c'); memWarned = true; }
  }
}

/* ---------------- 窗口事件 ---------------- */
window.addEventListener('blur', function () {
  if (state === 'playing') openPause();
});
/* 开场 CG 可以空格 / Esc 跳过 */
window.addEventListener('keydown', function (e) {
  if (state !== 'cg') return;
  if (e.key === ' ' || e.key === 'Escape' || e.key === 'Enter') {
    e.preventDefault();
    CG.end();
  }
});
document.addEventListener('visibilitychange', function () {
  if (document.hidden && state === 'playing') openPause();
});
window.addEventListener('beforeunload', function () { persist(); });

/* ---------------- 启动 ---------------- */
function boot() {
  initEngine();
  installHooks();
  if (typeof Online !== 'undefined') Online.init();
  buildMenu();
  /* 大厅背景：加载一张地图作为静态展示 */
  loadMap(buildMapById(selected.map));
  Bots.init();
  state = 'menu';
  inputEnabled = false;
  /* 大厅镜头 */
  camera.position.set(0, 26, 70);
  camera.lookAt(0, 0, 0);
  P.alive = false;
  UI.loading.classList.add('hidden');

  /* 大厅缓慢旋转镜头 */
  let t = 0;
  setInterval(function () {
    if (state !== 'menu') return;
    t += 0.0016;
    const r = 78;
    camera.position.set(Math.cos(t) * r, 30, Math.sin(t) * r);
    camera.lookAt(0, 2, 0);
  }, 33);

  /* 第一次进游戏：先看一段开场 CG */
  if (!save.cgSeen) {
    setTimeout(function () { if (state === 'menu') CG.play(); }, 700);
  }

  try { if (typeof window.__onReady === 'function') window.__onReady(); } catch (e) { }
}

/* 自动化测试入口（打包自检用） */
window.__openShop = function (tab) { if (tab) Shop.tab = tab; Shop.show(); };
window.__shopTabTest = function () {
  const out = [];
  ['weapon','armor','helm','rig','med','pack','mod'].forEach(function (tab) {
    try { Shop.tab = tab; Shop.render(); out.push(tab + ':ok'); }
    catch (e) { out.push(tab + ':ERR ' + e.message); }
  });
  console.log('[shoptabs] ' + out.join(' | '));
  return out.join(' | ');
};
window.__openLoot = function (i) {
  var c = Ext.crates[i || 0];
  if (c && !c.opened) Ext.openCrate(c);
};

window.__openInv = function () { if (state === 'playing') Inv.show(); };
window.__openMeds = function () { if (state === 'playing') Meds.show(); };

window.__diag = function () {
  return {
    state: state,
    hp: Math.round(P.hp),
    alive: P.alive,
    bots: Bots.list.length,
    boxes: world.boxes.length,
    pos: [Number(P.pos.x.toFixed(1)), Number(P.pos.z.toFixed(1))],
    hasVM: !!vm,
    botShots: window.__botShots || 0,
    slots: P.slots.length,
    net: (window.Online ? (Online.status + '/' + Online.room + '/' + Online.peers.size) : 'none'),
    bomb: selected.mode === 'bomb' ? {
      phase: Bomb.phase, phaseT: Math.round(Bomb.phaseT), roundT: Math.round(Bomb.roundT),
      score: [Bomb.scoreAtk, Bomb.scoreDef], planted: Bomb.planted, over: Bomb.over
    } : null,
    aliveTeams: [Bots.aliveOf(0), Bots.aliveOf(1), Bots.aliveOf(2)],
    botInfo: Bots.list.filter(function (b) { return b.alive && b.team !== 0; }).slice(0, 6).map(function (b) {
      return {
        d: Math.round(Math.sqrt((b.x - P.pos.x) * (b.x - P.pos.x) + (b.z - P.pos.z) * (b.z - P.pos.z))),
        ag: Number(b.aggro.toFixed(2)), tg: !!b.target, cd: Number(b.fireCd.toFixed(2)),
        am: b.ammo, sk: b.skill, hold: !!b.hold
      };
    }),
    lastError: window.__lastError || null
  };
};
window.onerror = function (msg, src, line) {
  window.__lastError = msg + ' @' + line;
  return false;
};

window.__autoTest = function (mode, mapId) {
  window.__NO_PAUSE = true;
  if (window.__TEST_TUT) mode = 'tutorial';
  selected.mode = mode || 'extract';
  selected.map = mapId || 'rust';
  selected.primary = 'm4a1';
  startGame();
  setTimeout(function () {
    /* 模拟一点操作，便于截图 */
    P.yaw += 0.6;
    P.pitch = -0.05;
    if (window.__testFire) { P.trigger = true; setTimeout(function () { P.trigger = false; }, 300); }
  }, 1200);
};

if (QP && QP.get('net') === '1') {
  setTimeout(function () {
    try {
      Online.setEmail('tester@fz'); Online.connect('TEST' + (100 + Math.floor(Math.random() * 800)), function (ok) {
        console.log('[net] connect', ok, Online.status, Online.msg);
      });
      setTimeout(function () { console.log('[net] status', Online.status, Online.msg, 'peers', Online.peers.size); }, 6000);
    } catch (e) { console.log('[net] err', e.message); }
  }, 800);
}

setTimeout(boot, 30);
