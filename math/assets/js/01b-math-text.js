/* ============================================================
   01b-math-text.js —— 数学朗读文本规范化：数字转中文读法（v3.12.0）
   整句预生成语音的查表键与批量合成文本都用这一套规则，保证「网页查的键」=「录音读的文本」：
     "10加5等于几"        → "十加五等于几"      （10 读「十」，不读「一零」）
     "18大于0。"          → "十八大于零。"
     "1个苹果和2个橘子"   → "一个苹果和两个橘子" （2 后面跟量词读「两」）
     "100大于99。"        → "一百大于九十九。"
   普通 script、全局作用域；scripts/math-voice/*.mjs 会直接加载本文件做离线枚举。
   Chromium 66 兼容：不用可选链 / 空值合并 / 反向断言 / 具名分组 / unicode 属性转义。
   ============================================================ */
function intToChinese(n){
  var digits = "零一二三四五六七八九";
  if(typeof n !== "number" || !isFinite(n) || n < 0 || n > 999 || Math.floor(n) !== n) return String(n);
  if(n === 0) return "零";
  if(n < 10) return digits.charAt(n);
  if(n === 10) return "十";
  if(n < 20) return "十" + digits.charAt(n % 10);
  if(n < 100){
    var t = Math.floor(n / 10), o = n % 10;
    return digits.charAt(t) + "十" + (o ? digits.charAt(o) : "");
  }
  var h = Math.floor(n / 100), r = n % 100, s = digits.charAt(h) + "百";
  if(r === 0) return s;
  if(r < 10) return s + "零" + digits.charAt(r);
  s += (r < 20 ? "一十" : digits.charAt(Math.floor(r / 10)) + "十");
  if(r % 10) s += digits.charAt(r % 10);
  return s;
}
/* 2 后面紧跟这些量词时读「两」（两个 / 两只 / 两块…）；其余 2 仍读「二」 */
var MATH_MEASURE_WORDS = "个只本块支条根把颗人张头朵条件位";
function normalizeMathText(text){
  return String(text).replace(/\d+/g, function(m, off, str){
    var n = parseInt(m, 10);
    var cn = intToChinese(n);
    if(m === "2"){
      var next = str.charAt(off + m.length);
      if(next && MATH_MEASURE_WORDS.indexOf(next) >= 0) cn = "两";
    }
    return cn;
  });
}
