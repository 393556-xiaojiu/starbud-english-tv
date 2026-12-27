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
    02-voice.js             语音：445 条 mp3 映射 VOICE_MAP/VOICE_SEGMENTS、分词拼接朗读
    03-svg-catalog.js       SVG 图形 + 12 个游戏目录 GAMES（加关卡先在这里登记）
    04-home-framework.js    首页渲染 + 通用游戏框架（计分/贴纸/结算）
    05-game-couten.js       凑十法闯关（拖圆凑十）
    06-logic-tools.js       逻辑大冒险图示工具（天平/排队/图形）
    07-question-bank.js     程序化出题：其余 11 个游戏的题库生成器 buildQuestions(id)
    08-game-render.js       游戏渲染与答题 + 通用拖拽 + 手写 3D 投影
    09-pet-star.js          星星人宠物养成/小屋/打卡/猫头鹰 + 启动入口
    owl-model-data.js       猫头鹰 GLB 模型的 base64 内嵌（file:// 不能 fetch 本地模型）
    10-tv-remote.js         电视层：左上角返回/主页按钮、底部大字字幕、视频点按
  voice/                    445 条中文讲解语音 mp3（64kbps 单声道），v001.mp3…
  img/                      星星人海报图 img-01.jpg、原画 webp 等
  cat/                      8 件装扮图片 acc-*.webp（蝴蝶结/帽子/眼镜/围巾/铃铛/皇冠/魔杖/披风）
  video/video-1.mp4         星星人待机视频（6 秒循环）
```

## 电视排版说明（改布局先看这里）

按 1920×1080 真正横屏重排，不是放大手机版：

- **首页**：左栏 500px（标题/星星数/今日任务/宠物卡）+ 右栏 12 个游戏 4 列 × 3 行（游戏地图 8 个 4×2 + 逻辑大冒险 4 个 4×1），贴纸图鉴和陪玩提示在下方滚动查看。
- **游戏页**：左主区（题干/舞台/选项横排大按钮）+ 右侧栏 340px（星星人经验 + 小提示），侧栏不遮挡题目。
- **小屋页**：左舞台（星星人视频）+ 右栏 520px（摸摸/喂鱼干/玩毛线球竖排大按钮 + 每日打卡），成长路线和换装衣橱整行在下方。
- **打卡页**：左栏（连续/累计统计 + 今日任务 + 打卡按钮）+ 右栏（日历 + 连续奖励）。
- 字号按钮（1920 基准）：正文 ≥28px、标题 ≥56px、可点按钮 ≥96×96px；1366×768 时 `tv-layout.css` 末尾媒体查询等比收紧。
- 操作：遥控器移动指针 + OK 点击；拖拽玩法都有点选替代（点一下再点目标）；左上角固定「← 返回 / ⌂ 主页」；讲解语音点读并在底部显示大字字幕。
- 改电视排版只改 `assets/css/tv-layout.css`；改组件颜色外观改 `assets/css/base.css`（tv-layout 后加载，同名规则以 tv-layout 为准）。

## 怎么改

### 改题库 / 难度
- 凑十法：`05-game-couten.js` 的 `buildCoutenRounds()`。
- 其余 11 个游戏：`07-question-bank.js` 的 `buildQuestions(id)`，按游戏 id 分支，每个生成器产出 50+ 不重复题；改数字范围、题量、难度梯度都在对应分支里。题目对象字段照现有题目抄（题干 speak、答案、选项、讲解 explain 等）。
- 改了题干文案注意语音：朗读先查 `02-voice.js` 的整句映射，查不到按数字/短语片段拼接，再查不到回退系统合成音；新句子最好补录 mp3 并登记映射。

### 加一个新关卡
1. `03-svg-catalog.js` 的 `GAMES` 数组加一项：`{id, name, unit, desc, color, bg, icon}`，逻辑类加 `zone:"logic"`（首页自动出卡片，4 列网格自动排）。
2. `07-question-bank.js` 的 `buildQuestions(id)` 加对应 id 的出题分支。
3. 如需特殊舞台渲染，在 `08-game-render.js` 加渲染分支；普通选择题走通用框架不用改。
4. 同步更新 `manifest.json` 的 levels 清单。

### 换图片 / 语音 / 视频
- 装扮：直接覆盖 `assets/cat/acc-*.webp`（保持文件名和透明底）。
- 星星人海报：覆盖 `assets/img/img-01.jpg`；待机视频：覆盖 `assets/video/video-1.mp4`（建议 720×720、H.264、几秒循环、≤1MB）。
- 语音：新 mp3 放 `assets/voice/`（64~96kbps 单声道），在 `02-voice.js` 的 `VOICE_MAP`（整句）或 `VOICE_SEGMENTS`（数字/短语片段）里登记「台词原文 → 文件名」。
- 猫头鹰模型：把新 GLB 转 base64 替换 `assets/js/owl-model-data.js` 里的字符串（命令：`base64 -w0 owl.glb`）。

### 改宠物 / 打卡规则
`09-pet-star.js`：经验、等级、装扮解锁、进化、打卡奖励都在这里；存档结构在 `01-core.js`（改存档字段注意旧存档兼容）。

## Chromium 66 兼容红线（Android 9 电视 WebView，务必遵守）

目标内核 Chromium 66（2018 年），以下写法**禁止**，用了会整页白屏或样式失效：

- JS：可选链 `?.`、空值合并 `??`、逻辑赋值 `||=`/`&&=`、类字段 `#private`、top-level await、ES Module `import/export`（只能普通 `<script>`）、`Array.prototype.at()`、`String.prototype.replaceAll()`、`structuredClone()`、可选 catch 绑定 `catch {}`。
- CSS：`:has()`、`aspect-ratio`、`clamp()`、`inset:` 简写、`gap` 用在 flex 上（66 不支持，间距用 margin；grid 的 `grid-gap` 可以）、`focus-visible`（用 `focus`）。
- 资源：全部相对路径 `./assets/...`，禁止以 `/` 开头；禁止任何外链（CDN、Google Fonts、图床、统计脚本）；禁止 fetch 本地文件（file:// 会被拦截，模型类资源用 base64 内嵌，见 owl-model-data.js）。
- 语音用本地 mp3（不要 wav/ogg）；不自动播放讲解，点读 + 大字字幕。
- 改完自查：在源码目录执行
  `grep -rnE '\?\.|\?\?|:has\(|aspect-ratio|clamp\(' index.html assets/css assets/js/0*.js assets/js/10-*.js`
  应无结果（lib-three.min.js 和 owl-model-data.js 除外，勿改）。

## 本地预览

- 最简单：浏览器直接打开 `index.html`（file://），断网可玩。
- 或起本地服务：`python3 -m http.server 8000` 后访问 `http://localhost:8000`。
- 电视尺寸检查：浏览器窗口拉到 1920×1080 和 1366×768 各看一遍四页，确认无横向滚动条、按钮够大。

## 打包命令

在解压目录（index.html 所在层）执行，ZIP 根目录直接是 index.html：

```bash
zip -r math-space.zip index.html manifest.json README-WORKBUDDY.md assets
```

整个 ZIP 保持 ≤30MB（当前约 9.5MB，语音占大头）。

## 关卡一览

一年级（6–7 岁），每局 6–8 题、题库每游戏 50+ 不重复，单局约 2–3 分钟：
凑十法闯关、点数小星星、比大小擂台、分与合、图形小侦探、搭积木数一数、数轴小青蛙、找规律、分类小管家、排队推理、天平代换、图形推理；另含星星人宠物养成、每日打卡、贴纸收集，进度存本机 localStorage。
