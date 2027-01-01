from pathlib import Path

def rep(text, old, new, label):
    if new in text and old not in text:
        print('skip', label)
        return text
    if old not in text:
        raise SystemExit('anchor missing: ' + label)
    return text.replace(old, new, 1)

# ---- portal ----
p = Path('portal/index.html')
h = p.read_text(encoding='utf-8')

h = rep(h,
  '<span class="name">三角洲行动工具盒<span class="badge">v2.0</span></span>',
  '<span class="name">三角洲行动工具盒<span class="badge">v3.0</span></span>',
  'portal-badge')
h = rep(h,
  '<span class="desc">密码门数字、每日卡战备差价、装备搭配与倒卖收益，离线可用。</span>',
  '<span class="desc">六图密码门、卡战备方案、单件假账榜、改枪码、制造毛利与子弹收益，离线可用。</span>',
  'portal-desc')

dawn_card = '''      <a class="card" href="../dawn/index.html" target="_blank" rel="noopener">
        <span class="ico">FPS</span>
        <span class="name">黎明之下<span class="badge gold">v0.8 · PC 射击</span></span>
        <span class="desc">Unity 6 战术射击：搜打撤、拆弹、安全区撤离、核电站辐射区与跨年烟花，联机直连，自带安装包与绿色免安装包。</span>
        <span class="go">进入游戏页 →</span>
      </a>

'''
if '../dawn/index.html' not in h:
    anchor = '      <a class="card" href="../resources/index.html" target="_blank" rel="noopener">\n        <span class="ico">ALL</span>'
    if anchor not in h:
        raise SystemExit('anchor missing: portal-all-card')
    h = h.replace(anchor, dawn_card + anchor, 1)

h = rep(h,
  'https://github.com/xiaosa-dyd/xiaosa-dyd.github.io/releases/download/v1.0/DeltaForce-Toolbox-v2.0.exe',
  'https://github.com/xiaosa-dyd/xiaosa-dyd.github.io/releases/download/toolbox-v3.0/DeltaToolbox-v3.0.exe',
  'portal-dl-link')
h = rep(h,
  '<span class="t">三角洲行动工具盒 v2.0</span><span class="s">47.49 MB · 单文件 EXE · 离线可用</span>',
  '<span class="t">三角洲行动工具盒 v3.0</span><span class="s">47.50 MB · 单文件 EXE · 离线可用</span>',
  'portal-dl-text')

h = rep(h,
  '<a href="../resources/index.html" target="_blank" rel="noopener">全部资源</a>\n        <a href="../overview/index.html" target="_blank" rel="noopener">网站总览</a>',
  '<a href="../resources/index.html" target="_blank" rel="noopener">全部资源</a>\n        <a href="../dawn/index.html" target="_blank" rel="noopener">黎明之下</a>\n        <a href="../overview/index.html" target="_blank" rel="noopener">网站总览</a>',
  'portal-footer')
p.write_text(h, encoding='utf-8')

# ---- nav ----
n = Path('nav/index.html')
h = n.read_text(encoding='utf-8')
if '../dawn/index.html' not in h:
    row = '''    <a class="row" href="../dawn/index.html">
      <span class="n">11</span>
      <span class="main"><span class="name">黎明之下<span class="badge">v0.8 · Windows PC 射击</span></span><span class="desc">Unity 6 战术射击：搜打撤、拆弹爆破、2000×2000 安全区撤离、核电站五区辐射、跨年烟花工坊；18 把枪七大类、商店背包仓库特勤处、键位可自定义，局域网 / 直连联机，无人时派发互打人机。提供一键安装版与绿色免安装包。</span></span>
      <span class="go">进入游戏页 →</span>
    </a>
'''
    anchor = '      <span class="go">打开工具盒 →</span>\n    </a>\n  </nav>'
    if anchor not in h:
        raise SystemExit('anchor missing: nav-toolbox-row')
    h = h.replace(anchor, '      <span class="go">打开工具盒 →</span>\n    </a>\n' + row + '  </nav>', 1)
n.write_text(h, encoding='utf-8')

# ---- overview ----
o = Path('overview/index.html')
h = o.read_text(encoding='utf-8')
if '../dawn/index.html' not in h:
    entry = "  {cat:'游戏',name:'黎明之下 UNDER DAWN v0.8',desc:'Unity 6 战术射击：搜打撤、拆弹、安全区撤离、核电站辐射、跨年烟花，联机直连；安装版与绿色免安装包',url:'../dawn/index.html',short:'../dawn/index.html',state:'已发布'},\n"
    anchor = "  {cat:'总览',name:'XS 网站总览'"
    if anchor not in h:
        raise SystemExit('anchor missing: overview-overview-entry')
    h = h.replace(anchor, entry + anchor, 1)
h = rep(h, '15 个已发布入口', '17 个已发布入口', 'ov-meta')
h = rep(h, '共 <b id="siteCount">15</b> 个入口', '共 <b id="siteCount">17</b> 个入口', 'ov-count')
o.write_text(h, encoding='utf-8')
print('PATCH OK')
