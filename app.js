(function () {
'use strict';

var EMOJI = window.EMOJI_HEX || [];
var FONTS = [
  { name: 'Lalezar', label: 'لالزار' },
  { name: 'Rakkas', label: 'ركّاز' },
  { name: 'Aref Ruqaa', label: 'عارف رقعة' },
  { name: 'Amiri', label: 'أميري' },
  { name: 'Reem Kufi', label: 'ريم كوفي' },
  { name: 'Marhey', label: 'مرحّي' },
  { name: 'Blaka', label: 'بلاكا' }
];
var FILTERS = [
  { id: 'original', name: 'الأصلي', p: { b: 1, c: 1, s: 1, t: 0, g: 0 } },
  { id: 'vivid', name: 'حيوي', p: { b: 1.04, c: 1.12, s: 1.42, t: 0.04, g: 0 } },
  { id: 'vividWarm', name: 'حيوي دافي', p: { b: 1.04, c: 1.1, s: 1.34, t: 0.36, g: 0 } },
  { id: 'vividCool', name: 'حيوي بارد', p: { b: 1.02, c: 1.1, s: 1.3, t: -0.3, g: 0 } },
  { id: 'dramatic', name: 'دراماتيك', p: { b: 0.96, c: 1.38, s: 0.94, t: 0.04, g: 0 } },
  { id: 'dramaticWarm', name: 'دراماتيك دافي', p: { b: 0.98, c: 1.32, s: 1.04, t: 0.42, g: 0 } },
  { id: 'silvertone', name: 'فضي', p: { b: 1.05, c: 1.08, s: 0.55, t: 0.1, g: 0.5 } },
  { id: 'noir', name: 'نوار', p: { b: 0.9, c: 1.55, s: 0, t: 0, g: 1 } },
  { id: 'mono', name: 'مونو', p: { b: 1.02, c: 1.15, s: 0, t: 0, g: 1 } }
];
var COLORS = ['#ffffff', '#000000', '#e3c07b', '#ff4d6d', '#ffd166', '#4cc9f0', '#8ac926', '#c77dff'];

var S = {
  img: null,
  filter: 'original',
  vig: 0.2,
  portrait: { on: false, strength: 0.55, size: 0.55, cy: 0.42 },
  layers: [],
  sel: null
};

var els = {};
['stage', 'c', 'empty', 'busy', 'busyText', 'file', 'selbar', 'selName', 'selSize', 'selSizeV',
 'selRot', 'selRotV', 'selDel', 'selDup', 'selDone', 'sheet', 'emojiStrip', 'txtInput', 'fontChips',
 'txtSize', 'txtSizeV', 'colors', 'btnAddText', 'filters', 'vig', 'vigV', 'portraitOn', 'pStrength',
 'pStrengthV', 'pSize', 'pSizeV', 'pY', 'pYV', 'done', 'doneImg', 'doneLink', 'doneMsg', 'doneClose',
 'toast', 'btnPhoto', 'btnOpen2', 'btnSave', 'btnReset', 'tabs'
].forEach(function (id) { els[id] = document.getElementById(id); });

var activePanel = 'emoji';
var baseCache = { key: '', canvas: null };
var emojiCache = {};
var textSizeVal = 12;
var currentColor = '#ffffff';
var currentFont = 'Lalezar';
var dpr = Math.min(window.devicePixelRatio || 1, 2);

function mk(w, h) {
  var c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

var supportsFilter = (function () {
  try {
    var g = document.createElement('canvas').getContext('2d');
    g.filter = 'blur(2px)';
    return g.filter === 'blur(2px)';
  } catch (e) { return false; }
})();

function applyPixelFilter(g, W, H, p) {
  var img = g.getImageData(0, 0, W, H);
  var d = img.data;
  var lut = new Uint8ClampedArray(256);
  for (var i = 0; i < 256; i++) {
    var v = i / 255;
    v = (v - 0.5) * p.c + 0.5;
    v = v * p.b;
    lut[i] = v <= 0 ? 0 : v >= 1 ? 255 : v * 255;
  }
  var t = p.t || 0, sat = (p.s === undefined ? 1 : p.s), gray = p.g || 0;
  var rk = 1 + t * 0.16, bk = 1 - t * 0.16;
  for (var j = 0; j < d.length; j += 4) {
    var r = lut[d[j]], gg = lut[d[j + 1]], b = lut[d[j + 2]];
    if (t) { r *= rk; b *= bk; }
    var l = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
    if (sat !== 1) { r = l + (r - l) * sat; gg = l + (gg - l) * sat; b = l + (b - l) * sat; }
    if (gray) { r = r * (1 - gray) + l * gray; gg = gg * (1 - gray) + l * gray; b = b * (1 - gray) + l * gray; }
    d[j] = r; d[j + 1] = gg; d[j + 2] = b;
  }
  g.putImageData(img, 0, 0);
}

function blurCanvas(src, W, H, radius) {
  if (radius < 0.5) return src;
  if (supportsFilter) {
    var out = mk(W, H);
    var og = out.getContext('2d');
    og.filter = 'blur(' + radius.toFixed(1) + 'px)';
    og.drawImage(src, 0, 0);
    return out;
  }
  var k = Math.max(3, Math.round(radius / 2.2));
  var tw = Math.max(6, Math.round(W / k)), th = Math.max(6, Math.round(H / k));
  var small = mk(tw, th);
  var sg = small.getContext('2d');
  sg.imageSmoothingEnabled = true; sg.imageSmoothingQuality = 'high';
  sg.drawImage(src, 0, 0, tw, th);
  var small2 = mk(Math.max(4, tw >> 1), Math.max(4, th >> 1));
  var sg2 = small2.getContext('2d');
  sg2.imageSmoothingEnabled = true; sg2.imageSmoothingQuality = 'high';
  sg2.drawImage(small, 0, 0, small2.width, small2.height);
  var big = mk(W, H);
  var bg = big.getContext('2d');
  bg.imageSmoothingEnabled = true; bg.imageSmoothingQuality = 'high';
  bg.drawImage(small2, 0, 0, small2.width, small2.height, 0, 0, W, H);
  return big;
}

function ellipseMask(W, H) {
  var m = mk(W, H);
  var g = m.getContext('2d');
  var rx = W * (0.16 + S.portrait.size * 0.62);
  var ry = rx * 1.28;
  g.save();
  g.translate(W / 2, H * S.portrait.cy);
  g.scale(rx, ry);
  var grad = g.createRadialGradient(0, 0, 0.52, 0, 0, 1);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.72, 'rgba(255,255,255,0.98)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill();
  g.restore();
  return m;
}

function buildBase(W, H) {
  var key = W + 'x' + H + '|' + S.filter + '|' + S.vig.toFixed(2) + '|' +
    (S.portrait.on ? 'p' + S.portrait.strength.toFixed(2) + '-' + S.portrait.size.toFixed(2) + '-' + S.portrait.cy.toFixed(2) : 'off');
  if (baseCache.key === key && baseCache.canvas) return baseCache.canvas;

  var c = mk(W, H);
  var g = c.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(S.img, 0, 0, W, H);

  var f = null;
  for (var i = 0; i < FILTERS.length; i++) if (FILTERS[i].id === S.filter) f = FILTERS[i];
  if (f && f.id !== 'original') applyPixelFilter(g, W, H, f.p);

  if (S.portrait.on) {
    var sharp = mk(W, H);
    sharp.getContext('2d').drawImage(c, 0, 0);
    var rad = (0.6 + S.portrait.strength * 26) * (W / 1000);
    var blurred = blurCanvas(sharp, W, H, rad);
    g.drawImage(blurred, 0, 0);
    var masked = mk(W, H);
    var mg = masked.getContext('2d');
    mg.drawImage(sharp, 0, 0);
    mg.globalCompositeOperation = 'destination-in';
    mg.drawImage(ellipseMask(W, H), 0, 0);
    g.drawImage(masked, 0, 0);
  }

  if (S.vig > 0.005) {
    var rad2 = Math.sqrt(W * W + H * H) / 2;
    var grad = g.createRadialGradient(W / 2, H / 2, rad2 * 0.42, W / 2, H / 2, rad2 * 1.02);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,' + (0.88 * S.vig).toFixed(3) + ')');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
  }

  baseCache.key = key;
  baseCache.canvas = c;
  return c;
}

/* ---------------- canvas sizing ---------------- */
var viewW = 0, viewH = 0;

function layout() {
  var stage = els.stage;
  var sw = stage.clientWidth - 16, sh = stage.clientHeight - 12;
  if (!S.img) { els.c.classList.add('hide'); return; }
  els.c.classList.remove('hide');
  var iw = S.img.naturalWidth || S.img.width;
  var ih = S.img.naturalHeight || S.img.height;
  if (!iw || !ih) return;
  var k = Math.min(sw / iw, sh / ih);
  viewW = Math.max(40, Math.round(iw * k));
  viewH = Math.max(40, Math.round(ih * k));
  els.c.style.width = viewW + 'px';
  els.c.style.height = viewH + 'px';
  var cw = Math.min(Math.round(viewW * dpr), 1500);
  var ch = Math.round(cw * viewH / viewW);
  if (els.c.width !== cw || els.c.height !== ch) {
    els.c.width = cw;
    els.c.height = ch;
    baseCache.key = '';
  }
  render();
}

var rafId = 0;
function scheduleRender() {
  if (rafId) return;
  rafId = requestAnimationFrame(function () { rafId = 0; render(); });
}

function drawLayers(g, W, H) {
  for (var i = 0; i < S.layers.length; i++) {
    var L = S.layers[i];
    g.save();
    g.translate(L.x * W, L.y * H);
    g.rotate(L.rot || 0);
    if (L.type === 'emoji') {
      var size = L.size * W;
      var im = emojiImg(L.hex);
      if (im && im.complete && im.naturalWidth) {
        g.drawImage(im, -size / 2, -size / 2, size, size);
      }
    } else {
      var fs = L.size * W;
      g.font = (L.weight || 400) + ' ' + fs.toFixed(1) + 'px "' + L.font + '", "Cairo", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.direction = /[\u0600-\u06FF]/.test(L.text) ? 'rtl' : 'ltr';
      g.fillStyle = L.color;
      g.shadowColor = 'rgba(0,0,0,0.42)';
      g.shadowBlur = fs * 0.16;
      g.shadowOffsetY = fs * 0.04;
      var lines = String(L.text).split('\n');
      var lh = fs * 1.24;
      var y0 = -((lines.length - 1) * lh) / 2;
      for (var j = 0; j < lines.length; j++) g.fillText(lines[j], 0, y0 + j * lh);
    }
    g.restore();
  }
}

function layerBox(L, W, H) {
  if (L.type === 'emoji') {
    var s = L.size * W;
    return { w: s, h: s };
  }
  var fs = L.size * W;
  var mg = mk(4, 4).getContext('2d');
  mg.font = (L.weight || 400) + ' ' + fs.toFixed(1) + 'px "' + L.font + '", "Cairo", sans-serif';
  var lines = String(L.text).split('\n');
  var maxW = 0;
  for (var i = 0; i < lines.length; i++) maxW = Math.max(maxW, mg.measureText(lines[i]).width);
  return { w: Math.max(maxW, fs * 0.5), h: lines.length * fs * 1.24 };
}

function drawSelection(g, W, H) {
  var L = S.sel;
  var box = layerBox(L, W, H);
  var pad = 8 * (W / 400) + 4;
  g.save();
  g.translate(L.x * W, L.y * H);
  g.rotate(L.rot || 0);
  g.strokeStyle = 'rgba(227,192,123,0.95)';
  g.lineWidth = Math.max(2, W / 320);
  g.setLineDash([W / 90, W / 130]);
  g.strokeRect(-box.w / 2 - pad, -box.h / 2 - pad, box.w + pad * 2, box.h + pad * 2);
  g.restore();
}

function render() {
  if (!S.img) return;
  var c = els.c;
  var g = c.getContext('2d');
  var W = c.width, H = c.height;
  if (!W || !H) return;
  g.clearRect(0, 0, W, H);
  var base = buildBase(W, H);
  g.drawImage(base, 0, 0);
  drawLayers(g, W, H);
  if (S.sel) drawSelection(g, W, H);
}

/* ---------------- emoji images ---------------- */
function emojiImg(hex) {
  if (emojiCache[hex]) return emojiCache[hex];
  var im = new Image();
  im.decoding = 'async';
  im.src = 'assets/emoji/' + hex + '.png';
  emojiCache[hex] = im;
  return im;
}

/* ---------------- layers ---------------- */
function addEmoji(hex) {
  if (!S.img) { openPicker(); return; }
  var L = {
    id: 'l' + Date.now() + Math.random().toString(36).slice(2, 6),
    type: 'emoji', hex: hex,
    x: 0.5, y: 0.42,
    size: 0.24, rot: 0
  };
  S.layers.push(L);
  select(L);
  render();
}

function addText(text) {
  if (!S.img) { openPicker(); return; }
  var L = {
    id: 'l' + Date.now() + Math.random().toString(36).slice(2, 6),
    type: 'text', text: text,
    font: currentFont, weight: 400,
    color: currentColor,
    x: 0.5, y: 0.5,
    size: textSizeVal / 100, rot: 0
  };
  fitTextSize(L);
  S.layers.push(L);
  select(L);
  render();
}

function fitTextSize(L) {
  if (!S.img) return;
  var W = viewW || 360;
  var fs = L.size * W;
  var mg = mk(4, 4).getContext('2d');
  mg.font = (L.weight || 400) + ' ' + fs.toFixed(1) + 'px "' + L.font + '", "Cairo", sans-serif';
  var lines = String(L.text).split('\n');
  var maxW = 0;
  for (var i = 0; i < lines.length; i++) maxW = Math.max(maxW, mg.measureText(lines[i]).width);
  var limit = W * 0.88;
  if (maxW > limit && maxW > 0) {
    L.size = Math.max(0.03, L.size * (limit / maxW));
  }
}

function select(L) {
  S.sel = L;
  if (!L) {
    els.selbar.hidden = true;
    els.sheet.hidden = false;
    return;
  }
  els.sheet.hidden = true;
  els.selbar.hidden = false;
  els.selName.textContent = L.type === 'emoji' ? 'إيموجي' : 'نص';
  els.selSize.value = Math.round(L.size * 100);
  els.selSizeV.textContent = Math.round(L.size * 100);
  els.selRot.value = Math.round((L.rot || 0) * 180 / Math.PI);
  els.selRotV.textContent = els.selRot.value + '°';
  if (L.type === 'text') {
    els.txtInput.value = L.text;
    currentFont = L.font;
    currentColor = L.color;
    textSizeVal = Math.round(L.size * 100);
    syncTextUI();
  }
}

function syncTextUI() {
  els.txtSize.value = textSizeVal;
  els.txtSizeV.textContent = textSizeVal;
  var chips = els.fontChips.querySelectorAll('.chip');
  for (var i = 0; i < chips.length; i++) chips[i].classList.toggle('on', chips[i].dataset.font === currentFont);
  var sw = els.colors.querySelectorAll('.sw2');
  for (var j = 0; j < sw.length; j++) sw[j].classList.toggle('on', sw[j].dataset.color === currentColor);
}

/* ---------------- pointer gestures ---------------- */
var pointers = new Map();
var gesture = null;

function ptOf(e) {
  var r = els.c.getBoundingClientRect();
  return {
    x: clamp((e.clientX - r.left) / r.width, -0.2, 1.2),
    y: clamp((e.clientY - r.top) / r.height, -0.2, 1.2)
  };
}
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function ang(a, b) { return Math.atan2(b.y - a.y, b.x - a.x); }
function mid(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }

function hitTest(p) {
  var W = viewW, H = viewH;
  if (!W || !H) return null;
  for (var i = S.layers.length - 1; i >= 0; i--) {
    var L = S.layers[i];
    var box = layerBox(L, W, H);
    var dx = p.x * W - L.x * W;
    var dy = p.y * H - L.y * H;
    var r = -(L.rot || 0);
    var lx = dx * Math.cos(r) - dy * Math.sin(r);
    var ly = dx * Math.sin(r) + dy * Math.cos(r);
    var pad = 6;
    if (Math.abs(lx) <= box.w / 2 + pad && Math.abs(ly) <= box.h / 2 + pad) return L;
  }
  return null;
}

els.c.addEventListener('pointerdown', function (e) {
  if (!S.img) return;
  e.preventDefault();
  var p = ptOf(e);
  pointers.set(e.pointerId, p);
  try { els.c.setPointerCapture(e.pointerId); } catch (err) {}

  if (pointers.size === 1) {
    var hit = hitTest(p);
    if (hit) {
      select(hit);
      gesture = { mode: 'drag', layer: hit, last: p };
      render();
    } else if (activePanel === 'portrait' && S.portrait.on) {
      gesture = { mode: 'oval' };
      S.portrait.cy = clamp(p.y, 0.1, 0.9);
      els.pY.value = Math.round(S.portrait.cy * 100);
      els.pYV.textContent = els.pY.value;
      scheduleRender();
    } else {
      if (S.sel) { select(null); render(); }
      gesture = null;
    }
  } else if (pointers.size === 2 && S.sel) {
    var pts = Array.from(pointers.values());
    gesture = {
      mode: 'pinch', layer: S.sel,
      d0: Math.max(0.001, dist(pts[0], pts[1])),
      a0: ang(pts[0], pts[1]),
      s0: S.sel.size, r0: S.sel.rot || 0,
      m0: mid(pts[0], pts[1]),
      p0: { x: S.sel.x, y: S.sel.y }
    };
  }
}, { passive: false });

els.c.addEventListener('pointermove', function (e) {
  if (!pointers.has(e.pointerId) || !gesture) return;
  e.preventDefault();
  var p = ptOf(e);
  pointers.set(e.pointerId, p);

  if (gesture.mode === 'drag') {
    var L = gesture.layer;
    L.x = clamp(L.x + (p.x - gesture.last.x), -0.1, 1.1);
    L.y = clamp(L.y + (p.y - gesture.last.y), -0.1, 1.1);
    gesture.last = p;
    scheduleRender();
  } else if (gesture.mode === 'pinch') {
    var pts = Array.from(pointers.values());
    if (pts.length < 2) return;
    var d = Math.max(0.001, dist(pts[0], pts[1]));
    var a = ang(pts[0], pts[1]);
    var m = mid(pts[0], pts[1]);
    var L2 = gesture.layer;
    L2.size = clamp(gesture.s0 * (d / gesture.d0), 0.03, 0.95);
    L2.rot = gesture.r0 + (a - gesture.a0);
    L2.x = clamp(gesture.p0.x + (m.x - gesture.m0.x), -0.1, 1.1);
    L2.y = clamp(gesture.p0.y + (m.y - gesture.m0.y), -0.1, 1.1);
    els.selSize.value = Math.round(L2.size * 100);
    els.selSizeV.textContent = Math.round(L2.size * 100);
    els.selRot.value = Math.round(clamp(L2.rot * 180 / Math.PI, -180, 180));
    els.selRotV.textContent = els.selRot.value + '°';
    scheduleRender();
  } else if (gesture.mode === 'oval') {
    S.portrait.cy = clamp(p.y, 0.1, 0.9);
    els.pY.value = Math.round(S.portrait.cy * 100);
    els.pYV.textContent = els.pY.value;
    scheduleRender();
  }
}, { passive: false });

function endPointer(e) {
  pointers.delete(e.pointerId);
  if (pointers.size < 2 && gesture && gesture.mode === 'pinch') gesture = null;
  if (pointers.size === 0) gesture = null;
}
els.c.addEventListener('pointerup', endPointer);
els.c.addEventListener('pointercancel', endPointer);
els.c.addEventListener('pointerleave', function (e) { if (pointers.size === 0) gesture = null; });

/* ---------------- panels ---------------- */
function showPanel(name) {
  activePanel = name;
  ['emoji', 'text', 'filter', 'portrait'].forEach(function (n) {
    document.getElementById('p-' + n).hidden = (n !== name);
  });
  var tabs = els.tabs.querySelectorAll('.tab');
  for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle('active', tabs[i].dataset.panel === name);
  if (S.sel) { S.sel = null; els.selbar.hidden = true; }
  els.sheet.hidden = false;
  render();
  if (name === 'filter') buildFilterThumbs();
}

els.tabs.addEventListener('click', function (e) {
  var t = e.target.closest('.tab');
  if (!t) return;
  showPanel(t.dataset.panel);
});

/* emoji strip */
(function buildEmoji() {
  var frag = document.createDocumentFragment();
  EMOJI.forEach(function (hex, i) {
    var b = document.createElement('button');
    b.type = 'button';
    b.dataset.hex = hex;
    var im = document.createElement('img');
    im.alt = '';
    im.src = 'assets/emoji/' + hex + '.png';
    im.loading = i < 20 ? 'eager' : 'lazy';
    b.appendChild(im);
    frag.appendChild(b);
  });
  els.emojiStrip.appendChild(frag);
})();
els.emojiStrip.addEventListener('click', function (e) {
  var b = e.target.closest('button');
  if (b) addEmoji(b.dataset.hex);
});

/* font chips */
(function buildFonts() {
  var frag = document.createDocumentFragment();
  FONTS.forEach(function (f) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.dataset.font = f.name;
    b.textContent = f.label;
    b.style.fontFamily = '"' + f.name + '", "Cairo", sans-serif';
    b.style.fontSize = '20px';
    frag.appendChild(b);
  });
  els.fontChips.appendChild(frag);
})();
els.fontChips.addEventListener('click', function (e) {
  var b = e.target.closest('.chip');
  if (!b) return;
  currentFont = b.dataset.font;
  loadFont(currentFont);
  if (S.sel && S.sel.type === 'text') { S.sel.font = currentFont; render(); }
  syncTextUI();
});

/* colours */
(function buildColors() {
  var frag = document.createDocumentFragment();
  COLORS.forEach(function (c) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'sw2';
    b.dataset.color = c;
    b.style.background = c;
    frag.appendChild(b);
  });
  els.colors.appendChild(frag);
})();
els.colors.addEventListener('click', function (e) {
  var b = e.target.closest('.sw2');
  if (!b) return;
  currentColor = b.dataset.color;
  if (S.sel && S.sel.type === 'text') { S.sel.color = currentColor; render(); }
  syncTextUI();
});

els.txtSize.addEventListener('input', function () {
  textSizeVal = +els.txtSize.value;
  els.txtSizeV.textContent = textSizeVal;
  if (S.sel && S.sel.type === 'text') {
    S.sel.size = textSizeVal / 100;
    els.selSize.value = textSizeVal;
    els.selSizeV.textContent = textSizeVal;
    render();
  }
});

els.btnAddText.addEventListener('click', function () {
  var t = els.txtInput.value.trim();
  if (!t) { toast('اكتب الكلام الأول'); els.txtInput.focus(); return; }
  if (S.sel && S.sel.type === 'text') {
    S.sel.text = t;
    S.sel.font = currentFont;
    S.sel.color = currentColor;
    S.sel.size = textSizeVal / 100;
    render();
    toast('اتعدّل');
  } else {
    addText(t);
  }
});

/* filters */
function buildFilterThumbs() {
  if (!S.img || els.filters.dataset.built === '1') return;
  els.filters.dataset.built = '1';
  var src = mk(120, 120);
  var sg = src.getContext('2d');
  var iw = S.img.naturalWidth, ih = S.img.naturalHeight;
  var k = Math.max(120 / iw, 120 / ih);
  var dw = iw * k, dh = ih * k;
  sg.drawImage(S.img, (120 - dw) / 2, (120 - dh) / 2, dw, dh);

  FILTERS.forEach(function (f) {
    var item = document.createElement('button');
    item.type = 'button';
    item.className = 'fitem';
    item.dataset.id = f.id;
    var cv = mk(120, 120);
    var g = cv.getContext('2d');
    g.drawImage(src, 0, 0);
    if (f.id !== 'original') applyPixelFilter(g, 120, 120, f.p);
    var sp = document.createElement('span');
    sp.textContent = f.name;
    item.appendChild(cv);
    item.appendChild(sp);
    els.filters.appendChild(item);
  });
  syncFilterUI();
}
function syncFilterUI() {
  var items = els.filters.querySelectorAll('.fitem');
  for (var i = 0; i < items.length; i++) items[i].classList.toggle('on', items[i].dataset.id === S.filter);
}
els.filters.addEventListener('click', function (e) {
  var it = e.target.closest('.fitem');
  if (!it) return;
  S.filter = it.dataset.id;
  syncFilterUI();
  render();
});

/* sliders */
els.selSize.addEventListener('input', function () {
  if (!S.sel) return;
  S.sel.size = +els.selSize.value / 100;
  els.selSizeV.textContent = els.selSize.value;
  render();
});
els.selRot.addEventListener('input', function () {
  if (!S.sel) return;
  S.sel.rot = (+els.selRot.value) * Math.PI / 180;
  els.selRotV.textContent = els.selRot.value + '°';
  render();
});
els.selDel.addEventListener('click', function () {
  if (!S.sel) return;
  var i = S.layers.indexOf(S.sel);
  if (i >= 0) S.layers.splice(i, 1);
  select(null);
  render();
});
els.selDup.addEventListener('click', function () {
  if (!S.sel) return;
  var c = JSON.parse(JSON.stringify(S.sel));
  c.id = 'l' + Date.now();
  c.x = clamp(c.x + 0.05, 0, 1);
  c.y = clamp(c.y + 0.05, 0, 1);
  S.layers.push(c);
  select(c);
  render();
});
els.selDone.addEventListener('click', function () { select(null); render(); });

els.vig.addEventListener('input', function () {
  S.vig = +els.vig.value / 100;
  els.vigV.textContent = els.vig.value;
  scheduleRender();
});

els.portraitOn.addEventListener('change', function () {
  S.portrait.on = els.portraitOn.checked;
  render();
});
els.pStrength.addEventListener('input', function () {
  S.portrait.strength = +els.pStrength.value / 100;
  els.pStrengthV.textContent = els.pStrength.value;
  scheduleRender();
});
els.pSize.addEventListener('input', function () {
  S.portrait.size = +els.pSize.value / 100;
  els.pSizeV.textContent = els.pSize.value;
  scheduleRender();
});
els.pY.addEventListener('input', function () {
  S.portrait.cy = +els.pY.value / 100;
  els.pYV.textContent = els.pY.value;
  scheduleRender();
});

/* ---------------- open / reset ---------------- */
function openPicker() { els.file.value = ''; els.file.click(); }
els.btnPhoto.addEventListener('click', openPicker);
els.btnOpen2.addEventListener('click', openPicker);

els.file.addEventListener('change', function () {
  var f = els.file.files && els.file.files[0];
  if (!f) return;
  var url = URL.createObjectURL(f);
  var im = new Image();
  im.onload = function () {
    S.img = im;
    S.layers = [];
    S.sel = null;
    S.filter = 'original';
    S.vig = 0.2;
    S.portrait.on = false;
    S.portrait.strength = 0.55;
    S.portrait.size = 0.55;
    S.portrait.cy = 0.42;
    els.vig.value = 20; els.vigV.textContent = '20';
    els.portraitOn.checked = false;
    els.pStrength.value = 55; els.pStrengthV.textContent = '55';
    els.pSize.value = 55; els.pSizeV.textContent = '55';
    els.pY.value = 42; els.pYV.textContent = '42';
    els.selbar.hidden = true;
    els.sheet.hidden = false;
    els.filters.dataset.built = '';
    els.filters.innerHTML = '';
    els.empty.hidden = true;
    baseCache.key = '';
    syncFilterUI();
    showPanel(activePanel);
    layout();
    preloadFonts();
  };
  im.onerror = function () {
    URL.revokeObjectURL(url);
    toast('مش عارف أفتح الصورة دي، جرّب صورة تانية');
  };
  im.src = url;
});

els.btnReset.addEventListener('click', function () {
  if (!S.img) return;
  S.layers = [];
  S.sel = null;
  S.filter = 'original';
  S.vig = 0.2;
  S.portrait.on = false;
  els.vig.value = 20; els.vigV.textContent = '20';
  els.portraitOn.checked = false;
  els.txtInput.value = '';
  els.selbar.hidden = true;
  els.sheet.hidden = false;
  syncFilterUI();
  baseCache.key = '';
  showPanel(activePanel);
  render();
  toast('رجعت من الأول');
});

/* ---------------- fonts ---------------- */
var fontsLoaded = {};
function loadFont(name) {
  if (fontsLoaded[name]) return Promise.resolve();
  fontsLoaded[name] = true;
  if (document.fonts && document.fonts.load) {
    return Promise.all([
      document.fonts.load('20px "' + name + '"', 'أبجد'),
      document.fonts.load('700 20px "' + name + '"', 'أبجد'),
      document.fonts.load('20px "' + name + '"', 'Aa')
    ]).catch(function () {});
  }
  return Promise.resolve();
}
function preloadFonts() {
  FONTS.forEach(function (f, i) {
    setTimeout(function () { loadFont(f.name).then(scheduleRender); }, 120 * i);
  });
}
function preloadEmojiUsed() {
  return Promise.all(S.layers.filter(function (l) { return l.type === 'emoji'; }).map(function (l) {
    var im = emojiImg(l.hex);
    if (im.complete && im.naturalWidth) return Promise.resolve();
    return new Promise(function (res) { im.onload = res; im.onerror = res; });
  }));
}

/* ---------------- export ---------------- */
function busy(on, text) {
  els.busy.hidden = !on;
  if (text) els.busyText.textContent = text;
}

els.btnSave.addEventListener('click', function () {
  if (!S.img) { openPicker(); return; }
  var used = {};
  S.layers.forEach(function (l) { if (l.type === 'text') used[l.font] = 1; });
  busy(true, 'بنجهز الصورة...');
  var jobs = Object.keys(used).map(loadFont);
  Promise.all(jobs.concat([preloadEmojiUsed()])).then(function () {
    return new Promise(function (res) { setTimeout(res, 60); });
  }).then(function () {
    var iw = S.img.naturalWidth, ih = S.img.naturalHeight;
    var MAX = 4096;
    var W = iw, H = ih;
    if (Math.max(iw, ih) > MAX) {
      var k = MAX / Math.max(iw, ih);
      W = Math.round(iw * k); H = Math.round(ih * k);
    }
    var out = mk(W, H);
    var g = out.getContext('2d');
    g.drawImage(buildBase(W, H), 0, 0);
    drawLayers(g, W, H);
    return new Promise(function (res) {
      out.toBlob(function (blob) {
        if (!blob) { res(null); return; }
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'studio-' + Date.now() + '.jpg';
        document.body.appendChild(a);
        a.click();
        a.remove();
        res(url);
      }, 'image/jpeg', 0.94);
    });
  }).then(function (url) {
    busy(false);
    if (!url) { toast('حصلت مشكلة، جرّب تاني'); return; }
    els.doneImg.src = url;
    els.doneLink.href = url;
    els.doneLink.download = 'studio-' + Date.now() + '.jpg';
    els.doneMsg.textContent = 'نزلت في التنزيلات. لو مش لاقيها، اضغط مطوّل على الصورة اللي تحت واحفظها.';
    els.done.hidden = false;
  }).catch(function (e) {
    busy(false);
    toast('حصلت مشكلة، جرّب تاني');
  });
});

els.doneClose.addEventListener('click', function () { els.done.hidden = true; });

/* ---------------- toast ---------------- */
var toastT = 0;
function toast(msg) {
  els.toast.textContent = msg;
  els.toast.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(function () { els.toast.hidden = true; }, 2200);
}

/* ---------------- init ---------------- */
if (window.ResizeObserver) {
  new ResizeObserver(function () { layout(); }).observe(els.stage);
} else {
  window.addEventListener('resize', layout);
}
window.addEventListener('orientationchange', function () { setTimeout(layout, 250); });
document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
showPanel('emoji');
layout();
})();
