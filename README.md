# AI 年度报告生成器

把你的 AI 工具使用记录，做成一份可离线打开的年度混音带报告：全年用量、模型与花费、作息节律、项目档案、29 枚年度称号，还能一键导出称号海报和年度长图。

![AI 年度报告生成器](docs/preview.png)

## 三步生成你的年度报告

需要 Python 3.10 及以上（Windows / macOS / Linux）。在终端依次执行：

```bash
git clone https://github.com/nihaoai-bit/ai-year-review.git
cd ai-year-review
python scripts/collect.py --selftest
python scripts/collect.py --year 2026 --out out/data.json
python scripts/render.py --data out/data.json --out out/AI年度报告-2026.html
```

然后用浏览器打开 `out/AI年度报告-2026.html` 即可（双击就行，不联网也能看）。

- 把 `2026` 换成你想统计的年份。
- `--selftest` 只是确认采集器能正常运行；正式采集只读本机日志，不会上传任何东西。
- 如果采集时提示读不了 Codex 的 `.jsonl.zst`，执行一次 `pip install zstandard`（或用 Python 3.14，自带解压）再重跑。

想当 Skill 用：把整个 `ai-year-review` 文件夹放进 WorkBuddy 的技能目录（设置 → 技能 → 打开技能目录）或 Claude Code 的 `~/.claude/skills/`，重启后在对话里说「帮我生成 2026 年 AI 年度报告」。

## 它会读什么

只读取本机已安装工具留下的记录，不登录账号、不联网：

| 工具 | 本地数据 |
|---|---|
| Codex | `~/.codex/sessions` 与 `archived_sessions` |
| Claude Code | `~/.claude/projects/**/*.jsonl` |
| WorkBuddy | `~/.workbuddy/projects/**/*.jsonl` |
| Cursor | `%APPDATA%/Cursor/.../state.vscdb` |
| OpenCode | `~/.local/share/opencode/opencode.db` |
| Antigravity | `~/.gemini/antigravity*/conversation_summaries.db` |

豆包、TRAE、Qoder、Claude 桌面端、CodeBuddy、Gemini CLI 也会探测本地痕迹；读不到完整数据的工具会如实标为「痕迹」或未知，不影响其他工具统计。各工具的 Token 口径、去重与对账规则见 [references/data-sources.md](references/data-sources.md)。

## 报告里有什么

- **首页总览**：最高称号 + 六个关键数字 + 亮点卡 + 章节目录。
- **A 面（十章翻页）**：年度用量、模型与花费、提问火力、作息电台、开工节奏、乐队编制、作品档案、称号揭晓、保存分享等，支持键盘 `←` `→`、手机横滑与自动播放。
- **年度称号**：29 枚称号分普通 / 稀有 / 史诗 / 传说四级，全部用原始数字判定；未点亮的会显示进度。
- **海报与长图**：称号封套可导出 1080×1440、1080×1920、1080×1080 三种尺寸 PNG，并附朋友圈文案；也可一键生成 1080 宽的年度长图。
- **B 面（数据明细）**：节律日历、各工具用量、模型费用估算、项目档案，可核对每一笔 Token。
- **声音**：背景音乐和音效由浏览器实时合成，不依赖音频文件，离线可用。

## 隐私说明

报告完全在本机生成。完整 HTML 内含统计明细，项目页可能包含本机路径和会话标题，**请勿直接把 HTML 发到网上**；发朋友圈请用报告里的「保存海报」或「生成年度长图」，它们只带汇总数字、工具名、模型名和插画。导出的数据都在 `out/` 目录，已被 `.gitignore` 忽略。

## 授权协议（非商用可自用）

本项目采用 [PolyForm Noncommercial License 1.0.0](LICENSE)：

- **可以**：个人自用、学习研究、修改，以及按同一协议非商业地分享给他人（请保留 `LICENSE` 与署名）。
- **不可以**：任何商业用途，包括转卖、付费服务、把本工具或修改版集成进商业产品、公司业务使用等，除非另行取得作者书面授权。
- **商业授权**：请通过 GitHub Issues 联系作者。

第三方组件：字体 Ma Shan Zheng（SIL OFL 1.1，见 `assets/letter-LICENSE.txt`），打包的 zstandard（BSD-3-Clause，见 `scripts/_vendor/zstandard-0.25.0.dist-info/licenses/LICENSE`）。
