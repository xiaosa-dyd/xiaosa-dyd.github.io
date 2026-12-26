/* ============================================================
   键位自定义（KB）—— 物理键 → 逻辑键 映射
   所有游戏逻辑仍然读逻辑键（w/a/s/d/f/tab…），这里只做翻译
   ============================================================ */
(function () {
  const DEF = {
    forward: 'w', back: 's', left: 'a', right: 'd',
    jump: ' ', sprint: 'control', crouch: 'shift',
    prone: 'z', leanL: 'q', leanR: 'e',
    interact: 'f', inventory: 'tab', quickmed: '5',
    reload: 'r', mic: 't', shop: 'b',
    skill1: 'x', skill2: 'c', skill3: 'v', spawnbot: 'g'
  };
  const LABEL = {
    forward: '前进', back: '后退', left: '左移', right: '右移',
    jump: '跳跃', sprint: '冲刺', crouch: '下蹲',
    prone: '趴下', leanL: '左探头', leanR: '右探头',
    interact: '交互 / 搜箱 / 拉闸', inventory: '背包',
    quickmed: '吃药轮盘', reload: '换弹', mic: '语音（按住说话）',
    shop: '商店 / 改枪', skill1: '技能 1 战术冲刺', skill2: '技能 2 肾上腺素',
    skill3: '技能 3 应急修补', spawnbot: '练习刷人机'
  };
  const ORDER = ['forward', 'back', 'left', 'right', 'jump', 'sprint', 'crouch', 'prone',
    'leanL', 'leanR', 'interact', 'inventory', 'quickmed', 'reload', 'mic', 'shop',
    'skill1', 'skill2', 'skill3', 'spawnbot'];
  const KEY = 'limingzhixia_keys_v1';

  const map = Object.assign({}, DEF);
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    Object.keys(s).forEach(function (k) { if (k in DEF && typeof s[k] === 'string') map[k] = s[k]; });
  } catch (e) { }
  const rev = {};
  function rebuild() {
    Object.keys(rev).forEach(function (k) { delete rev[k]; });
    Object.keys(map).forEach(function (a) { if (map[a]) rev[map[a]] = a; });
  }
  rebuild();

  function pretty(k) {
    if (k === ' ') return '空格';
    if (!k) return '未绑定';
    if (k === 'control') return 'Ctrl';
    if (k === 'shift') return 'Shift';
    if (k === 'tab') return 'Tab';
    if (k === 'escape') return 'Esc';
    return k.length === 1 ? k.toUpperCase() : k.charAt(0).toUpperCase() + k.slice(1);
  }

  const KB = {
    map: map, def: DEF, label: LABEL, pretty: pretty,
    /* 物理键 → 逻辑键：逻辑键始终用默认键位那套字符，游戏逻辑不用改 */
    toLogical: function (raw) {
      const a = rev[raw];
      return a ? (DEF[a] || raw) : raw;
    },
    toPhysical: function (action) { return map[action]; },
    save: function () { try { localStorage.setItem(KEY, JSON.stringify(map)); } catch (e) { } },
    set: function (action, raw) {
      if (!(action in DEF)) return;
      if (raw === 'escape') return;
      Object.keys(map).forEach(function (a) {
        if (a !== action && map[a] === raw) map[a] = '';
      });
      map[action] = raw;
      rebuild(); this.save(); this.render();
    },
    reset: function () {
      Object.keys(DEF).forEach(function (k) { map[k] = DEF[k]; });
      rebuild(); this.save(); this.render();
    },
    render: function () {
      const box = document.getElementById('keysList');
      if (!box) return;
      box.innerHTML = '';
      const self = this;
      ORDER.forEach(function (a) {
        const row = document.createElement('div');
        row.className = 'krow';
        row.innerHTML = '<span class="kname">' + (LABEL[a] || a) + '</span>' +
          '<span class="kkey" data-a="' + a + '">' + pretty(map[a]) + '</span>';
        const cell = row.querySelector('.kkey');
        cell.onclick = function () {
          cell.textContent = '按键…';
          cell.classList.add('waiting');
          const onKey = function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            window.removeEventListener('keydown', onKey, true);
            cell.classList.remove('waiting');
            const raw = ev.key.toLowerCase();
            self.set(a, raw);
          };
          window.addEventListener('keydown', onKey, true);
        };
        box.appendChild(row);
      });
    },
    open: function () {
      const p = document.getElementById('keys');
      if (p) p.classList.remove('hidden');
      this.render();
    },
    close: function () {
      const p = document.getElementById('keys');
      if (p) p.classList.add('hidden');
    }
  };
  window.KB = KB;

  window.addEventListener('DOMContentLoaded', function () {
    const b1 = document.getElementById('keysBtn');
    if (b1) b1.onclick = function () { KB.open(); };
    const b2 = document.getElementById('keysClose');
    if (b2) b2.onclick = function () { KB.close(); };
    const b3 = document.getElementById('keysReset');
    if (b3) b3.onclick = function () { KB.reset(); };
  });
})();
