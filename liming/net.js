/* ============================================================
   《黎明之前》联机模块
   纯前端 WebRTC 之外的方案：公共 MQTT over WebSocket 中继
   仅同步「队友位置 / 朝向 / 生命 / 开火」，敌人由各端本地 AI 生成
   ============================================================ */
const Online = {
  broker: 'wss://broker.emqx.io:8084/mqtt',
  email: '', room: '', client: null, status: 'off', msg: '',
  peers: new Map(),          /* id -> {x,y,z,yaw,hp,name,map,t,mesh,tag} */
  selfId: '', group: null, mapId: 'rust',
  pubT: 0, active: false,

  init: function () {
    try { this.email = localStorage.getItem('bd_email') || ''; } catch (e) { }
    this.selfId = 'p' + Math.random().toString(36).slice(2, 8);
  },

  topic: function () { return 'beforedawn/v1/' + this.room; },

  setEmail: function (v) {
    this.email = String(v || '').trim();
    try { localStorage.setItem('bd_email', this.email); } catch (e) { }
  },

  connect: function (room, cb) {
    const self = this;
    if (typeof mqtt === 'undefined') { this.status = 'err'; this.msg = '缺少 mqtt 库'; if (cb) cb(false); return; }
    this.leave(true);
    this.room = String(room || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4,8}$/.test(this.room)) { this.status = 'err'; this.msg = '房号需 4-8 位字母数字'; if (cb) cb(false); return; }
    this.status = 'conn'; this.msg = '正在连接服务器…';
    const url = this.broker;
    const c = mqtt.connect(url, {
      clientId: 'bd_' + this.selfId + '_' + Math.random().toString(16).slice(2, 6),
      clean: true, connectTimeout: 8000, reconnectPeriod: 4000, keepalive: 30
    });
    this.client = c;
    let done = false;
    c.on('connect', function () {
      c.subscribe(self.topic(), { qos: 0 });
      self.status = 'on'; self.msg = '已连接 · 房间 ' + self.room;
      if (!done && cb) { done = true; cb(true); }
      self.publish('hello', {});
    });
    c.on('message', function (_, payload) { self.onMessage(payload); });
    c.on('error', function (e) { self.status = 'err'; self.msg = '连接失败：' + (e && e.message ? e.message : '网络'); });
    c.on('close', function () { if (self.status === 'on') { self.status = 'err'; self.msg = '连接已断开，正在重连…'; } });
  },

  leave: function (silent) {
    this.active = false;
    this.clearPeers();
    if (this.client) { try { this.client.end(true); } catch (e) { } this.client = null; }
    this.room = '';
    this.status = 'off';
    this.msg = silent ? this.msg : '已退出房间';
  },

  publish: function (kind, extra) {
    if (!this.client || this.status !== 'on') return;
    const body = Object.assign({
      k: kind, id: this.selfId, name: this.email || '玩家',
      map: this.mapId, t: Date.now()
    }, extra || {});
    try { this.client.publish(this.topic(), JSON.stringify(body), { qos: 0 }); } catch (e) { }
  },

  onMessage: function (payload) {
    let m = null;
    try { m = JSON.parse(payload.toString()); } catch (e) { return; }
    if (!m || m.id === this.selfId) return;
    if (m.map) this.mapId = this.mapId || m.map;
    if (m.k === 'bye') { this.dropPeer(m.id); return; }
    const p = this.peers.get(m.id) || { mesh: null, tag: null, tv: new THREE.Vector3(), ty: 0 };
    p.name = m.name || '玩家';
    p.hp = (m.hp === undefined ? 100 : m.hp);
    p.map = m.map;
    p.t = m.t || Date.now();
    if (m.p) { p.tv.set(m.p[0], m.p[1], m.p[2]); p.ty = m.y; p.weapon = m.w; }
    p.kills = m.kills || 0;
    this.peers.set(m.id, p);
  },

  dropPeer: function (id) {
    const p = this.peers.get(id);
    if (!p) return;
    if (p.mesh && p.mesh.parent) p.mesh.parent.remove(p.mesh);
    if (p.tag && p.tag.parent) p.tag.parent.remove(p.tag);
    this.peers.delete(id);
  },

  clearPeers: function () {
    const ids = Array.from(this.peers.keys());
    for (let i = 0; i < ids.length; i++) this.dropPeer(ids[i]);
  },

  /* ---------- 视觉：队友模型 ---------- */
  buildGhost: function (p) {
    const g = new THREE.Group();
    const cloth = new THREE.MeshStandardMaterial({ color: 0x3f4a34, roughness: 0.95 });
    const gear = new THREE.MeshStandardMaterial({ color: 0x22282a, roughness: 0.85 });
    const skin = new THREE.MeshStandardMaterial({ color: 0x8a6a4e, roughness: 0.9 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.66, 0.3), cloth);
    body.position.y = 1.12; g.add(body);
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.4, 0.34), gear);
    vest.position.y = 1.2; g.add(vest);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), skin);
    head.position.y = 1.62; g.add(head);
    const helm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.28), gear);
    helm.position.y = 1.73; g.add(helm);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.8, 0.2), cloth);
    legL.position.set(-0.13, 0.4, 0); g.add(legL);
    const legR = legL.clone(); legR.position.x = 0.13; g.add(legR);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.16), cloth);
    armL.position.set(-0.33, 1.15, -0.04); g.add(armL);
    const armR = armL.clone(); armR.position.x = 0.33; g.add(armR);
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.6), gear);
    gun.position.set(0.22, 1.24, -0.34); g.add(gun);

    /* 名字牌 */
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 64;
    const cx = cv.getContext('2d');
    cx.fillStyle = 'rgba(8,10,12,0.72)';
    cx.fillRect(0, 0, 256, 64);
    cx.fillStyle = '#8fe0a8';
    cx.font = 'bold 28px Consolas, monospace';
    cx.textAlign = 'center';
    cx.fillText(p.name.slice(0, 14), 128, 42);
    const tex = new THREE.CanvasTexture(cv);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    tag.scale.set(1.6, 0.4, 1);
    tag.position.y = 2.12;
    g.add(tag);

    p.mesh = g; p.tag = tag;
    if (typeof scene !== 'undefined' && scene) scene.add(g);
    return g;
  },

  /* 每帧调用 */
  tick: function (dt) {
    if (this.status !== 'on') return;
    const now = Date.now();
    /* 清理掉线 */
    this.peers.forEach(function (p, id) {
      if (now - p.t > 8000) Online.dropPeer(id);
    });

    /* 广播自己 */
    this.pubT += dt;
    if (this.pubT > 0.1) {
      this.pubT = 0;
      if (typeof state !== 'undefined' && state === 'playing' && typeof P !== 'undefined' && P.alive) {
        this.publish('s', {
          p: [+P.pos.x.toFixed(2), +P.pos.y.toFixed(2), +P.pos.z.toFixed(2)],
          y: +P.yaw.toFixed(2), hp: Math.round(P.hp), kills: P.kills || 0,
          w: (typeof curDef === 'function' && curDef()) ? curDef().cn : ''
        });
      } else if (typeof state !== 'undefined') {
        this.publish('idle', { hp: Math.round(P.hp || 0) });
      }
    }

    /* 更新队友位置 */
    this.peers.forEach(function (p) {
      if (!p.mesh) Online.buildGhost(p);
      if (!p.mesh) return;
      const m = p.mesh;
      m.position.lerp(p.tv, Math.min(1, dt * 12));
      m.rotation.y = p.ty;
      const d = m.position.distanceTo(P.pos);
      m.visible = d < 220;
      p.tag.visible = d < 70;
    });
  },

  count: function () { return this.peers.size; }
};
window.Online = Online;
