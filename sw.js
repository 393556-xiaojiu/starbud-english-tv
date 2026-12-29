/* 小九英语启蒙（原星芽英语 TV）—— 离线 Service Worker
 * 策略：安装时预缓存 precache.json 中列出的全部本地资源（同源、相对路径），
 * 之后同源 GET 请求缓存优先、网络回退；页面导航离线时回退到 index.html。
 * v3.5.1 性能优化（电视旧内核打开分类 / 翻页时 SVG 图标要等很久才显示）：
 *   1) 缓存查找改为精确 URL 匹配（去掉 ignoreSearch——旧版 WebView 的 Cache Storage
 *      在 ignoreSearch 时会逐条遍历全部 1342 项，单张图要排队等 1~3 秒）；
 *   2) 非音频的小文件（页面 / 脚本 / 样式 / 数据 / SVG 图标，合计约 1.5 MB）
 *      命中后常驻 Service Worker 内存，翻页、重进分类不再反复读闪存；
 *   3) 复用同一个 cache 句柄，减少每个请求的异步 open 开销。
 * v3.6.0 内容更新：字母例词与单词卡增加美式音标（IPA，写入 data/foundations.json 的 ipa 字段，
 *   随 app.js / styles.css / foundations.json 一起预缓存）。
 * v3.6.1 字体修复：小米电视 Android 9（WebView 66）系统字体缺少 ɪ ʌ ə ɛ ɔ ˈ ˌ 等音标字形，
 *   改为内嵌 Noto Sans 子集字体 fonts/ipa-regular.woff2 + fonts/ipa-bold.woff2（合计约 14 KB），
 *   只作用于音标元素；音频等其余资源不变，缓存名随版本升级，旧缓存会在新版本激活时自动清理。
 * v3.6.2 更名：应用名由「小九英语」改为「小九英语启蒙」（仅 index.html / manifest / app.js 的品牌文字变化）。
 * v3.7.0 图标升级：水果 50 词与身体 50 词由扁平自绘 SVG 改为实物照片 WebP（icons/emoji/p-fruit-*.webp、
 *   p-body-*.webp，400×400 白底，共 100 张约 1.3 MB）；移除 62 个旧自绘 x-fruit-*.svg / x-body-*.svg 与
 *   29 个不再使用的 Twemoji SVG，预缓存 1353 项（13 基础 + 2 字体 + 319 SVG + 100 照片 + 919 音频）。
 *   缓存名随版本升级，旧缓存会在新版本激活时自动清理。
 * v3.8.0 体验升级：句子故事答对后新增慢速英文朗读（audio/qa_*.mp3，36 条答案语音）；答对时角落礼花筒
 *   喝彩动画（icons/emoji/1f389.svg）；听读页整篇 / 单句朗读放慢到 0.8 倍（音频文件不变）。
 *   预缓存 1390 项（13 基础 + 2 字体 + 320 SVG + 100 照片 + 955 音频）。缓存名随版本升级。
 * v3.9.0 数学乐园：内置「小九数学乐园」（math/ 子目录，原 Muse 独立版），全新离线可用：
 *   - 首页大厅第 4 张卡片进入 math/index.html，「英语乐园 →」按钮回到首页；
 *   - 新增遥控方向键导航（math/assets/js/11-tv-dpad.js）、语速 1.15→1.0、文案去掉微信字样；
 *   - 预缓存新增 math/ 全部 474 项（445 语音 + 13 脚本 + 2 样式 + 1 页面 + 1 视频 + 12 图片），
 *     合计 1864 项。lib-three.min.js（约 0.9 MB）与 owl-model-data.js（约 1.1 MB）不进内存缓存，避免电视内存吃紧。
 * v3.9.1 小修：首页第 4 站数学乐园图标由 🧮 改为 🔢（小米电视 Android 9 系统字体没有 🧮 字形），其余同 v3.9.0。
 * v3.9.2 适配：math/index.html 视口 meta 由 width=device-width 改为 width=1920（电视 WebView 只有 960 CSS 像素宽，原先被放大 2 倍只露出左上角）。
 * v3.9.3 小修：数学页底部字幕条 pointer-events:none（不再挡住下方选项）+ 答对方向键高亮元素贴底时自动上滚 + 凑十法答案出现后自动滚入视野。
 * v3.10.0 听一听·选图片：选项图下方始终显示中文释义（上面题面答题前仍只显示英文）；index.html 增加 PNG 图标声明（192×192，老内核浏览器兼容）。预缓存仍为 1864 项。
 * v3.10.1 修复：未预缓存的同源页面导航（backup.html / restore.html）先走网络取真实页面，失败（离线）才回退 index.html；
 *   旧逻辑无条件回退 index.html，导致这两个工具页在 SW 接管后永远打不开（只显示应用首页）。缓存名随版本升级，预缓存仍为 1864 项。
 * v3.11.0 第 5 站 · 单词游戏屋：新增两款听音辨词小游戏「单词打地鼠」「单词大炮打气球」（10 题一局，复用 362 词与本地音频 /
 *   图片，无新增素材，预缓存仍为 1864 项）；成绩写入同一份本机存档的 games 字段（best / played / correct / bestCombo）。
 * v3.11.1 游戏听反馈：打地鼠 / 大炮的「单词模式」（英文单词题）里每个选项的英文上方同样显示对应图片（本地透明底图标，
 *   无背景色块），答对后仍补全中文；无新增素材，预缓存仍 1864 项。
 *   缓存名随版本升级，旧缓存会在新版本激活时自动清理。
 * v3.11.2 数学乐园两处修复：
 *   1) 朗读改用 Web Audio 逐段拼接（在手势里解锁 AudioContext，分段录音解码后按顺序排程播放），
 *      修复电视 WebView 下「题目只念一个数字就停」（旧版 <audio> 队列第二段 play() 被自动播放策略拒绝；
 *      首次触摸时 445 条录音批量 load() 还会打断正在播的那一段）；
 *   2) 去掉数学页所有焦点框（原生 :focus 描边 + .tv-focus 多层橙框全部透明，只保留焦点逻辑）。
 *   音频 / 图片 / 脚本数量不变，预缓存仍为 1864 项。
 * v3.11.3 游戏屋 & 图标三处改进（用户反馈）：
 *   1) 水果 50 + 身体 50 的实物照片从白底 WebP 换成透明底 PNG（icons/emoji/p-*.png，320×320 调色板 PNG 含
 *      tRNS 半透明，由 macOS Vision 前景抠图 / 白色差抠图离线生成；旧的 100 张 p-*.webp 已删除，条目数仍 1864）；
 *   2) 打地鼠 / 大炮的「单词模式」选项改为始终显示「透明底图片 + 英文单词 + 中文名字」，不再只有英文；
 *   3) 出题词库改为始终用整类全部单词（不再只限已听过的词，避免只听少数几个词时游戏反复只出那几个词）。
 * v3.11.4 游戏屋 & 颜色词库两处改进（用户反馈）：
 *   1) 大炮打气球的所有类别、所有题目（看图听音第 1/3/5… 题与单词气球第 2/4/6… 题）都固定显示
 *      「透明底图片 + 英文单词 + 中文名字」，不必等答对才出现英文（与第 2 题一致）；
 *   2) 颜色类由 12 个常用色扩到 15 个（新增 silver 银色 / beige 米色 / cyan 青色：3 个自绘圆点
 *      x-color-*.svg + 6 条语音 f_word_* / f_zh_*），总词数 362 → 365，预缓存 1864 → 1873 项
 *      （英文 1399 = 13 页面/数据 + 2 字体 + 961 音频 + 323 SVG + 100 透明底 PNG；数学仍 474 项）。
 * v3.11.5 数学乐园 8 项改进（用户反馈）：
 *   1) 数学乐园换成与英语乐园一致的深紫星空主题，首页/游戏页/猫屋/打卡重新排版（1920×1080 一屏放下）；
 *   2) 凑十法题面不再显示“9 + 5 = 10 + 4 = ?”连等式，改为 算式 + 十格框 + 1/2/3 三步分解卡片；
 *   3) 朗读按词留停顿（数字与加/减/等于之间 170ms、标点 280/420ms），不再黏成一团；
 *   4) 题面与图形选项加拼音（00-pinyin.js 新增，span.py 的 data-py 由 CSS 画出，不改 textContent）；
 *   5) 图形题去掉“左边/右边”，选项直接写图形名字；
 *   6) 立体图形由 4 种扩到 9 种（新增圆锥 / 三棱柱 / 四棱锥 / 六棱柱 / 圆台），并自动慢慢旋转；
 *   7) 答对只给“真棒！+ 结果”的简短肯定，详细解释只在答错两次后出现；
 *   8) 全部 489 条语音换成更生动的童声（xiaoyi），新增 44 条片段/整句；
 *      预缓存 1873 → 1918 项（数学 474 → 519 项：+1 脚本 00-pinyin.js +44 语音）。
 * v3.11.6 数学语音节奏修复（用户反馈“语音还是不行，变成一顿一顿的了”）：
 *   新童声录音每条自带约 0.16s 首静音 + 0.85s 尾静音（旧录音只有 0.02s / 0.04s），分段拼接时每两个词之间
 *   空近 1 秒；现解码后裁掉首尾静音（留 15ms / 50ms 余量并 5ms 淡出），整句所有段一次排到 WebAudio
 *   时间线（段长 + gap），停顿调为 词间 60ms / 算式词两侧 120ms / 逗号 240ms / 句号 360ms。
 *   仅改数学 02-voice.js，资源数量不变，预缓存仍 1918 项。
 * v3.11.7 数轴小青蛙去掉答题前答案提示（用户反馈“这个虚线都出来了，哪里还需要考虑跳到哪里”）：
 *   答题前只显示小青蛙和它站着的数字，不再画橙色跳跃虚线弧，也不在落点放“?”虚线框；
 *   小朋友自己一格一格数着拖，答对后才画出从起点到落点的虚线弧并把数字牌移到落点。
 *   仅改数学 08-game-render.js 与 base.css，资源数量不变，预缓存仍 1918 项。
 * v3.11.8 课堂标注（家长讲解题目用红笔圈画）：
 *   1) 新增 annotate.js：右下角竖排「标注 / 退出标注」「清除」工具条 + 全屏透明画布（红笔白边，
 *      支持鼠标 / 触摸书写），页面滚动时笔迹跟随内容；换题 / 换页 / 回首页自动清空（英语 scene
 *      重渲染 16 处 + 数学 renderQuestion / hideAllViews / finishGame / coutenRound 均已接入）；
 *   2) 鼠标映射：前进侧键（button 4 或 KEYCODE_FORWARD 125）开关标注；滚轮中键单击 / 右键单击
 *      （需在 TV Bro 关闭「鼠标右键返回」）或点「清除」擦掉；Esc 退出标注（不删笔迹）；
 *   3) TV Bro 把鼠标后退侧键直接当系统 Back（松手即开关顶部状态栏），无法区分单击 / 双击，
 *      网页也收不到该键，因此后退侧键保持原样弹状态栏，不用于标注 / 清除；
 *   4) 预缓存新增 ./annotate.js，1918 → 1919 项（英语 1400 + 数学 519）。缓存名随版本升级。
 * v3.11.9 数学页一屏完整 + 答题反馈换位置（用户反馈：题目要滚动才能看全，答对后的夸奖语被底部字幕条压住）：
 *   1) 根因一：annotate.js 画布在数学首页（内容高 1400px）时按 scrollHeight 设了画布尺寸，
 *      切进游戏页后画布没跟着缩小，absolute 画布仍把文档撑到 1400px，导致每个游戏都多出 300 多像素
 *      空白滚动条。现量尺寸前先把画布临时 display:none，并新增 ResizeObserver 监听 .wrap，
 *      首页 / 游戏页切换、内容变高变矮时自动重测画布（缩回 1080px），12 个游戏均一屏放下不滚动；
 *   2) 根因二：答对 / 答错反馈与「下一题」原来排在选项下方，反馈恰好落在底部黑色字幕条（#tvSubtitle）
 *      后面被遮住，「下一题」还被挤出 1080 视口。现把 #feedback、#nextBtn 移进右侧栏 #tvGameSide，
 *      反馈出现时用 .fb-on 隐藏「小提示」腾位置，夸奖语（真棒！/ 太厉害了！/ 答对啦，你真聪明！…）
 *      与「下一题」都在右侧栏内、不压字幕、不出屏幕；
 *   3) 仅改 annotate.js / math/index.html / math/assets/js/04-home-framework.js / math/assets/css/tv-layout.css，
 *      资源数量不变，预缓存仍 1919 项。缓存名随版本升级。
 * v3.11.10 常用单词两处修复（用户反馈：数字 one 第一次点不读、点别的再回来才读；只听了 1–10，选一选里却抽到 sixteen / 45 / thirty）：
 *   1) 首次点不读：stopHard() 原来在打断上一段时 removeAttribute('src') + load() 清空播放器，紧接 playFile()
 *      又设新 src + load() + play()，老旧电视 WebView 66 上换源竞态会让第一次 play() 偶发被打断 / 拒绝；
 *      现 stopHard() 只 pause() 不清源，playFile() 失败自动 120ms 后重试一次（重新设源 load() + play()），
 *      仍失败才回退到系统朗读，playWord() 末尾补 catch 兜底（去掉“正在读”、提示重听）；
 *   2) 小测只考已听词：makeWQuiz() 原来从整类 50 词随机抽题与干扰项，不看已听记录；现新增 wQuizSeenWords()
 *      过滤 seen，题池与 3 个选项都只来自已听词，至少听过 3 个词才能开测（不够时留在分类页并 toast 提示），
 *      题数 = 已听词数（最多 10 题），满分仍按 10 星累计；
 *   3) 仅改 app.src.js（重建 app.js）/ sw.js / package.json / scripts/e2e-tv.mjs，资源数量不变，预缓存仍 1919 项。缓存名随版本升级。
 * v3.11.11 数字类「听一听 · 选图片」答题前选项不再显示中文（用户反馈：题面是英文 one，选项底下却写着「一」，孩子可以对号入座照抄，不用听发音）：
 *   renderWordQuiz() 新增 showOptZh：数字类（numbers）答题前 3 个选项只留数字牌图、不写中文（「一 / 二 / 三…」），
 *   选完（对 / 错）后再照常显示中文释义；其他 7 类（动物 / 水果 / 颜色 / 人物 / 身体 / 交通 / 食物）仍按 v3.10.0
 *   答题前就显示选项中文（图 + 中文加深印象，且这些中文对零基础孩子不等于答案）。仅改 app.src.js（重建 app.js）/
 *   sw.js / package.json / scripts/e2e-tv.mjs，资源数量不变，预缓存仍 1919 项。缓存名随版本升级。
 * v3.11.12 数学乐园一屏放下 + 底部字幕条不再遮住选项（用户反馈：电视上分与合 / 图形 / 天平 / 宠物页要多页滚动，
 *   遥控没有滚动预期；底部字幕条常盖住选项，希望整体往上挪、字幕条只占最底下一条）：
 *   - 根因：电视浏览器（TVBro）顶栏 / 状态栏会占掉几十像素，实际可用视口约 1920×937（电脑是 1920×1080），
 *     math/index.html 用 width=1920 的视口，11-tv-dpad.js 只认屏内元素、遥控滚不到屏外，所以每页必须真一屏；
 *   - #tvSubtitle 改贴底小字号（bottom:6px / 30px，约 56px 高），全站内容整体上移收紧：12 个游戏页 / 宠物页 /
 *     打卡页 / 结算页在 1920×937、1920×1000、1920×1080、1366×768、1280×720 下 scrollHeight 均 ≤ 视口；
 *   - 宠物页「成长路线」「换装衣橱」从整页下方移进右栏（math/index.html），与左侧星星人一屏放下；
 *   - 分与合拖完圆片后收起圆片堆（#stageArea.split-done）给选项腾空间；凑十法凑满十后再收紧；
 *   - 顺带修复星星人图片宽度塌成 0（base.css .xing-fig 补 width:100%），成长路线 / 衣橱 / 迷你头像恢复显示；
 *   - 仅改 math/ 下 tv-layout.css / base.css / 08-game-render.js / 09-pet-star.js / index.html 与 sw.js / package.json /
 *     scripts/e2e-tv.mjs，无新增 / 删除文件，预缓存仍 1919 项。缓存名随版本升级。
 * v3.11.13 数学乐园首页一屏放下（用户反馈：「先把超一屏这个给优化掉」——v3.11.12 后首页游戏地图在 937 视口仍 1362 高、
 *   1280×720 下 896 高，遥控滚不到屏外）：
 *   - 首页左右两栏整体收紧：左栏标题 / 小任务 / 星星人卡片字号与间距缩一档；右栏 3 个分区标题更紧凑、8+4 张游戏卡
 *     改成更矮的 5 行 grid（图标 50、标题 24、说明 17px 两行、进度 15px、进度条 6px），单卡高从 209 → 144；
 *   - 12 张贴纸从 6 列 2 行改成 12 列 1 行（高 218 → 60）；「陪玩小提示」从右栏底部移出，放到两栏下方整宽一条
 *     （math/index.html），高度约 194 → 84；
 *   - 新增 @media(max-width:1500px) 首页收紧与 @media(max-width:1500px) and (max-height:820px) 矮屏再收紧一档
 *     （1280×720 / 1366×768：卡片高 114、贴纸 45、陪玩小提示 12.5px 4 行）；
 *   - 实测：1920×937 scrollHeight = 937（原 1362），内容底边 802 < 两行长字幕顶 838；1280×720 = 720（原 896），底边 619 < 647；
 *     1366×768 / 1920×1000 / 1920×1080 / 1440×900 同样一屏、无重叠、无文字截断；
 *   - 仅改 math/index.html、math/assets/css/tv-layout.css 与 sw.js / package.json / scripts/e2e-tv.mjs / README.md，
 *     无新增 / 删除文件，预缓存仍 1919 项。缓存名随版本升级。
 * v3.11.14 数学乐园移除「点数小星星」「比大小擂台」两个板块（用户反馈用不上了）：
 *   - 03-svg-catalog.js 的 GAMES 删除 count / compare 两项：首页游戏地图 8 → 6 张卡 + 逻辑大冒险 4 张卡 = 10 个游戏，
 *     贴纸图鉴 12 → 10 张（tv-layout.css 贴纸网格 12 列改 10 列），app.js 首页数学卡片副标题「10 个游戏」，
 *     math/index.html 陪玩小提示同步「10 个游戏」；07-question-bank.js / 08-game-render.js 的旧出题与渲染分支保留不用；
 *   - 已有本地进度里 count / compare 的累计答对与贴纸记录保留在 localStorage 不再展示，不影响其他游戏；
 *   - 仅改 math/assets/js/03-svg-catalog.js、math/assets/css/tv-layout.css、math/index.html、app.src.js / app.js
 *     与 sw.js / package.json / scripts/e2e-tv.mjs / README.md / math/README-WORKBUDDY.md，无增删文件，预缓存仍 1919 项。
 * v3.11.15 数学乐园「分与合」提示语防误读（用户反馈：总有「把左」两个字的语音有规律地冒出来）：
 *   - 08-game-render.js 分与合「合起来」模式的操作提示由「把左边 A 个和右边 B 个圆片…」改为
 *     「左边 A 个、右边 B 个圆片，一起拖进大篮子里合起来」——全应用运行时不再有任何以「把左」开头的可见文本
 *     （应用内朗读全部走本地录音、不朗读该提示，排查未发现应用内定时发声源；疑似电视侧系统 / 读屏朗读页面文字）；
 *   - #splitHint（分 / 合两种模式）加 aria-hidden="true"，把这条纯操作提示移出无障碍树，读屏 / 系统 TTS 不再朗读
 *     （可见文字与遥控焦点行为不变）；
 *   - 仅改 math/assets/js/08-game-render.js 与 sw.js / package.json / scripts/e2e-tv.mjs，无增删文件，预缓存仍 1919 项。
 *     缓存名随版本升级。
 * v3.11.16 英语单词小测「听一听 · 选图片」题目顺序打乱（用户反馈：截图里题目按 one→six 顺序出，
 *   「这个题目顺序要打乱，不要从one到six顺序出题。不然每题都是按顺序往下选就可以了」）：
 *   - app.src.js makeWQuiz()：原来已听词 ≤ 10 个时直接 `[...seenWords]` 按词表顺序出题（只有超过 10 个才
 *     shuffleList 后抽 10 题），现在无论听了几词都先 shuffleList(seenWords) 打乱再取前 QUIZ_SIZE（10）题；
 *     题目仍只来自已听过的词、每题 3 个选项仍从已听词里随机挑并打乱、题量/成绩/存档规则不变；
 *   - app.js 由 scripts/build-compat.mjs 重建（target chrome66，无 ?. / ??）；无新增 / 删除文件，预缓存仍 1919 项。
 * v3.11.17 「把左」音频再排查 + 电视端自动跟上新版本（用户反馈：15:54:45-55 又频繁听到「把左」）：
 *   - 复核：把 math/assets/voice 全部 489 条录音逐条转写核对，没有任何一条念「把左」（「把」v192 = 单独一个 bǎ，
 *     含「左」的 v144/147/150/153/189/190/193/195/248/411 等均与词表一致）；题库所有会朗读的文本（2401 条穷举）
 *     经分词后均走本地录音，唯一回退系统合成音的是宠物升级台词「哇，我长大啦，变成大星星啦！」，也不含「把左」；
 *     v3.11.16 运行时已无「把左」相邻文本（旧文案只存在于 v3.11.14 及更早的合起来提示）。
 *     结论：15:54:45 时 v3.11.16 尚未上线（约 15:55:30 推送），电视常驻页面未重新加载 → 仍跑旧缓存（旧提示「把左边…」）。
 *   - 08-game-render.js：分与合「分开」模式提示由「把 N 个圆片拖进两个篮子：左边篮子放 K 个…」改为
 *     「N 个圆片拖进两个篮子：左边篮子放 K 个，剩下的放右边」，界面文字彻底不再出现「把」+「左」相邻；
 *   - app.src.js（app.js 同步重建）与 math/assets/js/10-tv-remote.js：Service Worker 的 controllerchange 事件里，
 *     若「本来已有旧 SW 在管、随后被新 SW 接管」则自动刷新一次（首次安装不刷新、8 秒内只刷一次防循环），
 *     电视端不用手动强刷也能切到新版本；无增删文件，预缓存仍 1919 项。缓存名随版本升级。
 * v3.12.0 数学乐园语音改「固定题库 + 整句预生成」（用户：“数学语音不要再调拼接参数了，改整句预生成”）：
 *   - 固定题库（不改出题内容）：07-question-bank.js 末尾新增 mathBankFor(id) / bankDraw(id)——
 *     每个游戏用固定种子（math-bank-v1|<id>，FNV-1a + mulberry32）替换 Math.random 反复跑原生成器，
 *     按 q.key 去重凑够 ≥50 道不同题，并按「题位」分池（同一题位的难度 / 题型 / 题量不变）；每局每个题位随机抽 1 题；
 *     openGame 改用 bankDraw(id)（04-home-framework.js），凑十法 startCouten 改用 bankDraw("couten")（05-game-couten.js）；
 *   - 数字读法规范化：新增 01b-math-text.js 的 normalizeMathText()（10→十、2个→两个、18→十八…），查表与合成前统一生效；
 *   - 整句预生成：scripts/math-voice/enumerate.mjs 用与网页同一份题库 / 朗读规则枚举全部朗读文本（10 游戏 + 5 条夸奖 +
 *     17 条固定台词），normalizeMathText 后去重共 783 条 / 11715 字，scripts/math-voice/synth.py 用 edge-tts
 *     （zh-CN-XiaoxiaoNeural 女声老师版、语速 -5%、24kHz 48kbps 单声道）生成到 math/assets/voice/whole/w<哈希>.mp3（783 个），
 *     映射表 02b-voice-whole.js（VOICE_WHOLE 783 条）；验收脚本 scripts/math-voice/verify.mjs；
 *   - 朗读：02-voice.js 的 speak() / speakParts() 先查 VOICE_WHOLE 整句（单条直出、无分词间隙），查不到才回退旧分词拼接 / 系统 TTS；
 *     08-game-render.js markCorrect 用 speakParts([p, spRes]) 把夸奖句（5 条整句）与结果句两段连续播；
 *   - 旧 489 条片段语音与 VOICE_MAP / VOICE_SEGMENTS 保留（回退用；preloadVoices 仍只预取旧片段，整句按需加载）；
 *   - 预缓存由 1919 项增至 2704 项（数学 519 → 1304：新增 01b / 02b 两个脚本 + 783 条整句 mp3）；缓存名随版本升级。
 * v3.12.1 语音两处修复（用户：「数字那边的语音声音很小；英文这边领读模式下中文跟英文的间隔太长」）：
 *   - 英语单词领读（中文释义 → 英文 → 英文）：f_zh_* / f_word_* 原 mp3 自带约 0.2s 首静音 + 0.4~0.6s 尾静音，
 *     加上 sayPair 里 260ms / 440ms 等待，实际停顿约 1.1s / 1.04s。新增 scripts/build-audio-trim.py 量出 745 条
 *     首尾静音写进 app.src.js 的 AUDIO_TRIM 表（scripts/audio-trim.json），playFile() 播这些文件时从开始秒播到结束秒
 *     即算播完；停顿只由代码等待决定，实际约 0.33s（中文→英文）/ 0.51s（英文→英文）；
 *   - 数学乐园语音音量：02-voice.js 解码后统一做峰值安全增益 applyVoiceGain（VOICE_GAIN=1.6，约 +4 dB；每条按峰值
 *     0.97 封顶防破音，结果存入解码缓存不叠乘），电视上整句 / 旧片段都明显更响；
 *   - 无新增 / 删除预缓存文件，仍 2704 项；缓存名随版本升级。
 * 不请求任何第三方域名，不做任何遥测或上报。
 */
const CACHE_PREFIX = 'starbud-en-tv-';
const SW_VERSION = 'v3.12.1-2026-12-29';
const CACHE_NAME = CACHE_PREFIX + SW_VERSION;
const PRECACHE_URLS = './precache.json';

let cachePromise = null;
const openCache = () => cachePromise || (cachePromise = caches.open(CACHE_NAME));

// 非音频文件（HTML / JS / CSS / JSON / SVG，约 1.5 MB）命中后常驻内存；
// mp3、mp4 与数学 3D 的两个大脚本（lib-three / owl-model-data）不常驻。
const memCache = new Map();
const isMemFile = (url) => !/\.(mp3|mp4)$/i.test(url) && !/\/(lib-three\.min|owl-model-data)\.js$/i.test(url);

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const res = await fetch(PRECACHE_URLS, { cache: 'no-store' });
      if (!res.ok) throw new Error('precache.json 读取失败: ' + res.status);
      const list = await res.json();
      if (!Array.isArray(list) || list.length === 0) throw new Error('precache.json 内容为空');
      const cache = await openCache();
      await cache.addAll(list.map((u) => new URL(u, self.registration.scope).href));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // 只接管同源请求；任何第三方请求直接放行，不缓存、不转发。
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const scope = self.registration.scope;
        // 页面内跳转只用 hash（#/...），不影响请求 URL；命中 precache 的根路径或 index.html
        const mem = memCache.get(req.url);
        if (mem) return mem.clone();
        const cache = await openCache();
        const exact = await cache.match(req);
        if (exact) {
          memCache.set(req.url, exact.clone());
          return exact;
        }
        // 数学乐园（math/ 子目录）离线打开目录地址时回退到 math/index.html
        if (/\/math\/(index\.html)?$/.test(url.pathname)) {
          const mathIndex = await cache.match(new URL('./math/index.html', scope).href);
          if (mathIndex) return mathIndex;
        }
        // v3.10.1：未预缓存的同源页面（如 backup.html / restore.html）先向网络取真实页面；
        // 旧逻辑直接回退 index.html，导致这两个工具页在 SW 接管后永远打不开；离线时仍回退 index.html。
        try {
          const fresh = await fetch(req);
          if (fresh && fresh.ok) return fresh;
        } catch (err) { /* 离线：继续回退 index.html */ }
        const index = (await cache.match(new URL('./index.html', scope).href)) || (await cache.match(scope));
        if (index) return index;
        return new Response('离线且未找到缓存页面', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      })()
    );
    return;
  }

  event.respondWith(
    (async () => {
      const hit = memCache.get(req.url);
      if (hit) return hit.clone();

      const cache = await openCache();
      // 精确匹配：precache 与页面引用都是无查询串的完整 URL。
      // 旧内核在 { ignoreSearch: true } 下会遍历全部 1342 条缓存，单张图要等 1~3 秒。
      const cached = await cache.match(req);
      if (cached) {
        if (cached.ok && isMemFile(req.url)) memCache.set(req.url, cached.clone());
        return cached;
      }
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok && fresh.type === 'basic') {
          if (isMemFile(req.url)) memCache.set(req.url, fresh.clone());
          cache.put(req, fresh.clone()).catch(() => {});
        }
        return fresh;
      } catch (err) {
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })()
  );
});
