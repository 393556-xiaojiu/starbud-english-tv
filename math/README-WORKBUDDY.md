# 小九数学乐园（电视离线版）— WorkBuddy 修改指南

解压后直接双击 `index.html` 就能玩（断网、file:// 均可）。源码未压缩未混淆，改完重新打包即可，不需要构建工具、不需要装依赖。

## 目录结构

```
index.html                  入口：四页 DOM（首页/游戏页/星星人小屋/打卡页）+ 按序加载 css/js
manifest.json               关卡清单、文件用途、各目录大小（改完内容同步更新）
README-WORKBUDDY.md         本文件
assets/
  css/
    base.css                基础样式：各游戏/宠物组件外观（颜色、圆角、动画）
    tv-layout.css           电视横屏重排：1920x1080 布局、字号、按钮、1366 收紧
  js/                       普通 script、全局作用域，必须按文件名顺序加载，勿调序
    lib-three.min.js        Three.js 本地库（3D 图形/猫头鹰），勿改
    01-core.js              基础工具 + 本机存档（localStorage）
    01b-math-text.js        数字读法规范化 normalizeMathText()：10→十、2个→两个、18→十八…（整句查表与合成共用）
    00-pinyin.js            汉字拼音表 + rubifyText()：题面/图形选项的汉字包成 span.py[data-py]（显示拼音、不改 textContent）
    02-voice.js             语音：整句优先（VOICE_WHOLE，v3.12.0）→ 回退 489 条片段映射 VOICE_MAP/VOICE_SEGMENTS 分词拼接；解码裁首尾静音、解码后统一峰值安全增益（v3.12.1：`VOICE_GAIN=1.6` 约 +4 dB、按峰值 0.97 封顶、缓存不叠乘）、整段一次排程 + 按词性/标点留停顿
    02b-voice-whole.js      整句语音映射表 VOICE_WHOLE（自动生成，勿手改）：783 条规范化文本 → ./assets/voice/whole/w<哈希>.mp3
    03-svg-catalog.js       SVG 图形 + 10 个游戏目录 GAMES（加关卡先在这里登记；v3.11.14 移除 点数小星星 / 比大小擂台）
    04-home-framework.js    首页渲染 + 通用游戏框架（计分/贴纸/结算）
    05-game-couten.js       凑十法闯关（拖圆凑十）
    06-logic-tools.js       逻辑大冒险图示工具（天平/排队/图形）
    07-question-bank.js     程序化出题：9 个游戏的题库生成器 buildQuestions(id)（v3.11.14 已下架的 count / compare 分支保留未删，仅不在 GAMES 展示）
                            + 末尾固定题库 mathBankFor(id) / bankDraw(id)（v3.12.0）：每游戏固定种子凑 ≥50 道不同题、按题位分池，每局每池随机抽 1 题
    08-game-render.js       游戏渲染与答题 + 通用拖拽 + 手写 3D 投影
    09-pet-star.js          星星人宠物养成/小屋/打卡/猫头鹰 + 启动入口
    owl-model-data.js       猫头鹰 GLB 模型的 base64 内嵌（file:// 不能 fetch 本地模型）
    10-tv-remote.js         电视层：左上角返回/主页按钮、底部大字字幕、视频点按
    11-tv-dpad.js           遥控方向键指针（.tv-focus 单一高亮）+ 轻点
  voice/                    489 条旧片段语音 mp3（24kHz 64kbps 单声道，童声 xiaoyi；v3.12.0 起作回退用），v001.mp3…v489.mp3
  voice/whole/              783 条整句语音 mp3（v3.12.0；zh-CN-XiaoxiaoNeural 女声老师版、语速 -5%、24kHz 48kbps 单声道），文件名 w<内容哈希>.mp3
  img/                      星星人海报图 img-01.jpg、原画 webp 等
  cat/                      8 件装扮图片 acc-*.webp（蝴蝶结/帽子/眼镜/围巾/铃铛/皇冠/魔杖/披风）
  video/video-1.mp4         星星人待机视频（6 秒循环）
```

## 电视排版说明（改布局先看这里）

按 1920×1080 真正横屏重排，不是放大手机版：

- **主题（v3.11.5）**：与英语乐园一致的深紫星空渐变（base.css 末尾 v3.11.5 段；渐变与星点画在 fixed 的 body::before / body::after 上，html 底色 #120D30 兜底），卡片/按钮/画布/猫屋/打卡全部深色化，黄字强调、青绿表示答对。
- **首页**：左栏 480px（标题单行 56px/星星数/今日任务/宠物卡）+ 右栏 10 个游戏（游戏地图 6 个 3 列 × 2 行 + 逻辑大冒险 4 个 4×1）+ 贴纸图鉴 10 列 1 行 + 下方整宽「陪玩小提示」（v3.11.13 起 1920×937 电视可用视口一屏放下，v3.11.14 移除点数小星星 / 比大小擂台后为 6 + 4 张卡、10 张贴纸）。
- **游戏页**：左主区（题干/舞台/选项横排大按钮）+ 右侧栏 340px（星星人经验 + 小提示），侧栏不遮挡题目。
- **小屋页**：左舞台（星星人视频）+ 右栏 520px（摸摸/喂鱼干/玩毛线球竖排大按钮 + 每日打卡），成长路线和换装衣橱整行在下方。
- **打卡页**：左栏（连续/累计统计 + 今日任务 + 打卡按钮）+ 右栏（日历 + 连续奖励）。
- 字号按钮（1920 基准）：正文 ≥28px、标题 ≥56px、可点按钮 ≥96×96px；1366×768 时 `tv-layout.css` 末尾媒体查询等比收紧。
- 一屏原则：全部 10 个游戏在 1920×1080 / 1920×937 下首屏都不用滚动（选项底边 ≤ 975px，不被底部字幕压住）；凑十法拖满十后进入 `.couten-done` 紧凑态（十格框缩小、三步卡片单行、选项 92px 高），答对后 `.couten-solved` 收起十格框，反馈和「下一题」仍在首屏。
- 操作：遥控器移动指针 + OK 点击；拖拽玩法都有点选替代（点一下再点目标）；「← 返回 / ⌂ 主页 / 英语乐园 →」在页面左上角随页面滚走（不再固定压住药丸/圆点）；讲解语音点读并在底部显示大字字幕（单行 36px，bottom 12px）。
- 改电视排版只改 `assets/css/tv-layout.css`；改组件颜色外观改 `assets/css/base.css`（tv-layout 后加载，同名规则以 tv-layout 为准）。

## 怎么改

### 改题库 / 难度
- 凑十法：`05-game-couten.js` 附近的 `buildCoutenRounds()`（在 `07-question-bank.js` 顶部）。
- 其余 9 个游戏：`07-question-bank.js` 的 `buildQuestions(id)`，按游戏 id 分支；改数字范围、题量、难度梯度都在对应分支里。题目对象字段照现有题目抄（题干 speak、答案、选项、讲解 explain 等）。
- **固定题库（v3.12.0）**：网页不再直接调生成器出题，而是走 `07-question-bank.js` 末尾的 `mathBankFor(id)`（用固定种子 `math-bank-v1|<id>` 替换 `Math.random` 反复跑原生成器，按 `q.key` 去重凑够 ≥50 道不同题，并按「题位」分池：同一题位的难度 / 题型保持原样）+ `bankDraw(id)`（每局每个题位随机抽 1 题，题量不变）。改了出题内容必须同步重生成整句语音（见下），因为 `enumerate.mjs` 用同一个 `mathBankFor(id)` 枚举文本——网页念到的就是脚本枚举到的。
- **改完题库 / 文案后重生成整句语音**（仓库根目录 `apps/starbud-english-tv/` 执行）：
  1. `node scripts/math-voice/enumerate.mjs` —— 重建固定题库、按 04/05/08 朗读规则枚举全部朗读文本、数字规范化后去重，写出 `scripts/math-voice/voice-manifest.json` 与 `math/assets/js/02b-voice-whole.js`；
  2. `EDGE_PROXY="" SEM=6 TTS_TIMEOUT=12 python3 scripts/math-voice/synth.py` —— edge-tts 批量合成到 `math/assets/voice/whole/`（断点续跑：合法 mp3 自动跳过；音色 zh-CN-XiaoxiaoNeural、语速 -5%）；
  3. `node scripts/math-voice/verify.mjs` —— 验收：覆盖率必须 100%、783 条文件全部合法、映射表与 manifest 一致、输出总字节；
  4. `node scripts/math-voice/make-audition.mjs` —— 生成随机 20 句试听页到 `audit/xiaoxiao-whole-audition-v3.12.html`；
  5. `node scripts/build-math-precache.mjs` —— 重建 `precache.json`（新增 / 删除的整句 mp3 自动同步进预缓存）。
- 朗读流程：`speak(text)` / `speakParts(parts)` 先用 `normalizeMathText` 规范化再查 `VOICE_WHOLE` 整句（命中即一条录音直出、无分词间隙），查不到才回退旧分词拼接；再查不到回退系统合成音。夸奖句 5 条也是整句录音，答对时 `markCorrect` 用 `speakParts([夸奖, 结果])` 两段连续播。
- **音量增益（v3.12.1）**：电视上数学语音曾偏小，`02-voice.js` 的 `getVoiceBuffer` 在 `trimVoiceBuffer` 之后调用 `applyVoiceGain(ctx, buf)`——`var VOICE_GAIN = 1.6`（约 +4 dB），每条按峰值 `pk * g > 0.97` 封顶防破音（`g <= 1.001` 原样返回），结果存进 `voiceBufCache` 不会重复叠乘；整句、旧片段、回退片段都生效。调音量只改这一处常量即可。
- 题面/选项自动加拼音：`setPrompt()` 与图形选项 label 走 `rubifyText(text)`；`00-pinyin.js` 的 `PINYIN_MAP` 覆盖题库常用汉字（多音字 个 gè、长 cháng、数 shǔ、重 chóng、只 zhī 已手工覆盖），词组特例在 `PINYIN_PHRASES`（一样重、重复、数一数）。新增汉字要补进 PINYIN_MAP，否则该字不显示拼音。
- 立体图形（图形小侦探）：`07-question-bank.js` 的 `SHAPE_DEFS` 9 种 —— cube 正方体 / cuboid 长方体 / cylinder 圆柱 / sphere 球 / cone 圆锥 / prism3 三棱柱 / pyramid4 四棱锥 / prism6 六棱柱 / frustum 圆台，各带 name/round/roll/hint；`08-game-render.js` 的 `drawSolid` 用 `prismFaces / pyramidFaces / frustumFaces` 投影，`setup3D(canvas, draw, yaw, pitch, {spin:0.008})` 空闲自动慢慢转，按住拖动可自己转（松手后 36 帧再恢复自转）。
- 答对反馈：每题带 `result`（显示）与 `resultSpeak`（朗读），`markCorrect` 只显示/朗读「夸奖 + result」；长解释 `explain/explainSpeak` 仅在答错（第 2 次起追加）时出现。
- 数轴小青蛙（v3.11.7）：答题前只显示小青蛙和起点数字牌（`#posBadge`），不画跳跃虚线弧、不放「?」目标框；`setupFrogDrag` 的判定逻辑不变，答对后 `markCorrect` 给 `.numberline` 加 `.solved`，CSS 才把 `.nl-arc` 从 `opacity:0` 淡入到 1，并把数字牌移到落点答案。
- 课堂标注（v3.11.8）：标注层本体在上层目录 `../annotate.js`（`math/index.html` 末尾 `<script src="../annotate.js">` 引入；单独把 math 目录拷出去双击时该脚本 404，标注功能不可用但其余不受影响）。数学页在 4 个切题 / 切页入口调 `if (window.Annot) window.Annot.autoClear();`：`08-game-render.js` 的 `renderQuestion()`、`09-pet-star.js` 的 `hideAllViews()`、`04-home-framework.js` 的 `finishGame()`、`05-game-couten.js` 的 `coutenRound()`——换题时自动擦掉红笔笔迹（标注开启状态保留）。改这些函数时请保留该行。
- 答题反馈与「下一题」（v3.11.9）：`#feedback`、`#nextBtn` 现在在右侧栏 `<aside class="tv-game-side" id="tvGameSide">` 内（`index.html`），**不要再挪回 `.prompt-card` 选项下方**——那里会被底部固定字幕条 `#tvSubtitle` 压住、把按钮挤出 1080 视口。`04-home-framework.js` 的 `showFeedback()` 给 `#tvGameSide` 加 `.fb-on`（`tv-layout.css` 用它隐藏 `.tv-tip` 小提示腾位置），`hideFeedback()` 移除；窄栏样式在 `tv-layout.css` 的 `.tv-game-side .feedback` / `.tv-game-side .next-btn`（含 1500px 媒体查询收紧）。凑十法在 `tv-layout.css` 给 `.couten-row .side-balls{gap:0;max-width:460px}`，保证 9 个待拖圆最多 5+4 两行，不把页面撑到 1092px。
- 标注画布高度（v3.11.9）：`../annotate.js` 在数学首页（内容高 1400px）时设过 1400px 画布，进游戏页后会自动重测回 1080px（`measure()` 先临时 `display:none` 再量 `scrollHeight`，并用 `ResizeObserver` 监听 `.wrap`、`scheduleMeasure(80)` 防抖）。改页面结构时不要给 `body` / `.wrap` 设固定高度，内容高度变化会自动触发重测。

### 加一个新关卡
1. `03-svg-catalog.js` 的 `GAMES` 数组加一项：`{id, name, unit, desc, color, bg, icon}`，逻辑类加 `zone:"logic"`（首页自动出卡片，4 列网格自动排）。
2. `07-question-bank.js` 的 `buildQuestions(id)` 加对应 id 的出题分支。
3. 如需特殊舞台渲染，在 `08-game-render.js` 加渲染分支；普通选择题走通用框架不用改。
4. 同步更新 `manifest.json` 的 levels 清单。

### 换图片 / 语音 / 视频
- 装扮：直接覆盖 `assets/cat/acc-*.webp`（保持文件名和透明底）。
- 星星人海报：覆盖 `assets/img/img-01.jpg`；待机视频：覆盖 `assets/video/video-1.mp4`（建议 720×720、H.264、几秒循环、≤1MB）。
- 语音：新片段 mp3 放 `assets/voice/`（24kHz 64kbps 单声道 mp3，无 ID3 头也可），在 `02-voice.js` 的 `VOICE_MAP`（整句）或 `VOICE_SEGMENTS`（数字/短语片段）里登记「台词原文 → 文件名」；整句语音（v3.12.0 起主力）放 `assets/voice/whole/`，由上面的 `enumerate.mjs → synth.py → verify.mjs` 生成与登记，勿手改 `02b-voice-whole.js`。
  - 现有 489 条全部由 edge-tts `zh-CN-XiaoyiNeural`（rate=+5%, pitch=+10Hz）重新合成，比旧音色更活泼；
  - 分段假设 `VOICE_MAP` 300 条 + `VOICE_SEGMENTS` 189 条；数字 0–20、100 在 SEGMENTS 里单字/单念；
  - 录音首尾静音（v3.11.6）：新童声每条自带约 0.16s 头静音 + 0.85s 尾静音，`trimVoiceBuffer` 在解码后按「5ms 帧 RMS > 峰值 3%」找到语音起止，头留 `VOICE_TRIM_HEAD=0.015`、尾留 `VOICE_TRIM_TAIL=0.05`，两端 5ms 淡出；换新录音时如果首尾静音不同也不用改参数。
  - 停顿规则在 `02-voice.js`：`VOICE_GAP_BASE=60`（词间）、`VOICE_GAP_OP=120`（数字与「加/减/等于/大于/小于/和/分成…」两侧）、相邻数字 90ms、`voicePauseFor`（逗号顿号分号冒号 240ms、句号问号感叹号 360ms）；`tokenizeVoice` 返回 `[{src, gap}]`，`chainVoice` 把所有段一次按「段长 + gap」排到 WebAudio 时间线（不再 onended 逐段接力），`speakParts` 的多段按 `VOICE_GAP_BASE` 留白。裁剪余量本身约 65ms，所以实际词间空白 ≈ 125ms、算符两侧 ≈ 185ms。
- 猫头鹰模型：把新 GLB 转 base64 替换 `assets/js/owl-model-data.js` 里的字符串（命令：`base64 -w0 owl.glb`）。

### 改宠物 / 打卡规则
`09-pet-star.js`：经验、等级、装扮解锁、进化、打卡奖励都在这里；存档结构在 `01-core.js`（改存档字段注意旧存档兼容）。

## Chromium 66 兼容红线（Android 9 电视 WebView，务必遵守）

目标内核 Chromium 66（2018 年），以下写法**禁止**，用了会整页白屏或样式失效：

- JS：可选链 `?.`、空值合并 `??`、逻辑赋值 `||=`/`&&=`、类字段 `#private`、top-level await、ES Module `import/export`（只能普通 `<script>`）、`Array.prototype.at()`、`String.prototype.replaceAll()`、`structuredClone()`、可选 catch 绑定 `catch {}`。
- CSS：`:has()`、`aspect-ratio`、`clamp()`、`inset:` 简写、`gap` 用在 flex 上（66 不支持，间距用 margin；grid 的 `grid-gap` 可以）、`focus-visible`（用 `focus`）。
- 资源：全部相对路径 `./assets/...`，禁止以 `/` 开头；禁止任何外链（CDN、Google Fonts、图床、统计脚本）；禁止 fetch 本地文件（file:// 会被拦截，模型类资源用 base64 内嵌，见 owl-model-data.js）。
- 语音用本地 mp3（不要 wav/ogg）；不自动播放讲解，点读 + 大字字幕。
- 改完自查：在本目录（math/）执行
  `grep -rnE '\?\.|\?\?|:has\(|aspect-ratio|clamp\(' index.html assets/css assets/js/0*.js assets/js/10-*.js assets/js/11-*.js`
  应无结果（lib-three.min.js 和 owl-model-data.js 除外，勿改；注释里也不要写这些字样）。

## 本地预览

- 最简单：浏览器直接打开 `index.html`（file://），断网可玩。
- 或起本地服务：`python3 -m http.server 8000` 后访问 `http://localhost:8000`。
- 电视尺寸检查：浏览器窗口拉到 1920×1080 和 1366×768 各看一遍四页，确认无横向滚动条、按钮够大。

## 打包命令

在解压目录（index.html 所在层）执行，ZIP 根目录直接是 index.html：

```bash
zip -r math-space.zip index.html manifest.json README-WORKBUDDY.md assets
```

整个 ZIP 视语音而定：v3.11.14 前约 9.5 MB；v3.12.0 加入 783 条整句语音后（v3.12.1 只改 `02-voice.js` 播放增益，体积不变） math/ 目录合计约 28.4 MB（489 旧片段 8.1 MB + 783 整句 18.2 MB + 脚本 / 图形 / 视频等），整包不再保证 ≤30MB。

## 关卡一览

一年级（6–7 岁），每局 6–8 题、题库每游戏 50+ 不重复，单局约 2–3 分钟：
凑十法闯关、分与合、图形小侦探、搭积木数一数、数轴小青蛙、找规律、分类小管家、排队推理、天平代换、图形推理（共 10 个；v3.11.14 已移除点数小星星与比大小擂台，旧存档里这两个游戏的累计答对与贴纸留在 localStorage 不再展示，不影响其他游戏）；另含星星人宠物养成、每日打卡、贴纸收集，进度存本机 localStorage。
