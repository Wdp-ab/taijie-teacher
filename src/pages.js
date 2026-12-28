import { jsPDF } from 'jspdf';
import { icon, esc, toast, download } from './ui.js';

export function papers(root) { mount(root, true); }
export function photos(root) { mount(root, false); }

const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
const canvasBlob = (canvas, mime, quality) => new Promise((resolve, reject) =>
  canvas.toBlob(b => b ? resolve(b) : reject(new Error('Unable to encode image')), mime, quality));

// All layout calculations use millimetres. The preview and the PDF use the same plan.
function planPages(items, opts) {
  const { paper, margin, width, height, numbers } = opts;
  const pages = [[]];
  const top = paper ? 35 : margin, bottom = paper ? height - 16 : height - margin;
  const gutter = paper && numbers ? 9 : 0;
  const span = width - margin * 2 - gutter;
  let y = top;
  items.forEach((item, index) => {
    const { naturalWidth: w, naturalHeight: h } = item.img;
    const ratio = item.rotate % 180 ? h / w : w / h;
    const maxH = bottom - top - item.blank;
    const iw = Math.min(span * item.size / 100, maxH * ratio);
    const ih = iw / ratio;
    if (index && (!paper || y + ih + item.blank > bottom + 1e-6)) {
      pages.push([]);
      y = top;
    }
    const x = paper ? margin + gutter : (width - iw) / 2;
    pages[pages.length - 1].push({
      item, index, x, y: paper ? y : (height - ih) / 2, iw, ih
    });
    y += ih + item.blank + 7;
  });
  return pages;
}

function paint(canvas, layout, page, scale) {
  const { opts: { paper, title, numbers, width, height, margin }, pages } = layout;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.scale(canvas.width / width, canvas.height / height);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = 'high';
  const text = (value, x, y, px, weight = 400, align = 'left', color = '#192231') => {
    ctx.font = weight + ' ' + px + 'px "Microsoft YaHei",sans-serif';
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, width - margin * 2);
  };
  if (paper) {
    text(title, width / 2, 16, 6.5, 700, 'center');
    text('班级 ______________     姓名 ______________     日期 ______________', width / 2, 25, 3.6, 400, 'center');
    ctx.fillStyle = '#6c7885';
    ctx.fillRect(margin, 29, width - 2 * margin, .3);
    text('第 ' + (page + 1) + ' 页  /  共 ' + pages.length + ' 页', width / 2, height - 8, 3.2, 400, 'center', '#666');
  }
  pages[page].forEach(({ item, index, x, y, iw, ih }) => {
    if (paper && numbers) text((index + 1) + '.', margin, y + 4.3, 4.5, 700);
    ctx.save();
    ctx.translate(x + iw / 2, y + ih / 2);
    ctx.rotate(item.rotate * Math.PI / 180);
    const [a,b] = item.rotate % 180 ? [ih, iw] : [iw, ih];
    ctx.drawImage(item.img, -a / 2, -b / 2, a, b);
    ctx.restore();
  });
}

// The two example cards are generated locally, even on a machine without internet.
async function examples(paper) {
  return Promise.all([0,1].map(async i => {
    const el = document.createElement('canvas');
    el.width = 1400;
    el.height = paper ? (i ? 250 : 150) : 1580;
    const c = el.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, el.width, el.height);
    const write = (v, x, y, size = 36, color = '#162933', bold = false) => {
      c.fillStyle = color;
      c.font = (bold ? '700 ' : '') + size + 'px "Microsoft YaHei",sans-serif';
      c.fillText(v, x, y);
    };
    if (paper) {
      if (!i) {
        write('已知一次函数 y = 2x + 1，当 x = 3 时，y 的值为（　　）', 4, 40);
        write('A.  5　　　　　　 B.  6　　　　　　 C.  7　　　　　　 D.  8', 4, 116);
      } else {
        write('某班同学用 60 元购买笔记本和铅笔，笔记本每本 5 元，铅笔每支 2 元。', 4, 40);
        write('（1）若恰好花完 60 元，写出铅笔数量 y 与笔记本数量 x 的关系式。', 4, 126);
        write('（2）若购买了 8 本笔记本，还能买多少支铅笔？', 4, 212);
      }
    } else {
      write('数学笔记     /     0' + (i + 1), 90, 130, 39, '#087f76', true);
      write(i ? '二次函数' : '一次函数', 90, 264, 68, '#172933', true);
      write(i ? 'y = x² − 2' : 'y = x + 1', 90, 363, 44);
      c.translate(700, 950);
      for (let n = -5; n <= 5; n++) {
        c.fillStyle = n ? '#dbe6ec' : '#415164';
        c.fillRect(n*100, -500, n ? 2 : 4, 1000);
        c.fillRect(-500, n*100, 1000, n ? 2 : 4);
      }
      c.strokeStyle = i ? '#007a73' : '#4a64c8';
      c.lineWidth = 9;
      c.beginPath();
      for (let k = -500; k <= 500; k++) {
        const y = i ? k*k/100 - 200 : k+100;
        if (Math.abs(y) <= 500) c.lineTo(k,-y);
      }
      c.stroke();
      write('x', 518, 12);
      write('y', -10, -526);
    }
    const name = paper ? (i ? '应用题' : '选择题') : (i ? '二次函数' : '一次函数');
    return new File([await canvasBlob(el, 'image/png')], name + '示例.png', {type: 'image/png'});
  }));
}

function mount(root, paper) {
  const unit = paper ? '题' : '张';
  const previewControls = '<div class="row tp-turn"><button class="icon-btn" aria-label="上一页" data-act="prev">' + icon('chevron-left') + '</button><span></span><button class="icon-btn" aria-label="下一页" data-act="next">' + icon('chevron-right') + '</button></div>';
  root.innerHTML = `
    <section class="tp-tool">
      <div class="tp-layout">
        <div class="stack tp-left">
          <section class="panel stack">
            <div class="between">
              <h3 class="section-title">${paper ? '题目截图' : '图片列表'} <span class="tp-count tag">0 ${unit}</span></h3>
              <button class="tp-text" data-act="examples">试用示例</button>
              <button class="tp-text" data-act="clear" hidden>清空</button>
            </div>
            <input type="file" hidden accept="image/png,image/jpeg,image/webp,image/bmp,image/gif,image/avif" multiple>
            <button class="tp-drop" data-act="add">
              ${icon('image-plus', 26)}
              <strong>点击添加或拖入图片</strong>
              <span>支持多选，也可 Ctrl + V 粘贴</span>
            </button>
            <div class="tp-list"></div>
            <div class="tp-selected stack" hidden>
              <div class="between"><b class="tp-active-label"></b><button class="btn sm" data-act="rotate">${icon('rotate-cw',15)} 旋转 90°</button></div>
              ${paper ? `
                <label class="field">
                  <span class="between">题图宽度 <output class="tp-size-label"></output></span>
                  <input type="range" min="20" max="100" step="5" data-opt="size">
                </label>
                <label class="field">
                  <span class="between">答题留白 <output class="tp-blank-label"></output></span>
                  <input type="range" min="0" max="120" step="5" data-opt="blank">
                </label>
                <button class="btn sm" data-act="apply">将宽度和留白应用到全部题目</button>
              ` : ''}
            </div>
          </section>
          <section class="panel stack">
            <h3 class="section-title">页面设置</h3>
            <label class="field">${paper ? '试卷标题' : '文件名称'}
              <input type="text" data-opt="title" maxlength="50" value="${paper ? '课堂练习' : '教学资料'}">
            </label>
            ${paper ? `<label class="row tp-check"><input type="checkbox" checked data-opt="numbers"> 自动添加题号</label>` : `
              <div class="tp-set">
                <label class="field">纸张方向<select data-opt="direction"><option value="p">纵向</option><option value="l">横向</option></select></label>
                <label class="field">页边距<select data-opt="margin"><option value="0">无边距</option><option selected value="8">8 mm</option><option value="15">15 mm</option><option value="20">20 mm</option></select></label>
              </div>
            `}
          </section>
        </div>
        <section class="panel stack tp-preview">
          <div class="between">
            <h3 class="section-title">A4 预览</h3>
            <div class="row">
              <button class="btn" data-act="expand" disabled>${icon('maximize-2',16)} 放大</button>
              <button class="btn primary" data-act="save" disabled>${icon('download',16)} 导出 PDF</button>
            </div>
          </div>
          <div class="tp-board">
            <div class="tp-empty">
              <div class="tp-tiles">${paper ? icon('file-text',42) : icon('images',42)}</div>
              <strong>${paper ? '添加截图，自动拼成试卷' : '添加图片，按顺序合并'}</strong>
              <p class="muted">${paper ? '每张截图作为一道题，保留原图并自动分页' : '每张图片独占一页，等比缩放至纸张内'}</p>
            </div>
            <canvas class="tp-page" hidden aria-label="页面预览"></canvas>
          </div>
          <div class="between tp-footer">
            <span class="muted tp-status" role="status">图片仅在本机处理</span>
            ${previewControls}
          </div>
        </section>
      </div>
      <dialog class="tp-dialog">
        <div class="between tp-modal-bar">
          ${previewControls}
          <button class="icon-btn" data-act="close" aria-label="关闭预览">${icon('x')}</button>
        </div>
        <canvas class="tp-large"></canvas>
      </dialog>
    </section>`;
  const $ = s => root.querySelector(s);
  const act = name => $('[data-act="' + name + '"]');
  const opt = name => $('[data-opt="' + name + '"]');
  const tool = $('.tp-tool'), list = $('.tp-list'), file = $('input[type="file"]');
  const dialog = $('.tp-dialog'), board = $('.tp-board'), canvas = $('.tp-page');
  const status = $('.tp-status');
  canvas.addEventListener('click', () => act('expand').click());
  let items = [], selected = 0, page = 0, busy = false, moving = null;
  let layout;

  function recalc(follow = true) {
    const wide = !paper && opt('direction').value === 'l';
    const opts = {
      paper, margin: paper ? 14 : Number(opt('margin').value),
      width: wide ? 297 : 210, height: wide ? 210 : 297,
      title: opt('title').value.trim(), numbers: paper && opt('numbers').checked
    };
    const pages = planPages(items, opts);
    layout = { opts, pages };
    if (follow) page = Math.max(0, pages.findIndex(p => p.some(it => it.index === selected)));
    page = clamp(page, 0, pages.length - 1);
    showPage();
  }

  function showPage() {
    const n = items.length;
    const { opts, pages } = layout;
    $('.tp-empty').hidden = !!n;
    canvas.hidden = !n;
    for (const turn of root.querySelectorAll('.tp-turn')) {
      turn.hidden = !n;
      turn.querySelector('span').textContent = (page + 1) + ' / ' + pages.length;
      turn.querySelector('[data-act="prev"]').disabled = !page;
      turn.querySelector('[data-act="next"]').disabled = page >= pages.length - 1;
    }
    act('save').disabled = act('expand').disabled = !n;
    if (!busy) status.textContent = n ? n + ' ' + unit + '  ·  ' + pages.length + ' 页' : '图片仅在本机处理';
    if (!n) return;
    board.classList.toggle('tp-landscape', opts.width > opts.height);
    paint(canvas, layout, page, 4.5);
    if (dialog.open) paint($('.tp-large'), layout, page, 8);
  }

  function controls() {
    const item = items[selected];
    $('.tp-selected').hidden = !item;
    if (!item) return;
    $('.tp-active-label').textContent = '第 ' + (selected + 1) + ' ' + unit;
    if (paper) {
      opt('size').value = item.size;
      $('.tp-size-label').textContent = item.size + '%';
      opt('blank').value = item.blank;
      $('.tp-blank-label').textContent = item.blank + ' mm';
    }
  }

  function render() {
    const n = items.length;
    selected = clamp(selected, 0, Math.max(0, n - 1));
    $('.tp-count').textContent = n + ' ' + unit;
    act('clear').hidden = !n;
    act('examples').hidden = !!n;
    list.innerHTML = items.map((it,i) => {
      const pos = i + 1;
      return '<div class="tp-item' + (i === selected ? ' tp-current' : '') + '" draggable="true" data-pos="' + i + '">' +
        '<button data-act="select" class="tp-name" aria-pressed="' + (i===selected) + '" title="' + esc(it.name) + '">' +
          '<img draggable="false" alt="" src="' + it.img.src + '" style="transform:rotate(' + it.rotate + 'deg)">' +
          '<span>' + pos + '. ' + esc(it.name) + '</span></button>' +
        '<button class="icon-btn" data-act="up" aria-label="上移第' + pos + unit + '" ' + (i ? '' : 'disabled') + '>' + icon('arrow-up',16) + '</button>' +
        '<button class="icon-btn" data-act="down" aria-label="下移第' + pos + unit + '" ' + (i===n-1 ? 'disabled' : '') + '>' + icon('arrow-down',16) + '</button>' +
        '<button class="icon-btn" data-act="remove" aria-label="移除第' + pos + unit + '">' + icon('x',16) + '</button></div>';
    }).join('');
    const row = list.children[selected];
    if (row) {
      const a = row.getBoundingClientRect(), b = list.getBoundingClientRect();
      if (a.top < b.top) list.scrollTop -= b.top - a.top;
      else if (a.bottom > b.bottom) list.scrollTop += a.bottom - b.bottom;
    }
    controls();
    recalc();
  }

  function setBusy(flag) {
    busy = flag;
    $('.tp-layout').inert = flag;
    tool.classList.toggle('tp-busy', flag);
  }

  async function add(files) {
    if (busy || !files.length) return;
    setBusy(true);
    const start = items.length;
    let rejected = 0;
    try {
      for (const [i, f] of files.entries()) {
        if (!/^image\/(png|jpeg|gif|webp|bmp|avif)$/i.test(f.type)) { rejected++; continue; }
        status.textContent = '正在读取 ' + (i + 1) + ' / ' + files.length;
        const url = URL.createObjectURL(f);
        const img = new Image();
        img.src = url;
        try {
          await img.decode();
          if (!img.naturalWidth || !img.naturalHeight) throw new Error('Invalid dimensions');
          items.push({ img, name:f.name, rotate:0, size:100, blank:paper ? 20 : 0 });
        } catch {
          URL.revokeObjectURL(url);
          rejected++;
        }
      }
      if (items.length > start) selected = start;
      if (rejected) toast(rejected + ' 个文件无法读取，请使用 JPG、PNG 或 WebP 图片');
    } finally {
      setBusy(false);
      render();
    }
  }

  async function save() {
    if (!items.length || busy) return;
    setBusy(true);
    const { opts, pages } = layout;
    const sheet = document.createElement('canvas');
    try {
      const orientation = opts.width > opts.height ? 'landscape' : 'portrait';
      const doc = new jsPDF({ unit:'mm', format:'a4', orientation, putOnlyUsedFonts:true });
      for (let p = 0; p < pages.length; p++) {
        status.textContent = '正在生成 ' + (p + 1) + ' / ' + pages.length;
        await frame();
        paint(sheet, layout, p, 10);
        const blob = await canvasBlob(sheet, 'image/jpeg', .965);
        if (p) doc.addPage('a4', orientation);
        doc.addImage(new Uint8Array(await blob.arrayBuffer()), 'JPEG', 0, 0, opts.width, opts.height);
      }
      const title = opts.title.replace(/[\\/:*?"<>|]/g, '_').replace(/\.pdf$/i,'') || (paper ? '课堂练习' : '教学资料');
      download(doc.output('blob'), title + '.pdf');
      toast('已生成 ' + pages.length + ' 页 PDF');
    } catch {
      toast('生成失败，请减少图片数量后重试');
    } finally {
      sheet.width = sheet.height = 0;
      setBusy(false);
      showPage();
    }
  }

  function move(from, to) {
    if (from === to || !items[from] || !items[to]) return;
    items.splice(to, 0, items.splice(from,1)[0]);
    selected = to;
    render();
  }

  tool.addEventListener('click', async e => {
    const btn = e.target.closest('[data-act]');
    if (busy || !btn || btn.disabled) return;
    const action = btn.dataset.act;
    const i = Number(btn.closest('[data-pos]')?.dataset.pos);
    switch (action) {
      case 'add': file.click(); return;
      case 'examples': {
        btn.disabled = true;
        try { await add(await examples(paper)); }
        catch { toast('示例生成失败，请添加本地图片'); }
        finally { btn.disabled = false; }
        return;
      }
      case 'save': await save(); return;
      case 'select': selected = i; break;
      case 'up': move(i,i-1); return;
      case 'down': move(i,i+1); return;
      case 'remove':
        URL.revokeObjectURL(items[i].img.src);
        items.splice(i,1);
        if (selected > i) selected--;
        break;
      case 'clear':
        if (!window.confirm('清空已添加的图片？原始文件不会受到影响。')) return;
        items.forEach(it => URL.revokeObjectURL(it.img.src));
        items = []; break;
      case 'rotate': items[selected].rotate = (items[selected].rotate + 90) % 360; break;
      case 'apply':
        items.forEach(it => { it.blank = items[selected].blank; it.size = items[selected].size; });
        toast('已应用到全部题目'); break;
      case 'next': case 'prev':
        page = clamp(page + (action === 'next' ? 1 : -1), 0, layout.pages.length-1);
        selected = layout.pages[page][0].index;
        $('.tp-large').parentElement.scrollTop = 0;
        break;
      case 'expand': dialog.showModal(); showPage(); return;
      case 'close': dialog.close(); return;
      default: return;
    }
    render();
  });
  tool.addEventListener('input', e => {
    const prop = e.target.dataset.opt;
    if (!prop || busy) return;
    if (prop === 'size' || prop === 'blank') {
      items[selected][prop] = Number(e.target.value);
      controls();
    }
    recalc();
  });
  file.addEventListener('change', () => {
    const files = [...file.files];
    file.value = '';
    add(files);
  });
  document.addEventListener('paste', e => {
    if (root.hidden || root.offsetParent === null || busy || dialog.open || e.defaultPrevented) return;
    const files = Array.from(e.clipboardData?.files || []).filter(f => f.type.startsWith('image/'));
    if (files.length) { e.preventDefault(); add(files); }
  });
  list.addEventListener('dragstart', e => {
    const row = e.target.closest('[data-pos]');
    if (!row) return;
    moving = Number(row.dataset.pos);
    e.dataTransfer.setData('text/plain', String(moving+1));
    e.dataTransfer.effectAllowed = 'move';
  });
  const resetDrag = () => {
    tool.classList.remove('tp-drag');
    list.querySelector('.tp-over')?.classList.remove('tp-over');
  };
  tool.addEventListener('dragover', e => {
    e.preventDefault();
    if (busy || dialog.open) return;
    if (moving === null) tool.classList.add('tp-drag');
    else {
      resetDrag();
      e.target.closest('[data-pos]')?.classList.add('tp-over');
    }
  });
  tool.addEventListener('dragleave', e => {
    if (!tool.contains(e.relatedTarget)) resetDrag();
  });
  tool.addEventListener('dragend', () => { resetDrag(); moving = null; });
  tool.addEventListener('drop', e => {
    e.preventDefault();
    resetDrag();
    if (busy || dialog.open) return;
    if (moving !== null) {
      const row = e.target.closest('[data-pos]');
      if (row) move(moving, Number(row.dataset.pos));
      moving = null;
    } else add([...e.dataTransfer.files]);
  });
  render();
}
