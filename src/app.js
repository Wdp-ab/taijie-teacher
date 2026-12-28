import {icon,esc,toast,copy} from './ui.js'
import {plot,compare,grid} from './graphs.js'
import {experiment} from './experiment.js'
import {forces,meter} from './physics.js'
import {scores} from './scores.js'
import {formula,symbols} from './formula.js'
import {papers,photos} from './pages.js'
import {prompts} from './prompts.js'

const tools=[
 ['formula','公式编辑器','编辑数理公式，导出图片或 Word','sigma','teal',1,formula,'数学公式 物理公式 latex 分数 根号 理科 公式转换 WPS'],
 ['papers','截图拼卷','粘贴题目截图，排版成 A4 练习卷','files','blue',1,papers,'组卷 拼图 试卷 图片 pdf 打印'],
 ['plot','动态函数绘制','拖动参数，观察函数图像变化','chart-spline','purple',2,plot,'画图 二次函数 三角函数'],
 ['scores','本地分数统计','离线核对均分、分布和小题得分率','chart-column','amber',4,scores,'考试 学生 分数 统计 excel'],
 ['grid','坐标纸生成器','设置范围与刻度，打印空白坐标系','grid-3x3','blue',2,grid,'网格 方格纸 坐标轴'],
 ['symbols','常用符号','一键复制数理符号和希腊字母','omega','purple',1,symbols,'圆周率 数学符号 物理符号 角度 单位'],
 ['photos','图片转 PDF','合并多张图片，自由调整顺序','file-image','coral',1,photos,'照片 转换 jpg 打印'],
 ['compare','函数图像对比','叠加多条曲线，对比平移和伸缩','chart-line','teal',2,compare,'函数绘图 图象 对照'],
 ['experiment','实验数据绘图','绘制散点图，拟合直线并计算斜率','chart-scatter','teal',3,experiment,'实验数据 物理实验 线性回归 excel'],
 ['meter','仪表读数模拟','切换量程，练习电流表和电压表读数','gauge','amber',3,meter,'电压表 电流表 指针 电学'],
 ['forces','受力分析绘图','绘制力的示意图，调整方向和标注','move-up-right','blue',3,forces,'受力图 斜面 重力 示意图 力学']
]
const ai=[
 ['daily','每日一练','写一句练习要求，按出处筛选已有原题','calendar-check','teal',5,prompts,'组卷 每日 练习 原题 找题 真题 课前训练'],
 ['search','专题找题','按考点和设问筛选原题，核对出处','book-search','amber',5,prompts,'学科网 搜索 真题 题库'],
 ['review','成绩与学情分析','整理匿名成绩，结合原卷分析学情','clipboard-list','coral',5,prompts,'试卷分析 成绩 错因 数据 讲评 学生'],
 ['scan','拍照识题与公式提取','从题图整理题干、公式与选项','scan-text','purple',5,prompts,'图片 拍照 图片识别 OCR 题目 latex 识别公式'],
 ['lesson','教案生成','根据教材、原题和学情安排课堂','book-open','blue',5,prompts,'备课 教学设计 智能教案']
]
const cats=['全部工具','备课办公','数学教学','物理教学','学情分析','AI 提示词']
const nav=[['home','教学工具','layout-grid'],['ai','AI 提示词','sparkles'],['stars','我的收藏','star']]
const all=[...tools,...ai]
const get=id=>document.getElementById(id)
const find=id=>all.find(t=>t[0]===id)
const stars=new Set()
try{for(const id of JSON.parse(localStorage.getItem('taijie:star')||'[]'))if(find(id))stars.add(id)}catch{}
let cat=0,mode='home',q='',layout='tiles',scroll=0
const addPrompt=`【我有什么】
我有「台阶教师」项目，https://github.com/Wdp-ab/taijie-teacher 。若无法读取仓库，请向我要源码或 HTML 文件。

【想怎么做】
增加【描述教学需求】。先核对现有工具和页面，在副本中实现，保留已有功能。无需安装或密钥，不调用付费接口，不向外发送数据。涉及 AI 时只整理可复制的提示词，涉及试题时只检索可核验原题。

【最终产物】
交付可离线打开的完整 HTML、改动说明和验证步骤。不能直接生成文件时，明确说明能完成的部分。`
const starButton=([id,title])=>`<button class="star-action ${stars.has(id)?'chosen':''}" data-star="${id}" aria-pressed="${stars.has(id)}" aria-label="${stars.has(id)?'取消收藏':'收藏'}${title}" title="${stars.has(id)?'取消收藏':'收藏'}">${icon('star',18)}</button>`
const colorIcon=([,,,i,c],s=25)=>`<span class="tool-symbol c-${c}">${icon(i,s)}</span>`
get('app').innerHTML=`
<header class="mast"><div class="mast-inner wrap">
 <a class="brand" href="#home" data-tab="home">${get('logo').innerHTML}台阶教师</a>
 <nav aria-label="主要导航">${nav.map(([id,title,ic])=>`<a href="#${id}" data-tab="${id}">${icon(ic,18)}${title}</a>`).join('')}</nav>
 <div class="mast-end"><span class="local" title="教学工具在浏览器本地运行">本地运行</span><button class="help-trigger" aria-label="使用帮助" data-help>${icon('circle-help',19)}<span>使用帮助</span></button></div>
</div></header>
<main class="wrap">
 <section id="home">
  <div class="hero">
   <div class="hero-art">${get('banner').innerHTML}</div>
   <div class="hero-body">
    <h1 id="hero-title">数理教学工具箱</h1>
    <div class="finder">${icon('search',20)}<input type="text" id="query" aria-label="搜索工具或提示词" placeholder="搜索工具或 AI 提示词" autocomplete="off"><kbd id="shortcut">Ctrl K</kbd><button class="icon-btn" id="clear" aria-label="清空搜索" hidden>${icon('x',16)}</button></div>
   </div>
  </div>
  <div class="filterbar"><div id="filters"></div><div id="viewswitch"><button aria-label="网格视图" data-layout="tiles">${icon('layout-grid',17)}</button><button aria-label="列表视图" data-layout="lines">${icon('list',19)}</button></div></div>
  <div id="catalog"></div>
 </section>
 <section id="work" hidden>
  <div id="workhead"></div>
  <div id="tools"></div>
 </section>
</main>
<dialog class="basic-dialog" id="help-dialog"><div class="stack">
 <div class="between"><h2 class="section-title">使用台阶教师</h2><button class="icon-btn" aria-label="关闭" data-close>${icon('x')}</button></div>
 <div class="help-items">
  <p><strong>双击打开，离线可用</strong>把 HTML 文件存到电脑，使用新版 Edge 或 Chrome 打开。工具在本机处理数据，网页不会上传题图和成绩。</p>
  <p><strong>用好 AI 提示词</strong>选择模板并填写要求，将预览内容复制给豆包。图片和文档需要另行添加，发送前请先去除学生姓名、学号等信息。采用题目或答案前请自行核验。</p>
  <p><strong>保存与收藏</strong>点星标收藏工具。提示词页可手动保存常用要求，保存在本机当前浏览器内。学情模板只保存下拉选项，不保存成绩和文字。请勿在其他模板中填入个人信息。</p>
  <p><strong>添加功能</strong>首页的“添加功能”可复制一段扩展提示词，供维护项目时使用，不会修改当前文件。</p>
 </div>
 <details><summary>版本 1.0 · 开源组件许可</summary><pre id="license-text"></pre></details>
</div></dialog>`
get('license-text').textContent=get('licenses').content.textContent
const query=get('query')
if(/Mac|iPhone|iPad/.test(navigator.platform))get('shortcut').textContent='⌘ K'
function renderCatalog(){
  const txt=q.toLowerCase().replace(/\s+/g,'')
  get('hero-title').textContent=mode==='home'?'数理教学工具箱':mode==='ai'?'AI 提示词库':'我的收藏'
  get('clear').hidden=!q
  get('shortcut').hidden=!!q
  get('filters').innerHTML=txt?`<span class="search-label">搜索结果</span>`:
    mode==='home'?cats.slice(0,5).map((name,i)=>`<button data-cat="${i}" aria-pressed="${i===cat}" class="${i===cat?'active':''}">${name}</button>`).join(''):
    mode==='ai'?'<span class="result-intro">填写教学要求，复制提示词发给豆包</span>':`<span class="search-label">已收藏 ${stars.size} 项</span>`
  document.querySelectorAll('[data-layout]').forEach(el=>{el.classList.toggle('active',el.dataset.layout===layout);el.setAttribute('aria-pressed',el.dataset.layout===layout)})
  const data=txt?all.filter(t=>[t[1],t[2],cats[t[5]],t[7]].join('').replace(/\s+/g,'').toLowerCase().includes(txt)):mode==='stars'?[...stars].map(find):mode==='ai'?ai:tools.filter(t=>!cat||cat===t[5])
  const list=get('catalog')
  list.className=layout+(mode==='ai'&&!txt?' ai-catalog':'')
  list.innerHTML=data.map(t=>`<article class="tool-card">
    <a href="#${t[0]}" class="tool-link">
      ${colorIcon(t)}
      <div class="card-info"><h2>${t[1]}${t[5]===5&&mode!=='ai'?'<small>AI</small>':''}</h2><p>${t[2]}</p></div>
    </a>${starButton(t)}
  </article>`).join('')+
   (mode==='home'&&!cat&&!txt?`<button class="add-card" id="addfeature" title="复制项目扩展提示词"><span>${icon('plus',21)}</span><strong>添加功能</strong><small>复制扩展提示词</small></button>`:'')
  if(!data.length)list.innerHTML=`<div class="empty panel">${icon(txt?'search':'star',30)}<h3>${txt?'没有匹配的工具':'还没有收藏'}</h3><p>${txt?'试试“公式”“函数”或“出题”':'点击工具卡片右上角的星标，放到这里方便下次使用。'}</p><button class="btn" data-tab="home">查看全部工具</button></div>`
}
function route(){
 const hash=location.hash==='#variant'?'daily':location.hash.slice(1), t=find(hash),isWork=!!t
 const wasWork=!get('work').hidden
 if(!isWork)mode=nav.some(n=>n[0]===hash)?hash:'home'
 const active=t?(t[5]===5?'ai':'home'):mode
 document.querySelectorAll('nav [data-tab]').forEach(a=>{a.classList.toggle('current',a.dataset.tab===active);if(a.dataset.tab===active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')})
 document.title= isWork?t[1]+' · 台阶教师':'台阶教师 · 数理教学工具箱'
 if(isWork&&!wasWork)scroll=window.scrollY
 get('home').hidden=isWork
 get('work').hidden=!isWork
 if(!t){
   renderCatalog()
   window.scrollTo(0,wasWork?scroll:0)
   return
 }
 window.scrollTo(0,0)
 get('workhead').innerHTML=`<a class="btn back-link" href="#${mode}">${icon('arrow-left',17)}返回</a>${colorIcon(t,22)}<div class="work-name"><h1>${t[1]}</h1><div class="muted">${t[2]}</div></div>${starButton(t)}`
 for(const child of get('tools').children)child.hidden=child.id!=='tool-'+hash
 let root=get('tool-'+hash)
 if(!root){
   root=document.createElement('div');root.id='tool-'+hash; root.className='tool-root'
   get('tools').append(root)
   t[6](root,hash)
 }
}
query.addEventListener('input',()=>{q=query.value;renderCatalog()})
function clearQuery(){q='';query.value='';renderCatalog();query.focus()}
get('clear').onclick=clearQuery
window.addEventListener('hashchange',route)
document.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]'))return
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
   e.preventDefault()
   if(get('home').hidden){location.hash='home';setTimeout(()=>{query.focus();query.select()},30)}
   else{query.focus();query.select()}
 }
 if(e.target===query&&e.key==='Escape')clearQuery()
 if(e.target===query&&e.key==='Enter'&&!e.isComposing)get('catalog').querySelector('.tool-link')?.click()
})
document.addEventListener('click',e=>{
 const el=e.target.closest('button,a')
 if(!el||el.closest('#tools'))return
 const d=el.dataset
 if(d.tab!==undefined&&!(e.ctrlKey||e.metaKey||e.shiftKey)){
   e.preventDefault();q='';query.value='';cat=0;scroll=0
   if(location.hash==='#'+d.tab)route()
   else location.hash=d.tab
 }else if(d.cat!==undefined){cat=+d.cat;renderCatalog()}
 else if(d.layout){layout=d.layout;renderCatalog()}
 else if(d.star){
   const id=d.star
   if(stars.has(id))stars.delete(id);else stars.add(id)
   try{localStorage.setItem('taijie:star',JSON.stringify([...stars]))}catch{}
   el.outerHTML=starButton(find(id))
   if(mode==='stars'&&!get('home').hidden)renderCatalog()
   toast(stars.has(id)?'已加入我的收藏':'已取消收藏')
 }else if(el.id==='addfeature')copy(addPrompt,'已复制“添加功能”提示词')
 else if(d.help!==undefined)get('help-dialog').showModal()
 else if(d.close!==undefined&&el.closest('#help-dialog'))get('help-dialog').close()
})
get('help-dialog').addEventListener('click',e=>{if(e.target===e.currentTarget)e.currentTarget.close()})
route()
