/* ============================================================
   10-tv-remote.js —— 电视层：左上角固定「返回 / 主页 / 英语乐园」按钮、
   底部大字字幕条、星星人视频点按播放/暂停（不自动播放）。
   v3.9.0：新增「英语乐园」按钮，一键回到小九英语启蒙首页（../index.html）。
   ============================================================ */
(function(){
  var nav=document.createElement('div');nav.id='tvNav';
  nav.innerHTML='<button type="button" id="tvBack">\u2190 \u8fd4\u56de</button><button type="button" id="tvHome">\u2302 \u4e3b\u9875</button><button type="button" id="tvExit">\u82f1\u8bed\u4e50\u56ed \u2192</button>';
  document.body.appendChild(nav);
  var sub=document.createElement('div');sub.id='tvSubtitle';document.body.appendChild(sub);
  function goHome(){
    if(typeof showHome==='function'){ showHome(); }
    window.scrollTo(0,0);
  }
  document.getElementById('tvHome').addEventListener('click',goHome);
  document.getElementById('tvBack').addEventListener('click',goHome);
  document.getElementById('tvExit').addEventListener('click',function(){
    try{ if(typeof stopVoice==='function') stopVoice(); }catch(e){}
    location.href='../index.html';
  });
  // 字幕条：监听朗读文本变量 lastSpeak，底部大字显示当前讲解句
  var lastShown='';
  setInterval(function(){
    try{
      if(typeof lastSpeak!=='undefined'&&lastSpeak&&lastSpeak!==lastShown){
        lastShown=lastSpeak;sub.textContent=lastSpeak;sub.style.display='block';
        clearTimeout(sub._t);sub._t=setTimeout(function(){sub.style.display='none';},6000);
      }
    }catch(e){}
  },400);
  // 视频点按播放/暂停（不自动播放）
  document.addEventListener('click',function(e){
    var v=document.getElementById('xingVideo');
    if(v&&e.target===v){ if(v.paused){v.play();}else{v.pause();} }
  },true);
})();
