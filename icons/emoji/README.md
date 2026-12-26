# 大图表情素材

本目录共有 **410 个 SVG**，分两类：

## 1. Twemoji（291 个，第三方开源）

- 来源：[jdecked/twemoji](https://github.com/jdecked/twemoji) v15.1.0 的 `assets/svg/`，文件名即 Unicode 码点（如 `1f34e.svg` 为 🍎）。
- 许可：图形采用 [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/)（版权归 Twitter/X Corp 与 Twemoji 贡献者）。
- 用途：星芽英语 TV 字母例词、单词卡、看图选一选、听一听 · 选图片里的大图表情。小米电视 Android 9 的系统 WebView 66 在字号 >128px 时无法渲染彩色表情位图字体，因此改用本地 SVG 图片显示。
- 由 `scripts/build-emoji-assets.mjs` 按 `data/foundations.json` 与 `data/lessons.json` 里用到的表情自动下载生成，运行时完全离线、不访问任何第三方域名。

## 2. 本项目自绘图标 `x-*.svg`（119 个，原创）

- 系统表情字体里没有对应图案的新词（如数字 11–50、梨 / 李子 / 榴莲等水果、叔叔 / 阿姨 / 表哥 / 儿子等人物、头 / 脸 / 额头 / 皮肤等身体部位），在 `data/foundations.json` 中写作 `x:<名称>`（如 `x:fruit-pear`、`x:num-11`），由 `scripts/build-custom-emoji.mjs` 用 512×512 画布扁平可爱风绘制到本目录的 `x-<名称>.svg`：
  - `x-num-11.svg` … `x-num-50.svg`：蓝底白字号牌 40 个（仿键帽风格，1–9 仍用系统键帽字符 1️⃣…9️⃣，10 用 🔟）
  - `x-fruit-*.svg`：梨、李子、石榴、柿子、无花果、木瓜、火龙果、荔枝、榴莲、杨桃等 29 个
  - `x-people-*.svg`：叔叔、阿姨、表哥、儿子、女儿、朋友、邻居、司机、牙医、工程师、兽医、邮递员、理发师、清洁工 14 个
  - `x-body-*.svg`：头、脸、额头、眉毛、睫毛、眼皮、脸颊、下巴、嘴唇、胡子、脖子、喉咙、肩膀、手臂、手肘、手腕、手掌、手指、拇指、拳头、胸、肚子、腰、胯、背、脊柱、肋骨、膝盖、脚踝、脚后跟、脚趾、皮肤、关节 33 个
  - `x-color-*.svg`：v3.4.0 颜色扩充新增 3 个圆点——`x-color-white.svg`（白，带灰蓝描边与内圈）、`x-color-gray.svg`（灰）、`x-color-gold.svg`（金，带金边与星光），与 Twemoji 圆点同为扁平圆形 + 左上柔光；其余 9 色用 Twemoji（红 `1f534`、黄 `1f7e1`、蓝 `1f535`、绿 `1f7e2`、紫 `1f7e3`、粉 🌸 `1f338`、橙 `1f7e0`、黑 `26ab`、棕 `1f7e4`）
- 许可：全部为本项目原创绘制（纯手写 SVG 图形，无第三方素材、无字体依赖），随项目代码一同授权，可自由使用；与 Twemoji 混排显示。
- `scripts/build-emoji-assets.mjs` 遇到 `x:` 开头且本地已有 `x-*.svg` 时直接写入 `data/emoji-map.js`，不再联网下载。
- 重新生成：`node scripts/build-custom-emoji.mjs`（纯本地，会先清理旧的 `x-*.svg` 再重绘全部 119 个）。
