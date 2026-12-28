import { icon, toast, esc, download, svgToPng } from './ui.js'

const rad = Math.PI / 180
const cap = (x, lo, hi) => Math.min(hi, Math.max(x, lo))
const round2 = x => Number(x.toFixed(2))
const font = 'Arial, Microsoft YaHei, sans-serif'
const p2 = (x, y) => `${round2(x)},${round2(y)}`

function cursorPoint(svg, e) {
  const point = svg.createSVGPoint()
  point.x = e.clientX
  point.y = e.clientY
  return point.matrixTransform(svg.getScreenCTM().inverse())
}

async function saveDiagram(svg, file) {
  try {
    const clone = svg.cloneNode(true)
    clone.querySelectorAll('[data-editor]').forEach(el => el.remove())
    clone.removeAttribute('class')
    clone.setAttribute('width', svg.viewBox.baseVal.width)
    clone.setAttribute('height', svg.viewBox.baseVal.height)
    const img = await svgToPng(clone, 3, '#fff')
    download(img, file + '.png')
  } catch {
    toast('未能生成图片，请在电脑浏览器中重试')
  }
}

// The two scales share 30 divisions. A reading always represents one complete tick.
const instruments = [
  {name: '电流表', unit: 'A', ranges: [0.6, 3]},
  {name: '电压表', unit: 'V', ranges: [3, 15]}
]
const mx = 360, my = 318
function dialPoint(tick, radius) {
  const a = (tick * 4 - 60) * rad
  return [mx + Math.sin(a) * radius, my - Math.cos(a) * radius]
}
const dialXY = (tick, radius) => p2(...dialPoint(tick, radius))

function dialMarkup(type, range) {
  const device = instruments[type]
  const low = device.ranges[0], high = device.ranges[1]
  let ticks = ''
  for (let i = 0; i <= 30; i++) {
    const major = i % 5 === 0
    ticks += `<path d="M${dialXY(i,250)}L${dialXY(i,major?218:233)}" stroke="#344758" stroke-width="${major?2.7:1.55}" />`
    if (major) {
      for (let r = 0; r < 2; r++) {
        const [x, y] = dialPoint(i, r ? 276 : 195)
        const label = round2(i * device.ranges[r] / 30)
        ticks += `<text x="${x}" y="${y+8}" font-size="23" font-weight="${r===range?700:500}" fill="${r===range?'#047467':'#637482'}">${label}</text>`
      }
    }
  }
  const posts = ['−', String(low), String(high)].map((label, i) => {
    const x = 178 + 182 * i
    const active = i === range+1
    return `<g transform="translate(${x} 397)" ${i ? `data-terminal="${i-1}" style="cursor:pointer"` : ''}>
      <rect x="-65" y="-34" width="130" height="92" fill="transparent"/>
      ${active ? '<circle r="30" fill="#e1f5ef" stroke="#078577" stroke-width="4"/>' : ''}
      <circle r="23" fill="${i ? '#ca4445' : '#304253'}" stroke="${i?'#982f30':'#1f303b'}" stroke-width="2"/>
      <circle r="12" fill="#f0e6cd" stroke="#ffffff" stroke-width="2"/>
      <circle r="7" fill="#443d36"/>
      <text y="54" font-weight="700" font-size="21" fill="${active?'#047467':'#344758'}">${label}</text>
    </g>`
  }).join('')
  return `<g font-family="${font}" text-anchor="middle">
    <rect x="30" y="8" width="660" height="460" rx="27" fill="#c5d1d7"/>
    <rect x="30" y="4" width="660" height="458" rx="27" fill="#eaf0f3" stroke="#afc0c9" stroke-width="1.5"/>
    <rect x="49" y="20" width="622" height="331" rx="17" fill="#fff" stroke="#a9bbc3" stroke-width="2"/>
    <path d="M${dialXY(0,250)}A250 250 0 0 1 ${dialXY(30,250)}" fill="none" stroke="#344758" stroke-width="2"/>
    ${ticks}
    <text x="${mx}" y="206" font-size="54" font-weight="600" fill="#223b4c">${device.unit}</text>
    <path d="M342 223h36M342 230h10m3 0h10m3 0h10" stroke="#365067" stroke-width="3"/>
    <g data-pointer>
      <path d="M360 331V66" stroke="#c94639" stroke-width="3.3"/>
      <path d="M356 76L360 58L364 76Z" fill="#c94639"/>
    </g>
    <circle cx="360" cy="318" r="20" fill="#304454"/>
    <circle cx="360" cy="318" r="10.5" fill="#bacecf"/>
    <path d="M353 318h14" stroke="#485c65" stroke-width="3.5"/>
    ${posts}
    <g fill="#c2cfd6" stroke="#95a8b1" stroke-width="1.6">
      <circle cx="76" cy="423" r="10"/><circle cx="644" cy="423" r="10"/>
      <path d="M71 418l10 10M639 428l10-10" stroke-width="2.5"/>
    </g>
  </g>`
}

export function meter(root) {
  let type = 0, range = 0, tick = 18, revealed = false
  const get = selector => root.querySelector(selector)
  root.innerHTML = `<div class="split phys-box">
    <section class="panel stack">
      <h2 class="section-title">仪表设置</h2>
      <div class="field">仪表类型
        <div class="seg phys-seg" data-modes><button>电流表</button><button>电压表</button></div>
      </div>
      <div class="field">量程
        <div class="seg phys-seg" data-ranges><button></button><button></button></div>
      </div>
      <div class="field">指针位置
        <div class="phys-slider">
          <button class="btn sm" data-down aria-label="减小一格">${icon('minus',16)}</button>
          <input type="range" aria-label="指针位置" min="0" max="30" step="1" data-tick>
          <button class="btn sm" data-up aria-label="增大一格">${icon('plus',16)}</button>
        </div>
      </div>
      <button class="btn soft" data-random>${icon('shuffle',16)}随机出题</button>
      <div class="phys-divider"></div>
      <div class="phys-quiz" aria-live="polite">
        <strong data-answer></strong>
        <p class="muted" data-explain></p>
        <button class="btn primary" data-reveal></button>
      </div>
    </section>
    <section class="panel stack phys-display">
      <div class="between">
        <h2 class="section-title" data-meter-title></h2>
        <button class="btn sm" data-png>${icon('download',16)}下载图片</button>
      </div>
      <svg xmlns="http://www.w3.org/2000/svg" class="phys-meter" viewBox="0 0 720 472" role="img" aria-label="可调指针的双量程仪表"></svg>
      <p class="hint">拖动指针改变示数。点击另一个红色接线柱切换量程，观察指针不动时读数如何变化。</p>
    </section>
  </div>`
  const svg = get('.phys-meter')
  const tickSlider = get('[data-tick]')
  function update() {
    get('[data-pointer]').setAttribute('transform', `rotate(${tick*4-60} ${mx} ${my})`)
    tickSlider.value = tick
    get('[data-down]').disabled = tick === 0
    get('[data-up]').disabled = tick === 30
    const inst = instruments[type]
    const max = inst.ranges[range]
    const step = max / 30
    const u = inst.unit
    get('[data-answer]').textContent = revealed ? `${(tick * step).toFixed(step < 0.1 ? 2 : 1)} ${u}` : '读数是多少？'
    get('[data-answer]').classList.toggle('phys-unset', !revealed)
    get('[data-explain]').textContent = revealed
      ? `每小格 ${max} ÷ 30 = ${round2(step)} ${u}。指针从零刻度起偏转了 ${tick} 格。`
      : `先看量程，再读${range?'外':'内'}圈刻度，注意每小格表示的数值。`
    const btn = get('[data-reveal]')
    if (btn.getAttribute('aria-expanded') !== String(revealed)) {
      btn.setAttribute('aria-expanded', String(revealed))
      btn.innerHTML = revealed ? icon('eye-off',16) + '隐藏读数' : icon('eye',16) + '显示读数'
    }
  }
  function redraw() {
    const inst = instruments[type]
    revealed = false
    get('[data-meter-title]').textContent = `${inst.name} · 0–${inst.ranges[range]} ${inst.unit}`
    for (const [selector, current] of [['[data-modes]', type], ['[data-ranges]', range]]) {
      Array.from(get(selector).children).forEach((btn,i) => {
        btn.setAttribute('aria-pressed', String(i===current))
        btn.classList.toggle('active', i===current)
        if (selector==='[data-ranges]') btn.textContent = `0–${inst.ranges[i]} ${inst.unit}`
      })
    }
    svg.innerHTML = dialMarkup(type, range)
    update()
  }
  Array.from(get('[data-modes]').children).forEach((btn,i) => {
    btn.onclick = () => { type = i; redraw() }
  })
  Array.from(get('[data-ranges]').children).forEach((btn,i) => {
    btn.onclick = () => { range = i; redraw() }
  })
  get('[data-reveal]').onclick = () => { revealed = !revealed; update() }
  get('[data-random]').onclick = () => {
    tick = (cap(tick, 1, 29) + Math.floor(Math.random() * 28)) % 29 + 1
    revealed = false
    update()
  }
  tickSlider.oninput = () => { tick = Number(tickSlider.value); update() }
  get('[data-down]').onclick = () => { tick = cap(tick-1,0,30); update() }
  get('[data-up]').onclick = () => { tick = cap(tick+1,0,30); update() }
  get('[data-png]').onclick = () => saveDiagram(svg, instruments[type].name+'读数练习')
  function position(p) {
    const a = Math.atan2(p.x-mx, my-p.y)/rad
    tick = cap(Math.round((a + 60)/4),0,30)
    update()
  }
  svg.onpointerdown = e => {
    if (e.button !== 0 || !e.isPrimary) return
    const post = e.target.closest('[data-terminal]')
    if (post) { range = Number(post.dataset.terminal); redraw(); return }
    const p = cursorPoint(svg, e)
    if (p.y >= my || Math.hypot(p.x-mx,p.y-my) < 22) return
    svg.setPointerCapture(e.pointerId)
    position(p)
  }
  svg.onpointermove = e => {
    if (!svg.hasPointerCapture(e.pointerId)) return
    const p = cursorPoint(svg, e)
    if (p.y < my) position(p)
  }
  redraw()
}

const palette = ['#d74938','#2864c6','#078271','#814fc4','#be6a18','#24374b']
const shadeNames = ['红','蓝','绿','紫','橙','黑']
const cx = 330, cy = 235
const scenes = ['水平面','斜面','悬挂','质点']
function sceneArrows(scene, angle) {
  const group = [{text:'G', angle:270, len:154, color:0}]
  if (scene===0) group.push({text:'Fₙ',angle:90,len:154,color:1})
  if (scene===1) {
    group.push(
      {text:'Fₙ',angle:90+angle,len:Math.round(154*Math.cos(angle*rad)),color:1},
      {text:'f',angle,len:Math.round(154*Math.sin(angle*rad)),color:2}
    )
    group.forEach((force,i) => { force.slot=i })
  }
  if (scene===2) group.push({text:'T',angle:90,len:154,color:1})
  if (scene===3) return [{text:'F₁',angle:35,len:146,color:1},{text:'F₂',angle:180,len:125,color:2}]
  return group
}
function sceneMarkup(scene, angle) {
  if (scene===3) return ''
  if (scene===2) return `<g stroke="#586d79" stroke-width="2.7">
    <path d="M192 10H468V26H192Z" fill="url(#phys-hatch)" stroke="none"/>
    <path d="M192 26H468M330 26V188"/>
    <circle cx="330" cy="26" r="4" fill="#586d79"/>
    <circle cx="330" cy="235" r="47" fill="#d8eee9" stroke="#428e87"/>
  </g>`
  const a = scene === 1 ? angle : 0
  const sn = Math.sin(a*rad), cs = Math.cos(a*rad)
  const left = a ? Math.min(262,(200-40*cs)/sn) : 262
  const right = a ? Math.min(262,(204+40*cs)/sn) : 262
  const x = cx-left*cs+40*sn, y = cy+left*sn+40*cs
  return `<g transform="translate(${cx} ${cy}) rotate(${-a})">
    <rect x="${-left}" y="40" width="${left+right}" height="12" fill="url(#phys-hatch)"/>
    <path d="M${-left} 40H${right}" stroke="#4f6473" stroke-width="3"/>
    <rect x="-55" y="-40" width="110" height="79" rx="4" fill="#daf2ed" stroke="#438f86" stroke-width="2.5"/>
    <path d="M-47 31H47" stroke="#bdded7" stroke-width="3"/>
  </g>
  ${a ? `<g transform="translate(${x} ${y})" stroke="#687d8e" stroke-width="1.8" fill="none">
    <path d="M0 0H121" stroke-dasharray="6 5"/>
    <path d="M56 0A56 56 0 0 0 ${p2(56*cs,-56*sn)}"/>
    <text x="81" y="22" stroke="none" fill="#425869" text-anchor="middle" font-size="18">${a}°</text>
  </g>` : ''}`
}

function forceDiagram({scene, angle, showGrid, showLabels, isolation, arrows, active}) {
  const layers = [], labels = [], labelRects = []
  for (const [idx, f] of arrows.entries()) {
    const dx = Math.cos(f.angle*rad), dy = -Math.sin(f.angle*rad)
    const tip = f.len
    const x = cx + dx*tip, y = cy + dy*tip, color = palette[f.color]
    layers.push(`<g transform="translate(${cx} ${cy}) rotate(${-f.angle})" stroke="${color}" fill="${color}" data-arrow="${idx}" style="cursor:grab">
      <path d="M0 0H${tip-15}" stroke-width="4.5"/>
      <path d="M${tip} 0l-19 -8 4 8 -4 8Z" stroke-linejoin="round"/>
      ${idx===active ? `<circle data-editor cx="${tip}" r="12" fill="none" opacity="0.85" stroke-width="1.7" stroke-dasharray="3 3"/>` : ''}
      <path data-editor d="M13 0H${tip}" stroke="transparent" stroke-width="18"/>
      <circle data-editor cx="${tip}" r="18" fill="transparent" stroke="none"/>
    </g>`)
    if (showLabels && f.text.trim()) {
      const text = f.text.trim()
      const width = Math.max(16, Math.ceil(Array.from(text).reduce((w,c) => w + (/[\u2e80-\u9fff]/.test(c) ? 23 : 15),0)))
      const originX = cap(x+dx*(24+width/2),width/2+12,648-width/2)
      const originY = cap(y+dy*32,20,450)
      let lx = originX, ly = originY
      for (const n of [0,1,-1,2,-2,3,-3,4,-4,5]) {
        lx = cap(originX - dy * n * 34,width/2+12,648-width/2)
        ly = cap(originY + dx * n * 34,20,450)
        if (labelRects.every(rect => Math.abs(lx-rect.x) > (width + rect.width)/2+6 || Math.abs(ly-rect.y)>27)) break
      }
      labelRects.push({x:lx,y:ly,width})
      labels.push(`<text x="${lx}" y="${ly+8}" fill="${color}" text-anchor="middle" font-size="23" stroke="#fff" stroke-width="5" paint-order="stroke" font-weight="600" pointer-events="none">${esc(text)}</text>`)
    }
  }
  return `<defs>
    <pattern id="phys-grid" width="25" height="25" x="5" y="10" patternUnits="userSpaceOnUse">
      <path d="M25 0H0V25" stroke="#dbe6e9" stroke-width="1.3" fill="none"/>
    </pattern>
    <pattern id="phys-hatch" width="9" height="9" patternUnits="userSpaceOnUse">
      <path d="M-2 2L2 -2M0 9L9 0M7 11L11 7" stroke="#9babb4" stroke-width="1.4"/>
    </pattern>
  </defs><g font-family="${font}">
    ${showGrid ? '<rect width="660" height="470" fill="url(#phys-grid)"/>' : ''}
    ${isolation ? '' : sceneMarkup(scene,angle)}
    ${layers.join('')}
    <circle cx="${cx}" cy="${cy}" r="5.5" fill="#24374b" stroke="#fff" stroke-width="1" pointer-events="none"/>
    ${labels.join('')}
  </g>`
}

export function forces(root) {
  const state = {
    scene:1,angle:30,showGrid:false,showLabels:true,isolation:false,
    arrows:sceneArrows(1,30),active:0
  }
  const get = selector => root.querySelector(selector)
  const selected = () => state.arrows[state.active]
  root.innerHTML = `<div class="split phys-box">
    <section class="panel stack">
      <div class="between">
        <h2 class="section-title">选择场景</h2>
        <button class="btn sm" data-reset>${icon('rotate-ccw',15)}还原</button>
      </div>
      <div class="phys-scenery">${scenes.map((name,i)=>`<button class="btn" data-scene="${i}">${name}</button>`).join('')}</div>
      <label class="phys-field" data-slope><span>倾角</span><input type="range" min="10" max="60" value="30" aria-label="斜面倾角"><output class="phys-result">30°</output></label>
      <div class="phys-divider"></div>
      <div class="between">
        <h2 class="section-title">编辑力</h2>
        <button class="btn soft sm" data-add>${icon('plus',15)}添加力</button>
      </div>
      <div class="phys-choices"></div>
      <div class="stack phys-compact" data-editor-fields>
        <div class="phys-field">
          <label class="phys-field phys-label-field"><span>标注</span><input type="text" maxlength="8" data-label placeholder="如 F₁、摩擦力"></label>
          <button class="icon-btn" title="删除选中的力" aria-label="删除选中的力" data-remove>${icon('trash-2',17)}</button>
        </div>
        <div class="phys-field"><span>方向</span>
          <input aria-label="调节方向" type="range" min="0" max="359" data-turn>
          <input aria-label="方向角度" type="number" min="0" max="359" data-degree>°
        </div>
        <div class="phys-field"><span>图长</span>
          <input aria-label="调节箭头长度" type="range" min="25" max="195" data-grow>
          <input aria-label="箭头长度" type="number" min="25" max="195" data-length>
        </div>
        <div class="phys-field"><span>颜色</span>
          <div class="phys-swatches">
            ${palette.map((color,i)=>`<button style="--dot:${color}" aria-label="${shadeNames[i]}色" data-color="${i}"></button>`).join('')}
          </div>
        </div>
      </div>
      <p class="muted phys-note">水平向右为 0°，逆时针为正。图长只表示箭头长度，不代表实际力值。</p>
    </section>
    <section class="panel stack phys-display">
      <div class="between">
        <h2 class="section-title">受力示意图</h2>
        <button class="btn sm" data-png>${icon('download',16)}下载图片</button>
      </div>
      <svg xmlns="http://www.w3.org/2000/svg" class="phys-force" viewBox="0 0 660 470" role="img" aria-label="可拖动箭头的受力示意图"></svg>
      <div class="phys-toolbar">
        <label class="phys-check"><input type="checkbox" data-labels checked>显示标注</label>
        <label class="phys-check"><input type="checkbox" data-grid>辅助网格</label>
        <label class="phys-check"><input type="checkbox" data-isolate>仅看质点</label>
      </div>
      <p class="hint" data-note></p>
    </section>
  </div>`
  const svg = get('.phys-force')
  const label = get('[data-label]')
  const updateGraph = () => { svg.innerHTML = forceDiagram(state) }
  function updateList() {
    get('.phys-choices').innerHTML = state.arrows.map((f,i)=>`<button aria-pressed="${i===state.active}" class="phys-choice ${i===state.active?'phys-chosen':''}" data-index="${i}"><span class="phys-chip" style="background:${palette[f.color]}"></span>${esc(f.text.trim()||`力 ${i+1}`)}</button>`).join('') || '<span class="muted">点击“添加力”开始绘制。</span>'
    get('[data-add]').disabled = state.arrows.length>=8
    get('[data-add]').title = state.arrows.length>=8?'最多绘制 8 个力':''
  }
  const colorOptions = Array.from(root.querySelectorAll('[data-color]'))
  const sceneOptions = Array.from(root.querySelectorAll('[data-scene]'))
  function updateFields() {
    const f = selected()
    get('[data-editor-fields]').hidden = !f
    if (!f) return
    label.value = f.text
    get('[data-turn]').value = get('[data-degree]').value = f.angle
    get('[data-grow]').value = get('[data-length]').value = f.len
    colorOptions.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===f.color)))
  }
  function updateAll() {
    sceneOptions.forEach((btn,i)=>{
      btn.classList.toggle('phys-chosen', i===state.scene)
      btn.setAttribute('aria-pressed',String(i===state.scene))
    })
    get('[data-slope]').hidden = state.scene!==1
    get('[data-slope] output').textContent = state.angle+'°'
    get('[data-slope] input').value = state.angle
    get('[data-note]').textContent = (state.scene===1 ? '预设为粗糙斜面上的静止物块。调节倾角会更新预设力的方向和长度。' : '') + '拖动箭头可调整方向和长度，按住 Shift 可按 15° 对齐。'
    updateList()
    updateFields()
    updateGraph()
  }
  function resetScene(scene) {
    state.scene = scene
    state.arrows = sceneArrows(scene,state.angle)
    state.active = 0
    updateAll()
  }
  sceneOptions.forEach((btn,i)=>{btn.onclick=()=>{
    if (state.scene===i) return
    state.isolation = false
    get('[data-isolate]').checked = false
    resetScene(i)
  }})
  get('[data-reset]').onclick = () => {
    state.angle = 30
    get('[data-grid]').checked = state.showGrid = false
    get('[data-labels]').checked = state.showLabels = true
    get('[data-isolate]').checked = state.isolation = false
    resetScene(state.scene)
  }
  get('[data-slope] input').oninput = e => {
    state.angle = Number(e.target.value)
    // Rotate the preset equilibrium diagram but retain custom names, colours and additional arrows.
    const preset = sceneArrows(1,state.angle)
    state.arrows.forEach(f=>{
      if (f.slot != null) {
        f.angle = preset[f.slot].angle
        f.len = preset[f.slot].len
      }
    })
    updateAll()
  }
  get('.phys-choices').onclick = e => {
    const btn = e.target.closest('[data-index]')
    if (!btn) return
    state.active = Number(btn.dataset.index)
    updateAll()
  }
  colorOptions.forEach((btn, i)=>{btn.onclick=()=>{
    selected().color = i
    updateAll()
  }})
  get('[data-remove]').onclick = () => {
    state.arrows.splice(state.active,1)
    state.active = Math.max(0,Math.min(state.arrows.length-1,state.active))
    updateAll()
  }
  get('[data-add]').onclick = () => {
    if (state.arrows.length>=8) return
    const color = palette.findIndex((_,i)=>!state.arrows.some(f=>f.color===i))
    const a = [0,180,90,270,45,135,315,225,30,150,210,330].find(n=>state.arrows.every(f=>Math.abs((f.angle-n+540)%360-180)>12))
    const text = ['F','F₁','F₂','F₃','F₄','F₅','F₆','F₇','F₈'].find(s=>state.arrows.every(f=>f.text!==s))
    state.active = state.arrows.length
    state.arrows.push({text,angle:a??0,len:134,color:color<0?state.active%palette.length:color})
    updateAll()
  }
  label.oninput = () => {
    selected().text = label.value
    updateList()
    updateGraph()
  }
  for (const [field, slider, number] of [['angle','turn','degree'],['len','grow','length']]) {
    const rng = get(`[data-${slider}]`)
    const num = get(`[data-${number}]`)
    rng.oninput = () => {
      selected()[field] = Number(rng.value)
      num.value = rng.value
      updateGraph()
    }
    num.oninput = () => {
      if (num.value==='' || !num.validity.valid) return
      selected()[field] = Number(num.value)
      rng.value = num.value
      updateGraph()
    }
    num.onchange = () => {
      if (num.value!=='') {
        const v = Math.round(Number(num.value))
        selected()[field] = field==='angle' ? ((v%360)+360)%360 : cap(v,25,195)
      }
      updateFields()
      updateGraph()
    }
  }
  for (const [key,name] of [['showGrid','grid'],['showLabels','labels'],['isolation','isolate']]) {
    get(`[data-${name}]`).onchange = e => {
      state[key] = e.target.checked
      updateGraph()
    }
  }
  let target = null
  svg.onpointerdown = e => {
    if (e.button!==0 || !e.isPrimary) return
    const arrow = e.target.closest('[data-arrow]')
    if (!arrow) return
    const p = cursorPoint(svg,e)
    state.active = Number(arrow.dataset.arrow)
    target = {x:p.x,y:p.y,len:selected().len,angle:selected().angle}
    svg.setPointerCapture(e.pointerId)
    updateAll()
  }
  svg.onpointermove = e => {
    if (!target || !svg.hasPointerCapture(e.pointerId)) return
    const p = cursorPoint(svg,e), f=selected()
    const dx = target.len*Math.cos(target.angle*rad) + p.x-target.x
    const dy = target.len*Math.sin(target.angle*rad) - (p.y-target.y)
    const step = e.shiftKey ? 15 : 1
    f.angle = (Math.round(Math.atan2(dy,dx)/rad/step)*step+360)%360
    f.len = cap(Math.round(Math.hypot(dx,dy)),25,195)
    updateFields()
    updateGraph()
  }
  svg.onlostpointercapture = () => { target=null }
  get('[data-png]').onclick = () => saveDiagram(svg,scenes[state.scene]+'受力图')
  updateAll()
}
