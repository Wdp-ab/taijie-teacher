import katex from 'katex'
import {zipSync,strToU8} from 'fflate'
import {icon, toast, copy, esc, download} from './ui.js'

const raw=String.raw
const examples={
  数学:[
    ['一元二次方程求根公式',raw`x=\frac{-b\pm\sqrt{b^2-4ac}}{2a}`],
    ['二次函数的顶点式',raw`y=a(x-h)^2+k`],
    ['勾股定理',raw`a^2+b^2=c^2`],
    ['二元一次方程组',raw`\begin{cases}2x+y=5\\x-y=1\end{cases}`],
    ['两点间距离',raw`d=\sqrt{(x_2-x_1)^2+(y_2-y_1)^2}`],
    ['正弦和角公式',raw`\sin(\alpha+\beta)=\sin\alpha\cos\beta+\cos\alpha\sin\beta`],
    ['等差数列前 n 项和',raw`S_n=\frac{n(a_1+a_n)}{2}`],
    ['向量的数量积',raw`\vec{a}\cdot\vec{b}=|\vec{a}||\vec{b}|\cos\theta`]
  ],
  物理:[
    ['欧姆定律',raw`I=\frac{U}{R}`],
    ['电功率',raw`P=UI=I^2R=\frac{U^2}{R}`],
    ['密度',raw`\rho=\frac{m}{V}`],
    ['液体压强',raw`p=\rho gh`],
    ['匀变速直线运动',raw`x=v_0t+\frac{1}{2}at^2`],
    ['动能',raw`E_k=\frac{1}{2}mv^2`],
    ['牛顿第二定律',raw`\vec{F}_{\text{合}}=m\vec{a}`],
    ['万有引力定律',raw`F=G\frac{m_1m_2}{r^2}`]
  ]
}
// “|...” marks the first editable field. Selected text fills the first field.
const snippets=[
  ['分数', raw`\frac{a}{b}`,raw`\frac{|a|}{|b|}`],
  ['平方', 'x^2', '{|x|}^2'],
  ['上标', 'x^n', '{|x|}^{|n|}'],
  ['下标', 'a_1', '{|a|}_{|1|}'],
  ['根号', raw`\sqrt{x}`,raw`\sqrt{|x|}`],
  ['根式', raw`\sqrt[3]{x}`,raw`\sqrt[3]{|x|}`],
  ['括号', '(x)',raw`\left(|x|\right)`],
  ['绝对值', '|x|',raw`\lvert |x|\rvert `],
  ['向量', raw`\vec{F}`, raw`\vec{|F|}`],
  ['方程组', raw`\begin{cases}x\\y\end{cases}`,raw`\begin{cases}|x+y=3|\\|x-y=1|\end{cases}`]
]
const ops=[['=', '='],['+', '+'],['−', '-'],['×',raw`\times `],['÷',raw`\div `],['±',raw`\pm `],['≤',raw`\le `],['≥',raw`\ge `],['≠',raw`\ne `],['≈',raw`\approx `],['π',raw`\pi `],['θ',raw`\theta `],['α',raw`\alpha `],['β',raw`\beta `],['ρ',raw`\rho `],['Δ',raw`\Delta `],['°',raw`^{\circ}`],['∞',raw`\infty `]]
const options={throwOnError:true,displayMode:true,strict:'ignore',trust:false,maxExpand:500,maxSize:10}
function clean(x) {
  const s=x.trim()
  for (const [l,r] of [['$$','$$'],['$','$'],['\\[','\\]'],['\\(','\\)']]){
    if(s.startsWith(l)&&s.endsWith(r)&&s.length>=l.length+r.length) return s.slice(l.length,-r.length).trim()
  }
  return s
}
const mini=latex=>katex.renderToString(latex,{...options,displayMode:false,output:'html'})

export function formula(root) {
  root.innerHTML=`<div class="tf-board">
    <div class="panel stack tf-editor">
      <div class="between">
        <h3 class="section-title">公式预览</h3>
        <div class="row tf-zoom"><button class="icon-btn" data-less aria-label="缩小预览">${icon('minus',16)}</button><span>100%</span><button class="icon-btn" data-more aria-label="放大预览">${icon('plus',16)}</button></div>
      </div>
      <div class="tf-window"><div class="tf-preview"></div></div>
      <div class="row tf-exports">
        <button class="btn primary" data-doc>${icon('file-down',17)}导出 Word</button>
        <button class="btn" data-img>${icon('copy',16)}复制图片</button>
        <button class="btn" data-png>${icon('download',16)}下载 PNG</button>
        <button class="btn" data-tex>${icon('code',16)}复制 LaTeX</button>
      </div>
      <div class="muted tf-desc">要继续编辑分式和根号，可打开导出的 Word 文档复制公式。仅需保留外观时，可复制图片粘贴到 WPS 或课件。</div>
      <div class="tf-rule"></div>
      <div class="between">
        <label class="section-title" for="tf-src">编辑公式 <small>LaTeX</small></label>
        <div class="row"><button class="btn sm" data-undo disabled>${icon('undo-2',15)}撤销</button>
        <button class="btn sm" data-clear>清空</button></div>
      </div>
      <textarea rows="3" id="tf-src" maxlength="2500" spellcheck="false" placeholder="输入一条公式，或从常用公式中选择"></textarea>
      <div class="muted tf-desc">可直接改数字或字母，也可以选中内容后点下方格式。只有题图？<a style="color:var(--brand);font-weight:600" href="#scan">复制拍照识题提示词</a></div>
      <div class="tf-keys">${snippets.map(([name,expr],i)=>`<button data-key="${i}" title="插入${name}" aria-label="插入${name}"><span>${mini(expr)}</span>${name}</button>`).join('')}</div>
      <div class="tf-ops">${ops.map(([name],i)=>`<button data-op="${i}" title="插入 ${name}">${name}</button>`).join('')}</div>
    </div>
    <div class="panel stack tf-presets">
      <div class="between"><h3 class="section-title">常用公式</h3>
        <div class="seg"><button data-kind="数学" class="active">数学</button><button data-kind="物理">物理</button></div>
      </div>
      <div class="tf-examples"></div>
    </div>
  </div>`
  const $=s=>root.querySelector(s)
  const source=$('#tf-src'), view=$('.tf-preview'), undo=$('[data-undo]')
  const history=[]
  let zoom=100, last='', valid=false
  function render(){
    const latex=clean(source.value)
    valid=false
    view.replaceChildren()
    if(!latex) {
      view.innerHTML='<span class="muted">编辑后可在此预览公式</span>'
    } else {
      try{
        katex.render(latex,view,options)
        if(!view.querySelector('.katex-html')?.textContent.trim() || view.querySelector('mstyle[mathcolor="#cc0000"]')) throw Error()
        valid=true
      } catch(e) {
        const problem=e.message?.match(/Undefined control sequence: (\\[a-zA-Z]+)/)?.[1]
        const note=problem?`暂不支持 ${problem}，请检查拼写。`:'请检查公式中的括号、上下标和命令是否完整。'
        view.innerHTML=`<span class="tf-err">${esc(note)}</span>`
      }
    }
    root.querySelectorAll('.tf-exports .btn').forEach(b=>b.disabled=!valid)
    $('[data-clear]').disabled=!source.value
    undo.disabled=!history.length
    root.querySelectorAll('[data-example]').forEach(b=>b.classList.toggle('tf-on',examples[b.dataset.group][+b.dataset.example][1]===latex))
    last=source.value
  }
  function change(value,start=value.length,end=start,remember=true){
    if(value.length>2500) return toast('公式过长，请分段编辑')
    if(remember&&value!==last) {
      history.push([last,source.selectionStart,source.selectionEnd])
      if(history.length>100)history.shift()
    }
    source.value=value
    source.focus({preventScroll:true})
    source.setSelectionRange(start,end)
    render()
  }
  source.addEventListener('input',()=>{
    if(last!==source.value){
      history.push([last,last.length,last.length])
      if(history.length>100)history.shift()
    }
    render()
  })
  undo.onclick=()=>{if(history.length)change(...history.pop(),false)}
  $('[data-clear]').onclick=()=>change('')
  function insert(template){
    const s=source.selectionStart,e=source.selectionEnd,selection=source.value.slice(s,e)
    let value='',a,b
    for(const [i,part] of template.split('|').entries()){
      if(i===1&&selection) {value+=selection;continue}
      if(i%2&&a===undefined){a=s+value.length;b=a+part.length}
      value+=part
    }
    change(source.value.slice(0,s)+value+source.value.slice(e),a??s+value.length,b??s+value.length)
  }
  root.querySelectorAll('[data-key]').forEach(btn=>btn.onclick=()=>insert(snippets[+btn.dataset.key][2]))
  root.querySelectorAll('[data-op]').forEach(btn=>btn.onclick=()=>insert(ops[+btn.dataset.op][1]))
  function list(group){
    root.querySelectorAll('[data-kind]').forEach(b=>{b.classList.toggle('active',b.dataset.kind===group);b.setAttribute('aria-pressed',String(b.dataset.kind===group))})
    $('.tf-examples').innerHTML=examples[group].map(([name,latex],i)=>`<button data-group="${group}" data-example="${i}" title="载入${name}" class="${clean(source.value)===latex?'tf-on':''}"><span>${name}</span><span style="font-size:${latex.length>36?'13':'15'}px">${mini(latex)}</span></button>`).join('')
    root.querySelectorAll('[data-example]').forEach(b=>b.onclick=()=>change(examples[group][+b.dataset.example][1]))
  }
  root.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>list(b.dataset.kind))
  function size(by){
    zoom=Math.max(60,Math.min(180,zoom+by))
    view.style.fontSize=`${24*zoom/100}px`
    $('.tf-zoom span').textContent=zoom+'%'
    $('[data-less]').disabled=zoom<=60
    $('[data-more]').disabled=zoom>=180
  }
  $('[data-less]').onclick=()=>size(-20)
  $('[data-more]').onclick=()=>size(20)
  $('[data-tex]').onclick=()=>copy(clean(source.value),'已复制 LaTeX 公式')
  $('[data-doc]').onclick=()=>{
    try {
      const blob=wordFile(view.querySelector('math'))
      download(blob,'可编辑公式.docx')
    }catch(e){toast('这条公式包含未支持的排版，请复制图片或 LaTeX')}
  }
  async function png(useClipboard){
    try{
      const blob=await equationPNG(view)
      if(useClipboard){
        try{
          await navigator.clipboard.write([new ClipboardItem({'image/png':blob})])
          toast('已复制公式图片，可直接粘贴')
          return
        }catch{toast('浏览器未允许复制，已改为下载 PNG')}
      }
      download(blob,'公式.png')
    }catch{toast('图片生成失败，请缩短公式或改用 Word 导出')}
  }
  $('[data-img]').onclick=()=>png(true)
  $('[data-png]').onclick=()=>png(false)
  source.value=examples.数学[0][1]
  list('数学')
  render()
}

// A data URL lets Chrome/Edge rasterise an SVG with a self-contained foreignObject
// without tainting the canvas. Include the exact local KaTeX fonts used in the preview.
async function equationPNG(view){
  await document.fonts.ready
  const eq=view.querySelector('.katex'), rect=eq.getBoundingClientRect()
  const w=Math.ceil(rect.width)+42,h=Math.ceil(rect.height)+38
  if(!rect.width||!rect.height||w>14000||h>8000) throw Error()
  const scale=Math.min(4,15000/w,9000/h,Math.sqrt(25e6/(w*h)))
  const html=eq.cloneNode(true)
  html.querySelector('.katex-mathml')?.remove()
  const content=new XMLSerializer().serializeToString(html)
  const css=document.querySelector('#katex-css').textContent
  const px=getComputedStyle(view).fontSize
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(w*scale)}" height="${Math.ceil(h*scale)}" viewBox="0 0 ${w} ${h}">
    <foreignObject x="0" y="0" width="${w}" height="${h}"><div xmlns="http://www.w3.org/1999/xhtml" style="width:100%;height:100%;font-size:${px};color:#17232b;display:flex;align-items:center;justify-content:center">
    <style><![CDATA[${css} .katex{white-space:nowrap}]]></style>${content}</div></foreignObject>
  </svg>`
  const img=new Image()
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
  await img.decode()
  const canvas=document.createElement('canvas')
  canvas.width=img.naturalWidth;canvas.height=img.naturalHeight
  const ctx=canvas.getContext('2d')
  ctx.drawImage(img,0,0)
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error()),'image/png'))
}


// Convert the MathML tree to native, editable Office Math (OMML).
const xml=x=>esc(String(x).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,''))
function omml(node) {
  const name=node.localName,children=[...node.children],a=i=>omml(children[i]),wrap=(t,v)=>`<m:${t}>${v}</m:${t}>`
  const all=()=>children.map(omml).join('')
  const run=(value,normal=true)=>value?`<m:r>${normal?'<m:rPr><m:nor/></m:rPr>':''}<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/><w:sz w:val="28"/></w:rPr><m:t xml:space="preserve">${xml(value)}</m:t></m:r>`:''
  switch(name){
    case 'math':case 'semantics':case 'mstyle':case 'mpadded':case 'mtd':return all()
    case 'annotation':case 'mphantom':return ''
    case 'mi':case 'mn':case 'mo':case 'mtext': {
      const text=node.textContent.replace(/\u2061/g,'')
      return run(text,name!=='mi'||text.length>1||node.getAttribute('mathvariant')==='normal')
    }
    case 'mspace':return run(' ')
    case 'mrow': {
      const first=children[0],last=children[children.length-1]
      const left=first?.getAttribute('fence')==='true',right=last?.getAttribute('fence')==='true'
      if ((left||right)&&children.length>Number(left)+Number(right)) {
        const start=left?first.textContent:'',end=right?last.textContent:''
        if(start.length<=1&&end.length<=1)
          return wrap('d',`<m:dPr><m:begChr m:val="${xml(start)}"/><m:endChr m:val="${xml(end)}"/></m:dPr>`+wrap('e',children.slice(+left,children.length-Number(right)).map(omml).join('')))
      }
      return all()
    }
    case 'mfrac':return wrap('f', (node.getAttribute('linethickness')?.startsWith('0')?'<m:fPr><m:type m:val="noBar"/></m:fPr>':'')+wrap('num',a(0))+wrap('den',a(1)))
    case 'mroot':case 'msqrt': {
      const sq=name==='msqrt'
      return wrap('rad',`<m:radPr><m:degHide m:val="${sq?1:0}"/></m:radPr>`+wrap('deg',sq?'':a(1))+wrap('e',sq?all():a(0)))
    }
    case 'msub':return wrap('sSub',wrap('e',a(0))+wrap('sub',a(1)))
    case 'msup':return wrap('sSup',wrap('e',a(0))+wrap('sup',a(1)))
    case 'msubsup':return wrap('sSubSup',wrap('e',a(0))+wrap('sub',a(1))+wrap('sup',a(2)))
    case 'mover':case 'munder':{
      const under=name==='munder'
      if(!under&&node.getAttribute('accent')==='true'){
        const mark=children[1].textContent
        const symbol=({'→':'\u20d7','‾':'\u0305','^':'\u0302','~':'\u0303','˙':'\u0307'})[mark]||mark
        if (symbol.length!==1) throw Error()
        return wrap('acc',`<m:accPr><m:chr m:val="${xml(symbol)}"/></m:accPr>`+wrap('e',a(0)))
      }
      return wrap(under?'limLow':'limUpp',wrap('e',a(0))+wrap('lim',a(1)))
    }
    case 'munderover':return wrap('limUpp',wrap('e',wrap('limLow',wrap('e',a(0))+wrap('lim',a(1))))+wrap('lim',a(2)))
    case 'mtable':{
      const columns=Math.max(...children.map(r=>r.children.length))
      if(columns===1) return wrap('eqArr',children.map(r=>wrap('e',omml(r.firstElementChild))).join(''))
      const ct=`<m:mPr><m:mcs><m:mc><m:mcPr><m:count m:val="${columns}"/><m:mcJc m:val="center"/></m:mcPr></m:mc></m:mcs></m:mPr>`
      return wrap('m',ct+children.map(row=>wrap('mr',Array.from({length:columns},(_,i)=>wrap('e',row.children[i]?omml(row.children[i]):'')).join(''))).join(''))
    }
    default:throw Error('Unsupported layout '+name)
  }
}
function wordFile(math){
  const equation=omml(math)
  if(!equation) throw Error()
  const file=x=>strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+x)
  const types='application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  const parts={
    '[Content_Types].xml':file(`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${types}.main+xml"/></Types>`),
    '_rels/.rels':file(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`),
    'word/document.xml':file(`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><w:body><w:p><m:oMathPara><m:oMath>${equation}</m:oMath></m:oMathPara></w:p></w:body></w:document>`)
  }
  return new Blob([zipSync(parts)],{type:types})
}


const groups=[
  ['常用', '± 正负|× 乘|÷ 除|√ 根号|π 圆周率|≈ 约等于|≠ 不等于|≤ 小于等于|≥ 大于等于|∞ 无穷大|° 度|∠ 角|△ 三角形|⊥ 垂直|∥ 平行|∴ 所以|∵ 因为|α 阿尔法|β 贝塔|θ 西塔|Δ 变化量|ρ 密度|Ω 欧姆|℃ 摄氏度|m/s² 加速度|² 平方|³ 立方|₀ 下标0'],
  ['数学运算','＋ 加|− 减|± 正负|∓ 负正|× 乘|÷ 除|· 点乘|∶ 比|∝ 正比|≈ 约等于|≠ 不等于|≤ 小于等于|≥ 大于等于|≪ 远小于|≫ 远大于|≡ 恒等于|√ 平方根|∛ 立方根|∜ 四次根|π 圆周率|∞ 无穷大|∑ 求和|∏ 连乘|∫ 积分|∬ 二重积分|∮ 环路积分|∂ 偏导数|∇ 梯度|‰ 千分号|… 省略号|⋯ 横向省略|⋮ 竖向省略|′ 一阶导数|″ 二阶导数'],
  ['几何与集合','∠ 角|∟ 直角|° 度|′ 角分|″ 角秒|⊥ 垂直|∥ 平行|△ 三角形|▱ 平行四边形|□ 正方形|○ 圆|⊙ 圆心|⌒ 弧|∽ 相似|≌ 全等|∵ 因为|∴ 所以|∈ 属于|∉ 不属于|∪ 并集|∩ 交集|∅ 空集|⊆ 子集|⊊ 真子集|⊇ 超集|ℕ 自然数集|ℤ 整数集|ℚ 有理数集|ℝ 实数集|ℂ 复数集|∀ 任意|∃ 存在|∧ 且|∨ 或|¬ 非|⇒ 推出|⇔ 等价于'],
  ['希腊字母','α 阿尔法 alpha|β 贝塔 beta|γ 伽马 gamma|δ 德尔塔 delta|ε 艾普西隆 epsilon|ζ 泽塔 zeta|η 伊塔 eta|θ 西塔 theta|ι 约塔 iota|κ 卡帕 kappa|λ 拉姆达 lambda|μ 缪 mu|ν 纽 nu|ξ 克西 xi|ο 奥密克戎 omicron|π 派 pi|ρ 柔 rho|σ 西格马 sigma|τ 陶 tau|υ 宇普西隆 upsilon|φ 斐 phi|χ 希 chi|ψ 普西 psi|ω 欧米伽 omega|Γ 伽马 Gamma|Δ 德尔塔 Delta|Θ 西塔 Theta|Λ 拉姆达 Lambda|Ξ 克西 Xi|Π 派 Pi|Σ 西格马 Sigma|Φ 斐 Phi|Ψ 普西 Psi|Ω 欧米伽 Omega'],
  ['物理单位','m 米|cm 厘米|mm 毫米|μm 微米|nm 纳米|m² 平方米|cm² 平方厘米|m³ 立方米|cm³ 立方厘米|mL 毫升|kg 千克|s 秒|ms 毫秒|m/s 速度|km/h 千米每小时|m/s² 加速度|kg/m³ 密度|g/cm³ 克每立方厘米|N 牛顿|N/kg 牛每千克|N·m 力矩|Pa 帕斯卡|kPa 千帕|J 焦耳|kJ 千焦|W 瓦特|kW 千瓦|kW·h 千瓦时|A 安培|mA 毫安|V 伏特|Ω 欧姆|kΩ 千欧|C 库仑|Hz 赫兹|℃ 摄氏度|K 开尔文|J/(kg·K) 比热容|T 特斯拉|Wb 韦伯|V/m 伏每米|eV 电子伏特'],
  ['上下标与箭头',[...['⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾','₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎'].map((row,n)=>Array.from(row,(x,i)=>x+' '+(n?'下标':'上标')+'0123456789+-=()'[i]).join('|')),'ⁿ 上标n|ⁱ 上标i|ᵀ 上标T|ₙ 下标n|ₖ 下标k|ᵢ 下标i|ₘ 下标m|ₐ 下标a|ₓ 下标x|→ 向右|← 向左|↑ 向上|↓ 向下|↔ 双向|↗ 右上|↘ 右下|↖ 左上|↙ 左下|⊗ 垂直向里|⊙ 垂直向外'].join('|')]
].map(([name,s])=>[name,s.split('|').map(v=>v.split(' '))])
export function symbols(root) {
  root.innerHTML=`<div class="stack">
    <div class="panel stack ts-wrap">
      <div class="between">
        <div class="ts-search">${icon('search',17)}<input type="search" aria-label="搜索符号" placeholder="搜索符号、中文名或英文名"></div>
        <div class="seg"><button data-mode="one" class="active">单个复制</button><button data-mode="multi">组合复制</button></div>
      </div>
      <div class="row ts-combine" hidden>
        <input class="grow" aria-label="组合内容" placeholder="点击符号或在此输入文字">
        <button class="btn" data-clear>清空</button><button class="btn primary" data-copy>${icon('copy',16)}复制组合</button>
      </div>
      <div class="row ts-tabs">${groups.map(([s],i)=>`<button data-tsgroup="${i}">${s}</button>`).join('')}</div>
      <div class="ts-list"></div>
    </div></div>`
  const $=q=>root.querySelector(q)
  const search=$('.ts-search input'),output=$('.ts-combine input'),list=$('.ts-list')
  let active=0,multi=false
  function draw(){
    const q=search.value.toLowerCase().trim()
    const items=q?groups.flatMap(([g,s])=>s.filter(row=>g.includes(q)||row.join(' ').toLowerCase().includes(q))):groups[active][1]
    const unique=items.filter(([symbol],i)=>items.findIndex(r=>r[0]===symbol)===i)
    root.querySelectorAll('[data-tsgroup]').forEach((b,i)=>{b.classList.toggle('active',!q&&i===active); b.setAttribute('aria-pressed',String(!q&&i===active))})
    list.innerHTML=unique.map(([symbol,label,english])=>`<button title="${multi?'添加':'复制'} ${esc(label)} ${esc(english||'')}" data-symbol="${esc(symbol)}"><strong style="font-size:${symbol.length>6?'18':symbol.length>3?'22':'28'}px">${esc(symbol)}</strong><span>${esc(label)}</span></button>`).join('')||'<div class="empty">没找到这个符号，换个名称试试</div>'
  }
  list.addEventListener('click',async e=>{
    const b=e.target.closest('button[data-symbol]')
    if(!b)return
    const s=b.dataset.symbol
    if(multi){
      output.setRangeText(s,output.selectionStart,output.selectionEnd,'end')
      output.focus({preventScroll:true})
    } else if(await copy(s,'已复制 '+s)){
      b.classList.add('ts-copied')
      setTimeout(()=>b.classList.remove('ts-copied'),800)
    }
  })
  root.querySelectorAll('[data-tsgroup]').forEach(b=>b.onclick=()=>{active=+b.dataset.tsgroup;search.value='';draw()})
  root.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{
    multi=b.dataset.mode==='multi'
    root.querySelectorAll('[data-mode]').forEach(x=>x.classList.toggle('active',x===b))
    $('.ts-combine').hidden=!multi;draw()
  })
  search.oninput=draw
  $('[data-copy]').onclick=()=>output.value?copy(output.value,'已复制组合'):toast('先选择符号或输入文字')
  $('[data-clear]').onclick=()=>{output.value='';output.focus()}
  draw()
}
