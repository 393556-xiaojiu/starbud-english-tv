/* ============================================================
   09-pet-star.js —— 星星人宠物养成/小屋/打卡/猫头鹰 + 启动入口
   普通 script、全局作用域，按 index.html 里顺序加载，勿调序。
   Chromium 66 红线见 README-WORKBUDDY.md。
   ============================================================ */
/* ================= 宠物养成系统（星星人） ================= */
var PET_STAGES = [
  { lv:1,  name:"小星星",     scale:.84 },
  { lv:3,  name:"星星伙伴",   scale:.93 },
  { lv:5,  name:"闪亮星星",   scale:1 },
  { lv:7,  name:"魔法星星",   scale:1.05 },
  { lv:10, name:"星星大王",   scale:1.1 }
];
var PET_NAMES = ["星星人","团子","奶糖","布丁","雪球"];
var OUTFITS = [
  { id:"bow",    name:"粉蝴蝶结", slot:"head", lv:2,  cond:"Lv.2 解锁" },
  { id:"hat",    name:"小草帽",   slot:"head", lv:3,  cond:"Lv.3 解锁" },
  { id:"glasses",name:"星星眼镜", slot:"eyes", lv:4,  cond:"Lv.4 解锁" },
  { id:"scarf",  name:"红围巾",   slot:"neck", lv:5,  cond:"Lv.5 解锁" },
  { id:"bell",   name:"铃铛项圈", slot:"neck", lv:6,  cond:"Lv.6 解锁" },
  { id:"crown",  name:"小皇冠",   slot:"head", lv:8,  cond:"Lv.8 解锁" },
  { id:"wand",   name:"星星魔杖", slot:"hand", lv:10, cond:"Lv.10 解锁" },
  { id:"cape",   name:"彩虹披风", slot:"cape", streak:7, cond:"连续打卡 7 天解锁" }
];
var CAT_LINES_TAP = ["摸摸我，好舒服呀！","你是我最好的朋友！","摸摸头，今天也要开心哦！","和我一起加油吧！","每天进步一点点！"];
function todayStr(d){
  d = d || new Date();
  var m = d.getMonth()+1, day = d.getDate();
  return d.getFullYear()+"-"+(m<10?"0":"")+m+"-"+(day<10?"0":"")+day;
}
function initPet(){
  if(!save.pet || typeof save.pet!=="object") save.pet = {};
  var p = save.pet;
  if(!p.name) p.name = "团子";
  if(p.name === "小九的猫") p.name = "星星人";
  if(typeof p.exp!=="number") p.exp = 0;
  if(typeof p.fish!=="number") p.fish = 3;
  if(!p.outfit || typeof p.outfit!=="object") p.outfit = {};
  ["head","eyes","neck","hand","cape"].forEach(function(s){ if(!(s in p.outfit)) p.outfit[s]=null; });
  if(!p.checkins || typeof p.checkins!=="object") p.checkins = {};
  if(typeof p.maxStreak!=="number") p.maxStreak = 0;
  if(!p.milestones || typeof p.milestones!=="object") p.milestones = {};
  if(!p.daily || typeof p.daily!=="object") p.daily = {};
  ensureDaily();
}
function ensureDaily(){
  var p = save.pet, t = todayStr();
  if(p.daily.date !== t)
    p.daily = { date:t, correct:0, games:0, logic:0, pet:0, ball:0 };
}
function expNeed(lv){ return 15 + 5*(lv-1); }
function petProgress(){
  var exp = save.pet.exp, lv = 1, acc = 0;
  while(exp - acc >= expNeed(lv)){ acc += expNeed(lv); lv++; }
  var cur = exp - acc, need = expNeed(lv);
  return { lv:lv, cur:cur, need:need, remain:need-cur, pct:Math.round(cur/need*100) };
}
function stageIndexOf(lv){
  var idx = 0;
  PET_STAGES.forEach(function(s,i){ if(lv >= s.lv) idx = i; });
  return idx;
}
function outfitById(id){
  for(var i=0;i<OUTFITS.length;i++) if(OUTFITS[i].id===id) return OUTFITS[i];
  return null;
}
function outfitUnlocked(o){
  if(o.lv) return petProgress().lv >= o.lv;
  if(o.streak) return save.pet.maxStreak >= o.streak;
  return false;
}
function checkStreak(){
  var p = save.pet, streak = 0, d = new Date();
  if(!p.checkins[todayStr(d)]) d.setDate(d.getDate()-1);
  while(p.checkins[todayStr(d)]){ streak++; d.setDate(d.getDate()-1); }
  return streak;
}
function totalCheckins(){ return Object.keys(save.pet.checkins).length; }

/* ---- 星星人形象（首页头像 / 成长路线 / 衣橱 / 庆祝共用同一张透明底原画） ---- */
var CAT_ASSET_V = "";
function catSVG(stageIdx, outfit){
  outfit = outfit || {};
  return '<span class="cat-photo stage-img-'+(stageIdx+1)+'"><span class="xing-fig">'
    + outfitLayerHTML(outfit)
    + '<img class="xing-img" src="./assets/img/img-02.webp'+CAT_ASSET_V+'" alt="'
    + PET_STAGES[stageIdx].name + '星星人" draggable="false">'
    + '</span></span>';
}
function outfitLayerHTML(outfit){
  outfit = outfit || {};
  return ["cape","neck","eyes","head","hand"].map(function(slot){
    var id = outfit[slot]; if(!id) return "";
    return '<img class="outfit-3d acc-'+id+'" src="./assets/cat/acc-'+id+'.webp" alt="" aria-hidden="true" draggable="false">';
  }).join("");
}
function currentCatSVG(){
  return catSVG(stageIndexOf(petProgress().lv), save.pet.outfit);
}

/* ================= 星星人宠物引擎 v9（真动画视频待机 / 加速互动 / 撒星星） =================
   待机是生成视频无缝循环：呼吸、自然眨眼、歪头（不再用假眼皮/张嘴贴片）。
   摸摸/喂食/玩毛线先用视频加速 + 弹跳缩放 + 粒子爱心星星表现，
   后续动作视频生成后再逐个替换。点按弹跳撒星星（连点 5 下大爆发）。 */
var XingPet = (function(){
  var running = false, stateName = "idle", tapCount = 0;
  var stateTimer = null, idleTimer = null, particleTimer = null, rateTimer = null, wakeTimer = null;
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var TAP_PHRASES = ["嘿嘿，好痒～","再摸一下！","星星能量 +1","蹦！","被你抓到啦"];
  /* 各状态的视频播放速度：倾听慢放、吃食/开心/玩耍加速 */
  var RATE = { idle:1, wave:0.8, eat:1.55, joy:1.9, play:2.2 };

  function scene(){ return $("catScene"); }
  function zone(){ return $("xingZone"); }
  function vid(){ return $("xingVideo"); }
  function catVisible(){
    var v = $("catView");
    return !!(v && v.style.display === "block" && !document.hidden);
  }

  /* 视频速度平滑过渡，不突然跳变 */
  function setRate(target){
    var v = vid(); if(!v) return;
    clearInterval(rateTimer);
    if(reduced){ v.playbackRate = 1; return; }
    rateTimer = setInterval(function(){
      var cur = v.playbackRate || 1, diff = target - cur;
      if(Math.abs(diff) < 0.04){ v.playbackRate = target; clearInterval(rateTimer); return; }
      v.playbackRate = cur + diff * 0.28;
    }, 50);
  }
  function showWake(){
    var w = $("xingWake");
    if(w && running && !reduced && catVisible()) w.classList.add("show");
  }
  function hideWake(){
    var w = $("xingWake");
    if(w) w.classList.remove("show");
  }
  /* 自动播放静音循环；被系统拦截/暂停时亮出点按唤醒层 */
  function playVideo(){
    var v = vid(); if(!v || reduced) return;
    v.muted = true;
    var p = null;
    try{ p = v.play(); }catch(e){}
    if(p && p.catch) p.catch(function(){ showWake(); });
    clearTimeout(wakeTimer);
    wakeTimer = setTimeout(function(){
      if(running && v.paused) showWake(); else hideWake();
    }, 700);
  }

  function spawnParticle(glyph, cls, opts){
    var layer = $("xingParticles"), sc = scene(), zn = zone();
    if(!layer || !sc || !zn || layer.childElementCount > 42) return;
    opts = opts || {};
    var el = document.createElement("span");
    el.className = "xing-particle" + (cls ? " " + cls : "");
    el.textContent = glyph;
    var r = zn.getBoundingClientRect(), sr = sc.getBoundingClientRect();
    var cx = (opts.px != null) ? opts.px
      : r.left - sr.left + r.width * (opts.x != null ? opts.x : 0.18 + Math.random() * 0.72);
    var cy = (opts.py != null) ? opts.py
      : r.top - sr.top + r.height * (opts.y != null ? opts.y : 0.12 + Math.random() * 0.4);
    el.style.left = cx + "px"; el.style.top = cy + "px";
    el.style.fontSize = (opts.size || (15 + Math.random() * 17)) + "px";
    layer.appendChild(el);
    var drift = (Math.random() - 0.5) * (opts.drift || 70);
    var rise = opts.rise || (70 + Math.random() * 80);
    var dur = opts.dur || (1600 + Math.random() * 900);
    if(!el.animate){ setTimeout(function(){ el.remove(); }, 600); return; }
    var anim = el.animate([
      { transform:"translate(-50%,-50%) scale(.4) rotate(0deg)", opacity:0 },
      { transform:"translate(-50%,-50%) scale(1.1) rotate(" + (drift / 4) + "deg)", opacity:1, offset:0.22 },
      { transform:"translate(calc(-50% + " + drift + "px), calc(-50% - " + rise + "px)) scale(.85) rotate(" + (drift / 2) + "deg)", opacity:0 }
    ], { duration: reduced ? 400 : dur, easing:"cubic-bezier(.25,.6,.4,1)" });
    anim.onfinish = function(){ el.remove(); };
  }
  function burst(n, hearts){
    for(var k = 0; k < n; k++){
      (function(delay){
        setTimeout(function(){
          var heart = hearts && Math.random() < 0.5;
          spawnParticle(heart ? "♥" : "★", heart ? "heart" : "",
            { x:0.25 + Math.random() * 0.6, y:0.2 + Math.random() * 0.35, rise:90 + Math.random() * 70 });
        }, delay);
      })(k * 45);
    }
  }
  function restartParticles(){
    clearInterval(particleTimer);
    if(!running || reduced) return;
    if(stateName === "joy" || stateName === "play"){
      particleTimer = setInterval(function(){
        var heart = Math.random() < 0.45;
        spawnParticle(heart ? "♥" : "★", heart ? "heart" : "", {});
      }, 430);
    } else if(stateName === "eat"){
      particleTimer = setInterval(function(){
        spawnParticle(Math.random() < 0.6 ? "♪" : "★", Math.random() < 0.6 ? "note" : "",
          { x:0.78 + Math.random() * 0.16, y:0.34 });
      }, 700);
    } else if(stateName === "idle"){
      particleTimer = setInterval(function(){
        spawnParticle("★", "", { size:12 + Math.random() * 10 });
      }, 2600);
    }
  }

  function setState(name, dur){
    stateName = name;
    var sc = scene();
    if(sc) sc.setAttribute("data-xing-state", name);
    setRate(RATE[name] || 1);
    if(running) playVideo();
    restartParticles();
    clearTimeout(stateTimer);
    if(dur) stateTimer = setTimeout(function(){ setState("idle"); }, dur);
  }

  function flyFish(){
    var fish = $("xingFish"), sc = scene(), zn = zone();
    if(!fish || !sc || !zn || !fish.animate) return;
    var r = zn.getBoundingClientRect(), sr = sc.getBoundingClientRect();
    var mouthX = r.left - sr.left + r.width * 0.53;
    var mouthY = r.top - sr.top + r.height * 0.47;
    var startX = sr.width * 0.10, startY = sr.height * 0.86;
    fish.style.left = startX + "px"; fish.style.top = startY + "px"; fish.style.bottom = "auto";
    var dx = mouthX - startX - 26, dy = mouthY - startY - 26;
    var anim = fish.animate([
      { transform:"translate(0,0) rotate(-16deg) scale(1)", opacity:1 },
      { transform:"translate(" + (dx * 0.55) + "px," + (dy * 0.75 - 40) + "px) rotate(4deg) scale(.85)", opacity:1, offset:0.55 },
      { transform:"translate(" + dx + "px," + dy + "px) rotate(14deg) scale(.45)", opacity:1, offset:0.82 },
      { transform:"translate(" + dx + "px," + (dy + 6) + "px) rotate(14deg) scale(.12)", opacity:0 }
    ], { duration: reduced ? 300 : 1150, easing:"cubic-bezier(.3,.7,.4,1)" });
    anim.onfinish = function(){ fish.style.opacity = 0; };
  }
  function rollYarn(){
    var yarn = $("xingYarn");
    if(!yarn) return;
    yarn.classList.remove("roll");
    void yarn.offsetWidth;
    yarn.classList.add("roll");
    setTimeout(function(){ yarn.classList.remove("roll"); }, 2000);
  }

  function play(name){
    ensure();
    if(name === "pet" || name === "happy"){
      setState("joy", 1900); burst(8, true);
    } else if(name === "eat"){
      setState("eat", 2200); flyFish();
      setTimeout(flyFish, 1250);
    } else if(name === "play"){
      setState("play", 2100); rollYarn(); burst(10, false);
    } else if(name === "wave"){
      setState("wave", 1800); burst(6, false);
    } else {
      setState("idle");
    }
  }

  /* 点按：弹跳 + 撒星星，连点 5 下大爆发 */
  function tapReact(clientX, clientY){
    ensure();
    playVideo(); /* 点按同时唤醒被拦截的视频 */
    tapCount++;
    var sc = scene(), tap = $("xingTap");
    if(sc){
      sc.classList.add("xing-tapped");
      setTimeout(function(){ sc.classList.remove("xing-tapped"); }, 900);
    }
    var big = tapCount % 5 === 0;
    if(tap && tap.animate && !reduced){
      tap.animate([
        { transform:"translateY(0) scale(1.06,.9) rotate(0deg)" },
        { transform:"translateY(-9%) scale(.97,1.05) rotate(" + (big ? -7 : -3.5) + "deg)", offset:0.38 },
        { transform:"translateY(-2%) scale(1.02,.98) rotate(" + (big ? 6 : 3) + "deg)", offset:0.66 },
        { transform:"translateY(0) scale(1.04,.94) rotate(0deg)", offset:0.85 },
        { transform:"translateY(0) scale(1,1) rotate(0deg)" }
      ], { duration: big ? 780 : 620, easing:"cubic-bezier(.34,1.4,.5,1)" });
    }
    burst(big ? 16 : 8, false);
    if(clientX != null && sc){
      var sr = sc.getBoundingClientRect();
      spawnParticle("★", "", { px:clientX - sr.left, py:clientY - sr.top, size:30, rise:60 });
    }
    var bubble = $("catBubble");
    if(bubble) bubble.textContent = big ? "哇——星星大爆发！"
      : TAP_PHRASES[Math.floor(Math.random() * TAP_PHRASES.length)];
    if(navigator.vibrate) try{ navigator.vibrate(15); }catch(e){}
  }

  /* 待机小动作：偶尔歪头倾听一会儿 */
  function scheduleIdleTilt(){
    clearTimeout(idleTimer);
    if(!running) return;
    idleTimer = setTimeout(function(){
      if(stateName === "idle" && !reduced){
        setState("wave", 1900);
        spawnParticle("★", "", { x:0.82, y:0.18, size:18 });
      }
      scheduleIdleTilt();
    }, 6500 + Math.random() * 4500);
  }

  function sync(stageIdx, outfit){
    outfit = outfit || {};
    var zn = zone();
    if(zn) zn.className = "xing-zone xing-stage-" + (stageIdx + 1);
    var capeHost = $("xingCapeHost"), outfitHost = $("xingOutfitHost");
    if(capeHost) capeHost.innerHTML = outfit.cape
      ? '<img class="outfit-3d acc-cape" src="./assets/img/img-03.webp' + CAT_ASSET_V + '" alt="" draggable="false">' : "";
    if(outfitHost){
      var rest = { head:outfit.head, eyes:outfit.eyes, neck:outfit.neck, hand:outfit.hand };
      outfitHost.innerHTML = outfitLayerHTML(rest);
    }
  }

  function ensure(){
    var zn = zone();
    if(zn && !zn.__xingWired){
      zn.__xingWired = true;
      zn.addEventListener("pointerdown", function(e){
        e.preventDefault();
        tapReact(e.clientX, e.clientY);
      });
      zn.addEventListener("keydown", function(e){
        if(e.key === "Enter" || e.key === " "){ e.preventDefault(); tapReact(); }
      });
      var v = vid(), w = $("xingWake");
      if(v){
        v.addEventListener("playing", hideWake);
        v.addEventListener("pause", function(){
          if(running && catVisible()) showWake();
        });
      }
      if(w) w.addEventListener("click", function(){
        hideWake();
        playVideo();
        burst(8, true);
        var bubble = $("catBubble");
        if(bubble) bubble.textContent = "我醒啦！陪你一起学数学～";
      });
    }
    if(running){ playVideo(); return; }
    running = true;
    setRate(RATE[stateName] || 1);
    playVideo();
    scheduleIdleTilt();
    restartParticles();
  }
  function pause(){
    running = false;
    clearTimeout(idleTimer); clearTimeout(wakeTimer);
    clearInterval(particleTimer); clearInterval(rateTimer);
    hideWake();
    var v = vid();
    if(v && !v.paused) v.pause();
  }
  function rotate(dir){
    var pose = $("xingPose");
    if(pose && pose.animate && !reduced){
      pose.animate([
        { transform:"rotate(0deg)" },
        { transform:"rotate(" + (dir * 5) + "deg)", offset:0.4 },
        { transform:"rotate(" + (dir * -3) + "deg)", offset:0.7 },
        { transform:"rotate(0deg)" }
      ], { duration:650, easing:"ease-in-out" });
    }
    burst(6, false);
  }
  return { ensure:ensure, pause:pause, play:play, sync:sync, rotate:rotate, tap:tapReact,
    state:function(){
      var v = vid();
      return { action:stateName, tapCount:tapCount,
        videoPaused: v ? v.paused : null,
        videoTime: v ? Math.round(v.currentTime * 100) / 100 : null,
        videoRate: v ? Math.round(v.playbackRate * 100) / 100 : null };
    } };
})();
/* 旧调用名兼容：小屋主形象已换成星星人 */
var Cat3D = XingPet;

/* ---------- 首页猫头鹰：带骨骼真 3D 小场景 ---------- */
var Owl3D = (function(){
  var inited = false, running = false, rafId = 0, lastT = 0;
  var renderer, scene, camera, owl, mixer, actions = {}, curClip = "";
  var actT = 0, actDur = 0, idleWait = 6, loaded = false, owlBaseY = 0;
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function startClip(name, loop){
    if(!mixer || !actions[name]) return;
    var next = actions[name];
    next.reset();
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    next.clampWhenFinished = !loop;
    next.timeScale = reduced ? 0.65 : 1;
    next.fadeIn(0.25); next.play();
    if(curClip && curClip !== name && actions[curClip]) actions[curClip].fadeOut(0.25);
    curClip = name;
    actDur = loop ? 0 : next.getClip().duration;
    actT = 0;
  }
  function fly(){
    if(!loaded) return;
    startClip("fly", false);
  }
  function frame(now){
    if(!running) return;
    rafId = requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - lastT)/1000 || 0.016);
    lastT = now;
    var home = $("homeView");
    if(document.hidden || (home && home.style.display === "none")) return;
    try{
      if(mixer) mixer.update(dt);
      if(loaded){
        if(actDur > 0){
          actT += dt;
          if(curClip === "fly" && owl)
            owl.position.y = owlBaseY + Math.sin(Math.min(1, actT/actDur)*Math.PI)*0.16;
          if(actT >= actDur){
            if(owl) owl.position.y = owlBaseY;
            startClip("idle", true);
            idleWait = 6 + Math.random()*6;
          }
        }else{
          idleWait -= dt;
          if(idleWait <= 0) startClip(Math.random() < 0.6 ? "idle_alt" : "call", false);
        }
      }
      renderer.render(scene, camera);
    }catch(err){}
  }
  function ensure(){
    if(inited) return true;
    var wrap = $("mascot");
    if(!wrap || typeof THREE === "undefined") return false;
    try{
      renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true });
    }catch(err){ return false; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, 2));
    renderer.setSize(118, 118, false);
    renderer.domElement.style.cssText = "width:118px;height:118px;display:block;cursor:pointer";
    renderer.domElement.setAttribute("aria-label", "3D 猫头鹰，点一下它会飞");
    renderer.toneMapping = THREE.NeutralToneMapping || THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    if(THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(36, 1, 0.1, 30);
    camera.position.set(0, 0.60, 1.82);
    camera.lookAt(0, 0.42, 0);
    scene.add(new THREE.HemisphereLight(0xfff6e8, 0xd8e6f0, 1.5));
    scene.add(new THREE.AmbientLight(0xfff1e0, 0.35));
    var key = new THREE.DirectionalLight(0xfff4e4, 1.25);
    key.position.set(1.6, 2.6, 2.2); scene.add(key);
    var fill = new THREE.DirectionalLight(0xe8f2ff, 0.7);
    fill.position.set(-2, 1.2, 1.6); scene.add(fill);
    /* 小树枝 */
    var branch = new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.045,1.15,14),
      new THREE.MeshStandardMaterial({ color:0x9a6a44, roughness:1 }));
    branch.rotation.z = Math.PI/2 - 0.06;
    branch.position.set(0, 0.015, 0.02);
    scene.add(branch);
    [-0.42, 0.45].forEach(function(x){
      var leaf = new THREE.Mesh(new THREE.SphereGeometry(0.09,18,14),
        new THREE.MeshStandardMaterial({ color:0x66bb7a, roughness:1 }));
      leaf.scale.set(1.25,0.55,0.7);
      leaf.position.set(x, 0.07, 0.02);
      leaf.rotation.z = x<0 ? 0.5 : -0.5;
      scene.add(leaf);
    });
    if(typeof THREE.GLTFLoader === "function" && window.OWL_MODEL_B64){
      /* 离线 file:// 不能 fetch 本地模型，解码内嵌 base64 后 parse */
      var binStr = atob(window.OWL_MODEL_B64);
      var buf = new ArrayBuffer(binStr.length);
      var u8 = new Uint8Array(buf);
      for(var bi=0; bi<binStr.length; bi++) u8[bi] = binStr.charCodeAt(bi);
      new THREE.GLTFLoader().parse(buf, "", function(gltf){
        owl = gltf.scene;
        var lod1 = owl.getObjectByName("owl_LOD1");
        if(lod1) lod1.visible = false;
        var bbox = new THREE.Box3().setFromObject(owl);
        var size = new THREE.Vector3(); bbox.getSize(size);
        var center = new THREE.Vector3(); bbox.getCenter(center);
        var k = 0.86 / (size.y || 1);
        owl.scale.setScalar(k);
        owlBaseY = -bbox.min.y*k + 0.045;
        owl.position.set(-center.x*k, owlBaseY, -center.z*k);
        owl.traverse(function(o){
          if(o.isMesh){
            o.frustumCulled = false;
            if(o.material){
              o.material = o.material.clone();
              o.material.metalness = 0; o.material.metalnessMap = null;
              o.material.roughness = 0.95; o.material.roughnessMap = null;
              if(o.material.map && THREE.SRGBColorSpace)
                o.material.map.colorSpace = THREE.SRGBColorSpace;
            }
          }
        });
        scene.add(owl);
        mixer = new THREE.AnimationMixer(owl);
        gltf.animations.forEach(function(clip){ actions[clip.name] = mixer.clipAction(clip); });
        loaded = true;
        startClip("idle", true);
        /* 3D 就绪后换掉平面图 */
        wrap.innerHTML = "";
        wrap.appendChild(renderer.domElement);
        wrap.removeAttribute("aria-hidden");
      }, function(){ /* 解析失败保留平面图 */ });
    }
    wrap.addEventListener("click", function(){ fly(); if(window.soundTap) soundTap(); });
    inited = true;
    running = true; lastT = performance.now();
    rafId = requestAnimationFrame(frame);
    return true;
  }
  return { ensure:ensure, fly:fly,
    state:function(){ return { inited:inited, loaded:loaded, clip:curClip }; } };
})();

/* 旧调用名兼容 */
function ensureCatVideo(){ Cat3D.ensure(); }
function pauseCatVideo(){ Cat3D.pause(); }
function showCatAction(name, ms){
  if(name === "eat") Cat3D.play("eat");
  else if(name === "happy" || name === "pet") Cat3D.play("pet");
  else if(name === "play") Cat3D.play("play");
  else if(name === "wave") Cat3D.play("wave");
  else Cat3D.play("idle");
}

/* ---- 经验 / 升级 / 进化庆祝 ---- */
var pendingCelebrate = null;
function addExp(n){
  ensureDaily();
  var before = petProgress(), beforeStage = stageIndexOf(before.lv);
  var unlockedBefore = OUTFITS.filter(outfitUnlocked).map(function(o){ return o.id; });
  save.pet.exp += n;
  var after = petProgress(), afterStage = stageIndexOf(after.lv);
  var newUnlocks = OUTFITS.filter(function(o){
    return outfitUnlocked(o) && unlockedBefore.indexOf(o.id)<0;
  });
  persist();
  updateGameCatMini();
  if(afterStage > beforeStage || after.lv > before.lv || newUnlocks.length){
    if(!pendingCelebrate) pendingCelebrate = { fromStage:beforeStage, unlocks:[] };
    pendingCelebrate.toStage = afterStage;
    pendingCelebrate.lv = after.lv;
    pendingCelebrate.evolved = pendingCelebrate.evolved || afterStage > pendingCelebrate.fromStage;
    newUnlocks.forEach(function(o){
      if(pendingCelebrate.unlocks.indexOf(o.name)<0) pendingCelebrate.unlocks.push(o.name);
    });
  }
  return after;
}
function maybeCelebrate(){
  if(!pendingCelebrate) return;
  var c = pendingCelebrate; pendingCelebrate = null;
  var box = $("celebrateBox");
  var evolved = c.evolved;
  $("celebrateTitle").textContent = evolved ? "进化啦！" : "升级啦！";
  $("celebrateCats").innerHTML = evolved
    ? '<div class="old-cat">'+catSVG(c.fromStage, save.pet.outfit)+'</div><div class="arrow">›</div>'
      + '<div class="new-cat">'+currentCatSVG()+'</div>'
    : '<div class="new-cat">'+currentCatSVG()+'</div>';
  var txt = save.pet.name+" 升到 Lv."+c.lv+"，变成「"+PET_STAGES[c.toStage].name+"」啦！";
  if(c.unlocks.length) txt += " 新装扮解锁：" + c.unlocks.join("、") + "，去衣橱穿上看看吧！";
  $("celebrateText").textContent = txt;
  box.className = "celebrate show";
  starRain(40); soundGood();
  if(evolved) speak("哇，我长大啦，变成大星星啦！");
  else if(c.unlocks.length) speakParts(["我升级啦！谢谢你陪我长大！","新衣服解锁啦，快给我穿上看看！"]);
  else speak("我升级啦！谢谢你陪我长大！");
}
function closeCelebrate(){
  $("celebrateBox").className = "celebrate";
  if($("catView").style.display==="block") renderCat();
  if($("homeView").style.display!=="none") renderCatHome();
  if($("checkView").style.display==="block") renderCheck();
}

/* ---- 首页猫咪卡 / 做题页小猫 ---- */
function renderCatHome(){
  var box = $("catHomeCard"); if(!box) return;
  ensureDaily();
  var pr = petProgress(), st = PET_STAGES[stageIndexOf(pr.lv)];
  var checked = !!save.pet.checkins[todayStr()];
  box.innerHTML =
    '<button class="cat-home-main" id="catHomeMain" aria-label="去看星星人">'
    + '<span class="cat-avatar">'+currentCatSVG()+'</span>'
    + '<span class="cat-home-info">'
    + '<span class="cat-home-name">'+save.pet.name
    + '<span class="lv-badge">Lv.'+pr.lv+'</span>'
    + '<span class="stage-tag">'+st.name+'</span>'
    + (checked ? '<span class="check-badge">今日已打卡 ⭐</span>'
               : '<span class="check-badge no">今日还没打卡</span>')
    + '</span>'
    + '<span class="exp-bar" style="display:block"><i style="width:'+pr.pct+'%"></i></span>'
    + '<span class="cat-home-sub">再赚 '+pr.remain+' 经验升级 · 🐟 小鱼干 '+save.pet.fish+' 条 · 点我去看星星人</span>'
    + '</span></button>'
    + '<button class="cat-check-btn" id="catHomeCheck">⭐<br>打卡</button>';
  $("catHomeMain").addEventListener("click", function(){ soundTap(); showCat(); });
  $("catHomeCheck").addEventListener("click", function(){ soundTap(); showCheck(); });
}
function updateGameCatMini(){
  var box = $("gameCatMini"); if(!box) return;
  var pr = petProgress();
  box.innerHTML = '<span class="mini-avatar">'+currentCatSVG()+'</span>'
    + '<span class="mini-info"><span class="mini-label">'+save.pet.name+' Lv.'+pr.lv+' · 还差 '+pr.remain+' 经验</span>'
    + '<span class="exp-bar" style="display:block"><i style="width:'+pr.pct+'%"></i></span></span>';
}

/* ---- 页面切换 ---- */
function hideAllViews(){
  pauseCatVideo();
  if (window.Annot) window.Annot.autoClear();
  if ($("stageArea")) $("stageArea").classList.remove("split-done");
  $("homeView").style.display="none";
  $("gameView").style.display="none";
  $("catView").style.display="none";
  $("checkView").style.display="none";
}
function showCat(){
  stopVoice(); hideAllViews();
  $("catView").style.display="block";
  window.scrollTo(0,0);
  renderCat();
  ensureCatVideo();
  $("catBubble").textContent = "你来啦，我好想你呀！";
  showCatAction("wave", 1900);
  catHappy("happy");
  maybeCelebrate();
}
function showCheck(){
  stopVoice(); hideAllViews();
  $("checkView").style.display="block";
  window.scrollTo(0,0);
  renderCheck();
  maybeCelebrate();
}

/* ---- 猫咪页 ---- */
function catSay(line){
  $("catBubble").textContent = line;
  speak(line);
}
function spawnHearts(n){
  var stage = $("catStage");
  for(var i=0;i<(n||6);i++){
    var h = document.createElement("span");
    h.className = "heart-float"; h.textContent = "💗";
    h.style.left = (30 + Math.random()*34) + "%";
    h.style.top = (40 + Math.random()*18) + "%";
    h.style.animationDelay = (i*0.12) + "s";
    stage.appendChild(h);
    (function(el){ setTimeout(function(){ el.remove(); }, 2200); })(h);
  }
}
function catHappy(kind){
  if(kind==="happy" && Cat3D.state().action==="idle") Cat3D.play("happy");
}
function renderCat(){
  ensureDaily();
  var pr = petProgress(), stIdx = stageIndexOf(pr.lv), st = PET_STAGES[stIdx];
  /* 小屋主形象是星星人：成长阶段改体型/光泽，装扮叠加在原画上 */
  Cat3D.sync(stIdx, save.pet.outfit);
  var badge = $("catStageBadge");
  if(stIdx > 0){
    badge.className = "stage-badge show";
    badge.innerHTML = '<img src="./assets/img/img-05.webp'+CAT_ASSET_V+'" alt="">';
    badge.title = st.name;
  }else{
    badge.className = "stage-badge"; badge.innerHTML = "";
  }
  if($("catView").style.display === "block") ensureCatVideo();
  $("catNameLabel").textContent = save.pet.name;
  $("catLvBadge").textContent = "Lv."+pr.lv;
  $("catStageTag").textContent = st.name;
  $("catExpFill").style.width = pr.pct + "%";
  $("catExpText").textContent = "经验 "+pr.cur+" / "+pr.need+"（再赚 "+pr.remain+" 升级）";
  $("catFishText").textContent = "🐟 小鱼干 "+save.pet.fish+" 条";
  $("nameChips").innerHTML = PET_NAMES.map(function(n){
    return '<button class="name-chip'+(n===save.pet.name?" on":"")+'" data-name="'+n+'">'+n+'</button>';
  }).join("");
  Array.prototype.forEach.call(document.querySelectorAll("#nameChips .name-chip"), function(el){
    el.addEventListener("click", function(){
      save.pet.name = el.getAttribute("data-name"); persist(); soundTap();
      renderCat(); showCatAction("wave", 1500); catHappy("happy");
      catSay("你是我最好的朋友！");
    });
  });
  $("petBtnSub").textContent = save.pet.daily.pet>=5
    ? "今天摸够啦，明天再摸" : "+1 经验 · 今天还能摸 "+(5-save.pet.daily.pet)+" 次";
  $("ballBtnSub").textContent = save.pet.daily.ball>=3
    ? "今天玩够啦，明天再玩" : "+1 经验 · 今天还能玩 "+(3-save.pet.daily.ball)+" 次";
  $("growthRoute").innerHTML = PET_STAGES.map(function(sg, i){
    var cls = i===stIdx ? " now" : (pr.lv<sg.lv ? " locked" : "");
    return '<div class="growth-cell'+cls+'">'+catSVG(i, {}) 
      + '<div class="gname">'+sg.name+'</div><div class="glv">Lv.'+sg.lv
      + (i===stIdx ? " · 现在" : (pr.lv<sg.lv ? " 解锁" : " ✓"))+'</div></div>';
  }).join("");
  $("wardrobe").innerHTML = OUTFITS.map(function(o){
    var unlocked = outfitUnlocked(o);
    var wearing = save.pet.outfit[o.slot]===o.id;
    var preview = {}; preview[o.slot] = o.id;
    return '<button class="outfit-card'+(wearing?" wearing":"")+(unlocked?"":" locked")
      + '" data-outfit="'+o.id+'" aria-label="'+o.name+(unlocked?"":"，还没解锁")+'">'
      + (wearing ? '<span class="wear-tag">穿着 ✓</span>' : (unlocked ? "" : '<span class="lock-tag">🔒</span>'))
      + catSVG(stIdx, preview)
      + '<div class="oname">'+o.name+'</div>'
      + '<div class="ocond">'+(wearing ? "点一下脱下" : (unlocked ? "点一下穿上" : o.cond))+'</div></button>';
  }).join("");
  Array.prototype.forEach.call(document.querySelectorAll("#wardrobe .outfit-card"), function(el){
    el.addEventListener("click", function(){ toggleOutfit(el.getAttribute("data-outfit")); });
  });
  var checked = !!save.pet.checkins[todayStr()];
  $("catCheckBannerSub").textContent = checked
    ? "今天已经打过卡啦，连续 "+checkStreak()+" 天，明天继续！"
    : (save.pet.daily.games>=1 ? "已经完成一局啦，快去打卡 +5 经验！"
                               : "完成任意一局就能打卡，+5 经验");
}
function toggleOutfit(id){
  var o = outfitById(id); if(!o) return;
  if(!outfitUnlocked(o)){
    soundHint();
    catSay("这件衣服还没解锁，升级就能穿啦！");
    $("catBubble").textContent = "「"+o.name+"」还没解锁，" + o.cond + "哦！";
    return;
  }
  if(save.pet.outfit[o.slot]===id) save.pet.outfit[o.slot] = null;
  else save.pet.outfit[o.slot] = id;
  persist(); soundTap();
  renderCat(); showCatAction("happy", 1500); catHappy("rub"); spawnHearts(4);
  if(save.pet.outfit[o.slot]===id) catSay("穿上新衣服，我漂亮吗？");
}
function petCat(fromBtn){
  ensureDaily();
  var earned = false;
  if(save.pet.daily.pet < 5){
    save.pet.daily.pet++;
    addExp(1); persist();
    renderCat();
    earned = true;
  }
  /* 摸摸→开心蹦跳、闭眼冒爱心 */
  showCatAction("pet", 1900);
  catHappy(fromBtn ? "rub" : "happy"); spawnHearts(7);
  catSay(CAT_LINES_TAP[Math.floor(Math.random()*CAT_LINES_TAP.length)]);
  if(earned) maybeCelebrate();
}
/* 打招呼：歪头倾听姿态（不涨经验，纯互动） */
function waveCat(){
  showCatAction("wave", 1700);
  catHappy("happy"); spawnHearts(5);
  catSay("你好呀，今天也要加油哦！");
}
/* 点哪儿冒哪儿的小爪印 + 爱心 */
function pokeFx(clientX, clientY){
  var stage = $("catStage"); if(!stage) return;
  var r = stage.getBoundingClientRect();
  var paw = document.createElement("span");
  paw.className = "poke-paw"; paw.textContent = "⭐";
  paw.style.left = (clientX - r.left) + "px";
  paw.style.top = (clientY - r.top) + "px";
  stage.appendChild(paw);
  setTimeout(function(){ paw.remove(); }, 950);
}
function feedCat(){
  ensureDaily();
  if(save.pet.fish < 3){
    soundHint();
    showCatAction("wave", 1400); catHappy("rub");
    catSay("小鱼干不够啦，做题就能赚到哦！");
    return;
  }
  save.pet.fish -= 3;
  addExp(2); persist();
  renderCat();
  /* 小鱼干飞到嘴边，星星人张嘴咀嚼 */
  showCatAction("eat", 2000);
  catHappy("feed"); spawnHearts(5);
  catSay("小鱼干真好吃，谢谢你！");
  maybeCelebrate();
}
function playBall(){
  ensureDaily();
  var earned = false;
  if(save.pet.daily.ball < 3){
    save.pet.daily.ball++;
    addExp(1); persist();
    renderCat();
    earned = true;
  }
  /* 毛线球滚过来，星星人蹦跳着玩 */
  showCatAction("play", 2000);
  catHappy("pounce"); spawnHearts(5);
  catSay("毛线球最好玩啦！");
  if(earned) maybeCelebrate();
}

/* ---- 打卡页 ---- */
var MILESTONES = [
  { days:3, exp:5, label:"3 天\n+5 经验" },
  { days:7, exp:10, label:"7 天\n+10 经验 · 彩虹披风" },
  { days:14, exp:15, label:"14 天\n+15 经验" },
  { days:30, exp:30, label:"30 天\n+30 经验" }
];
function renderCheck(stampToday){
  ensureDaily();
  var streak = checkStreak();
  $("streakNum").textContent = streak + " 天";
  $("totalCheckNum").textContent = totalCheckins() + " 天";
  var d = save.pet.daily;
  var tasks = [
    { name:"完成任意一局游戏", done:d.games>=1, prog:d.games+" / 1 局" },
    { name:"答对 10 道题", done:d.correct>=10, prog:Math.min(d.correct,10)+" / 10 题" },
    { name:"玩一个逻辑大冒险游戏", done:d.logic>=1, prog:d.logic+" / 1 局" }
  ];
  $("todayTasks").innerHTML = tasks.map(function(t){
    return '<div class="task-item'+(t.done?" done":"")+'"><span class="tick">'
      + (t.done ? "✓" : "") + '</span>' + t.name
      + '<span class="tprog">'+t.prog+'</span></div>';
  }).join("");
  var checked = !!save.pet.checkins[todayStr()];
  var btn = $("doCheckBtn");
  if(checked){
    btn.disabled = true;
    btn.innerHTML = "⭐ 今天已经打过卡啦<small>连续 "+streak+" 天，明天再来盖星星印</small>";
  }else if(d.games>=1){
    btn.disabled = false;
    btn.innerHTML = "⭐ 今日打卡<small>+5 经验，盖一个小星星印</small>";
  }else{
    btn.disabled = true;
    btn.innerHTML = "⭐ 今日打卡<small>先完成任意一局游戏，就能打卡啦</small>";
  }
  var now = new Date(), y = now.getFullYear(), m = now.getMonth();
  var first = new Date(y, m, 1);
  var startBlank = (first.getDay()+6)%7;
  var daysInMonth = new Date(y, m+1, 0).getDate();
  var html = '<h3>'+y+' 年 '+(m+1)+' 月</h3><div class="cal-grid">';
  ["一","二","三","四","五","六","日"].forEach(function(w){
    html += '<div class="cal-head">周'+w+'</div>';
  });
  for(var i=0;i<startBlank;i++) html += '<div class="cal-cell empty"></div>';
  for(var day=1; day<=daysInMonth; day++){
    var ds = todayStr(new Date(y, m, day));
    var isToday = ds===todayStr(), isChecked = !!save.pet.checkins[ds];
    html += '<div class="cal-cell'+(isToday?" today":"")+(isChecked?" checked":"")
      + (isToday&&stampToday?" stamp":"")+'"><span>'+day+'</span>'
      + (isChecked ? '<span class="paw">⭐</span>' : "") + '</div>';
  }
  $("calendarBox").innerHTML = html + '</div>';
  $("milestoneRow").innerHTML = MILESTONES.map(function(ms){
    var got = save.pet.maxStreak>=ms.days || !!save.pet.milestones[ms.days];
    return '<div class="milestone'+(got?" got":"")+'">'
      + ms.label.replace("\n","<br>") + (got ? "<br>已达成 ✓" : "") + '</div>';
  }).join("");
}
function doCheckin(){
  ensureDaily();
  var t = todayStr();
  if(save.pet.checkins[t]) return false;
  if(save.pet.daily.games < 1) return false;
  save.pet.checkins[t] = true;
  var streak = checkStreak();
  if(streak > save.pet.maxStreak) save.pet.maxStreak = streak;
  var bonus = 0;
  MILESTONES.forEach(function(ms){
    if(streak>=ms.days && !save.pet.milestones[ms.days]){
      save.pet.milestones[ms.days] = true;
      bonus += ms.exp;
    }
  });
  persist();
  addExp(5 + bonus);
  renderCheck(true);
  starRain(30); soundGood();
  if(bonus>0) speakParts(["打卡成功！今天也进步了一点点！","连续打卡，你太厉害啦！"]);
  else speak("打卡成功！今天也进步了一点点！");
  maybeCelebrate();
  return true;
}

/* ---- 做题入账钩子 ---- */
function petOnCorrect(){
  ensureDaily();
  save.pet.daily.correct++;
  save.pet.fish += 1;
  if(session){ session.petExp = (session.petExp||0)+1; session.petFish = (session.petFish||0)+1; }
  addExp(1);
  persist();
}
function petOnFinish(){
  ensureDaily();
  if(session && !session.petFinished){
    session.petFinished = true;
    save.pet.daily.games++;
    var g = gameById(session.id);
    if(g && g.zone==="logic") save.pet.daily.logic++;
    session.petExp = (session.petExp||0)+3;
    addExp(3);
    persist();
  }
}

initPet();
$("catBackBtn").addEventListener("click", showHome);
$("checkBackBtn").addEventListener("click", showHome);
$("catCheckBtn").addEventListener("click", showCheck);
$("checkCatBtn").addEventListener("click", showCat);
$("catCheckBanner").addEventListener("click", showCheck);
/* 汤姆猫式点按分区：透明分区层置顶接住点按，装饰/配饰层全部 pointer-events:none。
   点头部=摸摸蹭头+爱心，点肚子=玩毛线扑跳，点脚边=挥爪打招呼。
   即使视频被 iOS 拦截没播，爪印+弹跳+爱心+气泡+语音也必有反馈。 */
/* 星星人互动：点按弹跳撒星星在 XingPet 模块内处理；这里接生命周期 */
document.addEventListener("visibilitychange", function(){
  if(document.hidden) Cat3D.pause();
  else if($("catView").style.display === "block") Cat3D.ensure();
});
window.addEventListener("pageshow", function(){
  if($("catView").style.display === "block") Cat3D.ensure();
});

/* 待机动作：呼吸、眨眼、偶尔歪头倾听（XingPet 引擎） */

$("petBtn").addEventListener("click", function(){ petCat(true); });
$("feedBtn").addEventListener("click", feedCat);
$("ballBtn").addEventListener("click", playBall);
$("doCheckBtn").addEventListener("click", doCheckin);
$("celebrateBtn").addEventListener("click", closeCelebrate);

window.XiaoJiuTest={buildQuestions:buildQuestions,buildCoutenRounds:buildCoutenRounds,mathBankFor:mathBankFor,bankDraw:bankDraw,wholeVoiceSrc:wholeVoiceSrc,voiceUnitsFor:voiceUnitsFor,voiceWholeCount:(typeof VOICE_WHOLE==="undefined"?0:Object.keys(VOICE_WHOLE).length),tokenizeVoice:tokenizeVoice,voiceCounts:[Object.keys(VOICE_MAP).length,Object.keys(VOICE_SEGMENTS).length],voiceMap:VOICE_MAP,voiceSegments:VOICE_SEGMENTS,pet:{progress:petProgress,addExp:addExp,doCheckin:doCheckin,showCat:showCat,showCheck:showCheck,catSVG:catSVG,save:function(){return save;},persist:persist,renderCat:renderCat,renderCheck:renderCheck,toggleOutfit:toggleOutfit,feedCat:feedCat,petCat:petCat,playBall:playBall,showCatAction:showCatAction,waveCat:waveCat,ensureCatVideo:ensureCatVideo,cat3d:Cat3D,xingPet:XingPet,owl3d:Owl3D}};
pauseCatVideo();
renderHome();
Owl3D.ensure();
