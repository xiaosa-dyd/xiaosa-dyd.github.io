'use strict';
/* ============================================================
   黎明之前 —— 地图数据
   三张大型地图：锈港码头 / 黄沙哨站 / 雪线工厂
   坐标：x 东，z 南（游戏内 -z 为北），地面 y=0
   ============================================================ */

function MapBuilder(size) {
  this.size = size;
  this.blocks = [];
  this.extracts = [];
  this.sites = [];
  this.loot = [];
  this.patrol = [];
  this.rand = mulberry32(size * 977 + 13);
}
MapBuilder.prototype.box = function (x, z, w, d, h, color, kind, y, rot) {
  this.blocks.push({ x: x, z: z, w: w, d: d, h: h, color: color, kind: kind || 'wall', y: y || 0, rot: rot || 0 });
};
/* 圆柱体（油罐 / 水塔 / 石柱） */
MapBuilder.prototype.cyl = function (x, z, r, h, color, kind, y) {
  this.blocks.push({ x: x, z: z, w: r * 2, d: r * 2, h: h, color: color, kind: (kind || 'tank'), y: y || 0, rot: 0, round: true });
};
/* 沿线墙体 */
MapBuilder.prototype.wallLine = function (x1, z1, x2, z2, th, h, color, kind) {
  const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  const w = Math.abs(x2 - x1) + th, d = Math.abs(z2 - z1) + th;
  this.box(cx, cz, w, d, h, color, kind || 'wall');
};
/* 空心建筑：四面墙，可选门洞（n/s/e/w），t 墙厚 */
MapBuilder.prototype.hollow = function (x, z, w, d, h, color, doors, t) {
  t = t || 0.7;
  const doorGap = 3.6;
  const halfW = w / 2, halfD = d / 2;
  const self = this;
  function side(axis, fixed, from, to, hasDoor) {
    // axis 'x' => 墙沿 x 方向延伸，fixed 为 z
    if (!hasDoor) {
      const len = to - from, mid = (from + to) / 2;
      if (axis === 'x') self.box(mid, fixed, len, t, h, color, 'building');
      else self.box(fixed, mid, t, len, h, color, 'building');
      return;
    }
    const len = to - from;
    if (len <= doorGap + 0.5) return;
    const seg = (len - doorGap) / 2;
    const a = from + seg / 2, b = to - seg / 2;
    if (axis === 'x') {
      self.box(a, fixed, seg, t, h, color, 'building');
      self.box(b, fixed, seg, t, h, color, 'building');
    } else {
      self.box(fixed, a, t, seg, h, color, 'building');
      self.box(fixed, b, t, seg, h, color, 'building');
    }
  }
  doors = doors || {};
  side('x', z - halfD, x - halfW, x + halfW, !!doors.n);
  side('x', z + halfD, x - halfW, x + halfW, !!doors.s);
  side('z', x - halfW, z - halfD, z + halfD, !!doors.w);
  side('z', x + halfW, z - halfD, z + halfD, !!doors.e);

  this.buildings = this.buildings || [];
  this.buildings.push({ x: x, z: z, w: w, d: d, h: h, color: color });

  /* 屋顶：比墙体外扩一圈，带厚度和压边，屋里不再「露天」 */
  const roofC = new THREE.Color(color).multiplyScalar(0.92).getHex();
  this.box(x, z, w + 1.1, d + 1.1, 0.45, roofC, 'concrete', h);
  this.box(x, z, w + 1.5, d + 1.5, 0.16, 0x2d3236, 'metal', h + 0.45);
  /* 屋顶设备：空调外机 / 排风口 */
  const nAC = Math.max(1, Math.round(w * d / 90));
  for (let i = 0; i < nAC; i++) {
    const ax = x + (this.rand() - 0.5) * (w - 4);
    const az = z + (this.rand() - 0.5) * (d - 4);
    this.box(ax, az, 1.5, 1.1, 0.8, 0x6a7278, 'metal', h + 0.61);
  }
};
MapBuilder.prototype.container = function (x, z, rot, color, stack) {
  const w = rot ? 2.5 : 6.0, d = rot ? 6.0 : 2.5;
  this.box(x, z, w, d, 3.0, color, 'container');
  if (stack) this.box(x, z, w, d, 3.0, color, 'container', 3.0);
};
MapBuilder.prototype.truck = function (x, z, rot, color) {
  const w = rot ? 2.6 : 9.0, d = rot ? 9.0 : 2.6;
  this.box(x, z, w, d, 1.4, color, 'metal');
  this.box(x, z, w * (rot ? 1 : 0.99), d * (rot ? 0.99 : 1), 1.2, 0x22262a, 'metal', 1.4);
  this.box(x + (rot ? 0 : (w / 2 - 1.6)), z + (rot ? (d / 2 - 1.6) : 0), 2.2, 2.2, 2.0, 0x2c3033, 'metal', 1.4);
};

/* ============================================================
   地图一：锈港码头
   ============================================================ */
function buildMapRust() {
  const B = new MapBuilder(220);
  const R = B.rand;
  const C = {
    asphalt: 0x33383d, concrete: 0x4a4f53, rust: 0x7a4a2c, blue: 0x2f4a63,
    green: 0x3c5a3a, orange: 0x7a5320, gray: 0x565c60, dark: 0x272b2f,
    metal: 0x5e6469, wood: 0x5c452c
  };
  const contColors = [C.rust, C.blue, C.green, C.orange, C.gray, 0x6a3a3a];

  /* 边界围栏 */
  B.wallLine(-108, -108, 108, -108, 1.0, 5.5, 0x5c646c, 'concrete');
  B.wallLine(-108, -108, -108, 108, 1.0, 5.5, 0x5c646c, 'concrete');
  B.wallLine(-108, 108, 108, 108, 1.0, 5.5, 0x5c646c, 'concrete');
  B.wallLine(93, -108, 93, -20, 1.2, 1.3, 0x5a6065, 'wall');
  B.wallLine(93, 20, 93, 108, 1.2, 1.3, 0x5a6065, 'wall');

  /* 集装箱堆场（x -100..-4, z -92..10），留出中央广场 */
  let ci = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const x = -96 + c * 13.4, z = -90 + r * 13.8;
      if (Math.abs(x + 55) < 11 && Math.abs(z + 35) < 11) continue; // 广场空位
      const v = R();
      if (v < 0.66) {
        const rot = R() < 0.45 ? 1 : 0;
        const col = contColors[(ci++) % contColors.length];
        B.container(x, z, rot, col, R() < 0.42);
      } else if (v < 0.80) {
        for (let k = 0; k < 3; k++) B.box(x + rnd(-2, 2), z + rnd(-2, 2), 1.5, 1.5, 1.35, C.wood, 'crate');
      }
    }
  }
  /* 广场中央的掩体 */
  B.box(-55, -35, 1.6, 6, 1.55, C.concrete, 'wall');
  B.box(-58, -28, 4, 1.6, 1.55, C.concrete, 'wall');
  B.box(-49, -43, 2.2, 2.2, 1.7, C.wood, 'crate');

  /* 三座仓库 */
  B.hollow(-30, 62, 34, 22, 9.0, 0x4d5257, { s: true, n: true });
  B.hollow(68, -46, 32, 26, 9.5, 0x474d52, { w: true, s: true });
  B.hollow(-24, 44, 22, 16, 8.0, 0x51565a, { e: true });

  /* 仓库内货架与箱子 */
  for (let i = 0; i < 6; i++) {
    B.box(-42 + i * 5.5, 55, 1.2, 12, 3.0, C.metal, 'metal');
  }
  for (let i = 0; i < 4; i++) {
    B.box(58, -55 + i * 8, 14, 1.4, 2.6, C.metal, 'metal');
  }
  B.box(62, -36, 6, 5, 1.5, C.wood, 'crate');
  B.box(-30, 70, 5, 4, 1.45, C.wood, 'crate');

  /* 车间（含机器） */
  B.hollow(26, 2, 24, 16, 7.5, 0x4a4f54, { s: true, w: true });
  B.box(22, 0, 5, 2.4, 2.0, 0x3f4448, 'metal');
  B.box(31, 5, 3, 3, 2.2, 0x3f4448, 'metal');
  B.box(26, -3, 6, 1.2, 1.2, C.rail || 0x555, 'metal');

  /* 龙门吊两座 */
  [(-46), (2)].forEach(function (gx) {
    const gz = 26;
    B.box(gx - 9, gz - 8, 1.6, 1.6, 10, 0x8a5a24, 'metal');
    B.box(gx + 9, gz - 8, 1.6, 1.6, 10, 0x8a5a24, 'metal');
    B.box(gx - 9, gz + 8, 1.6, 1.6, 10, 0x8a5a24, 'metal');
    B.box(gx + 9, gz + 8, 1.6, 1.6, 10, 0x8a5a24, 'metal');
    B.box(gx, gz - 8, 20, 1.4, 1.4, 0x8a5a24, 'metal', 10);
    B.box(gx, gz + 8, 20, 1.4, 1.4, 0x8a5a24, 'metal', 10);
    B.box(gx, gz, 2.0, 18, 1.4, 0x8a5a24, 'metal', 10);
  });

  /* 卡车 / 油桶 / 散货 */
  B.truck(42, 40, 0, 0x8f9398);
  B.truck(46, -12, 1, 0x7d8286);
  B.truck(-8, 84, 0, 0x8a8f93);
  for (let i = 0; i < 22; i++) {
    const x = rnd(-100, 88), z = rnd(-100, 100);
    if (i < 12) B.cyl(x, z, 0.8, 1.2, [0x7a3a20, 0x3a5a6a][i % 2], 'barrel');
    else B.box(x, z, 1.2, 1.2, 0.9, C.wood, 'crate');
  }

  /* 塔吊、路灯杆 */
  for (let i = 0; i < 6; i++) {
    B.box(-80 + i * 34, 96, 0.6, 0.6, 8, 0x4a4f54, 'metal');
  }

  B.extracts = [
    { x: -18, z: -100, r: 8, label: '北岸吊机' },
    { x: 84, z: 92, r: 8, label: '南门岗哨' },
    { x: -88, z: 86, r: 10, label: '通往工厂的路' }
  ];
  B.sites = [
    { id: 'A', x: -55, z: -35, r: 8, label: '集装箱广场' },
    { id: 'B', x: 26, z: 20, r: 9, label: '维修车间' }
  ];
  B.loot = [
    { x: -30, z: 62, t: 3 }, { x: -38, z: 66, t: 3 }, { x: -22, z: 58, t: 2 },
    { x: 68, z: -46, t: 3 }, { x: 62, z: -52, t: 2 }, { x: 74, z: -40, t: 2 },
    { x: -24, z: 44, t: 2 }, { x: 26, z: 2, t: 3 }, { x: 32, z: -4, t: 2 },
    { x: -55, z: -35, t: 3 }, { x: 40, z: 40, t: 2 }, { x: -75, z: -60, t: 2 },
    { x: 10, z: 70, t: 1 }, { x: -95, z: 20, t: 1 }, { x: 60, z: 30, t: 1 },
    { x: -8, z: -20, t: 1 }, { x: 78, z: 78, t: 1 }, { x: -60, z: 90, t: 1 }
  ];
  for (let x = -100; x <= 90; x += 20) for (let z = -100; z <= 100; z += 20) B.patrol.push({ x: x, z: z });

  return {
    id: 'rust', name: '西特工程场', sub: 'SITE WORKS', size: 220,
    desc: '西特工程公司的施工场地：吊车、集装箱与半成品厂房。撤离点「通往工厂的路」在场地西侧，站定 9 秒即可撤离。',
    colors: { sky: 0x5c7484, fog: 0x6d8493, ground: 0x565e64, fogFar: 300, sun: 0xffdfae },
    water: { x: 93, level: -1.2 },
    blocks: B.blocks, buildings: B.buildings || [], extracts: B.extracts, sites: B.sites, loot: B.loot, patrol: B.patrol,
    spawn: { x: -20, z: 84, yaw: Math.PI },
    spawnBomb: { atk: { x: -20, z: 92, yaw: Math.PI }, def: { x: -55, z: -70, yaw: 0 } }
  };
}

/* ============================================================
   地图二：黄沙哨站
   ============================================================ */
function buildMapDune() {
  const B = new MapBuilder(240);
  const R = B.rand;
  const C = { sand: 0x8a7350, wall: 0x9c8459, dark: 0x6b5837, metal: 0x6d6a5c, wood: 0x7a5c38, rock: 0x8b7f68 };

  /* 外围石山与围栏 */
  B.wallLine(-118, -118, 118, -118, 1.0, 6, C.rock, 'rock');
  B.wallLine(-118, -118, -118, 118, 1.0, 6, C.rock, 'rock');
  B.wallLine(-118, 118, 118, 118, 1.0, 6, C.rock, 'rock');
  B.wallLine(118, -118, 118, 118, 1.0, 6, C.rock, 'rock');

  /* 村落：土黄色房屋群 */
  const houses = [
    [-62, -78, 18, 14, 1], [-30, -92, 16, 12, 0], [8, -84, 20, 14, 1],
    [46, -96, 14, 14, 0], [78, -64, 18, 16, 1], [-86, -40, 16, 18, 0],
    [-40, -46, 20, 16, 1], [4, -44, 14, 12, 0], [46, -50, 18, 14, 1],
    [-62, 6, 18, 16, 0], [-16, 4, 16, 14, 1], [58, 6, 20, 16, 0],
    [-84, 52, 16, 14, 1], [-38, 60, 20, 18, 0], [8, 62, 16, 14, 1],
    [50, 60, 18, 16, 0], [-14, 96, 20, 12, 1], [72, 96, 16, 12, 0]
  ];
  houses.forEach(function (h, i) {
    const hh = 4.6 + R() * 2.6;
    B.hollow(h[0], h[1], h[2], h[3], hh, i % 3 === 0 ? 0xa08a60 : C.wall,
      [i % 2 ? 's' : 'n', 'e', 'w'], 0.8);
  });

  /* 集市广场（A 点）周边摊位 */
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    const x = 15 + Math.cos(a) * 13, z = 26 + Math.sin(a) * 13;
    B.box(x, z, 3.4, 1.2, 1.0, C.wood, 'crate', 0, a);
    B.box(x, z, 3.6, 1.6, 0.2, 0x6b3a2a, 'wood', 2.0, a);
    B.box(x - Math.cos(a) * 1.4, z - Math.sin(a) * 1.4, 0.3, 0.3, 2.0, C.wood, 'wood');
    B.box(x + Math.cos(a) * 1.4, z + Math.sin(a) * 1.4, 0.3, 0.3, 2.0, C.wood, 'wood');
  }
  B.box(15, 26, 2.4, 2.4, 1.2, C.wood, 'crate');

  /* 沙袋掩体 / HESCO */
  const bags = [
    [-95, 0], [-95, -6], [-95, 6], [30, -20], [36, -20], [42, -20],
    [-6, 34], [-16, 34], [0, 76], [6, 76], [-58, 34], [-64, 34],
    [70, -20], [76, -20], [86, 30], [92, 30], [-30, 78], [-24, 78],
    [20, -68], [14, -68], [-70, -20], [-76, -20]
  ];
  bags.forEach(function (b, i) {
    B.box(b[0], b[1], i % 2 ? 5.6 : 5.6, 1.3, 1.85, 0x6f6244, 'sandbag', 0, i % 2 ? Math.PI / 2 : 0);
  });

  /* 油罐区（B 点） */
  [[-62, -26, 4.4, 7], [-50, -32, 4.4, 7], [-62, -40, 4.4, 7]].forEach(function (t) {
    B.cyl(t[0], t[1], t[2], t[3], 0x6a6455, 'tank');
  });
  B.wallLine(-70, -46, -44, -46, 1.3, 1.8, 0x6f6244, 'sandbag');
  B.wallLine(-70, -20, -44, -20, 1.3, 1.8, 0x6f6244, 'sandbag');

  /* 雷达站（北侧高地） */
  B.box(-60, -76, 22, 18, 0.7, 0x7a6f55, 'concrete');
  B.box(-60, -76, 6, 6, 3.2, C.metal, 'metal', 0.7);
  B.cyl(-60, -76, 3.4, 0.5, 0x8f8b7a, 'metal', 3.9);
  B.box(-60, -76, 0.4, 7, 0.4, 0x8f8b7a, 'metal', 4.4, Math.PI / 4);
  B.wallLine(-70, -58, -50, -58, 1.3, 1.8, 0x6f6244, 'sandbag');

  /* 瞭望塔 */
  [[-92, 30], [92, -92]].forEach(function (p) {
    for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) {
      B.box(p[0] + i * 2.4, p[1] + j * 2.4, 0.6, 0.6, 7, C.wood, 'wood');
    }
    B.box(p[0], p[1], 6.4, 6.4, 0.5, C.wood, 'wood', 7);
    B.box(p[0], p[1], 6.6, 0.4, 0.9, C.wood, 'wood', 7.5);
  });

  /* 水塔 */
  B.cyl(84, 62, 4.2, 8, 0x7d7a68, 'tank');
  B.cyl(84, 62, 3.2, 0.6, 0x8d8a78, 'metal', 8.6);

  /* 废弃车辆 */
  for (let i = 0; i < 10; i++) {
    const x = rnd(-105, 105), z = rnd(-105, 105);
    B.box(x, z, 2.2, 5.0, 1.5, pick([0x6a5a48, 0x5a5a52, 0x6a4a3a]), 'metal', 0, R() * Math.PI);
  }

  /* 岩群 */
  for (let i = 0; i < 26; i++) {
    const x = rnd(-112, 112), z = rnd(-112, 112);
    if (Math.abs(x) < 60 && Math.abs(z) < 50) continue;
    const s = rnd(1.6, 4.2);
    B.box(x, z, s, s * rnd(0.7, 1.3), s * rnd(0.6, 1.4), C.rock, 'rock', 0, R() * Math.PI);
  }

  B.extracts = [
    { x: 0, z: 112, r: 9, label: '厂区南门' },
    { x: -104, z: 62, r: 9, label: '废料堆场' },
    { x: 84, z: -100, r: 9, label: '东侧输送带' }
  ];
  B.sites = [
    { id: 'A', x: 15, z: 26, r: 10, label: '核心区 · 装配车间' },
    { id: 'B', x: -58, z: -32, r: 9, label: '油罐区' }
  ];
  B.loot = [
    { x: 15, z: 26, t: 3 }, { x: -58, z: -32, t: 3 }, { x: -60, z: -76, t: 3 },
    { x: -62, z: -78, t: 2 }, { x: -30, z: -92, t: 2 }, { x: 8, z: -84, t: 2 },
    { x: 78, z: -64, t: 2 }, { x: -40, z: -46, t: 2 }, { x: 46, z: -50, t: 2 },
    { x: -16, z: 4, t: 2 }, { x: 58, z: 6, t: 2 }, { x: -38, z: 60, t: 2 },
    { x: 50, z: 60, t: 2 }, { x: -14, z: 96, t: 1 }, { x: 84, z: 62, t: 1 },
    { x: -84, z: 52, t: 1 }, { x: -92, z: 30, t: 1 }, { x: 92, z: -92, t: 1 },
    { x: 30, z: 86, t: 1 }, { x: -80, z: -90, t: 1 }
  ];
  for (let x = -110; x <= 110; x += 22) for (let z = -110; z <= 110; z += 22) B.patrol.push({ x: x, z: z });

  return {
    id: 'dune', name: '工厂', sub: 'THE FACTORY', size: 250,
    desc: '大型综合厂区：核心区、油罐区、雷达站与村落层层相连。进图需战备值 ≥ 50000，产出同样最高。',
    colors: { sky: 0xcbb287, fog: 0xd6c19a, ground: 0xb09a70, fogFar: 360, sun: 0xfff0cc },
    blocks: B.blocks, buildings: B.buildings || [], extracts: B.extracts, sites: B.sites, loot: B.loot, patrol: B.patrol,
    spawn: { x: 0, z: 104, yaw: Math.PI },
    spawnBomb: { atk: { x: 4, z: 92, yaw: Math.PI }, def: { x: -58, z: -60, yaw: 0 } }
  };
}

/* ============================================================
   地图三：雪线工厂
   ============================================================ */
function buildMapSnow() {
  const B = new MapBuilder(240);
  const R = B.rand;
  const C = { snow: 0xdfe6ee, wall: 0x8b959e, dark: 0x5c656d, metal: 0x6f777e, brick: 0x7d6a5c, tank: 0x9aa4ac };

  /* 边界 */
  B.wallLine(-118, -118, 118, -118, 1.0, 5, C.wall, 'wall');
  B.wallLine(-118, -118, -118, 118, 1.0, 5, C.wall, 'wall');
  B.wallLine(-118, 118, 118, 118, 1.0, 5, C.wall, 'wall');
  B.wallLine(118, -118, 118, 118, 1.0, 5, C.wall, 'wall');

  /* 主车间（A 点）60x40 */
  B.hollow(-25, -30, 60, 40, 9, 0x6b7278, { n: true, s: true, e: true, w: true }, 1.0);
  /* 内部立柱 */
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    B.box(-45 + i * 20, -42 + j * 24, 1.6, 1.6, 9, 0x585f66, 'metal');
  }
  /* 生产线机械 */
  [[-45, -20, 12, 2.6, 2.4], [-25, -26, 18, 2.2, 2.0], [-5, -18, 10, 3.0, 2.6], [5, -38, 8, 2.4, 2.2]].forEach(function (m) {
    B.box(m[0], m[1], m[2], m[3], m[4], 0x4f565c, 'metal');
  });
  /* 半高隔断 */
  B.wallLine(-55, -30, -55, -10, 0.8, 4.5, 0x767e85, 'metal');
  B.wallLine(-55, 10, -5, 10, 0.8, 4.5, 0x767e85, 'metal');

  /* 储罐区（B 点） */
  [[52, -62, 5.2, 12], [66, -62, 5.2, 12], [52, -44, 5.2, 12], [66, -44, 5.2, 12]].forEach(function (t) {
    B.cyl(t[0], t[1], t[2], t[3], C.tank, 'tank');
  });
  B.wallLine(42, -74, 78, -74, 1.0, 1.2, 0x8b959e, 'wall');
  B.wallLine(42, -32, 78, -32, 1.0, 1.2, 0x8b959e, 'wall');
  /* 管廊 */
  for (let i = 0; i < 5; i++) B.cyl(44 + i * 8.6, -30 + (i % 2) * 2, 0.5, 1.0, 0x8a9299, 'barrel');

  /* 办公楼 */
  B.hollow(66, 48, 28, 18, 8.5, 0x7d848a, { w: true, n: true }, 0.8);
  for (let i = 0; i < 3; i++) B.box(56 + i * 9, 48, 0.6, 14, 6.5, 0x6d747a, 'wall');

  /* 冷却塔 */
  B.cyl(-72, 62, 10, 16, 0x9aa4ac, 'tank');
  B.cyl(-72, 62, 8.6, 1.0, 0x8a949c, 'metal', 16);
  B.cyl(-30, 80, 8, 12, 0x9aa4ac, 'tank');

  /* 装卸区 */
  B.box(-80, -80, 16, 4.6, 1.0, 0x8b959e, 'concrete');
  B.box(-95, -70, 2.6, 2.6, 3.0, C.brick, 'crate');
  for (let i = 0; i < 14; i++) {
    B.box(rnd(-105, 105), rnd(-105, 105), 1.4, 1.4, 1.0, 0x9aa2a8, 'crate');
  }
  B.truck(30, 74, 0, 0x8a949c);
  B.truck(34, 24, 0, 0x7a848c);
  B.truck(8, -76, 1, 0x8a949c);

  /* 管道与栏杆 */
  for (let i = 0; i < 6; i++) {
    B.box(-100 + i * 34, 20, 30, 1.2, 0.9, 0x6f777e, 'metal', 0);
  }
  /* 雪堆 */
  for (let i = 0; i < 18; i++) {
    const x = rnd(-112, 112), z = rnd(-112, 112);
    B.box(x, z, rnd(2, 5), rnd(2, 5), rnd(0.6, 1.2), 0xeef4fa, 'crate');
  }
  /* 木头箱堆 */
  for (let i = 0; i < 10; i++) {
    const x = rnd(-108, 108), z = rnd(-108, 108);
    B.box(x, z, 1.6, 1.6, 1.45, 0x7d6a52, 'crate');
    if (R() < 0.5) B.box(x, z, 1.6, 1.6, 1.45, 0x7d6a52, 'crate', 1.45);
  }

  B.extracts = [
    { x: 110, z: 4, r: 9, label: '冻港铁门' },
    { x: -108, z: -40, r: 9, label: '铁路月台' },
    { x: -4, z: 108, r: 9, label: '锅炉房' }
  ];
  B.sites = [
    { id: 'A', x: -25, z: -30, r: 9, label: '主车间' },
    { id: 'B', x: 59, z: -53, r: 9, label: '储罐区' }
  ];
  B.loot = [
    { x: -25, z: -30, t: 3 }, { x: -45, z: -18, t: 3 }, { x: 59, z: -53, t: 3 },
    { x: 52, z: -62, t: 2 }, { x: 66, z: -44, t: 2 }, { x: 66, z: 48, t: 3 },
    { x: 74, z: 52, t: 2 }, { x: -72, z: 62, t: 2 }, { x: -30, z: 80, t: 2 },
    { x: -80, z: -80, t: 2 }, { x: 30, z: 74, t: 1 }, { x: 8, z: -76, t: 1 },
    { x: 100, z: 40, t: 1 }, { x: -100, z: -10, t: 1 }, { x: 40, z: 90, t: 1 },
    { x: -60, z: -95, t: 1 }, { x: 20, z: 10, t: 1 }, { x: -8, z: 40, t: 1 }
  ];
  for (let x = -110; x <= 110; x += 22) for (let z = -110; z <= 110; z += 22) B.patrol.push({ x: x, z: z });

  return {
    id: 'snow', name: '北岭冻港', sub: 'NORTH RIDGE', size: 240,
    desc: '暴雪封锁的冻港货站：厂房、储罐与管廊之间爆发近距离血战，能见度极低。',
    colors: { sky: 0xc3d2e0, fog: 0xd5dfe8, ground: 0xe6ecf2, fogFar: 340, sun: 0xe6f0ff },
    blocks: B.blocks, buildings: B.buildings || [], extracts: B.extracts, sites: B.sites, loot: B.loot, patrol: B.patrol,
    spawn: { x: 0, z: 96, yaw: Math.PI },
    spawnBomb: { atk: { x: 0, z: 92, yaw: Math.PI }, def: { x: -90, z: -95, yaw: 0 } }
  };
}

const MAP_BUILDERS = { rust: buildMapRust, dune: buildMapDune, snow: buildMapSnow };
const MAP_LIST = [
  { id: 'rust', name: '西特工程场', sub: 'SITE WORKS', size: '220×220', tag: '近距离 · 工地', color: '#8a5a2c', need: 0 },
  { id: 'dune', name: '工厂', sub: 'THE FACTORY', size: '250×250', tag: '核心区 · 战备 5 万', color: '#a8823f', need: 50000 },
  { id: 'snow', name: '北岭冻港', sub: 'NORTH RIDGE', size: '240×240', tag: '综合 · 冻港', color: '#7f95a8', need: 0 }
];
function buildMapById(id) { return (MAP_BUILDERS[id] || buildMapRust)(); }
