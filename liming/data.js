'use strict';
/* ============================================================
   黎明之下 (After Dawn) —— 数据层
   武器表 / 通用工具函数
   ============================================================ */

const GAME_NAME = '黎明之下';
const GAME_VERSION = '1.0.0';

/* ---------- 通用工具 ---------- */
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function rnd(a, b) { return a + Math.random() * (b - a); }
function rndInt(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function dist2D(ax, az, bx, bz) { const dx = ax - bx, dz = az - bz; return Math.sqrt(dx * dx + dz * dz); }
function nowMs() { return performance.now(); }

/* 确定性随机（建图用，保证每次地图一致） */
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* ---------- 武器数据 ----------
   cls: AR 步枪 / SMG 冲锋枪 / SG 霰弹枪 / SR 狙击枪 / DMR 射手步枪 / LMG 机枪 / PISTOL 手枪
   dmg  单发伤害(每颗弹丸)   head 爆头倍率
   rpm  射速(发/分)          mag 弹匣       reserve 备弹
   reload 换弹秒             spread 腰射散布(度)   ads 开镜散布(度)
   recoil 后坐力             auto 全自动     pellets 弹丸数
   speed 移速倍率            zoom 开镜倍率  price 爆破模式价格
   ammo 弹药类型             tier 稀有度(1~3)
------------------------------------------------------------ */
const WEAPONS = [
  { id: 'm4a1', name: 'M4A1', cn: 'M4A1 突击步枪', cls: 'AR', dmg: 26, head: 2.3, rpm: 780, mag: 30, reserve: 120, reload: 2.1, spread: 2.1, ads: 0.22, recoil: 1.05, auto: true, pellets: 1, speed: 0.93, zoom: 1.35, price: 2900, ammo: '5.56', tier: 2, color: 0x3a3f45, desc: '全面均衡的制式步枪，后坐可控，新兵首选。' },
  { id: 'ak47', name: 'AK-47', cn: 'AK-47 突击步枪', cls: 'AR', dmg: 34, head: 2.4, rpm: 600, mag: 30, reserve: 120, reload: 2.35, spread: 2.8, ads: 0.34, recoil: 1.55, auto: true, pellets: 1, speed: 0.90, zoom: 1.30, price: 2700, ammo: '7.62', tier: 2, color: 0x5a3a22, desc: '伤害凶悍，两枪破甲，代价是垂直后坐明显。' },
  { id: 'scar', name: 'SCAR-H', cn: 'SCAR-H 战斗步枪', cls: 'AR', dmg: 38, head: 2.4, rpm: 550, mag: 20, reserve: 100, reload: 2.6, spread: 2.4, ads: 0.30, recoil: 1.6, auto: true, pellets: 1, speed: 0.88, zoom: 1.45, price: 3600, ammo: '7.62', tier: 3, color: 0x6b6f4a, desc: '重弹头战斗步枪，中距离压制力极强。' },
  { id: 'aug', name: 'AUG A3', cn: 'AUG A3 突击步枪', cls: 'AR', dmg: 28, head: 2.2, rpm: 700, mag: 30, reserve: 120, reload: 2.2, spread: 1.9, ads: 0.20, recoil: 0.9, auto: true, pellets: 1, speed: 0.92, zoom: 1.60, price: 3200, ammo: '5.56', tier: 2, color: 0x4a4f3a, desc: '自带高倍瞄具，开镜精度冠绝步枪。' },
  { id: 'mp5', name: 'MP5', cn: 'MP5 冲锋枪', cls: 'SMG', dmg: 21, head: 1.9, rpm: 800, mag: 30, reserve: 150, reload: 1.9, spread: 1.9, ads: 0.34, recoil: 0.7, auto: true, pellets: 1, speed: 1.00, zoom: 1.20, price: 1500, ammo: '9mm', tier: 1, color: 0x2f3336, desc: '射速稳定、后坐极小的近战利器。' },
  { id: 'vector', name: 'Vector', cn: 'Vector .45 冲锋枪', cls: 'SMG', dmg: 19, head: 1.8, rpm: 1100, mag: 25, reserve: 125, reload: 1.8, spread: 1.8, ads: 0.40, recoil: 0.6, auto: true, pellets: 1, speed: 1.02, zoom: 1.18, price: 2200, ammo: '.45', tier: 2, color: 0x30353a, desc: '1100 发/分的贴脸绞肉机。' },
  { id: 'p90', name: 'P90', cn: 'P90 冲锋枪', cls: 'SMG', dmg: 18, head: 1.8, rpm: 900, mag: 50, reserve: 150, reload: 2.4, spread: 1.6, ads: 0.30, recoil: 0.65, auto: true, pellets: 1, speed: 1.00, zoom: 1.15, price: 2350, ammo: '5.7', tier: 2, color: 0x3a4030, desc: '50 发大弹匣，几乎不用换弹。' },
  { id: 'm870', name: 'M870', cn: 'M870 霰弹枪', cls: 'SG', dmg: 14, head: 1.5, rpm: 75, mag: 6, reserve: 36, reload: 3.4, spread: 5.6, ads: 4.2, recoil: 3.2, auto: false, pellets: 9, speed: 0.95, zoom: 1.10, price: 1800, ammo: '12G', tier: 1, color: 0x4a3320, desc: '泵动霰弹，近距离一发定生死。' },
  { id: 'aa12', name: 'AA-12', cn: 'AA-12 自动霰弹枪', cls: 'SG', dmg: 11, head: 1.4, rpm: 300, mag: 8, reserve: 40, reload: 3.6, spread: 6.2, ads: 4.8, recoil: 2.4, auto: true, pellets: 8, speed: 0.90, zoom: 1.05, price: 2600, ammo: '12G', tier: 3, color: 0x35393d, desc: '全自动霰弹枪，室内清场的终极答案。' },
  { id: 'awm', name: 'AWM', cn: 'AWM 狙击步枪', cls: 'SR', dmg: 125, head: 2.6, rpm: 45, mag: 5, reserve: 30, reload: 3.2, spread: 4.2, ads: 0.05, recoil: 2.0, auto: false, pellets: 1, speed: 0.82, zoom: 4.0, price: 4700, ammo: '.338', tier: 3, color: 0x24282c, desc: '一击必杀的重狙，价值连城。' },
  { id: 'm24', name: 'M24', cn: 'M24 狙击步枪', cls: 'SR', dmg: 95, head: 2.5, rpm: 55, mag: 5, reserve: 30, reload: 2.9, spread: 3.8, ads: 0.06, recoil: 1.8, auto: false, pellets: 1, speed: 0.84, zoom: 3.4, price: 3200, ammo: '7.62', tier: 2, color: 0x3a3326, desc: '轻量狙击枪，机动性优于 AWM。' },
  { id: 'mk14', name: 'Mk14', cn: 'Mk14 射手步枪', cls: 'DMR', dmg: 62, head: 2.4, rpm: 300, mag: 10, reserve: 60, reload: 2.5, spread: 1.6, ads: 0.12, recoil: 1.7, auto: false, pellets: 1, speed: 0.88, zoom: 2.6, price: 3400, ammo: '7.62', tier: 3, color: 0x4a4234, desc: '半自动射手步枪，中远距离两枪带走。' },
  { id: 'm249', name: 'M249', cn: 'M249 轻机枪', cls: 'LMG', dmg: 30, head: 2.0, rpm: 750, mag: 100, reserve: 200, reload: 5.2, spread: 3.4, ads: 0.60, recoil: 1.4, auto: true, pellets: 1, speed: 0.78, zoom: 1.25, price: 4200, ammo: '5.56', tier: 3, color: 0x3d4234, desc: '100 发弹链，压枪扫射封死走廊。' },
  { id: 'pkm', name: 'PKM', cn: 'PKM 通用机枪', cls: 'LMG', dmg: 36, head: 2.1, rpm: 650, mag: 100, reserve: 200, reload: 5.6, spread: 3.8, ads: 0.70, recoil: 1.6, auto: true, pellets: 1, speed: 0.76, zoom: 1.30, price: 4000, ammo: '7.62', tier: 3, color: 0x40442e, desc: '重机枪，压制与穿墙感都在线。' },
  { id: 'glock', name: 'Glock-18', cn: 'Glock-18 手枪', cls: 'PISTOL', dmg: 20, head: 2.0, rpm: 450, mag: 17, reserve: 68, reload: 1.5, spread: 1.4, ads: 0.30, recoil: 0.8, auto: false, pellets: 1, speed: 1.06, zoom: 1.10, price: 400, ammo: '9mm', tier: 1, color: 0x2b2f33, desc: '初始配枪，可靠但威力有限。' },
  { id: 'deagle', name: '沙漠之鹰', cn: '沙漠之鹰 手枪', cls: 'PISTOL', dmg: 58, head: 2.6, rpm: 200, mag: 7, reserve: 35, reload: 2.2, spread: 2.4, ads: 0.25, recoil: 2.2, auto: false, pellets: 1, speed: 1.02, zoom: 1.15, price: 900, ammo: '.50AE', tier: 2, color: 0x8a7a55, desc: '一枪打穿二级头，后坐力同样惊人。' }
];

const WEAPON_BY_ID = {};
WEAPONS.forEach(w => { WEAPON_BY_ID[w.id] = w; });

/* 近战 */
const MELEE = { id: 'knife', name: '战术匕首', cn: '战术匕首', cls: 'MELEE', dmg: 65, head: 1.5, rpm: 100, mag: -1, reserve: -1, reload: 0, spread: 0, ads: 0, recoil: 0, auto: false, pellets: 1, speed: 1.08, zoom: 1, price: 0, ammo: '-', tier: 1, color: 0x555b60, desc: '无声的最后一手。' };

const AMMO_NAMES = {
  '5.56': '5.56mm', '7.62': '7.62mm', '9mm': '9mm', '.45': '.45 ACP',
  '5.7': '5.7mm', '12G': '12 号霰弹', '.338': '.338 马格南', '.50AE': '.50 AE'
};

/* 玩家可选的出战主武器（搜打撤初始） */
const STARTER_PRIMARIES = ['m4a1', 'ak47', 'mp5', 'm870', 'mk14'];
