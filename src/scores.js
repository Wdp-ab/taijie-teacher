import { icon, copy, esc } from './ui.js'

const modes = {
  total: {
    label: '总分', marks: '100', markLabel: '试卷满分',
    guide: '每行一名学生，粘贴一列总分即可。若带姓名，取最后一列成绩。',
    placeholder: '总分\n92\n78\n65',
    sample: '总分\n92\n78\n65\n86\n98\n72\n81\n69\n84\n47\n74\n90\n88\n71\n52\n76\n96\n83\n63\n79'
  },
  items: {
    label: '小题', marks: '10', markLabel: '每题满分',
    guide: '每行一人，每列一题。可带姓名和表头，不含总分列。未作答请填 0。',
    placeholder: '第1题\t第2题\t第3题\n10\t8\t6\n7\t10\t4',
    sample: '第1题\t第2题\t第3题\t第4题\t第5题\t第6题\n10\t10\t6\t10\t7\t4\n10\t8\t4\t10\t8\t2\n10\t10\t8\t10\t10\t10\n10\t10\t7\t9\t8\t6\n9\t10\t5\t10\t10\t4\n10\t10\t10\t10\t10\t8\n10\t8\t6\t8\t9\t2\n8\t7\t3\t8\t8\t0\n10\t9\t6\t10\t10\t4\n10\t10\t10\t9\t10\t8\n9\t9\t5\t10\t7\t4\n10\t8\t6\t10\t8\t2'
  },
  trend: {
    label: '多次考试', marks: '100', markLabel: '每次考试满分',
    guide: '每行一人，每列一次考试，从左到右由早到晚。空白或缺考不计入该次统计。',
    placeholder: '月考\t期中\t期末\n88\t90\t93\n63\t72\t80',
    sample: '周测一\t周测二\t期中\t期末\n66\t71\t68\t83\n79\t86\t82\t95\n52\t58\t61\t69\n92\t95\t88\t97\n64\t70\t64\t82\n83\t88\t84\t93\n57\t63\t57\t60\n78\t80\t79\t86\n91\t95\t94\t98\n69\t75\t67\t78\n49\t54\t51\t57\n75\t86\t80\t85'
  }
}
const numeric = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/
const missing = /^(?:缺考|请假|未考|缓考|缺|免考|未参加|[-—–/]+|n\/?a)?$/i
const idColumn = /^(?:姓名|名字|学生|学生姓名|考生姓名|考生|序号|学号|考号|编号|班级|name|id)$/i
const fmt = x => String(+x.toFixed(2))
const pct = x => fmt(x * 100) + '%'
const sum = v => v.reduce((a, b) => a + b, 0)
const normalize = s => s.normalize('NFKC').trim()
const fail = message => { throw new Error(message) }
const eps = 1e-8

// Only computed figures and generated column indices leave this function.
function analyse(mode, { data, marks, pass, high }) {
  const lo = Number(pass), hi = Number(high)
  if (!pass.trim() || !high.trim() || !(lo >= 0 && lo < hi && hi <= 100)) {
    fail('请检查分数线。及格线要小于优秀线，两项都应在 0% 至 100% 之间。')
  }
  const full = normalize(marks).split(/[\s,;、]+/).map(n => numeric.test(n) ? +n : NaN)
  if (full.some(n => !(n > 0 && n <= 100000))) fail('请填写大于零的满分数值。')
  const rows = []
  for (const [i,line] of data.replace(/\r\n?/g,'\n').split('\n').entries()) {
    if (!line.trim()) continue
    const cells = (line.includes('\t') ? line.split('\t') : line.trim().split(/\s*[,，;；、]\s*|\s+/)).map(normalize)
    rows.push({ line: i + 1, cells })
  }
  if (!rows.length) fail('请先粘贴学生成绩。')
  const first = rows[0].cells
  const text = c => !numeric.test(c) && !missing.test(c)
  const header = idColumn.test(first[0]) ||
    (first.every(c => text(c) || !c) && first.some(c => /成绩|分数|总分|得分|周测|测验|月考|期[中末]|考试|单元|模拟|第.*[题次]|^[QT]\d+|题\d+|^score$/i.test(c))) ||
    (mode !== 'total' && first.length > 1 && first.slice(1).every(text) && rows.length > 1 && rows[1].cells.some(c => numeric.test(c)))
  if (header) rows.shift()
  if (!rows.length) fail('表头下方还没有成绩，请再粘贴几行分数。')
  let skip = 0
  if (mode !== 'total') {
    if (header) {
      while (skip < first.length && (!first[skip] || idColumn.test(first[skip]))) skip++
    }
    if (!skip && rows.every(r => r.cells.length > 1 && text(r.cells[0]))) skip = 1
  }
  const size = mode === 'total' ? 1 : rows[0].cells.length - skip
  if (size < 1) fail('没有找到分数列，请检查表格。')
  if (size > 300) fail('一次可分析 300 列成绩，建议分卷粘贴。')
  if (mode === 'trend' && size < 2) fail('请按时间顺序至少粘贴两列考试成绩。')
  if (full.length > 1 && full.length !== size) fail('识别到 ' + size + ' 列成绩。请填一个统一满分，或按顺序填 ' + size + ' 个满分。')
  const maxima = full.length > 1 ? full : Array(size).fill(full[0])
  const columns = Array.from({length: size}, () => [])
  const totals = []
  for (const row of rows) {
    const cells = mode === 'total' ? row.cells.slice(-1) : row.cells.slice(skip)
    const at = '第 ' + row.line + ' 行'
    if (cells.length !== size) fail(at + '有 ' + cells.length + ' 列成绩，应有 ' + size + ' 列。请检查空格或缺失数据。')
    if (cells.every(c => missing.test(c))) continue
    const values = cells.map((cell, i) => {
      const pos = at + (size > 1 ? '第 ' + (i+1) + ' 个分数' : '')
      if (missing.test(cell)) {
        if (mode === 'trend') return null
        fail(pos + '缺失。小题未作答请填 0，整卷缺考请删除该行。')
      }
      if (!numeric.test(cell)) fail(pos + '格式有误。请粘贴数值成绩，第一行可保留表头。')
      const n = Number(cell)
      if (n < 0 || n > maxima[i]) fail(pos + '超出范围，请核对成绩和满分。')
      columns[i].push(n)
      return n
    })
    if (mode !== 'trend') totals.push(+sum(values).toFixed(8))
  }
  function stats(arr, max) {
    const count = arr.length
    if (!count) fail('没有可用成绩，请检查是否存在整列缺考。')
    const mean = sum(arr) / count
    const passN = arr.filter(x => x + eps >= max * lo / 100).length
    const highN = arr.filter(x => x + eps >= max * hi / 100).length
    const bins = [0,0,0,0,0]
    let min = Infinity, top = -Infinity
    for (const n of arr) {
      bins[[60,70,80,90,Infinity].findIndex(p => n + eps < max * p / 100)]++
      min = Math.min(min,n)
      top = Math.max(top,n)
    }
    return {count, max, mean, passN, highN, pass:passN/count, high:highN/count, min, top, bins, rate:mean/max}
  }
  const exams = mode === 'trend' ? columns.map((v,i) => stats(v, maxima[i])) : []
  const current = exams.length ? exams.at(-1) : stats(totals, sum(maxima))
  const items = mode === 'items' ? columns.map((v,i) => {
    const mean = sum(v)/v.length, max = maxima[i]
    return {id:i+1, mean, max, rate:mean/max, lost:v.filter(n => n < max).length}
  }).sort((a,b) => b.lost - a.lost || a.rate - b.rate || a.id - b.id) : []
  return {current, exams, items, lo, hi, absent:rows.length-current.count}
}

function bands(s) {
  const bounds = [0,0.6,0.7,0.8,0.9,1].map(p => fmt(s.max*p))
  return s.bins.map((n,i) => ({
    n, label: i === 0 ? '低于 ' + bounds[1] : i === 4 ? bounds[i] + ' 至 ' + bounds[i+1] : bounds[i] + ' 至 <' + bounds[i+1]
  }))
}

function compose({current:s, exams, items, lo, hi}) {
  const lines = [
    '【我有什么】','这是需要讲评的班级汇总数据。',
    '本次实考 ' + s.count + ' 人，满分 ' + fmt(s.max) + ' 分，平均 ' + fmt(s.mean) + ' 分，最高 ' + fmt(s.top) + ' 分，最低 ' + fmt(s.min) + ' 分。',
    '及格线为满分的 ' + lo + '%，及格率 ' + pct(s.pass) + '。优秀线为满分的 ' + hi + '%，优秀率 ' + pct(s.high) + '。两条线均含本数。',
    '分数段人数：' + bands(s).map(b => b.label + ' 分 ' + b.n + ' 人').join('，') + '。'
  ]
  if (items.length) {
    lines.push('小题统计，按未得满分人数从多到少排序。题号按粘贴列从 1 开始，失分包含部分得分。')
    for (const q of items) lines.push('第' + q.id + '题：满分 ' + fmt(q.max) + '，平均 ' + fmt(q.mean) + '，得分率 ' + pct(q.rate) + '，失分 ' + q.lost + ' 人。')
  }
  if (exams.length) {
    lines.push('各次考试按先后排列，最后一次即本次。缺考不计入该次。')
    exams.forEach((e,i) => lines.push('第' + (i+1) + '次：实考 ' + e.count + ' 人，满分 ' + fmt(e.max) + '，平均 ' + fmt(e.mean) + '，平均得分率 ' + pct(e.rate) + '，及格率 ' + pct(e.pass) + '，优秀率 ' + pct(e.high) + '。'))
  }
  lines.push('', '【想怎么做】','请核对统计口径。区分失分人数与平均失分，多次考试先核对可比性。无原题不推断考点，无作答证据不认定错因。补练仅从可核验的原卷选取，不编题或改题。','','【最终产物】','列出统计表、优先讲评项、证据和待核对材料。若引用原题，注明卷名、题号和页码或链接。')
  return lines.join('\n')
}

function detailTable(headers, rows) {
  return '<div class="sc-over"><table><thead><tr>' + headers.map(h=>'<th>'+h+'</th>').join('') +
    '</tr></thead><tbody>' + rows.map(row => '<tr>' + row.map(cell=>'<td>'+cell+'</td>').join('') + '</tr>').join('') + '</tbody></table></div>'
}

function trendChart(exams) {
  const w = Math.max(400, exams.length*64), h = 156
  const xy = exams.map((e,i) => [42 + i*(w-68)/(exams.length-1), 26 + 102*(1-e.rate)])
  const grid = [0,50,100].map(p => {
    const y = 128 - 1.02*p
    return '<text x="30" y="'+(y+4)+'" text-anchor="end">'+p+'%</text><path d="M36 '+y+'H'+(w-10)+'" stroke="var(--line)" stroke-dasharray="4 3"/>'
  }).join('')
  const dots = xy.map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="4" fill="white" stroke="var(--brand)" stroke-width="2"/><text x="'+x+'" y="'+(y-10)+'" text-anchor="middle" fill="var(--brand)">'+pct(exams[i].rate)+'</text><text x="'+x+'" y="150" text-anchor="middle">第'+(i+1)+'次</text>').join('')
  return '<div class="scroll-x"><svg role="img" aria-label="班级平均得分率变化" width="100%" style="min-width:'+w+'px" viewBox="0 0 '+w+' '+h+'" font-size="11" fill="var(--muted)">' + grid +
    '<polyline points="'+xy.map(p=>p.join(',')).join(' ')+'" fill="none" stroke="var(--brand)" stroke-width="2.5" stroke-linejoin="round"/>' + dots + '</svg></div>'
}

function results({current:s, exams, items, lo, hi, absent}, demo) {
  const kpis = [['平均分',fmt(s.mean)],['最高分',fmt(s.top)],['最低分',fmt(s.min)],['及格率',pct(s.pass)],['优秀率',pct(s.high)]]
  let html = '<section class="panel stack"><div class="between"><div class="row"><h3 class="section-title">'+ (exams.length ? '最近一次考试' : '全班概况') + '</h3>' +
    (demo ? '<span class="tag">示例数据</span>' : '') + '</div><span class="muted">实考 '+s.count+' 人'+(absent?' · 缺考 '+absent+' 人':'')+' · 满分 '+fmt(s.max)+'</span></div>' +
    '<div class="sc-kpis">' + kpis.map(([label,num])=>'<div><span>'+label+'</span><strong>'+num+'</strong></div>').join('') + '</div>' +
    '<div class="sc-lines">及格 ≥ '+fmt(s.max*lo/100)+' 分（'+s.passN+' 人）　优秀 ≥ '+fmt(s.max*hi/100)+' 分（'+s.highN+' 人）</div></section>'
  if (items.length) {
    const first = items[0]
    const advice = first.lost ? '第 '+first.id+' 题有 '+first.lost+' 人未得满分，平均失分 '+fmt(first.max-first.mean)+' 分。' : '所有小题均为满分。'
    html += '<section class="panel stack"><div class="between"><h3 class="section-title">高频失分题</h3><span class="muted">题号对应原表中的分数列</span></div><div class="hint">'+advice+'</div>' +
      detailTable(['题号','失分人数 ↓','均分 / 满分','得分率'],items.map(q=>['第 '+q.id+' 题',q.lost+' 人',fmt(q.mean)+' / '+fmt(q.max),'<span class="sc-meter"><i style="width:'+pct(q.rate)+'"></i></span>'+pct(q.rate)])) +
      '<p class="muted">失分人数包含部分得分的学生。得分率 = 小题均分 ÷ 小题满分。</p></section>'
  }
  if (exams.length) {
    html += '<section class="panel stack"><h3 class="section-title">平均得分率走势</h3>' + trendChart(exams) +
      detailTable(['场次','实考','均分 / 满分','及格率','优秀率'],exams.map((e,i)=>['第 '+(i+1)+' 次',e.count+' 人',fmt(e.mean)+' / '+fmt(e.max),pct(e.pass),pct(e.high)])) +
      '<p class="muted">按各次实考人数统计。比较趋势时请一并考虑试卷难度和缺考情况。</p></section>'
  }
  const ranges = bands(s).reverse()
  html += '<section class="panel stack"><div class="between"><h3 class="section-title">分数段分布</h3><span class="muted">人数 · 占比</span></div><div class="sc-bands">' +
    ranges.map(b=>'<div><span>'+b.label+'</span><span class="sc-meter"><i style="width:'+pct(b.n/s.count)+'"></i></span><span>'+b.n+' 人 · '+pct(b.n/s.count)+'</span></div>').join('') + '</div></section>'
  return html
}

export function scores(root) {
  let mode = 'total'
  const inputs = Object.fromEntries(Object.entries(modes).map(([key,m])=>[key,{data:m.sample,marks:m.marks,pass:'60',high:'85',demo:true}]))
  root.innerHTML = `<div class="sc-grid">
    <div class="stack sc-control">
      <section class="panel stack">
        <div class="between"><h3 class="section-title">成绩录入</h3><button class="btn sm" data-sample>${icon('file-spreadsheet',15)}载入示例</button></div>
        <div class="seg sc-modes">${Object.entries(modes).map(([k,m])=>'<button data-mode="'+k+'">'+m.label+'</button>').join('')}</div>
        <p class="muted" data-guide></p>
        <div><div class="between sc-caption"><label for="sc-data">从 Excel 粘贴</label><button data-clear>清空</button></div>
          <textarea id="sc-data" rows="7" wrap="off" autocomplete="off" spellcheck="false"></textarea>
        </div>
        <label class="field"><span data-markname></span><input data-mark autocomplete="off"><span class="muted" data-markhelp></span></label>
        <div class="row">
          <label class="field grow">及格线 (%)<input data-pass type="number" inputmode="decimal" min="0" max="100" step="any"></label>
          <label class="field grow">优秀线 (%)<input data-high type="number" inputmode="decimal" min="0" max="100" step="any"></label>
        </div>
        <p class="muted sc-privacy">${icon('shield-check',16)}<span>数据只在本页计算，刷新后清空。建议只粘贴分数。</span></p>
      </section>
      <section class="panel stack sc-ai">
        <button class="btn primary" data-copy>${icon('copy',17)}复制 AI 学情分析提示词</button>
        <p class="muted">只复制汇总统计，不含姓名和原始表格。粘贴到豆包即可继续分析。</p>
        <details><summary>预览提示词</summary><pre></pre></details>
      </section>
    </div>
    <div class="stack sc-results" aria-live="polite"></div>
  </div>`
  const get = s => root.querySelector(s)
  const data = get('#sc-data'), marks = get('[data-mark]'), pass = get('[data-pass]'), high = get('[data-high]')
  const target = get('.sc-results'), button = get('[data-copy]'), preview = get('pre')
  function update() {
    const source = inputs[mode]
    Object.assign(source,{data:data.value,marks:marks.value,pass:pass.value,high:high.value})
    try {
      const record = analyse(mode, source)
      target.innerHTML = results(record,source.demo)
      preview.textContent = compose(record)
      button.disabled = false
    } catch (err) {
      const empty = !source.data.trim()
      target.innerHTML = '<section class="panel sc-issue">'+(empty ? icon('chart-column',32) : icon('circle-alert',30))+'<h3 class="section-title">'+(empty?'粘贴成绩，自动生成分析':'请检查录入内容')+'</h3><p class="muted">'+(empty?'也可以点击「载入示例」查看效果。':esc(err.message))+'</p></section>'
      preview.textContent = '完成成绩录入后即可预览。'
      button.disabled = true
    }
  }
  function show(key) {
    mode = key
    const m = modes[key], saved = inputs[key]
    root.querySelectorAll('[data-mode]').forEach(b=>{
      const on = b.dataset.mode === mode
      b.classList.toggle('active',on)
      b.setAttribute('aria-pressed',String(on))
    })
    get('[data-guide]').textContent = m.guide
    get('[data-markname]').textContent = m.markLabel
    get('[data-markhelp]').textContent = mode === 'total' ? '' : '满分相同填一个数，满分不同按列填写，用空格分开。'
    get('[data-markhelp]').hidden = mode === 'total'
    data.placeholder = m.placeholder
    data.value = saved.data
    marks.value = saved.marks
    pass.value = saved.pass
    high.value = saved.high
    update()
  }
  root.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => show(b.dataset.mode))
  get('[data-clear]').onclick = () => {
    inputs[mode].demo = false
    data.value = ''
    data.focus()
    update()
  }
  get('[data-sample]').onclick = () => {
    if (data.value.trim() && !inputs[mode].demo && !window.confirm('用示例替换当前输入的成绩和满分设置？')) return
    Object.assign(inputs[mode], {data:modes[mode].sample,marks:modes[mode].marks,demo:true})
    show(mode)
  }
  data.addEventListener('paste', e => {
    if (inputs[mode].demo && e.clipboardData) {
      e.preventDefault()
      data.value = e.clipboardData.getData('text/plain')
      inputs[mode].demo = false
      update()
    }
  })
  data.oninput = () => { inputs[mode].demo = false; update() }
  for (const input of [marks,pass,high]) input.oninput = update
  button.onclick = () => copy(preview.textContent, '已复制汇总数据和提示词，可粘贴到豆包')
  show(mode)
}
