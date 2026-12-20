# 年度混音带素材

播放器、节律内页和封套工坊根据用户确认的三张效果图制作。角色形象基于用户提供的 DeepSeek（深蓝长发鲸鱼娘）、Claude（橙发白花）、Gemini（淡紫猫耳）、ChatGPT（银发金色羊角）等拟人素材，项目档案里另有 GLM、Kimi、Grok、Qwen。

- `md-cartridge.webp` 是序曲碟匣，保留漫画与标题，年份由网页排入金属铭牌。故事结尾也用它。
- `md-gemini.webp` 和 `md-chatgpt.webp` 是选轨、播放头和推出键的透明贴纸。Claude 的印刷侧像用于节律读数面板。
- `md-spindle.webp`、`md-tray.webp`、`md-key.webp`、`md-key-hot.webp`、`md-metal.webp` 提供机芯、空托盘和金属表面。
- `md-sleeve.webp` 是透视校正后的平面封套，没有点亮称号时用于封面。
- `scene-project.webp` 提供项目资料封面，`scene-hero.webp` 用于序曲和角色夜景海报。

## 称号插画与铭牌

29 枚称号各有一张专属插画 `album-<id>.webp`（约 3:4，无字）和一块配套铭牌 `crest-<id>.webp`（约 5:1，透明背景，中间留空）。称号文字由浏览器排在铭牌中央。称号和插画一一配套，不能混用。

- 原有九款：noir 五十亿调音师、ruby 百亿刻录师、symphony 千亿指挥家、cosmos 万亿唱片典藏家、cyber 单日百问、film 时段人格（午夜场导演等）、aurora 极光留声者、matrix 多轨制作人、ivory 云端藏书家。
- 新增十五款：gramophone 千问留声机、tincan 万问传声筒、nightowl 夜猫电台、dawn 破晓收音师、earlybird 早鸟开麦、weekend 周末加场、hundred 百日留声、fullmoon 满月不停播、band 五人乐团、timbre 模型收藏家、partner 长约搭档、label 厂牌主理人、anthem 千问主打歌、saga 长篇连载、echo 回声大师。
- 模型和金额新增五款，包括 soulmate 本命模型、topspend 头号金主、cost1k 千金一曲、cost10k 万金唱片、cost100k 十万金曲。

新插画的构图要给版式留位：上方 25% 是安静的背景（放铭牌），角色在中段，下方 38% 偏暗、少细节（放大数字）。浅色插画（如早鸟开麦）在 `report_poster.js` 的 `generic` 表里标 `ink:"dark"`，冷色调标 `cold:true`。生成后把 `album-<id>.png`、`crest-<id>.png` 放进一个目录，运行 `python scripts/ingest_art.py --src 目录` 裁切并写入 `assets/`，再重新渲染。

侧写、猜题和盖章使用三张独立角色画。数字在浏览器本地排版，绘图数据来自报告。
