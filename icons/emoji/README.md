# 大图表情素材

本目录共有 **420 个文件**：263 个 Twemoji SVG + 57 个本项目自绘 `x-*.svg` + 100 张水果 / 身体实物照片 WebP（`p-*.webp`）。

## 1. Twemoji（263 个 SVG，第三方开源）

- 来源：[jdecked/twemoji](https://github.com/jdecked/twemoji) v15.1.0 的 `assets/svg/`，文件名即 Unicode 码点（如 `1f34e.svg` 为 🍎，`1f389.svg` 为礼花筒 🎉，v3.8.0 答对喝彩动画用）。
- 许可：图形采用 [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/)（版权归 Twitter/X Corp 与 Twemoji 贡献者）。
- 用途：小九英语 字母例词、单词卡、看图选一选、听一听 · 选图片里的大图表情，以及答对喝彩的礼花筒。小米电视 Android 9 的系统 WebView 66 在字号 >128px 时无法渲染彩色表情位图字体，因此改用本地 SVG 图片显示。
- 由 `scripts/build-emoji-assets.mjs` 按 `data/foundations.json` 与 `data/lessons.json` 里用到的表情自动下载生成（礼花筒 `1f389.svg` 为 v3.8.0 手动新增并纳入预缓存），运行时完全离线、不访问任何第三方域名。

## 2. 本项目自绘图标 `x-*.svg`（57 个，原创）

- v3.7.0 起水果（50 词）与身体（50 词）改用实物照片（见第 3 节），自绘图标只保留系统表情字体没有的：数字 11–50 号牌 40 个（`x-num-11.svg` … `x-num-50.svg`）、人物 14 个（`x-people-*.svg`）、白 / 灰 / 金圆点 3 个（`x-color-white.svg` / `x-color-gray.svg` / `x-color-gold.svg`）。
- 在 `data/foundations.json` 中写作 `x:<名称>`，由 `scripts/build-custom-emoji.mjs` 用 512×512 画布扁平风绘制；许可：全部为本项目原创绘制，随项目代码一同授权，可自由使用。
- 重新生成：`node scripts/build-custom-emoji.mjs`（纯本地）。

## 3. 水果 / 身体实物照片 `p-*.webp`（100 张，v3.7.0 新增）

- `p-fruit-*.webp`（50 张，苹果 … 椰枣）与 `p-body-*.webp`（50 张，头 … 血液）：400×400 白底写实照片，WebP quality 82，合计约 1.19 MB。
- 来源：本项目用 AI 图片生成的白底单物体写实图，逐张目检筛选后由 Pillow 裁切压缩（原图存于 `.workbuddy/photos/`）；无第三方版权素材。
- 在 `data/foundations.json` 中写作 `p:fruit-<slug>` / `p:body-<slug>`（如 `p:fruit-greenapple` → `p-fruit-greenapple.webp`），`data/emoji-map.js` 一一映射；`scripts/build-emoji-assets.mjs` 会自动把本目录全部 `.svg` / `.webp` 纳入预缓存。
