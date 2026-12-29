/* ============================================================
   02-voice.js —— 语音：489 条本地 mp3 映射（整句 300 + 片段 189）、分词拼接朗读（带停顿）、提示音
   v3.11.6：童声录音每条自带约 0.16s 首静音 + 0.85s 尾静音，解码后先裁掉首尾静音再拼接，
   所有段一次排到 WebAudio 时间线（段长 + gap），停顿才由 gap 精确控制、不再一顿一顿。
   v3.12.0：固定题库的整句录音（VOICE_WHOLE，见 02b-voice-whole.js，zh-CN-XiaoxiaoNeural 老师音色、语速 -5%）
   优先整句直出；查不到整句才回退下面的分词拼接 / 系统合成音。查表前先用 normalizeMathText 把数字转中文读法。
   v3.12.1：解码后统一做峰值安全增益（VOICE_GAIN，约 +4 dB）解决电视上数学语音比英语偏小的问题。
   普通 script、全局作用域，按 index.html 里顺序加载，勿调序。
   Chromium 66 红线见 README-WORKBUDDY.md。
   ============================================================ */
/* ================= 声音：语音朗读 + 提示音 ================= */
var soundOn = true, lastSpeak = "";
/* v3.11.5：全部录音改用更活泼的童声（zh-CN-XiaoyiNeural），并补充新图形/短结果句片段；查不到才回退系统合成音 */
var VOICE_MAP = {"闯关成功！小九真棒！": "./assets/voice/v001.mp3", "看一看。九加五等于几？点一点粉色的圆，跟着一起数。": "./assets/voice/v002.mp3", "10": "./assets/voice/v003.mp3", "11": "./assets/voice/v004.mp3", "12": "./assets/voice/v005.mp3", "13": "./assets/voice/v006.mp3", "14": "./assets/voice/v007.mp3", "九加五等于十四，真棒！": "./assets/voice/v008.mp3", "动动手。九加六。点一个粉色的圆，把它放进十格框的空位里，凑成十。": "./assets/voice/v009.mp3", "凑成十啦！六个粉色圆拿走一个，还剩五个。": "./assets/voice/v010.mp3", "想一想，六分成一和几？": "./assets/voice/v011.mp3", "对啦！六分成一和五。": "./assets/voice/v012.mp3", "再想一想，数一数剩下的粉色圆。": "./assets/voice/v013.mp3", "最后一步，十加五等于几？": "./assets/voice/v014.mp3", "太棒了！九和一凑成十，六分成一和五，十加五等于十五，所以九加六等于十五！": "./assets/voice/v015.mp3", "提示一下，十后面再数五个。": "./assets/voice/v016.mp3", "练一练，九加2等于几？想一想凑十法。": "./assets/voice/v017.mp3", "九加2等于11，真棒！": "./assets/voice/v018.mp3", "练一练，九加3等于几？想一想凑十法。": "./assets/voice/v019.mp3", "九加3等于12，真棒！": "./assets/voice/v020.mp3", "练一练，九加4等于几？想一想凑十法。": "./assets/voice/v021.mp3", "九加4等于13，真棒！": "./assets/voice/v022.mp3", "练一练，九加6等于几？想一想凑十法。": "./assets/voice/v023.mp3", "九加6等于15，真棒！": "./assets/voice/v024.mp3", "练一练，九加7等于几？想一想凑十法。": "./assets/voice/v025.mp3", "九加7等于16，真棒！": "./assets/voice/v026.mp3", "练一练，九加8等于几？想一想凑十法。": "./assets/voice/v027.mp3", "九加8等于17，真棒！": "./assets/voice/v028.mp3", "练一练，九加9等于几？想一想凑十法。": "./assets/voice/v029.mp3", "九加9等于18，真棒！": "./assets/voice/v030.mp3", "用凑十法想一想，九还差一凑成十。": "./assets/voice/v031.mp3", "真棒！": "./assets/voice/v032.mp3", "太厉害了！": "./assets/voice/v033.mp3", "答对啦，你真聪明！": "./assets/voice/v034.mp3", "好样的！": "./assets/voice/v035.mp3", "就是这样，继续加油！": "./assets/voice/v036.mp3", "没关系，再想一想。": "./assets/voice/v037.mp3", "数完啦！一共有几颗星星？选一选。": "./assets/voice/v038.mp3", "1": "./assets/voice/v039.mp3", "2": "./assets/voice/v040.mp3", "3": "./assets/voice/v041.mp3", "4": "./assets/voice/v042.mp3", "5": "./assets/voice/v043.mp3", "6": "./assets/voice/v044.mp3", "7": "./assets/voice/v045.mp3", "8": "./assets/voice/v046.mp3", "9": "./assets/voice/v047.mp3", "点一点星星，一颗一颗数，数完告诉我一共有几颗。": "./assets/voice/v048.mp3", "再慢慢数一遍，点过的星星上面有数字，最后一个数字就是一共有几颗。": "./assets/voice/v049.mp3", "一共有 7 颗星星，数得真仔细！": "./assets/voice/v050.mp3", "一共有 9 颗星星，数得真仔细！": "./assets/voice/v051.mp3", "一共有 6 颗星星，数得真仔细！": "./assets/voice/v052.mp3", "一共有 11 颗星星，数得真仔细！": "./assets/voice/v053.mp3", "一共有 8 颗星星，数得真仔细！": "./assets/voice/v054.mp3", "一共有 12 颗星星，数得真仔细！": "./assets/voice/v055.mp3", "比一比，6和6，哪个大？": "./assets/voice/v056.mp3", "数一数两边的圆点，或者想一想：数数的时候，越往后数的数越大。": "./assets/voice/v057.mp3", "6 和 6，一样大！": "./assets/voice/v058.mp3", "比一比，9和12，哪个大？": "./assets/voice/v059.mp3", "9 和 12，右边大！": "./assets/voice/v060.mp3", "比一比，15和11，哪个大？": "./assets/voice/v061.mp3", "15 和 11，左边大！": "./assets/voice/v062.mp3", "比一比，13和13，哪个大？": "./assets/voice/v063.mp3", "13 和 13，一样大！": "./assets/voice/v064.mp3", "比一比，7和10，哪个大？": "./assets/voice/v065.mp3", "7 和 10，右边大！": "./assets/voice/v066.mp3", "比一比，8和5，哪个大？": "./assets/voice/v067.mp3", "8 和 5，左边大！": "./assets/voice/v068.mp3", "6和4合起来是几？": "./assets/voice/v069.mp3", "先记住大数 6，再往后数 4 个。": "./assets/voice/v070.mp3", "6 和 4 合起来是 10！": "./assets/voice/v071.mp3", "10可以分成6和几？": "./assets/voice/v072.mp3", "从 6 往后数到 10，数了几个数，答案就是几。": "./assets/voice/v073.mp3", "10 分成 6 和 4，记住了吗？": "./assets/voice/v074.mp3", "8可以分成3和几？": "./assets/voice/v075.mp3", "从 3 往后数到 8，数了几个数，答案就是几。": "./assets/voice/v076.mp3", "8 分成 3 和 5，记住了吗？": "./assets/voice/v077.mp3", "7可以分成2和几？": "./assets/voice/v078.mp3", "从 2 往后数到 7，数了几个数，答案就是几。": "./assets/voice/v079.mp3", "7 分成 2 和 5，记住了吗？": "./assets/voice/v080.mp3", "9可以分成5和几？": "./assets/voice/v081.mp3", "从 5 往后数到 9，数了几个数，答案就是几。": "./assets/voice/v082.mp3", "9 分成 5 和 4，记住了吗？": "./assets/voice/v083.mp3", "4和5合起来是几？": "./assets/voice/v084.mp3", "先记住大数 5，再往后数 4 个。": "./assets/voice/v085.mp3", "4 和 5 合起来是 9！": "./assets/voice/v086.mp3", "小侦探，这个立体图形叫什么名字？": "./assets/voice/v087.mp3", "球圆溜溜的，没有平平的面，能到处滚。": "./assets/voice/v088.mp3", "这是球。球圆溜溜的，没有平平的面，能到处滚。": "./assets/voice/v089.mp3", "正方体方方正正的，每一面都是正方形，像魔方一样。": "./assets/voice/v090.mp3", "这是正方体。正方体方方正正的，每一面都是正方形，像魔方一样。": "./assets/voice/v091.mp3", "长方体长长的，像一块砖头、一个文具盒。": "./assets/voice/v092.mp3", "这是长方体。长方体长长的，像一块砖头、一个文具盒。": "./assets/voice/v093.mp3", "圆柱上下是圆圆的面，侧面能滚，像易拉罐。": "./assets/voice/v094.mp3", "这是圆柱。圆柱上下是圆圆的面，侧面能滚，像易拉罐。": "./assets/voice/v095.mp3", "数一数，这里一共有几个小正方体？可以点转一转，从另一边看。": "./assets/voice/v096.mp3", "一层一层数：先数最下面一层，再数上面一层，别漏掉藏在后面的。可以点「转一转」看看。": "./assets/voice/v097.mp3", "一共有 4 个小正方体，数对啦！": "./assets/voice/v098.mp3", "一共有 5 个小正方体，数对啦！": "./assets/voice/v099.mp3", "一共有 7 个小正方体，数对啦！": "./assets/voice/v100.mp3", "一共有 10 个小正方体，数对啦！": "./assets/voice/v101.mp3", "小青蛙站在8，向右跳5格，会落到哪个数？": "./assets/voice/v102.mp3", "从 8 开始，一格一格往右数 5 下，手指点着数。": "./assets/voice/v103.mp3", "从 8 跳 5 格，落到 13，跳得真远！": "./assets/voice/v104.mp3", "小青蛙站在9，向右跳6格，会落到哪个数？": "./assets/voice/v105.mp3", "从 9 开始，一格一格往右数 6 下，手指点着数。": "./assets/voice/v106.mp3", "从 9 跳 6 格，落到 15，跳得真远！": "./assets/voice/v107.mp3", "小青蛙站在6，向右跳3格，会落到哪个数？": "./assets/voice/v108.mp3", "从 6 开始，一格一格往右数 3 下，手指点着数。": "./assets/voice/v109.mp3", "从 6 跳 3 格，落到 9，跳得真远！": "./assets/voice/v110.mp3", "小青蛙站在3，向右跳4格，会落到哪个数？": "./assets/voice/v111.mp3", "从 3 开始，一格一格往右数 4 下，手指点着数。": "./assets/voice/v112.mp3", "从 3 跳 4 格，落到 7，跳得真远！": "./assets/voice/v113.mp3", "小青蛙站在11，向右跳4格，会落到哪个数？": "./assets/voice/v114.mp3", "从 11 开始，一格一格往右数 4 下，手指点着数。": "./assets/voice/v115.mp3", "从 11 跳 4 格，落到 15，跳得真远！": "./assets/voice/v116.mp3", "小青蛙站在13，向右跳5格，会落到哪个数？": "./assets/voice/v117.mp3", "从 13 开始，一格一格往右数 5 下，手指点着数。": "./assets/voice/v118.mp3", "从 13 跳 5 格，落到 18，跳得真远！": "./assets/voice/v119.mp3", "找规律，红圆、黄三角、红圆、黄三角，下一个应该是什么？": "./assets/voice/v120.mp3", "把规律读出来：一个红圆、一个黄三角，轮流出现。": "./assets/voice/v121.mp3", "规律是：一个红圆、一个黄三角，轮流出现。你发现啦！": "./assets/voice/v122.mp3", "找规律，蓝方块、蓝方块、绿星星，下一个应该是什么？": "./assets/voice/v123.mp3", "把规律读出来：两个蓝方块、一个绿星星，这样重复。": "./assets/voice/v124.mp3", "规律是：两个蓝方块、一个绿星星，这样重复。你发现啦！": "./assets/voice/v125.mp3", "找规律，粉爱心、红圆、红圆，下一个应该是什么？": "./assets/voice/v126.mp3", "把规律读出来：一个粉爱心、两个红圆，这样重复。": "./assets/voice/v127.mp3", "规律是：一个粉爱心、两个红圆，这样重复。你发现啦！": "./assets/voice/v128.mp3", "找规律，红圆、黄三角、蓝方块，下一个应该是什么？": "./assets/voice/v129.mp3", "把规律读出来：红、黄、蓝三个一组重复。": "./assets/voice/v130.mp3", "规律是：红、黄、蓝三个一组重复。你发现啦！": "./assets/voice/v131.mp3", "找规律，绿星星、绿星星、绿星星、黄三角，下一个应该是什么？": "./assets/voice/v132.mp3", "把规律读出来：三个绿星星、一个黄三角，这样重复。": "./assets/voice/v133.mp3", "规律是：三个绿星星、一个黄三角，这样重复。你发现啦！": "./assets/voice/v134.mp3", "找规律，黄三角、蓝方块、黄三角、蓝方块、蓝方块、黄三角，下一个应该是什么？": "./assets/voice/v135.mp3", "把规律读出来：黄三角后面蓝方块一个比一个多：1 个、2 个，下一个该 3 个。": "./assets/voice/v136.mp3", "规律是：黄三角后面蓝方块一个比一个多：1 个、2 个，下一个该 3 个。你发现啦！": "./assets/voice/v137.mp3", "8 > 5，左边大！": "./assets/voice/v138.mp3", "6 = 6，一样大！": "./assets/voice/v139.mp3", "9 < 12，右边大！": "./assets/voice/v140.mp3", "15 > 11，左边大！": "./assets/voice/v141.mp3", "7 < 10，右边大！": "./assets/voice/v142.mp3", "13 = 13，一样大！": "./assets/voice/v143.mp3", "把水果拖进左边的篮子，把动物拖进右边的篮子。": "./assets/voice/v144.mp3", "苹果香蕉是水果，小猫小狗是动物。": "./assets/voice/v145.mp3", "分对啦，水果和动物分开了！": "./assets/voice/v146.mp3", "把圆形的拖进左边的篮子，把方形的拖进右边的篮子。": "./assets/voice/v147.mp3", "圆圆的是圆形，方方的是方形。": "./assets/voice/v148.mp3", "分对啦，圆形和方形分开了！": "./assets/voice/v149.mp3", "把红色的拖进左边的篮子，把蓝色的拖进右边的篮子。": "./assets/voice/v150.mp3", "看颜色分，红色一篮，蓝色一篮。": "./assets/voice/v151.mp3", "分对啦，红色和蓝色分开了！": "./assets/voice/v152.mp3", "把会飞的拖进左边的篮子，把会游的拖进右边的篮子。": "./assets/voice/v153.mp3", "小鸟蝴蝶会飞，小鱼鸭子会游。": "./assets/voice/v154.mp3", "分对啦，会飞的和会游的分开了！": "./assets/voice/v155.mp3", "小明前面有两个人，后面有三个人，这一队一共有几个人？": "./assets/voice/v156.mp3", "别忘了把小明自己也算上。": "./assets/voice/v157.mp3", "前面两个，加小明，再加后面三个，一共六个人！": "./assets/voice/v158.mp3", "五个小朋友排队，小红排在最前面，小刚排在最后面，小红和小刚中间有几个人？": "./assets/voice/v159.mp3", "一共五个人，去掉最前面和最后面。": "./assets/voice/v160.mp3", "中间有三个人！": "./assets/voice/v161.mp3", "小猫比小狗高，小狗比小兔高，谁最高？": "./assets/voice/v162.mp3", "小猫比小狗高，小狗又比小兔高。": "./assets/voice/v163.mp3", "小猫最高！": "./assets/voice/v164.mp3", "三个盒子，红盒子比蓝盒子大，蓝盒子比黄盒子大，哪个盒子最小？": "./assets/voice/v165.mp3", "红的比蓝的大，蓝的又比黄的大。": "./assets/voice/v166.mp3", "黄盒子最小！": "./assets/voice/v167.mp3", "一个苹果和两个橘子一样重，一个苹果加一个橘子，等于几个橘子？": "./assets/voice/v168.mp3", "先把苹果换成两个橘子。": "./assets/voice/v169.mp3", "两个橘子加一个橘子，等于三个橘子！": "./assets/voice/v170.mp3", "一只小熊和三只小兔一样重，两只小熊等于几只小兔？": "./assets/voice/v171.mp3", "一只小熊换三只小兔，两只就是三加三。": "./assets/voice/v172.mp3", "两只小熊等于六只小兔！": "./assets/voice/v173.mp3", "一块橡皮和两支铅笔一样重，一块橡皮加两支铅笔，等于几支铅笔？": "./assets/voice/v174.mp3", "橡皮换成两支铅笔，再加两支。": "./assets/voice/v175.mp3", "等于四支铅笔！": "./assets/voice/v176.mp3", "一个西瓜和四个苹果一样重，半个西瓜等于几个苹果？": "./assets/voice/v177.mp3", "四个苹果分一半。": "./assets/voice/v178.mp3", "半个西瓜等于两个苹果！": "./assets/voice/v179.mp3", "红圆、蓝方、红圆、蓝方，下一个是什么？": "./assets/voice/v180.mp3", "红圆蓝方轮流出现。": "./assets/voice/v181.mp3", "下一个是红圆！": "./assets/voice/v182.mp3", "一个星星、两个月亮、一个星星、两个月亮，下一个是什么？": "./assets/voice/v183.mp3", "一个星星后面跟两个月亮，这样重复。": "./assets/voice/v184.mp3", "下一个是星星！": "./assets/voice/v185.mp3", "三角形有三条边，正方形有四条边，五边形有几条边？": "./assets/voice/v186.mp3", "名字里藏着答案，数一数。": "./assets/voice/v187.mp3", "五边形有五条边！": "./assets/voice/v188.mp3", "小鱼向左游、小鱼向右游、小鱼向左游，下一个小鱼向哪边游？": "./assets/voice/v189.mp3", "左、右、左，轮流换方向。": "./assets/voice/v190.mp3", "下一个向右游！": "./assets/voice/v191.mp3", "把": "./assets/voice/v192.mp3", "拖进左边的篮子": "./assets/voice/v193.mp3", "拖进右边的篮子": "./assets/voice/v194.mp3", "的拖进左边的篮子": "./assets/voice/v195.mp3", "的拖进右边的篮子": "./assets/voice/v196.mp3", "水果": "./assets/voice/v197.mp3", "动物": "./assets/voice/v198.mp3", "圆形": "./assets/voice/v199.mp3", "方形": "./assets/voice/v200.mp3", "红色": "./assets/voice/v201.mp3", "蓝色": "./assets/voice/v202.mp3", "绿色": "./assets/voice/v203.mp3", "黄色": "./assets/voice/v204.mp3", "会飞的": "./assets/voice/v205.mp3", "会游的": "./assets/voice/v206.mp3", "蔬菜": "./assets/voice/v207.mp3", "交通工具": "./assets/voice/v208.mp3", "学习用品": "./assets/voice/v209.mp3", "玩具": "./assets/voice/v210.mp3", "前面有": "./assets/voice/v211.mp3", "后面有": "./assets/voice/v212.mp3", "这一队一共有几个人": "./assets/voice/v213.mp3", "中间有几个人": "./assets/voice/v214.mp3", "排在最前面": "./assets/voice/v215.mp3", "排在最后面": "./assets/voice/v216.mp3", "比": "./assets/voice/v217.mp3", "高": "./assets/voice/v218.mp3", "谁最高": "./assets/voice/v219.mp3", "谁最矮": "./assets/voice/v220.mp3", "大": "./assets/voice/v221.mp3", "哪个盒子最小": "./assets/voice/v222.mp3", "哪个盒子最大": "./assets/voice/v223.mp3", "一样重": "./assets/voice/v224.mp3", "等于几个": "./assets/voice/v225.mp3", "半个": "./assets/voice/v226.mp3", "苹果": "./assets/voice/v227.mp3", "橘子": "./assets/voice/v228.mp3", "香蕉": "./assets/voice/v229.mp3", "西瓜": "./assets/voice/v230.mp3", "桃子": "./assets/voice/v231.mp3", "梨": "./assets/voice/v232.mp3", "小熊": "./assets/voice/v233.mp3", "小兔": "./assets/voice/v234.mp3", "小猫": "./assets/voice/v235.mp3", "小狗": "./assets/voice/v236.mp3", "橡皮": "./assets/voice/v237.mp3", "铅笔": "./assets/voice/v238.mp3", "尺子": "./assets/voice/v239.mp3", "本子": "./assets/voice/v240.mp3", "个": "./assets/voice/v241.mp3", "只": "./assets/voice/v242.mp3", "块": "./assets/voice/v243.mp3", "支": "./assets/voice/v244.mp3", "辆": "./assets/voice/v245.mp3", "件": "./assets/voice/v246.mp3", "下一个是什么": "./assets/voice/v247.mp3", "向左游": "./assets/voice/v248.mp3", "向右游": "./assets/voice/v249.mp3", "向哪边游": "./assets/voice/v250.mp3", "条边": "./assets/voice/v251.mp3", "有几条边": "./assets/voice/v252.mp3", "三角形": "./assets/voice/v253.mp3", "正方形": "./assets/voice/v254.mp3", "五边形": "./assets/voice/v255.mp3", "六边形": "./assets/voice/v256.mp3", "长方形": "./assets/voice/v257.mp3", "红圆": "./assets/voice/v258.mp3", "蓝方": "./assets/voice/v259.mp3", "绿三角": "./assets/voice/v260.mp3", "黄星星": "./assets/voice/v261.mp3", "粉爱心": "./assets/voice/v262.mp3", "星星": "./assets/voice/v263.mp3", "月亮": "./assets/voice/v264.mp3", "太阳": "./assets/voice/v265.mp3", "轮流出现": "./assets/voice/v266.mp3", "这样重复": "./assets/voice/v267.mp3", "分对啦": "./assets/voice/v268.mp3", "再想一想": "./assets/voice/v269.mp3", "别忘了把自己也算上": "./assets/voice/v270.mp3", "先把": "./assets/voice/v271.mp3", "换成": "./assets/voice/v272.mp3", "再加": "./assets/voice/v273.mp3", "去掉最前面和最后面": "./assets/voice/v274.mp3", "喵！我是你的小猫咪，每天陪你一起学数学！": "./assets/voice/v275.mp3", "摸摸我，好舒服呀！": "./assets/voice/v276.mp3", "小鱼干真好吃，谢谢你！": "./assets/voice/v277.mp3", "毛线球最好玩啦！": "./assets/voice/v278.mp3", "我升级啦！谢谢你陪我长大！": "./assets/voice/v279.mp3", "打卡成功！今天也进步了一点点！": "./assets/voice/v280.mp3", "连续打卡，你太厉害啦！": "./assets/voice/v281.mp3", "新衣服解锁啦，快给我穿上看看！": "./assets/voice/v282.mp3", "穿上新衣服，我漂亮吗？": "./assets/voice/v283.mp3", "做完一局，我就长大一点点！": "./assets/voice/v284.mp3", "答对啦，我的经验又涨啦！": "./assets/voice/v285.mp3", "今天还没打卡呢，我们一起做一局吧！": "./assets/voice/v286.mp3", "我有点困了，陪我玩一会儿吧！": "./assets/voice/v287.mp3", "你是我最好的朋友！": "./assets/voice/v288.mp3", "再赚一点经验，我就能升级啦！": "./assets/voice/v289.mp3", "哇，我长大啦，变成大猫咪啦！": "./assets/voice/v290.mp3", "每天进步一点点！": "./assets/voice/v291.mp3", "小鱼干不够啦，做题就能赚到哦！": "./assets/voice/v292.mp3", "这件衣服还没解锁，升级就能穿啦！": "./assets/voice/v293.mp3", "和我一起加油吧！": "./assets/voice/v294.mp3", "你真棒，我为你骄傲！": "./assets/voice/v295.mp3", "摸摸头，今天也要开心哦！": "./assets/voice/v296.mp3", "我们去做题吧，我陪着你！": "./assets/voice/v297.mp3", "打卡日历上又有小爪印啦！": "./assets/voice/v298.mp3", "哪个能滚动": "./assets/voice/v446.mp3", "哪个有圆圆的面": "./assets/voice/v447.mp3"};
/* 数字与短语片段 189 条，与整句 300 条合计 489 条，生成题靠分词拼接朗读 */
var VOICE_SEGMENTS = {"0": "./assets/voice/v299.mp3", "1": "./assets/voice/v300.mp3", "2": "./assets/voice/v301.mp3", "3": "./assets/voice/v302.mp3", "4": "./assets/voice/v303.mp3", "5": "./assets/voice/v304.mp3", "6": "./assets/voice/v305.mp3", "7": "./assets/voice/v306.mp3", "8": "./assets/voice/v307.mp3", "9": "./assets/voice/v308.mp3", "10": "./assets/voice/v309.mp3", "11": "./assets/voice/v310.mp3", "12": "./assets/voice/v311.mp3", "13": "./assets/voice/v312.mp3", "14": "./assets/voice/v313.mp3", "15": "./assets/voice/v314.mp3", "16": "./assets/voice/v315.mp3", "17": "./assets/voice/v316.mp3", "18": "./assets/voice/v317.mp3", "19": "./assets/voice/v318.mp3", "20": "./assets/voice/v319.mp3", "21": "./assets/voice/v320.mp3", "22": "./assets/voice/v321.mp3", "23": "./assets/voice/v322.mp3", "24": "./assets/voice/v323.mp3", "25": "./assets/voice/v324.mp3", "26": "./assets/voice/v325.mp3", "27": "./assets/voice/v326.mp3", "28": "./assets/voice/v327.mp3", "29": "./assets/voice/v328.mp3", "30": "./assets/voice/v329.mp3", "31": "./assets/voice/v330.mp3", "32": "./assets/voice/v331.mp3", "33": "./assets/voice/v332.mp3", "34": "./assets/voice/v333.mp3", "35": "./assets/voice/v334.mp3", "36": "./assets/voice/v335.mp3", "37": "./assets/voice/v336.mp3", "38": "./assets/voice/v337.mp3", "39": "./assets/voice/v338.mp3", "40": "./assets/voice/v339.mp3", "41": "./assets/voice/v340.mp3", "42": "./assets/voice/v341.mp3", "43": "./assets/voice/v342.mp3", "44": "./assets/voice/v343.mp3", "45": "./assets/voice/v344.mp3", "46": "./assets/voice/v345.mp3", "47": "./assets/voice/v346.mp3", "48": "./assets/voice/v347.mp3", "49": "./assets/voice/v348.mp3", "50": "./assets/voice/v349.mp3", "51": "./assets/voice/v350.mp3", "52": "./assets/voice/v351.mp3", "53": "./assets/voice/v352.mp3", "54": "./assets/voice/v353.mp3", "55": "./assets/voice/v354.mp3", "56": "./assets/voice/v355.mp3", "57": "./assets/voice/v356.mp3", "58": "./assets/voice/v357.mp3", "59": "./assets/voice/v358.mp3", "60": "./assets/voice/v359.mp3", "61": "./assets/voice/v360.mp3", "62": "./assets/voice/v361.mp3", "63": "./assets/voice/v362.mp3", "64": "./assets/voice/v363.mp3", "65": "./assets/voice/v364.mp3", "66": "./assets/voice/v365.mp3", "67": "./assets/voice/v366.mp3", "68": "./assets/voice/v367.mp3", "69": "./assets/voice/v368.mp3", "70": "./assets/voice/v369.mp3", "71": "./assets/voice/v370.mp3", "72": "./assets/voice/v371.mp3", "73": "./assets/voice/v372.mp3", "74": "./assets/voice/v373.mp3", "75": "./assets/voice/v374.mp3", "76": "./assets/voice/v375.mp3", "77": "./assets/voice/v376.mp3", "78": "./assets/voice/v377.mp3", "79": "./assets/voice/v378.mp3", "80": "./assets/voice/v379.mp3", "81": "./assets/voice/v380.mp3", "82": "./assets/voice/v381.mp3", "83": "./assets/voice/v382.mp3", "84": "./assets/voice/v383.mp3", "85": "./assets/voice/v384.mp3", "86": "./assets/voice/v385.mp3", "87": "./assets/voice/v386.mp3", "88": "./assets/voice/v387.mp3", "89": "./assets/voice/v388.mp3", "90": "./assets/voice/v389.mp3", "91": "./assets/voice/v390.mp3", "92": "./assets/voice/v391.mp3", "93": "./assets/voice/v392.mp3", "94": "./assets/voice/v393.mp3", "95": "./assets/voice/v394.mp3", "96": "./assets/voice/v395.mp3", "97": "./assets/voice/v396.mp3", "98": "./assets/voice/v397.mp3", "99": "./assets/voice/v398.mp3", "100": "./assets/voice/v399.mp3", "加": "./assets/voice/v400.mp3", "减": "./assets/voice/v401.mp3", "等于几": "./assets/voice/v402.mp3", "等于": "./assets/voice/v403.mp3", "和": "./assets/voice/v404.mp3", "合起来是几": "./assets/voice/v405.mp3", "可以分成": "./assets/voice/v406.mp3", "和几": "./assets/voice/v407.mp3", "一共有几颗": "./assets/voice/v408.mp3", "一共有几个": "./assets/voice/v409.mp3", "哪个大": "./assets/voice/v410.mp3", "左边大": "./assets/voice/v411.mp3", "右边大": "./assets/voice/v412.mp3", "一样大": "./assets/voice/v413.mp3", "向前跳": "./assets/voice/v414.mp3", "向右跳": "./assets/voice/v415.mp3", "格": "./assets/voice/v416.mp3", "会落到哪个数": "./assets/voice/v417.mp3", "站在": "./assets/voice/v418.mp3", "比一比": "./assets/voice/v419.mp3", "数一数": "./assets/voice/v420.mp3", "想一想": "./assets/voice/v421.mp3", "再想一想": "./assets/voice/v422.mp3", "下一个是什么": "./assets/voice/v423.mp3", "找规律": "./assets/voice/v424.mp3", "前面有": "./assets/voice/v425.mp3", "后面有": "./assets/voice/v426.mp3", "个人": "./assets/voice/v427.mp3", "这一队一共有几个人": "./assets/voice/v428.mp3", "谁最高": "./assets/voice/v429.mp3", "哪个最小": "./assets/voice/v430.mp3", "一样重": "./assets/voice/v431.mp3", "等于几个": "./assets/voice/v432.mp3", "分成": "./assets/voice/v433.mp3", "凑成十": "./assets/voice/v434.mp3", "还剩几个": "./assets/voice/v435.mp3", "第一题": "./assets/voice/v436.mp3", "第二题": "./assets/voice/v437.mp3", "第三题": "./assets/voice/v438.mp3", "第四题": "./assets/voice/v439.mp3", "第五题": "./assets/voice/v440.mp3", "第六题": "./assets/voice/v441.mp3", "第七题": "./assets/voice/v442.mp3", "第八题": "./assets/voice/v443.mp3", "第九题": "./assets/voice/v444.mp3", "第十题": "./assets/voice/v445.mp3", "一共有": "./assets/voice/v448.mp3", "颗": "./assets/voice/v449.mp3", "大于": "./assets/voice/v450.mp3", "小于": "./assets/voice/v451.mp3", "两边一样大": "./assets/voice/v452.mp3", "这是": "./assets/voice/v453.mp3", "圆锥": "./assets/voice/v454.mp3", "三棱柱": "./assets/voice/v455.mp3", "四棱锥": "./assets/voice/v456.mp3", "六棱柱": "./assets/voice/v457.mp3", "圆台": "./assets/voice/v458.mp3", "正方体": "./assets/voice/v459.mp3", "长方体": "./assets/voice/v460.mp3", "圆柱": "./assets/voice/v461.mp3", "球": "./assets/voice/v462.mp3", "能滚动": "./assets/voice/v463.mp3", "有圆圆的面": "./assets/voice/v464.mp3", "转一转": "./assets/voice/v465.mp3", "全部分对啦": "./assets/voice/v466.mp3", "最高": "./assets/voice/v467.mp3", "最矮": "./assets/voice/v468.mp3", "最大": "./assets/voice/v469.mp3", "最小": "./assets/voice/v470.mp3", "红盒子": "./assets/voice/v471.mp3", "蓝盒子": "./assets/voice/v472.mp3", "绿盒子": "./assets/voice/v473.mp3", "黄盒子": "./assets/voice/v474.mp3", "下一个是": "./assets/voice/v475.mp3", "有": "./assets/voice/v476.mp3", "蓝圆": "./assets/voice/v477.mp3", "黄三角": "./assets/voice/v478.mp3", "蓝方块": "./assets/voice/v479.mp3", "紫方块": "./assets/voice/v480.mp3", "绿星星": "./assets/voice/v481.mp3", "红爱心": "./assets/voice/v482.mp3", "葡萄": "./assets/voice/v483.mp3", "爱心": "./assets/voice/v484.mp3", "小鱼": "./assets/voice/v485.mp3", "小花": "./assets/voice/v486.mp3", "足球": "./assets/voice/v487.mp3", "中间有": "./assets/voice/v488.mp3", "下一个": "./assets/voice/v489.mp3"};
var VOICE_PREFIXES = ["真棒！", "太厉害了！", "答对啦，你真聪明！", "好样的！", "就是这样，继续加油！", "没关系，再想一想。"];
/* ---------- v3.11.2 播放引擎：Web Audio 逐段拼接 ----------
   旧版用 <audio> 队列：第一段播完在 onended 里再 play() 下一段，电视 WebView/Chrome 的
   “必须由用户手势触发播放”策略会拒绝第二段（NotAllowedError），所以只念出一个数字就停；
   且首次触摸时 preload 对全部 445 条录音批量 load()，会打断正在播放的那一段。
   现在：在手势里同步解锁 AudioContext，录音取回并解码后按顺序排程播放。 */
var voiceCtx = null, voiceNode = null, voiceNodes = [], voiceQueue = [], voiceGen = 0;
var voiceBufCache = {}, voiceRawCache = {}, voiceFetching = {};
var voiceAudio = null, voiceAudioCache = {};
var voicePreloaded = false, lastSpeakParts = null;
/* v3.9.0：1.15 语速对六岁孩子偏快，改为正常语速 1.0（保持音调） */
var VOICE_RATE = 1.0;
/* v3.11.6：裁剪余量与停顿表（裁剪后段间空白 = 本段尾 50ms + 下段头 15ms + gap） */
var VOICE_TRIM_HEAD = 0.015, VOICE_TRIM_TAIL = 0.05;
var VOICE_GAP_BASE = 60, VOICE_GAP_OP = 120;
/* v3.12.1：数学语音整体偏小（电视上比英语那边低一截），解码后统一放大：每条最多 VOICE_GAIN 倍，
   再按峰值封顶到 0.97（留 0.03 余量）防止破音；结果直接存进解码缓存，重复播放不会叠乘 */
var VOICE_GAIN = 1.6;
function ensureVoiceCtx(){
  if(!voiceCtx){
    var AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return null;
    try{ voiceCtx = new AC(); }catch(e){ return null; }
  }
  if(voiceCtx.state === "suspended"){ try{ voiceCtx.resume(); }catch(e){} }
  return voiceCtx;
}
function loadVoiceRaw(src, cb){
  if(voiceRawCache[src]){ cb(voiceRawCache[src]); return; }
  if(voiceFetching[src]){ voiceFetching[src].push(cb); return; }
  voiceFetching[src] = [cb];
  function finish(raw){
    var list = voiceFetching[src] || []; voiceFetching[src] = null;
    if(raw) voiceRawCache[src] = raw;
    for(var i=0;i<list.length;i++){ try{ list[i](raw); }catch(e){} }
  }
  try{
    var xhr = new XMLHttpRequest();
    xhr.open("GET", src, true);
    xhr.responseType = "arraybuffer";
    xhr.onload = function(){
      var ok = (xhr.status === 200 || xhr.status === 0) && xhr.response && xhr.response.byteLength > 0;
      finish(ok ? xhr.response : null);
    };
    xhr.onerror = function(){ finish(null); };
    xhr.onabort = function(){ finish(null); };
    xhr.send();
  }catch(e){ finish(null); }
}
/* v3.11.6：裁掉录音首尾静音（5ms 一帧估 RMS，阈值取峰值 3%；两端各留 15ms / 50ms 并 5ms 淡出防爆音）。
   新童声录音每条首 0.16s + 尾 0.85s 静音，不裁会让每两个词之间空近 1 秒，听着就是一顿一顿。 */
function trimVoiceBuffer(ctx, buf){
  try{
    var sr = buf.sampleRate, chN = buf.numberOfChannels, ch0 = buf.getChannelData(0);
    var n = ch0.length, win = Math.round(sr * 0.005), i, k, s, v;
    if(n <= win * 4) return buf;
    var peak = 0;
    for(i = 0; i < n; i += 4){ v = ch0[i] < 0 ? -ch0[i] : ch0[i]; if(v > peak) peak = v; }
    if(peak < 0.01) return buf;
    var thr = peak * 0.03, first = -1, last = -1;
    for(i = 0; i + win <= n; i += win){
      var sum = 0;
      for(k = i; k < i + win; k += 2){ s = ch0[k]; sum += s * s; }
      if(Math.sqrt(sum / (win / 2)) > thr){ if(first < 0) first = i; last = i + win; }
    }
    if(first < 0) return buf;
    var start = Math.max(0, first - Math.round(VOICE_TRIM_HEAD * sr));
    var end = Math.min(n, last + Math.round(VOICE_TRIM_TAIL * sr));
    if(end - start >= n - Math.round(sr * 0.08)) return buf;
    var out = ctx.createBuffer(chN, end - start, sr);
    var fade = Math.min(Math.round(sr * 0.005), Math.floor((end - start) / 4));
    for(var c = 0; c < chN; c++){
      var srcCh = c === 0 ? ch0 : buf.getChannelData(c);
      var dst = out.getChannelData(c);
      dst.set(srcCh.subarray(start, end));
      for(k = 0; k < fade; k++){
        dst[k] *= k / fade;
        dst[dst.length - 1 - k] *= k / fade;
      }
    }
    return out;
  }catch(e){ return buf; }
}
function applyVoiceGain(ctx, buf){
  if(VOICE_GAIN <= 1) return buf;
  try{
    var chN = buf.numberOfChannels, n = buf.length, c, i, ch;
    if(!n) return buf;
    var pk = 0;
    for(c = 0; c < chN; c++){
      ch = buf.getChannelData(c);
      for(i = 0; i < n; i++){ var v = ch[i]; if(v < 0) v = -v; if(v > pk) pk = v; }
    }
    if(pk < 0.0001) return buf;
    var g = VOICE_GAIN;
    if(pk * g > 0.97) g = 0.97 / pk;
    if(g <= 1.001) return buf;
    var out = ctx.createBuffer(chN, n, buf.sampleRate);
    for(c = 0; c < chN; c++){
      var src = buf.getChannelData(c), dst = out.getChannelData(c);
      for(i = 0; i < n; i++) dst[i] = src[i] * g;
    }
    return out;
  }catch(e){ return buf; }
}
function getVoiceBuffer(src, gen, cb){
  if(voiceBufCache[src]){ cb(voiceBufCache[src]); return; }
  var ctx = ensureVoiceCtx();
  if(!ctx){ cb(null); return; }
  loadVoiceRaw(src, function(raw){
    if(gen !== voiceGen){ cb(null); return; }
    if(!raw){ cb(null); return; }
    if(voiceBufCache[src]){ cb(voiceBufCache[src]); return; }
    var settled = false;
    function done(buf){
      if(settled) return; settled = true;
      if(buf){ try{ buf = trimVoiceBuffer(ctx, buf); }catch(e){} }
      if(buf){ try{ buf = applyVoiceGain(ctx, buf); }catch(e){} }
      if(buf){ voiceBufCache[src] = buf; cb(buf); } else cb(null);
    }
    try{
      var p = ctx.decodeAudioData(raw.slice(0), done, function(){ done(null); });
      if(p && p.then) p.then(function(b){ done(b); }, function(){ done(null); });
    }catch(e){ done(null); }
  });
}
/* 旧版预加载曾用 <audio>.load() 批量预热，会在播放中途触发 load 打断当前段；
   现在改为后台分批取回录音数据（只缓存原始数据，不打断播放），首次朗读再解码并缓存 */
function preloadVoices(){
  if(voicePreloaded) return;
  voicePreloaded = true;
  var srcs = [], seen = {};
  [VOICE_MAP, VOICE_SEGMENTS].forEach(function(m){
    for(var k in m){
      if(Object.prototype.hasOwnProperty.call(m,k) && !seen[m[k]]){ seen[m[k]] = 1; srcs.push(m[k]); }
    }
  });
  var i = 0;
  function chunk(){
    var end = Math.min(i+24, srcs.length);
    for(; i<end; i++){
      var src = srcs[i];
      if(voiceBufCache[src] || voiceRawCache[src] || voiceFetching[src]) continue;
      loadVoiceRaw(src, function(){});
    }
    if(i < srcs.length) setTimeout(chunk, 120);
  }
  chunk();
}
document.addEventListener("pointerdown", preloadVoices, { once:true });
document.addEventListener("touchstart", preloadVoices, { once:true, passive:true });

function getVoiceAudio(src){
  if(!voiceAudioCache[src]){
    var a = new Audio();
    a.preload = "auto";
    a.src = src;
    voiceAudioCache[src] = a;
  }
  return voiceAudioCache[src];
}
function stopVoice(){
  voiceGen++; voiceQueue = [];
  for(var i = 0; i < voiceNodes.length; i++){
    var sn = voiceNodes[i];
    try{ sn.onended = null; }catch(e){}
    try{ sn.stop(0); }catch(e){}
    try{ sn.disconnect(); }catch(e){}
  }
  voiceNodes = []; voiceNode = null;
  if(voiceAudio){ try{ voiceAudio.onended = null; voiceAudio.pause(); voiceAudio.currentTime = 0; }catch(e){} voiceAudio = null; }
  try{ if("speechSynthesis" in window) window.speechSynthesis.cancel(); }catch(e){}
}
/* 没有 WebAudio 时的兜底：<audio> 逐段连播（现代浏览器均支持 WebAudio，基本不会走到） */
function playLegacyQueue(list, gen){
  if(gen !== voiceGen || !soundOn) return;
  var item = list.shift();
  if(!item) return;
  var src = item.src || item;
  var a = getVoiceAudio(src);
  voiceAudio = a;
  a.onended = function(){ playLegacyQueue(list, gen); };
  a.onerror = function(){ playLegacyQueue(list, gen); };
  a.onplay = function(){ a.playbackRate = VOICE_RATE; };
  try{ a.currentTime = 0; }catch(e){}
  a.playbackRate = VOICE_RATE;
  if("preservesPitch" in a) a.preservesPitch = true;
  try{ var p = a.play(); if(p && p.catch) p.catch(function(){}); }catch(e){}
}
/* v3.11.6：一次把所有段按「段长 + gap」排在 WebAudio 时间线上，不再等 onended → setTimeout 逐段接力
   （老电视事件循环延迟会让每段起点忽长忽短）；录音首尾静音已在解码时裁掉，停顿只由 gap 决定 */
function chainVoice(ctx, bufs, gen){
  if(gen !== voiceGen || !soundOn) return;
  if(!bufs || !bufs.length) return;
  if(ctx.state === "suspended"){ try{ ctx.resume(); }catch(e){} }
  var t = ctx.currentTime + 0.04;
  for(var i = 0; i < bufs.length; i++){
    var item = bufs[i];
    if(!item || !item.buf) continue;
    try{
      var node = ctx.createBufferSource();
      node.buffer = item.buf;
      node.playbackRate.value = VOICE_RATE;
      node.connect(ctx.destination);
      node.start(t);
      voiceNodes.push(node);
      voiceNode = node;
      t += (item.buf.duration / VOICE_RATE) + (item.gap || 0) / 1000;
    }catch(e){}
  }
}
function playVoiceQueue(gen){
  if(gen !== voiceGen || !soundOn) return;
  var list = voiceQueue.slice(); voiceQueue = [];
  if(!list.length) return;
  var ctx = ensureVoiceCtx();
  if(!ctx){ playLegacyQueue(list, gen); return; }
  var bufs = new Array(list.length), pending = list.length;
  for(var i=0;i<list.length;i++){
    (function(idx){
      getVoiceBuffer(list[idx].src, gen, function(buf){
        if(gen !== voiceGen) return;
        bufs[idx] = buf;
        pending--;
        if(pending === 0){
          var play = [];
          for(var k=0;k<bufs.length;k++) if(bufs[k]) play.push({ buf: bufs[k], gap: list[k].gap || 0 });
          if(play.length) chainVoice(ctx, play, gen);
        }
      });
    })(i);
  }
}
function speakFallback(text){
  try{
    if(!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = "zh-CN"; u.rate = 1.0; u.pitch = 1.1;
    var voices = window.speechSynthesis.getVoices() || [];
    for(var i=0;i<voices.length;i++){
      if(voices[i].lang && voices[i].lang.toLowerCase().indexOf("zh")===0){ u.voice = voices[i]; break; }
    }
    window.speechSynthesis.speak(u);
  }catch(e){}
}
/* 分词拼接：整句命中优先；否则按最长匹配切数字与短语片段，段间按停顿表留白连播；
   切不出的才回退系统合成音。数字优先用片段录音，保证拼句音色一致。 */
var VOICE_KEYS = (function(){
  var seen={}, keys=[];
  [VOICE_MAP, VOICE_SEGMENTS].forEach(function(m){
    for(var k in m) if(Object.prototype.hasOwnProperty.call(m,k) && !seen[k]){ seen[k]=true; keys.push(k); }
  });
  keys.sort(function(a,b){ return b.length-a.length; });
  return keys;
})();
function voiceSrcFor(key){
  if(/^\d+$/.test(key) && VOICE_SEGMENTS[key]) return VOICE_SEGMENTS[key];
  return VOICE_MAP[key] || VOICE_SEGMENTS[key];
}
/* v3.11.6：返回 [{src, gap}]，gap 是这一段播完后要留的停顿毫秒数（录音已裁掉首尾静音）。
   裁剪余量本身已带 ~65ms 空白，所以：算式词（加/减/等于…）两侧 gap 120ms、
   相邻数字 90ms、其余词间 60ms；逗号顿号 240ms，句号问号感叹号 360ms。 */
var VOICE_OPS = {"加":1,"减":1,"等于":1,"等于几":1,"大于":1,"小于":1,"和":1,"分成":1,"可以分成":1,"合起来是几":1};
function voicePauseFor(ch){
  if(ch==="，"||ch==="、"||ch==="；"||ch==="："||ch===",") return 240;
  if(ch==="。"||ch==="！"||ch==="？"||ch==="!"||ch==="?") return 360;
  return 0;
}
function tokenizeVoice(text){
  var items=[], i=0, pending=0, prevTok="";
  while(i<text.length){
    var matched=null;
    for(var j=0;j<VOICE_KEYS.length;j++){
      var k=VOICE_KEYS[j];
      if(k.length<=text.length-i && text.substr(i,k.length)===k){ matched=k; break; }
    }
    if(matched){
      if(items.length){
        var g = VOICE_GAP_BASE;
        if(VOICE_OPS[prevTok] || VOICE_OPS[matched]) g = VOICE_GAP_OP;
        else if(/^\d+$/.test(prevTok) && /^\d+$/.test(matched)) g = 90;
        if(pending > g) g = pending;
        items[items.length-1].gap = g;
      }
      items.push({ src: voiceSrcFor(matched), gap: 0 });
      prevTok = matched; pending = 0; i += matched.length;
    } else {
      var pg = voicePauseFor(text[i]);
      if(pg > pending) pending = pg;
      if(pg===0 && " \t\n·…—-「」『』()（）".indexOf(text[i])<0) return null;
      i++;
    }
  }
  return items.length?items:null;
}
/* ---------- v3.12.0：整句预生成语音优先 ----------
   VOICE_WHOLE（02b-voice-whole.js，构建脚本 scripts/math-voice/enumerate.mjs 生成）以「规范化读法文本」为键：
     原句 "18大于0。" → 查表键 "十八大于零。" → ./assets/voice/whole/wXXXXXXXX.mp3
   命中整句 → 一条录音直出（不再逐词拼接）；未命中 → 回退旧的分词拼接 tokenizeVoice（再不行才系统合成音）。 */
function wholeVoiceSrc(text){
  if(typeof VOICE_WHOLE === "undefined" || !VOICE_WHOLE) return "";
  var key = (typeof normalizeMathText === "function") ? normalizeMathText(text) : String(text);
  return VOICE_WHOLE[key] || "";
}
function voiceUnitsFor(text){
  var w = wholeVoiceSrc(text);
  if(w) return [{ src: w, gap: 0 }];
  return tokenizeVoice(text);
}
/* 立即播放：新的一句立刻打断旧队列，不等待、不延时 */
function speak(text){
  lastSpeak = text;
  lastSpeakParts = null;
  stopVoice();
  if(!soundOn) return;
  ensureVoiceCtx();   /* 同步在用户手势调用栈里解锁 AudioContext */
  preloadVoices();
  var parts = voiceUnitsFor(text);
  if(parts){ voiceQueue = parts.slice(); playVoiceQueue(voiceGen); }
  else speakFallback(text);
}
/* 按顺序连播多段（parts 里写台词原文即可：每段先查整句表，查不到再分词拼接） */
function speakParts(parts, displayText){
  lastSpeak = displayText || "";
  lastSpeakParts = parts.slice();
  stopVoice();
  if(!soundOn) return;
  ensureVoiceCtx();
  preloadVoices();
  var q = [];
  for(var i = 0; i < parts.length; i++){
    var units = voiceUnitsFor(parts[i]);
    if(units && units.length){
      for(var j = 0; j < units.length; j++){
        var gap = units[j].gap || 0;
        if(j === units.length - 1 && gap < VOICE_GAP_BASE) gap = VOICE_GAP_BASE;
        q.push({ src: units[j].src, gap: gap });
      }
    } else {
      /* 整句表与分词都查不到：沿用旧逻辑（按原文当 src，取不到音频就跳过这一段） */
      q.push({ src: voiceSrcFor(parts[i]) || parts[i], gap: VOICE_GAP_BASE });
    }
  }
  voiceQueue = q;
  playVoiceQueue(voiceGen);
}
function replaySpeak(){
  if(lastSpeakParts && lastSpeakParts.length) speakParts(lastSpeakParts, lastSpeak);
  else if(lastSpeak) speak(lastSpeak);
}
var audioCtx = null;
function tone(freq, delay, dur){
  if(!soundOn) return;
  try{
    if(!audioCtx) audioCtx = new (window.AudioContext||window.webkitAudioContext)();
    if(audioCtx.state==="suspended") audioCtx.resume();
    var t = audioCtx.currentTime + (delay||0);
    var o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type="sine"; o.frequency.value=freq;
    g.gain.setValueAtTime(0.0001,t);
    g.gain.exponentialRampToValueAtTime(0.18,t+0.02);
    g.gain.exponentialRampToValueAtTime(0.0001,t+(dur||0.25));
    o.connect(g); g.connect(audioCtx.destination);
    o.start(t); o.stop(t+(dur||0.25)+0.05);
  }catch(e){}
}
function soundGood(){ tone(659,0,.22); tone(784,.12,.22); tone(1047,.24,.4); }
function soundTap(){ tone(880,0,.12); }
function soundHint(){ tone(392,0,.2); tone(330,.14,.28); }

