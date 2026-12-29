/* ============================================================
   04-home-framework.js —— 首页渲染 + 通用游戏框架（计分/贴纸/结算）
   普通 script、全局作用域，按 index.html 里顺序加载，勿调序。
   Chromium 66 红线见 README-WORKBUDDY.md。
   ============================================================ */
/* ================= 首页渲染 ================= */
function renderHome(){
  $("starTotal").textContent = save.stars;
  renderCatHome();
  var cp = save.correct.couten || 0;
  $("taskSub").textContent = "凑十法闯关 · 拖圆凑成十 · 6 道题 · 累计答对 "+cp+" 题";
  function cardHTML(g){
    var done = Math.min(save.correct[g.id]||0, 50);
    var pct = Math.round(done/50*100);
    var label = done>=50 ? '<span class="done-tag">累计答对 50/50 ✓</span>' : "<span>累计答对 "+done+"/50</span>";
    return '<button class="card" data-game="'+g.id+'" style="--c:'+g.color+';--bg:'+g.bg+'" aria-label="玩'+g.name+'">'
      +'<span class="icon">'+g.icon+'</span>'
      +'<h3>'+g.name+'</h3><div class="unit">'+g.unit+'</div>'
      +'<div class="desc">'+g.desc+'</div>'
      +'<div class="progress-row">'+label+'<span class="pct">'+pct+'%</span></div>'
      +'<div class="bar"><i style="width:'+pct+'%"></i></div></button>';
  }
  $("gameGrid").innerHTML = GAMES.filter(function(g){ return g.zone!=="logic"; }).map(cardHTML).join("");
  $("logicGrid").innerHTML = GAMES.filter(function(g){ return g.zone==="logic"; }).map(cardHTML).join("");
  Array.prototype.forEach.call(document.querySelectorAll("[data-game]"), function(el){
    el.addEventListener("click", function(){ openGame(el.getAttribute("data-game")); });
  });
  $("stickerBook").innerHTML = GAMES.map(function(g){
    var got = !!save.stickers[g.id];
    return '<div class="sticker'+(got?" got":"")+'">'
      + shapeSVG(g.stickerShape, got ? g.stickerColor : "#cfdce9")
      + '<div class="sname">'+(got ? g.sticker : "还没解锁")+'</div></div>';
  }).join("");
}
$("taskBtn").addEventListener("click", function(){ openGame("couten"); });

/* ================= 通用游戏框架 ================= */
var session = null;
function showHome(){
  stopVoice();
  hideAllViews();
  $("homeView").style.display="block";
  renderHome();
  window.scrollTo(0,0);
  maybeCelebrate();
}
$("backBtn").addEventListener("click", showHome);
$("listenBtn").addEventListener("click", function(){ replaySpeak(); });
$("soundBtn").addEventListener("click", function(){
  soundOn = !soundOn;
  $("soundBtn").textContent = soundOn ? "声音开" : "声音关";
  if(!soundOn){ stopVoice(); }
  else replaySpeak();
});
function setPrompt(text, speakText){
  /* v3.11.5：题面汉字上方加拼音（span.py 的 data-py 由 CSS ::before 画出，textContent 仍是纯文字） */
  $("promptText").innerHTML = (typeof rubifyText === "function") ? rubifyText(text) : String(text).replace(/</g,"&lt;");
  speak(speakText || text);
}
function hideFeedback(){
  $("feedback").className="feedback"; $("feedback").innerHTML="";
  $("nextBtn").className="next-btn";
  var side=$("tvGameSide"); if(side) side.classList.remove("fb-on");
}
function showFeedback(html, kind){
  var f=$("feedback"); f.innerHTML=html; f.className="feedback show "+kind;
  var side=$("tvGameSide"); if(side) side.classList.add("fb-on");
}
function showNext(label, fn){
  var b=$("nextBtn"); b.textContent=label; b.className="next-btn show";
  b.onclick=function(){ soundTap(); fn(); };
}
function addStars(n){ save.stars += n; persist(); }
/* 累计答对 +1（每题只记一次）；累计 ≥10 解锁贴纸，已解锁不回收 */
function recordCorrect(id){
  save.correct[id] = (save.correct[id]||0) + 1;
  petOnCorrect();
  if(save.correct[id] >= 10) save.stickers[id] = true;
  persist();
}
function setProgress(id, value){
  if(value > (save.progress[id]||0)){ save.progress[id]=value; persist(); }
}
function starRain(n){
  var colors=["#ffb703","#ff6b9d","#3d8bfd","#43c465","#9b5de5"];
  for(var i=0;i<(n||26);i++){
    var s=document.createElement("div");
    s.className="rain-star";
    var size=18+Math.random()*26;
    s.style.left=(Math.random()*96)+"vw";
    s.style.width=size+"px"; s.style.height=size+"px";
    s.style.animationDuration=(1.8+Math.random()*1.6)+"s";
    s.style.animationDelay=(Math.random()*0.7)+"s";
    s.innerHTML=starSVG(colors[i%colors.length]);
    document.body.appendChild(s);
    (function(el){ setTimeout(function(){ el.remove(); },4200); })(s);
  }
}
var PRAISES=["真棒！","太厉害了！","答对啦，你真聪明！","好样的！","就是这样，继续加油！"];
function praise(){ return PRAISES[Math.floor(Math.random()*PRAISES.length)]; }

function openGame(id){
  hideAllViews();
  $("gameView").style.display="block";
  window.scrollTo(0,0);
  preloadVoices();
  var g=gameById(id);
  $("gameTitle").textContent=g.name;
  session={ id:id, round:0, firstTry:0, earned:0, wrongThis:false, petExp:0, petFish:0, petFinished:false };
  updateGameCatMini();
  if(id==="couten"){ startCouten(); }
  else{
    $("stagePills").innerHTML="";
    /* v3.12.0：从固定题库按题位抽题（每局 6 或 8 题，题量与难度顺序同以前），整句语音 100% 命中 */
    session.questions = bankDraw(id);
    renderQuestion();
  }
}
function renderDots(total, current){
  var html="";
  for(var i=0;i<total;i++){
    html+='<i class="'+(i<current?"done":(i===current?"now":""))+'"></i>';
  }
  $("roundDots").innerHTML=html;
}
function finishGame(extraText){
  petOnFinish();
  if (window.Annot) window.Annot.autoClear();
  var g=gameById(session.id);
  var gotSticker = !!save.stickers[session.id];
  var correctTotal = save.correct[session.id]||0;
  var pr = petProgress();
  var checked = !!save.pet.checkins[todayStr()];
  $("stagePills").innerHTML=""; $("roundDots").innerHTML="";
  hideFeedback();
  setPrompt("闯关成功！", "闯关成功！小九真棒！");
  $("stageArea").innerHTML =
    '<div class="finish">'
    + '<div class="trophy">'+starSVG("#ffb703","#e08a00")+'</div>'
    + '<h3>闯关成功！</h3>'
    + '<p>'+(extraText||"")+'这一局得到 <b>'+session.earned+' 颗星星</b>，累计 '+save.stars+' 颗。</p>'
    + '<div class="finish-pet"><div class="fp-title">⭐ '+save.pet.name+' 宠物经验 +'+session.petExp+' · 小鱼干 +'+session.petFish+'</div>'
    + '<div class="exp-bar"><i id="finishExpFill" style="width:0%"></i></div>'
    + '<div class="fp-sub">Lv.'+pr.lv+' '+PET_STAGES[stageIndexOf(pr.lv)].name+' · 再赚 '+pr.remain+' 经验升级 · 🐟 小鱼干 '+save.pet.fish+' 条</div></div>'
    + '<div class="sticker-get">'+shapeSVG(g.stickerShape,g.stickerColor)
    + (gotSticker ? "贴纸：" + g.sticker
                  : "累计答对 "+correctTotal+"/10，再答对 "+(10-correctTotal)+" 题解锁贴纸") + '</div>'
    + '<div class="finish-btns">'
    + (checked ? "" : '<button class="btn-green" id="finishCheckBtn">⭐ 今日打卡 +5 经验</button>')
    + '<button class="btn-green" id="finishCatBtn">去看星星人</button>'
    + '<button class="btn-plain" id="againBtn">再玩一次</button>'
    + '<button class="btn-plain" id="homeBtn">回乐园</button>'
    + '</div></div>';
  starRain(34); soundGood();
  setTimeout(function(){ var f=$("finishExpFill"); if(f) f.style.width=pr.pct+"%"; }, 80);
  $("againBtn").addEventListener("click", function(){ openGame(session.id); });
  $("homeBtn").addEventListener("click", showHome);
  $("finishCatBtn").addEventListener("click", showCat);
  var fc = $("finishCheckBtn");
  if(fc) fc.addEventListener("click", showCheck);
  setTimeout(maybeCelebrate, 1100);
}

