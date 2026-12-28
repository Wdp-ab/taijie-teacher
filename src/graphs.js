import { icon, esc, toast, download, svgToPng } from './ui.js'
import { jsPDF } from 'jspdf'

const colors = ['#0a837a', '#5959ce', '#cc6324', '#b33074']
const axesColor = '#33465b'
const finite = Number.isFinite
const tidy = n => Number(n.toPrecision(12))
const round = n => Math.round(n * 100) / 100
const val = n => finite(n) ? String(Number(n.toPrecision(6))) : '未定义'
const clamp = (n, a, b) => Math.min(b, Math.max(a, n))
const smallButton = (action, label, glyph) =>
  `<button class="icon-btn" data-action="${action}" title="${label}" aria-label="${label}">${glyph}</button>`
const plotPresets = [
  ['二次函数', ['a(x-b)^2+c'], [1, 1, -3]],
  ['一次函数', ['a*x+b'], [1, 2, 0]],
  ['反比例函数', ['a/x'], [3, 0, 0]],
  ['正弦函数', ['a*sin(b*x+c)'], [2, 1, 0]],
  ['余弦函数', ['a*cos(b*x+c)'], [2, 1, 0]],
  ['正切函数', ['a*tan(b*x+c)'], [1, 1, 0]],
  ['指数函数', ['a^x+b'], [2, 0, 0]],
  ['对数函数', ['ln(x)/ln(a)+b'], [2, 0, 0]],
  ['绝对值函数', ['a*abs(x-b)+c'], [1, 0, 0]],
  ['根式函数', ['a*sqrt(x-b)+c'], [1, 0, 0]],
]
const comparePresets = [
  ['平移 · 二次函数', ['x^2', '(x-b)^2+c'], [1, 2, -2]],
  ['伸缩 · 抛物线', ['x^2', 'a*x^2'], [0.4, 0, 0]],
  ['对称 · 直线', ['a*x+b', '-(a*x+b)'], [1, 1, 0]],
  ['反比例函数', ['a/x', 'b/x'], [1, 4, 0]],
  ['振幅与周期', ['sin(x)', 'a*sin(b*x)'], [2, 2, 0]],
  ['指数与对数', ['a^x', 'ln(x)/ln(a)', 'x'], [2, 0, 0]],
  ['正弦与余弦', ['sin(x)', 'cos(x)'], [1, 0, 0]],
]

// Closed expression grammar. A token can only be a number, variable, operator
// or a known one-argument math function; no source text is executed.
const maths = {
  sin: Math.sin, cos: Math.cos, tan: x => Math.abs(Math.cos(x))<1e-13 ? NaN : Math.tan(x),
  asin: Math.asin, acos: Math.acos, atan: Math.atan,
  abs: Math.abs, sqrt: Math.sqrt, exp: Math.exp, ln: Math.log,
  lg: Math.log10, log: Math.log10, floor: Math.floor, ceil: Math.ceil,
}
const aliases = { '×':'*', '·':'*', '÷':'/', '−':'-', '（':'(', '）':')', '＋':'+', '－':'-', 'π':'pi', '√':'sqrt', '²':'^2', '³':'^3' }
function parseExpr(raw) {
  if (raw.length > 128) throw Error('表达式请控制在 128 个字符内')
  const normalized = raw.toLowerCase().replace(/\s/g,'').replace(/^[yf]=/,'')
    .replace(/[×·÷−（）＋－π√²³]/g, t => aliases[t]).replace(/\*\*/g,'^')
  if (!normalized) throw Error('请输入表达式')
  const tokens = normalized.match(/\d+\.?\d*|\.\d+|asin|acos|atan|sqrt|floor|ceil|sin|cos|tan|abs|exp|ln|lg|log|pi|./g) || []
  let i = 0
  const params = new Set()
  function primary() {
    const head = tokens[i++]
    if (head === '(' || Object.hasOwn(maths, head)) {
      if (head !== '(' && tokens[i++] !== '(') throw Error(`${head} 后面请加括号`)
      const inner = sum()
      if (tokens[i++] !== ')') throw Error('请检查括号是否成对')
      if (head === '(') return inner
      const fn = maths[head]
      return (x, p) => fn(inner(x, p))
    }
    if (head === 'x') return x => x
    if (['a','b','c'].includes(head)) {
      params.add(head)
      return (_,p) => p[head]
    }
    if (head === 'pi') return () => Math.PI
    if (head === 'e') return () => Math.E
    if (!finite(Number(head))) throw Error(head ? `请检查「${head}」附近的写法` : '请补全表达式')
    const number = Number(head)
    return () => number
  }
  function unary() {
    const sign = tokens[i]
    if (sign === '+' || sign === '-') {
      ++i
      const arg = unary()
      return sign === '+' ? arg : (x,p) => -arg(x,p)
    }
    const base = primary()
    if (tokens[i] !== '^') return base
    ++i
    const power = unary()
    return (x,p) => base(x,p) ** power(x,p)
  }
  function product() {
    let left = unary()
    while (i < tokens.length && !['+', '-', ')'].includes(tokens[i])) {
      const t = tokens[i]
      if (t === '*' || t === '/') ++i
      else if (/[.\d]/.test(t)) throw Error('数字前请加乘号 *')
      const right = unary(), prev = left
      left = t === '/' ? (x,p) => prev(x,p) / right(x,p) : (x,p) => prev(x,p) * right(x,p)
    }
    return left
  }
  function sum() {
    let left = product()
    while (['+', '-'].includes(tokens[i])) {
      const op = tokens[i++], right = product(), prev = left
      left = op === '+' ? (x,p) => prev(x,p) + right(x,p) : (x,p) => prev(x,p) - right(x,p)
    }
    return left
  }
  const fn = sum()
  if (i !== tokens.length) throw Error('请检查括号或运算符')
  return { fn, params }
}

function ticks(min, max, step) {
  const arr = []
  const i0 = Math.ceil(min / step - 1e-8)
  const i1 = Math.floor(max / step + 1e-8)
  for (let i = i0; i <= i1 && arr.length < 240; ++i) arr.push(tidy(i*step))
  return arr
}
function fitStep(n) {
  const base = 10 ** Math.floor(Math.log10(n))
  return [1,2,5,10].find(k => base*k >= n) * base
}

// SVG contains all its styles so that its downloaded form matches the preview.
function coordinatePlane(o) {
  const { w, h, x0, x1, y0, y1, sx, sy, lines, numbers, arrows, paper, curves=[] } = o
  const pad = paper ? 32 : 0
  const W = w - 2*pad, H = h - 2*pad
  const xx = x => pad + W * (x-x0) / (x1-x0)
  const yy = y => pad + H * (y1-y) / (y1-y0)
  const ox = clamp(xx(0),pad,w-pad), oy = clamp(yy(0),pad,h-pad)
  const xTicks = ticks(x0,x1,sx), yTicks = ticks(y0,y1,sy)
  const line = (x,y,u,v,stroke,width=1) => `<path d="M${round(x)} ${round(y)}L${round(u)} ${round(v)}" stroke="${stroke}" stroke-width="${width}" />`
  const text = (x,y,content,italic=false,anchor='middle') =>
    `<text x="${round(x)}" y="${round(y)}" text-anchor="${anchor}" font-size="${italic?19:14}" font-family="${italic?'Georgia,serif':'Arial,sans-serif'}" fill="${axesColor}" ${italic?'font-style="italic"':''}>${content}</text>`
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="平面直角坐标系"><rect width="100%" height="100%" fill="white"/>`]
  if (lines) {
    const tone = paper ? '#bdc7cf' : '#dde7ed'
    for (const x of xTicks) parts.push(line(xx(x),pad,xx(x),h-pad,tone))
    for (const y of yTicks) parts.push(line(pad,yy(y),w-pad,yy(y),tone))
  }
  const hx = paper ? w-pad+15 : w-4, hy = paper ? pad-15 : 4
  parts.push(line(pad,oy,hx,oy,axesColor,1.7),line(ox,h-pad,ox,hy,axesColor,1.7))
  if (arrows) {
    parts.push(`<path fill="${axesColor}" d="M${hx},${oy}l-11,-4v8Z M${ox},${hy}l-4,11h8Z"/>`)
  }
  const dx = Math.ceil((Math.max(1,...xTicks.map(t=>String(t).length))*8+9)/(sx*W/(x1-x0)))
  const dy = Math.ceil(19/(sy*H/(y1-y0)))
  const xLabelY = oy > h-24 ? oy-10 : oy+20
  const yLeft = ox > 45
  for (const x of xTicks) {
    const px = xx(x)
    parts.push(line(px,oy,px,oy-5,axesColor,1.4))
    if (numbers && x && Math.round(x/sx)%dx===0 && px>10 && px<w-12 && Math.abs(px-ox)>12 && !(oy<22 && px>w-35))
      parts.push(text(px,xLabelY,x))
  }
  for (const y of yTicks) {
    const py = yy(y)
    parts.push(line(ox,py,ox+5,py,axesColor,1.4))
    if (numbers && y && Math.round(y/sy)%dy===0 && py>9 && py<h-8 && Math.abs(py-oy)>13)
      parts.push(text(ox+(yLeft?-10:10),py+5,y,false,yLeft?'end':'start'))
  }
  if (numbers && x0<=0 && x1>=0 && y0<=0 && y1>=0)
    parts.push(text(ox+(yLeft?-12:12),xLabelY,'O',true))
  parts.push(text(hx-5,oy < 22?oy+39:oy-10,'x',true),text(ox>w-26?ox-15:ox+15,hy+14,'y',true))
  let visible = 0
  for (const curve of curves) {
    let d = '', prevY, prevX
    const count = W*2
    for (let i=0;i<=count;i++) {
      const x = x0+(x1-x0)*i/count
      const py = yy(curve.fn(x,curve.values))
      if (!finite(py)) { prevY=undefined; continue }
      const outside = prevY<0 && py<0 || prevY>h && py>h
      let connect = prevY !== undefined && !outside
      if (connect && Math.abs(py-prevY)>h/2) {
        const middle = yy(curve.fn((prevX+x)/2,curve.values))
        if (!finite(middle) || Math.abs(middle-(py+prevY)/2)>h*.2) connect=false
      }
      if (connect || py>=0 && py<=h || prevY===undefined) {
        if (connect) visible++
        d += (connect?'L':'M')+round(xx(x))+' '+round(clamp(py,-3*h,4*h))
      } else {
        prevY=undefined
        continue
      }
      prevY=py
      prevX=x
    }
    if (d) parts.push(`<path stroke="${curve.color}" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="3.2" ${curve.dash?'stroke-dasharray="7 6"':''} d="${d}"/>`)
  }
  parts.push('</svg>')
  return { svg:parts.join(''), visible }
}
async function saveImage(node,name) {
  try {
    const img = await svgToPng(node, 3)
    download(img,name+'.png')
  } catch { toast('导出失败，请重试') }
}

function chart(root, comparison) {
  const presets = comparison ? comparePresets : plotPresets
  const $ = sel => root.querySelector(sel)
  const all = sel => Array.from(root.querySelectorAll(sel))
  root.innerHTML = `<div class="split tj-graph">
    <aside class="panel stack">
      <div class="between">
        <h3 class="section-title">${comparison?'图像对比':'函数设置'}</h3>
        <button class="btn sm" data-action="reset">${icon('rotate-ccw',14)}重置</button>
      </div>
      <select aria-label="常用函数" class="tj-preset">
        ${presets.map(([n],i)=>`<option value="${i}">${n}</option>`).join('')}
        <option value="-1">自定义函数</option>
      </select>
      <div class="tj-exprs stack"></div>
      ${comparison?`<button class="btn soft sm" data-action="add">${icon('plus',16)}添加函数</button>`:''}
      <details class="muted tj-syntax">
        <summary>表达式怎么写？</summary>
        变量用 x，参数用 a、b、c。乘方用 ^，乘除用 * 和 /。可输入 2x、(x-1)^2、sqrt(x)、abs(x)、sin(pi*x)、ln(x)、lg(x) 等。三角函数用弧度，log 表示常用对数。
      </details>
      <div class="stack tj-params">${['a','b','c'].map(p=>`<div data-param="${p}">
          <div class="between"><label class="tj-var">${p}</label>
            <input aria-label="参数 ${p} 数值" type="number" min="-20" max="20" step="0.1" value="0">
          </div>
          <input aria-label="调节 ${p}" type="range" min="-5" max="5" step="0.1" value="0">
        </div>`).join('')}</div>
      <div class="tj-gr-checks between">
        <label><input type="checkbox" class="tj-lines" checked>网格线</label>
        <label><input type="checkbox" class="tj-numbers" checked>刻度值</label>
      </div>
      ${comparison?'':`<button class="btn soft" data-action="freeze">${icon('layers',17)}保留当前图像</button>`}
    </aside>
    <section class="panel stack tj-visual">
      <div class="between">
        <div class="row tj-zoom">
          ${smallButton('out','缩小图像',icon('minus'))}
          <button class="tj-zoom-label" data-action="center" title="恢复原始视图">100%</button>
          ${smallButton('in','放大图像',icon('plus'))}
          ${smallButton('center','视图复位',icon('scan'))}
        </div>
        <div class="row">
          ${smallButton('large','放大演示',icon('maximize-2'))}
          <button class="btn primary sm" data-action="png">${icon('download',16)}导出 PNG</button>
        </div>
      </div>
      <div class="tj-plane-box">
        <div class="tj-plane" tabindex="0" aria-label="可用方向键平移，使用加减号缩放"></div>
        <div class="tj-cursor" hidden></div>
        <div class="tj-tooltip" hidden></div>
        <div class="tj-gr-message" hidden></div>
      </div>
      <div class="tj-formulas row"></div>
      <div class="muted tj-help">拖动平移坐标系，移动鼠标查看函数值。点击缩放比例可复位。</div>
    </section>
  </div>`
  const viewport = { w:720,h:540 }
  let curves = [], parameters = {}, frozen, center, scale, lastPreset=0
  const stage = $('.tj-plane'), expressionBox = $('.tj-exprs')
  const paramsNodes = all('[data-param]')
  const parameterRange = el => el.querySelector('input[type=range]')
  const parameterNumber = el => el.querySelector('input[type=number]')
  const zoomLabel = $('.tj-zoom-label'), message = $('.tj-gr-message')
  const form = $('.tj-formulas'), tip = $('.tj-tooltip'), cursor = $('.tj-cursor')
  function clearTip() { cursor.hidden = tip.hidden = true }
  function viewBox() {
    const ux=8/scale, uy=ux*viewport.h/viewport.w
    return { ...viewport, x0:center.x-ux,x1:center.x+ux,y0:center.y-uy,y1:center.y+uy }
  }
  const showing = () => curves.filter(c=>!c.off && c.fn).map(c=>({...c,values:parameters})).concat(frozen?[frozen]:[])
  function draw() {
    clearTip()
    const box = viewBox()
    const step = fitStep(0.84/scale)
    const active = showing()
    const {svg,visible}=coordinatePlane({
      ...box, sx:step, sy:step, lines:$('.tj-lines').checked,
      arrows:true, numbers:$('.tj-numbers').checked, curves:active,
    })
    stage.innerHTML=svg
    zoomLabel.textContent=(Math.round(100*scale))+'%'
    message.hidden=!!visible
    if (!visible) message.textContent=active.length?'当前范围没有图像，请检查表达式、参数或缩放视图':'请填写或显示一个有效的函数'
    $('[data-action=png]').disabled=!visible
    if (!comparison) $('[data-action=freeze]').disabled=!visible && !frozen
    form.innerHTML=active.map(c=>{
      const pars=[...c.params].map(k=>k+' = '+c.values[k]).join('，')
      const display=c.expr.trim().replace(/^[yf]\s*=/i,'').replaceAll('**','^').replaceAll('*','·')
        .replace(/\^2(?![\d.^])/g,'²').replace(/\^3(?![\d.^])/g,'³').replace(/pi/gi,'π')
      return `<div><i style="background:${c.color}"></i>
              ${c.dash?'原图 ':''}y = ${esc(display)} ${pars?`<small>${esc(pars)}</small>`:''}</div>`
    }).join('')
  }
  function resetView() {
    scale=1
    center={x:0,y:0}
  }
  function checkExpressions() {
    const vars = new Set()
    curves.forEach((c,i)=>{
      const row=expressionBox.children[i]
      const error=row.querySelector('.tj-gr-error')
      c.expr=row.querySelector('input').value
      try {
        const parsed=parseExpr(c.expr)
        Object.assign(c,parsed)
        if (!c.off) parsed.params.forEach(t=>vars.add(t))
        error.textContent=''
      } catch(e) {
        c.fn=null
        error.textContent=e.message
      }
    })
    paramsNodes.forEach(el=>{ el.hidden=!vars.has(el.dataset.param) })
    $('.tj-params').hidden=!vars.size
    draw()
  }
  function drawInputs() {
    expressionBox.innerHTML=curves.map((c,i)=>`<div>
      <div class="row tj-fn-field">
        ${comparison ? `<button class="icon-btn" data-action="toggle" data-index="${i}" title="${c.off?'显示':'隐藏'}曲线 ${i+1}" style="color:${c.off?'#87939e':c.color}">${c.off?icon('eye-off',17):icon('eye',17)}</button>` : ''}
        <label class="grow row"><span class="tj-var" style="color:${c.color}">y =</span>
          <input aria-label="函数 ${i+1}" class="grow" type="text" value="${esc(c.expr)}" placeholder="如 x^2" maxlength="128" spellcheck="false">
        </label>
        ${comparison && curves.length>2 ? `<button class="icon-btn" data-action="delete" title="移除曲线 ${i+1}" data-index="${i}">${icon('x',15)}</button>` : ''}
      </div>
      <div class="tj-gr-error" aria-live="polite"></div>
    </div>`).join('')
    if(comparison) $('[data-action=add]').hidden=curves.length>=4
    checkExpressions()
  }
  function clearFreeze(){
    frozen=null
    if(!comparison) $('[data-action=freeze]').innerHTML=icon('layers',17)+'保留当前图像'
  }
  function setValue(el, v) {
    parameters[el.dataset.param]=v
    const range=parameterRange(el)
    const r=Math.max(5,Math.ceil(Math.abs(v)))
    range.min=-r
    range.max=r
    range.value=v
  }
  function preset(n) {
    const [,exprs,abc]=presets[n]
    curves=exprs.map((expr,i)=>({color:colors[i],expr}))
    lastPreset=n
    paramsNodes.forEach((el,i)=>{
      setValue(el,abc[i])
      parameterNumber(el).value=abc[i]
    })
    clearFreeze()
    resetView()
    drawInputs()
  }
  function zoom(relative) { scale=clamp(scale*relative,0.05,32); draw() }
  function focusView(){
    const block=$('.tj-graph'), big=!block.classList.contains('tj-present')
    block.classList.toggle('tj-present',big)
    const btn=$('[data-action=large]')
    btn.innerHTML=big?icon('minimize-2'):icon('maximize-2')
    btn.title=big?'退出演示':'放大演示'
    btn.setAttribute('aria-label',btn.title)
    stage.focus({preventScroll:true})
  }
  $('.tj-preset').onchange=e=>{
    if (e.target.value==='-1') {
      expressionBox.querySelector('input').select()
    } else preset(Number(e.target.value))
  }
  expressionBox.oninput=()=>{ $('.tj-preset').value='-1'; checkExpressions() }
  paramsNodes.forEach(el=>{
    const number=parameterNumber(el), range=parameterRange(el)
    range.oninput=()=>{
      parameters[el.dataset.param]=Number(range.value)
      number.value=range.value
      draw()
    }
    number.oninput=()=>{
      const n=number.valueAsNumber
      if (finite(n) && Math.abs(n)<=20) { setValue(el,n); draw() }
    }
    number.onchange=()=>{
      const n=number.valueAsNumber
      const bounded=finite(n)?clamp(n,-20,20):parameters[el.dataset.param]
      number.value=bounded
      setValue(el,bounded)
      draw()
    }
  })
  $('.tj-lines').onchange=$('.tj-numbers').onchange=draw
  root.addEventListener('click',e=>{
    const button=e.target.closest('button[data-action]')
    if (!button) return
    const i=Number(button.dataset.index)
    switch(button.dataset.action) {
      case 'png': saveImage(stage.querySelector('svg'),comparison?'函数图像对比':'函数图像'); break
      case 'in': zoom(1.25); break
      case 'out': zoom(0.8); break
      case 'center': resetView(); draw(); break
      case 'large': focusView(); break
      case 'reset':
        $('.tj-preset').value=lastPreset
        $('.tj-lines').checked=$('.tj-numbers').checked=true
        preset(lastPreset)
        break
      case 'add':
        if(curves.length<4) {
          curves.push({expr:'x',color:colors.find(color=>!curves.some(c=>c.color===color))})
          $('.tj-preset').value='-1'
          drawInputs()
          expressionBox.lastElementChild.querySelector('input').select()
        }
        break
      case 'delete': curves.splice(i,1); $('.tj-preset').value='-1'; drawInputs(); break
      case 'toggle': curves[i].off=!curves[i].off; drawInputs(); break
      case 'freeze':
        if (frozen) clearFreeze()
        else if (curves[0].fn) {
          frozen={ ...curves[0], values:{...parameters}, color:colors[1], dash:true }
          button.innerHTML=icon('layers',17)+'移除对照图像'
          toast('已保留虚线图像，试着拖动参数')
        }
        draw()
        break
    }
  })
  let drag
  stage.onpointerdown=e=>{
    if (e.button!==0) return
    stage.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,center}
    stage.classList.add('tj-dragging')
    clearTip()
  }
  stage.onpointermove=e=>{
    const rect=stage.getBoundingClientRect()
    const ratio=16/(scale*rect.width)
    if(drag){
      center={
        x:drag.center.x-(e.clientX-drag.x)*ratio,
        y:drag.center.y+(e.clientY-drag.y)*ratio
      }
      draw()
      return
    }
    const px=e.clientX-rect.left
    const x=Number((center.x+(px-rect.width/2)*ratio).toPrecision(5))
    const active=showing()
    if(!active.length) return
    cursor.style.left=px+'px'
    tip.innerHTML='x = '+val(x)+active.map(c=>`<br><span style="color:${c.color}">y = ${val(c.fn(x,c.values))}</span>`).join('')
    tip.hidden=cursor.hidden=false
    tip.style.left=clamp(px<rect.width/2?px+12:px-tip.offsetWidth-12,0,rect.width-tip.offsetWidth)+'px'
    tip.style.top=clamp(e.clientY-rect.top-50,0,rect.height-tip.offsetHeight)+'px'
  }
  stage.onpointerleave=clearTip
  stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=()=>{ drag=null; stage.classList.remove('tj-dragging') }
  stage.onkeydown=e=>{
    const increments={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowDown:[0,-1],ArrowUp:[0,1]}
    if (Object.hasOwn(increments,e.key)) {
      e.preventDefault()
      const [dx,dy]=increments[e.key]
      center.x+=dx/scale; center.y+=dy/scale
      draw()
    } else if (['+','=','-'].includes(e.key)) zoom(e.key==='-'?0.8:1.25)
  }
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && root.offsetParent!==null && $('.tj-graph').classList.contains('tj-present')) focusView()
  })
  preset(0)
}
export function plot(root) { chart(root,false) }
export function compare(root) { chart(root,true) }


export function grid(root) {
  const $ = sel => root.querySelector(sel)
  const field=(label,key)=>`<label class="field">${label}<input type="number" step="any" data-key="${key}" required></label>`
  const presets=[
    ['标准坐标系',-8,8,1,-6,6,1],
    ['第一象限',0,12,1,0,10,1],
    ['对称方格',-5,5,1,-5,5,1],
    ['实验数据纸',0,100,5,0,60,5],
  ]
  root.innerHTML=`<div class="split tj-graph tj-paper">
    <aside class="panel stack">
      <div class="between">
        <h3 class="section-title">坐标设置</h3>
        <button class="btn sm" data-action="reset">${icon('rotate-ccw',14)}重置</button>
      </div>
      <select aria-label="坐标纸样式" class="tj-presets">
        ${presets.map(([label],i)=>`<option value="${i}">${label}</option>`).join('')}
        <option value="-1">自定义范围</option>
      </select>
      ${['x','y'].map(k=>`<div class="tj-grid-edit">
        <div class="tj-var">${k}</div>
        ${field('最小值',k+'0')}${field('最大值',k+'1')}${field('每格','s'+k)}
      </div>`).join('')}
      <div class="between tj-gr-checks">
        <label><input type="checkbox" checked data-opt="lines">网格线</label>
        <label><input type="checkbox" checked data-opt="numbers">刻度值</label>
        <label><input type="checkbox" checked data-opt="arrows">箭头</label>
      </div>
      <div class="tj-gr-error" aria-live="polite"></div>
      <div class="tj-gr-separator"></div>
      <h3 class="section-title">A4 打印设置</h3>
      <label class="field">每页坐标系数量
        <select class="tj-grid-copies">
          <option value="1">1 张 · 纵横自动</option>
          <option value="2">2 张 · 上下排列</option>
          <option value="4" selected>4 张 · 两行两列</option>
          <option value="6">6 张 · 三行两列</option>
        </select>
      </label>
      <button class="btn primary" data-action="pdf">${icon('file-down')}导出 A4 PDF</button>
    </aside>
    <section class="panel stack tj-visual">
      <div class="between">
        <h3 class="section-title">单张预览</h3>
        <button class="btn sm" data-action="png">${icon('download',16)}导出 PNG</button>
      </div>
      <div class="tj-grid-view"></div>
      <div class="muted tj-grid-caption"></div>
    </section>
  </div>`
  const fields=Array.from(root.querySelectorAll('[data-key]'))
  const checks=Array.from(root.querySelectorAll('[data-opt]'))
  const presetInput=$('.tj-presets'), mount=$('.tj-grid-view')
  const error=$('.tj-gr-error'), caption=$('.tj-grid-caption')
  const png=$('[data-action=png]'), pdf=$('[data-action=pdf]')
  function update() {
    const o=Object.fromEntries(fields.map(el=>[el.dataset.key,el.valueAsNumber]))
    for (const check of checks) o[check.dataset.opt]=check.checked
    const {x0,x1,y0,y1,sx,sy}=o
    const nx=tidy((x1-x0)/sx),ny=tidy((y1-y0)/sy)
    let warning=''
    if (![x0,x1,y0,y1,sx,sy].every(n=>finite(n)&&Math.abs(n)<=10000))
      warning='请填写六个数值，范围在 −10000 到 10000 内。'
    else if (!(x0<x1&&y0<y1)) warning='最大值应大于最小值。'
    else if(x0>0||x1<0||y0>0||y1<0) warning='坐标范围需要包含原点，请让两轴最小值 ≤ 0，最大值 ≥ 0。'
    else if(sx<=0||sy<=0||nx<1||ny<1||nx>100||ny>100) warning='请调整每格大小，每条轴至少 1 格，至多 100 格。'
    else if (Math.max(nx/ny,ny/nx)>6) warning='两轴格数相差过大，请将格数比例控制在 6 倍以内。'
    error.textContent=warning
    pdf.disabled=png.disabled=!!warning
    if (warning) {
      mount.innerHTML='<div class="empty">请先调整坐标设置</div>'
      caption.textContent=''
      return
    }
    const scale=clamp(42,640/Math.max(nx,ny),1180/Math.max(nx,ny))
    o.w=Math.round(nx*scale)+64
    o.h=Math.round(ny*scale)+64
    mount.innerHTML=coordinatePlane({...o,paper:true}).svg
    const dense = o.numbers && (nx>30 || ny>50)
    caption.textContent=`横轴每格 ${sx}，纵轴每格 ${sy}。${dense?'格数较多，部分刻度值自动省略。':''}PNG 可插入试卷，PDF 可整页打印。`
  }
  function setPreset(i){
    fields.forEach((el,k)=>{ el.value=presets[i][k+1] })
    presetInput.value=i
    update()
  }
  fields.forEach(el=>{el.oninput=()=>{presetInput.value='-1';update()}})
  checks.forEach(el=>{el.onchange=update})
  presetInput.onchange=()=>{
    if(presetInput.value!=='-1') setPreset(Number(presetInput.value))
    else fields[0].select()
  }
  $('[data-action=reset]').onclick=()=>{
    checks.forEach(el=>{el.checked=true})
    $('.tj-grid-copies').value='4'
    setPreset(0)
  }
  png.onclick=()=>saveImage(mount.querySelector('svg'),'坐标纸')
  pdf.onclick=async()=>{
    pdf.disabled=true
    try {
      const count=Number($('.tj-grid-copies').value)
      const node=mount.querySelector('svg')
      const ratio=Number(node.getAttribute('width'))/Number(node.getAttribute('height'))
      const columns=count<4?1:2,rows=count/columns
      const doc=new jsPDF({orientation:count===1&&ratio>1?'landscape':'portrait',unit:'mm',format:'a4',compress:true})
      const img=new Uint8Array(await (await svgToPng(node,2.5)).arrayBuffer())
      const cw=(doc.internal.pageSize.getWidth()-20)/columns,ch=(doc.internal.pageSize.getHeight()-20)/rows
      const w=Math.min(cw-2,(ch-2)*ratio),h=w/ratio
      for(let i=0;i<count;++i) {
        doc.addImage(img,'PNG',10+(i%columns+0.5)*cw-w/2,10+(Math.floor(i/columns)+0.5)*ch-h/2,w,h,'paper','FAST')
      }
      download(doc.output('blob'),'坐标纸-A4.pdf')
    } catch { toast('导出失败，请重试') }
    finally { pdf.disabled=!!error.textContent }
  }
  setPreset(0)
}

