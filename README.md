# 小九英语启蒙（Xiaojiu English TV）

> 原名「星芽英语 TV」，v3.5.0 更名为「小九英语」，**v3.6.2 更名为「小九英语启蒙」**（页面标题 / 启动屏 / 品牌栏 / 提示栏 / manifest / 图标 aria-label 同步）；程序图标 / 头像换成小九的照片（`icons/icon.svg`、`icons/icon-192.png`、`icons/icon-512.png`；应用内左上角品牌标志与启动屏同步换成头像）。仓库地址、存档键 `starbud-english-tv-v1`、离线缓存前缀 `starbud-en-tv-`、全局变量 `STARBUD_EMOJI` 等技术标识保持不变，老用户的学习进度与离线缓存可直接沿用。

为**电视大屏 + 遥控器**设计的零基础启蒙应用（v3.10.1 四站式：英语三站 + 内置数学乐园，**中文在前、英文在后**）。纯静态网页，零第三方运行时依赖，
可直接在电视浏览器里打开，也可作为 Android TV / Tizen / webOS 网页应用的测试版本。

- **在线版（GitHub Pages）**：<https://393556-xiaojiu.github.io/starbud-english-tv/>
  （仓库 <https://github.com/393556-xiaojiu/starbud-english-tv>；HTTPS 下 Service Worker 生效，首次打开后可离线使用）
- **v3.1.1 / v3.1.2 电视兼容**：`app.js` 由 `app.src.js` 经 esbuild 降级到 Chrome / WebView 66 语法（去掉 `?.` / `??`），
  CSS 去掉了旧内核不支持的 flex `gap` 与 `inset`（改为相邻外边距与四方向定位）；舞台缩放改以 `visualViewport` 为准并在加载后多次补算（修复电视 WebView 首屏只放大露出中间的问题）；电视字体缺字的 🧸 换成 🐻。可在电视自带旧内核（如小米电视 Android 9 的系统 WebView 66）运行；
  v3.1.2 又把超过 128px 的大图表情改为本地 Twemoji SVG（`icons/emoji/`），修复电视上“苹果图空白”的问题；
  v3.2.0 将句子故事「看图选一选」改成零基础也能懂的方式：**中文直接提问**（如颜色题只问“红色是哪个？”）+ 把答对那个图片放到题干圆底上 + 底部选项只留纯文字（Red / Blue / Green），并配 46 条中文题干语音（自动朗读与「🔊 再听一遍」都播中文）；
  v3.2.1 按用户要求去掉全站所有黄色焦点框（`.focusable:focus` 金色描边与各控件的 `:focus` 金色光晕 / 放大），焦点与按键逻辑不变，画面更干净
  v3.3.0 题库扩充（用户反馈“这个题库太少了，比如动物才 6 个？增加到 50 吧，水果这些也是。除了颜色只要些常用的就可以了”）：单词从 8 类 × 6 = 48 词扩到 **8 类 356 词** —— 动物、水果、数字、人物（原“家人”，中文改“人物”/英文 `People`）、身体、交通、食物 7 类各 50 个常用词，颜色保留 6 个常用色（红黄蓝绿紫粉）不扩；分类页从 3×2 改为 **5×2 每页 10 张卡 + 翻页条**（首末页禁用，行首 / 行尾按方向键自动翻页）；小测每轮从本类随机抽 **10 题**（颜色 6 题）、成绩 10 星；系统表情不够用的 116 个新词 / 新数字改用**自绘扁平 SVG 图标**（`icons/emoji/x-*.svg`：11–50 号牌 40、水果 29、人物 14、身体部位 33）；自编音频扩到 **754 条**（390 英文 + 364 中文释义），离线缓存共 **1328 项**
  v3.4.0 颜色扩充（用户反馈“颜色加到12个常用的吧”）：颜色类从 6 个常用色扩到 **12 个常用色**（红 / 黄 / 蓝 / 绿 / 紫 / 粉 + 橙 orange / 黑 black / 白 white / 棕 brown / 灰 gray / 金 gold），8 类总词数 **362 词**；颜色分类页变为 **2 页**（第 1 页 10 张卡、第 2 页 2 张卡，翻页条「第 1 / 2 页 · 第 1–10 个词」/「第 2 / 2 页 · 第 11–12 个词」）；颜色小测改为从 12 色随机抽 **10 题**、满分 **10 星**（不再是 6 题 6 星）；新增 3 个自绘圆点图标（`x-color-white.svg` / `x-color-gray.svg` / `x-color-gold.svg`，自绘图标共 119 个）与 Twemoji 圆点 🟠 `1f7e0` / ⚫ `26ab` / 🟤 `1f7e4`；新增 11 条自编音频（5 条英文 + 6 条中文，其中颜色 orange 的“橙色”单独用 `f_zh_orange-color.mp3`，与水果 orange“橙子”的 `f_zh_orange.mp3` 互不串音），自编音频共 **765 条**（395 英文 + 370 中文），离线缓存 **1342 项**
  v3.4.1 省内存小优化（用户反馈“主页图标可以动，题目里面的就不要动了，耗内存吧”）：大厅三张章节卡的图标、单词书 8 类分类图标、字母页例词、单词卡大图都**继续带动画**；小测「听一听 · 选图片」题目里的 3 张选项大图（`.wq-emoji`，170px）**不再加 `anim-*` 动画类**，改为完全静止，省掉旧电视 WebView 上 3 层大图同时无限动画的合成 / 重绘开销；第 3 站「看图选一选」的题干圆图原本就静止，未改动。只改了 `app.src.js` 一行模板（`class="wq-emoji anim-${opt.anim}"` → `class="wq-emoji"`）并重建 `app.js`，缓存名 `v3.4.1-2026-12-27`（预缓存仍 1342 项，资源零增删、无新增请求）
  v3.5.0 改名 + 换头像（用户要求“程序图标头像换成这个，名字改成小九英语”）：应用名从「星芽英语 TV」改为 **「小九英语」**（页面标题、品牌栏「小九英语 / XIAOJIU ENGLISH · TV」、启动屏、底部提示栏「小九英语 · 电视版」、`noscript`、`manifest.webmanifest` 的 `name` / `short_name`、`index.html` 的 `meta description` 同步）；程序图标换成小九戴头盔的照片——`icons/icon-192.png`（192×192）、`icons/icon-512.png`（512×512）由原图方形裁切（头盔 + 脸居中）缩放生成，`icons/icon.svg` 为 512 画布圆角（rx=112）内嵌 JPEG 头像 + 暖黄描边（favicon）；应用内左上角品牌标志与启动屏圆球由 🌱 换成同一头像（`<img src="icons/icon-192.png">`，CSS `object-fit: cover` 圆角 / 圆形裁剪，启动屏文案改「正在准备，马上开始…」）；缓存名 `v3.5.0-2026-12-27`（预缓存仍 1342 项，图标沿用原文件名、数量零增删）
  v3.5.1 电视图标显示慢的修复（用户反馈“很多图片都没显示出来”）：定位到 Service Worker 每次查缓存都带 `{ ignoreSearch: true }`，旧版 WebView 的 Cache Storage 在这种查法下会逐条遍历全部 1342 项才开始比对，一台小米电视上打开动物分类 15 秒只显示 4 / 10 张图、要 30 秒才全部出现。改 `sw.js` 三处：① 缓存查找改为**精确 URL 匹配**（去掉 `ignoreSearch`；页面内跳转只用 hash 不影响请求 URL，导航仍精确命中根路径 / `index.html` 并保留回退）；② 非音频的小文件（页面 / 脚本 / 样式 / 数据 / SVG 图标，合计约 1.5 MB）命中后**常驻 Service Worker 内存**（`memCache` + `Response.clone()`），翻页、重进分类、重复打开不再反复读闪存（mp3 不常驻）；③ 复用同一个 cache 句柄（`openCache()`）。`precache.json` 仍 1342 项、资源零增删，缓存名 `v3.5.1-2026-12-27`（`package.json` 3.5.1）。电视实测：点进动物分类 3 秒 10 张图全部显示，翻到动物第 2 页 3 秒全出，颜色第 1 页 10 张与翻页后 gray / gold 2 秒全出（此前 15 秒 4 张 / 30 秒 10 张）
  v3.6.0 加美式音标（用户原话“底下这个monkey改成音标吧，我可以纠正下下发音，因为我对发音也不是很专业”，并选择「英文下方加音标（推荐）」「美式音标（推荐）」）：字母页例词（`.le-word` 与 `.le-zh` 之间，半透明药丸、40px）与单词卡（`.word-en` 与 `.word-zh` 之间，淡紫小药丸、21px）都在英文下方、中文上方显示 `/…/` 美式音标（如 monkey `/ˈmʌŋki/`、apple `/ˈæpəl/`、thirteen `/ˌθɝˈtin/`、high-speed train `/ˈhaɪ ˈspid ˈtreɪn/`）；数据写入 `data/foundations.json`（version 3，26 个字母例词 + 362 个单词共 388 条全部带 `ipa` 字段），映射表 `scripts/ipa-map.json`（369 个不重复词）由 `scripts/build-ipa-map.cjs` 从 **CMU Pronouncing Dictionary**（`cmu-pronouncing-dictionary`，BSD 风格许可）的 ARPA 音素本地转成美式 IPA 并人工校对 15 个特殊词（orange / moped / yo-yo / UFO / chestnut / croissant 等），重音按“每个单词只保留一个主重音 ˈ，主重音前的次重音 ˌ 保留（ˌθɝˈtin、ˌkæŋɡəˈru）、主重音后的次重音省略（ˈθɝdi、ˈstrɔbɛri），多词短语每个词各自保留 ˈ”整理；原有拼写、发音、动画、小测、进度全部不变，题目选项不加音标；**不新增任何资源文件**（缓存仍 1342 项，音标随 `foundations.json` / `app.js` / `styles.css` 一起预缓存，断网也显示），缓存名 `v3.6.0-2026-12-27`（`package.json` 3.6.0）
  v3.6.1 电视音标缺字修复（小米电视 Android 9 · WebView 66 实测 v3.6.0：单词卡音标里 `ɪ ʌ ə ɛ ɔ ˈ ˌ` 等字形全部显示为空白，如 monkey 只剩 `/ m ŋki/`、dog 只剩 `/ d g/`——电视系统字体不含这些 IPA 字形）：新增**内嵌音标字体** `fonts/ipa-regular.woff2`（7220 B）与 `fonts/ipa-bold.woff2`（7200 B），由 **Noto Sans**（Regular / Bold，SIL OFL 1.1，许可见 `fonts/OFL.txt`）用 fontTools 子集化为 WOFF2，只含音标字符 + 英文字母 + 斜杠共 46 个字符；`styles.css` 顶部 `@font-face` 声明 `"Xiaojiu IPA"`（400 / 700，`font-display: block`），仅 `.le-ipa > span` 与 `.word-ipa` 的 `font-family` 以 `"Xiaojiu IPA"` 开头（其余文字仍用系统字体）；`scripts/build-foundations.mjs` 把两个字体加入预缓存清单，`precache.json` 1342 → **1344 项**；`sw.js` `SW_VERSION = 'v3.6.1-2026-12-27'`、`package.json` 3.6.1；音标数据、界面位置 / 字号 / 颜色、拼写、发音、动画、小测、进度全部不变。端到端 **228 项全部通过**（`audit/starbud-e2e-v3.16.log`，`EXIT=0`）：新增 3 项（两个 woff2 文件 200 且 wOF2 魔数合法、每个 4–20 KB、`fonts/OFL.txt` 200；`styles.css` 含 `@font-face` 且两处音标规则以 `"Xiaojiu IPA"` 开头；页面内 `document.fonts` 中 400 / 700 两套字体均为 loaded 且可测量 `/ˈmʌŋki/`），缓存计数断言改为 1344 项 + 字体文件在列、缓存名改为 `starbud-en-tv-v3.6.1-2026-12-27`。电视实测（小米电视 / TVBro 3.2.0，等新 SW 预缓存完整后重启）：动物第 1 页 10 张卡音标 `/ˈkæt/ /ˈdɔɡ/ /ˈpɪɡ/ /ˈdʌk/ /ˈræbət/ /ˈɛləfənt/ /ˈlaɪən/ /ˈtaɪɡɚ/ /ˈpændə/ /ˈmʌŋki/` 全部字形完整清晰、药丸位置 / 大小不变（同一页 v3.6.0 缺字对比见 `.workbuddy/tv-debug/v360-tv-06-animals.png`），截图 `.workbuddy/tv-debug/v361-tv-02-animals.png`（动物第 1 页）、`v361-tv-02-crop.png`（放大）、`v361-tv-03-letter-a.png`（字母 A 页大号 `/ˈæpəl/` 药丸）
  v3.6.2 更名「小九英语启蒙」（用户要求“名字改成小九英语启蒙”）：应用名由「小九英语」改为 **「小九英语启蒙」**——`index.html`（`<title>小九英语启蒙</title>`、启动屏 `<h1>小九英语启蒙</h1>`、提示栏「小九英语启蒙 · 电视版」、`noscript`、`meta description`）、`app.src.js` / `app.js` 两处品牌栏文字（「小九英语启蒙 / XIAOJIU ENGLISH · TV」）、`manifest.webmanifest` `name` / `short_name`、`icons/icon.svg` `aria-label`、`sw.js` / `styles.css` / `app.src.js` 头部注释与 `package.json` `description`；英文副标题 `XIAOJIU ENGLISH · TV`、图标头像、存档键、缓存前缀均不变，原有学习进度保留；`app.js` 重建（84338 → 84666 字符，chrome66）；`sw.js` `SW_VERSION = 'v3.6.2-2026-12-27'`（缓存名 `starbud-en-tv-v3.6.2-2026-12-27`）/ `package.json` 3.6.2；预缓存仍 1344 项。端到端 **229 项全部通过**（`audit/starbud-e2e-v3.17.log`，`EXIT=0`）：更新 v3.5.0 更名断言为新名称并新增 1 项断言核对新名称在页面 / 品牌栏 / 提示栏 / manifest / 图标中的全部出现点，且页面 / 脚本 / 清单 / 图标中不再残留旧名「小九英语」（后面未跟“启蒙”）。

  v3.7.0 水果与身体 100 词改为实物照片（用户：“这个水果图片不太行啊，都长差不多啊。能不能生成实物物品的照片啊，然后这个器官也要改，比如眉毛就显示眉毛，鼻子就鼻子。”）：水果 50 + 身体 50 词图标由自绘 SVG（`x:fruit-*` / `x:body-*`）改为 400×400 写实照片 WebP（`icons/emoji/p-fruit-*.webp`、`p-body-*.webp`，quality 82，100 张约 1.19 MB）；图标键新增 `p:<fruit|body>-<slug>`；旧水果 / 身体自绘 SVG 已删除；`precache.json` 1353 项，`sw.js` `v3.7.0-2026-12-27`、`package.json` 3.7.0；端到端 **231 项全过**（`audit/starbud-e2e-v3.18.log`）。
  v3.8.0 故事答对朗读 + 听读慢速 + 答对喝彩（用户：“故事这边，选了正确的，要来个英文朗读，加深读音啊。第二张图在读句子的时候，语速要慢一点，对新手不友好。然后所有选对的时候，能不能来个喝彩的动画效果，就是图一左下角那个喝彩喷出来的动画效果”）：① 新增 `scripts/build-answer-audio.mjs` 合成 36 条答案英文语音 `audio/qa_<answer>.mp3`（en-US-AvaNeural，-10%，96kbps，约 0.5 MB），故事练习答对后 `playQuizAnswerAudio()` 朗读正确答案，答错不读；② 听读页整篇 / 单句朗读放慢到 0.8 倍（`STORY_RATE = 0.8`，`playFile()` / `say()` 增加 `rate` 参数并保持音调），提示改为“（慢速）”与“听一听 · 慢速跟读”；③ 新增 `celebrate()` 答对喝彩动画（左右下角 Twemoji 礼花筒 `icons/emoji/1f389.svg` + 32 片彩纸，纯 CSS 动画，2300 ms 后自动移除 DOM，`prefers-reduced-motion` 下隐藏），故事练习与单词小测答对时触发；预缓存 **1390 项**（+36 条 `qa_*.mp3`、+1 个 `1f389.svg`），`sw.js` `v3.8.0-2026-12-27`、`package.json` 3.8.0；端到端 **242 项全过**（`audit/starbud-e2e-v3.19.log`）。
  v3.9.0 内置数学乐园（用户：“这个是muse做好的数学板块，你先看看有没有可以优化或丰富的地方，先进行修改，然后再加到这个应用进去”）：① 原 Muse 独立版（`math-space.zip`，12 MB / 474 个文件）整体迁入 `math/` 子目录，作为应用第 4 站，纯静态随 Service Worker 预缓存离线可用；② 电视适配：新增遥控方向键导航 `math/assets/js/11-tv-dpad.js`（方向键移动橙色高亮 `.tv-focus`，OK 触发点击，可拖拽圆片 / 分类卡片合成 `pointerdown → pointerup` 轻点，立体图形画布与小青蛙上方向键保留旋转 / 移动、OK 离开），顶部新增“英语乐园 →”按钮回 `../index.html`；③ 针对孩子的优化：语音语速 `VOICE_RATE` 1.15 → 1.0、去掉“星星人视频 v9”调试字样、家长提示里的“微信 / 手机静音”改成电视遥控器音量；④ 英语首页大厅改为 4 张章节卡并新增“第 4 站 · 动脑筋 · 数学乐园”（读取数学本机存档 `xiaojiu-math-v1` 显示累计答对与星星，点击 `goto-math` 进入 `math/index.html`），`renderLobby()` / 点击分发同步支持；⑤ 顺手修正 v3.8.0 右侧礼花筒未水平镜像的问题（`.cheer-popper.r` 改用 `cheerPopR` 关键帧内 `scaleX(-1)`）；预缓存 **1864 项**（英语 1390 + 数学 474），`sw.js` `v3.9.3-2026-12-27`、`package.json` 3.9.3；端到端 **255 项全过**（`audit/starbud-e2e-v3.20.log`）。v3.9.1 小修：电视实测发现小米电视 Android 9 系统字体没有 🧮 字形（第 4 站图标显示为空白块），改为 🔢（Emoji 1.0，Twemoji `1f522.svg` 同款），SW 缓存名随之升到 `v3.9.3-2026-12-27`。v3.9.2：电视实测发现数学页在 TVBro（WebView 66）里被放大 2 倍、只露出左上角——原因是页面 `viewport` 写的是 `width=device-width`，而电视浏览器的 CSS 视口只有 960px 宽（设计稿按 1920px 写死）；改为 `width=1920` 后整页按设计稿等比缩小显示，桌面浏览器忽略该 meta 不受影响。v3.9.3：数学页底部字幕条加 `pointer-events:none`（不再挡住下方选项）、方向键高亮元素贴近底边时自动上滚、凑十法答案区出现后自动滚入视野（`box.scrollIntoView({ block: 'nearest' })`）。
  v3.10.0 听一听 · 选图片选项图下方显示中文释义（用户：“这个底下图片可以把文字标出来，加深印象。你是不是可以先出最小可运行版本，确认OK了再进行迭代？”，并纠正“应该要改成中文的描述才是啊。上面题目里只显示英文是对的”）：`renderWordQuiz()` 选项 `.wq-emoji` 下方 `.wq-word` 的内容由「答题后才显示英文名」改为**始终显示该选项的中文释义**（`esc(opt.zh)`，40px 深紫粗体，如 foot→脚、wrist→手腕、knee→膝盖；答题前也显示）；题面 `.quiz-q` 答题前仍只显示英文大字、不显示也不朗读中文，答完后才出现「下巴 · chin」与释义句，反馈逻辑、朗读音频、计分与存档均不变；`index.html` 补 `<link rel="icon" type="image/png" sizes="192x192">` 与 `<link rel="apple-touch-icon" sizes="192x192">`（指向 `icons/icon-192.png` 小九头像，兼容老内核浏览器 / 新收藏快捷方式的 PNG 图标识别）；端到端 **255 项全过**（`audit/starbud-e2e-v3.22.log`，小测相关断言全部改为中文释义校验），专项探针 6/6、截图 `audit/starbud-shots-v3/25e-wq-labels-mvp.png`（题目 chin → 下巴 / 头发 / 眼睛）、`25f-wq-labels-mvp-answered.png`（答后 下巴 · chin）；预缓存仍 **1864 项**，`sw.js` `v3.10.0-2026-12-27`、`package.json` 3.10.0。
  v3.10.1 修复进度备份 / 恢复工具页（代码审查 + 实测发现的 3 个真实 bug）：① `sw.js` 导航拦截旧逻辑对任何未预缓存的同源页面一律回退 `index.html`，导致 `backup.html` / `restore.html` 在 Service Worker 接管后（应用打开过一次就接管）永远打不开、只显示首页 → 改为这类导航先走网络取真实页面，仅离线 / 失败时才回退 `index.html`；② `backup.html` 在 1080p 电视上 2700+ 字符的备份码会被 `overflow:hidden` 裁掉后半段 → 改为按实际能放下的字符数二分分页（每页约 1976 字符、1080p 下 2 页），按遥控器 ◀ ▶ 或点击方框翻页，提示语与页码「第 1 / 2 页」同步显示；③ `restore.html` 统计修正：字母 / 单词记录实际挂在 `foundations` 下，旧代码误读顶层导致恒显示「字母记录 0 个 / 已听单词 0 个」→ 改为正确统计（实测「字母记录 4 个 / 已听单词 56 个」），同时容忍复制恢复码时带入的换行 / 空格；缓存名升级为 `v3.10.1-2026-12-27`，预缓存仍 1864 项，`package.json` 3.10.1；端到端 **258 项全过**（新增 3 项 v3.10.1 断言，`audit/starbud-e2e-v3.23.log`）。

- 适用对象：英语零基础的孩子（界面与提示语按 6 岁左右儿童设计，家长可陪同）
- 学习路线（首页大厅四张章节卡，由易到难）：
  1. **第 1 站 · 字母乐园**：26 个字母单独一章，A–Z 逐个大字卡，按「字母名 → 例词 → 中文意思」（如 A → apple → 苹果）朗读，例词配大图动画（弹跳 / 摇摆 / 旋转等）与**美式音标**（v3.6.0，例词下方小药丸如 `/ˈæpəl/`），26 格进度条；
  2. **第 2 站 · 常用单词**：8 类共 **362 个常用词**——动物、水果、数字、人物、身体、交通、食物各 50 个，颜色 12 个常用色（红 / 黄 / 蓝 / 绿 / 紫 / 粉 / 橙 / 黑 / 白 / 棕 / 灰 / 金）；大图表情动画 + 英文下方美式音标小药丸（v3.6.0，如 monkey `/ˈmʌŋki/`）+ 中文释义 + 先读中文意思、再读两遍英文，每页 10 张卡（5×2）+ 翻页；「听一听 · 选图片」每轮随机抽 10 题三选一小测（题面大字中英对照，孩子只需听中文、看图片，不靠认字也不靠听懂英文）；
  3. **第 3 站 · 句子故事（进阶）**：20 节 L1 课程（听整篇 / 单句点读 / 隐藏中文 / 看图选一选 / 拼单词），复用自开源项目 Magic English Buddy（仅限非商业，见文末许可）。「看图选一选」按零基础重新设计：题干是**中文小问题**（颜色 / 人物 / 心情…），题目上方圆底里放着对应图片，下面只留英文单词文字选项、不带图标，孩子看图听中文就能选。
  4. **第 4 站 · 数学乐园（v3.9.0，内置 `math/` 子页面）**：一年级数学 · 12 个游戏（凑十法闯关、点数小星星、比大小擂台、分与合、图形小侦探、搭积木数一数、数轴小青蛙、找规律、分类小管家、排队推理、天平代换、图形推理，每样 50+ 题随机抽题）+ 星星人小屋养成 + 每日打卡，445 条中文讲解语音全部本地离线；遥控方向键移动橙色高亮、OK 确认，左上角“英语乐园 →”一键回英语首页。
- 运行要求：任何支持 ES2020 与 HTML5 Audio 的浏览器；推荐 1920×1080 或 1280×720 横屏电视
- 离线能力：首次加载后由 Service Worker 缓存全部 **1864 项**资源——英语 1390 项（13 个页面 / 数据 / 图标 / 说明文件 + 2 个内嵌音标字体 `fonts/ipa-regular.woff2` / `fonts/ipa-bold.woff2`（合计约 14 KB）+ 955 条 MP3：108 条上游故事音频 + 26 条自编字母名 + 369 条自编单词 / 例词英文 + 370 条自编中文释义 + 46 条故事题中文题干 + 36 条故事答案英文 `qa_*.mp3` + 320 个本地 SVG（263 个 Twemoji 含礼花筒 `1f389.svg` + 57 个自绘 `x-*.svg`：数字 11–50 号牌 40、人物 14、白 / 灰 / 金圆点 3）+ 100 张水果 / 身体实物照片 WebP（`p-fruit-*.webp`、`p-body-*.webp`，400×400））+ 内置数学乐园 `math/` 474 项（1 个页面 + 13 个脚本 + 2 个样式 + 445 条中文语音 + 1 个星星人视频 + 12 张图片），断网可继续学习、可玩数学

## 一、怎么运行（测试阶段：电脑浏览器 + 电视浏览器）

> 不要直接双击 `index.html`（`file://` 下浏览器会拦截脚本读取 JSON 和 Service Worker），必须通过本地 HTTP 服务打开。

在本目录执行任意一个静态服务器命令：

```bash
# 方式 A：Python（macOS / Linux 自带）
cd apps/starbud-english-tv
python3 -m http.server 8099 --bind 0.0.0.0

# 方式 B：Node（无需安装依赖）
npx --yes serve -l 8099 .
```

- 电脑浏览器测试：打开 <http://127.0.0.1:8099/>
- 同一 Wi-Fi 下的电视 / 手机 / 平板测试：打开 `http://<电脑的局域网IP>:8099/`（例如 `http://192.168.1.20:8099/`）。
  macOS 可在「系统设置 → 网络 → Wi-Fi → 详细信息」查看 IP；建议在路由器里给电脑固定 IP。
- 电脑防火墙如弹窗，请允许「入站连接」。
- 用电视自带浏览器或电视上安装的 Chrome / Edge / 当贝桌面浏览器打开上面的地址即可；
  用电视遥控器的方向键、确定键、返回键操作。
- 键盘调试等价按键：方向键移动，`Enter` 确认，`Esc` / `Backspace` 返回。

### 局域网 HTTP 的两个注意点

1. **Service Worker 离线缓存只在 `localhost` / `127.0.0.1` 或 HTTPS 下生效**。电脑本机测试可以离线用；
   电视通过 `http://192.168.x.x:8099` 访问时页面照常可用，但不会注册离线缓存（代码已做协议判断并静默跳过）。
   需要电视端离线，请把本目录放到任意 HTTPS 静态托管（如 GitHub Pages / Cloudflare Pages / 自有 Nginx + 证书）。
2. 电视浏览器对 MP3 与 `speechSynthesis` 的支持各不相同。自编字母 / 单词 / 中文释义音频与上游课程音频统一为 MP3 格式，
   浏览器不能解码时会自动回退到系统朗读（英文用 `en-US`，中文用 `zh-CN`）；仍失败才提示「电视浏览器暂时无法播放声音，请检查音量或换用 Chrome / Edge 浏览器」，不影响做题与进度保存（需要会用 Chrome / Edge 以外的浏览器时，建议先实测声音）。

> 如果之前打开过旧版本（含 v3.9.3 及更早），浏览器会自动更新到 v3.10.1（Service Worker 缓存名升级为 `v3.10.1-2026-12-27` 并清理旧缓存）；升级后第一次打开需要重新预缓存 1864 项资源（英语 1390 项 + 数学 474 项，约 30 MB，Wi-Fi 下几秒钟；电视旧内核约需 3–6 分钟），请稍等片刻再开始玩；
> 若仍看到旧界面或听到旧声音，请强制刷新一次（`Ctrl/Cmd + Shift + R`），让新的 Service Worker 接管并预缓存全部自然语音。
>
> **电视自带浏览器太旧时**：实测小米电视（MiTV-ANSP0，Android 9）自带 Chrome 只有 50 版（2016 年），不支持本应用的现代 CSS / JS，
> 页面会白屏。两种办法：① 在电视上装一个使用系统 WebView 的电视浏览器（实测开源 **TVBro 3.2.0** 可用，见第六节）；
> ② 直接用电视打开上面的 GitHub Pages 在线版（电脑无需开机）。

## 二、功能与遥控器交互

| 页面 | 功能 | 遥控器操作 |
| --- | --- | --- |
| 首页（大厅） | 左侧主按钮「推荐下一步」+ 26 字母 / 362 单词 / 20 课进度统计（章节卡文案「8 类 · 362 个单词」）；右侧三张章节卡（字母乐园 → 常用单词 → 句子故事） | 方向键移动（v3.2.1 起不再画黄色焦点框，按键逻辑不变），OK 进入；`→` 切到章节卡，`←→` 在章节卡间切换 |
| 字母乐园（字母表） | 7 列 × 4 行 26 个字母格（已认识打 ✓），底部「从 Xx 开始」 | 方向键在网格内移动（行尾停住不跳出），OK 进入字母页 |
| 字母详情页 | 巨幅 `A a` + 例词大图（🍎 apple 苹果）+ CSS 动画；进入自动按「字母名 → 例词英文 → 中文意思」（A → apple → 苹果）朗读，例词读完图片弹跳；26 格进度条；发音小提示 + 底栏显示本次朗读顺序 | `OK` 听一听（按同样顺序重播）；`←→` 切换「上一个 / 下一个字母」；最后一个字母后按钮变「学完啦 · 去学单词」 |
| 单词书 | 8 类配色卡（动物 / 水果 / 颜色 / 数字 / 人物 / 身体 / 交通 / 食物；7 类各 50 词、颜色 12 词），每类进度「已听 x / 50（颜色 x / 12）」与最好星数「⭐ 小测最好 x / 10」 | 方向键选类，OK 进入；默认焦点在第一个未听完的分类 |
| 单词分类页 | **5 × 2 每页 10 张**大字单词卡（7 类各 50 词分 5 页，颜色 12 词分 2 页：第 1 页 10 张、第 2 页 2 张）：大图表情动画 + 英文 + 中文 + 状态（🔊 按 OK 听中文和英文 / 🔊 正在读：猫 → cat / ✓ 听过了）；顶栏「已听 x / 50（颜色 x / 12）」「⭐ 小测 x / 10」；网格上方翻页条「◀ 上一页 · 第 1 / 5 页 · 第 1–10 个词 · 下一页 ▶」（首末页按钮置灰禁用；格子多时英文长词自动缩字号，如 high-speed train 25px） | 方向键在 5×2 网格内移动；**行尾再按 `→` 自动翻到下一页同一行，行首再按 `←` 翻回上一页**；`↑` 到翻页条（`←→` 选「上一页 / 下一页」按钮、OK 翻页，翻页后焦点落在该页第一个未听词，没有未听词则落在第一张）；OK 按「中文意思 → 英文 → 英文」朗读；`↓` 到底栏「🧩 听一听 · 选图片」；进入分类时自动定位到第一个未听词所在的页 |
| 听一听 · 选图片（小测） | 每轮 **10 题**三选一（从本类 50 词随机抽 10 题不重复，颜色类从 12 色随机抽 10 题；干扰项也从全类随机抽 2 个）：**答题前题面只显示英文大字（不显示也不朗读中文，避免直接报答案）**，进入自动只读 1 遍英文；**v3.10.0 起每个选项图下方始终显示该选项的中文释义**（答题前也显示，看图认词加深印象：如 chin→下巴、hair→头发、eyes→眼睛）；**选完后**题面才出现中文「猫 · cat」与释义“cat 就是「猫」”；答对绿框 ✓、答错标出正确项与错选项 | `←→` 选项，OK 确认；反馈后 OK 下一题；`🔊 再听一遍（英文）` 只重播英文 |
| 单词成绩页 | 彩带 + 星星（10 颗，颜色也为 10 颗）+ 答对数 + 新纪录（按最好成绩存 `bestStars`）；两行按钮：第一行「下一类：… →」（最后一类为「回单词书 →」），第二行「🔄 再练一次 / 📖 再听一遍单词 / 🏠 返回主页」；默认焦点「下一类」 | OK 去下一类 / 回单词书；`↓` 到第二行选再练一次 / 再听一遍单词 / 返回主页（回 `#/home` 首页大厅）；方向键选其他按钮 |
| 句子故事（第 3 站） | 原 v1 首页：20 张课程卡片（5×4），学习进度与推荐 | 同 v1：方向键移动，OK 进入 |
| 听读页 | 整篇连播 / 单句点读；逐词高亮；中文译文一键隐藏 | OK 播放 / 停止整篇；段落卡 OK 听单句；OK 切换隐藏中文；OK 开始练习 |
| 练习页 | 看图选一选：中文问题（如“红色是哪个？”）+ 题干圆底大图（答对的那个图标，本地 Twemoji SVG）+ 3 个**纯文字**英文选项卡（Red / Blue / Green，无图标），进入自动播中文题干语音；或拼一拼单词（字母瓦片） | ←→ 选择，OK 确认；反馈后 OK 下一题；「🔊 再听一遍」重播中文题干 |
| 成绩页（故事） | 星星、彩带、答对数、下一课入口、再练一次、课程地图 | OK 下一课；方向键选其他按钮 |
| 全局 | 方向键空间导航；`OK` 确认；`Esc` / `Backspace` 按层级返回（字母页→字母表→首页；单词分类→单词书→首页；听一听小测 / 单词成绩→单词分类；故事课程→故事地图→首页）；进度存 `localStorage`（键 `starbud-english-tv-v1`，v2 结构兼容 v1 旧数据，v3 沿用同一存档）；PWA 离线 | — |

- 所有表情动画（`.anim-sway/bounce/swing/float/wiggle/pulse/pop/spin/drive`）在 `prefers-reduced-motion: reduce` 下会自动停用；播放单词时动画会加快、图片放大弹跳。
- 字母与单词进度写入 `foundations`：`letters.{id}.{seen, seenAt}`、`words.{catId}.{seen[], bestStars, attempts, total}`；句子故事仍写 `progress.{lessonId}`，三者共存于同一存档；读取时逐项类型校验，损坏内容自动忽略或回退为空进度。

界面按 1920×1080 设计舞台制作，通过 `transform: scale()` 等比适配任意横屏分辨率（1280×720 时缩放为 0.667），
并带底部常驻按键提示条。

## 三、目录结构

```
starbud-english-tv/
├── index.html              入口页（1920×1080 舞台）
├── styles.css              10-foot TV 视觉样式（含 v3 大厅 / 字母 / 单词 / 5×2 翻页 / 小测样式与动画 keyframes）
├── app.src.js              全部交互逻辑源码（原生 JS，无依赖；改代码改这里）
├── app.js                  由 app.src.js 经 esbuild 转译（目标 chrome66）生成，请勿手改
├── manifest.webmanifest    PWA 清单
├── sw.js                   离线 Service Worker（预缓存 + 同源缓存优先 + 小文件内存缓存 + math/ 目录离线回退，版本 v3.10.1-2026-12-27；未预缓存的同源页面导航先走网络、离线才回退 index.html）
├── backup.html             进度备份小工具（把本机 localStorage 显示成恢复码，不参与预缓存、不联网上传；v3.10.1 起长码按 1080p 自动分页，◀ ▶ 翻页拍照）
├── restore.html            进度恢复小工具（restore.html#<恢复码> 写入 localStorage 后跳回首页；换浏览器 / 重装时用；v3.10.1 起容忍码中空白并正确统计字母 / 单词）
├── package.json            devDependencies：esbuild（仅重新生成 app.js 时需要）
├── precache.json           预缓存清单（1864 项：英语 1390 项［13 个基础文件 / 数据 / 图标 / 说明文件 + 2 个内嵌音标字体 woff2 + 955 条 mp3（108 条上游 + 26 条 f_letter + 369 条 f_word + 370 条 f_zh + 46 条 q_zh + 36 条 qa_ 答案英文）+ 320 个 SVG（263 个 Twemoji + 57 个自绘 x-*.svg）+ 100 张实物照片 WebP］+ 数学乐园 math/ 474 项［1 页面 + 13 脚本 + 2 样式 + 445 语音 mp3 + 1 视频 mp4 + 12 图片］）
├── math/                   内置「小九数学乐园」（v3.9.0 由 Muse 独立版 math-space.zip 迁入，纯静态离线可用）
│   ├── index.html          数学乐园首页（1920×1080 电视布局：游戏地图 / 逻辑大冒险 / 贴纸图鉴 / 星星人小屋 / 每日打卡）
│   ├── assets/css/         base.css + tv-layout.css（电视横屏重排）
│   ├── assets/js/          01-core … 10-tv-remote.js（原版 10 个模块，10 号已加“英语乐园 →”按钮）+ 11-tv-dpad.js（v3.9.0 遥控方向键导航）+ lib-three.min.js / owl-model-data.js（3D 星星人，不常驻内存缓存）
│   ├── assets/voice/       445 条中文讲解语音（v001–v445.mp3）
│   ├── assets/img|cat/     12 张图片（封面 / 星星人 / 8 件装扮 WebP 等）
│   └── assets/video/       video-1.mp4 星星人动画（不自动播放，点按播放 / 暂停）
├── data/lessons.json       20 节故事课程数据（由上游导出，含英文、译文、题目、音频索引）
├── data/foundations.json   26 个字母 + 8 类 362 个单词（动物 / 水果 / 数字 / 人物 / 身体 / 交通 / 食物各 50 词 + 颜色 12 词；自编，version 3：含中文、美式音标 ipa（v3.6.0）、emoji、动画名、英文音频与中文释义音频文件名、提示语）
├── data/emoji-map.js       表情字符 → icons/emoji/<码点|x-名称>.svg 映射（自动生成，419 键：水果 / 身体 100 个 p:* 指向 WebP 实物照片，57 个 x:* 指向自绘图标，其余指向 Twemoji SVG）
├── data/quiz-zh.json       句子故事看图选一选的中文题干文本与语音文件（q_zh_<题目id>.mp3，自动生成）
├── audio/
│   ├── 108 条 .mp3         上游句子故事音频（CC BY-NC-SA 4.0，仅限非商业）
│   ├── 395 条英文 mp3      自编字母名 26 条（f_letter_*.mp3）+ 例词 / 单词 369 条（f_word_*.mp3：26 个字母例词 + 362 个单词去重后 369 个词）（edge-tts 神经语音 en-US-AvaNeural，96kbps MP3，温和放缓至 -4%/-6%）
│   ├── 370 条中文 mp3      自编中文释义（f_zh_*.mp3，其中 f_zh_orange-color.mp3 为颜色 orange“橙色”专用，水果 orange“橙子”仍为 f_zh_orange.mp3；edge-tts 神经语音 zh-CN-XiaoxiaoNeural，语速放缓）
│   ├── 46 条中文题干 mp3   自编故事题中文提问（q_zh_*.mp3，同上语音，如“红色是哪个？”）
│   ├── 36 条答案 mp3       v3.8.0 自编故事答案英文（qa_<answer>.mp3，en-US-AvaNeural，-10%，96kbps；如 qa_happy.mp3 读 Happy）
│   └── README.md           各类音频的来源与许可说明
├── icons/                  icon.svg / icon-192.png / icon-512.png（v3.5.0 起为小九头像：圆角内嵌照片 SVG + 192 / 512 像素 PNG）
│   └── emoji/              420 个大图表情文件：263 个 Twemoji SVG（CC-BY 4.0，含礼花筒 1f389.svg）+ 57 个自绘 x-*.svg（11–50 号牌 40、人物 14、白 / 灰 / 金圆点 3）+ 100 张水果 / 身体实物照片 WebP（p-fruit-*.webp 50、p-body-*.webp 50，400×400）
├── fonts/                  内嵌音标字体（v3.6.1）：ipa-regular.woff2（7220 B）/ ipa-bold.woff2（7200 B），Noto Sans Regular / Bold 子集
│                           （SIL OFL 1.1，许可见 fonts/OFL.txt）；仅含音标字符 + 字母 + 斜杠 46 字符，只用于 .le-ipa / .word-ipa
└── scripts/
    ├── export-from-upstream.mjs   从审计后的上游副本导出课程数据与 108 条 MP3
    ├── build-custom-emoji.mjs     自绘 57 个 x-*.svg 到 icons/emoji/（数字 11–50 号牌 / 人物 / 白灰金三色圆点；v3.7.0 起水果 / 身体改用实物照片，不再绘制）
    ├── build-foundations.mjs      生成字母 / 单词数据（含从 ipa-map.json 写入 ipa 音标字段）、765 条自编音频（395 英文 + 370 中文）与 precache.json（已有且大小正常的音频自动跳过）
    ├── build-ipa-map.cjs         由 CMU Pronouncing Dictionary 生成 scripts/ipa-map.json（美式 IPA，369 个不重复词；仅在改动词表时需运行，需临时安装 cmu-pronouncing-dictionary，见下）
    ├── ipa-map.json              英文单词原样 → 美式音标（不含斜杠）映射表，369 条（v3.6.0，已提交，运行时离线使用）
    ├── build-compat.mjs           把 app.src.js 转译为 Chrome 66 兼容的 app.js（npm run build:compat）
    ├── build-emoji-assets.mjs     下载 Twemoji SVG 大图表情（x:* 直接映射到本地自绘文件）、生成 emoji-map.js 并更新 precache.json（仅素材变更时需要，需联网）
    ├── build-quiz-zh.mjs          生成看图选一选中文题干 data/quiz-zh.json 与 46 条 q_zh_*.mp3、更新 precache.json（题目变动或 --force 时运行，需联网）
    ├── build-answer-audio.mjs     v3.8.0 生成 36 条故事答案英文语音 qa_*.mp3、更新 precache.json（题目变动或 --force 时运行，需联网）
    ├── build-math-precache.mjs    v3.9.0 把 math/ 下全部资源（474 项）合并进 precache.json（须在 build-foundations / build-emoji-assets / build-answer-audio 之后最后运行，可重复执行）
    ├── e2e-tv.mjs                 v3.3 端到端测试脚本（归档副本，实际执行的是 apps/magic-english-buddy-tv/scripts/_e2e_v3.mjs）
    └── e2e-tv-v1.mjs              初版（仅句子故事）端到端脚本，留档
```

修改交互逻辑后重新生成 `app.js`（已装 `node_modules` 时无需联网）：

```bash
cd apps/starbud-english-tv
npm install            # 首次：安装 esbuild（仅构建用，运行时不需要）
npm run build:compat   # 由 app.src.js 生成 app.js，并改 sw.js 的 SW_VERSION 让线上缓存刷新
```

重新导出 / 生成数据（仅当上游副本或字母单词表有改动时需要）：

```bash
# 需要 Node 18+；重建自编音频还需 python3 -m pip install --user "edge-tts>=6.1,<8" 与联网（仅生成时需要）
node scripts/export-from-upstream.mjs ../magic-english-buddy-tv   # 故事数据 + 108 条 mp3（仅当上游副本有改动）
node scripts/build-custom-emoji.mjs           # 重绘 119 个自绘图标 x-*.svg（改了 x:* 图标时；纯本地生成）
node scripts/build-foundations.mjs            # 字母单词数据（含 ipa 音标）+ 765 条自编 mp3（已有音频会跳过；v3.4.0 颜色扩充时新建 11 条 + 复用 754 条）
node scripts/build-foundations.mjs --force    # 强制重新合成全部 765 条自编发音（约 4 分钟）
# 仅当改了字母例词 / 单词表需要重算音标时（本地一次性，需联网装 npm 包；平时不用跑，ipa-map.json 已提交）：
npm i --no-save cmu-pronouncing-dictionary && node scripts/build-ipa-map.cjs --print
node scripts/build-emoji-assets.mjs           # 下载新增的 Twemoji SVG、重写 emoji-map.js 与 precache.json（需联网）
node scripts/build-quiz-zh.mjs                # 看图选一选中文题干（46 条，已有自动跳过；仅题目变动时）
node scripts/build-answer-audio.mjs           # 故事答案英文语音（36 条，已有自动跳过；仅题目变动时）
```

> 注意：脚本顺序建议 `build-custom-emoji.mjs` → `build-foundations.mjs` → `build-emoji-assets.mjs`（若改了课程题目再跑 `build-quiz-zh.mjs` 放最后）。`export-from-upstream.mjs` 生成的 118 项 `precache.json` 会被 `build-foundations.mjs` 重写为「基础文件 + 全部 `audio/*.mp3` + `icons/emoji/*.svg`」的完整清单（v3.6.1 为 1344 项；v3.4.0 – v3.6.0 为 1342 项，`precache.json` 由 `build-emoji-assets.mjs` 最后定稿；若最后跑的是 `build-emoji-assets.mjs`，其清单不含 v3.6.1 的两个字体文件，需要再跑一次 `build-foundations.mjs` 或手动补上 `./fonts/ipa-regular.woff2`、`./fonts/ipa-bold.woff2`），几个脚本都跑时请以最后运行的脚本输出为准；若改了词表里的表情或 `x:*` 自绘图标，按上面顺序重跑后，再 `npm run build:compat` 并同步把 `sw.js` 的 `SW_VERSION` 改新（缓存名随之更新，旧缓存在激活时清理）。

## 四、已做的验证（v3 / v3.1.0 – v3.1.2 / v3.2.0 / v3.2.1 / v3.3.0 / v3.3.1 / v3.4.0 / v3.4.1 / v3.5.0 / v3.5.1 / v3.6.0 / v3.6.1 / v3.6.2 / v3.7.0 / v3.8.0 / v3.9.0 / v3.10.0 / v3.10.1）

- **v3.1.0 – v3.1.2 电视旧内核兼容**（小米电视 Android 9 · 系统 WebView 66 · TVBro 3.2.0，1920×1080 实测截图见 `.workbuddy/tv-debug/`）：
  - `app.js` 中 `?.` / `??` 已全部降级（esbuild target `chrome66`），`node --check` 通过；`styles.css` 中 flex `gap` 36 处改为 `> * + *` 外边距（列方向 `margin-top`、行方向 `margin-left`，`.pill > b` 与 `.para-play > i`、`.result-actions > *` 单独处理）、`inset: 0` 3 处改为四方向；
  - 降级后现代 Chrome 截图与降级前逐页比对一致（大厅 / 字母表 / 字母详情 / 单词书 / 动物分类 / 听一听 · 选图片 / 答题后），146 项端到端断言全部通过（v3.1.0 见 `audit/starbud-e2e-v3.4.log`，v3.1.1 见 `audit/starbud-e2e-v3.5.log`）；
  - v3.1.1：`fitStage()` 改用 `visualViewport.width/height` 并监听 `resize` / `orientationchange` / `visualViewport` 事件 + 80/320/900/2000ms 补算；🧸→🐻；
  - v3.1.2 大图表情修复（用户反馈“苹果照片没了🍎”）：实测电视系统 WebView 66 的彩色表情位图**字号超过 128px 就整块空白**（128px 正常、136px 起消失，CSS `transform: scale()` 放大也一样失效）；字母例词（196px）、单词卡（138px）、看图选一选（140px）、听一听 · 选图片（170px）改为 `<img class="em-img">` 引用本地 **Twemoji SVG**（`icons/emoji/*.svg` 119 个，`scripts/build-emoji-assets.mjs` 生成 `data/emoji-map.js`），表情字符保留在视觉隐藏的 `.em-sr` 中；电视实测字母 A 页苹果、动物 6 词卡、听一听选图片、故事看图选一选均正常显示且带动画；桌面 Chrome 147 项端到端断言全部通过（`audit/starbud-e2e-v3.6.log`，新增 SVG 表情与 393 项缓存断言）；
  - **v3.2.1 去掉全站黄色焦点框**（用户反馈“把所有地方这个黄色框框去掉”）：删除 `.focusable:focus` 的黄色 `outline-color`（改透明，保留 6px 透明描边以压制浏览器默认轮廓），移除 `.btn` / `.cta` / `.lesson-card` / `.back-btn` / `.para-card` / `.listen-btn` / `.opt-card` / `.tile` / `.chapter-card` / `.ltile` / `.cat-card` / `.word-card` 的 `:focus` 规则（金色光晕、提亮、放大）及 `.word-card:focus .word-emoji`；方向键焦点与 `data-autofocus` 逻辑完全保留（遥控器按键照常操作，只是不再显示黄色框）；非焦点的黄色设计元素（星标、CTA 按钮、进度条当前点、章节点缀色）未动；端到端 **160 项**全部通过（`audit/starbud-e2e-v3.8.log`，新增“焦点描边透明、无金色光晕、样式表无任何黄色 `:focus` 规则”断言，缓存名 `starbud-en-tv-v3.2.1-2026-12-26`）。
  - 电视实测：TVBro（WebView 66）打开 `http://192.168.101.45:8099/` 与 GitHub Pages 地址，首页三张章节卡、字母 A/B 页 1920×1080 正常渲染；鼠标点击 / 触摸点击按钮可进入页面并写入进度（已认识 3 / 26、已听 1 / 48）；方向键可移动应用内焦点框。
  - **v3.2.0 句子故事「看图选一选」零基础改版**（用户反馈“这个太难，就问红色是哪个，然后红色圆圈图标放到题目上，底下答案不要有图标”）：`image_choice` 题型改为 ① 中文提问（颜色题统一“X 色是哪个？”，其余用 `questionZh`，如“谁发现了苹果？”“兔子心情怎么样？”）② 答对那个图片用 `bigEmoji()`（本地 Twemoji SVG）放进 `.quiz-pic` 题干圆底 ③ 选项 `.opt-card` 只输出 `.opt-text` 英文单词、不含任何图标 ④ 自动朗读 /「🔊 再听一遍」改播自编中文题干 `q_zh_<题目id>.mp3`（`data/quiz-zh.json`，46 条，zh-CN-XiaoxiaoNeural）；电视 TVBro 实测第 1 课第 1 题：红圆图 + “红色是哪个？” + Red / Blue / Green 三张纯文字卡，答错显示“正确答案是「Red」”、对勾 ✓ 与叉号 × 徽标均正常显示（电视缺少 ✕ 字形，徽标改用通用 `×`）；桌面 Chrome 159 项端到端断言全部通过（`audit/starbud-e2e-v3.7.log`，新增 12 项：中文题干 / 无英文原题、题干 SVG 图、选项无图标、自动播 q_zh 语音、再听一遍重播、第 2/3 题题干与图、答对 / 答错反馈、断网离线可用、1280×720 无溢出、440 项缓存）。
  - **v3.3.0 题库扩充**（用户反馈“这个题库太少了，比如动物才 6 个？增加到 50 吧，水果这些也是。除了颜色只要些常用的就可以了”）：① 词表 48 → **356 词**：动物 50（cat … hedgehog）、水果 50（apple … date，含 green apple / mango / durian / lychee 等）、颜色保持 **6** 个常用色、数字 50（one … fifty）、人物 50（由“家人”改名“人物 / People”：mom … cleaner）、身体 50（eye … joint）、交通 50（car … anchor）、食物 50（milk … salt）；② 新增 `scripts/build-custom-emoji.mjs` 手绘 **116 个自绘扁平 SVG**（`icons/emoji/x-*.svg`：数字 11–50 蓝底白字号牌 40、水果 29、人物 14、身体部位 33），词表用 `x:<名称>` 引用，`bigEmoji()` 统一输出本地 `<img>`；系统已有的新表情（🫀🫁💇💅🩸👨‍⚕️🦘🫐🧋 等 172 个）从 Twemoji 15.1.0 补齐；③ 分类页 **5×2 每页 10 张卡 + 翻页条**（`◀ 上一页` / `第 1 / 5 页 · 第 1–10 个词` / `下一页 ▶`，首末页禁用），行尾 `→` / 行首 `←` 自动翻页并落在同一行，`↑` 到翻页条、`↓` 到底栏；进入分类自动定位到第一个未听词所在页（已听 49 个 → 直接到第 5 页）；长词自动缩字号（>9 字符 30px、>12 字符 25px，如 high-speed train / mountain train）；④ 小测每轮从本类随机抽 **10 题**不重复（颜色 6 题），干扰项从全类随机，成绩 10 星（颜色 6 星），存档 `bestStars / total` 同步；⑤ 自编音频 154 → **754 条**（390 英文：26 字母名 + 364 词 / 例词；364 中文释义），本轮新增 600 条（`build-foundations.mjs`：新建 600、复用 154、失败 0），全部 96kbps 神经语音；⑥ `precache.json` 440 → **1328 项**，缓存名 `starbud-en-tv-v3.3.0-2026-12-27`；⑦ 端到端 **195 项全部通过**（`audit/starbud-e2e-v3.9.log`，EXIT=0）。⑧ 电视实测（小米电视 Android 9 / TVBro 3.2.0：线上新 SW 首次在后台预缓存 1328 项约需 1 分多钟，期间沿用旧缓存显示 v3.2.1，缓存装好后再重启一次 TVBro 即切到 v3.3.0）：首页显示「356 个常用单词」「8 类 · 356 个单词」，老进度自动继承为「已听 12 / 356」；动物第 1 页 5×2 十张卡（cat…monkey）与第 2 页（bear…chicken，点击「下一页 ▶」按钮）正常翻页，已听 ✓ 与「已听 6 / 50」保留；数字第 2 页 11–20 蓝底号牌、水果第 3 页梨 / 李子 / 石榴 / 柿子 / 无花果 / 木瓜 / 火龙果 / 荔枝 / 榴莲自绘图标、人物第 4 页叔叔 / 阿姨 / 表哥 / 儿子自绘头像全部正常显示；动物小测显示 10 个进度点「第 1 / 10 题」（随机抽到 hedgehog）与三张选项图；电视旧内核翻页后大图需 3–10 秒陆续解码显示，属正常现象。截图 `.workbuddy/tv-debug/v330-tv-*.png`。
  v3.3.1（2026-12-27）按用户反馈“这里加个返回主页”（附电视照片：单词小测成绩页「全对！听力小达人！/ 下一类 / 再练一次 / 再听一遍单词」）在**单词成绩页新增「🏠 返回主页」按钮**（`data-action="home"` → `#/home`）：成绩页操作区改为两行——第一行主按钮「下一类：… →」（最后一类为「8 类单词全练过啦，回单词书 →」），第二行「🔄 再练一次 / 📖 再听一遍单词 / 🏠 返回主页」；默认焦点仍在主按钮，按 `↓` 可到第二行，左侧菜单与进度不受影响；缓存名 `starbud-en-tv-v3.3.1-2026-12-27`（仅 `app.js` / `styles.css` / `sw.js` 变化，预缓存仍 1328 项）；端到端 **199 项全部通过**（`audit/starbud-e2e-v3.10.log`，新增 4 项：返回主页按钮存在且位于第二行并与另两个按钮同列、卡片完整在屏内、`↓` 从主按钮移到第二行、点按返回主页回到 `#/home` 且进度保留、重开成绩页仍可继续）；电视实测（小米电视 / TVBro 3.2.0，更新后等待后台预缓存完成后重开）：`#/wordresult/fruits` 成绩页显示两行按钮，点按「🏠 返回主页」回到首页大厅且进度保留（截图 `.workbuddy/tv-debug/v331-tv-*.png`）。
  - **v3.4.0 颜色扩到 12 个常用色**（用户反馈“颜色加到12个常用的吧”）：① 词表颜色 6 → **12**：保留 red 红色 / yellow 黄色 / blue 蓝色 / green 绿色 / purple 紫色 / pink 粉色，新增 orange 橙色（🟠 `1f7e0`）/ black 黑色（⚫ `26ab`）/ white 白色（自绘 `x-color-white`）/ brown 棕色（🟤 `1f7e4`）/ gray 灰色（自绘 `x-color-gray`）/ gold 金色（自绘 `x-color-gold`），8 类共 **362 词**；② 图标新增 3 个自绘圆点 `x-color-white.svg` / `x-color-gray.svg` / `x-color-gold.svg`（与 Twemoji 圆点同为扁平圆形 + 细描边 + 左上柔光，白色圆点在浅色卡片上清晰可辨），`icons/emoji/` 共 410 个 SVG（291 Twemoji + 119 自绘），`emoji-map.js` 410 键；③ `build-foundations.mjs` 支持同形异义词的中文释义音频单独命名（`ZH_AUDIO_OVERRIDES`）：颜色 orange“橙色”用 `f_zh_orange-color.mp3`，与水果 / 字母例词 orange“橙子”的 `f_zh_orange.mp3` 互不覆盖，英文 `f_word_orange.mp3` 复用；新建 11 条音频（5 条英文：black / white / brown / gray / gold + 6 条中文：橙色 / 黑色 / 白色 / 棕色 / 灰色 / 金色），复用 754 条，失败 0，自编音频共 **765 条**（395 英文 + 370 中文）；④ 颜色分类页自动成 **2 页**：第 1 页 10 张卡（red…brown）、第 2 页 2 张卡（gray / gold），翻页条「第 1 / 2 页 · 第 1–10 个词」/「第 2 / 2 页 · 第 11–12 个词」，首末页按钮禁用规则不变；单词书颜色卡「12 个常用词」「已听 x / 12」「⭐ 小测最好 x / 10」；⑤ 颜色小测从 12 色随机抽 **10 题**、满分 **10 星**（`quizTotal = min(10, 词数)` 自动生效，旧 6 题成绩按 10 题制兼容显示）；全部学完单词星 7×10 + 10 = **80**，总星 26 + 80 + 47 = **153**；⑥ `precache.json` **1342 项**，缓存名 `starbud-en-tv-v3.4.0-2026-12-27`；⑦ 端到端 **216 项全部通过**（`audit/starbud-e2e-v3.11.log`，EXIT=0；新增 17 项：12 色词表与总数 362、orange 专属中文音频映射、颜色第 1 页 10 卡 / 分页条 / 10 个图标来源、翻到第 2 页 2 张自绘灰 / 金卡与按钮禁用状态、gray 朗读 `f_zh_gray → f_word_gray × 2`、上一页回第 1 页焦点 red、orange 先播 `f_zh_orange-color` 并显示“正在读：橙色 → orange”、颜色小测 10 题（12 色随机抽 10 个不同词、每题 3 个同类选项且图全部加载）、全对 10 / 10 十颗亮星与“全对！听力小达人！”、成绩页下一类数字且两行按钮含返回主页、成绩存档、单词书颜色卡已听 2 / 12 与小测 10 / 10、缓存含 orange-color 与新颜色音频 / 图标等）。截图 `audit/starbud-shots-v3/25-colors-page1-1920.png`、`25b-colors-page2-1920.png`、`25c-colors-quiz-1920.png`、`25d-colors-result-1920.png`。⑧ 电视实测（小米电视 Android 9 / TVBro 3.2.0：新 SW 后台预缓存 1342 项约 1 分多钟，等待后重启一次即切到 v3.4.0）：首页显示「362 个常用单词」「8 类 · 362 个单词」，老进度自动继承（13 / 362）；`#/wordcat/colors` 第 1 页 10 张卡（red … brown，橙色 🟠、黑色 ⚫、自绘白色圆点、棕色 🟤 均正常显示）与翻页条「第 1 / 2 页 · 第 1–10 个词」；点「下一页」到第 2 页仅 gray / gold 两张自绘圆点卡、翻页条「第 2 / 2 页 · 第 11–12 个词」且下一页禁用，点「上一页」返回第 1 页；点 gray 显示「正在读：灰色 → gray」、「已听 1 / 12」；点 orange 显示「正在读：橙色 → orange」（播的是颜色专属中文 `f_zh_orange-color.mp3`，不是水果“橙子”）、「已听 2 / 12」；颜色小测 10 个进度点、`第 1 / 10 题`，10 题全部答对（每题三张图均加载，含自绘白 / 灰 / 金圆点）→ 成绩页「全对！听力小达人！/ 颜色 Colors / 答对 10 / 10 题 · 新纪录！」十颗亮星、两行按钮（下一类：🔢 数字 Numbers → / 再练一次 / 再听一遍单词 / 返回主页），点「🏠 返回主页」回到大厅，顶栏更新为「⭐ 24 颗星 · 3 / 26 字母 · 15 / 362 单词」；翻到新页时自绘 / 大图约 3–8 秒陆续解码显示属正常。截图 `.workbuddy/tv-debug/v340-tv-*.png`。

  - **v3.4.1 题目选项图改为静止**（用户反馈“主页图标可以动，题目里面的就不要动了，耗内存吧”）：`app.src.js` 的 `renderWordQuiz()` 去掉 `.wq-emoji` 上的 `anim-${opt.anim}` 类（并加注释说明原因），`app.js` 重建（84319 → 84302 字符，chrome66）；`styles.css` / `sw.js`（仅 `SW_VERSION` → `v3.4.1-2026-12-27`）/ `package.json`（3.4.1）；`precache.json` 仍 1342 项。端到端 **217 项全部通过**（`audit/starbud-e2e-v3.12.log`，`EXIT=0`）：原「小测选项表情带 CSS 动画」断言改为 **3 张选项大图 `animationName === 'none'`、无任何 `anim-*` 类**；颜色小测 10 题逐题复检 3 张选项图均静止且全部加载成功；同时回归确认大厅章节卡 `animFloat / animSway / animBounce`、单词书 8 类分类图标、字母页例词 `animSway` / `animBounce`、单词卡 `animWiggle` 等原有动画全部保留（`animationName != none`）；缓存仅保留 `starbud-en-tv-v3.4.1-2026-12-27`。

  - **v3.5.0 更名「小九英语」+ 新头像**（用户要求“程序图标头像换成这个，名字改成小九英语”，附小九戴头盔照片）：① 应用名 `星芽英语 TV` → **小九英语**（`index.html` 标题「小九英语 · 零基础英语启蒙」/ `meta description` / 启动屏 `h1` 与「正在准备，马上开始…」/ 底部提示栏「小九英语 · 电视版」/ `noscript`，`manifest.webmanifest` `name` / `short_name` = 小九英语，`app.src.js` 两处品牌栏「小九英语 / XIAOJIU ENGLISH · TV」，`sw.js` / `styles.css` / `package.json` 描述）；仓库名、`STORAGE_KEY = starbud-english-tv-v1`、缓存前缀、`STARBUD_EMOJI` 等技术标识未动，老进度不受影响；② 头像：由 1969×1600 原图方形裁切（x 460–1880、y 10–1430，头盔 + 脸居中）缩放生成 `icons/icon-512.png`（512×512、约 353 KB）与 `icons/icon-192.png`（192×192、约 60 KB），`icons/icon.svg` 重建为 512 画布圆角（rx=112）内嵌 JPEG（86% 质量）+ 14px 暖黄描边 `#FFD84D`，`aria-label="小九英语"`，无外链；③ 应用内 `.brand-mark`（首页大厅 + 故事页顶栏 68px 圆角 22px）与 `.boot-orb`（启动屏 144px 圆形 + 5px 暖黄边）由 🌱 改成 `<img src="icons/icon-192.png">`，`object-fit: cover`；④ `precache.json` 仍 1342 项（图标沿用原 3 个文件名），`SW_VERSION = v3.5.0-2026-12-27`；⑤ 端到端 **220 项全部通过**（`audit/starbud-e2e-v3.13.log`，`EXIT=0`），新增 3 项：更名断言（标题 / 品牌栏 / manifest / index 文案全部更新且页面、样式（去注释）、脚本均无「星芽」残留）、头像断言（`.brand-mark` 首子元素为 `<img src="icons/icon-192.png">` 且加载成功 192px、无 🌱 残留、圆角 22px + overflow hidden + object-fit cover、favicon / apple-touch-icon / manifest 三枚图标正确）、图标文件断言（icon-192 实测 192×192、icon-512 实测 512×512、icon.svg 为含 `data:image/jpeg;base64` 的圆角 SVG 且无外链）。截图 `01-lobby-1920.png` 等已随测试更新。

  - **v3.5.1 Service Worker 性能修复（电视图标显示慢）**：`sw.js` 去掉 `ignoreSearch` 改精确 `cache.match(req)`、加 `memCache`（非音频小文件命中后常驻内存，`.mp3` 除外）、`openCache()` 复用 cache 句柄；`package.json` 3.5.1；`precache.json` 1342 项未变；`sw.js` `SW_VERSION = 'v3.5.1-2026-12-27'`。端到端 **221 项全部通过**（`audit/starbud-e2e-v3.14.log`，`EXIT=0`）：新增 1 项断言核对 `sw.js` 源码（版本号 v3.5.1、去注释后不含 `ignoreSearch`、含 `const memCache = new Map()` / `memCache.set(req.url` / `cached.clone()` / `const openCache =`），SW 缓存仅保留 `starbud-en-tv-v3.5.1-2026-12-27` 且 1342 项计数、全部离线/回归断言不变。电视实测（小米电视 Android 9 / TVBro 3.2.0）：动物分类点进 3 秒 10 张图全出（改前 15 秒 4 张、30 秒 10 张），动物第 2 页翻页 3 秒 10 张全出，颜色第 1 页 10 张正常、翻到第 2 页 2 秒 gray / gold 两张自绘圆点全出（「已听 2 / 12」）。截图 `.workbuddy/tv-debug/v351-*.png`。
  - **v3.6.0 美式音标（IPA）**（用户要求“底下这个monkey改成音标吧，我可以纠正下下发音，因为我对发音也不是很专业”；确认「英文下方加音标」「美式音标」）：`scripts/build-ipa-map.cjs` 把 CMU Pronouncing Dictionary 的 ARPA 音素转成美式 IPA（`scripts/ipa-map.json`，369 词，15 个人工覆盖词），`build-foundations.mjs` 写入 `data/foundations.json`（version 3，388 条 ipa）；`app.src.js` 的 `renderLetter()` 在 `.le-word` 与 `.le-zh` 之间加 `.le-ipa`、`wordCardHtml()` 在 `.word-en` 与 `.word-zh` 之间加 `.word-ipa`（无 ipa 时不输出空标签）；`styles.css` 加 `.le-ipa > span`（40px 半透明药丸）与 `.word-ipa`（21px 淡紫药丸，播放中反色高亮）；`sw.js` `SW_VERSION = 'v3.6.0-2026-12-27'`、`package.json` 3.6.0；资源零新增（precache 仍 1342 项）。端到端 **225 项全部通过**（`audit/starbud-e2e-v3.15.log`，`EXIT=0`）：新增 5 项断言（字母页 apple 音标 `/ˈæpəl/` 位置/字号/卡片内；动物第 1 页 10 张卡音标 `/ˈkæt/…/ˈmʌŋki/` 位于英文与中文之间且不溢出；388 条音标与 ipa-map.json 逐条一致、字符集合法、重音规则抽查 thirteen `/ˌθɝˈtin/`、kangaroo `/ˌkæŋɡəˈru/`、twenty-one `/ˈtwɛnti ˈwʌn/`、twenty-six `/ˈtwɛnti ˈsɪks/`、high-speed train `/ˈhaɪ ˈspid ˈtreɪn/`、UFO `/ˌju ɛf ˈoʊ/`；app.js / styles.css 渲染规则；断网字母页音标仍显示）并扩展 1280×720 车辆类 5 页 50 词逐卡核对音标单行不溢出、不压英文/中文（含最长的 high-speed train `/ˈhaɪ ˈspid ˈtreɪn/` 与 UFO）
  - **v3.6.1 内嵌音标字体（修复电视缺字）**：小米电视 Android 9 / WebView 66 实测 v3.6.0 时，系统字体缺 `ɪ ʌ ə ɛ ɔ ˈ ˌ` 等字形（monkey `/ m ŋki/`、dog `/ d g/`、cat `/ kæt/` 的 `ˈ` 消失），先在电视上用本地测试页确认内嵌 Noto Sans 子集约 7 KB 可完整渲染全部 46 个字符，再写入正式版本：`fonts/ipa-regular.woff2` + `fonts/ipa-bold.woff2` + `fonts/OFL.txt`，`styles.css` `@font-face "Xiaojiu IPA"`（400 / 700，`font-display: block`），`.le-ipa > span` / `.word-ipa` 字体栈以 `"Xiaojiu IPA"` 开头；`build-foundations.mjs` 预缓存清单加入两字体（1342 → 1344 项，重跑日志 `audioFiles:919 / precacheEntries:1344`，`foundations.json` 校验和不变）；`sw.js` `v3.6.1-2026-12-27`、`package.json` 3.6.1；`run-e2e.mjs` 静态服务 MIME 补 `font/woff2`。端到端 **228 项全部通过**（`audit/starbud-e2e-v3.16.log`，`EXIT=0`）：新增 3 项（woff2 文件 200 + wOF2 魔数 + 4–20 KB + OFL 200；CSS `@font-face` 与两处字体栈；页面 `document.fonts` 400/700 均 loaded 且 `/ˈmʌŋki/` 可测量），SW 断言改为 `v3.6.1-2026-12-27` / 1344 项 / 含两字体文件。电视实测（v3.6.0 时同一页缺字截图 `v360-tv-03-animals.png` / `v360-tv-06-animals.png`；v3.6.1 上线后等待新 SW 预缓存完整并重启，保持 `svc power stayon true` 防屏保打断下载）：动物第 1 页 10 张卡音标全部字形完整、药丸位置与大小不变（截图 `.workbuddy/tv-debug/v361-tv-02-animals.png`、裁剪 `v361-tv-02-crop.png`），字母 A 页 `/ˈæpəl/` 大号药丸正常（`v361-tv-03-letter-a.png`），本地字体测试页截图 `v360-tv-fonttest*.png`
  - **v3.6.2 更名「小九英语启蒙」**：`index.html` 标题 / 启动屏 h1 / 提示栏 / noscript / description、`app.src.js` 两处品牌文字、`manifest.webmanifest`、`icons/icon.svg` `aria-label`、`sw.js` / `styles.css` / `package.json` / `app.src.js` 注释全部改为「小九英语启蒙」，`app.js` 重建（84662 → 84666 字符），`sw.js` `v3.6.2-2026-12-27`、`package.json` 3.6.2；端到端 **229 项全部通过**（`audit/starbud-e2e-v3.17.log`，`EXIT=0`）：更新 v3.5.0 更名断言 + 新增 1 项（页面标题、启动屏 h1、品牌栏文字与副标题、提示栏、noscript、description、manifest name / short_name、icon.svg aria-label、`app.js` 两处品牌 `<strong>` 均为新名称；用 `/小九英语(?!启蒙)/` 检查页面 / 脚本 / 清单 / 图标无旧名残留），缓存断言改为 `starbud-en-tv-v3.6.2-2026-12-27`
  - **v3.7.0 水果与身体 100 词改为实物照片**：`icons/emoji/p-fruit-*.webp`、`p-body-*.webp` 共 100 张 400×400 WebP（quality 82，合计约 1.19 MB）；`data/foundations.json` 中水果 / 身体 100 词的 `emoji` 为 `p:fruit-<slug>` / `p:body-<slug>`，`data/emoji-map.js` 419 键一一对应；旧 `x-fruit-*.svg` / `x-body-*.svg` 已删除；端到端 **231 项全部通过**（`audit/starbud-e2e-v3.18.log`，`EXIT=0`），截图 `audit/starbud-shots-v3/13-wordcat-fruits-1920.png`、`24c-wordcat-body-page2-1920.png`
  - **v3.8.0 故事答对朗读 + 听读慢速 + 答对喝彩**：① 36 条 `audio/qa_<answer>.mp3` 答案英文语音（约 0.5 MB，单条 1.1–1.8 s）；② 听读页 `playbackRate = defaultPlaybackRate = 0.8`，底栏提示“（慢速）”、右上角“听一听 · 慢速跟读”；③ 答对时 `.cheer-layer` 含 2 个 `icons/emoji/1f389.svg` 礼花筒 + 32 片 `.cheer-p` 彩纸，动画 `cheerPop` / `cheerBurst`，约 2.3 s 后自动移除，答错不出现；端到端 **242 项全部通过**（`audit/starbud-e2e-v3.19.log`，`EXIT=0`），截图 `audit/starbud-shots-v3/17d-story-cheer-mid-1920.png`、`10-wordquiz-ok-1920.png`
- 语法：`node --check app.js`、`node --check sw.js`、`node --check math/assets/js/11-tv-dpad.js`、`node --check scripts/build-foundations.mjs`、`node --check scripts/build-custom-emoji.mjs`、`node --check scripts/build-emoji-assets.mjs`、`node --check scripts/e2e-tv.mjs`
- 端到端（Playwright + 系统 Chrome 无头，模拟电视遥控器按键，`--disable-audio-output` 使媒体时钟正常推进，1920×1080 与 1280×720 两档视口，**258 项断言全部通过**，最新日志 `audit/starbud-e2e-v3.23.log`，`EXIT=0`）：
  - **v3.10.1 备份 / 恢复修复**：SW 接管后 `backup.html` 正常显示备份页（标题「小九英语启蒙 · 进度备份」、空存档 48 字符一页放得下、不出现大厅）；注入接近真实体量存档后备份码 2283 字符自动分 2 页（第 1 页 1976 字符 / 第 2 页 307 字符，两页 `scrollHeight ≤ clientHeight` 不裁切），▶ 翻到第 2 / 2 页、◀ 翻回第 1 / 2 页，提示语含「已自动分页」；`restore.html#<带换行的码>` 提示「已恢复 2 项：starbud-english-tv-v1、xiaojiu-math-v1（字母记录 4 个 / 已听单词 56 个，数学存档已恢复）」并跳回首页显示大厅；
  - **v3.10.0 听一听 · 选图片中文释义**：答题前 3 个选项图下方均显示中文释义且与词表 `zh` 一致（互不相同，如 嘴唇 / 手 / 肋骨），题面只显示英文大字（无中文）；答题选项下方为中文且包含正确词释义；答对 / 答错反馈时 3 个选项仍显示中文释义、题面变为「下巴 · chin」；`index.html` 含 PNG 图标声明（`icons/icon-192.png`）；`app.js` / `app.src.js` 模板为 `esc(opt.zh)`；专项探针 6/6；
  - **v3.9.0 内置数学乐园**：首页 4 张章节卡（第 4 张 `goto-math` · 数学乐园，方向键→ 走到、← 回退）；点击进入 `math/index.html`（8 个主游戏 + 4 个逻辑游戏，顶部“返回 / 主页 / 英语乐园 →”）；遥控首次方向键高亮“今日小任务”、OK 进入凑十法闯关、方向键选中圆片按 OK 轻点（`selected`）、向左移至十格框空位按 OK 放进去；点“英语乐园 →”回首页大厅；“数学乐园”本地语音 `v001.mp3` 合法（audio/mpeg）；断网下同样能打开数学乐园、方向键与 OK 作答（全部来自 1864 项预缓存）；首页缓存断言升级为 1864 项（英语 1390 + 数学 474：445 语音 + 13 脚本 + 2 样式 + 1 页面 + 1 视频 + 12 图片），`lib-three.min.js` / `owl-model-data.js` / 视频不进内存缓存；
  - **v3.9.0 数学乐园修改要点断言**：`math/index.html` 引入 `11-tv-dpad.js`、不再含“星星人视频”与“微信”；`10-tv-remote.js` 含 `tvExit` 与 `../index.html`；`02-voice.js` `VOICE_RATE = 1.0`（不再是 1.15）；`11-tv-dpad.js` 含 `.tv-focus` 与 pointerdown / pointerup 轻点；
  - **朗读顺序（v3 核心）**：拦截 `HTMLMediaElement.prototype.play` 记录每次播放文件名并断言顺序 —— 字母页 `f_letter_a.mp3 → f_word_apple.mp3 → f_zh_apple.mp3`（A → apple → 苹果，重播同序、例词弹跳、`speaking` 正确退出）、单词卡 `f_zh_cat.mp3 → f_word_cat.mp3 → f_word_cat.mp3`（中文 → 英文 → 英文，状态「正在读：猫 → cat」→「✓ 听过了」）、小测进入与「再听一遍」均只读英文 `f_word_<词>.mp3`（不断言到任何 `f_zh_` 播放）；
  - **小测「听一听 · 选图片」（v3.3.0：每轮随机抽 10 题）**：进入小测后题号点 10 个、进度「第 1 / 10 题」；抽到的 10 个词互不重复且均属本类 50 词，每题 3 个选项为本类有效单词并含正确项；答题前题面只显示英文大字、无中文节点、只播 1 遍英文 `f_word_<词>.mp3`（不播任何 `f_zh_`）；**选完后**题面才出现中文「猫 · cat」与释义“cat 就是「猫」”、反馈行内图标为本地 SVG；选项图下方答题前始终显示各自中文释义（v3.10.0 起，与词表 `zh` 一致）、答题后仍显示中文释义；答对 / 答错分支（答错标出正确项、反馈文字含「正确答案是『…』」）、反馈后焦点到下一题；本轮答对 9 / 10 → 成绩页「答对 9 / 10」、9 颗亮星共 10 颗，存档 `animals = { bestStars: 9, attempts: 1, total: 10, seen: 4 个 }`，「下一类」按钮含「共 50 个词」；
  - **分类页 5×2 翻页与焦点（v3.3.0 核心）**：动物类第 1 页 10 张卡 `cat,dog,pig,duck,rabbit,elephant,lion,tiger,panda,monkey`（5 列 × 2 行，图标均为本地 SVG 且加载成功、字号 ≥36px），翻页条「第 1 / 5 页 · 第 1–10 个词」首末页按钮 `disabled`，提示条含「每页 10 个词 / 可翻页」；听 cat → → dog 听 → → pig（不听）→ → duck → → rabbit 听 → 行尾再 `→` **自动翻到第 2 页**焦点落 `bear`（11–20 词、10 张新图加载成功），听 bear 后本页已听 1、顶栏「已听 4 / 50」；第 2 页行首 `←` 翻回第 1 页行尾 `rabbit`；点「下一页 ▶」到第 2 页并聚焦首个未听 `fox`，点「◀ 上一页」回第 1 页并聚焦首个未听 `pig`；`↓` 到同列 `tiger`，再 `↓` 到底栏「🧩 听一听 · 选图片」；返回单词书：动物卡「已听 4 / 50」「⭐ 小测最好 9 / 10」进度条 8%，顶部「已听 4 / 362」，首页统计 11 颗星 / 2 / 26 字母 / 4 / 362 词，刷新保持；
  - **水果 / 人物 / 身体 / 数字（v3.3.0 新词与图标）**：水果 50 词 5 页，第 3 页 `green apple…durian` 10 张卡全部显示正常（`pear→x-fruit-pear.svg`、`plum→x-fruit-plum.svg`、`durian→x-fruit-durian.svg`、`green apple→1f34f.svg` 等自绘与 Twemoji 混排）；人物类标题含「人物」「People」「共 50 词」，第 4 页 `santa…son`（`uncle→x-people-uncle.svg`、`aunt→x-people-aunt.svg`、`clown→1f921.svg`）；身体类第 2 页 `bone…forehead`（新增系统表情 `heart→1fac0.svg`、`lung→1fac1.svg`、`hair→1f487.svg`、`nail→1f485.svg`、`blood→1fa78.svg` 与自绘图 `head→x-body-head.svg`、`face→x-body-face.svg`）；数字类第 1 页 `one…ten`（键帽 `31-20e3.svg`…🔟 `1f51f.svg`）、第 2 页 `eleven…twenty`（`x-num-11.svg`…）图标全部加载成功；
  - **存档与老数据兼容（v3.3.0）**：v1 旧存档读取后统计 `0 / 26`、`0 / 362`；全部学完存档：字母 26/26、单词 362/362、总星 153 = 26 字母 + 80 单词星（7 类 × 10 + 颜色 10）+ 47 课程星，单词书各卡「⭐ 小测最好 80」；已听 49 个（仅差 `hedgehog`）进入动物类自动定位第 5 页 `eagle…hedgehog`，听后本页 10 张 ✓、「已听 50 / 50」、弹出「动物单词都听完啦」；半损坏存档清洗后 `1 / 26`、`1 / 362`；
  - 三站首页与文案（首页初始 `0 / 362`、章节卡「8 类 · 362 个单词」、导语「362 个常用单词」）、字母 A/B/Z 页、字母表 26 格与进度条、单词书 8 类（7 类各 50 词、颜色 12 词、标题「8 类 362 词」）、分类全部听完提示与「下一类」、首页统计与存档持久化、刷新保持；
  - 第 3 站句子故事 20 课回归（听读 / 看图选一选 / 成绩页 / 下一课）；**v3.2.0 看图选一选**：第 1 题题干为中文“红色是哪个？”且不再出现英文原题、题干图 `icons/emoji/1f534.svg` 加载成功（≥100px）、3 张选项卡无任何 `img` / `.opt-emoji` 只含 `Red,Blue,Green`、进入自动播 `q_zh_l1_001_q1.mp3`（不播英文原题）、按「再听一遍」重播第 2 次、第 2 题（“谁发现了苹果？”🐰 / `1f430.svg`，Rabbit,Cat,Dog）与第 3 题（“兔子心情怎么样？”😊 / `1f60a.svg`，Happy,Sad,Angry）各自自动播 `q_zh_l1_001_q2/q3.mp3`、答对反馈“正确答案：Red / Rabbit”、答错反馈“正确答案是「Happy」”；层级返回与 5 条非法路由重定向；
  - **Service Worker 1864 项缓存（v3.9.0 起 = 英语 1390 + 数学 474；v3.8.0 为 1390 项，v3.7.0 为 1353 项，v3.6.1 – v3.6.2 为 1344 项，v3.4.0 – v3.6.0 为 1342 项）**：英语 1390 项（13 个页面 / 数据 / 图标 / 说明文件 + 2 个内嵌音标字体（`fonts/ipa-regular.woff2`、`fonts/ipa-bold.woff2`）+ 955 条 MP3（108 条上游 + 26 条 `f_letter` + 369 条 `f_word` + 370 条 `f_zh` + 46 条 `q_zh` + 36 条 `qa_`，无 `.m4a`）+ 320 个 SVG（263 个 Twemoji 含礼花筒 `1f389.svg` + 57 个自绘 `x-*.svg`）+ 100 张水果 / 身体实物照片 WebP）+ 数学乐园 `math/` 474 项（1 页面 + 13 脚本 + 2 样式 + 445 语音 + 1 视频 + 12 图片），预缓存清单无重复项，仅保留 `starbud-en-tv-v3.10.1-2026-12-27` 一个缓存（v3.6.0 音标写在 foundations.json，v3.6.1 只新增两个约 7 KB 的字体文件，v3.6.2 仅更名，v3.10.0 / v3.10.1 未增删任何资源文件）；清单含 v3.3.0 新增的 `f_word_eleven.mp3` / `f_zh_eleven.mp3` / `f_zh_durian.mp3` 与 `x-num-11.svg` / `x-fruit-pear.svg` / `x-people-friend.svg` / `x-body-head.svg`，以及 v3.4.0 新增的 `f_zh_orange-color.mp3` / `f_zh_orange.mp3`（两者并存）/ `f_zh_gray.mp3` / `f_word_gold.mp3` / `f_zh_gold.mp3` / `1f7e0.svg` / `26ab.svg` / `1f7e4.svg` 与 `x-color-white.svg` / `x-color-gray.svg` / `x-color-gold.svg`；
  - **断网离线（v3.3.0 / v3.9.0）**：断网刷新后大厅可用（4 张章节卡）；断网打开数学乐园 `math/index.html` 正常（8 + 4 游戏、遥控方向键高亮、OK 进入凑十法闯关）；字母页离线播 `f_letter_a → f_word_apple → f_zh_apple`；动物类离线第 1 页 10 张卡、已听 3 个、翻页条正确，自动聚焦首个未听 `pig` 并播 `f_zh_pig → f_word_pig × 2`；数字类离线第 1 页 `one…ten` 键帽（`31-20e3.svg` 等本地 SVG）、按钮翻到第 2 页 `eleven…twenty` 全部为 `x-num-11…20.svg`，`eleven` 播 `f_zh_eleven → f_word_eleven × 2`；故事看图选一选离线仍显示“红色是哪个？”+ 红圆图 + 纯文字选项并播 `q_zh_l1_001_q1.mp3`；  - 全程无外部请求 / 无 console error / 无本地资源加载失败；1280×720 下大厅、字母表、字母详情、单词书、动物单词（含翻页条几何：按钮高 ≥28px、信息字号 ≥15px、不压网格与底栏）、听一听选图片、**故事看图选一选**无溢出；车辆类 50 词 5 页逐页翻完（50 个不同词、首末页按钮禁用、无溢出、10 张图全部加载成功；长词缩字号 `high-speed train` / `mountain train` / `roller skates` 25px、`motorcycle` / `steam train` 30px、`ambulance` / `cable car` 36px）；
  - v1 旧存档兼容、26 字母全学完提示与「学完啦 · 去学单词」、全部学完后推荐复习最弱一课、损坏与半损坏存档容错。
- 测试报告与完整日志：`audit/starbud-e2e-report-v3.md`、`audit/starbud-e2e-v3.23.log`（v3.10.1，258 项全过；v3.10.0 见 `audit/starbud-e2e-v3.22.log`，255 项；v3.9.0 见 `audit/starbud-e2e-v3.20.log`，255 项；v3.8.0 见 `audit/starbud-e2e-v3.19.log`，242 项；v3.7.0 见 `audit/starbud-e2e-v3.18.log`，231 项；v3.6.2 见 `audit/starbud-e2e-v3.17.log`，229 项；v3.6.1 见 `audit/starbud-e2e-v3.16.log`，228 项；v3.6.0 见 `audit/starbud-e2e-v3.15.log`，225 项；v3.5.1 见 `audit/starbud-e2e-v3.14.log`，221 项；v3.5.0 见 `audit/starbud-e2e-v3.13.log`，220 项；v3.4.1 见 `audit/starbud-e2e-v3.12.log`，217 项；v3.4.0 见 `audit/starbud-e2e-v3.11.log`，216 项；v3.3.1 见 `audit/starbud-e2e-v3.10.log`；v3.3.0 见 `audit/starbud-e2e-v3.9.log`）；
  截图 42 张：`audit/starbud-shots-v3/`（新增 `21-math-home-1920.png`、`22-math-focus-1920.png`、`23-math-game-1920.png`、`24-math-couten-1920.png`）（大厅、字母 A/B、字母表、单词书、动物分类 v3.3.0 的 5×2 翻页、播放中、听完、听一听 · 选图片、答对 / 答错、成绩页、水果分类、进度更新、故事地图、听读页、故事成绩页、1280 各页含车辆类长词、v1 旧存档、字母 Z 全学完、全部学完、动物第 5 页、身体第 2 页自绘图、v3.4.0 颜色第 1 页 / 颜色第 2 页（灰 / 金 2 卡）/ 颜色小测 / 颜色成绩页 10 星等）。
- 重新运行测试（在 `apps/magic-english-buddy-tv` 目录，依赖已装在该目录 `node_modules`）：
  ```bash
  cd apps/magic-english-buddy-tv
  node scripts/run-e2e.mjs        # 自起 8099 静态服务（根目录 apps/starbud-english-tv）并运行 scripts/_e2e_v3.mjs
  ```
  `apps/starbud-english-tv/scripts/e2e-tv.mjs` 为同一脚本的归档副本（需把 `@playwright/test` 装在可解析到它的目录，或先启动本地服务器并将 `TV_BASE` 指向它）。
- v3 过程中发现并处理的问题：
  1. 无头 Chrome 在无音频输出设备的测试环境里媒体时钟停在 `t=0.02`、`ended` 不触发 → 测试启动参数增加 `--disable-audio-output`（仅测试用，不影响真实电视 / 浏览器），对照实验确认 `ended=true`；
  2. 播放记录器最初读 `currentSrc` 会滞后到上一段音频（如 cat 前多出 `f_letter_b`）→ 改为优先记录 `this.src`，`node --check` 与诊断脚本确认顺序正确；
  3. `.word-state` 长文案（「正在读：watermelon → 西瓜」）可能折行挤出卡片 → 单行省略，短词「猫 → cat」完整显示。
- 此前 v2 阶段发现并修复（继续保留）：`letter.lower()` 误调用、网格行尾焦点跳到底栏按钮、purple/pink 动画与 emoji、本机无 ffmpeg/lame 改用 AAC、`say -r` 语速取值、1280×720 布局。
- 推荐逻辑：先推荐未认识的字母（按 A–Z）→ 字母全部认识后推荐还有未听单词的分类（按分类顺序）→ 单词也听完后回到句子故事（未完成课程优先，全部完成后推荐正确率最低的一课并标记「复习」）。
- v1（仅句子故事，84 项）与 v2（126 项）的验证报告与截图分别保留在 `audit/starbud-e2e-report.md` / `audit/starbud-shots/` 与 `audit/starbud-e2e-report-v2.md` / `audit/starbud-shots-v2/`，其流程已包含在 v3 的回归断言中。

## 五、许可与署名（重要）

- **第 3 站「句子故事」的课程文本、中文译文、题目与 108 条 MP3 音频**来自开源项目
  [`xckevin/magic-english-buddy`](https://github.com/xckevin/magic-english-buddy)，
  固定提交 `ff265bb1aa86fc42a7189d05fa2a6f6a2ce1bf47`，采用
  **[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans)**（署名-非商业性使用-相同方式共享 4.0）。
- **第 1 站 26 个字母与第 2 站 8 类 362 个常用单词**（文字、中文、emoji、动画、119 个自绘 `x-*.svg` 图标，与 395 条自编英文 + 370 条中文释义发音 + 46 条看图选一选中文题干语音）为本项目自编，不来自上游；
  其中发音由 edge-tts（微软神经语音 en-US-AvaNeural / zh-CN-XiaoxiaoNeural）合成，仅用于教学发音示范。第 1、2 站界面代码、数据与自编内容可自由用于商业或非商业用途；
  但其与第 3 站内容打包分发时，整体仍须遵守 CC BY-NC-SA 的非商业与署名要求（或把第 3 站内容拆分替换）。
- **仅限非商业使用**：不得将本应用（含上游课程内容与 108 条 MP3 音频）用于商业目的。若需商用，必须替换第 3 站课程与音频为自有 / 已授权内容，或联系原作者取得授权。
- **署名**：分发时请保留首页页脚署名、`data/lessons.json` 中的 `source` 字段、`audio/README.md`、`icons/emoji/README.md` 与本说明。大图表情素材来自开源 [Twemoji](https://github.com/jdecked/twemoji)（图形 CC-BY 4.0），已转为本地 SVG 随应用离线分发；美式音标（IPA）由 **CMU Pronouncing Dictionary**（`cmu-pronouncing-dictionary`，Carnegie Mellon University，BSD 风格许可，可自由使用与再分发）在本地转换并人工校对后写入 `scripts/ipa-map.json`，随应用离线分发，仅在构建时使用、应用运行时不联网。内嵌音标字体 `fonts/ipa-regular.woff2` / `fonts/ipa-bold.woff2` 为 **Noto Sans**（Regular / Bold，Copyright 2022 The Noto Project Authors）的子集，采用 **SIL Open Font License 1.1**，许可全文见 `fonts/OFL.txt`，可随应用自由分发。
- **相同方式共享**：基于上游内容的改编作品需以相同许可证发布。
- 应用代码（`app.js`、`styles.css`、`index.html`、`sw.js`、导出 / 生成 / 测试脚本）为独立编写，不含上游代码；上游副本 `apps/magic-english-buddy-tv/` 仅作审计与导出数据之用。

## 六、电视端实测：小米电视 Android 9 + TVBro 3.2.0

实测电视：小米电视（`MiTV-ANSP0`，Android 9 / SDK 28，1920×1080，density 320，CPU `armeabi-v7a`）。

1. **自带 Chrome 50 太旧**：`com.android.chrome` 版本 50.0.2661.89（2016 年），不支持本应用的 `?.` / `??` / `async` 与 CSS Grid / flex gap，页面只剩紫色背景 → 改用在系统 WebView（66.0.3359.158）上运行的电视浏览器。
2. **安装 TVBro（开源，Apache-2.0，GitHub truefedex/tv-bro）**：轻量版 `tvbro-3.2.0-generic-geckoExcluded.apk`（约 4 MB，minSdk 24），通过 ADB 安装：
   ```bash
   adb connect <电视IP>:5555
   adb install -r tvbro-3.2.0-generic-geckoExcluded.apk
   ```
   APK 清单权限：INTERNET / ACCESS_NETWORK_STATE / READ & WRITE_EXTERNAL_STORAGE / CAMERA / RECORD_AUDIO / ACCESS_COARSE_LOCATION / POST_NOTIFICATIONS / WAKE_LOCK / QUERY_ALL_PACKAGES / REQUEST_INSTALL_PACKAGES（浏览器常见权限，摄像头麦克风定位供网页音视频与语音输入用）。卸载：`adb uninstall com.phlox.tvwebbrowser`。
3. **使用方式**：
   - 鼠标：接上罗技 USB 接收器后，Chrome 50 与 TVBro 里都能看到箭头光标移动；应用内所有卡片 / 按钮都是原生 `<button>`，**鼠标左键直接点击即可**（Wi-Fi 下用 `adb shell input tap x y` 模拟点击，已验证可进入字母页并保存进度）。
   - 遥控器：方向键可移动应用内焦点（v3.2.1 起不显示黄色焦点框）；但 **TVBro 默认「虚拟光标」模式下，确定 / OK 键被它用来点击灰色圆点所在位置，不会按下当前焦点按钮**。
     解决：在 TVBro 页面里**长按遥控器 OK** 调出光标菜单 → 选带方向键图标的「直接导航 / Direct navigation」按钮（首次会弹出说明，确认即可）→ 方向键与 OK 都会直接发给网页，应用内焦点移动 + OK 确认全部生效；若遥控器没有长按 OK，可在 TVBro 设置 → 按键里给「Toggle direct navigation」绑定一个键。
   - 返回：TVBro 里短按「返回」键是打开 / 收起它自己的工具栏（不是应用内后退）；应用内各页左上角都有「← 字母表 / ← 单词书 / ← 首页」按钮可点，长按返回键才会网页后退。
   - 备份码分页（`backup.html`，v3.10.1 起长备份码自动分页）：TVBro 默认「虚拟光标」模式下方向键只移动指针、不发给网页，用方向键把指针移到备份码方框上按 OK 点击即可翻页（末页再点回到上一页，电视实机 15:53–15:59 已验证第 1 / 2 页 ↔ 第 2 / 2 页往返）；开启「直接导航」或改用电脑 / 手机浏览器打开时，可直接按 ◀ ▶ 翻页。
4. **电脑开机才可访问**：局域网地址 `http://<电脑IP>:8099/` 需要电脑开着并运行 `启动本地服务.command`；长期使用请用 GitHub Pages 在线版 <https://393556-xiaojiu.github.io/starbud-english-tv/>（HTTPS，可离线缓存，电脑无需开机）。

## 七、从测试版走向正式发版（建议路径）

1. **先在电视浏览器验证**：用 `python3 -m http.server` 起本地服务，在目标电视上跑通三站：字母 / 单词 / 中文语音（MP3 是否可播、新神经语音语速是否合适）、单词动画流畅度、听一听选图片与故事音频。
2. **正式交付浏览器版**：把本目录（静态文件）部署到 HTTPS 静态托管，生成固定链接或二维码，电视浏览器打开即用，同时获得离线 PWA 能力。
3. **需要上架电视应用商店时**：
   - Android TV / 国内电视盒子：用轻量 WebView 壳（或 Tauri / Capacitor）加载本目录静态资源打包 APK / AAB，申请 `INTERNET` 权限即可；
   - 三星 Tizen / LG webOS：把 `index.html` 等作为 web app 包打包（普通网页应用，无原生依赖，直接可封装）。
4. **若要商用或公开大规模分发**：先解决第 3 站的许可问题（替换课程 / 音频为自有内容，或只发布第 1、2 站），再补齐隐私说明与家长须知。
