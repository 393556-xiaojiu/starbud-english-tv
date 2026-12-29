/* ============================================================
   05-game-couten.js —— 凑十小工匠（拖圆凑十）
   普通 script、全局作用域，按 index.html 里顺序加载，勿调序。
   Chromium 66 红线见 README-WORKBUDDY.md。
   ============================================================ */
/* ================= 凑十法闯关（三段式） ================= */
function tenFrameHTML(blueCount, pinkCount, theme){
  var html='<div class="tenframe" aria-label="十格框">';
  for(var i=0;i<10;i++){
    if(i<blueCount) html+='<div class="cell"><div class="ball blue"></div></div>';
    else if(i<blueCount+(pinkCount||0)){
      var pop = i===blueCount+pinkCount-1 ? " pop-in" : "";
      html += theme && theme.emoji
        ? '<div class="cell"><span class="emoji-cell'+pop+'" aria-hidden="true">'+theme.emoji+'</span></div>'
        : '<div class="cell"><div class="ball pink'+pop+'"></div></div>';
    }
    else html+='<div class="cell empty" role="button" aria-label="十格框空位"></div>';
  }
  return html+'</div>';
}
function sideBallsHTML(count, theme){
  var html='<div class="side-balls">';
  for(var i=0;i<count;i++){
    var inner = theme && theme.emoji
      ? '<span class="emoji-ball" aria-hidden="true">'+theme.emoji+'</span>'
      : '<span class="ball pink" style="display:block"></span>';
    html+='<button class="side-ball" data-ball="'+i+'" aria-label="第'+(i+1)+'个'+(theme?theme.name:"圆")+'，按住拖进十格框"><span class="tag"></span>'+inner+'</button>';
  }
  return html+'</div>';
}
function setStagePills(stage){
  var names=["看一看","动动手","练一练"];
  $("stagePills").innerHTML = names.map(function(n,i){
    var cls = i<stage ? "done" : (i===stage ? "now" : "");
    return '<span class="pill '+cls+'">'+(i+1)+". "+n+'</span>';
  }).join("");
}
function disableOpts(scope){
  Array.prototype.forEach.call(document.querySelectorAll(scope+" .opt"), function(b){ b.disabled=true; });
}
/* 凑十法：一题一场景，拖圆凑满十格 → 同屏出现分解式 → 选答案，共 4 题 */
function startCouten(){
  /* v3.12.0：从凑十法固定题库（≥50 道）按题位抽 6 道；整句语音 100% 命中 */
  session.rounds = bankDraw("couten");
  session.round = 0;
  session.firstTry = 0;
  coutenRound();
}
function coutenRound(){
  hideFeedback();
  if (window.Annot) window.Annot.autoClear();
  $("stagePills").innerHTML = '<span class="pill now">拖一拖 · 凑成十</span>';
  renderDots(session.rounds.length, session.round);
  var r = session.rounds[session.round];
  var a = r.a, b = r.b, need = 10 - a, rem = b - need, answer = a + b;
  var theme = r.theme || COUTEN_THEMES[0];
  var filled = 0, wrong = false, dragDone = false, selected = null;

  setPrompt("第 "+(session.round+1)+" 题："+a+" 加 "+b+" 等于几？",
    a+"加"+b+"等于几");

  /* v3.11.5：题面只留算式，操作说明放到十格框上方；凑十过程拆成 1→2→3 三步小卡片，
     不再显示“9 + 5 = 10 + 4 = ?”这种看不懂的连等式 */
  $("stageArea").classList.remove("couten-done");
  $("stageArea").classList.remove("couten-solved");
  $("stageArea").innerHTML =
    '<div class="equation eq-main" id="coutenEq">'+a+' + '+b+' = <span class="blank">?</span></div>'
    + '<div class="couten-task" id="coutenTask">把 '+theme.name+' 拖进十格框，先凑满 10（还差 '+need+' 个）</div>'
    + '<div class="couten-row"><div id="frameWrap">'+tenFrameHTML(a,0,theme)+'</div>'
    + '<div class="plus-sign">+</div>'+sideBallsHTML(b,theme)+'</div>'
    + '<div class="drag-hint" id="coutenHint">按住'+theme.name+'，拖到十格框的空位上松手</div>'
    + '<div class="decomp" id="coutenDecomp"></div>'
    + '<div class="answer-hidden" id="coutenOptions"></div>';

  function stepsHTML(solved){
    return '<div class="eq-steps">'
      + '<div class="eq-step ok"><span class="eq-no">1</span><span class="eq-text">'+a+' + '+need+' = 10</span><span class="eq-tag">先凑成十</span></div>'
      + '<div class="eq-step ok"><span class="eq-no">2</span><span class="eq-text">'+b+' 分成 '+need+' 和 '+rem+'</span><span class="eq-tag">拆开 '+b+'</span></div>'
      + '<div class="eq-step '+(solved?'ok':'ask')+'" id="coutenStep3"><span class="eq-no">3</span><span class="eq-text">10 + '+rem+' = '
      + (solved?'<span class="hl">'+answer+'</span>':'<span class="blank">?</span>')+'</span><span class="eq-tag">'+(solved?'算对啦':'再算一算')+'</span></div>'
      + '</div>';
  }

  function emptyCells(){
    return Array.prototype.slice.call(document.querySelectorAll("#frameWrap .cell.empty"));
  }
  function bindEmptyCells(){
    emptyCells().forEach(function(cell){
      cell.addEventListener("click", function(){
        if(selected && !dragDone) placeBall(selected);
      });
    });
  }
  function clearSelected(){
    Array.prototype.forEach.call(document.querySelectorAll("[data-ball].selected"), function(el){
      el.classList.remove("selected");
    });
    selected = null;
  }
  function placeBall(el){
    if(dragDone || filled >= need || el.classList.contains("gone")) return false;
    el.classList.add("gone");
    clearSelected();
    filled++;
    $("frameWrap").innerHTML = tenFrameHTML(a, filled, theme);
    bindEmptyCells();
    soundTap();
    if(filled < need){
      speak(String(a + filled));
      $("coutenHint").textContent = "数到 "+(a+filled)+" 了，再拖 "+(need-filled)+" 个就凑满 10";
    }else{
      completeDrag();
    }
    return true;
  }
  function completeDrag(){
    dragDone = true;
    /* 凑满十后进入“看分解”阶段：加紧凑样式，把十格框、三步卡片和选项排在同一屏（1080 不滚动） */
    $("stageArea").classList.add("couten-done");
    Array.prototype.forEach.call(document.querySelectorAll("[data-ball]:not(.gone)"), function(el){
      el.classList.add("circled");
    });
    $("coutenHint").textContent = "凑成 10 啦！圈起来的是剩下的 "+rem+" 个";
    $("coutenTask").textContent = "先凑成十，再把剩下的 "+rem+" 个加上去";
    var decomp = $("coutenDecomp");
    decomp.innerHTML = stepsHTML(false);
    decomp.className = "decomp show";
    var opts = numOptions(answer, 3);
    var box = $("coutenOptions");
    box.className = "answer-show";
    box.innerHTML = '<div class="options three" style="max-width:640px;margin-left:auto;margin-right:auto">'
      + opts.map(function(v){ return '<button class="opt" data-val="'+v+'">'+v+'</button>'; }).join("")
      + '</div>';
    Array.prototype.forEach.call(box.querySelectorAll(".opt"), function(btn){
      btn.addEventListener("click", function(){ chooseAnswer(btn); });
    });
    /* v3.9.3：答案选项出现后，若在屏幕下方看不见就轻轻滚上来（电视 1080 高度下刚好露出） */
    try{ box.scrollIntoView({ block: "nearest" }); }catch(e){ try{ box.scrollIntoView(false); }catch(e2){} }
    soundGood();
    speak("凑成十，"+b+"分成"+need+"和"+rem+"，10加"+rem+"等于几");
  }
  function chooseAnswer(btn){
    var v = +btn.getAttribute("data-val");
    if(v === answer){
      btn.classList.add("right");
      $("stageArea").classList.add("couten-solved");
      disableOpts("#coutenOptions");
      recordCorrect("couten");
      if(!wrong){ session.firstTry++; session.earned += 1; addStars(1); }
      setProgress("couten", session.round + 1);
      $("coutenEq").innerHTML = a+' + '+b+' = <span class="hl">'+answer+'</span>';
      var decomp2 = $("coutenDecomp");
      if(decomp2){ decomp2.innerHTML = stepsHTML(true); }
      var p = praise();
      showFeedback(p+" "+a+" 加 "+b+" 等于 "+answer+"。","good");
      speak(p+a+"加"+b+"等于"+answer+"。");
      soundGood(); starRain(14);
      var last = session.round >= session.rounds.length - 1;
      showNext(last ? "完成闯关 ›" : "下一题 ›", function(){
        session.round++;
        if(session.round >= session.rounds.length){
          setProgress("couten", session.rounds.length);
          finishGame("一次答对 "+session.firstTry+" / "+session.rounds.length+" 题，你已经会用凑十法啦！");
        }else coutenRound();
      });
    }else{
      wrong = true;
      btn.classList.add("wrong"); btn.disabled = true; soundHint();
      showFeedback("再想一想：先凑成 10，再算 10 + "+rem+" 等于几？","hint");
      speak("没关系，再想一想。想一想，10加"+rem+"等于几");
    }
  }

  bindEmptyCells();
  Array.prototype.forEach.call(document.querySelectorAll("[data-ball]"), function(el){
    makeDraggable(el, {
      tolerance: 46,
      canDrag: function(){ return !dragDone && !el.classList.contains("gone"); },
      targets: function(){ return emptyCells(); },
      onDrop: function(target, ball){ return placeBall(ball); },
      onReject: function(){
        if(!dragDone) $("coutenHint").textContent = "差一点点！把"+theme.name+"拖到十格框的空位上，再松手";
      },
      onTap: function(ball){
        if(dragDone) return;
        if(selected === ball){ clearSelected(); return; }
        clearSelected();
        selected = ball;
        ball.classList.add("selected");
        $("coutenHint").textContent = "选好啦，再点一下十格框的空位，它就跳进去";
        soundTap();
      }
    });
  });
}
