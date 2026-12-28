import { icon, esc, download, svgToPng, toast } from './ui.js';

const samples = [
  ['定值电阻的伏安特性', '电流 I', 'A', '电压 U', 'V',
    '0.05\t0.51\n0.10\t0.99\n0.15\t1.53\n0.20\t1.98\n0.25\t2.51\n0.30\t2.96\n0.35\t3.48'],
  ['弹簧的弹力与伸长量', '伸长量 x', 'm', '弹力 F', 'N',
    '0.010\t0.50\n0.020\t1.01\n0.030\t1.47\n0.040\t2.02\n0.050\t2.49\n0.060\t3.01'],
  ['小车的速度与时间', '时间 t', 's', '速度 v', 'm/s',
    '0.0\t0.41\n0.2\t0.57\n0.4\t0.71\n0.6\t0.88\n0.8\t1.05\n1.0\t1.19\n1.2\t1.38'],
  ['单摆周期的平方与摆长', '摆长 L', 'm', '周期平方 T²', 's²',
    '0.20\t0.81\n0.35\t1.40\n0.50\t2.02\n0.65\t2.61\n0.80\t3.20\n0.95\t3.84']
];

function columns(line) {
  const clean = line.replace(/[，；]/g, ',').replace(/−/g, '-').replace(/\u3000/g, ' ');
  const fields = clean.includes('\t') ? clean.split('\t')
    : /[,;]/.test(clean) ? clean.split(/[,;]/) : clean.trim().split(/\s+/);
  return fields.map(v => v.trim().replace(/^"(.*)"$/, '$1').trim());
}

const isNumber = value => /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value);

function parseTable(raw) {
  const points = [], errors = [];
  let header;
  raw.split(/\r\n?|\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const fields = columns(line);
    if (!header && !errors.length && !points.length && fields.length === 2 &&
        fields.every(s => /^[a-zA-Z\u3400-\u9fffα-ωΑ-Ω℃ΩΔ]/.test(s) && !/^(?:NaN|Infinity|NULL|N\/?A)$/i.test(s))) {
      header = fields;
      return;
    }
    if (fields.length !== 2 || !fields.every(isNumber)) {
      errors.push(i + 1);
      return;
    }
    const values = fields.map(Number);
    if (values.some(n => !Number.isFinite(n) || Math.abs(n) > 1e90 || (n && Math.abs(n) < 1e-90))) {
      errors.push(i + 1);
      return;
    }
    points.push(values);
  });
  return { points, header, errors };
}

function headerParts(value) {
  const pair = /^(.+?)\s*[(（\[]([^）)\]]+)[)）\]]$/.exec(value) || /^(.+?)\s*\/\s*(.+)$/.exec(value);
  return pair ? [pair[1].trim(), pair[2].trim()] : [value.trim(), ''];
}

// Mean-centered least squares, allowing a nonzero intercept for measured data.
function regression(points) {
  if (points.length < 2) return null;
  const [x0, y0] = points[0];
  let xMean = 0, yMean = 0;
  for (const [x, y] of points) {
    xMean += x - x0;
    yMean += y - y0;
  }
  xMean /= points.length;
  yMean /= points.length;
  let xx = 0, yy = 0, xy = 0;
  for (const [x, y] of points) {
    const dx = x - x0 - xMean, dy = y - y0 - yMean;
    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }
  if (!xx) return null;
  const slope = xy / xx;
  let intercept = (y0 + yMean) - slope * (x0 + xMean);
  if (Math.abs(intercept) < 1e-14 * Math.abs(y0 + yMean)) intercept = 0;
  return {
    slope, intercept,
    r2: yy ? Math.min(1, (xy / Math.sqrt(xx) / Math.sqrt(yy)) ** 2) : null,
    at: x => y0 + yMean + slope * (x - x0 - xMean)
  };
}

function fmt(x, precision = 5) {
  if (!x) return '0';
  if (Math.abs(x) >= 1e5 || Math.abs(x) < 1e-3) return (+x.toPrecision(precision)).toExponential().replace('e+', 'e');
  return String(+x.toPrecision(precision));
}

function ticks(data, column, includeZero, count) {
  let min = includeZero ? 0 : Infinity, max = includeZero ? 0 : -Infinity;
  for (const row of data) {
    min = Math.min(min, row[column]);
    max = Math.max(max, row[column]);
  }
  if (max === min) {
    const pad = min ? Math.abs(min) / 5 : 1;
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = power * [1, 2, 2.5, 5, 10].find(v => v * power >= raw * (1 - 1e-12));
  const start = Math.floor(min / step + 1e-10);
  const stop = Math.ceil(max / step - 1e-10);
  const lower = Math.min(min, start * step);
  const upper = Math.max(max, stop * step);
  const values = [];
  const precision = Math.min(15, Math.max(4, 2 + Math.ceil(Math.log10(Math.max(Math.abs(lower), Math.abs(upper)) / step))));
  for (let i = 0; i <= Math.min(16, stop - start); i++) {
    const n = (start + i) * step;
    values.push({ n, label: fmt(n, precision) });
  }
  return { lower, upper, values };
}

function equation(fit) {
  const b = fit.intercept;
  if (!fit.slope) return 'y = ' + fmt(b);
  return 'y = ' + fmt(fit.slope) + 'x' + (b ? (b < 0 ? ' − ' : ' + ') + fmt(Math.abs(b)) : '');
}

function makePlot(points, fit, axes, includeZero, width) {
  const w = Math.round(Math.max(390, Math.min(width || 600, 1100)));
  const small = w < 530;
  const top = 68, h = Math.round(Math.max(328, Math.min(432, w * .63)));
  const bottom = h - 55;
  const tx = ticks(points, 0, includeZero, small ? 5 : 7);
  const ty = ticks(points, 1, includeZero, 6);
  const left = 23 + Math.max(2, ...ty.values.map(v => v.label.length)) * 7;
  const right = w - 12 - (tx.values.at(-1)?.label.length || 1) * 4;
  const X = v => left + (v - tx.lower) / (tx.upper - tx.lower) * (right - left);
  const Y = v => bottom - (v - ty.lower) / (ty.upper - ty.lower) * (bottom - top);
  const grid = '#e2eaef', ink = '#263d52', muted = '#52667a', teal = '#068579', orange = '#dc763a';
  const label = (x, y, value, anchor = 'middle', extra = '') =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" ${extra}>${esc(value)}</text>`;
  const line = (x, y, a, b, stroke = grid, strokeWidth = 1) =>
    `<line x1="${x}" y1="${y}" x2="${a}" y2="${b}" stroke="${stroke}" stroke-width="${strokeWidth}"/>`;
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(axes[1])} 与 ${esc(axes[0])} 的散点图" font-family="Arial, Microsoft YaHei, sans-serif" font-size="12" fill="${muted}">`,
    `<rect width="100%" height="100%" fill="white"/>`,
    `<circle cx="${left}" cy="15" r="4.6" fill="${teal}"/>`,
    label(left + 12, 19, '实验点', 'start')
  ];
  if (fit) {
    parts.push(line(left + 76, 15, left + 96, 15, orange, 2.5),
      label(left + 104, 19, '线性拟合', 'start'));
  }
  parts.push(label(left, 50, axes[1], 'start', `font-weight="600" font-size="14" fill="${ink}"`),
    label((right + left) / 2, h - 9, axes[0], 'middle', `font-weight="600" font-size="14" fill="${ink}"`));
  let textEnd = -Infinity;
  for (const item of tx.values) {
    const x = X(item.n);
    parts.push(line(x, top, x, bottom, item.n ? grid : '#98abba'));
    const length = item.label.length * 7;
    if (x - length / 2 > textEnd + 6) {
      parts.push(label(x, bottom + 20, item.label));
      textEnd = x + length / 2;
    }
  }
  for (const item of ty.values) {
    const y = Y(item.n);
    parts.push(line(left, y, right, y, item.n ? grid : '#98abba'), label(left - 12, y + 4, item.label, 'end'));
  }
  parts.push(line(left, top, left, bottom, '#98abba'), line(left, bottom, right, bottom, '#98abba'));
  if (fit) {
    parts.push(`<defs><clipPath id="exp-fit-clip"><rect x="${left}" y="${top}" width="${right - left}" height="${bottom - top}"/></clipPath></defs>`,
      '<g clip-path="url(#exp-fit-clip)">',
      line(left, Y(fit.at(tx.lower)), right, Y(fit.at(tx.upper)), orange, 2.5), '</g>');
  }
  const r = points.length > 120 ? 3.1 : 5.3;
  points.forEach(([x, y], i) => parts.push(
    `<circle cx="${X(x)}" cy="${Y(y)}" r="${r}" fill="${teal}" stroke="#fff" stroke-width="1.5"><title>第 ${i + 1} 组 · (${x}, ${y})</title></circle>`
  ));
  parts.push('</svg>');
  return parts.join('');
}

function safeHeader(s) {
  return '"' + (/^[=+@\-]/.test(s) ? "'" : '') + s.replace(/"/g, '""') + '"';
}

export function experiment(root) {
  root.innerHTML = `
    <div class="split exp-tool">
      <section class="stack panel exp-input">
        <div class="between">
          <h2 class="section-title">实验数据</h2>
          <button class="btn sm" data-exp="clear">${icon('eraser', 15)}清空</button>
        </div>
        <select data-exp="samples" aria-label="实验示例">
          <option value="">我的实验数据</option>
          ${samples.map(([name], i) => `<option value="${i}">示例 · ${name}</option>`).join('')}
        </select>
        <div class="field">
          <label for="exp-table">横轴 x 与纵轴 y</label>
          <textarea id="exp-table" rows="7" data-exp="raw" wrap="off" spellcheck="false" placeholder="电流 I (A)&#9;电压 U (V)&#10;0.10&#9;1.02&#10;0.20&#9;1.98"></textarea>
          <div class="muted exp-small">粘贴 Excel 两列数据，可带表头。手动输入时用空格或逗号分隔。</div>
          <div data-exp="error" role="alert" class="exp-error" hidden></div>
        </div>
        ${['横轴', '纵轴'].map((side, i) => `
          <div class="exp-axis">
            <label class="field">${side}名称<input type="text" maxlength="14" data-exp="name${i}" placeholder="${i ? 'y' : 'x'}"></label>
            <label class="field">单位<input type="text" maxlength="10" data-exp="unit${i}" aria-label="${side}单位" placeholder="可选"></label>
          </div>`).join('')}
      </section>
      <section class="stack panel exp-result">
        <div class="between">
          <div class="row"><h2 class="section-title">实验散点图</h2><span class="tag" data-exp="count"></span></div>
          <div class="row exp-controls">
            <label><input type="checkbox" data-exp="zero" checked> 包含原点</label>
            <label><input type="checkbox" data-exp="fit" checked> 线性拟合</label>
          </div>
        </div>
        <div class="exp-chart" data-exp="plot"></div>
        <div class="exp-stats" data-exp="stats" aria-live="polite"></div>
        <div class="between exp-footer">
          <button class="btn" data-exp="csv">${icon('table-2', 16)}导出 CSV</button>
          <button class="btn primary" data-exp="png">${icon('download', 16)}下载图像 PNG</button>
        </div>
      </section>
    </div>`;
  const q = name => root.querySelector('[data-exp="' + name + '"]');
  const fields = ['name0', 'unit0', 'name1', 'unit1', 'raw'].map(q);
  const state = () => fields.map(field => field.value);
  let custom = ['', '', '', '', ''];
  let current = parseTable(''), axes = [], lastHeader = '', lastWidth = 0;

  function draw() {
    const { points, errors } = current;
    const valid = !!points.length && !errors.length;
    q('count').textContent = points.length + ' 组';
    q('csv').disabled = q('png').disabled = !valid;
    q('error').hidden = !errors.length;
    q('error').textContent = errors.length
      ? '第 ' + errors.slice(0, 4).join('、') + (errors.length > 4 ? ' 等' : '') + ' 行有误，请检查每行是否包含两个数值。' : '';
    if (!valid) {
      q('plot').innerHTML = `<div class="empty">${icon('chart-scatter', 36)}<span>${errors.length ? '请检查输入的数据' : '输入两列数据后，图像将在这里显示'}</span></div>`;
      q('stats').hidden = true;
      return;
    }
    axes = [0, 1].map(i => {
      const name = q('name' + i).value.trim() || (i ? 'y' : 'x');
      const unit = q('unit' + i).value.trim();
      return name + (unit ? ' (' + unit + ')' : '');
    });
    const fit = q('fit').checked ? regression(points) : null;
    lastWidth = q('plot').clientWidth;
    q('plot').innerHTML = makePlot(points, fit, axes, q('zero').checked, lastWidth);
    q('stats').hidden = !q('fit').checked;
    if (!fit) {
      q('stats').innerHTML = '<div class="muted">至少需要两组横轴数值不同的数据，才能拟合直线。</div>';
      return;
    }
    q('stats').innerHTML = `
      <div class="exp-equation">${equation(fit)}</div>
      <div class="exp-metrics">
        <div><span>斜率 k</span><strong>${fmt(fit.slope)}</strong></div>
        <div><span>截距 b</span><strong>${fmt(fit.intercept)}</strong></div>
        <div><span>决定系数 R²</span><strong>${fit.r2 == null ? '未定义' : fit.r2.toFixed(4)}</strong></div>
      </div>
      ${fit.r2 == null ? '<div class="muted">纵轴数据恒定，无法计算 R²。</div>' : ''}
    `;
  }

  function update(fromPaste = false) {
    current = parseTable(q('raw').value);
    const signature = JSON.stringify(current.header || null);
    if (current.header && (fromPaste || signature !== lastHeader)) {
      current.header.flatMap(headerParts).forEach((v, i) => fields[i].value = v.slice(0, fields[i].maxLength));
    }
    lastHeader = signature;
    draw();
  }
  function load(values) {
    fields.forEach((field, i) => field.value = values[i]);
    update();
  }
  q('samples').onchange = () => {
    const i = q('samples').value;
    load(i === '' ? custom : samples[i].slice(1));
  };
  fields.forEach(field => field.addEventListener('input', e => {
    q('samples').value = '';
    update(e.inputType === 'insertFromPaste');
    custom = state();
  }));
  q('raw').addEventListener('paste', e => {
    const text = e.clipboardData?.getData('text/plain');
    if (!text || q('samples').value === '' || !/[\r\n\t]/.test(text)) return;
    e.preventDefault();
    q('samples').value = '';
    fields.slice(0, 4).forEach(f => f.value = '');
    q('raw').value = text;
    update(true);
    custom = state();
  });
  q('clear').onclick = () => {
    q('samples').value = '';
    q('raw').value = '';
    custom = state();
    update();
    q('raw').focus();
  };
  q('fit').onchange = q('zero').onchange = draw;
  q('png').onclick = async () => {
    try {
      const svg = q('plot').querySelector('svg').cloneNode(true);
      const { width, height } = svg.viewBox.baseVal;
      const fit = q('fit').checked && regression(current.points);
      if (fit) {
        svg.setAttribute('viewBox', '0 0 ' + width + ' ' + (height + 36));
        const detail = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        detail.setAttribute('x', width / 2);
        detail.setAttribute('y', height + 19);
        detail.setAttribute('text-anchor', 'middle');
        detail.setAttribute('fill', '#087f76');
        detail.setAttribute('font-size', '14');
        detail.textContent = equation(fit) + (fit.r2 == null ? '' : '      R² = ' + fit.r2.toFixed(4));
        detail.setAttribute('xml:space', 'preserve');
        svg.append(detail);
      }
      const png = await svgToPng(svg, Math.max(2, 1600 / width));
      download(png, '实验散点图.png');
    } catch {
      toast('导出图像失败，请在新版浏览器中重试');
    }
  };
  q('csv').onclick = () => {
    const rows = [axes.map(safeHeader).join(','), ...current.points.map(row => row.join(','))];
    download(new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' }), '实验数据.csv');
  };
  q('samples').value = '0';
  load(samples[0].slice(1));
  new ResizeObserver(() => {
    if (q('plot').clientWidth && q('plot').clientWidth !== lastWidth) draw();
  }).observe(q('plot'));
}
