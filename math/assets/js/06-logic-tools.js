/* ============================================================
   06-logic-tools.js —— 逻辑大冒险图示工具（天平/排队/图形）
   普通 script、全局作用域，按 index.html 里顺序加载，勿调序。
   Chromium 66 红线见 README-WORKBUDDY.md。
   ============================================================ */
/* ================= 逻辑大冒险图示小工具 ================= */
function personSVG(shirt){
  return '<svg viewBox="0 0 50 70" aria-hidden="true">'
    +'<circle cx="25" cy="13" r="11" fill="#ffd8a8"/>'
    +'<path d="M14 12 a11 11 0 0 1 22 0 l0 -3 a11 8 0 0 0 -22 0 Z" fill="#6b4a2b"/>'
    +'<rect x="11" y="27" width="28" height="30" rx="11" fill="'+shirt+'"/>'
    +'<rect x="15" y="54" width="8" height="14" rx="3.5" fill="#4a6484"/>'
    +'<rect x="27" y="54" width="8" height="14" rx="3.5" fill="#4a6484"/></svg>';
}
function queueHTML(people){
  return '<div class="queue-row'+(people.length>7?" compact":"")+'">' + people.map(function(p){
    return '<div class="queue-person'+(p.me?" me":"")+'">'+personSVG(p.shirt)
      +'<div class="pname">'+(p.name||"")+'</div></div>';
  }).join("") + '</div>';
}
function fishHTML(dir){
  /* 🐟 本身朝左，向右游时水平翻转 */
  return '<span class="fish'+(dir==="right"?" flip":"")+'" aria-hidden="true">🐟</span>';
}
function polySVG(sides, color){
  var pts = [], i, a;
  for(i=0;i<sides;i++){
    a = -Math.PI/2 + i/sides*Math.PI*2;
    pts.push((30+Math.cos(a)*25).toFixed(1)+","+(30+Math.sin(a)*25).toFixed(1));
  }
  return '<svg viewBox="0 0 60 60" aria-hidden="true"><polygon points="'+pts.join(" ")
    +'" fill="'+color+'" stroke="'+color+'" stroke-width="5" stroke-linejoin="round"/></svg>';
}
/* 天平一体图：支柱+底座、横梁、V 形吊绳、浅口称盘，物品坐在盘里。
   items 为物品数组（emoji，或 "橡皮" 画成橡皮块），数量多时在盘里堆起来。 */
function balancePanSVG(cx, items){
  var spots = {
    1: [{dx:0, y:212, fs:68}],
    2: [{dx:-37, y:210, fs:58}, {dx:37, y:210, fs:58}],
    3: [{dx:-34, y:212, fs:54}, {dx:34, y:212, fs:54}, {dx:0, y:170, fs:54}],
    4: [{dx:-33, y:210, fs:52}, {dx:33, y:210, fs:52},
        {dx:-33, y:168, fs:52}, {dx:33, y:168, fs:52}]
  }[items.length] || [{dx:0, y:212, fs:68}];
  var s = '<line x1="'+cx+'" y1="72" x2="'+(cx-80)+'" y2="188" stroke="#8a6d4f" stroke-width="4" stroke-linecap="round"/>'
    + '<line x1="'+cx+'" y1="72" x2="'+(cx+80)+'" y2="188" stroke="#8a6d4f" stroke-width="4" stroke-linecap="round"/>'
    + '<circle cx="'+cx+'" cy="74" r="6" fill="none" stroke="#8a5a33" stroke-width="4"/>'
    + '<path d="M'+(cx-92)+',188 Q'+cx+',254 '+(cx+92)+',188 Q'+cx+',216 '+(cx-92)+',188 Z"'
    + ' fill="url(#balGold)" stroke="#c47f17" stroke-width="3" stroke-linejoin="round"/>'
    + '<path d="M'+(cx-92)+',188 Q'+cx+',216 '+(cx+92)+',188" fill="none" stroke="#ffe3a3" stroke-width="4" opacity=".85"/>'
    + '<ellipse cx="'+cx+'" cy="207" rx="52" ry="8" fill="rgba(122,72,0,.20)"/>';
  items.forEach(function(item, i){
    var p = spots[i];
    if(item === "橡皮"){
      s += '<g transform="translate('+(cx+p.dx)+',0)">'
        + '<rect x="-48" y="160" width="96" height="48" rx="12" fill="#8ecae6"/>'
        + '<path d="M-48,184 L-48,172 Q-48,160 -36,160 L36,160 Q48,160 48,172 L48,184 Z" fill="#ffc8dd"/>'
        + '<rect x="-48" y="160" width="96" height="48" rx="12" fill="none" stroke="#e75480" stroke-width="3"/>'
        + '<text x="0" y="194" text-anchor="middle" font-size="22" font-weight="900" fill="#7a1f3d">橡皮</text></g>';
    } else {
      s += '<text x="'+(cx+p.dx)+'" y="'+p.y+'" text-anchor="middle" font-size="'+p.fs+'">'+item+'</text>';
    }
  });
  return s;
}
function balanceHTML(leftItems, rightItems, eqHTML){
  var svg = '<svg class="balance-svg" viewBox="0 0 560 308" role="img" aria-label="天平两边一样重">'
    + '<defs>'
    + '<linearGradient id="balWood" x1="0" y1="0" x2="0" y2="1">'
    + '<stop offset="0" stop-color="#c69a6d"/><stop offset="1" stop-color="#a67c52"/></linearGradient>'
    + '<linearGradient id="balGold" x1="0" y1="0" x2="0" y2="1">'
    + '<stop offset="0" stop-color="#ffd97a"/><stop offset="1" stop-color="#f0a832"/></linearGradient>'
    + '</defs>'
    + '<ellipse cx="280" cy="298" rx="160" ry="9" fill="rgba(23,58,99,.10)"/>'
    + '<rect x="270" y="63" width="20" height="187" fill="#a67c52"/>'
    + '<rect x="258" y="148" width="44" height="12" rx="6" fill="#8a5a33"/>'
    + '<rect x="232" y="242" width="96" height="14" rx="7" fill="#a67c52"/>'
    + '<path d="M214,294 L346,294 L320,250 L240,250 Z" fill="#8a5a33"/>'
    + '<g class="balance-sway">'
    + '<rect x="62" y="57" width="436" height="13" rx="6.5" fill="url(#balWood)"/>'
    + '<circle cx="62" cy="63.5" r="10" fill="#8a5a33"/>'
    + '<circle cx="498" cy="63.5" r="10" fill="#8a5a33"/>'
    + balancePanSVG(104, leftItems)
    + balancePanSVG(456, rightItems)
    + '<circle cx="280" cy="63.5" r="12" fill="#f2c14e" stroke="#b08968" stroke-width="4"/>'
    + '<circle cx="280" cy="63.5" r="4" fill="#8a5a33"/>'
    + '</g>'
    + '<line x1="280" y1="44" x2="280" y2="54" stroke="#25a24b" stroke-width="5" stroke-linecap="round"/>'
    + '<rect x="220" y="6" width="120" height="38" rx="19" fill="#25a24b"/>'
    + '<text x="280" y="32" text-anchor="middle" font-size="20" font-weight="900" fill="#ffffff">= 一样重</text>'
    + '</svg>';
  return '<div class="balance-wrap">'+svg
    + '<div class="balance-eq">'+eqHTML+'</div></div>';
}
function numChoiceOptions(values){
  return values.map(function(v){ return {value:v, label:v, aria:"选 "+v}; });
}
function textChoiceOptions(values){
  return values.map(function(v){
    return {value:v, label:'<span style="font-size:25px">'+v+'</span>', aria:"选"+v};
  });
}

