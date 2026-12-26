'use strict';
/* ============================================================
   黎明之下 —— 地图数据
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
  const B = new MapBuilder(300);
  const R = B.rand;
  const C = {
    asphalt: 0x33383d, concrete: 0x4a4f53, rust: 0x7a4a2c, blue: 0x2f4a63,
    green: 0x3c5a3a, orange: 0x7a5320, gray: 0x565c60, dark: 0x272b2f,
    metal: 0x5e6469, wood: 0x5c452c
  };
  const contColors = [C.rust, C.blue, C.green, C.orange, C.gray, 0x6a3a3a];

  /* 边界围栏（300×300） */
  B.wallLine(-148, -148, 148, -148, 1.0, 5.5, 0x5c646c, 'concrete');
  B.wallLine(-148, -148, -148, 148, 1.0, 5.5, 0x5c646c, 'concrete');
  B.wallLine(-148, 148, 148, 148, 1.0, 5.5, 0x5c646c, 'concrete');
  B.wallLine(148, -148, 148, 148, 1.0, 5.5, 0x5c646c, 'concrete');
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

  /* ===== 外围扩建区（地图扩到 300×300）：新堆场、备件仓、环形掩体 ===== */
  for (let i = 0; i < 74; i++) {
    const a = R() * Math.PI * 2, rad = 112 + R() * 34;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (Math.abs(x) > 143 || Math.abs(z) > 143) continue;
    if (R() < 0.62) {
      B.container(x, z, R() < 0.5 ? 1 : 0, contColors[(ci++) % contColors.length], R() < 0.38);
    } else {
      for (let k = 0; k < 2; k++) B.box(x + rnd(-2, 2), z + rnd(-2, 2), 1.5, 1.5, 1.35, C.wood, 'crate');
    }
  }
  /* 外围两座仓房 */
  B.hollow(-116, -118, 30, 20, 8.0, 0x4d5257, { e: true, s: true });
  B.hollow(118, 108, 26, 22, 8.5, 0x474d52, { w: true, n: true });
  for (let i = 0; i < 5; i++) B.box(-126 + i * 5.2, -118, 1.3, 14, 2.8, C.metal, 'metal');
  /* 外围高杆灯 */
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    B.box(Math.cos(a) * 132, Math.sin(a) * 132, 0.7, 0.7, 9.5, 0x4a4f54, 'metal');
  }
  /* 内圈环形矮掩体 */
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    B.box(Math.cos(a) * 104, Math.sin(a) * 104, 4.2, 1.2, 1.5, C.concrete, 'wall', 0, a);
  }
  /* 外围卡车与油罐 */
  B.truck(-96, 122, 0, 0x8a8f93);
  B.truck(126, -96, 1, 0x7d8286);
  for (let i = 0; i < 10; i++) {
    const a = R() * Math.PI * 2, rad = 118 + R() * 22;
    B.cyl(Math.cos(a) * rad, Math.sin(a) * rad, 0.9, 1.3, [0x7a3a20, 0x3a5a6a][i % 2], 'barrel');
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
    { x: -8, z: -20, t: 1 }, { x: 78, z: 78, t: 1 }, { x: -60, z: 90, t: 1 },
    { x: -116, z: -118, t: 3 }, { x: 118, z: 108, t: 3 }, { x: -128, z: 42, t: 2 },
    { x: 130, z: -52, t: 2 }, { x: -74, z: 128, t: 2 }, { x: 92, z: -126, t: 2 },
    { x: 132, z: 132, t: 1 }, { x: -134, z: -70, t: 1 }
  ];
  for (let x = -140; x <= 140; x += 20) for (let z = -140; z <= 140; z += 20) B.patrol.push({ x: x, z: z });

  return {
    id: 'rust', name: '西特工程场', sub: 'SITE WORKS', size: 300,
    desc: '西特工程公司的施工场地：吊车、集装箱与半成品厂房，外围还有整片新堆场。撤离点「通往工厂的路」在场地西侧，站定 9 秒即可撤离。',
    colors: { sky: 0x5c7484, fog: 0x6d8493, ground: 0x565e64, fogFar: 400, sun: 0xffdfae },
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
  const B = new MapBuilder(340);
  const R = B.rand;
  const C = { sand: 0x8a7350, wall: 0x9c8459, dark: 0x6b5837, metal: 0x6d6a5c, wood: 0x7a5c38, rock: 0x8b7f68 };

  /* 外围石山与围栏（340×340） */
  B.wallLine(-168, -168, 168, -168, 1.0, 6, C.rock, 'rock');
  B.wallLine(-168, -168, -168, 168, 1.0, 6, C.rock, 'rock');
  B.wallLine(-168, 168, 168, 168, 1.0, 6, C.rock, 'rock');
  B.wallLine(168, -168, 168, 168, 1.0, 6, C.rock, 'rock');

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

  /* ===== 外围扩建区（地图扩到 340×340）：外围村落 + 沙丘 + 哨卡 ===== */
  const outerHouses = [
    [-140, -128, 20, 16], [-96, -150, 18, 14], [-40, -146, 22, 16],
    [24, -152, 18, 18], [86, -144, 20, 16], [140, -104, 18, 20],
    [148, -40, 20, 16], [150, 30, 18, 18], [138, 96, 22, 16],
    [92, 140, 18, 18], [30, 148, 20, 14], [-34, 150, 18, 16],
    [-96, 138, 20, 18], [-146, 96, 18, 16], [-152, 24, 20, 18], [-146, -44, 18, 16]
  ];
  outerHouses.forEach(function (h, i) {
    const hh = 4.8 + R() * 2.4;
    B.hollow(h[0], h[1], h[2], h[3], hh, i % 2 ? 0xa08a60 : C.wall, [i % 2 ? 's' : 'n', 'e'], 0.8);
  });
  /* 沙丘与碎石带，填充外围空白 */
  for (let i = 0; i < 40; i++) {
    const a = R() * Math.PI * 2, rad = 126 + R() * 34;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (Math.abs(x) > 162 || Math.abs(z) > 162) continue;
    if (R() < 0.55) {
      const s = rnd(2.4, 5.5);
      B.box(x, z, s, s * rnd(0.8, 1.4), s * rnd(0.4, 0.9), C.rock, 'rock', 0, R() * Math.PI);
    } else {
      const s = rnd(4, 8);
      B.box(x, z, s, s, rnd(0.5, 1.1), 0xb59c74, 'rock', 0, R() * Math.PI);
    }
  }
  /* 外圈沙袋工事与瞭望 */
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    B.box(Math.cos(a) * 120, Math.sin(a) * 120, 6.5, 1.4, 1.9, 0x6f6244, 'sandbag', 0, a + Math.PI / 2);
  }
  [[-138, -60], [136, 60]].forEach(function (p) {
    for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) {
      B.box(p[0] + i * 2.6, p[1] + j * 2.6, 0.6, 0.6, 7.5, C.wood, 'wood');
    }
    B.box(p[0], p[1], 6.8, 6.8, 0.5, C.wood, 'wood', 7.5, 0);
  });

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
    { x: 30, z: 86, t: 1 }, { x: -80, z: -90, t: 1 },
    { x: -140, z: -128, t: 3 }, { x: 140, z: -104, t: 3 }, { x: 138, z: 96, t: 2 },
    { x: -146, z: 96, t: 2 }, { x: 30, z: 148, t: 2 }, { x: -40, z: -146, t: 2 },
    { x: 150, z: 30, t: 1 }, { x: -152, z: 24, t: 1 }
  ];
  for (let x = -160; x <= 160; x += 22) for (let z = -160; z <= 160; z += 22) B.patrol.push({ x: x, z: z });

  return {
    id: 'dune', name: '工厂', sub: 'THE FACTORY', size: 340,
    desc: '超大型综合厂区：核心区、油罐区、雷达站与外围村落层层相连。进图需战备值 ≥ 50000，产出同样最高。',
    colors: { sky: 0xcbb287, fog: 0xd6c19a, ground: 0xb09a70, fogFar: 470, sun: 0xfff0cc },
    blocks: B.blocks, buildings: B.buildings || [], extracts: B.extracts, sites: B.sites, loot: B.loot, patrol: B.patrol,
    spawn: { x: 0, z: 104, yaw: Math.PI },
    spawnBomb: { atk: { x: 4, z: 92, yaw: Math.PI }, def: { x: -58, z: -60, yaw: 0 } }
  };
}

/* ============================================================
   地图三：雪线工厂
   ============================================================ */
function buildMapSnow() {
  const B = new MapBuilder(320);
  const R = B.rand;
  const C = { snow: 0xdfe6ee, wall: 0x8b959e, dark: 0x5c656d, metal: 0x6f777e, brick: 0x7d6a5c, tank: 0x9aa4ac };

  /* 边界（320×320） */
  B.wallLine(-158, -158, 158, -158, 1.0, 5, C.wall, 'wall');
  B.wallLine(-158, -158, -158, 158, 1.0, 5, C.wall, 'wall');
  B.wallLine(-158, 158, 158, 158, 1.0, 5, C.wall, 'wall');
  B.wallLine(158, -158, 158, 158, 1.0, 5, C.wall, 'wall');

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

  /* ===== 外围扩建区（地图扩到 320×320）：外围货棚、集装箱行、雪堤 ===== */
  B.hollow(-132, -126, 34, 22, 9, 0x6b7278, { e: true, s: true }, 1.0);
  B.hollow(132, 118, 30, 24, 9.5, 0x717879, { w: true, n: true }, 1.0);
  B.hollow(-138, 96, 26, 20, 8, 0x6f767b, { n: true }, 0.9);
  for (let i = 0; i < 26; i++) {
    const a = R() * Math.PI * 2, rad = 124 + R() * 28;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (Math.abs(x) > 152 || Math.abs(z) > 152) continue;
    if (R() < 0.55) B.container(x, z, R() < 0.5 ? 1 : 0, pick([0x2f4a63, 0x3c5a3a, 0x7a4a2c, 0x565c60]), R() < 0.3);
    else B.box(x, z, rnd(1.8, 3.2), rnd(1.8, 3.2), rnd(0.8, 1.5), 0x9aa2a8, 'crate');
  }
  /* 雪堤与铁轨 */
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    B.box(Math.cos(a) * 112, Math.sin(a) * 112, rnd(5, 9), rnd(2, 3), rnd(0.8, 1.4), 0xeef4fa, 'crate', 0, a);
  }
  for (let i = 0; i < 3; i++) B.wallLine(-150, -100 + i * 60, 150, -100 + i * 60, 0.5, 0.25, 0x5c656d, 'metal');
  /* 外围管廊与塔架 */
  for (let i = 0; i < 7; i++) B.box(-140 + i * 46, -140, 0.8, 0.8, 7, 0x6f777e, 'metal');

  B.extracts = [
    { x: 110, z: 4, r: 9, label: '冻港铁门' },
    { x: -108, z: -40, r: 9, label: '铁路月台' },
    { x: -4, z: 108, r: 9, label: '锅炉房' },
    { x: 132, z: 118, r: 10, label: '北岸货棚' }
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
    { x: -60, z: -95, t: 1 }, { x: 20, z: 10, t: 1 }, { x: -8, z: 40, t: 1 },
    { x: -132, z: -126, t: 3 }, { x: 132, z: 118, t: 3 }, { x: -138, z: 96, t: 2 },
    { x: 128, z: -96, t: 2 }, { x: -120, z: 30, t: 2 }, { x: 60, z: 140, t: 1 }
  ];
  for (let x = -150; x <= 150; x += 22) for (let z = -150; z <= 150; z += 22) B.patrol.push({ x: x, z: z });

  return {
    id: 'snow', name: '北岭冻港', sub: 'NORTH RIDGE', size: 320,
    desc: '暴雪封锁的冻港货站：厂房、储罐与管廊之间爆发近距离血战，外围货棚区层叠纵深，能见度极低。',
    colors: { sky: 0xc3d2e0, fog: 0xd5dfe8, ground: 0xe6ecf2, fogFar: 430, sun: 0xe6f0ff },
    blocks: B.blocks, buildings: B.buildings || [], extracts: B.extracts, sites: B.sites, loot: B.loot, patrol: B.patrol,
    spawn: { x: 0, z: 96, yaw: Math.PI },
    spawnBomb: { atk: { x: 0, z: 92, yaw: Math.PI }, def: { x: -90, z: -95, yaw: 0 } }
  };
}

/* ============================================================
   地图五：港湾仓库 —— 拆弹爆破专用图（A/B 双点，300×300）
   攻方南侧码头区进场，守方北侧货棚出生，两条主路 + 中门
   ============================================================ */
function buildMapBomb() {
  const B = new MapBuilder(300);
  const R = B.rand;
  const C = { wall: 0x4e5257, wall2: 0x43464b, metal: 0x6b7075, crate: 0x6b5235, cover: 0x5b6067, tank: 0x60676d, dark: 0x2e3236 };

  /* 场地边界：四面高墙，南北各留一个出生口 */
  B.box(0, -148, 296, 6, 12, C.wall, 'concrete');
  B.box(0, 148, 296, 6, 12, C.wall, 'concrete');
  B.box(-148, 0, 6, 296, 12, C.wall, 'concrete');
  B.box(148, 0, 6, 296, 12, C.wall, 'concrete');

  /* ---------- A 点：装货仓库（西北） ---------- */
  B.hollow(-72, -52, 62, 46, 9, C.wall2, { e: true, s: true }, 0.5);
  /* 仓库内部的掩体与货垛 */
  B.box(-92, -62, 12, 3, 2.4, C.crate, 'crate');
  B.box(-58, -38, 3, 12, 2.4, C.crate, 'crate');
  for (let i = 0; i < 8; i++) {
    B.box(-96 + (i % 4) * 10, -76 + Math.floor(i / 4) * 44, 1.8, 1.8, 1.6, C.crate, 'crate');
  }
  B.box(-72, -52, 6, 6, 0.5, 0xb08a3a, 'metal');          /* A 点台基 */
  B.box(-72, -52, 4, 1.6, 1.2, 0x8f6f2f, 'metal');        /* 炸弹位标记 */

  /* ---------- B 点：储运中庭（东北） ---------- */
  B.box(70, -58, 3, 46, 8, C.wall2, 'building');
  B.box(112, -58, 3, 46, 8, C.wall2, 'building');
  B.box(70, -82, 45, 3, 8, C.wall2, 'building');
  B.box(70, -35, 45, 3, 8, C.wall2, 'building');
  /* 中庭内四个储罐当掩体 */
  B.cyl(60, -70, 4.6, 4.2, C.tank, 'tank');
  B.cyl(82, -70, 4.6, 4.2, C.tank, 'tank');
  B.cyl(60, -46, 4.6, 4.2, C.tank, 'tank');
  B.box(70, -58, 6, 6, 0.5, 0xb08a3a, 'metal');
  B.box(70, -58, 4, 1.6, 1.2, 0x8f6f2f, 'metal');
  /* B 点外侧的矮掩体 */
  for (let i = 0; i < 5; i++) B.box(50 + i * 9, -20, 6, 1.4, 1.5, C.cover, 'wall');

  /* ---------- 中路：集装箱与卡位 ---------- */
  B.container(0, -6, 0, 0x2f4a63);
  B.container(0, 6, 0, 0x7a4a2c);
  B.container(-14, 0, 1, 0x3c5a3a);
  B.container(14, 0, 1, 0x565c60);
  B.box(-30, 20, 26, 1.4, 1.8, C.cover, 'wall');
  B.box(30, 20, 26, 1.4, 1.8, C.cover, 'wall');
  B.box(-30, -30, 1.4, 22, 1.8, C.cover, 'wall');
  B.box(30, -30, 1.4, 22, 1.8, C.cover, 'wall');
  /* 中门两侧的柱子，卡视线 */
  B.box(-6, 34, 2.2, 2.2, 7.5, C.metal, 'metal');
  B.box(6, 34, 2.2, 2.2, 7.5, C.metal, 'metal');
  B.box(-6, -40, 2.2, 2.2, 7.5, C.metal, 'metal');
  B.box(6, -40, 2.2, 2.2, 7.5, C.metal, 'metal');

  /* ---------- 西侧长通道：矮墙 + 木箱 ---------- */
  B.box(-110, 40, 3, 90, 6, C.wall2, 'building');
  for (let i = 0; i < 6; i++) {
    B.box(-104 + (i % 2) * 8, 60 - i * 16, 3.4, 1.6, 1.5, C.crate, 'crate');
  }
  /* ---------- 东侧码垛区 ---------- */
  for (let i = 0; i < 5; i++) {
    B.container(104, 60 - i * 22, 1, [0x2f4a63, 0x3c5a3a, 0x7a4a2c][i % 3]);
  }
  B.box(120, 6, 1.4, 60, 1.8, C.cover, 'wall');

  /* ---------- 攻方出生区（南） ---------- */
  B.box(-46, 118, 34, 1.4, 1.8, C.cover, 'wall');
  B.box(46, 118, 34, 1.4, 1.8, C.cover, 'wall');
  B.box(0, 132, 26, 1.4, 1.8, C.cover, 'wall');
  /* ---------- 守方出生区（北） ---------- */
  B.box(-40, -126, 30, 1.4, 1.8, C.cover, 'wall');
  B.box(40, -126, 30, 1.4, 1.8, C.cover, 'wall');

  /* 杂物：油桶、托盘，撑点细节 */
  for (let i = 0; i < 26; i++) {
    const x = (R() * 2 - 1) * 132, z = (R() * 2 - 1) * 132;
    if (Math.abs(x) < 16 && Math.abs(z) < 16) continue;
    if (R() < 0.5) { B.box(x, z, 0.9, 0.9, 1.3, 0x7a3a20, 'barrel'); }
    else B.box(x, z, 1.7, 1.2, 0.3, 0x6b6152, 'crate');
  }

  B.extracts = [];
  B.sites = [
    { id: 'A', x: -72, z: -52, r: 8, label: '装货仓库' },
    { id: 'B', x: 70, z: -58, r: 8, label: '储运中庭' }
  ];
  B.loot = [
    { x: -72, z: -52, t: 3 }, { x: 70, z: -58, t: 3 }, { x: 0, z: 0, t: 2 },
    { x: -110, z: 40, t: 2 }, { x: 104, z: 38, t: 2 }, { x: 0, z: 110, t: 1 },
    { x: -70, z: 90, t: 1 }, { x: 70, z: 90, t: 1 }, { x: 0, z: -110, t: 1 }
  ];
  for (let x = -132; x <= 132; x += 24) for (let z = -132; z <= 132; z += 24) B.patrol.push({ x: x, z: z });

  return {
    id: 'bomb', name: '港湾仓库', sub: 'HARBOR DEPOT', size: 300,
    desc: '拆弹专用图：南码头攻方对北货棚守方，A 点是装货仓库、B 点是储运中庭，中路集装箱与东西两翼走廊决定转点速度。',
    colors: { sky: 0x6f8496, fog: 0x7d8b98, ground: 0x53585f, fogFar: 380, sun: 0xffe4bd },
    blocks: B.blocks, buildings: B.buildings || [], extracts: B.extracts, sites: B.sites, loot: B.loot, patrol: B.patrol,
    spawn: { x: 0, z: 132, yaw: Math.PI },
    spawnBomb: { atk: { x: 0, z: 126, yaw: Math.PI }, def: { x: 0, z: -122, yaw: 0 } }
  };
}

const MAP_BUILDERS = { rust: buildMapRust, dune: buildMapDune, snow: buildMapSnow, vault: buildMapVault, bomb: buildMapBomb };
const MAP_LIST = [
  { id: 'rust', name: '西特工程场', sub: 'SITE WORKS', size: '760×760', tag: '近距离 · 工地', color: '#8a5a2c', need: 0 },
  { id: 'dune', name: '工厂', sub: 'THE FACTORY', size: '840×840', tag: '核心区 · 战备 5 万', color: '#a8823f', need: 50000 },
  { id: 'snow', name: '北岭冻港', sub: 'NORTH RIDGE', size: '800×800', tag: '综合 · 冻港', color: '#7f95a8', need: 0 },
  { id: 'vault', name: '安全区', sub: 'THE SAFEHOUSE', size: '2000×2000', tag: '室内血战 · 拉闸撤离', color: '#6b7a86', need: 0 },
  { id: 'bomb', name: '港湾仓库', sub: 'HARBOR DEPOT', size: '300×300', tag: '拆弹专用 · A/B 双点', color: '#6d7076', need: 0, only: 'bomb' }
];

/* ============================================================
   地图四：安全区 —— 2000×2000 的穹顶据点
   全室内作战：8×8 房间网格 + 中央指挥厅 + 环廊
   撤离点被总闸锁死，必须先去机房拉闸
   ============================================================ */
function buildMapVault() {
  const SIZE = 2000;
  const B = new MapBuilder(SIZE);
  const R = B.rand;
  const C = { wall: 0x6b7681, wall2: 0x5a656f, roof: 0x40484f, metal: 0x7c868f, crate: 0x846a48, hazard: 0xbf8f2c, dark: 0x353b42, sand: 0x706f5b };
  const H = 16, half = 956, T = 12;

  /* 外壳：四面厚墙 */
  B.box(0, -half, SIZE, T, H, C.wall, 'concrete');
  B.box(0, half, SIZE, T, H, C.wall, 'concrete');
  B.box(-half, 0, T, SIZE, H, C.wall, 'concrete');
  B.box(half, 0, T, SIZE, H, C.wall, 'concrete');

  /* 屋顶四片，中央只留 120×120 采光井：抬头是屋顶，才有室内感 */
  B.box(0, -508, SIZE - 24, 896, 1.8, C.roof, 'concrete', H);
  B.box(0, 508, SIZE - 24, 896, 1.8, C.roof, 'concrete', H);
  B.box(-508, 0, 896, 120, 1.8, C.roof, 'concrete', H);
  B.box(508, 0, 896, 120, 1.8, C.roof, 'concrete', H);
  /* 采光井钢梁格栅 */
  for (let i = 0; i < 4; i++) B.box(-45 + i * 30, 0, 5, 120, 1.6, C.metal, 'metal', H);
  for (let i = 0; i < 4; i++) B.box(0, -45 + i * 30, 120, 5, 1.6, C.metal, 'metal', H);

  /* 21×21 房间网格（每间 90×90），墙上有门洞：真正的大房子内部结构 */
  const cell = 90, n = 21, edge = -n * cell / 2;
  for (let i = 1; i < n; i++) {
    const x = edge + i * cell;
    for (let j = 0; j < n; j++) {
      const zc = edge + j * cell + cell / 2;
      if (Math.abs(x) < 95 && Math.abs(zc) < 95) continue;      /* 中央指挥厅留空 */
      if (((i * 3 + j * 5) % 4) !== 0) {
        const seg = (cell - 16) / 2;
        B.box(x, zc - (seg / 2 + 8), 7, seg, H, C.wall2, 'building');
        B.box(x, zc + (seg / 2 + 8), 7, seg, H, C.wall2, 'building');
      } else B.box(x, zc, 7, cell, H, C.wall2, 'building');
    }
  }
  for (let i = 1; i < n; i++) {
    const z = edge + i * cell;
    for (let j = 0; j < n; j++) {
      const xc = edge + j * cell + cell / 2;
      if (Math.abs(z) < 95 && Math.abs(xc) < 95) continue;
      if (((i * 7 + j * 2) % 5) !== 0) {
        const seg = (cell - 16) / 2;
        B.box(xc - (seg / 2 + 8), z, seg, 7, H, C.wall2, 'building');
        B.box(xc + (seg / 2 + 8), z, seg, 7, H, C.wall2, 'building');
      } else B.box(xc, z, cell, 7, H, C.wall2, 'building');
    }
  }

  /* 中央指挥厅的承重柱（所有碰撞体，能卡视角、能当掩体） */
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j <= 2; j++) {
      if (i === 0 && j === 0) continue;
      B.box(i * 90, j * 90, 12, 12, H, C.wall, 'concrete');
    }
  }
  /* 指挥厅中央的环形工事与升降台基座 */
  B.box(0, 0, 64, 64, 1.1, C.dark, 'concrete');
  B.box(0, 0, 44, 44, 0.7, C.hazard, 'metal', 1.1);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    B.box(Math.cos(a) * 34, Math.sin(a) * 34, 20, 3.2, 1.8, C.sand, 'sandbag', 0, a + Math.PI / 2);
  }
  /* 指挥厅不能是空场地：集装箱行、装甲车、隔断、货架，把 400×400 填成真正的室内战场 */
  for (let k = 0; k < 6; k++) {
    const zz = -70 + k * 28;
    B.box(-72, zz, 3.0, 26, 3.0, [0x8a4a2c, 0x2f4a63, 0x3c5a3a][k % 3], 'metal');
    B.box(72, zz + 18, 3.0, 26, 3.0, [0x2f4a63, 0x3c5a3a, 0x8a4a2c][k % 3], 'metal');
    B.box(zz, -72, 26, 3.0, 3.0, [0x3c5a3a, 0x8a4a2c, 0x2f4a63][k % 3], 'metal');
    B.box(zz + 18, 72, 26, 3.0, 3.0, [0x8a4a2c, 0x2f4a63, 0x3c5a3a][k % 3], 'metal');
  }
  B.box(-58, 0, 22, 10, 4.2, C.wall2, 'building');
  B.box(58, 0, 22, 10, 4.2, C.wall2, 'building');
  B.box(0, -58, 10, 22, 4.2, C.wall2, 'building');
  B.box(0, 58, 10, 22, 4.2, C.wall2, 'building');
  /* 装甲车 / 叉车剪影 */
  B.box(-40, -40, 8, 4, 3.2, 0x3f4a3a, 'metal', 0, 0.5);
  B.box(40, 40, 8, 4, 3.2, 0x4a3f33, 'metal', 0, -0.5);
  B.box(-40, 40, 6, 3, 2.4, C.hazard, 'metal', 0, 0.2);
  B.box(40, -40, 6, 3, 2.4, C.hazard, 'metal', 0, -0.2);
  /* 散落的货箱与掩体 */
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2, r = 52 + (i % 3) * 12;
    B.box(Math.cos(a) * r, Math.sin(a) * r, 6, 6, 4.2, C.crate, 'crate', 0, a);
  }
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + 0.2;
    B.box(Math.cos(a) * 80, Math.sin(a) * 80, 26, 3.0, 1.9, C.sand, 'sandbag', 0, a + Math.PI / 2);
  }

  /* 每个房间的室内陈设：机柜 / 货架 / 木箱 / 沙袋 / 危险品围栏 */
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const cx = edge + i * cell + cell / 2;
      const cz = edge + j * cell + cell / 2;
      if (R() > 0.62) continue;
      const v = R();
      if (v < 0.34) {
        /* 机柜阵列 */
        for (let k = 0; k < 4; k++) B.box(cx - 30 + k * 12, cz - 40, 9, 26, 11, C.dark, 'metal');
        for (let k = 0; k < 4; k++) B.box(cx - 30 + k * 12, cz + 38, 9, 26, 11, C.dark, 'metal');
      } else if (v < 0.56) {
        /* 货架与物资箱 */
        for (let k = 0; k < 3; k++) B.box(cx, cz - 34 + k * 34, 46, 5, 9, C.metal, 'metal');
        for (let k = 0; k < 4; k++) B.box(cx + rnd(-52, 14), cz - 40 + k * 22, 7, 7, 6, C.crate, 'crate');
      } else if (v < 0.76) {
        /* 掩体工事 */
        B.box(cx - 30, cz, 60, 6, 4.4, C.sand, 'sandbag');
        B.box(cx + 34, cz + 22, 6, 52, 4.4, C.sand, 'sandbag');
        B.box(cx - 12, cz + 42, 22, 18, 3.2, C.crate, 'crate');
      } else if (v < 0.9) {
        /* 走廊隔断与翻倒的推车 */
        B.box(cx - 46, cz - 20, 8, 70, 12, C.wall2, 'building');
        B.box(cx + 18, cz + 30, 26, 12, 3.0, C.metal, 'metal', 0, R() * 0.6);
      } else {
        /* 空房间：只放一个补给点 */
        B.box(cx, cz, 12, 12, 4.2, C.crate, 'crate');
      }
    }
  }

  /* 总闸机房：藏在西北角房间，拉闸才能撤离 */
  const lv = { x: -630, z: -630 };
  B.box(lv.x, lv.z - 26, 74, 16, 46, C.wall2, 'building');
  B.box(lv.x, lv.z + 26, 74, 16, 46, C.wall2, 'building');
  B.box(lv.x - 30, lv.z, 14, 68, 46, C.wall2, 'building');
  B.box(lv.x + 30, lv.z, 14, 68, 46, C.wall2, 'building');
  /* 配电柜 + 闸刀 */
  B.box(lv.x - 18, lv.z - 24, 10, 14, 18, C.dark, 'metal');
  B.box(lv.x - 3, lv.z - 24, 10, 14, 18, C.dark, 'metal');
  B.box(lv.x + 12, lv.z - 24, 10, 14, 18, C.dark, 'metal');
  /* 地面导向灯带（拉闸后才会亮，engine 里按需生成） */
  for (let i = 0; i < 12; i++) B.box(lv.x + 12, lv.z + 20 + i * 22, 3, 8, 0.08, C.hazard, 'metal', 0.02);

  /* 撤离区：南侧气闸 / 北侧货梯 */
  B.box(120, 906, 120, 20, H - 12, C.wall2, 'building');
  B.box(-120, -906, 110, 20, H - 12, C.wall2, 'building');
  B.box(120, 926, 300, 8, 24, C.dark, 'concrete');
  B.box(-120, -926, 280, 8, 24, C.dark, 'concrete');
  /* 指示牌柱 */
  B.box(50, 900, 4, 4, 9, C.hazard, 'metal');
  B.box(190, 900, 4, 4, 9, C.hazard, 'metal');
  B.box(-190, -900, 4, 4, 9, C.hazard, 'metal');
  B.box(-50, -900, 4, 4, 9, C.hazard, 'metal');

  /* 物资点：每个房间一个，机房和指挥厅给高级箱 */
  const loot = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const cx = edge + i * cell + cell / 2 + rnd(-60, 60);
      const cz = edge + j * cell + cell / 2 + rnd(-60, 60);
      if (R() < 0.85) continue;
      let t = 1;
      const v = R();
      if (v < 0.12) t = 3; else if (v < 0.42) t = 2;
      loot.push({ x: cx, z: cz, t: t });
    }
  }
  loot.push({ x: lv.x + 6, z: lv.z + 26, t: 3 });
  loot.push({ x: 0, z: 0, t: 3 });
  loot.push({ x: 120, z: 900, t: 2 });
  loot.push({ x: -120, z: -900, t: 2 });

  /* 巡逻网格：整屋铺开 */
  for (let x = -900; x <= 900; x += 90) {
    for (let z = -900; z <= 900; z += 90) B.patrol.push({ x: x, z: z });
  }

  return {
    id: 'vault', name: '安全区', sub: 'THE SAFEHOUSE', size: SIZE, indoor: true, requiresPower: true,
    desc: '2000×2000 的旧时代穹顶据点：八八六十四间房、中央指挥厅与环廊全部在室内，光是走进来就得打上十几场巷战。撤离口的气闸被总闸锁死，先去西北机房合闸，再跑 900 米去气闸。',
    lever: { x: lv.x + 6, z: lv.z + 8, r: 6.5, label: '总闸 · 主配电' },
    colors: { sky: 0x2a333b, fog: 0x3c464f, ground: 0x5b636b, fogFar: 640, sun: 0xcdd8e2 },
    blocks: B.blocks, buildings: B.buildings || [], extracts: [
      { x: 120, z: 866, r: 24, label: '南侧气闸' },
      { x: -120, z: -866, r: 24, label: '北侧货梯' }
    ],
    sites: [
      { id: 'A', x: 0, z: 0, r: 46, label: '中央指挥厅' },
      { id: 'B', x: lv.x, z: lv.z, r: 26, label: '总闸机房' }
    ],
    loot: loot, patrol: B.patrol,
    spawn: { x: 42, z: 62, yaw: Math.PI },
    spawnBomb: { atk: { x: 150, z: 120, yaw: Math.PI }, def: { x: -150, z: -120, yaw: 0 } }
  };
}

/* ============================================================
   超级扩大：把既有地图的边界外推，并把新增的环形区域程序化填满
   ============================================================ */
const RING_PAL = {
  rust: { wall: 0x555b61, crate: 0x7a6142, metal: 0x6c7176, cover: 0x5c646c, cont: [0x8a4a2c, 0x2f4a63, 0x3c5a3a, 0x8a6a2c, 0x565c60] },
  dune: { wall: 0xa08a60, crate: 0x7a5c38, metal: 0x6d6a5c, cover: 0x6f6244, cont: [0x8a6a44, 0x6f6047, 0x8a7350] },
  snow: { wall: 0x7d848a, crate: 0x8a8f95, metal: 0x8a9299, cover: 0x9aa4ac, cont: [0x2f4a63, 0x3c5a3a, 0x7a4a2c, 0x565c60] }
};

function growMap(m, target, biome) {
  const oldSize = m.size, oldHalf = oldSize / 2, newHalf = target / 2;
  const rng = mulberry32(target * 733 + 19);
  const pal = RING_PAL[biome] || RING_PAL.rust;
  const rr = function (a, b) { return a + rng() * (b - a); };
  const pickC = function () { return pal.cont[(rng() * pal.cont.length) | 0]; };

  function box(x, z, w, d, h, color, kind, y, rot) {
    m.blocks.push({ x: x, z: z, w: w, d: d, h: h, color: color, kind: kind || 'wall', y: y || 0, rot: rot || 0 });
  }
  function container(x, z, rot, color) {
    box(x, z, rot ? 2.9 : 6.4, rot ? 6.4 : 2.9, 3.0, color, 'metal');
    if (rng() < 0.35) box(x, z, rot ? 2.9 : 6.4, rot ? 6.4 : 2.9, 3.0, color, 'metal', 3.0);
  }
  function hut(x, z, w, d, h, color) {
    const t = 1.1;
    box(x, z - d / 2, w, t, h, color, 'building');
    box(x - w / 2, z, t, d, h, color, 'building');
    box(x + w / 2, z, t, d, h, color, 'building');
    const seg = (w - 7) / 2;
    box(x - (seg / 2 + 3.5), z + d / 2, seg, t, h, color, 'building');
    box(x + (seg / 2 + 3.5), z + d / 2, seg, t, h, color, 'building');
    box(x, z, w + 1.4, d + 1.4, 0.5, color, 'concrete', h);
  }

  /* 1. 旧边界墙外推（找跨度接近整图的长墙） */
  m.blocks.forEach(function (b) {
    const spanX = b.w > oldSize * 0.72, spanZ = b.d > oldSize * 0.72;
    if (spanX && Math.abs(Math.abs(b.z) - oldHalf) < 2) { b.z = b.z > 0 ? newHalf : -newHalf; b.w = target; }
    if (spanZ && Math.abs(Math.abs(b.x) - oldHalf) < 2) { b.x = b.x > 0 ? newHalf : -newHalf; b.d = target; }
  });

  /* 2. 环形区域：按面积密度铺内容 */
  const ringArea = (newHalf * newHalf - oldHalf * oldHalf) * 4;
  const clusters = Math.min(170, Math.round(ringArea / (biome === 'rust' ? 2900 : biome === 'snow' ? 3600 : 3800)));
  const lootAdd = [];
  let placed = 0;
  for (let i = 0; i < clusters * 3 && placed < clusters; i++) {
    const x = rr(-newHalf * 0.95, newHalf * 0.95);
    const z = rr(-newHalf * 0.95, newHalf * 0.95);
    if (Math.abs(x) < oldHalf + 14 && Math.abs(z) < oldHalf + 14) continue;
    if (Math.abs(x) > newHalf - 26 || Math.abs(z) > newHalf - 26) continue;
    placed++;
    const v = rng();

    if (biome === 'rust') {
      if (v < 0.46) { container(x, z, rng() < 0.5 ? 1 : 0, pickC()); if (rng() < 0.4) container(x + rr(-9, 9), z + rr(-9, 9), rng() < 0.5 ? 1 : 0, pickC()); }
      else if (v < 0.62) { for (let k = 0; k < 3; k++) box(x + rr(-3, 3), z + rr(-3, 3), 1.6, 1.6, 1.4, pal.crate, 'crate'); }
      else if (v < 0.72) { hut(x, z, rr(20, 34), rr(14, 22), rr(7, 9.5), pal.wall); lootAdd.push({ x: x, z: z + 6, t: rng() < 0.4 ? 3 : 2 }); }
      else if (v < 0.80) { box(x, z, 2.4, 5.6, 1.6, 0x8f9398, 'metal', 0, rr(0, Math.PI)); }
      else if (v < 0.88) { box(x, z, 26, 1.2, 1.7, pal.cover, 'wall', 0, rr(0, Math.PI)); }
      else if (v < 0.94) { box(x, z, 0.8, 0.8, 11, 0x4a4f54, 'metal'); box(x, z, 2.6, 0.5, 0.4, 0xffe0a8, 'metal', 11); }
      else { box(x, z, 0.9, 0.9, 1.3, 0x7a3a20, 'barrel'); box(x + 2, z + 1, 0.9, 0.9, 1.3, 0x3a5a6a, 'barrel'); }
    } else if (biome === 'dune') {
      if (v < 0.30) { hut(x, z, rr(16, 26), rr(14, 22), rr(4.6, 7), pal.wall); lootAdd.push({ x: x, z: z + 4, t: rng() < 0.35 ? 3 : 2 }); }
      else if (v < 0.52) { const s = rr(3, 7); box(x, z, s, s * rr(0.8, 1.4), s * rr(0.5, 0.9), 0x8b7f68, 'rock', 0, rr(0, Math.PI)); }
      else if (v < 0.66) { box(x, z, 9, 1.5, 2.0, pal.cover, 'sandbag', 0, rr(0, Math.PI)); }
      else if (v < 0.76) { box(x, z, 3, 3, 7.5, pal.crate, 'wood'); box(x, z, 7, 7, 0.6, pal.crate, 'wood', 7.5); }
      else if (v < 0.86) { box(x, z, 2.4, 5.4, 1.5, 0x6a5a48, 'metal', 0, rr(0, Math.PI)); }
      else if (v < 0.94) { for (let k = 0; k < 3; k++) box(x + rr(-4, 4), z + rr(-4, 4), 1.7, 1.7, 1.3, pal.crate, 'crate'); }
      else { const s2 = rr(4, 9); box(x, z, s2, s2, rr(0.4, 0.9), 0xb59c74, 'rock'); }
    } else {
      if (v < 0.30) { container(x, z, rng() < 0.5 ? 1 : 0, pickC()); }
      else if (v < 0.50) { hut(x, z, rr(18, 30), rr(14, 22), rr(7, 9), pal.wall); lootAdd.push({ x: x, z: z + 5, t: rng() < 0.4 ? 3 : 2 }); }
      else if (v < 0.68) { const s = rr(4, 9); box(x, z, s, s * rr(1, 1.6), rr(0.8, 1.6), 0xeef4fa, 'crate'); }
      else if (v < 0.80) { box(x, z, 0.8, 0.8, 8.5, pal.metal, 'metal'); box(x, z, 3.4, 0.5, 0.4, pal.metal, 'metal', 8.5); }
      else if (v < 0.90) { box(x, z, 14, 1.2, 0.3, 0x5c656d, 'metal'); }
      else { for (let k = 0; k < 3; k++) box(x + rr(-4, 4), z + rr(-4, 4), 1.6, 1.6, 1.4, 0x9aa2a8, 'crate'); }
    }
  }
  m.loot = m.loot.concat(lootAdd);
  /* 环形区再撒一批小物资点 */
  for (let i = 0; i < 12; i++) {
    const x = rr(-newHalf * 0.92, newHalf * 0.92), z = rr(-newHalf * 0.92, newHalf * 0.92);
    if (Math.abs(x) < oldHalf + 14 && Math.abs(z) < oldHalf + 14) continue;
    m.loot.push({ x: x, z: z, t: rng() < 0.25 ? 2 : 1 });
  }

  /* 3. 巡逻网格补到新边界 */
  const step = Math.round(target / 26);
  for (let x = -newHalf + step; x <= newHalf - step; x += step) {
    for (let z = -newHalf + step; z <= newHalf - step; z += step) {
      if (Math.abs(x) < oldHalf && Math.abs(z) < oldHalf) continue;
      m.patrol.push({ x: x, z: z });
    }
  }

  m.size = target;
  m.colors.fogFar = Math.min(1150, Math.round((m.colors.fogFar || 400) * (target / oldSize)));
  return m;
}

const MAP_GROW = { rust: 760, dune: 840, snow: 800 };

function buildMapById(id) {
  const f = MAP_BUILDERS[id] || buildMapRust;
  const m = f();
  const g = MAP_GROW[m.id];
  if (g && g > m.size) growMap(m, g, m.id);
  return m;
}
