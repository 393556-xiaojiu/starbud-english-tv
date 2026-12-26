# 音频目录说明

本目录共有 **955 条 MP3 音频**（108 条上游课程 MP3 + 395 条自编英文 MP3 + 370 条自编中文释义 MP3 + 46 条自编中文题干 MP3 + 36 条自编故事答案英文 MP3），分为五组，来源与许可证不同：

## 1. 句子故事课程音频：108 条 `.mp3`（来自上游，仅限非商业）

- 来自 [`xckevin/magic-english-buddy`](https://github.com/xckevin/magic-english-buddy)，固定提交 `ff265bb1aa86fc42a7189d05fa2a6f6a2ce1bf47`。
- 许可：**[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans)**（署名-非商业性使用-相同方式共享）。
- 文件名多为课程 ID / 句子序号（如 `l1_001_...mp3`），由 `scripts/export-from-upstream.mjs` 原样复制，未重编码。

## 2. 字母与单词英文发音：395 条 `.mp3`（本项目自编）

- 26 条字母名：`f_letter_<a…z>.mp3`（朗读字母名，如 A → "ay"，W → "double you"）
- 369 条例词 / 单词：`f_word_<单词>.mp3`（26 个字母例词 + 8 类 362 个常用单词，去重后 369 个词；多词短语以连字符连接，如 `f_word_green-apple.mp3`、`f_word_police-officer.mp3`）
- 语音：微软神经网络语音 **en-US-AvaNeural**（自然、亲切），语速 **-4%（字母）/ -6%（单词）**；采样 24kHz，码率 **96kbps** MP3
- 生成工具：`edge-tts`（`python3 -m pip install --user "edge-tts>=6.1,<8"`），脚本会自动改用 96kbps 高码率输出；仅生成时需要联网；生成后应用运行完全离线。
- v3.3.0 随题库从 48 词扩到 356 词（7 类各 50 词 + 颜色 6 词），本组由 90 条扩至 390 条：新增 300 条英文音频（600 条新增自编音频中英文、中文各一半），原有 90 条继续复用未重录。
- v3.4.0 颜色类扩到 12 个常用色（新增 orange 橙色 / black 黑色 / white 白色 / brown 棕色 / gray 灰色 / gold 金色），本组由 390 条扩至 395 条：新增 5 条英文音频（`f_word_black.mp3`、`f_word_white.mp3`、`f_word_brown.mp3`、`f_word_gray.mp3`、`f_word_gold.mp3`）；orange 与水果 / 字母例词同形同音，继续复用已有的 `f_word_orange.mp3` 不重录。

## 3. 中文释义音频：370 条 `.mp3`（本项目自编，v3 新增，v3.3.0 / v3.4.0 扩充）

- 文件：`f_zh_<单词>.mp3`（如 `f_zh_cat.mp3` 读“猫”，`f_zh_apple.mp3` 读“苹果”，`f_zh_eleven.mp3` 读“十一”）；颜色 orange（橙色）因与水果 orange（橙子）同形异义，单独命名为 `f_zh_orange-color.mp3` 读“橙色”，`f_zh_orange.mp3` 仍读“橙子”（字母 O 例词与水果共用）
- v3.4.0 新增 6 条中文释义：`f_zh_orange-color.mp3`（橙色）、`f_zh_black.mp3`（黑色）、`f_zh_white.mp3`（白色）、`f_zh_brown.mp3`（棕色）、`f_zh_gray.mp3`（灰色）、`f_zh_gold.mp3`（金色）；生成脚本 `build-foundations.mjs` 用 `ZH_AUDIO_OVERRIDES` 为同形异义词指定专属文件名，避免同名的中文释义互相覆盖或报错
- 语音：微软神经网络语音 **zh-CN-XiaoxiaoNeural**（普通话女声，温暖自然），语速 **-6%**，码率 **96kbps** MP3
- 用途：**先读中文意思、再读英文**，解决零基础孩子听不懂纯英文题面的问题。

## 4. 看图选一选中文题干语音：46 条 `.mp3`（本项目自编，v3.2.0 新增）

- 文件：`q_zh_<题目id>.mp3`（如 `q_zh_l1_001_q1.mp3` 读“红色是哪个？”，`q_zh_l1_001_q2.mp3` 读“谁发现了苹果？”）
- 语音：微软神经网络语音 **zh-CN-XiaoxiaoNeural**，语速 **-6%**，码率 **96kbps** MP3
- 用途：句子故事「看图选一选」的中文提问（题干文字同步存于 `data/quiz-zh.json`），解决零基础孩子看不懂 / 听不懂英文原题（What color is the apple?）的问题；题目仍是上游原题，只把**提问方式**改为中文，属于本项目自编语音。
- 生成工具：`node scripts/build-quiz-zh.mjs`（题目变动时运行；`--force` 重做全部，需联网）

> 历史：v3.0.0 及更早为 macOS `say`（Samantha / Tingting）+ AAC，机械且偏快；v3.0.1/v3.0.2 为 en-US-EmmaNeural（-12%/-18%，48kbps），因语速拖太慢发闷、像“鸭子叫”被反馈；v3.0.3 起改为 en-US-AvaNeural（-4%/-6%）+ 96kbps。旧 `.m4a` 存于 `.workbuddy/legacy-m4a-v3.0/` 备查。

## 5. 故事答案英文语音：36 条 `.mp3`（本项目自编，v3.8.0 新增）

- 文件：`qa_<answer>.mp3`（如 `qa_happy.mp3` 读 Happy、`qa_red.mp3` 读 Red、`qa_echo_valley.mp3` 读 Echo Valley），按 `data/lessons.json` 中 46 道 `image_choice` 题的 36 个不重复答案生成（1 个答案对应多题时共用一条）
- 语音：微软神经网络语音 **en-US-AvaNeural**，语速 **-10%**（比单词音频更慢，方便零基础孩子跟读），码率 **96kbps** MP3，单条约 1.1–1.8 秒，合计约 0.5 MB
- 用途：句子故事练习**答对后**用英文把正确答案读一遍，加深读音印象（答错不读）；拼一拼单词（cat / dog / sun）直接复用题目自带的英文单词音频，不重复合成
- 生成工具：`node scripts/build-answer-audio.mjs`（题目变动时运行；`--force` 重做全部，需联网）

## 重新生成

```bash
# 首次安装生成工具（仅生成时需要联网）
python3 -m pip install --user "edge-tts>=6.1,<8"

cd apps/starbud-english-tv
node scripts/build-foundations.mjs          # 补缺：词表里新增的词才合成，已有且大小正常的音频自动跳过
node scripts/build-foundations.mjs --force  # 全部重新合成（765 条：395 英文 + 370 中文，约 4 分钟）
node scripts/build-quiz-zh.mjs               # 看图选一选中文题干（46 条，已有自动跳过）
node scripts/build-quiz-zh.mjs --force       # 重做全部中文题干语音
node scripts/build-answer-audio.mjs          # 故事答案英文语音（36 条，已有自动跳过）
node scripts/build-answer-audio.mjs --force  # 重做全部答案英文语音
```

- 脚本会同步更新 `data/foundations.json` 与根目录 `precache.json`；不要在 `audio/` 里保留旧版 `f_*.m4a`，否则会被一并预缓存。
- 节点：`node --check scripts/build-foundations.mjs`。

## 许可边界（重要）

- 第 1 组（108 条 MP3）来自上游，仅限非商业使用，须署名并以相同方式共享；
- 第 2、3、5 组（765 条 + 36 条答案语音）为本项目自编文本 + 通用神经语音合成，不含第三方录音素材；但与第 1 组一起分发时，整体仍须遵守 CC BY-NC-SA 4.0。
- 回退：电视浏览器无法播放音频时，应用会自动改用浏览器自带的 `speechSynthesis` 朗读（英文 `en-US`、中文 `zh-CN`，语速已同步放慢）。
