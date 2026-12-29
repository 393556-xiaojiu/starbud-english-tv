/* ============================================================
   08-game-render.js —— 游戏渲染与答题 + 通用拖拽 + 手写 3D 投影
   普通 script、全局作用域，按 index.html 里顺序加载，勿调序。
   Chromium 66 红线见 README-WORKBUDDY.md。
   ============================================================ */
/* ================= 其他游戏：渲染与答题 ================= */
function optionsHTML(opts){
  return '<div class="options'+(opts.length===3?" three":"")+'" style="max-width:640px'
    + (opts.length===2 ? ';grid-template-columns:repeat(2,1fr)' : '') + '">'
    + opts.map(function(o){
        return '<button class="opt" data-val="'+o.value+'" aria-label="'+(o.aria||o.value)+'">'+o.label+'</button>';
      }).join("") + '</div>';
}

/* ================= 通用拖拽（Pointer Events，手指/鼠标都能拖） =================
   按住拖动时克隆体跟随手指放大投影；松手在目标附近吸附落入；
   拖错位置弹回原处，不惩罚；轻点（不移动）走 onTap 兜底。 */
function makeDraggable(el, opts){
  el.classList.add("draggable");
  el.addEventListener("pointerdown", function(ev){
    if(opts.canDrag && !opts.canDrag()) return;
    ev.preventDefault();
    var startX = ev.clientX, startY = ev.clientY;
    var rect = el.getBoundingClientRect();
    var moved = false, pid = ev.pointerId;
    var clone = el.cloneNode(true);
    clone.classList.add("drag-clone");
    clone.classList.remove("selected");
    clone.removeAttribute("id");
    clone.style.width = rect.width + "px";
    clone.style.height = rect.height + "px";
    clone.style.left = rect.left + "px";
    clone.style.top = rect.top + "px";
    document.body.appendChild(clone);
    el.classList.add("drag-source-hidden");
    try{ el.setPointerCapture(pid); }catch(e){}

    function targetList(){ return opts.targets ? opts.targets() : []; }
    function targetAt(x, y){
      var best = null, bestD = 1e18, pad = opts.tolerance || 36;
      targetList().forEach(function(t){
        var tel = t.el || t, r = tel.getBoundingClientRect();
        if(x >= r.left-pad && x <= r.right+pad && y >= r.top-pad && y <= r.bottom+pad){
          var cx = (r.left+r.right)/2, cy = (r.top+r.bottom)/2;
          var d = (x-cx)*(x-cx) + (y-cy)*(y-cy);
          if(d < bestD){ bestD = d; best = t; }
        }
      });
      return best;
    }
    function highlight(t){
      targetList().forEach(function(x){ (x.el||x).classList.remove("drop-hot"); });
      if(t) (t.el||t).classList.add("drop-hot");
    }
    function move(e){
      if(e.pointerId !== pid) return;
      var dx = e.clientX - startX, dy = e.clientY - startY;
      if(Math.abs(dx) + Math.abs(dy) > 7) moved = true;
      clone.style.left = (rect.left + dx) + "px";
      clone.style.top = (rect.top + dy) + "px";
      if(moved) highlight(targetAt(e.clientX, e.clientY));
    }
    function cleanup(){
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", cancel);
      highlight(null);
    }
    function bounceBack(){
      clone.style.transition = "left .3s ease, top .3s ease, transform .3s ease";
      clone.style.left = rect.left + "px";
      clone.style.top = rect.top + "px";
      clone.style.transform = "scale(1)";
      setTimeout(function(){
        clone.remove();
        el.classList.remove("drag-source-hidden");
      }, 320);
    }
    function up(e){
      if(e.pointerId !== pid) return;
      cleanup();
      if(!moved){
        clone.remove();
        el.classList.remove("drag-source-hidden");
        if(opts.onTap) opts.onTap(el);
        return;
      }
      var t = targetAt(e.clientX, e.clientY);
      var accepted = false;
      if(t && opts.onDrop) accepted = opts.onDrop(t, el);
      if(accepted){
        clone.remove();
        el.classList.remove("drag-source-hidden");
      }else{
        if(opts.onReject) opts.onReject(t, el);
        bounceBack();
      }
    }
    function cancel(e){
      if(e.pointerId !== pid) return;
      cleanup();
      bounceBack();
    }
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", cancel);
  });
}

/* ================= 手写 3D 投影（Canvas 2D，无外部库） ================= */
function shadeColor(hex, f){
  var n = parseInt(hex.slice(1), 16);
  var r = Math.min(255, Math.round(((n>>16)&255) * f));
  var g = Math.min(255, Math.round(((n>>8)&255) * f));
  var b = Math.min(255, Math.round((n&255) * f));
  return "rgb("+r+","+g+","+b+")";
}
function rotatePoint(p, yaw, pitch){
  var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  var x = p[0]*cy + p[2]*sy;
  var z = -p[0]*sy + p[2]*cy;
  var y = p[1];
  return [x, y*cp - z*sp, y*sp + z*cp];
}
function boxFaces(cx, cy, cz, hx, hy, hz, color){
  var v = [
    [cx-hx,cy-hy,cz-hz],[cx+hx,cy-hy,cz-hz],[cx+hx,cy+hy,cz-hz],[cx-hx,cy+hy,cz-hz],
    [cx-hx,cy-hy,cz+hz],[cx+hx,cy-hy,cz+hz],[cx+hx,cy+hy,cz+hz],[cx-hx,cy+hy,cz+hz]
  ];
  var idx = [[4,5,6,7],[1,0,3,2],[5,1,2,6],[0,4,7,3],[7,6,2,3],[0,1,5,4]];
  var normals = [[0,0,1],[0,0,-1],[1,0,0],[-1,0,0],[0,1,0],[0,-1,0]];
  return idx.map(function(f, fi){
    return { pts: f.map(function(i){ return v[i]; }), color: color, normal: normals[fi] };
  });
}
function cylinderFaces(r, h, color, capColor){
  var seg = 28, faces = [], i, a1, a2;
  for(i=0;i<seg;i++){
    a1 = i/seg*Math.PI*2; a2 = (i+1)/seg*Math.PI*2;
    var am = (a1+a2)/2;
    faces.push({ color: color, normal: [Math.cos(am),0,Math.sin(am)], pts: [
      [Math.cos(a1)*r,-h/2,Math.sin(a1)*r],[Math.cos(a2)*r,-h/2,Math.sin(a2)*r],
      [Math.cos(a2)*r, h/2,Math.sin(a2)*r],[Math.cos(a1)*r, h/2,Math.sin(a1)*r]
    ]});
  }
  var top = [], bottom = [];
  for(i=0;i<seg;i++){
    var a = i/seg*Math.PI*2;
    top.push([Math.cos(a)*r, h/2, Math.sin(a)*r]);
    bottom.push([Math.cos(a)*r, -h/2, Math.sin(a)*r]);
  }
  faces.push({ pts: top, color: capColor, normal: [0,1,0] });
  faces.push({ pts: bottom.slice().reverse(), color: color, normal: [0,-1,0] });
  return faces;
}
/* v3.11.5 新增立体图形：由面点自动求外法线，再交给 drawFaces3D 做光影 */
function makeFace3D(pts, color){
  var u = [pts[1][0]-pts[0][0], pts[1][1]-pts[0][1], pts[1][2]-pts[0][2]];
  var w = [pts[2][0]-pts[0][0], pts[2][1]-pts[0][1], pts[2][2]-pts[0][2]];
  var n = [u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]];
  var mx = 0, my = 0, mz = 0;
  pts.forEach(function(p){ mx += p[0]; my += p[1]; mz += p[2]; });
  mx /= pts.length; my /= pts.length; mz /= pts.length;
  if(n[0]*mx + n[1]*my + n[2]*mz < 0){ n = [-n[0], -n[1], -n[2]]; }
  return { pts: pts, color: color, normal: n };
}
/* n 棱柱：上下两个 n 边形 + n 个侧面 */
function prismFaces(n, r, h, color, capColor, rot0){
  var faces = [], i, a1, a2, top = [], bottom = [];
  rot0 = rot0 || 0;
  for(i=0;i<n;i++){
    a1 = i/n*Math.PI*2 + rot0; a2 = (i+1)/n*Math.PI*2 + rot0;
    top.push([Math.cos(a1)*r, h/2, Math.sin(a1)*r]);
    bottom.push([Math.cos(a1)*r, -h/2, Math.sin(a1)*r]);
    faces.push(makeFace3D([
      [Math.cos(a1)*r,-h/2,Math.sin(a1)*r],[Math.cos(a2)*r,-h/2,Math.sin(a2)*r],
      [Math.cos(a2)*r, h/2,Math.sin(a2)*r],[Math.cos(a1)*r, h/2,Math.sin(a1)*r]
    ], color));
  }
  faces.push({ pts: top, color: capColor, normal: [0,1,0] });
  faces.push({ pts: bottom.slice().reverse(), color: color, normal: [0,-1,0] });
  return faces;
}
/* n 棱锥：n 个三角形侧面 + 底面 */
function pyramidFaces(n, r, h, color, rot0){
  var faces = [], i, a1, a2, base = [], apex = [0, h/2, 0];
  rot0 = rot0 || 0;
  for(i=0;i<n;i++){
    a1 = i/n*Math.PI*2 + rot0; a2 = (i+1)/n*Math.PI*2 + rot0;
    base.push([Math.cos(a1)*r, -h/2, Math.sin(a1)*r]);
    faces.push(makeFace3D([
      [Math.cos(a1)*r,-h/2,Math.sin(a1)*r],[Math.cos(a2)*r,-h/2,Math.sin(a2)*r], apex
    ], color));
  }
  faces.push({ pts: base.slice().reverse(), color: color, normal: [0,-1,0] });
  return faces;
}
/* 圆台 / 圆锥：r2 接近 0 时就是圆锥 */
function frustumFaces(r1, r2, h, color, capColor){
  var seg = 28, faces = [], i, a1, a2, am, slope = (r1 - r2);
  for(i=0;i<seg;i++){
    a1 = i/seg*Math.PI*2; a2 = (i+1)/seg*Math.PI*2; am = (a1+a2)/2;
    faces.push({ color: color, normal: [Math.cos(am)*h, slope, Math.sin(am)*h], pts: [
      [Math.cos(a1)*r1,-h/2,Math.sin(a1)*r1],[Math.cos(a2)*r1,-h/2,Math.sin(a2)*r1],
      [Math.cos(a2)*r2, h/2,Math.sin(a2)*r2],[Math.cos(a1)*r2, h/2,Math.sin(a1)*r2]
    ]});
  }
  var bottom = [];
  for(i=0;i<seg;i++){
    var a = i/seg*Math.PI*2;
    bottom.push([Math.cos(a)*r1, -h/2, Math.sin(a)*r1]);
  }
  faces.push({ pts: bottom.slice().reverse(), color: color, normal: [0,-1,0] });
  if(r2 > 0.05){
    var top = [];
    for(i=0;i<seg;i++){
      var b = i/seg*Math.PI*2;
      top.push([Math.cos(b)*r2, h/2, Math.sin(b)*r2]);
    }
    faces.push({ pts: top, color: capColor, normal: [0,1,0] });
  }
  return faces;
}
function drawFaces3D(ctx, W, H, faces, yaw, pitch, scale){
  var cx = W/2, cy = H/2;
  var light = [-0.45, 0.75, 0.65];
  var ll = Math.sqrt(light[0]*light[0]+light[1]*light[1]+light[2]*light[2]);
  light = light.map(function(v){ return v/ll; });
  var projected = faces.map(function(f){
    var rp = f.pts.map(function(p){ return rotatePoint(p, yaw, pitch); });
    var depth = 0;
    rp.forEach(function(p){ depth += p[2]; });
    depth /= rp.length;
    /* 面法线（用前三个点）算明暗 */
    var n;
    if(f.normal){ n = rotatePoint(f.normal, yaw, pitch); }
    else{
      var u = [rp[1][0]-rp[0][0], rp[1][1]-rp[0][1], rp[1][2]-rp[0][2]];
      var w = [rp[2][0]-rp[0][0], rp[2][1]-rp[0][1], rp[2][2]-rp[0][2]];
      n = [u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]];
    }
    var nl = Math.sqrt(n[0]*n[0]+n[1]*n[1]+n[2]*n[2]) || 1;
    var dot = (n[0]*light[0]+n[1]*light[1]+n[2]*light[2]) / nl;
    var bright = 0.74 + 0.42 * Math.max(0, dot);
    var pts2 = rp.map(function(p){
      var persp = 4.2 / (4.2 - p[2]*0.22);
      return [cx + p[0]*scale*persp, cy - p[1]*scale*persp];
    });
    return { pts2: pts2, depth: depth, fill: shadeColor(f.color, bright) };
  });
  projected.sort(function(a,b){ return a.depth - b.depth; });
  projected.forEach(function(f){
    ctx.beginPath();
    f.pts2.forEach(function(p, i){ if(i===0) ctx.moveTo(p[0],p[1]); else ctx.lineTo(p[0],p[1]); });
    ctx.closePath();
    ctx.fillStyle = f.fill;
    ctx.fill();
    ctx.strokeStyle = "rgba(36,50,74,.16)";
    ctx.lineWidth = 1.3;
    ctx.lineJoin = "round";
    ctx.stroke();
  });
}
function drawSphere3D(ctx, W, H, yaw, pitch, baseColor){
  var cx = W/2, cy = H/2, R = Math.min(W,H)*0.36;
  var grad = ctx.createRadialGradient(cx-R*0.38, cy-R*0.42, R*0.12, cx, cy, R*1.05);
  grad.addColorStop(0, shadeColor(baseColor, 1.45));
  grad.addColorStop(0.55, shadeColor(baseColor, 1.02));
  grad.addColorStop(1, shadeColor(baseColor, 0.62));
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI*2);
  ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = "rgba(36,50,74,.2)"; ctx.lineWidth = 1.6; ctx.stroke();
  function surf(latDeg, lonDeg){
    var lat = latDeg*Math.PI/180, lon = lonDeg*Math.PI/180;
    return rotatePoint([Math.cos(lat)*Math.sin(lon), Math.sin(lat), Math.cos(lat)*Math.cos(lon)], yaw, pitch);
  }
  /* 经纬线：转到哪，线就跟到哪 */
  ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 2;
  var lon, lat, p, started;
  for(lon=0; lon<360; lon+=45){
    ctx.beginPath(); started = false;
    for(lat=-82; lat<=82; lat+=6){
      p = surf(lat, lon);
      if(p[2] > 0.03){
        var x = cx + p[0]*R, y = cy - p[1]*R;
        if(!started){ ctx.moveTo(x,y); started = true; } else ctx.lineTo(x,y);
      }else started = false;
    }
    ctx.stroke();
  }
  for(lat=-45; lat<=45; lat+=45){
    ctx.beginPath(); started = false;
    for(lon=0; lon<=360; lon+=6){
      p = surf(lat, lon);
      if(p[2] > 0.03){
        var x2 = cx + p[0]*R, y2 = cy - p[1]*R;
        if(!started){ ctx.moveTo(x2,y2); started = true; } else ctx.lineTo(x2,y2);
      }else started = false;
    }
    ctx.stroke();
  }
  /* 彩色斑点：只画朝向我们的半球，拖动时跟着转 */
  var spots = [[25,10,"#ff6b9d"],[-18,95,"#ffb703"],[42,190,"#3d8bfd"],[-38,265,"#ffffff"],[8,320,"#9b5de5"],[-52,160,"#f06449"]];
  spots.forEach(function(s){
    var q = surf(s[0], s[1]);
    if(q[2] <= 0.08) return;
    ctx.beginPath();
    ctx.arc(cx + q[0]*R, cy - q[1]*R, R*0.13*(0.45+q[2]*0.55), 0, Math.PI*2);
    ctx.fillStyle = s[2];
    ctx.globalAlpha = 0.35 + q[2]*0.6;
    ctx.fill();
    ctx.globalAlpha = 1;
  });
  ctx.beginPath();
  ctx.ellipse(cx-R*0.36, cy-R*0.44, R*0.2, R*0.12, -0.6, 0, Math.PI*2);
  ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fill();
}
function drawSolid(ctx, W, H, q, yaw, pitch){
  var scale = Math.min(W,H)*0.34*(q.size||1);
  var c1 = q.colors[1], c0 = q.colors[0], c2 = q.colors[2];
  if(q.shape === "cube") drawFaces3D(ctx,W,H, boxFaces(0,0,0, 0.8,0.8,0.8, c1), yaw, pitch, scale);
  else if(q.shape === "cuboid") drawFaces3D(ctx,W,H, boxFaces(0,0,0, 1.18,0.62,0.62, c1), yaw, pitch, scale);
  else if(q.shape === "cylinder") drawFaces3D(ctx,W,H, cylinderFaces(0.68,1.72, c1, c0), yaw, pitch, scale);
  else if(q.shape === "cone") drawFaces3D(ctx,W,H, frustumFaces(0.86, 0.0, 1.78, c1, c0), yaw, pitch, scale);
  else if(q.shape === "prism3") drawFaces3D(ctx,W,H, prismFaces(3, 1.02, 1.56, c1, c0, Math.PI/2), yaw, pitch, scale);
  else if(q.shape === "pyramid4") drawFaces3D(ctx,W,H, pyramidFaces(4, 1.0, 1.62, c1, Math.PI/4), yaw, pitch, scale);
  else if(q.shape === "prism6") drawFaces3D(ctx,W,H, prismFaces(6, 0.88, 1.5, c1, c0, 0), yaw, pitch, scale);
  else if(q.shape === "frustum") drawFaces3D(ctx,W,H, frustumFaces(0.9, 0.52, 1.5, c1, c2), yaw, pitch, scale);
  else drawSphere3D(ctx,W,H, yaw, pitch, c1);
}
function drawCubeStack(ctx, W, H, blocks, yaw, pitch){
  var xs = blocks.map(function(b){return b[0];}), ys = blocks.map(function(b){return b[1];}), zs = blocks.map(function(b){return b[2];});
  var cx = (Math.min.apply(null,xs)+Math.max.apply(null,xs))/2;
  var cy = (Math.min.apply(null,ys)+Math.max.apply(null,ys))/2;
  var cz = (Math.min.apply(null,zs)+Math.max.apply(null,zs))/2;
  var extent = Math.max(
    Math.max.apply(null,xs)-Math.min.apply(null,xs)+1,
    Math.max.apply(null,ys)-Math.min.apply(null,ys)+1,
    Math.max.apply(null,zs)-Math.min.apply(null,zs)+1);
  var faces = [];
  blocks.forEach(function(b){
    /* 世界坐标：x 向右，z（层高）向上，y（排）向里 */
    faces = faces.concat(boxFaces(b[0]-cx, b[2]-cz, cy-b[1], 0.47,0.47,0.47, "#f4a259"));
  });
  var scale = Math.min(W,H)*0.78 / Math.max(2.2, extent*1.25);
  drawFaces3D(ctx,W,H, faces, yaw, pitch, scale);
}
/* 按住拖动连续旋转；v3.11.5 起默认空闲自动缓慢自转（拖拽时暂停，松手惯性停下后继续转） */
function setup3D(canvas, drawFn, initYaw, initPitch, opts){
  var yaw = initYaw, pitch = initPitch;
  var velYaw = 0, velPitch = 0, raf = null, dragging = false, settle = 0, lastX = 0, lastY = 0, pid = null;
  var spin = (opts && opts.spin) || 0;
  function clampPitch(v){ return Math.max(-1.25, Math.min(1.25, v)); }
  function draw(){
    var r = canvas.getBoundingClientRect();
    var dpr = window.devicePixelRatio || 1;
    var W = Math.max(50, Math.round(r.width)), H = Math.max(50, Math.round(r.height));
    if(canvas.width !== Math.round(W*dpr) || canvas.height !== Math.round(H*dpr)){
      canvas.width = Math.round(W*dpr); canvas.height = Math.round(H*dpr);
    }
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,W,H);
    drawFn(ctx, W, H, yaw, pitch);
    canvas.setAttribute("data-yaw", yaw.toFixed(3));
    canvas.setAttribute("data-pitch", pitch.toFixed(3));
  }
  function loop(){
    raf = null;
    if(dragging) return;
    var moving = false;
    if(Math.abs(velYaw) > 0.0006 || Math.abs(velPitch) > 0.0006){
      yaw += velYaw; pitch = clampPitch(pitch + velPitch);
      velYaw *= 0.92; velPitch *= 0.92; moving = true;
    }else if(spin){
      if(settle > 0) settle--; else yaw += spin;
      moving = true;
    }
    if(moving){ draw(); if(!dragging) raf = requestAnimationFrame(loop); }
  }
  function kick(){ if(raf === null && !dragging && (spin || Math.abs(velYaw) > 0.0006 || Math.abs(velPitch) > 0.0006)) raf = requestAnimationFrame(loop); }
  draw();
  if(spin) kick();
  canvas.addEventListener("pointerdown", function(ev){
    ev.preventDefault();
    dragging = true; pid = ev.pointerId;
    lastX = ev.clientX; lastY = ev.clientY;
    velYaw = 0; velPitch = 0; settle = 0;
    if(raf){ cancelAnimationFrame(raf); raf = null; }
    try{ canvas.setPointerCapture(pid); }catch(e){}
  });
  canvas.addEventListener("pointermove", function(ev){
    if(!dragging || ev.pointerId !== pid) return;
    var dx = ev.clientX - lastX, dy = ev.clientY - lastY;
    lastX = ev.clientX; lastY = ev.clientY;
    velYaw = dx * 0.012; velPitch = dy * 0.012;
    yaw += velYaw;
    pitch = clampPitch(pitch + velPitch);
    draw();
  });
  function endDrag(ev){
    if(!dragging || (ev && ev.pointerId !== pid)) return;
    dragging = false;
    settle = 36;
    kick();
  }
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("keydown", function(ev){
    var step = 0.18;
    if(ev.key === "ArrowLeft"){ yaw -= step; draw(); ev.preventDefault(); }
    else if(ev.key === "ArrowRight"){ yaw += step; draw(); ev.preventDefault(); }
    else if(ev.key === "ArrowUp"){ pitch = clampPitch(pitch+step); draw(); ev.preventDefault(); }
    else if(ev.key === "ArrowDown"){ pitch = clampPitch(pitch-step); draw(); ev.preventDefault(); }
    else return;
    settle = 36; kick();
  });
  return {
    draw: draw,
    setView: function(y,p){ velYaw = 0; velPitch = 0; yaw = y; pitch = p; draw(); settle = 36; kick(); }
  };
}

/* ================= 其他游戏：渲染与答题 ================= */
function renderQuestion(){
  hideFeedback();
  if (window.Annot) window.Annot.autoClear();
  $("stageArea").classList.remove("split-done");
  var qs = session.questions, q = qs[session.round];
  session.wrongThis = false; session.wrongN = 0;
  renderDots(qs.length, session.round);
  setPrompt("第 "+(session.round+1)+" 题 · "+q.prompt, q.speak);
  var body = "", opts = [], showOpts = true;
  if(q.kind === "count"){
    body = '<div class="sky" id="sky" style="background:'+q.palette.sky+'"><div class="moon"></div></div>'
       + '<div class="count-count" id="countLabel">点一颗星星开始数</div>';
    opts = (q.optionsValues||numOptions(q.answer)).map(function(v){ return {value:v,label:v}; });
  }else if(q.kind === "compare"){
    function dots(n,color){
      var s = ""; for(var i=0;i<n;i++) s += '<i style="background:'+color+'"></i>'; return s;
    }
    body = '<div class="vs-row">'
      + '<div class="vs-card"><div class="num">'+q.left+'</div>'
      + (q.left<=20&&q.right<=20 ? '<div class="dots-grid">'+dots(q.left,"#e76f51")+'</div>' : '')
      + '</div>'
      + '<div class="vs-mid" id="vsMid">比</div>'
      + '<div class="vs-card"><div class="num">'+q.right+'</div>'
      + (q.left<=20&&q.right<=20 ? '<div class="dots-grid">'+dots(q.right,"#3d8bfd")+'</div>' : '')
      + '</div>'
      + '</div>';
    opts = [
      {value:"left", aria:"左边大，大于号", label:'<span class="cmp-sign">&gt;</span><span class="cmp-word">左边大</span>'},
      {value:"same", aria:"一样大，等于号", label:'<span class="cmp-sign">=</span><span class="cmp-word">一样大</span>'},
      {value:"right", aria:"右边大，小于号", label:'<span class="cmp-sign">&lt;</span><span class="cmp-word">右边大</span>'}
    ];
  }else if(q.kind === "split" || q.kind === "join"){
    var top = q.kind === "split" ? q.total : "?";
    var left = q.kind === "split" ? q.known : q.a;
    var right = q.kind === "split" ? "?" : q.b;
    var diagram = '<svg viewBox="0 0 280 190" style="width:min(280px,78vw)" role="img" aria-label="分与合图">'
      + '<path d="M128 66 L78 116 M152 66 L202 116" stroke="#9b5de5" stroke-width="5" stroke-linecap="round"/>'
      + '<circle cx="140" cy="42" r="34" fill="'+(top==="?"?"#fff8e6":"#9b5de5")+'" stroke="'+(top==="?"?"#ffb703":"#9b5de5")+'" stroke-width="4" '+(top==="?"?'stroke-dasharray="7 5"':"")+'/>'
      + '<text x="140" y="54" font-size="34" font-weight="900" fill="'+(top==="?"?"#e08a00":"#fff")+'" text-anchor="middle">'+top+'</text>'
      + '<circle cx="70" cy="146" r="32" fill="#c39bf5"/>'
      + '<text x="70" y="158" font-size="32" font-weight="900" fill="#fff" text-anchor="middle">'+left+'</text>'
      + '<circle cx="210" cy="146" r="32" fill="'+(right==="?"?"#fff8e6":"#c39bf5")+'" stroke="'+(right==="?"?"#ffb703":"#c39bf5")+'" stroke-width="4" '+(right==="?"?'stroke-dasharray="7 5"':"")+'/>'
      + '<text x="210" y="158" font-size="32" font-weight="900" fill="'+(right==="?"?"#e08a00":"#fff")+'" text-anchor="middle">'+right+'</text>'
      + '</svg>';
    var chips = "", i;
    if(q.kind === "split"){
      for(i=0;i<q.total;i++) chips += '<button class="chip purple" data-chip aria-label="一个圆片，按住拖进篮子"></button>';
      body = diagram
        /* v3.11.17：提示语不再以「把」开头——旧文案以「把」开头、后面紧跟篮子方位，系统朗读 / 读屏
           容易听出「把…左」两个音；改成数字开头后，整个数学乐园界面文字里不再出现「把」紧跟「左」的组合 */
        + '<div class="drag-hint" id="splitHint" aria-hidden="true">'+q.total+' 个圆片拖进两个篮子：左边篮子放 '+q.known+' 个，剩下的放右边</div>'
        + '<div class="chip-pile" id="chipPile">'+chips+'</div>'
        + '<div class="baskets">'
        + '<div class="basket" role="button" aria-label="左边篮子" data-basket="left" data-cap="'+q.known+'"><div class="basket-label">'+q.known+'</div><div class="basket-chips"></div></div>'
        + '<div class="basket" role="button" aria-label="右边篮子" data-basket="right" data-cap="'+q.answer+'"><div class="basket-label">?</div><div class="basket-chips"></div></div>'
        + '</div>';
    }else{
      for(i=0;i<q.a;i++) chips += '<button class="chip blue" data-chip aria-label="一个蓝色圆片，按住拖进篮子"></button>';
      for(i=0;i<q.b;i++) chips += '<button class="chip pink" data-chip aria-label="一个粉色圆片，按住拖进篮子"></button>';
      body = diagram
        + '<div class="drag-hint" id="splitHint" aria-hidden="true">左边 '+q.a+' 个、右边 '+q.b+' 个圆片，一起拖进大篮子里合起来</div>'
        + '<div class="chip-pile" id="chipPile">'+chips+'</div>'
        + '<div class="baskets"><div class="basket wide" role="button" aria-label="大篮子" data-basket="all" data-cap="'+q.answer+'">'
        + '<div class="basket-label">合起来是几？</div><div class="basket-chips"></div></div></div>';
    }
    opts = (q.optionsValues||numOptions(q.answer)).map(function(v){ return {value:v,label:v}; });
    showOpts = false;
  }else if(q.kind === "shapeChoice"){
    /* v3.11.5：图形下面不再写“左边/右边”，直接选图形名字 */
    body = '<div class="shape-choice-row">'
      + '<div class="shape-choice-item"><canvas class="canvas-stage small" id="shapeCanvasL" tabindex="0" role="img" aria-label="左边这个立体图形，会自动旋转"></canvas></div>'
      + '<div class="shape-choice-item"><canvas class="canvas-stage small" id="shapeCanvasR" tabindex="0" role="img" aria-label="右边这个立体图形，会自动旋转"></canvas></div>'
      + '</div><div class="drag-hint">图形会慢慢旋转，按住它还可以自己转</div>';
    opts = q.options.map(function(o){
      var lb = (typeof rubifyText === "function") ? rubifyText(o.label) : o.label;
      return { value:o.value, aria:o.aria, label:'<span class="opt-name">'+lb+'</span>' };
    });
  }else if(q.kind === "shape"){
    body = '<canvas class="canvas-stage" id="shapeCanvas" tabindex="0" role="img" aria-label="立体图形，会自动旋转"></canvas>'
       + '<div class="drag-hint">图形会慢慢旋转，按住它还可以自己转</div>';
    opts = (q.optionNames||["正方体","长方体","圆柱","球"]).map(function(v){
      var lb = (typeof rubifyText === "function") ? rubifyText(v) : v;
      return {value:v,aria:"选"+v,label:'<span class="opt-name">'+lb+'</span>'};
    });
  }else if(q.kind === "cubes"){
    body = '<canvas class="canvas-stage tall" id="cubeCanvas" tabindex="0" role="img" aria-label="小正方体堆，按住拖动可以旋转"></canvas>'
       + '<div class="drag-hint">按住积木拖一拖，看看藏在后面的小正方体</div>'
       + '<div class="view-btns"><button class="rotate-btn" id="topViewBtn">俯视看一看</button>'
       + '<button class="rotate-btn" id="frontViewBtn">回到斜上方</button></div>';
    opts = (q.optionsValues||numOptions(q.answer)).map(function(v){ return {value:v,label:v}; });
  }else if(q.kind === "frog"){
    var ticks = "", labels = "";
    for(var i=0;i<=20;i++){
      var pct = i/20*100;
      ticks += '<span class="nl-tick" style="left:'+pct+'%"></span>';
      if(i%5===0) labels += '<span class="nl-label" style="left:'+pct+'%">'+i+'</span>';
    }
    var startPct = q.start/20*100, endPct = q.answer/20*100;
    var arcLeft = Math.min(startPct,endPct), arcWidth = Math.abs(endPct-startPct);
    /* v3.11.7：答题前不画跳跃虚线、不放目标虚线框（原来把落点直接暴露给小朋友），答对后才显示弧线 */
    body = '<div class="numberline"><div class="nl-inner" id="nlInner">'
      + '<div class="nl-arc" id="nlArc" style="left:'+arcLeft+'%;width:'+arcWidth+'%"></div>'
      + '<button class="frog" id="frog" style="left:'+startPct+'%" aria-label="小青蛙，按住沿数轴拖动">'+frogSVG()+'</button>'
      + '<div class="nl-badge" id="posBadge" style="left:'+startPct+'%">'+q.start+'</div>'
      + '<div class="nl-track">'+ticks+labels+'</div></div></div>'
      + '<div class="drag-hint" id="frogHint">按住小青蛙向'+(q.dir==="left"?"左":"右")+'拖 '+q.jump+' 格，落到哪个数就松手</div>';
    showOpts = false;
  }else if(q.kind === "pattern"){
    function patVis(it){ return it.emoji ? '<span class="emo" aria-hidden="true">'+it.emoji+'</span>' : shapeSVG(it.s,it.c); }
    body = '<div class="pattern-row">'
      + q.seq.map(function(it){ return '<div class="pattern-cell">'+patVis(it)+'</div>'; }).join("")
      + '<div class="pattern-cell unknown">?</div></div>';
    opts = shuffle(q.options).map(function(it){
      return { value:it.key, label:patVis(it), aria:"选择"+it.name };
    });
  }else if(q.kind === "classify"){
    var items = shuffle(q.items).map(function(it, idx){
      return '<button class="classify-item" data-item="'+idx+'" data-cat="'+it.cat+'" data-name="'+it.name+'"'
        + ' aria-label="'+it.name+'，按住拖进篮子"><span class="vis">'+it.vis+'</span>'
        + '<span class="iname">'+it.name+'</span></button>';
    }).join("");
    var basketColors = [["#25a24b","#dcf5e4"],["#3d8bfd","#e0efff"]];
    body = '<div class="drag-hint" id="classifyHint">按住卡片，拖到它该去的篮子里松手</div>'
      + '<div class="classify-pile" id="classifyPile">'+items+'</div>'
      + '<div class="baskets">'
      + q.baskets.map(function(name, i){
          return '<div class="basket classify-basket" role="button" aria-label="'+name+'篮子" data-cat-basket="'+i+'"'
            + ' style="--bc:'+basketColors[i][0]+';--bbg:'+basketColors[i][1]+'">'
            + '<div class="basket-label">'+name+'</div><div class="basket-items"></div></div>';
        }).join("")
      + '</div>';
    showOpts = false;
  }else if(q.kind === "choice"){
    body = q.bodyHTML;
    opts = shuffle(q.options);
  }
  $("stageArea").innerHTML = body
    + (showOpts ? optionsHTML(opts)
                : '<div class="answer-hidden" id="answerOptions">'+optionsHTML(opts)+'</div>');

  if(q.kind === "count") setupCounting(q);
  if(q.kind === "classify") setupClassify(q);
  if(q.kind === "split" || q.kind === "join") setupSplitDrag(q);
  if(q.kind === "shape"){
    setup3D($("shapeCanvas"), function(ctx,W,H,yaw,pitch){ drawSolid(ctx,W,H,q,yaw,pitch); },
      q.yaw!==undefined?q.yaw:-0.6, q.pitch!==undefined?q.pitch:0.42, {spin:0.008});
  }
  if(q.kind === "shapeChoice"){
    setup3D($("shapeCanvasL"), function(ctx,W,H,yaw,pitch){ drawSolid(ctx,W,H,q.pair[0],yaw,pitch); }, q.pair[0].yaw, q.pair[0].pitch, {spin:0.008});
    setup3D($("shapeCanvasR"), function(ctx,W,H,yaw,pitch){ drawSolid(ctx,W,H,q.pair[1],yaw,pitch); }, q.pair[1].yaw, q.pair[1].pitch, {spin:0.008});
  }
  if(q.kind === "cubes"){
    var ctl = setup3D($("cubeCanvas"), function(ctx,W,H,yaw,pitch){ drawCubeStack(ctx,W,H,q.blocks,yaw,pitch); }, -0.6, 0.5);
    $("topViewBtn").addEventListener("click", function(){ soundTap(); ctl.setView(-0.6, 1.2); });
    $("frontViewBtn").addEventListener("click", function(){ soundTap(); ctl.setView(-0.6, 0.5); });
  }
  if(q.kind === "frog") setupFrogDrag(q);
  Array.prototype.forEach.call(document.querySelectorAll("#stageArea .opt"), function(btn){
    btn.addEventListener("click", function(){ answerQuestion(q, btn); });
  });
}
function setupCounting(q){
  var sky = $("sky");
  var cells = [];
  if(q.layout==="rows"){
    var cols=5, rows=Math.ceil(q.total/cols);
    for(var idx=0;idx<q.total;idx++)
      cells.push([(idx%cols+0.5)/cols*100, (Math.floor(idx/cols)+0.5)/rows*100]);
  }else{
    var grid=[];
    for(var r=0;r<4;r++) for(var c=0;c<5;c++) grid.push([c,r]);
    cells = shuffle(grid).slice(0,q.total).map(function(cell){
      return [(cell[0]+0.5)/5*100+(Math.random()*6-3), (cell[1]+0.5)/4*100+(Math.random()*8-4)];
    });
  }
  var counted = 0;
  Array.prototype.forEach.call(document.querySelectorAll("#stageArea .opt"), function(b){
    b.disabled = true; b.style.opacity = ".45";
  });
  cells.forEach(function(cell){
    var b = document.createElement("button");
    b.className = "count-star";
    b.setAttribute("aria-label","一颗星星，点我数数");
    b.style.left = cell[0]+"%";
    b.style.top = cell[1]+"%";
    if(q.total>12){ b.style.width="46px"; b.style.height="46px"; b.style.margin="-23px 0 0 -23px"; }
    b.innerHTML = '<span class="tag"></span>'+starSVG(q.palette.star,q.palette.stroke);
    b.addEventListener("click", function(){
      if(b.classList.contains("counted")) return;
      counted++;
      b.classList.add("counted");
      b.querySelector(".tag").textContent = counted;
      b.querySelector("path").setAttribute("fill",q.palette.stroke);
      soundTap(); speak(String(counted));
      if(counted < q.total){
        $("countLabel").textContent = "数到 "+counted+" 了，继续点下一颗";
      }else{
        $("countLabel").textContent = "数完啦！一共有几颗星星？选一选";
        speak("数完啦！一共有几颗星星？选一选。");
        Array.prototype.forEach.call(document.querySelectorAll("#stageArea .opt"), function(o){
          o.disabled = false; o.style.opacity = "1";
        });
      }
    });
    sky.appendChild(b);
  });
}
/* 分与合：圆片拖进篮子，拖满后出现答案选项 */
function setupSplitDrag(q){
  var baskets = Array.prototype.slice.call(document.querySelectorAll("[data-basket]"));
  var totalChips = document.querySelectorAll("[data-chip]").length;
  var placed = 0, selected = null, done = false;
  baskets.forEach(function(b){ b.setAttribute("data-count","0"); });
  function clearSelected(){
    Array.prototype.forEach.call(document.querySelectorAll("[data-chip].selected"), function(el){
      el.classList.remove("selected");
    });
    selected = null;
  }
  function placeChip(chip, basket){
    var cap = +basket.getAttribute("data-cap");
    var count = +basket.getAttribute("data-count");
    if(done || chip.classList.contains("gone") || count >= cap) return false;
    chip.classList.add("gone");
    clearSelected();
    basket.setAttribute("data-count", String(count+1));
    var mini = document.createElement("span");
    mini.className = "mini-chip " + (chip.classList.contains("blue") ? "blue" : chip.classList.contains("pink") ? "pink" : "purple");
    basket.querySelector(".basket-chips").appendChild(mini);
    placed++;
    soundTap();
    if(placed >= totalChips){
      done = true;
      /* v3.11.12：圆片全部拖完 → 收起圆片堆，给下方出现的选项腾出一屏空间（电视视口较矮也不滚动） */
      $("stageArea").classList.add("split-done");
      $("splitHint").textContent = q.kind === "split"
        ? "拖好啦！数一数右边篮子里有几个，选一选"
        : "都合起来啦！数一数篮子里一共有几个，选一选";
      var box = $("answerOptions");
      if(box) box.className = "answer-show";
      soundGood();
    }else{
      $("splitHint").textContent = "放进去啦，还剩 "+(totalChips-placed)+" 个圆片";
    }
    return true;
  }
  baskets.forEach(function(basket){
    basket.addEventListener("click", function(){
      if(selected && !done){
        if(!placeChip(selected, basket)){
          $("splitHint").textContent = "这个篮子放满啦，试试另一个篮子";
          soundHint();
        }
      }
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-chip]"), function(chip){
    makeDraggable(chip, {
      tolerance: 22,
      canDrag: function(){ return !done && !chip.classList.contains("gone"); },
      targets: function(){ return baskets; },
      onDrop: function(basket, el){ return placeChip(el, basket); },
      onReject: function(basket){
        if(done) return;
        $("splitHint").textContent = basket
          ? "这个篮子放满啦，试试另一个篮子"
          : "把圆片拖到篮子里面，再松手";
      },
      onTap: function(el){
        if(done) return;
        if(selected === el){ clearSelected(); return; }
        clearSelected();
        selected = el;
        el.classList.add("selected");
        $("splitHint").textContent = "选好啦，再点一下要放的篮子";
        soundTap();
      }
    });
  });
}
/* 数轴小青蛙：按住沿数轴拖，松手吸附格子，落点即判定。
   v3.11.7：答题前只显示小青蛙和当前位置数字；跳跃弧线要等答对后（markCorrect 加 .numberline.solved）才显示 */
function setupFrogDrag(q){
  var frog = $("frog"), badge = $("posBadge"), inner = $("nlInner");
  var current = q.start, solved = false;
  function tickFromClientX(x){
    var r = inner.getBoundingClientRect();
    var ratio = (x - r.left) / r.width;
    return Math.max(0, Math.min(20, Math.round(ratio*20)));
  }
  function showTick(t){
    current = t;
    frog.style.left = (t/20*100)+"%";
    badge.style.left = (t/20*100)+"%";
    badge.textContent = t;
  }
  function judge(t){
    if(solved || t === q.start) return; /* 没离开起点不判定，点一下不算答错 */
    if(t === q.answer){
      solved = true;
      showTick(t);
      markCorrect(q);
    }else{
      session.wrongThis = true;
      showFeedback("没关系，再想一想。"+(q.hintDisplay||q.hint),"hint");
      speak("没关系，再想一想。"+(q.hintSpeak!==undefined?q.hintSpeak:q.hint));
      soundHint();
      frog.style.transition = "left .5s ease";
      badge.style.transition = "left .5s ease";
      showTick(q.start);
      setTimeout(function(){
        frog.style.transition = "";
        badge.style.transition = "";
      }, 550);
      $("frogHint").textContent = "从 "+q.start+" 开始，一格一格往"+(q.dir==="left"?"左":"右")+"数 "+q.jump+" 下，再拖一次";
    }
  }
  frog.addEventListener("pointerdown", function(ev){
    if(solved) return;
    ev.preventDefault();
    var pid = ev.pointerId;
    frog.classList.add("dragging");
    frog.style.transition = "none";
    badge.style.transition = "none";
    try{ frog.setPointerCapture(pid); }catch(e){}
    function move(e){
      if(e.pointerId !== pid) return;
      showTick(tickFromClientX(e.clientX));
    }
    function up(e){
      if(e.pointerId !== pid) return;
      frog.removeEventListener("pointermove", move);
      frog.removeEventListener("pointerup", up);
      frog.removeEventListener("pointercancel", up);
      frog.classList.remove("dragging");
      frog.style.transition = "";
      badge.style.transition = "";
      judge(current);
    }
    frog.addEventListener("pointermove", move);
    frog.addEventListener("pointerup", up);
    frog.addEventListener("pointercancel", up);
  });
  frog.addEventListener("keydown", function(ev){
    if(solved) return;
    if(ev.key === "ArrowRight"){ showTick(Math.min(20,current+1)); ev.preventDefault(); }
    else if(ev.key === "ArrowLeft"){ showTick(Math.max(0,current-1)); ev.preventDefault(); }
    else if(ev.key === "Enter" || ev.key === " "){ judge(current); ev.preventDefault(); }
  });
}
/* 分类小管家：拖进对的篮子吸附落入变小排列，拖错弹回+提示；全部拖对才算答对 */
function setupClassify(q){
  var baskets = Array.prototype.slice.call(document.querySelectorAll("[data-cat-basket]"));
  var items = Array.prototype.slice.call(document.querySelectorAll("[data-item]"));
  var placed = 0, selected = null, done = false;
  function clearSelected(){
    items.forEach(function(el){ el.classList.remove("selected"); });
    selected = null;
  }
  function wrongTry(item){
    if(done) return;
    var firstWrong = !session.wrongThis;
    session.wrongThis = true;
    soundHint();
    $("classifyHint").textContent = "「"+item.getAttribute("data-name")+"」不属于这个篮子，再想一想它该去哪边";
    if(firstWrong){
      showFeedback("没关系，再想一想。"+q.hint,"hint");
      speak("没关系，再想一想。"+(q.hintSpeak!==undefined?q.hintSpeak:q.hint));
    }
  }
  function placeItem(item, basket){
    if(done || item.classList.contains("gone")) return false;
    if(item.getAttribute("data-cat") !== basket.getAttribute("data-cat-basket")) return false;
    item.classList.add("gone");
    clearSelected();
    var mini = document.createElement("div");
    mini.className = "mini-item";
    mini.innerHTML = item.querySelector(".vis").innerHTML
      + '<span class="mini-name">'+item.getAttribute("data-name")+'</span>';
    basket.querySelector(".basket-items").appendChild(mini);
    placed++;
    soundTap();
    if(placed >= items.length){
      done = true;
      $("classifyHint").textContent = "全部放对啦！";
      markCorrect(q);
    }else{
      $("classifyHint").textContent = "放对啦！还剩 "+(items.length-placed)+" 张卡片";
    }
    return true;
  }
  baskets.forEach(function(basket){
    basket.addEventListener("click", function(){
      if(selected && !done && !placeItem(selected, basket)) wrongTry(selected);
    });
  });
  items.forEach(function(item){
    makeDraggable(item, {
      tolerance: 22,
      canDrag: function(){ return !done && !item.classList.contains("gone"); },
      targets: function(){ return baskets; },
      onDrop: function(basket, el){ return placeItem(el, basket); },
      onReject: function(basket, el){
        if(done) return;
        if(basket) wrongTry(el);
        else $("classifyHint").textContent = "把卡片拖到篮子里面，再松手";
      },
      onTap: function(el){
        if(done) return;
        if(selected === el){ clearSelected(); return; }
        clearSelected();
        selected = el;
        el.classList.add("selected");
        $("classifyHint").textContent = "选好「"+el.getAttribute("data-name")+"」啦，再点一下它该去的篮子";
        soundTap();
      }
    });
  });
}
function markCorrect(q){
  recordCorrect(session.id);
  if(!session.wrongThis){
    session.firstTry++; session.earned += 1; addStars(1);
  }
  /* v3.11.5：答对只给简短肯定 + 结果（如“真棒！一共有 8 个。”），长解释留到答错时再说 */
  var p = praise();
  var res = q.result !== undefined ? q.result : q.explain;
  var fb = p + " " + res.replace(/</g,"&lt;");
  if(q.kind === "compare"){
    var mid = $("vsMid");
    if(mid){ mid.textContent = q.sign; mid.classList.add("solved"); }
  }
  showFeedback(fb,"good");
  var spRes = q.resultSpeak !== undefined ? q.resultSpeak
    : (q.explainSpeak!==undefined ? q.explainSpeak : q.explain);
  /* v3.12.0：夸奖句（5 选 1）与结果句各是一条整句录音，两段连续播；整句表没命中时 speakParts 内部自动回退旧分词拼接 */
  speakParts([p, spRes]);
  soundGood(); starRain(10);
  if(q.kind === "frog"){
    var frog = $("frog");
    if(frog) frog.style.left = (q.answer/20*100)+"%";
    var fBadge = $("posBadge");
    if(fBadge){ fBadge.textContent = q.answer; fBadge.style.left = (q.answer/20*100)+"%"; }
    var nl = document.querySelector("#stageArea .numberline");
    if(nl) nl.classList.add("solved");
  }
  var last = session.round >= session.questions.length - 1;
  showNext(last ? "完成闯关 ›" : "下一题 ›", function(){
    session.round++;
    if(session.round >= session.questions.length){
      setProgress(session.id, Math.max(session.firstTry, save.progress[session.id]||0));
      finishGame("一次答对 "+session.firstTry+" / "+session.questions.length+" 题。");
    }else renderQuestion();
  });
}
function answerQuestion(q, btn){
  var v = btn.getAttribute("data-val");
  if(String(v) === String(q.answer)){
    btn.classList.add("right");
    disableOpts("#stageArea");
    markCorrect(q);
  }else{
    session.wrongThis = true;
    session.wrongN = (session.wrongN || 0) + 1;
    btn.classList.add("wrong"); btn.disabled = true;
    var wtext = "没关系，再想一想。" + (q.hintDisplay || q.hint);
    if(session.wrongN >= 2 && q.explain) wtext += " " + q.explain;
    showFeedback(wtext,"hint");
    speak("没关系，再想一想。"+(q.hintSpeak!==undefined?q.hintSpeak:q.hint));
    soundHint();
  }
}


