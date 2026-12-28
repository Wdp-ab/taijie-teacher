// Run after npm run build: node checks/prompts.cjs
// Uses installed Chrome. BROWSER may point to another Chromium executable.
const assert = require('node:assert/strict')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const {chromium} = require('playwright-core')

const app = pathToFileURL(path.resolve(__dirname, '..', '台阶教师.html')).href
const kinds = ['daily', 'search', 'review', 'scan', 'lesson']
const headings = ['【我有什么】', '【想怎么做】', '【最终产物】']
const errors = []
const requests = []

async function open(browser, blocked = false) {
  const context = await browser.newContext({viewport:{width:1366, height:768}})
  await context.setOffline(true)
  context.on('request', r => { if (/^https?:/.test(r.url())) requests.push(r.url()) })
  await context.addInitScript(deny => {
    // Keep the system clipboard untouched. Capture exactly what the app writes.
    window.copies = []
    Object.defineProperty(navigator, 'clipboard', {
      value: {writeText: async value => { window.copies.push(value) }}
    })
    if (deny) {
      Object.defineProperty(window, 'localStorage', {
        get() { throw new DOMException('Storage unavailable', 'SecurityError') }
      })
    } else {
      // A temporary write followed by removal must also fail the privacy test.
      window.storageWrites = []
      const write = Storage.prototype.setItem
      Storage.prototype.setItem = function(key, value) {
        window.storageWrites.push([String(key), String(value)])
        return write.call(this, key, value)
      }
    }
  }, blocked)
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  await page.goto(app + '#ai')
  await page.locator('.ai-catalog').waitFor()
  const links = await page.locator('.ai-catalog .tool-link').evaluateAll(els => els.map(el => el.hash.slice(1)))
  assert.deepEqual(links.sort(), [...kinds].sort())
  return page
}

async function go(page, id) {
  await page.evaluate(key => {location.hash = key}, id)
  const root = page.locator('#tool-' + id)
  await root.locator('.prompt-text').waitFor()
  return root
}

async function copied(page, root) {
  const before = await page.evaluate(() => window.copies.length)
  await root.locator('[data-copy-prompt]').click()
  const copies = await page.evaluate(() => window.copies)
  assert.equal(copies.length, before + 1)
  const output = copies.at(-1)
  assert.equal(output, await root.locator('.prompt-text').innerText())
  assert.deepEqual(output.match(/^【[^】]+】$/gm), headings)
  assert.match(output, /^【我有什么】\n\S[\s\S]+\n\n【想怎么做】\n\S[\s\S]+\n\n【最终产物】\n\S/)
  assert.match(output, /核对原文的已有原题/)
  assert.match(output, /不得编题、改题、拼接题目或虚构来源/)
  assert.match(output, /题量不足就留缺/)
  assert.doesNotMatch(output, /自编题|自行命题|生成变式|自行补题|undefined|\[object Object\]/)
  return output
}

async function removeSelected(page, root, agree) {
  page.once('dialog', dialog => agree ? dialog.accept() : dialog.dismiss())
  await root.locator('[data-delete-prefs]').click()
}

async function daily(page) {
  const root = await go(page, 'daily')
  const find = sel => root.locator(sel)
  const examples = {}
  for (const [id, subject, keyword] of [['math', '数学', '二次函数'], ['physics', '物理', '电流表']]) {
    await find('[data-daily-example=' + id + ']').click()
    assert.equal(await find('[name=grade]').inputValue(), '九年级')
    assert.equal(await find('[name=subject]').inputValue(), subject)
    const focus = await find('[name=focus]').inputValue()
    assert.ok(focus.includes(keyword))
    const output = await copied(page, root)
    assert.ok(output.includes('九年级' + subject) && output.includes(focus))
    assert.match(output, /学生版[\s\S]+教师版/)
    examples[id] = output
    await find('[data-save-prefs]').click()
    await find('[data-save-prefs]').click()
  }
  const choices = find('[data-pref-choice] option')
  assert.equal(await choices.count(), 2, 'Repeated saves should not add duplicates')
  await page.reload()
  await find('[data-pref-choice]').waitFor()
  for (const [index, id] of ['physics', 'math'].entries()) {
    await find('[data-pref-choice]').selectOption({index})
    await find('[data-load-prefs]').click()
    assert.equal(await copied(page, root), examples[id])
  }
  await removeSelected(page, root, false)
  assert.equal(await choices.count(), 2)
  await removeSelected(page, root, true)
  await page.reload()
  assert.equal(await choices.count(), 1)
  await find('[data-load-prefs]').click()
  assert.equal(await copied(page, root), examples.physics)
  await removeSelected(page, root, true)
  await page.reload()
  assert.ok(await find('[data-pref-list]').isHidden())
  assert.equal(await choices.count(), 0)
  await find('[name=focus]').fill('只找欧姆定律基础题')
  await find('.prompt-opts summary').click()
  await find('[name=count]').fill('4 道')
  await find('[name=minutes]').fill('12 分钟')
  await find('[name=limit]').selectOption({label:'仅限我提供的文件'})
  const custom = await copied(page, root)
  for (const value of ['欧姆定律','4 道','12 分钟','仅限我提供的文件']) assert.ok(custom.includes(value))
  console.log('PASS daily examples, custom options, save, reload, deduplication, cancel and delete')
}

async function review(page) {
  const root = await go(page, 'review')
  const find = sel => root.locator(sel)
  const field = name => find('[name=' + name + ']')
  const storage = () => page.evaluate(() => JSON.stringify([localStorage, sessionStorage, window.storageWrites]))
  const initial = await storage()
  const empty = await copied(page, root)
  assert.match(empty, /图片、文件或文字说明/)
  await field('subject').selectOption('物理')
  await field('grade').selectOption('高一')
  await field('duration').selectOption('15 分钟')
  const data = {
    aggregate:'匿名统计测试-A\n77.25\t93.75\n80.25\t69.75',
    focus:'模拟考范围-B',
    extra:'补充说明-C'
  }
  for (const [k,v] of Object.entries(data)) await field(k).fill(v)
  const output = await copied(page, root)
  for (const v of Object.values(data)) assert.ok(output.includes(v))
  assert.match(output, /没有题干不推断考点，没有作答过程不认定错因/)
  assert.equal(await storage(), initial, 'Typing and copying must not write to storage')
  await find('[data-save-prefs]').click()
  const saved = await storage()
  for (const v of [...Object.values(data), '匿名统计测试-A', '77.25', '69.75']) assert.ok(!saved.includes(v))
  const keys = await page.evaluate(() => {
    const records = JSON.parse(localStorage.getItem('taijie:prompt:v1:review'))
    return Object.keys(records[0].values).sort()
  })
  assert.deepEqual(keys, ['duration','grade','subject','target'])
  await page.reload()
  await find('[data-load-prefs]').click()
  for (const k of Object.keys(data)) assert.equal(await field(k).inputValue(), '')
  assert.equal(await field('subject').inputValue(),'物理')
  assert.equal(await field('grade').inputValue(),'高一')
  assert.equal(await field('duration').inputValue(),'15 分钟')
  console.log('PASS review accepts anonymous text and attachment instructions, saves only dropdown choices')
}

async function otherTemplates(page) {
  for (const id of ['search','scan','lesson']) {
    const root = await go(page, id)
    await root.locator('[name=subject]').selectOption('物理')
    await root.locator('[name=grade]').selectOption('九年级')
    await root.locator('[name=extra]').fill('核对物理量的单位')
    if (id === 'scan') await root.locator('[name=scope]').selectOption('只提取公式')
    else await root.locator('[name=focus]').fill('伏安法测电阻')
    const output = await copied(page, root)
    assert.ok(output.includes('核对物理量的单位') && output.includes('九年级物理'))
    assert.ok(output.includes(id === 'scan' ? '只提取公式' : '伏安法测电阻'))
  }
  console.log('PASS all five clipboard payloads match their previews and require verifiable existing questions')
}

async function withoutStorage(browser) {
  const page = await open(browser,true)
  for (const id of kinds) {
    const root = await go(page,id)
    assert.match(await root.locator('[data-pref-info]').innerText(), /仅本次打开有效/)
    await root.locator('[name=subject]').selectOption('物理')
    const output = await copied(page, root)
    await root.locator('[data-save-prefs]').click()
    await root.locator('[data-reset-prompt]').click()
    await root.locator('[data-load-prefs]').click()
    assert.equal(await copied(page, root), output)
    await removeSelected(page,root,true)
    assert.ok(await root.locator('[data-pref-list]').isHidden())
  }
  await page.context().close()
  console.log('PASS unavailable storage, in-memory save, load, copy and delete')
}

async function mobile(browser) {
  const page = await open(browser)
  for (const width of [320,390,768]) {
    await page.setViewportSize({width,height:844})
    for (const id of kinds) {
      const root = await go(page,id)
      if (id === 'daily') {
        await root.locator('[data-daily-example=physics]').click()
        await root.locator('.prompt-opts').evaluate(el => {el.open=true})
      }
      const testString = 'A'.repeat(140)
      await root.locator('[name=extra]').fill(testString)
      await root.locator('[data-save-prefs]').click()
      await page.evaluate(() => document.fonts.ready)
      const overflow = await root.evaluate(el => {
        const nodes = [document.documentElement, el, ...el.querySelectorAll('.panel, .prompt-work, .prompt-text, .prompt-chosen, .prompt-pair')]
        return nodes.filter(n => n.clientWidth && n.scrollWidth > n.clientWidth + 1)
          .map(n => [n.className || n.tagName, n.clientWidth, n.scrollWidth])
      })
      assert.deepEqual(overflow, [], id+' at '+width+'px: '+JSON.stringify(overflow))
    }
  }
  await page.context().close()
  console.log('PASS mobile widths 320, 390, 768 with long text and preference controls')
}

async function run() {
  const options = process.env.BROWSER ? {executablePath:process.env.BROWSER} : {channel:'chrome'}
  const browser = await chromium.launch({...options,headless:true})
  try {
    const page = await open(browser)
    await daily(page)
    await review(page)
    await otherTemplates(page)
    await page.context().close()
    await withoutStorage(browser)
    await mobile(browser)
    assert.deepEqual(requests, [])
    assert.deepEqual(errors, [])
    console.log('PASS offline, no external HTTP(S) requests or page errors')
  } finally {
    await browser.close()
  }
}
run().catch(error => {
  console.error(error)
  process.exitCode=1
})

