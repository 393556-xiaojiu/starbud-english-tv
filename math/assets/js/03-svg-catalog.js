/* ============================================================
   03-svg-catalog.js —— SVG 图形 + 12 个游戏目录（加关卡先在这里登记）
   普通 script、全局作用域，按 index.html 里顺序加载，勿调序。
   Chromium 66 红线见 README-WORKBUDDY.md。
   ============================================================ */
/* ================= SVG 图形 ================= */
function starSVG(color, stroke){
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="'+color+'" stroke="'+(stroke||color)+'" stroke-width="1.1" stroke-linejoin="round" d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z"/></svg>';
}
function shapeSVG(kind, color){
  if(kind==="circle") return '<svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="24" fill="'+color+'"/></svg>';
  if(kind==="square") return '<svg viewBox="0 0 60 60"><rect x="8" y="8" width="44" height="44" rx="6" fill="'+color+'"/></svg>';
  if(kind==="triangle") return '<svg viewBox="0 0 60 60"><path d="M30 7 L55 51 L5 51 Z" fill="'+color+'" stroke="'+color+'" stroke-width="6" stroke-linejoin="round"/></svg>';
  if(kind==="star") return '<svg viewBox="0 0 24 24"><path fill="'+color+'" d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z"/></svg>';
  if(kind==="heart") return '<svg viewBox="0 0 60 60"><path fill="'+color+'" d="M30 52C10 36 6 24 13 15c6-8 17-6 17 3 0-9 11-11 17-3 7 9 3 21-17 37z"/></svg>';
  return "";
}
/* 立体图形 */
function solidSVG(kind, c1, c2, c3){
  if(kind==="cube") return '<svg viewBox="0 0 200 180" role="img" aria-label="正方体">'
    +'<polygon points="100,18 168,56 100,94 32,56" fill="'+c1+'"/>'
    +'<polygon points="32,56 100,94 100,164 32,126" fill="'+c2+'"/>'
    +'<polygon points="168,56 100,94 100,164 168,126" fill="'+c3+'"/></svg>';
  if(kind==="cuboid") return '<svg viewBox="0 0 240 170" role="img" aria-label="长方体">'
    +'<polygon points="70,20 205,20 165,58 30,58" fill="'+c1+'"/>'
    +'<polygon points="30,58 165,58 165,140 30,140" fill="'+c2+'"/>'
    +'<polygon points="205,20 165,58 165,140 205,102" fill="'+c3+'"/></svg>';
  if(kind==="cylinder") return '<svg viewBox="0 0 200 190" role="img" aria-label="圆柱">'
    +'<path d="M35 42 L35 142 A65 24 0 0 0 165 142 L165 42 Z" fill="'+c2+'"/>'
    +'<ellipse cx="100" cy="42" rx="65" ry="24" fill="'+c1+'"/>'
    +'<path d="M35 142 A65 24 0 0 0 165 142" fill="none" stroke="'+c3+'" stroke-width="4"/></svg>';
  /* sphere */
  return '<svg viewBox="0 0 200 190" role="img" aria-label="球">'
    +'<circle cx="100" cy="95" r="78" fill="'+c2+'"/>'
    +'<ellipse cx="72" cy="62" rx="30" ry="20" fill="#ffffff" opacity=".55" transform="rotate(-25 72 62)"/></svg>';
}
/* 等距小正方体堆 */
function cubesSVG(blocks, rotated){
  var W=54, H=27, D=46; /* 顶面宽/高、侧面高 */
  var pts = blocks.map(function(b){
    var gx = rotated ? b[1] : b[0], gy = rotated ? b[0] : b[1], gz = b[2];
    return { gx:gx, gy:gy, gz:gz,
      x:(gx-gy)*W/2, y:(gx+gy)*H/2 - gz*D };
  });
  pts.sort(function(a,b){ return (a.gx+a.gy)-(b.gx+b.gy) || a.gz-b.gz; });
  var minX=1e9,maxX=-1e9,minY=1e9,maxY=-1e9;
  pts.forEach(function(p){
    minX=Math.min(minX,p.x-W/2); maxX=Math.max(maxX,p.x+W/2);
    minY=Math.min(minY,p.y-H/2); maxY=Math.max(maxY,p.y+H/2+D);
  });
  var pad=14, w=(maxX-minX)+pad*2, h=(maxY-minY)+pad*2;
  var s='<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="小正方体堆">';
  pts.forEach(function(p){
    var x=p.x-minX+pad, y=p.y-minY+pad;
    s+='<polygon points="'+x+','+(y-H/2)+' '+(x+W/2)+','+y+' '+x+','+(y+H/2)+' '+(x-W/2)+','+y+'" fill="#ffd166" stroke="#d99a16" stroke-width="2" stroke-linejoin="round"/>';
    s+='<polygon points="'+(x-W/2)+','+y+' '+x+','+(y+H/2)+' '+x+','+(y+H/2+D)+' '+(x-W/2)+','+(y+D)+'" fill="#f4a259" stroke="#d97e2b" stroke-width="2" stroke-linejoin="round"/>';
    s+='<polygon points="'+(x+W/2)+','+y+' '+x+','+(y+H/2)+' '+x+','+(y+H/2+D)+' '+(x+W/2)+','+(y+D)+'" fill="#e76f51" stroke="#c7502f" stroke-width="2" stroke-linejoin="round"/>';
  });
  return s+'</svg>';
}
function frogSVG(){
  return '<svg viewBox="0 0 100 100" aria-hidden="true">'
    +'<ellipse cx="50" cy="62" rx="38" ry="30" fill="#43c465"/>'
    +'<circle cx="32" cy="34" r="14" fill="#43c465"/><circle cx="68" cy="34" r="14" fill="#43c465"/>'
    +'<circle cx="32" cy="34" r="9" fill="#fff"/><circle cx="68" cy="34" r="9" fill="#fff"/>'
    +'<circle cx="32" cy="36" r="4.5" fill="#24324a"/><circle cx="68" cy="36" r="4.5" fill="#24324a"/>'
    +'<ellipse cx="50" cy="72" rx="20" ry="15" fill="#d9f6e3"/>'
    +'<path d="M36 58 Q50 70 64 58" fill="none" stroke="#17753a" stroke-width="4" stroke-linecap="round"/>'
    +'<circle cx="24" cy="56" r="6" fill="#ffb3c1"/><circle cx="76" cy="56" r="6" fill="#ffb3c1"/></svg>';
}
function owlSVG(){
  return '<svg viewBox="0 0 140 140" aria-hidden="true">'
    +'<ellipse cx="70" cy="76" rx="48" ry="54" fill="#7c5cbf"/>'
    +'<path d="M30 40 L44 16 L58 34 Z" fill="#7c5cbf"/><path d="M110 40 L96 16 L82 34 Z" fill="#7c5cbf"/>'
    +'<ellipse cx="70" cy="94" rx="30" ry="34" fill="#efe7ff"/>'
    +'<circle cx="50" cy="62" r="17" fill="#fff"/><circle cx="90" cy="62" r="17" fill="#fff"/>'
    +'<circle cx="50" cy="64" r="8" fill="#24324a"/><circle cx="90" cy="64" r="8" fill="#24324a"/>'
    +'<circle cx="53" cy="61" r="2.6" fill="#fff"/><circle cx="93" cy="61" r="2.6" fill="#fff"/>'
    +'<path d="M62 78 L78 78 L70 90 Z" fill="#ffb703"/>'
    +'<path d="M26 84 Q8 96 20 112 Q32 104 34 92 Z" fill="#6547a8"/>'
    +'<path d="M114 84 Q132 96 120 112 Q108 104 106 92 Z" fill="#6547a8"/>'
    +'<ellipse cx="52" cy="132" rx="11" ry="5" fill="#ffb703"/><ellipse cx="88" cy="132" rx="11" ry="5" fill="#ffb703"/></svg>';
}
$("mascot").innerHTML = owlSVG();

/* ================= 游戏目录 ================= */
var GAMES = [
  { id:"couten", name:"凑十法闯关", unit:"20 以内进位加法", desc:"把圆拖进十格框凑成十，学会进位加法", color:"#25a24b", bg:"#dcf5e4",
    icon:'<svg viewBox="0 0 60 60"><rect x="5" y="12" width="50" height="36" rx="8" fill="#fff" stroke="#25a24b" stroke-width="3"/><circle cx="16" cy="24" r="6" fill="#3d8bfd"/><circle cx="30" cy="24" r="6" fill="#3d8bfd"/><circle cx="44" cy="24" r="6" fill="#ff6b9d"/><circle cx="16" cy="38" r="6" fill="#3d8bfd"/><circle cx="30" cy="38" r="6" fill="#3d8bfd"/><circle cx="44" cy="38" r="6" fill="none" stroke="#ffb703" stroke-width="3" stroke-dasharray="4 3"/></svg>',
    sticker:"凑十小工匠", stickerShape:"star", stickerColor:"#25a24b", total:50 },
  { id:"count", name:"点数小星星", unit:"认识数 · 4~20", desc:"用手指一颗一颗点，数清有几颗星星", color:"#3d6fb8", bg:"#e0efff",
    icon:'<svg viewBox="0 0 60 60"><rect x="4" y="6" width="52" height="48" rx="12" fill="#274b8f"/><path fill="#ffd166" d="M22 14l2.4 5.2 5.7.7-4.2 3.9 1.1 5.6-5-2.8-5 2.8 1.1-5.6-4.2-3.9 5.7-.7z"/><path fill="#ffe9a8" d="M42 30l1.9 4.1 4.5.5-3.3 3.1.9 4.4-4-2.2-4 2.2.9-4.4-3.3-3.1 4.5-.5z"/></svg>',
    sticker:"数星星高手", stickerShape:"star", stickerColor:"#3d6fb8", total:50 },
  { id:"compare", name:"比大小擂台", unit:"比大小 · 延伸到 100", desc:"左边大、右边大，还是一样大？", color:"#e76f51", bg:"#ffe7de",
    icon:'<svg viewBox="0 0 60 60"><circle cx="18" cy="34" r="13" fill="#e76f51"/><circle cx="44" cy="28" r="9" fill="#f4a259"/><text x="18" y="40" font-size="16" font-weight="900" fill="#fff" text-anchor="middle">8</text><text x="44" y="33" font-size="12" font-weight="900" fill="#fff" text-anchor="middle">5</text></svg>',
    sticker:"大小裁判员", stickerShape:"circle", stickerColor:"#e76f51", total:50 },
  { id:"split", name:"分与合", unit:"数的组成 · 5~20", desc:"把圆片拖进篮子，分一分、合一合", color:"#9b5de5", bg:"#f0e6ff",
    icon:'<svg viewBox="0 0 60 60"><circle cx="30" cy="14" r="11" fill="#9b5de5"/><path d="M24 23 L15 38 M36 23 L45 38" stroke="#9b5de5" stroke-width="3.5" stroke-linecap="round"/><circle cx="14" cy="46" r="10" fill="#c39bf5"/><circle cx="46" cy="46" r="10" fill="#c39bf5"/></svg>',
    sticker:"分合小能手", stickerShape:"heart", stickerColor:"#9b5de5", total:50 },
  { id:"shapes", name:"图形小侦探", unit:"认识立体图形", desc:"拖着图形转一转，认认正方体、圆柱和球", color:"#f57c1f", bg:"#ffeeda",
    icon:'<svg viewBox="0 0 60 60"><polygon points="22,8 38,17 22,26 6,17" fill="#ffd166"/><polygon points="6,17 22,26 22,44 6,35" fill="#f4a259"/><polygon points="38,17 22,26 22,44 38,35" fill="#e76f51"/><circle cx="46" cy="44" r="10" fill="#3d8bfd"/><ellipse cx="42" cy="40" rx="4" ry="2.6" fill="#fff" opacity=".6"/></svg>',
    sticker:"图形侦探", stickerShape:"triangle", stickerColor:"#f57c1f", total:50 },
  { id:"cubes", name:"搭积木数一数", unit:"认识立体图形", desc:"拖着积木转一转，数清有几个小正方体", color:"#d1495b", bg:"#ffe3e8",
    icon:'<svg viewBox="0 0 60 60"><rect x="8" y="34" width="20" height="20" rx="3" fill="#f4a259"/><rect x="30" y="34" width="20" height="20" rx="3" fill="#e76f51"/><rect x="19" y="13" width="20" height="20" rx="3" fill="#ffd166"/></svg>',
    sticker:"积木建筑师", stickerShape:"square", stickerColor:"#d1495b", total:50 },
  { id:"frog", name:"数轴小青蛙", unit:"数轴加减 · 0~20", desc:"拖着小青蛙在数轴上跳格子", color:"#0e9594", bg:"#dcf5f4",
    icon:'<svg viewBox="0 0 60 60"><ellipse cx="30" cy="36" rx="19" ry="15" fill="#43c465"/><circle cx="20" cy="20" r="7" fill="#43c465"/><circle cx="40" cy="20" r="7" fill="#43c465"/><circle cx="20" cy="20" r="4" fill="#fff"/><circle cx="40" cy="20" r="4" fill="#fff"/><circle cx="20" cy="21" r="2" fill="#24324a"/><circle cx="40" cy="21" r="2" fill="#24324a"/><path d="M23 38 Q30 44 37 38" fill="none" stroke="#17753a" stroke-width="3" stroke-linecap="round"/></svg>',
    sticker:"跳格小青蛙", stickerShape:"circle", stickerColor:"#0e9594", total:50 },
  { id:"pattern", name:"找规律", unit:"数学乐园 · 推理", desc:"红、黄、红、黄……下一个是什么？", color:"#4361ee", bg:"#e2e8ff",
    icon:'<svg viewBox="0 0 60 60"><circle cx="12" cy="30" r="9" fill="#f06449"/><path d="M30 19 L41 41 L19 41 Z" fill="#ffb703"/><rect x="43" y="21" width="15" height="15" rx="3" fill="#3d8bfd" transform="rotate(8 50 28)"/></svg>',
    sticker:"规律小达人", stickerShape:"triangle", stickerColor:"#4361ee", total:50 },
  { id:"classify", zone:"logic", name:"分类小管家", unit:"逻辑大冒险 · 分类", desc:"水果动物、颜色形状，拖进各自的篮子", color:"#d6336c", bg:"#ffe3ee",
    icon:'<svg viewBox="0 0 60 60"><circle cx="20" cy="16" r="9" fill="#f06449"/><path d="M20 8 Q24 2 29 4 Q27 10 21 10Z" fill="#43c465"/><path d="M8 28 L52 28 L46 52 L14 52 Z" fill="#f4a259"/><path d="M8 28 L52 28 L50 36 L10 36 Z" fill="#e76f51"/><path d="M22 40 L24 48 M30 40 L30 48 M38 40 L36 48" stroke="#c7502f" stroke-width="3" stroke-linecap="round"/></svg>',
    sticker:"分类小管家", stickerShape:"heart", stickerColor:"#d6336c", total:50 },
  { id:"queue", zone:"logic", name:"排队推理", unit:"逻辑大冒险 · 排队", desc:"前面几人、后面几人，一共几人？", color:"#0ca678", bg:"#d3f9ec",
    icon:'<svg viewBox="0 0 60 60"><circle cx="14" cy="18" r="7" fill="#ffd8a8"/><rect x="7" y="27" width="14" height="22" rx="6" fill="#3d8bfd"/><circle cx="31" cy="15" r="7" fill="#ffd8a8"/><rect x="24" y="24" width="14" height="25" rx="6" fill="#f57c1f"/><circle cx="48" cy="18" r="7" fill="#ffd8a8"/><rect x="41" y="27" width="14" height="22" rx="6" fill="#0ca678"/></svg>',
    sticker:"排队小侦探", stickerShape:"circle", stickerColor:"#0ca678", total:50 },
  { id:"balance", zone:"logic", name:"天平代换", unit:"逻辑大冒险 · 代换", desc:"一个苹果等于几个橘子？换一换", color:"#f08c00", bg:"#fff3d6",
    icon:'<svg viewBox="0 0 60 60"><rect x="6" y="12" width="48" height="5" rx="2.5" fill="#b08968"/><path d="M30 17 L22 34 L38 34 Z" fill="#b08968"/><rect x="18" y="34" width="24" height="5" rx="2.5" fill="#8a6242"/><path d="M12 17 L4 30 L20 30 Z" fill="none" stroke="#b08968" stroke-width="2.5"/><path d="M3 30 A9 7 0 0 0 21 30 Z" fill="#f2c14e"/><path d="M48 17 L40 30 L56 30 Z" fill="none" stroke="#b08968" stroke-width="2.5"/><path d="M39 30 A9 7 0 0 0 57 30 Z" fill="#f2c14e"/><circle cx="12" cy="25" r="5" fill="#f06449"/><circle cx="45" cy="26" r="4" fill="#ff9f43"/><circle cx="52" cy="26" r="4" fill="#ff9f43"/></svg>',
    sticker:"代换小高手", stickerShape:"square", stickerColor:"#f08c00", total:50 },
  { id:"logicPattern", zone:"logic", name:"图形推理", unit:"逻辑大冒险 · 图形", desc:"图形、边数、小鱼方向，下一个是什么？", color:"#7048e8", bg:"#e9e4ff",
    icon:'<svg viewBox="0 0 60 60"><circle cx="12" cy="30" r="9" fill="#f06449"/><rect x="25" y="21" width="18" height="18" rx="3" fill="#3d8bfd"/><text x="52" y="40" font-size="24" font-weight="900" fill="#7048e8" text-anchor="middle">?</text></svg>',
    sticker:"推理小达人", stickerShape:"triangle", stickerColor:"#7048e8", total:50 }
];
function gameById(id){ for(var i=0;i<GAMES.length;i++) if(GAMES[i].id===id) return GAMES[i]; return null; }

