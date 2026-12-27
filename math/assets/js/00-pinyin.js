/* ============================================================
   00-pinyin.js —— v3.11.5 题面注音：汉字 → 带声调拼音（254 字，覆盖全部题面）
   普通 script、全局作用域，按 index.html 里顺序加载，勿调序。
   注音只写在 span.py 的 data-py 里，由 CSS ::before 画在汉字上方，
   不改动 textContent（题面纯文字仍是「9 加 5 等于几？」）。
   Chromium 66 红线见 README-WORKBUDDY.md。
   ============================================================ */
var PINYIN_MAP = {
  "一":"yī","三":"sān","上":"shàng","下":"xià","不":"bù","两":"liǎng","个":"gè","中":"zhōng","么":"me","也":"yě","习":"xí","了":"le","于":"yú","五":"wǔ",
  "交":"jiāo","亮":"liàng","人":"rén","什":"shén","从":"cóng","以":"yǐ","会":"huì","住":"zhù","体":"tǐ","侦":"zhēn","侧":"cè","候":"hòu","像":"xiàng","先":"xiān",
  "兔":"tù","全":"quán","六":"liù","共":"gòng","关":"guān","具":"jù","再":"zài","冰":"bīng","减":"jiǎn","几":"jǐ","出":"chū","分":"fēn","别":"bié","到":"dào",
  "前":"qián","功":"gōng","加":"jiā","动":"dòng","半":"bàn","卡":"kǎ","去":"qù","只":"zhī","叫":"jiào","可":"kě","台":"tái","右":"yòu","合":"hé","名":"míng",
  "后":"hòu","向":"xiàng","告":"gào","和":"hé","品":"pǐn","哪":"nǎ","啦":"la","四":"sì","图":"tú","圆":"yuán","在":"zài","块":"kuài","塔":"tǎ","处":"chù",
  "复":"fù","多":"duō","大":"dà","太":"tài","头":"tóu","始":"shǐ","子":"zi","字":"zì","学":"xué","完":"wán","对":"duì","小":"xiǎo","尖":"jiān","就":"jiù",
  "尺":"chǐ","层":"céng","属":"shǔ","工":"gōng","左":"zuǒ","己":"jǐ","平":"píng","序":"xù","应":"yīng","底":"dǐ","度":"dù","开":"kāi","张":"zhāng","形":"xíng",
  "往":"wǎng","律":"lǜ","心":"xīn","忘":"wàng","想":"xiǎng","慢":"màn","成":"chéng","我":"wǒ","或":"huò","手":"shǒu","找":"zhǎo","把":"bǎ","拉":"lā","拖":"tuō",
  "指":"zhǐ","按":"àn","换":"huàn","掉":"diào","排":"pái","探":"tàn","支":"zhī","数":"shǔ","文":"wén","方":"fāng","时":"shí","易":"yì","星":"xīng","是":"shì",
  "最":"zuì","月":"yuè","有":"yǒu","木":"mù","本":"běn","条":"tiáo","来":"lái","杯":"bēi","果":"guǒ","柱":"zhù","样":"yàng","根":"gēn","格":"gé","桃":"táo",
  "案":"àn","梨":"lí","棱":"léng","橘":"jú","橡":"xiàng","正":"zhèng","每":"měi","比":"bǐ","水":"shuǐ","没":"méi","流":"liú","淇":"qí","淋":"lín","游":"yóu",
  "溜":"liū","滚":"gǔn","漏":"lòu","点":"diǎn","熊":"xióng","爱":"ài","片":"piàn","物":"wù","狗":"gǒu","猫":"māo","玩":"wán","现":"xiàn","球":"qiú","瓜":"guā",
  "用":"yòng","的":"de","皮":"pí","盆":"pén","盒":"hé","看":"kàn","着":"zhe","矮":"ǎi","砖":"zhuān","积":"jī","立":"lì","站":"zhàn","笔":"bǐ","第":"dì",
  "等":"děng","筒":"tǒng","答":"dá","算":"suàn","篮":"lán","类":"lèi","粉":"fěn","紫":"zǐ","红":"hóng","纸":"zhǐ","绿":"lǜ","罐":"guàn","者":"zhě","能":"néng",
  "自":"zì","色":"sè","花":"huā","苹":"píng","菜":"cài","萄":"táo","落":"luò","葡":"pú","蓝":"lán","蔬":"shū","蕉":"jiāo","藏":"cáng","蛋":"dàn","蛙":"wā",
  "西":"xī","规":"guī","角":"jiǎo","记":"jì","诉":"sù","该":"gāi","读":"dú","谁":"shuí","起":"qǐ","越":"yuè","足":"zú","跳":"tiào","转":"zhuǎn","轮":"lún",
  "边":"biān","过":"guò","这":"zhè","进":"jìn","通":"tōng","遍":"biàn","部":"bù","都":"dōu","里":"lǐ","重":"chóng","金":"jīn","铅":"qiān","锥":"zhuī","镜":"jìng",
  "长":"cháng","闯":"chuǎng","间":"jiān","队":"duì","阳":"yáng","青":"qīng","面":"miàn","顺":"shùn","颗":"kē","题":"tí","飞":"fēi","香":"xiāng","高":"gāo","魔":"mó",
  "鱼":"yú","黄":"huáng"
};
/* 多音词按词覆盖：长 cháng、重 chóng（重复）但“一样重”读 zhòng、数 shǔ（数一数） */
var PINYIN_PHRASES = {
  "一样重": ["yī","yàng","zhòng"],
  "重复": ["chóng","fù"],
  "数一数": ["shǔ","yī","shǔ"]
};
function pinyinEscape(s){
  return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}
/* 把一句题面转成带注音的 HTML：汉字包一层 .py（data-py=拼音），数字包一层 .pn 高亮，
   其余字符（空格、标点、运算符）原样输出 */
function rubifyText(text){
  var s = String(text || ""), html = "", i = 0;
  while(i < s.length){
    var hit = null, k;
    for(k in PINYIN_PHRASES){
      if(Object.prototype.hasOwnProperty.call(PINYIN_PHRASES,k) && s.substr(i,k.length) === k){ hit = k; break; }
    }
    if(hit){
      var pys = PINYIN_PHRASES[hit];
      for(var j=0;j<hit.length;j++){
        html += '<span class="py" data-py="'+pys[j]+'">'+pinyinEscape(hit.charAt(j))+'</span>';
      }
      i += hit.length;
      continue;
    }
    var ch = s.charAt(i);
    if(PINYIN_MAP[ch]){
      html += '<span class="py" data-py="'+PINYIN_MAP[ch]+'">'+ch+'</span>';
    }else if(/[0-9]/.test(ch)){
      var num = "";
      while(i < s.length && /[0-9]/.test(s.charAt(i))){ num += s.charAt(i); i++; }
      html += '<span class="pn">'+num+'</span>';
      continue;
    }else{
      html += pinyinEscape(ch);
    }
    i++;
  }
  return html;
}
