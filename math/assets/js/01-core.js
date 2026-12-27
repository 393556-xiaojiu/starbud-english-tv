/* ============================================================
   01-core.js —— 基础工具 + 本机存档（localStorage）
   普通 script、全局作用域，按 index.html 里顺序加载，勿调序。
   Chromium 66 红线见 README-WORKBUDDY.md。
   ============================================================ */
"use strict";
/* ================= 基础工具 ================= */
var $ = function(id){ return document.getElementById(id); };
function shuffle(a){ a=a.slice(); for(var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=a[i];a[i]=a[j];a[j]=t; } return a; }
function pickOptions(answer, pool, n){
  var opts=[answer];
  shuffle(pool).forEach(function(v){ if(opts.length<(n||4) && opts.indexOf(v)<0) opts.push(v); });
  return shuffle(opts);
}
function numOptions(answer, n){
  var pool=[];
  [answer-2,answer-1,answer+1,answer+2,answer+3,answer-3].forEach(function(v){ if(v>=0) pool.push(v); });
  return pickOptions(answer, pool, n||4);
}

/* ================= 存档（本机浏览器） ================= */
var SAVE_KEY = "xiaojiu-math-v1";
var save = { stars:0, progress:{}, stickers:{} };
try{
  var raw = localStorage.getItem(SAVE_KEY);
  if(raw){ var parsed = JSON.parse(raw); if(parsed && typeof parsed==="object") save = parsed; }
}catch(e){}
if(!save.progress) save.progress = {};
if(!save.stickers) save.stickers = {};
/* 累计答对迁移：旧版进度（完成题数）折算为累计答对，星星总数不清零 */
if(!save.correct || typeof save.correct!=="object"){
  save.correct = {};
  for(var _gid in save.progress){
    if(Object.prototype.hasOwnProperty.call(save.progress,_gid))
      save.correct[_gid] = save.progress[_gid]||0;
  }
}
if(typeof save.stars!=="number") save.stars = 0;
function persist(){ try{ localStorage.setItem(SAVE_KEY, JSON.stringify(save)); }catch(e){} }

