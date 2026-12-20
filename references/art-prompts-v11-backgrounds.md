# v11 章节场景背景

每章一张 16:9 场景图，存为 `bg-<章节>.png` 后运行 `python scripts/ingest_art.py --src <目录>`，裁成 1600×900 写入 `assets/bg-<章节>.webp`。`render.py` 以 CSS 变量 `--bg-<章节>` 嵌入一次，故事页、首页音轨卡共用。缺图时该页只剩底色，渲染时会在 stderr 提示。

章节：intro、volume、models、cost（模型与花费的费用页）、asks、clock（作息电台三页共用）、pulse、band、works、reveal（称号揭晓和称号墙）、outro。

## 通用前缀

Ultra-wide cinematic background plate for a premium "annual mixtape" music-themed year-in-review app. Polished Japanese anime film background art style: rich painterly detail, volumetric light, fine linework, subtle film grain. Color grade: warm amber, copper and honey-gold highlights against deep espresso-brown and near-black shadows. COMPOSITION IS CRITICAL: detailed subjects only along the far left edge, far right edge and bottom edge; the central half of the frame stays calm, darker and uncluttered — soft atmospheric haze, gentle bokeh, faint light — so large white headline text can sit on top and stay readable. No text, letters, numbers, logos, UI or watermark anywhere.

夜景章节（clock、pulse）把阴影换成 deep indigo / blue-black；outro 用 sunrise amber + deep navy；band、reveal 加 "No people."

## 各章场景

- intro：深夜的家庭录音角，左侧卡座录音机、磁带堆和黄铜台灯，右侧窗外雪夜城市和远处烟花、挂钩上的耳机，桌面暖光。点缀色 teal。
- volume：教堂般的机械大厅，金色光粒和磁带丝带从左侧涌入、在上方划过、从右侧离开，两侧巨大的黄铜磁带盘和齿轮。点缀色 cyan。
- models：地下试听图书馆，两侧高耸的胡桃木唱片架，每张唱片封套发出不同的宝石色光，黄铜梯子，中间是暖雾里的长通道。
- cost：装饰艺术风格的唱片公司金库，两侧金唱片、丝绒箱里溢出的金币、华丽的黄铜留声机，黑色大理石地面。点缀色 ruby。
- asks：最左侧的复古广播麦克风里涌出成千上万张发光纸条和对话框形纸灯笼，像萤火虫一样飘过黄昏天空；右侧老式电台信号塔。点缀色 hot orange。
- clock：午夜广播电台屋顶，左侧天线塔和亮着的直播灯，右侧琥珀色钟楼（只有刻度、没有数字）和弯月，底部沉睡的城市。点缀色 moonlight blue。
- pulse：山间石阶两旁排满亮着的石灯笼，从左下角蜿蜒而上；右侧悬崖、松树和满月。点缀色 moonlight blue。
- band：开演前从侧台看过去的空舞台，左侧吉他、贝斯和电子管音箱，右侧鼓组、合成器和返听音箱，灯架上的光束照进雾气。点缀色 magenta / violet。
- works：手工艺人的档案工作室，两侧档案柜和书架上塞满档案盒、蓝图、唱片封套和磁带盘，底部工作台上有绿罩台灯和小调音台。点缀色 mint green。
- reveal：盛大的颁奖舞台，两侧深红描金大幕、鎏金立柱和金唱片奖杯，中间一束金色聚光灯，金色彩带缓缓飘落。点缀色 crimson。
- outro：年末黎明的城市屋顶，左侧弹出半盒磁带的随身听、耳机和保温杯，右侧水塔和串灯，天空由深蓝过渡到日出的橙色。点缀色 sunrise pink。
