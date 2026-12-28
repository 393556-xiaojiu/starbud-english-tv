/* 小九课堂标注（v3.11.8 新增，v3.11.9 修画布撑高文档）—— 家长用鼠标在题目上画讲解线的小工具（纯前端、零依赖、Chromium 66 兼容）
 *
 * 做什么：
 *   - 页面上盖一层透明画布，开启「标注」后按住鼠标左键拖动即可画红色讲解线（带白边，深浅背景都看得清）；
 *   - 关闭标注后画布不再拦截点击，笔画保留在屏幕上，孩子可以继续点选项 / 拖动作答；
 *   - 换题、换页面时自动清空旧笔画（数学 renderQuestion / hideAllViews / coutenRound / finishGame，
 *     英语每次整屏 render 之前会调 window.Annot.autoClear()）；
 *   - 右下角有常驻小工具条：「标注 / 退出标注」「清除」，鼠标侧键不能用时也能操作。
 *
 * 鼠标 / 键盘触发（网页能收到的事件都兼容；收不到的键见 README 说明）：
 *   - 前进侧键（浏览器鼠标 button 4，或键盘 KEYCODE_FORWARD 125 / BrowserForward 167）：开 / 关标注；
 *   - 滚轮中键单击（button 1）：清除全部标注；
 *   - 右键单击（button 2 的 contextmenu，需在 TV Bro 设置里关掉「鼠标右键返回」）：清除全部标注；
 *   - Esc：退出标注（不删笔画）；
 *   - 注意：后退侧键（button 3 / KEYCODE_BACK）会被 TV Bro 浏览器自己吃掉去开关顶部状态栏，
 *     网页收不到，所以这里不绑定它。
 *
 * 画布坐标用文档坐标（clientX + 滚动偏移），画布 absolute 铺在文档左上角，页面滚动时笔画跟着内容走。
 */
(function () {
  'use strict';
  if (window.Annot) { return; }

  function onReady(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
  }
  onReady(function () { init(); });

  function init() {
    if (!document.body) { return; }
    var docEl = document.documentElement;

    /* ---------------- 画布 ---------------- */
    var canvas = document.createElement('canvas');
    canvas.id = 'annotCanvas';
    canvas.setAttribute('aria-hidden', 'true');
    var ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) { return; }
    canvas.style.position = 'absolute';
    canvas.style.left = '0';
    canvas.style.top = '0';
    canvas.style.zIndex = '2147480100';
    canvas.style.pointerEvents = 'none';
    canvas.style.cursor = 'crosshair';
    canvas.style.touchAction = 'none';
    canvas.style.background = 'transparent';
    document.body.appendChild(canvas);

    /* ---------------- 右下角工具条 ---------------- */
    var bar = document.createElement('div');
    bar.id = 'annotBar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', '标注工具');
    bar.style.position = 'fixed';
    bar.style.zIndex = '2147480200';
    bar.style.display = 'flex';
    bar.style.flexDirection = 'column';
    bar.style.alignItems = 'flex-end';
    bar.style.pointerEvents = 'none';
    bar.style.fontFamily = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif';

    function makeBtn(id, text) {
      var b = document.createElement('button');
      b.type = 'button';
      b.id = id;
      b.textContent = text;
      b.style.fontFamily = 'inherit';
      b.style.fontWeight = '700';
      b.style.lineHeight = '1';
      b.style.color = '#fff';
      b.style.background = 'rgba(20,16,44,0.82)';
      b.style.borderStyle = 'solid';
      b.style.borderColor = 'rgba(255,255,255,0.6)';
      b.style.boxShadow = '0 4px 14px rgba(0,0,0,0.35)';
      b.style.cursor = 'pointer';
      b.style.outline = 'none';
      b.style.pointerEvents = 'auto';
      b.style.webkitUserSelect = 'none';
      b.style.userSelect = 'none';
      return b;
    }
    var toggleBtn = makeBtn('annotToggle', '标注');
    var clearBtn = makeBtn('annotClear', '清除');
    bar.appendChild(toggleBtn);
    bar.appendChild(clearBtn);
    document.body.appendChild(bar);

    /* ---------------- 顶部小提示 ---------------- */
    var toastEl = document.createElement('div');
    toastEl.id = 'annotToast';
    toastEl.setAttribute('role', 'status');
    toastEl.style.position = 'fixed';
    toastEl.style.left = '50%';
    toastEl.style.zIndex = '2147480300';
    toastEl.style.transform = 'translateX(-50%)';
    toastEl.style.background = 'rgba(15,12,35,0.92)';
    toastEl.style.color = '#fff';
    toastEl.style.borderRadius = '999px';
    toastEl.style.fontWeight = '700';
    toastEl.style.whiteSpace = 'nowrap';
    toastEl.style.opacity = '0';
    toastEl.style.transition = 'opacity 0.18s';
    toastEl.style.pointerEvents = 'none';
    toastEl.style.boxShadow = '0 6px 18px rgba(0,0,0,0.35)';
    document.body.appendChild(toastEl);
    var toastTimer = null;
    function toast(msg) {
      toastEl.textContent = msg;
      toastEl.style.opacity = '1';
      if (toastTimer) { clearTimeout(toastTimer); }
      toastTimer = setTimeout(function () {
        toastEl.style.opacity = '0';
        toastTimer = null;
      }, 1800);
    }

    /* ---------------- 状态 ---------------- */
    var strokes = [];      // 每笔：{ w: 线宽(css px), pts: [[x,y], ...] }，坐标为文档坐标
    var cur = null;        // 正在画的这一笔
    var drawing = false;
    var enabled = false;   // 标注模式（画布是否接收鼠标/触摸）
    var scale = 1;         // 画布位图 / CSS 像素
    var u = 1;             // UI 尺寸系数（960x540 CSS 布局 = 1）
    var pageW = 0, pageH = 0;
    var lastSpecial = 0;   // 防止同一个侧键同时发出 mouse + key 两种事件时切换两次

    function viewportSize() {
      return {
        w: window.innerWidth || docEl.clientWidth || 960,
        h: window.innerHeight || docEl.clientHeight || 540
      };
    }

    function applyUi() {
      var fs = Math.max(12, Math.round(15 * u));
      var padX = Math.max(10, Math.round(12 * u));
      var padY = Math.max(6, Math.round(8 * u));
      var radius = Math.round(22 * u);
      var bw = Math.max(1, Math.round(2 * u));
      var btns = [toggleBtn, clearBtn];
      for (var i = 0; i < btns.length; i++) {
        btns[i].style.fontSize = fs + 'px';
        btns[i].style.padding = padY + 'px ' + padX + 'px';
        btns[i].style.borderRadius = radius + 'px';
        btns[i].style.borderWidth = bw + 'px';
      }
      clearBtn.style.marginTop = Math.round(8 * u) + 'px';
      bar.style.right = Math.round(16 * u) + 'px';
      bar.style.bottom = Math.round(30 * u) + 'px';
      toastEl.style.top = Math.round(12 * u) + 'px';
      toastEl.style.fontSize = fs + 'px';
      toastEl.style.padding = padY + 'px ' + Math.round(18 * u) + 'px';
      syncToggle();
      syncClear();
    }

    function syncToggle() {
      toggleBtn.textContent = enabled ? '退出标注' : '标注';
      toggleBtn.style.background = enabled ? '#ff3b30' : 'rgba(20,16,44,0.82)';
      toggleBtn.style.borderColor = enabled ? '#ffffff' : 'rgba(255,255,255,0.6)';
      toggleBtn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    }

    function syncClear() {
      clearBtn.style.opacity = strokes.length ? '1' : '0.55';
    }

    /* ---------------- 画布尺寸 ---------------- */
    function measure() {
      var vp = viewportSize();
      u = Math.min(vp.w / 960, vp.h / 540);
      if (!(u > 0.5)) { u = 0.5; }
      if (u > 3) { u = 3; }
      /* v3.11.9：量之前先把画布临时 display:none，否则上一次设的大画布会把文档撑高、越量越大
         （数学首页 1400px 高时设了画布，切进游戏页后画布仍 1400px，一屏放得下的游戏页也白白多出
         300 多像素的空白滚动条）；顺便由 ResizeObserver 在页面内容变高 / 变矮时自动重测。 */
      var wasDisplay = canvas.style.display;
      canvas.style.display = 'none';
      pageW = Math.max(docEl.scrollWidth || 0, vp.w);
      pageH = Math.max(docEl.scrollHeight || 0, vp.h);
      canvas.style.display = wasDisplay || '';
      var dpr = window.devicePixelRatio || 1;
      scale = Math.max(1, Math.min(dpr, 1920 / Math.max(vp.w, 1)));
      canvas.style.width = pageW + 'px';
      canvas.style.height = pageH + 'px';
      canvas.width = Math.round(pageW * scale);
      canvas.height = Math.round(pageH * scale);
      applyUi();
      redraw();
    }

    /* ---------------- 绘制 ---------------- */
    function paintStroke(s) {
      var pts = s.pts;
      if (!pts || !pts.length) { return; }
      var w = s.w;
      var halo = w + Math.max(2, 2 * u);
      var white = 'rgba(255,255,255,0.88)';
      var red = '#ff2b2b';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (pts.length === 1) {
        ctx.beginPath();
        ctx.arc(pts[0][0], pts[0][1], halo / 2, 0, Math.PI * 2);
        ctx.fillStyle = white;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pts[0][0], pts[0][1], w / 2, 0, Math.PI * 2);
        ctx.fillStyle = red;
        ctx.fill();
        return;
      }
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      if (pts.length === 2) {
        ctx.lineTo(pts[1][0], pts[1][1]);
      } else {
        var i, mx, my;
        for (i = 1; i < pts.length - 1; i++) {
          mx = (pts[i][0] + pts[i + 1][0]) / 2;
          my = (pts[i][1] + pts[i + 1][1]) / 2;
          ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
        }
        ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
      }
      ctx.strokeStyle = white;
      ctx.lineWidth = halo;
      ctx.stroke();
      ctx.strokeStyle = red;
      ctx.lineWidth = w;
      ctx.stroke();
    }

    function redraw() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      for (var i = 0; i < strokes.length; i++) { paintStroke(strokes[i]); }
    }

    function pagePoint(clientX, clientY) {
      var sx = window.pageXOffset || docEl.scrollLeft || 0;
      var sy = window.pageYOffset || docEl.scrollTop || 0;
      return [clientX + sx, clientY + sy];
    }

    function startStroke(clientX, clientY) {
      if (!enabled) { return; }
      drawing = true;
      cur = { w: Math.max(3, 5 * u), pts: [pagePoint(clientX, clientY)] };
      strokes.push(cur);
      redraw();
      syncClear();
    }

    function moveStroke(clientX, clientY) {
      if (!drawing || !cur) { return; }
      var p = pagePoint(clientX, clientY);
      var last = cur.pts[cur.pts.length - 1];
      var dx = p[0] - last[0], dy = p[1] - last[1];
      if (dx * dx + dy * dy < 1.44) { return; }
      cur.pts.push(p);
      redraw();
    }

    function endStroke() {
      if (!drawing && !cur) { return; }
      drawing = false;
      cur = null;
      redraw();
      syncClear();
    }

    /* ---------------- 模式 / 清除 ---------------- */
    function setEnabled(v, notify) {
      v = !!v;
      if (enabled === v) { return; }
      enabled = v;
      if (!enabled) { endStroke(); }
      canvas.style.pointerEvents = enabled ? 'auto' : 'none';
      canvas.style.cursor = enabled ? 'crosshair' : 'default';
      syncToggle();
      if (notify) {
        toast(enabled ? '标注模式：按住左键拖动书写' : (strokes.length ? '已退出标注 · 笔画保留，可点「清除」擦掉' : '已退出标注'));
      }
    }

    function clearNow(manual) {
      var had = strokes.length > 0;
      strokes = [];
      drawing = false;
      cur = null;
      redraw();
      syncClear();
      if (manual) { toast(had ? '已清除标注' : '没有标注可清除'); }
      return had;
    }

    function autoClear() {
      if (drawing || strokes.length) {
        strokes = [];
        drawing = false;
        cur = null;
        redraw();
        syncClear();
        return true;
      }
      return false;
    }

    function toggleBySpecial() {
      var now = new Date().getTime();
      if (now - lastSpecial < 260) { return; }
      lastSpecial = now;
      setEnabled(!enabled, true);
    }

    /* ---------------- 画布上的鼠标 / 触摸书写 ---------------- */
    canvas.addEventListener('mousedown', function (e) {
      if (!enabled) { return; }
      if (e.button !== 0 && e.button !== undefined) { return; }
      e.preventDefault();
      e.stopPropagation();
      startStroke(e.clientX, e.clientY);
    });

    window.addEventListener('mousemove', function (e) {
      if (!drawing) { return; }
      e.preventDefault();
      moveStroke(e.clientX, e.clientY);
    }, false);

    window.addEventListener('mouseup', function (e) {
      if (!drawing) { return; }
      if (e.button !== 0 && e.button !== undefined) { return; }
      endStroke();
    }, true);

    canvas.addEventListener('touchstart', function (e) {
      if (!enabled) { return; }
      if (!e.touches || !e.touches.length) { return; }
      e.preventDefault();
      e.stopPropagation();
      startStroke(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: false });

    canvas.addEventListener('touchmove', function (e) {
      if (!drawing) { return; }
      if (!e.touches || !e.touches.length) { return; }
      e.preventDefault();
      e.stopPropagation();
      moveStroke(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: false });

    function onTouchEnd(e) {
      if (!drawing) { return; }
      e.preventDefault();
      endStroke();
    }
    canvas.addEventListener('touchend', onTouchEnd, { passive: false });
    canvas.addEventListener('touchcancel', onTouchEnd, { passive: false });

    /* 标注模式下别让点击落到后面的按钮上 */
    canvas.addEventListener('click', function (e) {
      if (!enabled) { return; }
      e.preventDefault();
      e.stopPropagation();
    }, true);

    /* ---------------- 全局：侧键 / 中键 / 右键 / 键盘 ---------------- */
    window.addEventListener('mousedown', function (e) {
      var b = e.button;
      if (b === 1) {
        // 滚轮中键单击：清除标注
        e.preventDefault();
        e.stopPropagation();
        clearNow(true);
      } else if (b === 4) {
        // 前进侧键：开 / 关标注
        e.preventDefault();
        e.stopPropagation();
        toggleBySpecial();
      }
    }, true);

    window.addEventListener('contextmenu', function (e) {
      // 右键：清除标注（TV Bro 关掉「鼠标右键返回」后右键才会到网页）
      e.preventDefault();
      e.stopPropagation();
      clearNow(true);
    }, true);

    window.addEventListener('keydown', function (e) {
      var kc = e.keyCode || e.which || 0;
      var key = e.key || '';
      if (key === 'Escape' || kc === 27) {
        if (enabled) {
          e.preventDefault();
          e.stopPropagation();
          setEnabled(false, true);
        }
        return;
      }
      if (kc === 125 || kc === 167 || key === 'BrowserForward' || key === 'GoForward' || key === 'Forward') {
        e.preventDefault();
        e.stopPropagation();
        toggleBySpecial();
      }
    }, true);

    window.addEventListener('keyup', function (e) {
      var kc = e.keyCode || e.which || 0;
      var key = e.key || '';
      if (kc === 125 || kc === 167 || key === 'BrowserForward' || key === 'GoForward' || key === 'Forward') {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    /* ---------------- 工具条按钮 ---------------- */
    function stop(e) { e.stopPropagation(); }
    bar.addEventListener('mousedown', stop, true);
    bar.addEventListener('touchstart', stop, true);
    bar.addEventListener('click', function (e) { e.stopPropagation(); }, false);
    toggleBtn.addEventListener('click', function (e) {
      e.preventDefault();
      setEnabled(!enabled, true);
    });
    clearBtn.addEventListener('click', function (e) {
      e.preventDefault();
      clearNow(true);
    });

    /* ---------------- 窗口 / 内容尺寸变化 ---------------- */
    var resizeTimer = null;
    function scheduleMeasure(delay) {
      if (drawing) { endStroke(); }
      if (resizeTimer) { clearTimeout(resizeTimer); }
      resizeTimer = setTimeout(function () {
        resizeTimer = null;
        measure();
      }, delay || 120);
    }
    window.addEventListener('resize', function () { scheduleMeasure(120); }, false);
    /* v3.11.9：数学乐园首页 / 游戏页切换时页面高度会变（1400 ↔ 1080），监听到内容区变高变矮就重测画布 */
    if (window.ResizeObserver) {
      try {
        var layoutEl = document.querySelector('.wrap') || document.getElementById('stage') || document.body;
        if (layoutEl) {
          new ResizeObserver(function () { scheduleMeasure(80); }).observe(layoutEl);
        }
      } catch (e) {}
    }
    window.addEventListener('scroll', function () {
      // 画布是文档坐标，滚动时无需重绘；这里只处理极端情况下页面宽度变化
    }, false);

    measure();

    /* ---------------- 对外接口（页面切题时调用 autoClear） ---------------- */
    window.Annot = {
      version: '3.11.9',
      toggle: function () { setEnabled(!enabled, true); },
      enable: function () { setEnabled(true, true); },
      disable: function () { setEnabled(false, true); },
      clear: function (manual) { return clearNow(manual === true); },
      autoClear: autoClear,
      isOn: function () { return enabled; },
      strokeCount: function () { return strokes.length; }
    };
  }
})();
