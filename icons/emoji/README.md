# 大图表情素材（Twemoji）

- 来源：[jdecked/twemoji](https://github.com/jdecked/twemoji) v15.1.0 的 `assets/svg/`，文件名即 Unicode 码点（如 `1f34e.svg` 为 🍎）。
- 许可：图形采用 [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/)（版权归 Twitter/X Corp 与 Twemoji 贡献者）。
- 用途：星芽英语 TV 字母例词、单词卡、看图选一选、听一听 · 选图片里的大图表情。小米电视 Android 9 的系统 WebView 66 在字号 >128px 时无法渲染彩色表情位图字体，因此改用本地 SVG 图片显示。
- 由 `scripts/build-emoji-assets.mjs` 按 `data/foundations.json` 与 `data/lessons.json` 里用到的表情自动下载生成，运行时完全离线、不访问任何第三方域名。
