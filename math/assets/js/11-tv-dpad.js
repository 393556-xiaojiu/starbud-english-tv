/* ============================================================
   11-tv-dpad.js —— 电视遥控方向键导航（v3.9.0）
   电视端没有鼠标：方向键在可点元素（按钮 / 选项 / 可拖拽圆片 / 篮子 / 画布）之间移动高亮，
   OK（Enter）触发点击；立体图形画布与小青蛙上方向键保留原有旋转 / 移动功能，按 OK 离开。
   普通 script、全局作用域，按 index.html 里顺序最后加载。
   ============================================================ */
(function(){
  var FOCUSABLE = 'button, [role="button"], a[href], input, select, textarea, canvas[tabindex], [tabindex], .draggable, .cell.empty, #frog';
  var SKIP_IDS = { tvBack: 1, tvHome: 1, tvExit: 1 };
  var SKIP_DEFAULT = /^(backBtn|soundBtn|listenBtn|nextBtn|catBackBtn|catCheckBtn|checkBackBtn|checkCatBtn)$/;
  var current = null, lastTick = 0;

  var style = document.createElement('style');
  style.textContent = '.tv-focus{outline:5px solid #ff9f1c !important;outline-offset:3px;'
    + 'box-shadow:inset 0 0 0 5px rgba(255,159,28,.92),0 0 0 6px rgba(255,255,255,.95),0 0 0 11px rgba(255,159,28,.72) !important;'
    + 'z-index:6;position:relative;}';
  (document.head || document.documentElement).appendChild(style);

  function isShown(el){
    if(!el || !el.getBoundingClientRect) return false;
    if(el.disabled) return false;
    if(el.id && SKIP_IDS[el.id]) return false;
    var cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
    if(cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false;
    var r = el.getBoundingClientRect();
    if(r.width < 8 || r.height < 8) return false;
    if(r.bottom <= 0 || r.top >= window.innerHeight || r.right <= 0 || r.left >= window.innerWidth) return false;
    return true;
  }
  function isCanvasLike(el){
    if(!el) return false;
    if(el.tagName === 'CANVAS') return true;
    if(el.id === 'frog') return true;
    return false;
  }
  function all(){
    var raw = document.querySelectorAll(FOCUSABLE), out = [];
    for(var i = 0; i < raw.length; i++){
      if(isShown(raw[i]) && out.indexOf(raw[i]) < 0) out.push(raw[i]);
    }
    return out;
  }
  function defaultPick(){
    var list = all(), prefer = [];
    for(var i = 0; i < list.length; i++){
      var el = list[i];
      if(el.id && SKIP_DEFAULT.test(el.id)) continue;
      prefer.push(el);
    }
    return prefer[0] || list[0] || null;
  }
  function setCurrent(el, opts){
    if(!el) return;
    if(current && current !== el) current.classList.remove('tv-focus');
    current = el;
    el.classList.add('tv-focus');
    if(!el.hasAttribute('tabindex') && el.tabIndex < 0){
      try{ el.setAttribute('tabindex', '-1'); }catch(e){}
    }
    try{ el.focus({ preventScroll: !!(opts && opts.noScroll) }); }catch(e){ try{ el.focus(); }catch(e2){} }
    // v3.9.3：高亮元素在屏幕下方被字幕条 / 视口边缘挡住时，自动往上滚一点
    if(!(opts && opts.noScroll)){
      try{
        var r = el.getBoundingClientRect();
        var bottomLimit = window.innerHeight - 150;
        if(r.bottom > bottomLimit) window.scrollBy(0, Math.min(r.bottom - bottomLimit + 24, 600));
      }catch(e3){}
    }
  }
  function next(el, dir){
    var list = all();
    if(!el || list.indexOf(el) < 0) return defaultPick();
    var cr = el.getBoundingClientRect();
    var cx = cr.left + cr.width / 2, cy = cr.top + cr.height / 2;
    var best = null, bestScore = 1e9;
    for(var i = 0; i < list.length; i++){
      var c = list[i]; if(c === el) continue;
      var r = c.getBoundingClientRect();
      var x = r.left + r.width / 2, y = r.top + r.height / 2;
      var dx = x - cx, dy = y - cy;
      var primary, secondary, overlap;
      if(dir === 'left'){
        if(dx > -8) continue;
        primary = -dx; secondary = Math.abs(dy);
        overlap = Math.min(cr.bottom, r.bottom) - Math.max(cr.top, r.top);
      } else if(dir === 'right'){
        if(dx < 8) continue;
        primary = dx; secondary = Math.abs(dy);
        overlap = Math.min(cr.bottom, r.bottom) - Math.max(cr.top, r.top);
      } else if(dir === 'up'){
        if(dy > -8) continue;
        primary = -dy; secondary = Math.abs(dx);
        overlap = Math.min(cr.right, r.right) - Math.max(cr.left, r.left);
      } else {
        if(dy < 8) continue;
        primary = dy; secondary = Math.abs(dx);
        overlap = Math.min(cr.right, r.right) - Math.max(cr.left, r.left);
      }
      var score = primary + secondary * 2.4;
      if(overlap > 0) score -= Math.min(overlap, primary) * 1.1;
      if(score < bestScore){ bestScore = score; best = c; }
    }
    return best;
  }
  function leaveCanvas(){
    var list = all(), idx = list.indexOf(current), target = null;
    if(idx >= 0){
      for(var i = idx + 1; i < list.length; i++){
        if(!isCanvasLike(list[i])){ target = list[i]; break; }
      }
    }
    if(!target) target = next(current, 'down') || next(current, 'right');
    if(target) setCurrent(target);
  }
  function tap(el){
    if(!el) return;
    try{ if(typeof soundTap === 'function' && Date.now() - lastTick > 60){ lastTick = Date.now(); soundTap(); } }catch(e){}
    if(el.tagName === 'CANVAS' || el.id === 'frog') return;
    var r = el.getBoundingClientRect();
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if(el.classList && el.classList.contains('draggable')){
      // 拖拽圆片 / 卡片：轻点走 pointerdown → pointerup（与手指轻点一致，内部调用 onTap）
      try{
        var pid = 71;
        var init = { bubbles: true, cancelable: true, clientX: cx, clientY: cy, pointerId: pid, pointerType: 'touch', isPrimary: true };
        var down = typeof window.PointerEvent === 'function' ? new PointerEvent('pointerdown', init) : new MouseEvent('pointerdown', init);
        var up = typeof window.PointerEvent === 'function' ? new PointerEvent('pointerup', init) : new MouseEvent('pointerup', init);
        el.dispatchEvent(down);
        el.dispatchEvent(up);
      }catch(e){ try{ el.click(); }catch(e2){} }
      return;
    }
    try{ el.click(); }catch(e){}
  }
  function onKey(ev){
    var k = ev.key;
    if(k !== 'ArrowLeft' && k !== 'ArrowRight' && k !== 'ArrowUp' && k !== 'ArrowDown' && k !== 'Enter' && k !== ' ') return;
    if(ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if(k === 'Enter' || k === ' '){
      if(!current || !isShown(current)){
        var d = defaultPick();
        if(!d) return;
        setCurrent(d);
      }
      // 小青蛙自己监听 Enter 判题，这里不拦截
      if(current && current.id === 'frog') return;
      ev.preventDefault();
      tap(current);
      return;
    }
    // 方向键：立体图形画布自己旋转；小青蛙左右移动
    if(isCanvasLike(current)){
      if(current.id === 'frog' && (k === 'ArrowLeft' || k === 'ArrowRight')) return;
      if(current.tagName === 'CANVAS') return;
    }
    ev.preventDefault();
    if(!current || !isShown(current)){
      var first = defaultPick();
      if(first) setCurrent(first);
      return;
    }
    var target = next(current, k === 'ArrowLeft' ? 'left' : k === 'ArrowRight' ? 'right' : k === 'ArrowUp' ? 'up' : 'down');
    if(target){
      setCurrent(target);
      try{ if(typeof soundTap === 'function' && Date.now() - lastTick > 90){ lastTick = Date.now(); soundTap(); } }catch(e){}
    }
  }
  document.addEventListener('keydown', onKey, true);
  // 鼠标 / 触摸点击时同步高亮位置
  document.addEventListener('click', function(ev){
    var el = ev.target && ev.target.closest ? ev.target.closest(FOCUSABLE) : null;
    if(el && isShown(el)) setCurrent(el, { noScroll: true });
  }, true);
  // 视图切换 / 重新渲染后，旧的高亮元素已不在页面里就清理
  setInterval(function(){
    if(current && (!document.body.contains(current) || !isShown(current))){
      try{ current.classList.remove('tv-focus'); }catch(e){}
      current = null;
    }
  }, 600);
})();
