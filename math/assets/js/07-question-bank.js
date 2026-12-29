/* ============================================================
   07-question-bank.js —— 程序化出题（10 个游戏）+ 固定题库（v3.12.0：每个游戏 ≥50 道不重复题，
   用固定种子的伪随机数生成，按原「题位」分池；每局每个题位随机抽 1 题，整句语音 100% 预生成）
   普通 script、全局作用域，按 index.html 里顺序加载，勿调序。
   Chromium 66 红线见 README-WORKBUDDY.md。
   ============================================================ */
/* ================= 程序化出题工具（一年级课本延伸） ================= */
function randInt(lo,hi){ return lo+Math.floor(Math.random()*(hi-lo+1)); }
function choiceOf(arr){ return arr[Math.floor(Math.random()*arr.length)]; }
function tierOf(i,total){ return i<Math.ceil(total/3)?0:(i<Math.ceil(total*2/3)?1:2); }
function uniqueQuestions(count, gen){
  var out=[], seen={}, guard=0;
  while(out.length<count && guard<count*300){
    guard++;
    var q=gen(out.length);
    if(q.key && seen[q.key]) continue;
    if(q.key) seen[q.key]=true;
    out.push(q);
  }
  return out;
}
/* v3.11.5：立体图形从 4 种扩到 9 种；round 表示有圆圆的面，roll 表示能滚动 */
var SHAPE_DEFS={
  cube:{name:"正方体", round:false, roll:false, hint:"正方体方方正正的，每一面都是正方形，像魔方一样。"},
  cuboid:{name:"长方体", round:false, roll:false, hint:"长方体长长的，像一块砖头、一个文具盒。"},
  cylinder:{name:"圆柱", round:true, roll:true, hint:"圆柱上下是圆圆的面，侧面能滚，像易拉罐。"},
  sphere:{name:"球", round:false, roll:true, hint:"球圆溜溜的，没有平平的面，能到处滚。"},
  cone:{name:"圆锥", round:true, roll:false, hint:"圆锥上面尖尖的，底下是圆圆的面，像冰淇淋蛋筒。"},
  prism3:{name:"三棱柱", round:false, roll:false, hint:"三棱柱上下是两个三角形，侧面是长方形，像一块三棱镜。"},
  pyramid4:{name:"四棱锥", round:false, roll:false, hint:"四棱锥底下是四边形，四个侧面都是三角形，像金字塔。"},
  prism6:{name:"六棱柱", round:false, roll:false, hint:"六棱柱上下是两个六边形，像六角铅笔。"},
  frustum:{name:"圆台", round:true, roll:false, hint:"圆台上下都是圆圆的面，上面小、下面大，像花盆、纸杯。"}
};
var SHAPE_ROLL_KEYS=["sphere","cylinder"];
var SHAPE_ROUND_KEYS=["cylinder","cone","frustum"];
var SHAPE_BOX_KEYS=["cube","cuboid","prism3","pyramid4","prism6"];
var COUTEN_THEMES=[
  {name:"粉色的圆", emoji:"", ball:"pink"},
  {name:"饼干", emoji:"🍪", ball:""},
  {name:"星星", emoji:"⭐", ball:""},
  {name:"苹果", emoji:"🍎", ball:""}
];
function buildCoutenRounds(){
  var themeOrder=shuffle([0,1,2,3,0,1]);
  return uniqueQuestions(6, function(i){
    var a = i<2?randInt(8,9):i<4?randInt(7,9):randInt(6,9);
    var b;
    do{ b=randInt(2,9); }while(a+b<=10||a+b>18);
    var theme=COUTEN_THEMES[themeOrder[i]];
    return { a:a, b:b, theme:theme, answer:a+b,
      key:"couten|"+a+"|"+b+"|"+theme.name };
  });
}

/* ================= 其他游戏：题目生成 ================= */
function buildQuestions(id){
  if(id==="count"){
    var palettes=[
      {star:"#ffe9a8", stroke:"#f2c14e", sky:"linear-gradient(180deg,#274b8f,#3d6fb8)"},
      {star:"#ffd6e8", stroke:"#ff8fab", sky:"linear-gradient(180deg,#5b2a86,#9b5de5)"},
      {star:"#d3f9ec", stroke:"#38d9a9", sky:"linear-gradient(180deg,#0b5563,#0e9594)"},
      {star:"#fff3bf", stroke:"#fab005", sky:"linear-gradient(180deg,#3b2f63,#7048e8)"}
    ];
    return uniqueQuestions(8, function(i){
      var tier=tierOf(i,8);
      var n = tier===0 ? randInt(4,8) : tier===1 ? randInt(7,13) : randInt(11,20);
      var layout = Math.random()<0.5 ? "scatter" : "rows";
      var pi = randInt(0,palettes.length-1), pal=palettes[pi];
      return { kind:"count", total:n, answer:n, layout:layout, palette:pal,
        key:"count|"+n+"|"+layout+"|"+pi,
        optionsValues:numOptions(n,4),
        prompt:"点一点星星，一颗一颗数，数完告诉我有几颗。",
        speak:"点一点星星，一颗一颗数，数完告诉我一共有几颗。",
        hint:"再慢慢数一遍，点过的星星上面有数字，最后一个数字就是一共有几颗。",
        explain:"一共有 "+n+" 颗星星，数得真仔细！",
        explainSpeak:"一共有几颗，"+n,
        result:"一共有 "+n+" 颗星星。",
        resultSpeak:"一共有"+n+"颗星星。" };
    });
  }
  if(id==="compare"){
    return uniqueQuestions(8, function(i){
      var tier=tierOf(i,8);
      var max = tier===0 ? 20 : tier===1 ? 50 : 100;
      var left=randInt(0,max), right;
      if(Math.random()<1/6) right=left;
      else { do{ right=randInt(0,max); }while(right===left); }
      var ans = left>right ? "left" : (left<right ? "right" : "same");
      var ansText = ans==="left" ? "左边大" : (ans==="right" ? "右边大" : "一样大");
      var sign = ans==="left" ? ">" : (ans==="right" ? "<" : "=");
      return { kind:"compare", left:left, right:right, answer:ans, sign:sign,
        key:"compare|"+left+"|"+right,
        prompt:"比一比："+left+" 和 "+right+"，哪个大？",
        speak:"比一比，"+left+"和"+right+"，哪个大",
        hint:"数一数两边的圆点，或者想一想：数数的时候，越往后数的数越大。",
        explain:left+" "+sign+" "+right+"，"+ansText+"！",
        explainSpeak:left+"和"+right+"，"+ansText,
        result: ans==="same" ? left+" 等于 "+right+"，两边一样大。"
          : left+(ans==="left"?" 大于 ":" 小于 ")+right+"。",
        resultSpeak: ans==="same" ? left+"等于"+right+"，两边一样大。"
          : left+(ans==="left"?"大于":"小于")+right+"。" };
    });
  }
  if(id==="split"){
    return uniqueQuestions(8, function(i){
      var tier=tierOf(i,8);
      var mode = Math.random()<0.5 ? "split" : "join";
      var lo = tier===0?5:tier===1?8:12, hi = tier===0?10:tier===1?14:20;
      var total=randInt(lo,hi);
      if(mode==="split"){
        var known=randInt(1,total-1), ans=total-known;
        return { kind:"split", total:total, known:known, answer:ans,
          key:"split|"+total+"|"+known, optionsValues:numOptions(ans,4),
          prompt:total+" 可以分成 "+known+" 和几？",
          speak:total+"可以分成"+known+"和几",
          hint:"从 "+known+" 往后数到 "+total+"，数了几个数，答案就是几。",
          hintSpeak:"想一想，"+total+"减"+known+"等于几",
          explain:total+" 分成 "+known+" 和 "+ans+"，记住了吗？",
          explainSpeak:total+"分成"+known+"和"+ans,
          result:total+" 可以分成 "+known+" 和 "+ans+"。",
          resultSpeak:total+"可以分成"+known+"和"+ans+"。" };
      }
      var a=randInt(2,total-2), b=total-a;
      return { kind:"join", a:a, b:b, answer:total,
        key:"join|"+a+"|"+b, optionsValues:numOptions(total,4),
        prompt:a+" 和 "+b+" 合起来是几？",
        speak:a+"和"+b+"合起来是几",
        hint:"先记住大数 "+Math.max(a,b)+"，再往后数 "+Math.min(a,b)+" 个。",
        hintSpeak:"想一想，"+a+"加"+b+"等于几",
        explain:a+" 和 "+b+" 合起来是 "+total+"！",
        explainSpeak:a+"加"+b+"等于"+total,
        result:a+" 加 "+b+" 等于 "+total+"。",
        resultSpeak:a+"加"+b+"等于"+total+"。" };
    });
  }
  if(id==="shapes"){
    var shapeKeys=Object.keys(SHAPE_DEFS);
    var palettes2=[
      ["#ffd166","#f4a259","#e76f51"],["#a8dadc","#457b9d","#1d3557"],
      ["#ffc8dd","#ff8fab","#e75480"],["#b9fbc0","#43c465","#2b9348"],
      ["#cdb4f6","#9b5de5","#6d3bbf"],["#ffe5b4","#ffb703","#fb8500"],
      ["#9be7ff","#3aa6e0","#1f6fa8"],["#ffb3c1","#ff6b81","#c9184a"]
    ];
    function shapeItem2(k){
      var pi=randInt(0,palettes2.length-1);
      return { shape:k, colors:palettes2[pi], paletteIdx:pi,
        size:[0.85,1,1.12][randInt(0,2)],
        yaw:Math.round((Math.random()*2.4-1.2)*100)/100,
        pitch:Math.round((0.15+Math.random()*0.6)*100)/100 };
    }
    return uniqueQuestions(8, function(i){
      if(i>=6){
        /* v3.11.5：不写“左边/右边”，选项直接写图形名字（如“圆柱”“正方体”） */
        var type = i===6 ? "roll" : "roundface";
        var good = type==="roll" ? choiceOf(SHAPE_ROLL_KEYS) : choiceOf(SHAPE_ROUND_KEYS);
        var bad = choiceOf(SHAPE_BOX_KEYS);
        var pair = shuffle([shapeItem2(good), shapeItem2(bad)]);
        var side = pair[0].shape===good ? "left" : "right";
        var d=SHAPE_DEFS[good];
        var nameL=SHAPE_DEFS[pair[0].shape].name, nameR=SHAPE_DEFS[pair[1].shape].name;
        return { kind:"shapeChoice", pair:pair, answer:side, goodShape:good, askType:type,
          key:"shapeChoice|"+type+"|"+pair[0].shape+"|"+pair[1].shape+"|"+pair[0].paletteIdx+"|"+pair[1].paletteIdx,
          options:[{value:"left",label:nameL,aria:"选左边的"+nameL},
                   {value:"right",label:nameR,aria:"选右边的"+nameR}],
          prompt:type==="roll" ? "哪个立体图形能滚动？" : "哪个立体图形有圆圆的面？",
          speak:type==="roll" ? "哪个能滚动" : "哪个有圆圆的面",
          hint:type==="roll" ? "球和圆柱圆溜溜的，能滚动；方方的图形不能滚动。"
            : "圆柱、圆锥、圆台都有圆圆的面，方方的图形没有圆面。",
          hintSpeak:"想一想，转一转",
          explain:d.name+(type==="roll"?"能滚动！":"有圆圆的面！")+d.hint,
          explainSpeak:"这是"+d.name+"。",
          result:d.name+(type==="roll"?"能滚动。":"有圆圆的面。"),
          resultSpeak:d.name+(type==="roll"?"能滚动。":"有圆圆的面。") };
      }
      var k=choiceOf(shapeKeys), item=shapeItem2(k), def=SHAPE_DEFS[k];
      var others=shuffle(shapeKeys.filter(function(x){ return x!==k; }))
        .slice(0,3).map(function(x){ return SHAPE_DEFS[x].name; });
      return { kind:"shape", shape:k, colors:item.colors, size:item.size,
        yaw:item.yaw, pitch:item.pitch, answer:def.name,
        key:"shape|"+k+"|"+item.paletteIdx+"|"+item.size+"|"+Math.round(item.yaw*2),
        optionNames:shuffle([def.name].concat(others)),
        prompt:"小侦探，这个立体图形叫什么名字？",
        speak:"小侦探，这个立体图形叫什么名字？",
        hint:def.hint,
        hintSpeak:"想一想，转一转",
        explain:"这是"+def.name+"。"+def.hint,
        explainSpeak:"这是"+def.name+"。",
        result:"这是"+def.name+"。",
        resultSpeak:"这是"+def.name+"。" };
    });
  }
  if(id==="cubes"){
    return uniqueQuestions(8, function(i){
      var tier=tierOf(i,8);
      var target = tier===0?randInt(4,6):tier===1?randInt(5,8):randInt(7,12);
      var heights={}, total=0;
      heights["1,1"]=1; total=1;
      while(total<target){
        var cands=[];
        for(var key in heights){
          if(!Object.prototype.hasOwnProperty.call(heights,key)) continue;
          var xy=key.split(","), x=+xy[0], y=+xy[1];
          if(heights[key]<3) cands.push([x,y]);
          [[1,0],[-1,0],[0,1],[0,-1]].forEach(function(d){
            var nx=x+d[0], ny=y+d[1];
            if(nx>=0&&nx<3&&ny>=0&&ny<3&&!heights[nx+","+ny]) cands.push([nx,ny]);
          });
        }
        var pick=cands[randInt(0,cands.length-1)];
        var pk=pick[0]+","+pick[1];
        heights[pk]=(heights[pk]||0)+1;
        total++;
      }
      var blocks=[];
      for(var k2 in heights){
        if(!Object.prototype.hasOwnProperty.call(heights,k2)) continue;
        var p=k2.split(",");
        for(var z=0;z<heights[k2];z++) blocks.push([+p[0],+p[1],z]);
      }
      blocks.sort(function(m,n){ return m[0]-n[0]||m[1]-n[1]||m[2]-n[2]; });
      return { kind:"cubes", blocks:blocks, answer:blocks.length,
        key:"cubes|"+blocks.map(function(b){return b.join(".");}).join(";"),
        optionsValues:numOptions(blocks.length,4),
        prompt:"数一数，这里一共有几个小正方体？",
        speak:"数一数，一共有几个",
        hint:"一层一层数：先数最下面一层，再数上面一层，别漏掉藏在后面的。按住积木拖一拖，换个角度看看。",
        hintSpeak:"数一数，想一想",
        explain:"一共有 "+blocks.length+" 个小正方体，数对啦！",
        explainSpeak:"一共有几个，"+blocks.length,
        result:"一共有 "+blocks.length+" 个。",
        resultSpeak:"一共有"+blocks.length+"个。" };
    });
  }
  if(id==="frog"){
    return uniqueQuestions(8, function(i){
      var tier=tierOf(i,8);
      var dir = (i===5||i===7) ? "left" : "right";
      var start, jump, answer;
      if(dir==="right"){
        var maxJump = tier===0?5:tier===1?7:9;
        do{ start=randInt(0,15); jump=randInt(1,maxJump); answer=start+jump; }while(answer>20);
        return { kind:"frog", dir:dir, start:start, jump:jump, answer:answer,
          key:"frog|right|"+start+"|"+jump,
          prompt:"小青蛙站在 "+start+"，向右跳 "+jump+" 格，会落到哪个数？",
          speak:"站在"+start+"，向右跳"+jump+"格，会落到哪个数",
          hint:"从 "+start+" 开始，一格一格往右数 "+jump+" 下，手指点着数。",
          hintSpeak:"想一想，"+start+"加"+jump+"等于几",
          explain:"从 "+start+" 跳 "+jump+" 格，落到 "+answer+"，跳得真远！",
          explainSpeak:start+"加"+jump+"等于"+answer,
          result:start+" 加 "+jump+" 等于 "+answer+"。",
          resultSpeak:start+"加"+jump+"等于"+answer+"。" };
      }
      do{ start=randInt(6,20); jump=randInt(1,9); answer=start-jump; }while(answer<0);
      return { kind:"frog", dir:dir, start:start, jump:jump, answer:answer,
        key:"frog|left|"+start+"|"+jump,
        prompt:"小青蛙站在 "+start+"，向左跳 "+jump+" 格，会落到哪个数？",
        speak:start+"减"+jump+"等于几",
        hint:"从 "+start+" 开始，一格一格往左数 "+jump+" 下，手指点着数。",
        hintSpeak:"想一想，"+start+"减"+jump+"等于几",
        explain:"从 "+start+" 向左跳 "+jump+" 格，落到 "+answer+"，跳得真准！",
        explainSpeak:start+"减"+jump+"等于"+answer,
        result:start+" 减 "+jump+" 等于 "+answer+"。",
        resultSpeak:start+"减"+jump+"等于"+answer+"。" };
    });
  }
  if(id==="pattern"){
    var shapeMats=[
      {key:"rc",s:"circle",c:"#f06449",name:"红圆"},{key:"bc",s:"circle",c:"#3d8bfd",name:"蓝圆"},
      {key:"yt",s:"triangle",c:"#ffb703",name:"黄三角"},{key:"gt",s:"triangle",c:"#43c465",name:"绿三角"},
      {key:"bs",s:"square",c:"#3d8bfd",name:"蓝方块"},{key:"ps",s:"square",c:"#9b5de5",name:"紫方块"},
      {key:"gs",s:"star",c:"#43c465",name:"绿星星"},{key:"ys",s:"star",c:"#ffb703",name:"黄星星"},
      {key:"ph",s:"heart",c:"#ff6b9d",name:"粉爱心"},{key:"rh",s:"heart",c:"#f06449",name:"红爱心"}
    ];
    var emojiMats=[
      {key:"apple",emoji:"🍎",name:"苹果"},{key:"banana",emoji:"🍌",name:"香蕉"},
      {key:"grape",emoji:"🍇",name:"葡萄"},{key:"star",emoji:"⭐",name:"星星"},
      {key:"moon",emoji:"🌙",name:"月亮"},{key:"sun",emoji:"☀️",name:"太阳"},
      {key:"heart",emoji:"❤️",name:"爱心"},{key:"fish",emoji:"🐟",name:"小鱼"},
      {key:"flower",emoji:"🌸",name:"小花"},{key:"ball",emoji:"⚽",name:"足球"}
    ];
    var modes=[["A","B"],["A","A","B"],["A","B","B"],["A","B","C"],["A","A","B","B"],["A","B","B","C"]];
    return uniqueQuestions(8, function(i){
      var tier=tierOf(i,8);
      var pool = Math.random()<0.5 ? shapeMats : emojiMats;
      var modePool = tier===0?modes.slice(0,3):tier===1?modes.slice(0,5):modes;
      var mode=choiceOf(modePool);
      var need = mode.indexOf("C")>=0 ? 3 : 2;
      var mats=shuffle(pool).slice(0,need);
      var map={A:mats[0],B:mats[1],C:mats[2]};
      var unit=mode.map(function(m){ return map[m]; });
      var shown = Math.random()<0.5?6:7;
      var seq=[];
      for(var j=0;j<shown;j++) seq.push(unit[j%unit.length]);
      var ans=unit[shown%unit.length];
      var distract=shuffle(pool.filter(function(m){
        return mats.every(function(x){ return x.key!==m.key; });
      }))[0];
      var opts=mats.concat([distract]);
      var unitNames=unit.map(function(m){ return m.name; }).join("、");
      return { kind:"pattern", seq:seq, answer:ans.key, options:opts,
        key:"pattern|"+mode.join("")+"|"+mats.map(function(m){return m.key;}).join(",")+"|"+shown,
        prompt:"找规律：下一个应该是什么？",
        speak:"找规律，下一个是什么",
        hint:"把规律读出来："+unitNames+"，这样重复。",
        hintSpeak:"找规律，想一想",
        explain:"规律是："+unitNames+"，这样重复。下一个是"+ans.name+"，你发现啦！",
        explainSpeak:"",
        result:"下一个是"+ans.name+"。",
        resultSpeak:"下一个是"+ans.name+"。" };
    });
  }
  if(id==="classify"){
    function emojiItem(e, name){ return {vis:'<span aria-hidden="true">'+e+'</span>', mini:e, name:name}; }
    function shapeItem(s, c, name){ return {vis:shapeSVG(s,c), miniShape:s, miniColor:c, name:name}; }
    function colorShapeItems(color, prefix){
      return [shapeItem("circle",color,prefix+"圆"),shapeItem("square",color,prefix+"方"),
        shapeItem("triangle",color,prefix+"三角"),shapeItem("star",color,prefix+"星星"),
        shapeItem("heart",color,prefix+"爱心"),
        {vis:polySVG(5,color), name:prefix+"五边形"},
        {vis:polySVG(6,color), name:prefix+"六边形"}];
    }
    var pools={
      "水果":{speak:"水果",items:[emojiItem("🍎","苹果"),emojiItem("🍌","香蕉"),emojiItem("🍇","葡萄"),
        emojiItem("🍑","桃子"),emojiItem("🍉","西瓜"),emojiItem("🍐","梨"),
        emojiItem("🍓","草莓"),emojiItem("🍊","橘子")]},
      "动物":{speak:"动物",items:[emojiItem("🐱","小猫"),emojiItem("🐶","小狗"),emojiItem("🐰","小兔"),
        emojiItem("🐻","小熊"),emojiItem("🐟","小鱼"),emojiItem("🐦","小鸟"),
        emojiItem("🐸","青蛙"),emojiItem("🦆","鸭子")]},
      "蔬菜":{speak:"蔬菜",items:[emojiItem("🥕","胡萝卜"),emojiItem("🥒","黄瓜"),emojiItem("🍆","茄子"),
        emojiItem("🌽","玉米"),emojiItem("🥔","土豆"),emojiItem("🥬","白菜"),
        emojiItem("🫑","青椒"),emojiItem("🧅","洋葱")]},
      "会飞的":{speak:"会飞的",items:[emojiItem("🐦","小鸟"),emojiItem("🦋","蝴蝶"),emojiItem("🐝","蜜蜂"),
        emojiItem("🕊️","鸽子"),emojiItem("🦉","猫头鹰"),emojiItem("🦇","蝙蝠"),
        emojiItem("🐞","瓢虫")]},
      "会游的":{speak:"会游的",items:[emojiItem("🐟","小鱼"),emojiItem("🐸","青蛙"),emojiItem("🐢","乌龟"),
        emojiItem("🐙","章鱼"),emojiItem("🦀","螃蟹"),emojiItem("🐬","海豚"),
        emojiItem("🐳","鲸鱼")]},
      "学习用品":{speak:"学习用品",items:[emojiItem("✏️","铅笔"),emojiItem("📏","尺子"),emojiItem("📚","书本"),
        emojiItem("📓","本子"),emojiItem("🎒","书包"),emojiItem("✂️","剪刀"),
        emojiItem("🖍️","蜡笔"),emojiItem("📐","三角尺")]},
      "玩具":{speak:"玩具",items:[emojiItem("⚽","足球"),emojiItem("🏀","篮球"),emojiItem("🧸","玩具熊"),
        emojiItem("🎈","气球"),emojiItem("🪁","风筝"),emojiItem("🧩","拼图"),
        emojiItem("🪀","悠悠球"),emojiItem("🎲","骰子")]},
      "交通工具":{speak:"交通工具",items:[emojiItem("🚗","汽车"),emojiItem("🚌","公交车"),emojiItem("🚲","自行车"),
        emojiItem("✈️","飞机"),emojiItem("🚢","轮船"),emojiItem("🚂","火车"),
        emojiItem("🚁","直升机"),emojiItem("🛵","电动车")]},
      "圆形":{speak:"圆形的",items:[shapeItem("circle","#f06449","红圆"),shapeItem("circle","#3d8bfd","蓝圆"),
        shapeItem("circle","#ffb703","黄圆"),shapeItem("circle","#43c465","绿圆"),
        shapeItem("circle","#9b5de5","紫圆"),shapeItem("circle","#f57c1f","橙圆")]},
      "方形":{speak:"方形的",items:[shapeItem("square","#f06449","红方"),shapeItem("square","#3d8bfd","蓝方"),
        shapeItem("square","#ffb703","黄方"),shapeItem("square","#43c465","绿方"),
        shapeItem("square","#9b5de5","紫方"),shapeItem("square","#f57c1f","橙方")]},
      "红色":{speak:"红色的",items:colorShapeItems("#f06449","红")},
      "蓝色":{speak:"蓝色的",items:colorShapeItems("#3d8bfd","蓝")},
      "绿色":{speak:"绿色的",items:colorShapeItems("#43c465","绿")},
      "黄色":{speak:"黄色的",items:colorShapeItems("#ffb703","黄")}
    };
    var pairTiers=[
      [["水果","动物"],["圆形","方形"],["红色","蓝色"]],
      [["蔬菜","水果"],["会飞的","会游的"],["学习用品","玩具"]],
      [["交通工具","动物"],["绿色","黄色"],["红色","黄色"],["蓝色","绿色"]]
    ];
    var pairOffset=randInt(0,2);
    return uniqueQuestions(6, function(i){
      var tier=tierOf(i,6);
      var tierPairs=pairTiers[tier];
      var pair=tierPairs[(pairOffset+i)%tierPairs.length];
      var order=shuffle(pair), left=order[0], right=order[1];
      function take(cat, catIdx){
        return shuffle(pools[cat].items).slice(0,3).map(function(it){
          return {vis:it.vis, mini:it.mini, miniShape:it.miniShape, miniColor:it.miniColor,
            name:it.name, cat:catIdx};
        });
      }
      var leftItems=take(left,0), rightItems=take(right,1);
      var speakText="把"+pools[left].speak+"拖进左边的篮子，把"+pools[right].speak+"拖进右边的篮子。";
      return { kind:"classify", baskets:[left,right], items:leftItems.concat(rightItems), answer:"done",
        key:"classify|"+left+"|"+right+"|"
          +leftItems.map(function(it){return it.name;}).sort().join(",")+"|"
          +rightItems.map(function(it){return it.name;}).sort().join(","),
        meta:{type:"classify",left:left,right:right},
        prompt:speakText, speak:speakText,
        hint:"想一想："+left+"和"+right+"，每张卡片属于哪一类？",
        hintSpeak:"想一想，"+left+"和"+right,
        explain:"分对啦，"+left+"和"+right+"分开了！",
        explainSpeak:"分对啦，"+left+"和"+right,
        result:"全部分对啦！",
        resultSpeak:"全部分对啦！" };
    });
  }
  if(id==="queue"){
    var gray="#a8c3e0";
    var relationOffset=randInt(0,1);
    return uniqueQuestions(6, function(i){
      var type=i%3, round=Math.floor(i/3);
      if(type===0){
        var a, b;
        do{
          a=round===0?randInt(1,3):randInt(2,6);
          b=round===0?randInt(1,3):randInt(2,6);
        }while(a+b>9);
        var ans=a+b+1, people=[], j;
        for(j=0;j<a;j++) people.push({shirt:gray});
        people.push({shirt:"#f57c1f",name:"我",me:true});
        for(j=0;j<b;j++) people.push({shirt:gray});
        return { kind:"choice", answer:ans, options:numChoiceOptions(numOptions(ans,3)),
          key:"queue|front|"+a+"|"+b,
          meta:{type:"front",a:a,b:b},
          bodyHTML:queueHTML(people)
            +'<div class="diagram-caption">前面 '+a+' 人 · 我 · 后面 '+b+' 人</div>',
          prompt:"前面有 "+a+" 个人，后面有 "+b+" 个人，这一队一共有几个人？",
          speak:"前面有"+a+"个人，后面有"+b+"个人，这一队一共有几个人",
          hint:"别忘了把自己也算上：前面 "+a+" 人，加自己 1 人，再加后面 "+b+" 人。",
          hintSpeak:"别忘了把自己也算上",
          explain:"前面 "+a+" 个，加自己，再加后面 "+b+" 个，一共 "+ans+" 个人！",
          explainSpeak:a+"加1加"+b+"等于"+ans,
          result:"一共有 "+ans+" 个人。",
          resultSpeak:"一共有"+ans+"个人。" };
      }
      if(type===1){
        var n=round===0?randInt(4,7):randInt(7,10);
        var ans2=n-2, people2=[], j2;
        for(j2=0;j2<n;j2++){
          if(j2===0) people2.push({shirt:"#ff6b9d",name:"最前",me:true});
          else if(j2===n-1) people2.push({shirt:"#3d8bfd",name:"最后",me:true});
          else people2.push({shirt:gray});
        }
        return { kind:"choice", answer:ans2, options:numChoiceOptions(numOptions(ans2,3)),
          key:"queue|middle|"+n,
          meta:{type:"middle",n:n},
          bodyHTML:queueHTML(people2)
            +'<div class="diagram-caption">一共 '+n+' 个人排队</div>',
          prompt:n+" 个人排队，排在最前面和排在最后面的中间，有几个人？",
          speak:n+"个人，排在最前面，排在最后面，中间有几个人",
          hint:"一共 "+n+" 人，去掉最前面和最后面两个人。",
          hintSpeak:"去掉最前面和最后面",
          explain:n+" 减 2 等于 "+ans2+"，中间有 "+ans2+" 个人！",
          explainSpeak:n+"减2等于"+ans2,
          result:"中间有 "+ans2+" 个人。",
          resultSpeak:"中间有"+ans2+"个人。" };
      }
      var isHeight=((relationOffset+round)%2===0);
      var askMax=(round===0);
      var subjects=isHeight
        ? [{name:"小猫",speak:"小猫",emo:"🐱"},{name:"小狗",speak:"小狗",emo:"🐶"},
           {name:"小兔",speak:"小兔",emo:"🐰"},{name:"小熊",speak:"小熊",emo:"🐻"}]
        : [{name:"红盒子",speak:"红色",color:"#f06449"},{name:"蓝盒子",speak:"蓝色",color:"#3d8bfd"},
           {name:"绿盒子",speak:"绿色",color:"#43c465"},{name:"黄盒子",speak:"黄色",color:"#ffb703"}];
      var ranking=shuffle(subjects).slice(0,3);
      var adj=isHeight?"高":"大";
      var askDisplay=isHeight?(askMax?"谁最高？":"谁最矮？"):(askMax?"哪个盒子最大？":"哪个盒子最小？");
      var askSpeak=isHeight?(askMax?"谁最高":"谁最矮"):(askMax?"哪个盒子最大":"哪个盒子最小");
      var stmts=[[ranking[0],ranking[1]],[ranking[1],ranking[2]]];
      if(round===1 && Math.random()<0.5) stmts=[stmts[1],stmts[0]];
      function stmtDisplay(s){ return s[0].name+"比"+s[1].name+adj; }
      function stmtSpeak(s){ return s[0].speak+"比"+s[1].speak+adj; }
      function stmtRow(s){
        function vis(p){
          return isHeight ? '<span class="emo">'+p.emo+'</span>'
            : '<span class="box-chip" style="background:'+p.color+'"></span>';
        }
        return '<div class="relation-row">'+vis(s[0])+s[0].name+" 比 "+vis(s[1])+s[1].name+" "+adj+'</div>';
      }
      var answerSub=askMax?ranking[0]:ranking[2];
      var answerWord=isHeight?(askMax?"最高":"最矮"):(askMax?"最大":"最小");
      return { kind:"choice", answer:answerSub.name,
        options:textChoiceOptions(ranking.map(function(p){return p.name;})),
        key:"queue|relation|"+(isHeight?"height":"box")+"|"
          +ranking.map(function(p){return p.name;}).join(">")+"|"+answerWord+"|"
          +stmts.map(function(s){return s[0].name;}).join(","),
        meta:{type:"relation",ranking:ranking.map(function(p){return p.name;}),askMax:askMax},
        bodyHTML:'<div class="relation">'+stmts.map(stmtRow).join("")+'</div>',
        prompt:stmts.map(stmtDisplay).join("，")+"，"+askDisplay,
        speak:stmts.map(stmtSpeak).join("，")+"，"+askSpeak,
        hint:"顺着比一比，把三个排一排顺序，再看"+askDisplay.replace("？","")+"。",
        hintSpeak:"想一想，"+stmts.map(stmtSpeak).join("，"),
        explain:answerSub.name+answerWord+"！",
        explainSpeak:askMax?(answerSub.speak+adj):answerSub.speak,
        result:answerSub.name+answerWord+"。",
        resultSpeak:answerSub.name+answerWord+"。" };
    });
  }
  if(id==="balance"){
    var pairs=[
      {big:"苹果",bigEmoji:"🍎",bigUnit:"个",small:"橘子",smallEmoji:"🍊",smallUnit:"个"},
      {big:"西瓜",bigEmoji:"🍉",bigUnit:"个",small:"苹果",smallEmoji:"🍎",smallUnit:"个"},
      {big:"香蕉",bigEmoji:"🍌",bigUnit:"根",bigSpeakUnit:"",small:"桃子",smallEmoji:"🍑",smallUnit:"个"},
      {big:"梨",bigEmoji:"🍐",bigUnit:"个",small:"橘子",smallEmoji:"🍊",smallUnit:"个"},
      {big:"桃子",bigEmoji:"🍑",bigUnit:"个",small:"梨",smallEmoji:"🍐",smallUnit:"个"},
      {big:"小熊",bigEmoji:"🐻",bigUnit:"只",small:"小兔",smallEmoji:"🐰",smallUnit:"只"},
      {big:"小狗",bigEmoji:"🐶",bigUnit:"只",small:"小猫",smallEmoji:"🐱",smallUnit:"只"},
      {big:"小猫",bigEmoji:"🐱",bigUnit:"只",small:"小兔",smallEmoji:"🐰",smallUnit:"只"},
      {big:"橡皮",bigEmoji:"橡皮",bigUnit:"块",small:"铅笔",smallEmoji:"✏️",smallUnit:"支"},
      {big:"尺子",bigEmoji:"📏",bigUnit:"把",bigSpeakUnit:"",small:"本子",smallEmoji:"📓",smallUnit:"本"},
      {big:"本子",bigEmoji:"📓",bigUnit:"本",bigSpeakUnit:"",small:"铅笔",smallEmoji:"✏️",smallUnit:"支"},
      {big:"香蕉",bigEmoji:"🍌",bigUnit:"根",bigSpeakUnit:"",small:"梨",smallEmoji:"🍐",smallUnit:"个"}
    ];
    var askTypes=["plus","double","half","doublePlus","plus","doublePlus"];
    return uniqueQuestions(6, function(i){
      var type=askTypes[i], round=Math.floor(i/3);
      var p=choiceOf(pairs);
      var k, m=0, ans;
      if(type==="half"){
        k=round===0?choiceOf([2,4]):4;
        ans=k/2;
      }else{
        k=round===0?randInt(2,3):randInt(3,4);
        if(type==="plus"){ m=i===0?randInt(1,2):randInt(2,3); ans=k+m; }
        else if(type==="double"){ ans=2*k; }
        else{ m=round===0?randInt(1,2):randInt(2,3); ans=2*k+m; }
      }
      var smallSpeakUnit=(["个","只","块","支"].indexOf(p.smallUnit)>=0)?p.smallUnit:"个";
      var bigSpeak=(p.bigSpeakUnit==="")?p.big:("1"+p.bigUnit+p.big);
      var baseSpeak=bigSpeak+"和"+k+smallSpeakUnit+p.small+"一样重";
      var baseDisplay="1 "+p.bigUnit+p.big+"和 "+k+" "+p.smallUnit+p.small+"一样重";
      var bigVis=p.bigEmoji==="橡皮"
        ? '<span class="eraser-chip">橡皮</span>' : p.bigEmoji;
      var smallVis=p.smallEmoji, smallRepeat="", j;
      for(j=0;j<m;j++) smallRepeat+=smallVis;
      var eqTail=' = <span class="blank">?</span> '
        +(p.smallUnit==="本"?"":p.smallUnit)+smallVis;
      var eq, qDisplay, qSpeak, hint, hintSpeak, explain, explainSpeak;
      if(type==="plus"){
        eq=bigVis+" + "+smallRepeat+eqTail;
        qDisplay="1 "+p.bigUnit+p.big+"加 "+m+" "+p.smallUnit+p.small
          +"，等于几"+p.smallUnit+p.small+"？";
        qSpeak=bigSpeak+"加"+m+smallSpeakUnit+p.small+"，等于几个"+p.small;
        hint="先把"+p.big+"换成 "+k+" "+p.smallUnit+p.small+"，再加 "+m+" "+p.smallUnit+"。";
        hintSpeak="先把"+p.big+"换成"+k+smallSpeakUnit+p.small;
        explain=k+" "+p.smallUnit+p.small+"加 "+m+" "+p.smallUnit+p.small
          +"，等于 "+ans+" "+p.smallUnit+p.small+"！";
        explainSpeak=k+smallSpeakUnit+p.small+"加"+m+smallSpeakUnit+p.small
          +"等于"+ans+smallSpeakUnit+p.small;
      }else if(type==="double"){
        eq=bigVis+bigVis+eqTail;
        qDisplay="2 "+p.bigUnit+p.big+"等于几"+p.smallUnit+p.small+"？";
        qSpeak=(p.bigSpeakUnit===""?(p.big+"加"+p.big):("2"+p.bigUnit+p.big))
          +"等于几个"+p.small;
        hint="1 "+p.bigUnit+p.big+"换 "+k+" "+p.smallUnit+p.small
          +"，2 "+p.bigUnit+"就是 "+k+" 加 "+k+"。";
        hintSpeak="先把"+p.big+"换成"+k+smallSpeakUnit+p.small;
        explain=k+" 加 "+k+" 等于 "+ans+"，2 "+p.bigUnit+p.big
          +"等于 "+ans+" "+p.smallUnit+p.small+"！";
        explainSpeak=k+"加"+k+"等于"+ans;
      }else if(type==="half"){
        eq="半个"+bigVis+eqTail;
        qDisplay="半个"+p.big+"等于几"+p.smallUnit+p.small+"？";
        qSpeak="半个"+p.big+"等于几个"+p.small;
        hint=k+" "+p.smallUnit+p.small+"分一半，是几"+p.smallUnit+"？";
        hintSpeak="数一数，想一想";
        explain=k+" "+p.smallUnit+p.small+"分一半，半个"+p.big
          +"等于 "+ans+" "+p.smallUnit+p.small+"！";
        explainSpeak=k+"分成"+ans+"和"+ans;
      }else{
        eq=bigVis+" + "+bigVis+" + "+smallRepeat+eqTail;
        qDisplay="1 "+p.bigUnit+p.big+"加 1 "+p.bigUnit+p.big+"加 "
          +m+" "+p.smallUnit+p.small+"，等于几"+p.smallUnit+p.small+"？";
        qSpeak=bigSpeak+"加"+bigSpeak+"加"+m+smallSpeakUnit+p.small
          +"，等于几个"+p.small;
        hint="先把两个"+p.big+"都换成"+p.small+"："+k+" 加 "+k+"，再加 "+m+"。";
        hintSpeak="先把"+p.big+"换成"+k+smallSpeakUnit+p.small;
        explain=k+" 加 "+k+" 加 "+m+" 等于 "+ans+"，等于 "
          +ans+" "+p.smallUnit+p.small+"！";
        explainSpeak=k+"加"+k+"加"+m+"等于"+ans;
      }
      var rightItems=[];
      for(j=0;j<k;j++) rightItems.push(p.smallEmoji);
      return { kind:"choice", answer:ans, options:numChoiceOptions(numOptions(ans,3)),
        key:"balance|"+p.big+"|"+p.small+"|"+k+"|"+type+"|"+m,
        meta:{type:type,big:p.big,small:p.small,k:k,m:m},
        bodyHTML:balanceHTML([p.bigEmoji],rightItems,eq),
        prompt:baseDisplay+"，"+qDisplay,
        speak:baseSpeak+"，"+qSpeak,
        hint:hint, hintSpeak:hintSpeak,
        explain:explain, explainSpeak:explainSpeak,
        result:"等于 "+ans+" "+p.smallUnit+p.small+"。",
        resultSpeak:"等于"+ans+smallSpeakUnit+p.small+"。" };
    });
  }
  if(id==="logicPattern"){
    function cell(html){ return '<div class="pattern-cell">'+html+'</div>'; }
    function patternRow(cells){
      return '<div class="pattern-row'+(cells.length>=6?" compact":"")+'">'
        +cells.join("")+'<div class="pattern-cell unknown">?</div></div>';
    }
    var shapeMats=[
      {name:"红圆",s:"circle",c:"#f06449"},{name:"蓝方",s:"square",c:"#3d8bfd"},
      {name:"绿三角",s:"triangle",c:"#43c465"},{name:"黄星星",s:"star",c:"#ffb703"},
      {name:"粉爱心",s:"heart",c:"#ff6b9d"}
    ];
    var emojiMats=[
      {name:"星星",emoji:"⭐"},{name:"月亮",emoji:"🌙"},{name:"太阳",emoji:"☀️"}
    ];
    var polyNames={3:"三角形",4:"正方形",5:"五边形",6:"六边形"};
    var polyColors=["#f06449","#3d8bfd","#43c465","#ffb703","#9b5de5"];
    function matVis(mt){
      return mt.emoji?'<span class="emo" aria-hidden="true">'+mt.emoji+'</span>'
        :shapeSVG(mt.s,mt.c);
    }
    return uniqueQuestions(6, function(i){
      var type=i%3, round=Math.floor(i/3);
      if(type===0){
        var pool=Math.random()<0.5?shapeMats:emojiMats;
        var mode=choiceOf(round===0?[["A","B"],["A","A","B"],["A","B","B"]]
          :[["A","A","B"],["A","B","B"],["A","B","C"]]);
        var need=mode.indexOf("C")>=0?3:2;
        var mats=shuffle(pool).slice(0,need);
        var map={A:mats[0],B:mats[1],C:mats[2]};
        var unit=mode.map(function(x){return map[x];});
        var shown=mode.length===2?randInt(4,5):6;
        var seq=[], j;
        for(j=0;j<shown;j++) seq.push(unit[j%unit.length]);
        var ansMat=unit[shown%unit.length];
        var optMats=mats.slice();
        if(optMats.length<3){
          var distract=shuffle(pool.filter(function(mt){
            return mats.every(function(x){return x.name!==mt.name;});
          }))[0];
          optMats.push(distract);
        }
        var unitNames=unit.map(function(mt){return mt.name;}).join("、");
        var hintSpeak=unitNames+(mode.length===2?"轮流出现":"这样重复");
        return { kind:"choice", answer:ansMat.name,
          options:optMats.map(function(mt){
            return {value:mt.name,label:matVis(mt)+'<small>'+mt.name+'</small>',aria:"选"+mt.name};
          }),
          key:"logicPattern|seq|"+mode.join("")+"|"
            +mats.map(function(mt){return mt.name;}).join(",")+"|"+shown,
          meta:{type:"seq",unit:unit.map(function(mt){return mt.name;}),shown:shown},
          bodyHTML:patternRow(seq.map(function(mt){return cell(matVis(mt));})),
          prompt:seq.map(function(mt){return mt.name;}).join("、")+"，下一个是什么？",
          speak:seq.map(function(mt){return mt.name;}).join("、")+"，下一个是什么",
          hint:"规律是："+unitNames+"，这样重复。",
          hintSpeak:hintSpeak,
          explain:"下一个是"+ansMat.name+"！",
          explainSpeak:hintSpeak+"，"+ansMat.name,
          result:"下一个是"+ansMat.name+"。",
          resultSpeak:"下一个是"+ansMat.name+"。" };
      }
      if(type===1){
        var start=choiceOf([3,4]);
        var missingPos=round===0?2:choiceOf([0,1]);
        var sides=[start,start+1,start+2];
        var colors=shuffle(polyColors).slice(0,3);
        var ansSide=sides[missingPos];
        var cards=sides.map(function(sd,idx){
          return '<div class="shape-card">'+polySVG(sd,colors[idx])
            +'<div class="slabel">'+polyNames[sd]+'</div>'
            +'<div class="ssub">'+(idx===missingPos?"? 条边":sd+" 条边")+'</div></div>';
        }).join("");
        var promptParts=sides.map(function(sd,idx){
          return idx===missingPos?polyNames[sd]+"有几条边"
            :polyNames[sd]+"有 "+sd+" 条边";
        });
        var speakParts=sides.map(function(sd,idx){
          return idx===missingPos?polyNames[sd]+"有几条边"
            :polyNames[sd]+sd+"条边";
        });
        return { kind:"choice", answer:ansSide,
          options:numChoiceOptions([ansSide-1,ansSide,ansSide+1]),
          key:"logicPattern|sides|"+start+"|"+missingPos+"|"+colors.join(","),
          meta:{type:"sides",start:start,missingPos:missingPos},
          bodyHTML:'<div class="shape-trio">'+cards+'</div>',
          prompt:promptParts.join("，")+"？",
          speak:speakParts.join("，"),
          hint:"边数一个比一个多 1，也可以数一数边。",
          hintSpeak:"数一数，想一想",
          explain:polyNames[ansSide]+"有 "+ansSide+" 条边！",
          explainSpeak:polyNames[ansSide]+ansSide+"条边",
          result:polyNames[ansSide]+"有 "+ansSide+" 条边。",
          resultSpeak:polyNames[ansSide]+"有"+ansSide+"条边。" };
      }
      var mode2=round===0?["A","B"]:choiceOf([["A","A","B"],["A","B","B"]]);
      var startDir=choiceOf(["left","right"]);
      var otherDir=startDir==="left"?"right":"left";
      var unitDirs=mode2.map(function(x){return x==="A"?startDir:otherDir;});
      var shown2=mode2.length===2?randInt(4,5):6;
      var seqDirs=[], j2;
      for(j2=0;j2<shown2;j2++) seqDirs.push(unitDirs[j2%unitDirs.length]);
      var ansDir=unitDirs[shown2%unitDirs.length];
      function dirPhrase(d){ return d==="left"?"向左游":"向右游"; }
      var unitPhrases=unitDirs.map(dirPhrase).join("、");
      var hintSpeak2=unitPhrases+(mode2.length===2?"轮流出现":"这样重复");
      return { kind:"choice", answer:dirPhrase(ansDir),
        options:[
          {value:"向左游",label:fishHTML("left")+'<small>向左游</small>',aria:"选向左游"},
          {value:"向右游",label:fishHTML("right")+'<small>向右游</small>',aria:"选向右游"}
        ],
        key:"logicPattern|fish|"+mode2.join("")+"|"+startDir+"|"+shown2,
        meta:{type:"fish",unit:unitDirs,shown:shown2},
        bodyHTML:patternRow(seqDirs.map(function(d){return cell(fishHTML(d));})),
        prompt:"小鱼"+seqDirs.map(dirPhrase).join("、")+"，下一个小鱼向哪边游？",
        speak:seqDirs.map(dirPhrase).join("、")+"，向哪边游",
        hint:"规律是："+unitPhrases+"，这样重复。",
        hintSpeak:hintSpeak2,
        explain:"下一个"+dirPhrase(ansDir)+"！",
        explainSpeak:dirPhrase(ansDir),
        result:"下一个"+dirPhrase(ansDir)+"。",
        resultSpeak:"下一个"+dirPhrase(ansDir)+"。" };
    });
  }
  return [];
}

/* ================= v3.12.0 固定题库 =================
   原来每局现随机出题，可能的 speak 文本无穷多（12 个游戏穷举 6.6 万句 / 约 1.3 GB 录音，塞不进电视离线包）。
   现在每个游戏先用固定种子（math-bank-v1|游戏id）跑原有生成器，收集 ≥50 道不重复的题（按 q.key 去重）：
     - 一个「题位」= 原来一局里的第 i 题（buildQuestions 里的 i，决定难度档位 / 题型，如图形第 7、8 题是
       「哪个能滚动 / 哪个有圆圆的面」，天平 6 题依次是 plus / double / half / doublePlus / plus / doublePlus）；
     - 同一题位的题放进同一池 pools[i]，每局每池随机抽 1 题 → 每局题量、难度顺序、题型搭配与原来完全一致；
     - 网页与离线脚本 scripts/math-voice/enumerate.mjs 用同一函数、同一常量重建题库，
       所以在 Node 里枚举出的朗读文本 = 网页实际会念的文本（整句语音覆盖率 100%）。
   改 buildQuestions / buildCoutenRounds 的出题内容后，要重跑 scripts/math-voice 的枚举 + 合成 + e2e 覆盖率检查。 */
var MATH_BANK_VER = "math-bank-v1", MATH_BANK_MIN = 50, MATH_BANK_GUARD = 200;
var MATH_BANK_CACHE = {};
function mathBankSeed(str){
  var h = 2166136261;
  for(var i = 0; i < str.length; i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mathBankRng(a){
  a = a >>> 0;
  return function(){
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function mathBankFor(id){
  if(MATH_BANK_CACHE[id]) return MATH_BANK_CACHE[id];
  var saved = Math.random;
  Math.random = mathBankRng(mathBankSeed(MATH_BANK_VER + "|" + id));
  var seen = {}, pools = [], nKeys = 0, papers = 0;
  try{
    while(nKeys < MATH_BANK_MIN && papers < MATH_BANK_GUARD){
      papers++;
      var qs = (id === "couten") ? buildCoutenRounds() : buildQuestions(id);
      for(var i = 0; i < qs.length; i++){
        var q = qs[i];
        if(!q.key || seen[q.key]) continue;
        seen[q.key] = true; nKeys++;
        if(!pools[i]) pools[i] = [];
        pools[i].push(q);
      }
    }
  } finally {
    Math.random = saved;
  }
  var bank = { id: id, pools: pools, keys: nKeys, papers: papers };
  MATH_BANK_CACHE[id] = bank;
  return bank;
}
/* 每局抽题：每个题位从自己的池子里随机抽 1 题（抽题用真正的 Math.random，每局都不一样） */
function bankDraw(id){
  var bank = mathBankFor(id), out = [];
  for(var i = 0; i < bank.pools.length; i++){
    var pool = bank.pools[i];
    out.push(pool[Math.floor(Math.random() * pool.length)]);
  }
  return out;
}

