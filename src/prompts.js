import {icon, copy, esc, toast} from './ui.js'

const grades=['七年级','八年级','九年级','高一','高二','高三']
const sources=['优先学科网，允许其他可核实来源','仅限学科网','仅限我提供的文件','公开可核验的原题及我提供的材料']
const originals='只用能核对原文的已有原题。不得编题、改题、拼接题目或虚构来源。题量不足就留缺，写明原因。'
const locator='每题注明来源、原题号及可核对的原文链接，或标明附件名和页码。缺失的信息如实标明。'
const sourceRule=f=>f.limit==='仅限我提供的文件'
  ?'只查阅我提供的材料，不联网。缺少文件时先向我要文件。'
  :'请说明实际能访问的资料。只有标题、摘要或受权限限制时，不把它当作已核验的题。'
const prefix=(label,v)=>v?label+v+'。':''
const dailySamples={
  math:{subject:'数学',grade:'九年级',focus:'从我提供的试卷里选 3 道二次函数原题，10 分钟。只练一次水平平移，两道求解析式，一道求对称轴。',limit:'仅限我提供的文件'},
  physics:{subject:'物理',grade:'九年级',focus:'找 3 道双量程电流表读数原题做 10 分钟课前练习，保留清晰的表盘与接线图，重点区分量程和分度值。'}
}
const templates={
  daily:{
    title:'每日一练',
    fields:[['focus','用一句话说说今天想练什么','如 找 3 道含图的电路原题，10 分钟内做完，只练串并联判断。',3]],
    options:[['count','题量','如 3 道'],['minutes','练习时间','如 10 分钟'],['limit','原题范围',['按这次需求选择',...sources]]],
    extra:'如 面向基础薄弱的学生，先易后难，答案另页。',
    guide:'只写一句话也可以。若指定了试卷，请把原卷和提示词一起发给豆包。',
    sections:f=>[
      '我教'+f.who+'，需要一份每日一练。'+(f.focus?'这次的需求是“'+f.focus+'”':'请先问我本次要练的知识点和题量。')+
        prefix('\n题量为',f.count)+prefix('练习时间为',f.minutes)+(f.limit=== '按这次需求选择'?'':prefix('原题范围为',f.limit)),
      '核对考点、时间和题量。条件冲突时先确认。'+(f.limit==='按这次需求选择'?'未指定来源时优先查附件，再查能核实的公开原卷。':'')+sourceRule(f)+'\n'+originals+
        '逐题核对考点与难度，去掉重复题。保留原题号、题干、选项、图形、单位和设问。缺图影响作答的题不收录。',
      '给我两份可复制到 Word 的内容。\n学生版按由易到难排列，写清练习时长，保留答题空白，不显示答案。原文无法完整呈现时给出原卷定位，不补写题目。\n教师版逐题列考点、参考答案和核对步骤。'+locator+'区分原卷答案与自行验算结果。最后列出已核实题数和缺口。'
    ]
  },
  search:{
    title:'专题找题',
    fields:[['focus','专题或典型题型','如 二次函数顶点式与图像平移'],['where','地区、考次与年份','如 青岛近三年中考'],['limit','检索范围',sources],['need','题量与筛选条件','如 3 道基础题，排除压轴题']],
    extra:'如 先保留专题不变，地区可以再商量。',
    guide:'平台能否访问取决于外部 AI 和账号权限。拿到链接后，请回到原卷逐题核验。',
    sections:f=>[
      '我在为'+f.who+'找专题原题。'+prefix('专题为',f.focus)+prefix('地区、考次与年份为',f.where)+prefix('要求为',f.need)+prefix('检索范围为',f.limit),
      (f.focus?'':'请先问我具体专题或让我提供一道样题。')+'拆分核心考点、典型设问与同义词。逐题查看题干、图表和设问，不能把同一份试卷中分散出现的关键词算作同一道题命中。'+sourceRule(f)+'\n'+originals+'去掉不同网站重复收录的同一道题，区分真题和模拟题。',
      '按匹配程度列出已核实的原题清单。'+locator+'补充可核实的年份、地区、卷名、题型和入选理由。无法核实的线索单列，不计入命中数。若无匹配，明确写出 0 道，给三组可直接使用的检索关键词和一次只放宽一个条件的建议，等我确认。'
    ]
  },
  scan:{
    title:'拍照识题',
    fields:[['scope','识别范围',['整张图','仅荧光笔标记的题','只提取公式','仅题干和选项']],['style','公式格式',['可粘贴到公式编辑器的 LaTeX','纯文本和 Unicode 符号','LaTeX 与纯文本对照']]],
    extra:'如 注意识别动能公式中的下标 k 和速度的平方。',
    guide:'在豆包里另附已遮住学生信息的题图。得到单条 LaTeX 后，可在公式编辑器预览并导出 Word。',
    sections:f=>[
      '我有'+f.who+'的题图，识别范围为“'+f.scope+'”，公式使用'+f.style+'。没有收到图片时，请先提醒我上传。',
      '只转录我给的图片，不另行找题、解题或推断题源。'+originals+'按图片顺序和原题号逐项核对，尤其注意正负号、上下标、根号范围、分数线、矢量、单位与图中标注。不要根据常识改写原题。看不清时写“待核对”，说明需要补拍的位置。',
      (f.scope==='只提取公式'?'按图序和题号列出公式，不写解答。':'按原文分行列出指定范围内的内容，保留原有编号。图形处注明图片位置和可见标记。')+
        (f.style.includes('LaTeX')?'每条公式的 LaTeX 源码单独放进代码块中，不加美元符号、编号或公式环境。':'用括号明确分子、分母及根号的范围。')+
        (f.style==='LaTeX 与纯文本对照'?'为每条公式附上纯文本对照。':'')+'最后列出待核对项。'
    ]
  },
  lesson:{
    title:'教案生成',
    fields:[['focus','课题','如 二次函数图像的平移'],['kind','课型',['新授课','复习课','习题课','实验课']],['duration','课时',['40 分钟','45 分钟','35 分钟','50 分钟','90 分钟']],['level','学生情况','如 会读顶点式，常把平移方向看反']],
    extra:'如 用图像对比工具展示平移前后的顶点。',
    guide:'可以在豆包里附上有权使用的教材页、原卷或旧教案。例题不足时保留空位。',
    sections:f=>[
      '我准备为'+f.who+'上一节'+f.duration+'的'+f.kind+'。'+prefix('课题为',f.focus)+prefix('学生情况为',f.level)+'有附件时，依据附件核对教学范围。',
      (f.focus?'':'没有明确课题时先问我。')+'明确学生本节课应能完成的一件事。结合已知学情，设计讲解、演示、练习和反馈，标出难点与观察依据。缺少学情时，注明哪些是待确认的假设。'+
        (f.subject==='物理'?'说明物理量、单位、适用条件和实验注意事项。':'写清关键等式、成立条件和推理依据。')+
        '\n例题、随堂题和课后题均遵循同一规则。'+originals+'不得臆造课标条款或教材页码。',
      '给出教学目标和按分钟安排的流程表，时间合计'+f.duration+'。每个环节列出教师讲解、学生操作和可观察的学习结果。附简明板书和原题清单。'+locator+'答案与评分要点单列。没有适合的原题时注明空缺和选题条件，其他教案内容照常完成。'
    ]
  },
  review:{
    title:'成绩与学情分析',
    fields:[['aggregate','匿名成绩或情况说明','可粘贴文字、表格或汇总数字。也可留空，稍后在豆包里附成绩截图或文件。',5,24000],
      ['focus','考查范围与计分说明','如 期中考试，每题 10 分，缺考不计分'],
      ['target','分析重点',['先补全班共性漏洞','关注基础薄弱的学生','区分审题、方法和计算问题','比较多次考试的表现']],
      ['duration','讲评时间',['暂不安排讲评','40 分钟','45 分钟','20 分钟','15 分钟','一节课']]],
    extra:'如 先列出最需要核对的两题，给出判断依据。',
    guide:'无需整理成 Excel。先去除姓名、学号等信息。仅在豆包中添加匿名附件，工作台不会读取附件。',
    sections:f=>[
      '我教'+f.who+'。'+prefix('本次考查与计分说明为',f.focus)+prefix('分析重点为',f.target)+
        (f.aggregate?'\n以下是匿名数据或说明，如另附图片或文件请一起核对。\n'+f.aggregate:'请读取我随附的匿名成绩图片、文件或文字说明。没有收到材料时先向我要材料。'),
      '先把文字、截图或文件整理成可核对的表格。确认人数、满分、缺考和缺失值。模糊数字、重复记录和口径不明处先标注并询问，不把缺失当作零分。\n按已有数据统计。总分可算均值和分布，及格率与优秀率须先确认分数线。小题得分率按实际得分合计除以有效作答人数对应的满分合计计算，区分失分人数与零分人数。多次考试先核对满分和可比性。\n没有题干不推断考点，没有作答过程不认定错因。需要补练时，'+originals,
      '先给汇总表、计算口径与待核对项，再列有证据的发现、待验证的推测和下一步需要的材料。只有情况说明时仅做定性梳理，不虚构统计数字。'+
        (f.duration==='暂不安排讲评'?'按优先顺序给出教学建议。':'据此安排'+f.duration+'的讲评，写明各环节时间和依据。')+
        '如推荐现有练习，'+locator+'不输出学生身份信息和个人排名。'
    ]
  }
}
const headings=['【我有什么】','【想怎么做】','【最终产物】']
const inline=s=>s.trim().replace(/【(我有什么|想怎么做|最终产物)】/g,'「$1」')
function compose(t,values){
  const f=Object.fromEntries(Object.entries(values).map(([key,value])=>[key,inline(value)]))
  f.who=f.grade+f.subject
  const parts=t.sections(f)
  if(f.extra) parts[1]='补充要求为“'+f.extra+'”。\n'+parts[1]
  return parts
}

function field([name,label,choices,lines,max=220]){
  const input=Array.isArray(choices)
    ? '<select name="'+name+'">'+choices.map(v=>'<option>'+esc(v)+'</option>').join('')+'</select>'
    : lines?'<textarea rows="'+lines+'" name="'+name+'" maxlength="'+max+'" placeholder="'+esc(choices)+'"></textarea>'
    : '<input name="'+name+'" maxlength="'+max+'" placeholder="'+esc(choices)+'">'
  return '<label class="field"><span>'+esc(label)+'</span>'+input+'</label>'
}

// No writes on mount, typing or copying. The review template only stores select values.
function attachPreferences(root,key,t,form,refresh){
  const $=s=>root.querySelector(s)
  const slot='taijie:prompt:v1:'+key
  const list=$('[data-pref-list]'), names=$('[data-pref-choice]')
  const namesToSave=Array.from(form.elements)
    .filter(el=>el.name && (key!=='review'||el.tagName==='SELECT')).map(el=>el.name)
  const message=$('[data-pref-info]')
  let local=true, entries=[]
  function update(){
    list.hidden=!entries.length
    names.replaceChildren(...entries.map((item,i)=>new Option(item.title,String(i))))
    const scope=key==='review'?'仅保存学科、年级、分析重点与时间，不保存任何文字输入。':'保存当前模板的填写内容，请勿填写个人信息。'
    message.textContent=(local?'本机保存，需使用同一浏览器打开。':'浏览器限制了存储，所存要求仅本次打开有效。')+scope
  }
  function write(){
    if(local){
      try{
        if(entries.length) localStorage.setItem(slot,JSON.stringify(entries))
        else localStorage.removeItem(slot)
      } catch { local=false }
    }
    update()
  }
  try {
    const data=JSON.parse(localStorage.getItem(slot)||'[]')
    if(Array.isArray(data)) entries=data.filter(item=>typeof item?.title==='string'&&item.values&&typeof item.values==='object')
  } catch { local=false }
  update()
  $('[data-save-prefs]').onclick=()=>{
    const values=Object.fromEntries(namesToSave.map(k=>[k,form.elements.namedItem(k).value]))
    const detail=(values.focus||values.target||values.scope||values.extra||t.title).trim().replace(/\s+/g,' ')
    const title=values.grade+values.subject+' · '+detail.slice(0,30)+(detail.length>30?'…':'')
    entries=entries.filter(item=>JSON.stringify(item.values)!==JSON.stringify(values))
    entries.unshift({title,values})
    write()
    toast(local?'常用要求已保存到本机':'已临时保存，关闭页面后失效')
  }
  $('[data-load-prefs]').onclick=()=>{
    const item=entries[Number(names.value)]
    if(!item)return
    for(const key of namesToSave){
      const el=form.elements.namedItem(key),v=item.values[key]
      if(typeof v!=='string')continue
      if(el.tagName==='SELECT'&& !Array.from(el.options).some(o=>o.value===v))continue
      el.value=el.maxLength>0?v.slice(0,el.maxLength):v
    }
    refresh()
    toast(key==='review'?'已载入设置，文字输入未更改':'已载入常用要求')
  }
  $('[data-delete-prefs]').onclick=()=>{
    const index=Number(names.value)
    if(!entries[index]||!window.confirm('删除这条常用要求？当前填写的内容将保留。'))return
    entries.splice(index,1)
    const wasLocal=local
    write()
    toast(wasLocal&&!local?'浏览器限制了存储，无法删除本机记录':'已删除这条常用要求')
  }
}

export function prompts(root,key){
  const t=templates[key],daily=key==='daily'
  const $=s=>root.querySelector(s)
  root.innerHTML=`<div class="prompt-work">
    <div class="stack">
      <form class="panel stack prompt-form" autocomplete="off">
        <div class="between"><h2 class="section-title">填写要求</h2>
          <button type="button" class="btn sm" data-reset-prompt>${icon('rotate-ccw',15)}重置</button></div>
        <div class="prompt-pair">${field(['subject','学科',['数学','物理']])}${field(['grade','年级',grades])}</div>
        ${t.fields.map(field).join('')}
        ${daily?`<div class="row prompt-examples"><button type="button" class="btn sm soft" data-daily-example="math">九年级数学示例</button>
          <button type="button" class="btn sm soft" data-daily-example="physics">九年级物理示例</button></div>
          <details class="prompt-opts"><summary>题量、时间和来源（选填）</summary>
            <div class="prompt-pair">${t.options.slice(0,2).map(field).join('')}</div>${field(t.options[2])}
          </details>`:''}
        ${field(['extra','补充要求（选填）',t.extra,2,1200])}
        <div class="hint">${esc(t.guide)}</div>
        ${key==='scan'?'<a class="btn" href="#formula">打开公式编辑器</a>':''}
      </form>
      <section class="panel stack prompt-prefs">
        <div class="between"><h3 class="section-title">常用要求</h3>
          <button type="button" class="btn sm" data-save-prefs>${icon('bookmark',15)}保存当前要求</button></div>
        <div class="prompt-chosen" data-pref-list hidden>
          <select data-pref-choice aria-label="已保存的常用要求"></select>
          <button type="button" class="btn sm" data-load-prefs>载入</button>
          <button type="button" class="btn sm danger" data-delete-prefs>删除</button>
        </div>
        <p class="muted" data-pref-info></p>
      </section>
    </div>
    <section class="panel stack prompt-preview">
      <div class="between"><h2 class="section-title">提示词预览</h2>
        <button class="btn primary" type="button" data-copy-prompt>${icon('copy',17)}复制提示词</button></div>
      <div class="prompt-text"></div>
      <p class="muted">${icon('shield-check',16)}本页仅整理文字，不会自动发送。复制后粘贴到豆包，按需另附匿名材料。请回到原始资料核验。</p>
    </section>
  </div>`
  const form=$('form'),view=$('.prompt-text')
  function refresh(){
    const parts=compose(t,Object.fromEntries(new FormData(form)))
    view.replaceChildren()
    for(const [i,title] of headings.entries()){
      if(i) view.append('\n\n')
      const label=document.createElement('strong')
      label.textContent=title
      view.append(label,'\n'+parts[i])
    }
  }
  function reset(example){
    form.reset()
    form.elements.grade.value=daily?'九年级':'八年级'
    if(example) for(const [key,value] of Object.entries(example))form.elements.namedItem(key).value=value
    refresh()
  }
  form.addEventListener('submit',e=>e.preventDefault())
  form.addEventListener('input',refresh)
  form.addEventListener('change',refresh)
  $('[data-reset-prompt]').onclick=()=>reset()
  for(const el of root.querySelectorAll('[data-daily-example]')){
    el.onclick=()=>reset(dailySamples[el.dataset.dailyExample])
  }
  $('[data-copy-prompt]').onclick=()=>copy(view.textContent,'提示词已复制，可以粘贴到豆包')
  attachPreferences(root,key,t,form,refresh)
  reset()
}

