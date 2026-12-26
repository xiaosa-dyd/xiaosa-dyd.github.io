/* 三角洲行动工具盒 v3.0 · 应用逻辑 */
(function(){
'use strict';
const M=window.DF_META, PW=window.DF_PASS, VAULT=window.DF_VAULT, TIPS=window.DF_TIPS;
const SETS=window.DF_SETS, CODES=window.DF_CODES, GUNS=window.DF_GUNS, STATIONS=window.DF_STATIONS;
const CRAFT=window.DF_CRAFT, AMMO=window.DF_AMMO, EXC=window.DF_EXCHANGE;
const $=s=>document.querySelector(s);
const fmt=n=>(n==null||n==='—')?'—':(typeof n==='number'?n.toLocaleString('en-US'):n);
const sg=n=>n>0?'pos':n<0?'neg':'dim';
const sgn=n=>(n>0?'+':'')+fmt(n);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

let toastT=null;
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),1500);}
function copy(text){
  try{
    if(navigator.clipboard&&window.isSecureContext){navigator.clipboard.writeText(text).then(()=>toast('已复制：'+text.slice(0,28)),()=>fallback(text));}
    else fallback(text);
  }catch(e){fallback(text);}
  function fallback(t){const a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();try{document.execCommand('copy');toast('已复制：'+t.slice(0,28));}catch(e){toast('复制失败，请手动选中');}a.remove();}
}

/* ---------- 总览 ---------- */
function renderOv(){
  const det=SETS.filter(s=>s.detail);
  const bestSave=SETS.slice().sort((a,b)=>b.save-a.save)[0];
  const maxDx=det.slice().sort((a,b)=>a.diff-b.diff)[0];
  const topCraft=CRAFT.filter(c=>c.h>0).sort((a,b)=>b.h-a.h)[0];
  const topAmmo=AMMO.filter(a=>a.lo>0).sort((a,b)=>b.lo-a.lo)[0];
  const minCost=SETS.slice().sort((a,b)=>a.cost-b.cost)[0];
  $('#p-ov').innerHTML=`
  <div class="grid g4" style="margin-bottom:12px">
    <div class="card"><h3>今日最低成本卡战备</h3><div class="kpi">${fmt(minCost.cost)}</div>
      <div class="sub">${minCost.tier} 档 · ${minCost.name} · 战备 ${fmt(minCost.zb)}</div></div>
    <div class="card"><h3>最大整套假账</h3><div class="kpi">${fmt(Math.abs(maxDx.diff))}</div>
      <div class="sub">${maxDx.tier} 档 · ${maxDx.name} · 成本 ${fmt(maxDx.cost)}</div></div>
    <div class="card"><h3>制造时利第一</h3><div class="kpi s">+${fmt(topCraft.h)}/h</div>
      <div class="sub">${esc(topCraft.n)} · 周期 ${topCraft.c} · 总利 +${fmt(topCraft.pr)}</div></div>
    <div class="card"><h3>子弹每格收益第一</h3><div class="kpi s">+${fmt(topAmmo.lo)}</div>
      <div class="sub">${esc(topAmmo.n)} · 现价 ${fmt(topAmmo.p)} · 值得买 ${fmt(topAmmo.worth)}</div></div>
  </div>

  <div class="grid g2" style="margin-bottom:12px">
    <div class="card"><h3>今日密码速览（${M.date}）</h3>
      <table><thead><tr><th>地图</th><th>密码</th><th>门槛战备</th><th>难度</th></tr></thead><tbody>
      ${PW.map(p=>`<tr><td>${p.map}</td><td class="mono pos" style="font-size:16px;letter-spacing:2px">${p.code}</td><td class="num">${p.th}</td><td class="dim">${p.risk}</td></tr>`).join('')}
      </tbody></table>
      <div class="note" style="margin-top:8px">保险箱固定码 <b class="mono pos">${VAULT.code}</b> · 摩斯门 5 声一数字 · AZ3 操作台解锁词「天下无核」</div>
    </div>
    <div class="card"><h3>今天怎么打（口径摘要）</h3>
      ${TIPS.map(t=>`<div style="margin-bottom:8px"><b class="amb">${t.t}</b><div class="note">${t.d}</div></div>`).join('')}
    </div>
  </div>

  <div class="card"><h3>五档卡战备最低成本对照</h3>
    <table><thead><tr><th>档位</th><th class="num">极致低价成本</th><th class="num">战备值</th><th class="num">假账</th><th class="num">比交易行省</th><th>备注</th></tr></thead><tbody>
    ${['112,500','187,500','550,000','600,000','780,000'].map(t=>{
      const s=SETS.find(x=>x.tier===t&&x.name==='极致低价');
      return `<tr><td>${t}</td><td class="num">${fmt(s.cost)}</td><td class="num">${fmt(s.zb)}</td><td class="num pos">${fmt(s.zb-s.cost)}</td><td class="num pos">${fmt(s.save)}</td><td class="dim">${t==='112,500'?'大坝 / 长弓 机密':t==='187,500'?'巴克什 / 航天 机密':t==='550,000'?'巴克什 绝密':t==='600,000'?'航天 绝密 / AZ3 超临界':'潮汐监狱 绝密'}</td></tr>`;}).join('')}
    </tbody></table>
    <div class="note" style="margin-top:8px">成本低 ≠ 随便进：档位是准入门槛，进图前确认战备值已过线（战备值按交易行口径算，不是按你花的钱）。</div>
  </div>`;
}

/* ---------- 密码门 ---------- */
function renderPw(){
  $('#p-pw').innerHTML=`
  <div class="toolbar">
    <span class="tag g">${M.date} 每日密码</span>
    <span class="tag">全服 0 点刷新</span>
    <button class="btn" id="copyPw">复制今日密码</button>
    <span class="sub">点密码数字可直接复制</span>
  </div>
  <div class="pw">
    ${PW.map(p=>`<div class="pwcard">
      <div class="pwmap">${p.map} <span class="tag">${p.mode}</span></div>
      <div class="pwcode" data-code="${p.code}" title="点击复制">${p.code}</div>
      <div class="pwpos">${p.pos}<br><span class="dim2">${p.tip}</span></div>
      <div class="pwfoot"><span>门槛 ${p.th}</span><span>风险 ${p.risk}</span></div>
    </div>`).join('')}
  </div>

  <div class="grid g2" style="margin-top:12px">
    <div class="card"><h3>固定码与特殊门</h3>
      <table><tbody>
        <tr><td>保险箱（所有图）</td><td class="mono pos" style="font-size:18px;letter-spacing:3px">${VAULT.code}</td><td class="dim">不随日期变</td></tr>
        <tr><td>摩斯密码门</td><td class="mono">${VAULT.morse}</td><td class="dim">听声输入</td></tr>
        <tr><td>AZ3 核设施操作台</td><td class="mono amb">天下无核</td><td class="dim">拼音输入</td></tr>
      </tbody></table>
      <div class="note" style="margin-top:8px">摩斯门：短音=点「·」，长音=杠「—」，每 5 声组成一位数字，共输 5 位；一组没听清就整组重听，别硬猜。</div>
    </div>
    <div class="card"><h3>纪律（血泪版）</h3>
      <div class="note">${VAULT.rules.map(r=>'· '+r).join('<br>')}</div>
    </div>
  </div>`;
  $('#copyPw').onclick=()=>copy(PW.map(p=>`${p.map} ${p.code}`).join(' / '));
  document.querySelectorAll('.pwcode').forEach(el=>el.onclick=()=>copy(el.dataset.code));
}

/* ---------- 套装精算 ---------- */
function itemDx(it){const eff=(it.ex!=null?it.ex:it.p);return it.zb-eff;}
function renderSets(){
  const tiers=['112,500','187,500','550,000','600,000','780,000'];
  $('#p-set').innerHTML=`
  <div class="toolbar">
    <span class="tag g">洲助手 军需处兑换口径 · 更新 ${M.date} 03:35</span>
    <span class="tag">40 套 / 5 档 × 4 风格</span>
    <button class="btn" id="expandAll">展开全部明细</button>
    <button class="btn" id="copySets">复制套装表</button>
    <span class="sub">点标题展开逐件明细 · 假账 = 战备值 − 实付成本</span>
  </div>
  ${tiers.map(t=>{
    const list=SETS.filter(s=>s.tier===t);
    return `<div class="card" style="margin-bottom:12px">
      <h3>${t} 档（${t==='112,500'?'大坝 / 长弓 · 机密':t==='187,500'?'巴克什 / 航天 · 机密':t==='550,000'?'巴克什 · 绝密':t==='600,000'?'航天 · 绝密 / AZ3 · 超临界':'潮汐监狱 · 绝密'}）</h3>
      ${list.map(s=>`
        <details class="setbox" data-id="${s.id}">
          <summary>
            <span class="sname">#${s.id} ${s.name}</span>
            <span class="tag ${s.name==='极致低价'?'g':''}">${s.detail?s.items.length+' 件':'整套速览'}</span>
            <span class="setsum">战备 <b>${fmt(s.zb)}</b> · 成本 <b>${fmt(s.cost)}</b> · 假账 <b class="pos">${fmt(s.zb-s.cost)}</b>${s.save?` · 比交易行省 <b class="pos">${fmt(s.save)}</b>`:''}</span>
          </summary>
          <div class="items">
          ${s.detail?`<table><thead><tr><th>装备</th><th>槽位 / 等级</th><th class="num">战备值</th><th class="num">行情价</th><th class="num">兑换成本</th><th class="num">单件假账</th><th>兑换 / 材料</th></tr></thead><tbody>
            ${s.items.map(it=>{
              const eff=it.ex!=null?it.ex:it.p, dx=it.zb-eff;
              return `<tr>
                <td>${esc(it.n)}</td><td class="dim">${esc(it.s)}</td>
                <td class="num">${fmt(it.zb)}</td><td class="num dim">${fmt(it.p)}</td>
                <td class="num">${it.ex!=null?fmt(it.ex):'—'}</td>
                <td class="num ${sg(dx)}">${sgn(dx)}</td>
                <td class="mat">${it.dept?`<span class="tag">${it.dept}</span>${it.lim||''}`:''}${it.mats?`<br>${esc(it.mats)}`:''}</td>
              </tr>`;}).join('')}
            <tr><td colspan="2"><b>合计</b></td><td class="num"><b>${fmt(s.items.reduce((a,b)=>a+b.zb,0))}</b></td>
            <td class="num dim">${fmt(s.items.reduce((a,b)=>a+b.p,0))}</td>
            <td class="num">${fmt(s.items.reduce((a,b)=>a+(b.ex!=null?b.ex:b.p),0))}</td>
            <td class="num pos"><b>${sgn(s.zb-s.items.reduce((a,b)=>a+(b.ex!=null?b.ex:b.p),0))}</b></td><td class="mat">页面整套值 ${fmt(s.zb)} / ${fmt(s.cost)}</td></tr>
          </tbody></table>`:`<div class="note">该方案为军需处一键套（整套战备 ${fmt(s.zb)} / 成本 ${fmt(s.cost)} / 假账 ${fmt(s.diff)}），逐件清单以游戏内军需处「卡战备」预设为准；同档位可直接用「极致低价 / 鼠鼠跑刀」的逐件表配。</div>`}
          </div>
        </details>`).join('')}
    </div>`;}).join('')}`;
  $('#expandAll').onclick=()=>{const all=[...document.querySelectorAll('#p-set details')];const open=all.some(d=>!d.open);all.forEach(d=>d.open=open);};
  $('#copySets').onclick=()=>copy(SETS.map(s=>`${s.tier}\t${s.name}\t战备${s.zb}\t成本${s.cost}\t假账${s.diff}`).join('\n'));
}

/* ---------- 假账 / 兑换 ---------- */
function renderDx(){
  const rows=[];
  SETS.filter(s=>s.detail).forEach(s=>s.items.forEach(it=>{
    const eff=(it.ex!=null?it.ex:it.p); rows.push({n:it.n,zb:it.zb,cost:eff,dx:it.zb-eff,tier:s.tier,set:s.name});
  }));
  const uniq={}; rows.forEach(r=>{const k=r.n;if(!uniq[k]||uniq[k].dx<r.dx)uniq[k]=r;});
  const rank=Object.values(uniq).sort((a,b)=>b.dx-a.dx).slice(0,22);
  $('#p-dx').innerHTML=`
  <div class="grid g2" style="margin-bottom:12px">
    <div class="card"><h3>假账计算器</h3>
      <div class="calc">
        <label>装备战备值<input type="number" id="czb" value="104291" style="width:150px"></label>
        <label>实际成本<input type="number" id="ccost" value="49849" style="width:150px"></label>
        <div><div class="sub">假账</div><output id="cdx" class="pos">0</output></div>
      </div>
      <div class="note" style="margin-top:8px">口径：战备值按交易行估值算，成本按军需处材料价 / 你的买入价算。差价越大，进门槛越省真钱。</div>
    </div>
    <div class="card"><h3>单件假账榜（当日装备池）</h3>
      <div class="scroll" style="max-height:330px"><table><thead><tr><th>装备</th><th class="num">战备值</th><th class="num">成本</th><th class="num">假账</th></tr></thead><tbody>
      ${rank.map(r=>`<tr><td>${esc(r.n)}<div class="mat">${r.tier} · ${r.set}</div></td><td class="num">${fmt(r.zb)}</td><td class="num dim">${fmt(r.cost)}</td><td class="num pos">${sgn(r.dx)}</td></tr>`).join('')}
      </tbody></table></div>
    </div>
  </div>
  <div class="card"><h3>军需处兑换清单（今日价差）</h3>
    <table><thead><tr><th>兑换物</th><th>部门</th><th class="num">兑换成本</th><th class="num">交易行现价</th><th class="num">差价</th><th class="num">每格收益</th></tr></thead><tbody>
    ${EXC.sort((a,b)=>b.diff-a.diff).map(e=>`<tr><td>${esc(e.n)}</td><td class="dim">${e.dept}</td><td class="num">${fmt(e.cost)}</td><td class="num">${fmt(e.now)}</td><td class="num ${sg(e.diff)}">${sgn(e.diff)}</td><td class="num ${e.per&&e.per!=='—'?'pos':'dim'}">${e.per||'—'}</td></tr>`).join('')}
    </tbody></table>
    <div class="note" style="margin-top:8px">子弹兑换看「每格收益」而不是单发差价：一格子 60 发，格子价差才是你实际到手。R93 / 夜视头 / 头盔维修包属于高价件，占仓但单次利润大。</div>
  </div>`;
  const upd=()=>{const zb=+$('#czb').value||0,c=+$('#ccost').value||0,d=zb-c;const o=$('#cdx');o.textContent=(d>0?'+':'')+fmt(d);o.className=sg(d);};
  $('#czb').oninput=upd;$('#ccost').oninput=upd;upd();
}

/* ---------- 枪械库 ---------- */
function renderGun(){
  $('#p-gun').innerHTML=`
  <div class="toolbar">
    <input type="search" id="gq" placeholder="搜枪名 / 类型，例如 QCQ171、狙击">
    <span class="tag g">交易行裸枪参考价 + 战备值</span>
    <button class="btn" id="copyGun">复制枪价表</button>
    <span class="sub">裸枪价取 12-26 交易行/自造成品现价；战备值为该枪在卡战备套装里的估值</span>
  </div>
  <div class="card"><table id="gtab"><thead><tr><th>枪械</th><th>类型</th><th class="num">裸枪参考价</th><th class="num">战备值</th><th class="num">假账</th><th>备注</th></tr></thead><tbody>
  ${GUNS.map(g=>{const dx=g.zb?g.zb-g.price:null;return `<tr data-k="${esc(g.n+g.cat)}">
    <td><b>${esc(g.n)}</b></td><td class="dim">${g.cat}</td>
    <td class="num">${fmt(g.price)}</td><td class="num">${g.zb?fmt(g.zb):'—'}</td>
    <td class="num ${dx==null?'dim':sg(dx)}">${dx==null?'—':sgn(dx)}</td>
    <td class="mat">${esc(g.note)}</td></tr>`;}).join('')}
  </tbody></table></div>
  <div class="note" style="margin-top:10px">用法：先用裸枪价判断这把枪值不值得当主武器，再看「改装方案」里丐版 / 半改 / 满改的整枪造价。差价 = 战备值 − 裸枪价，就是这把枪自带的假账底子。</div>`;
  $('#gq').oninput=e=>{const k=e.target.value.trim().toLowerCase();document.querySelectorAll('#gtab tbody tr').forEach(tr=>{tr.style.display=tr.dataset.k.toLowerCase().includes(k)?'':'none';});};
  $('#copyGun').onclick=()=>copy(GUNS.map(g=>`${g.n}\t${g.cat}\t${g.price}\t${g.zb||'-'}`).join('\n'));
}

/* ---------- 改装方案 ---------- */
function renderMod(){
  const guns=[...new Set(CODES.map(c=>c.gun))];
  $('#p-mod').innerHTML=`
  <div class="toolbar">
    <input type="search" id="mq" placeholder="搜枪名 / 改枪码">
    <button class="btn pri" id="copyAllCodes">复制全部改枪码</button>
    <span class="tag g">${CODES.length} 条方案 · upx8 码库（12-26）</span>
    <span class="sub">点改枪码直接复制，进游戏「改枪 → 导入方案」粘贴</span>
  </div>
  <div class="toolbar" id="chips">
    <button class="btn" data-g="">全部</button>
    ${guns.map(g=>`<button class="btn" data-g="${esc(g)}">${esc(g)}</button>`).join('')}
  </div>
  <div class="card scroll" style="max-height:calc(100vh - 300px)">
  <table id="mtab"><thead><tr><th>枪械</th><th>档位</th><th class="num">整枪造价</th><th>瞄具</th><th>弹夹</th><th>改枪码</th><th>说明</th></tr></thead><tbody>
  ${CODES.map(c=>`<tr data-g="${esc(c.gun)}" data-k="${esc(c.gun+c.code+c.tier)}">
    <td><b>${esc(c.gun)}</b><div class="mat">${c.cat}</div></td>
    <td><span class="tag ${c.tier==='丐版'?'g':c.tier==='满改'?'a':''}">${c.tier}</span></td>
    <td class="num">${c.price==='—'?'—':c.price}</td>
    <td class="dim">${c.sight}${c.range?`<div class="mat">${c.range}</div>`:''}</td>
    <td class="dim">${c.mag}</td>
    <td><span class="code" data-code="${c.code}">${c.code}</span></td>
    <td class="mat">${esc(c.note)}</td></tr>`).join('')}
  </tbody></table></div>
  <div class="note" style="margin-top:10px">造价是「整枪 + 全套配件」的市场价合计，不是裸枪价；同价位优先选「镜 + 消音」齐的档位，假账更高、实战更稳。改枪码会随赛季版本失效，导入失败就换同枪另一档。</div>`;
  document.querySelectorAll('#mtab .code').forEach(el=>el.onclick=()=>copy(el.dataset.code));
  document.querySelectorAll('#chips button').forEach(b=>b.onclick=()=>{
    document.querySelectorAll('#chips button').forEach(x=>x.classList.remove('pri'));
    b.classList.add('pri');
    const g=b.dataset.g;
    document.querySelectorAll('#mtab tbody tr').forEach(tr=>{tr.style.display=(!g||tr.dataset.g===g)?'':'none';});
  });
  $('#mq').oninput=e=>{const k=e.target.value.trim().toLowerCase();
    document.querySelectorAll('#mtab tbody tr').forEach(tr=>{tr.style.display=tr.dataset.k.toLowerCase().includes(k)?'':'none';});};
  $('#copyAllCodes').onclick=()=>copy(CODES.map(c=>`${c.gun} ${c.tier} ${c.price} ${c.code}`).join('\n'));
}

/* ---------- 特勤处制造 ---------- */
function renderCf(){
  const pos=CRAFT.filter(c=>c.h>0).length;
  $('#p-cf').innerHTML=`
  <div class="grid g4" style="margin-bottom:12px">
    ${STATIONS.map(s=>`<div class="card"><h3>${s.name} · ${s.lv}</h3><div class="kpi s pos">${s.hourly}/h</div>
      <div class="sub">${esc(s.item)} · 单轮总利 ${s.total}</div></div>`).join('')}
  </div>
  <div class="toolbar">
    <input type="search" id="cq" placeholder="搜成品名">
    <button class="btn pri" id="onlyPos">只看盈利（${pos}/${CRAFT.length}）</button>
    <button class="btn" id="copyCf">复制制造表</button>
    <span class="tag g">跑刀 211 行 · 12-26 03:00 快照</span>
    <span class="sub">时利 = 总利润 ÷ 周期（小时）；系数 &lt; 1 说明有工时损耗</span>
  </div>
  <div class="card scroll" style="max-height:calc(100vh - 300px)">
  <table id="ctab"><thead><tr><th data-s="n">成品</th><th data-s="c">周期</th><th class="num" data-s="p">成品现价</th><th class="num" data-s="m">材料成本</th><th class="num" data-s="co">完工系数</th><th class="num" data-s="pr">总利润</th><th class="num" data-s="h">每小时 ⬍</th></tr></thead><tbody>
  ${CRAFT.slice().sort((a,b)=>b.h-a.h).map(c=>`<tr data-k="${esc(c.n)}" data-pos="${c.h>0?1:0}">
    <td>${esc(c.n)}${c.tag?` <span class="tag ${c.tag.includes('红利')?'a':''}">${c.tag}</span>`:''}</td>
    <td class="dim mono">${c.c}</td><td class="num">${c.p?fmt(c.p):'—'}</td><td class="num dim">${c.m?fmt(c.m):'—'}</td>
    <td class="num dim">${c.co?c.co.toFixed(3):'—'}</td>
    <td class="num ${sg(c.pr)}">${c.pr?sgn(c.pr):'—'}</td>
    <td class="num ${sg(c.h)}"><b>${sgn(c.h)}</b></td></tr>`).join('')}
  </tbody></table></div>
  <div class="note" style="margin-top:10px">今天别碰：M249（−832/h）、先进白热成像战斗瞄准镜（−15,025/h）、耀斑战术手电（−14,787/h）、CR棱镜阻手器（−11,694/h）。挂单前先看成品现价有没有跌破材料成本。</div>`;
  const sortBy=(k,dir)=>{const tb=document.querySelector('#ctab tbody');
    [...tb.rows].sort((a,b)=>{const A=CRAFT.find(x=>x.n===a.dataset.k),B=CRAFT.find(x=>x.n===b.dataset.k);
      const va=k==='c'?A.c:B.c, vb=k==='c'?B.c:A.c;
      if(k==='c') return (vb-A.c)-(va-B.c);
      return dir*(A[k]-B[k]);}).forEach(r=>tb.appendChild(r));};
  let dir=-1;
  document.querySelectorAll('#ctab th[data-s]').forEach(th=>{
    th.onclick=()=>{const k=th.dataset.s;dir=-dir;
      const tb=document.querySelector('#ctab tbody');
      const rows=[...tb.rows].sort((a,b)=>{const A=CRAFT.find(x=>x.n===a.dataset.k),B=CRAFT.find(x=>x.n===b.dataset.k);
        if(k==='c'){const pa=parseFloat(A.c),pb=parseFloat(B.c);return dir*(pa-pb);} return dir*(A[k]-B[k]);});
      rows.forEach(r=>tb.appendChild(r));};
  });
  $('#cq').oninput=e=>{const k=e.target.value.trim().toLowerCase();document.querySelectorAll('#ctab tbody tr').forEach(tr=>{tr.style.display=tr.dataset.k.toLowerCase().includes(k)?'':'none';});};
  let only=false;
  $('#onlyPos').onclick=()=>{only=!only;$('#onlyPos').classList.toggle('pri',only);
    document.querySelectorAll('#ctab tbody tr').forEach(tr=>{if(only&&tr.dataset.pos==='0')tr.style.display='none';else tr.style.display='';});};
  $('#copyCf').onclick=()=>copy(CRAFT.filter(c=>c.h>0).sort((a,b)=>b.h-a.h).map(c=>`${c.n}\t${c.c}\t${c.p}\t${c.m}\t${c.h}/h`).join('\n'));
}

/* ---------- 子弹倒卖 ---------- */
function renderAm(){
  $('#p-am').innerHTML=`
  <div class="toolbar">
    <input type="search" id="aq" placeholder="搜子弹，例如 7.62 / AP">
    <button class="btn pri" id="onlyBuy">只看值得买</button>
    <button class="btn" id="copyAm">复制子弹表</button>
    <span class="tag g">62 品种 · 12-26 03:00</span>
    <span class="sub">每格 = 60 发；每格预期收益已扣 13% 交易税</span>
  </div>
  <div class="card scroll" style="max-height:calc(100vh - 420px);margin-bottom:12px">
  <table id="atab"><thead><tr><th>子弹</th><th class="num">现价</th><th class="num">30日</th><th class="num">稳妥卖价（天/占比）</th><th class="num">冲高卖价</th><th class="num">盈利买价</th><th class="num">值得买价</th><th class="num">每格预期</th><th>位置</th></tr></thead><tbody>
  ${AMMO.map(a=>`<tr data-k="${esc(a.n)}" data-buy="${a.lo>0?1:0}">
    <td><b>${esc(a.n)}</b></td>
    <td class="num">${fmt(a.p)}</td>
    <td class="num ${a.chg.startsWith('+')?'pos':'neg'}">${a.chg}</td>
    <td class="num">${fmt(a.safe)}<span class="mat"> ${a.sd}天/${a.up}%</span></td>
    <td class="num dim">${fmt(a.high)}<span class="mat"> ${a.hd}天</span></td>
    <td class="num amb">${fmt(a.buy)}</td>
    <td class="num blu">${fmt(a.worth)}</td>
    <td class="num ${a.lo>0?'pos':'neg'}">${sgn(a.lo)}~${sgn(a.hi)}</td>
    <td class="mat">${a.d}</td></tr>`).join('')}
  </tbody></table></div>

  <div class="card"><h3>军需处兑换 · 子弹专档（按每格收益排）</h3>
    <table><thead><tr><th>品种</th><th class="num">兑换成本</th><th class="num">现价</th><th class="num">单发差价</th><th class="num">每格</th><th class="num">目标价 / 空间</th></tr></thead><tbody>
    ${EXC.filter(e=>e.dept.includes('子弹')).map(e=>`<tr><td>${esc(e.n)}</td><td class="num">${fmt(e.cost)}</td><td class="num">${fmt(e.now)}</td><td class="num ${sg(e.diff)}">${sgn(e.diff)}</td><td class="num pos">${e.per}</td><td class="dim">—</td></tr>`).join('')}
    </tbody></table>
    <div class="note" style="margin-top:8px">实操顺序：先在军需处按「每格收益」从高到低兑（SS193 / CINDER / 9x19 RIP / 8.5 鹿弹），再挂稳妥卖价（4 天内成交率高），别贪冲高价，冲高那条 5~9 天的单大概率砸手里。</div>
  </div>`;
  $('#aq').oninput=e=>{const k=e.target.value.trim().toLowerCase();document.querySelectorAll('#atab tbody tr').forEach(tr=>{tr.style.display=tr.dataset.k.toLowerCase().includes(k)?'':'none';});};
  let only=false;
  $('#onlyBuy').onclick=()=>{only=!only;$('#onlyBuy').classList.toggle('pri',only);
    document.querySelectorAll('#atab tbody tr').forEach(tr=>{if(only&&tr.dataset.buy==='0')tr.style.display='none';else tr.style.display='';});};
  $('#copyAm').onclick=()=>copy(AMMO.filter(a=>a.lo>0).map(a=>`${a.n}\t现价${a.p}\t值得买${a.worth}\t每格${a.lo}`).join('\n'));
}

/* ---------- 存档 ---------- */
const KEY='df_box_v3';
function getStore(){try{return JSON.parse(localStorage.getItem(KEY)||'{}');}catch(e){return {};}}
function setStore(o){try{localStorage.setItem(KEY,JSON.stringify(o));}catch(e){}}
function brief(){
  const best=SETS.filter(s=>s.detail).sort((a,b)=>a.cost-b.cost)[0];
  const tc=CRAFT.filter(c=>c.h>0).sort((a,b)=>b.h-a.h)[0];
  const ta=AMMO.filter(a=>a.lo>0).sort((a,b)=>b.lo-a.lo)[0];
  return `【三角洲行动工具盒 ${M.date}】\n密码：${PW.map(p=>p.map+' '+p.code).join(' / ')}\n保险箱：${VAULT.code}\n最省套装：${best.tier} 档 ${best.name} 成本 ${fmt(best.cost)} / 战备 ${fmt(best.zb)}（假账 ${fmt(best.diff)}）\n制造首选：${tc.n} ${tc.h}/h（${tc.c}）\n子弹首选：${ta.n} 值得买 ${fmt(ta.worth)}，每格 ${fmt(ta.lo)}`;
}
function renderMemo(){
  const st=getStore();
  $('#p-memo').innerHTML=`
  <div class="grid g2">
    <div class="card"><h3>我的笔记 / 跑图记录</h3>
      <textarea id="memo" style="width:100%;height:260px;resize:vertical" placeholder="记录今天的出货、被埋点、下一把想试的套装…">${esc(st.memo||'')}</textarea>
      <div class="toolbar" style="margin-top:8px">
        <button class="btn pri" id="saveMemo">保存</button>
        <button class="btn" id="clearMemo">清空</button>
        <span class="sub">保存在本机（localStorage），换机器不同步</span>
      </div>
    </div>
    <div class="card"><h3>一键战报</h3>
      <pre id="brief" style="white-space:pre-wrap;font-family:var(--mono);font-size:12.5px;color:var(--dim);background:#0b1310;border:1px solid var(--line);border-radius:8px;padding:10px">${esc(brief())}</pre>
      <div class="toolbar"><button class="btn" id="copyBrief">复制战报</button>
      <span class="sub">直接粘到群里当每日播报</span></div>
      <div class="hr"></div>
      <h3>数据说明</h3>
      <div class="note">版本 ${M.version} · 数据日期 ${M.date} · 更新 ${M.updated}<br>
      ${M.sources.map(s=>'· '+s).join('<br>')}</div>
    </div>
  </div>`;
  $('#saveMemo').onclick=()=>{const o=getStore();o.memo=$('#memo').value;setStore(o);toast('已保存到本机');};
  $('#clearMemo').onclick=()=>{if(confirm('清空笔记？')){$('#memo').value='';const o=getStore();o.memo='';setStore(o);toast('已清空');}};
  $('#copyBrief').onclick=()=>copy(brief());
}

/* ---------- 导航 ---------- */
const R={ov:renderOv,pw:renderPw,set:renderSets,dx:renderDx,gun:renderGun,mod:renderMod,cf:renderCf,am:renderAm,memo:renderMemo};
const order=['ov','pw','set','dx','gun','mod','cf','am','memo'];
function go(p){
  document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.p===p));
  document.querySelectorAll('.page').forEach(s=>s.classList.toggle('on',s.id==='p-'+p));
  document.querySelector('main').scrollTop=0;
  const st=getStore();st.last=p;setStore(st);
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>go(b.dataset.p));
document.addEventListener('keydown',e=>{
  if(/input|textarea/i.test(e.target.tagName))return;
  const n=parseInt(e.key,10); if(n>=1&&n<=9) go(order[n-1]);
});
$('#hdate').textContent=M.date;
$('#hupd').textContent=M.updated.slice(11);
$('#hseason').textContent=M.season;
$('#hleft').textContent=M.daysLeft;
Object.keys(R).forEach(k=>{try{R[k]();}catch(e){console.error(k,e);}});
const last=getStore().last; go(order.includes(last)?last:'ov');
})();
