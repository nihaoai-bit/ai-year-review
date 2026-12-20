#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""turn the collected dataset into a single self-contained interactive HTML report.

usage:
    python render.py --data out/ai-year-2026.json --out out/AI年终报告-2026.html
"""
from __future__ import annotations

from pathlib import Path
import re
from base64 import b64encode

import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TEMPLATE = os.path.join(HERE, "..", "assets", "report_template.html")
# 称号 id → 缺图时的替补旧图。九款原有称号替补就是自己。
TITLE_ART = {
    "noir": "noir", "ruby": "ruby", "symphony": "symphony", "cosmos": "cosmos", "cyber": "cyber", "film": "film",
    "aurora": "aurora", "matrix": "matrix", "ivory": "ivory",
    "gramophone": "film", "tincan": "cyber", "nightowl": "aurora", "dawn": "aurora", "earlybird": "ivory",
    "weekend": "cyber", "hundred": "aurora", "fullmoon": "cosmos", "band": "matrix", "timbre": "noir",
    "partner": "film", "label": "matrix", "anthem": "symphony", "saga": "ivory", "echo": "aurora",
    "soulmate": "film", "topspend": "noir", "cost1k": "ivory", "cost10k": "noir", "cost100k": "cosmos",
}
CHAPTER_BG = ("intro", "volume", "models", "cost", "asks", "clock", "pulse", "band", "works", "reveal", "outro")
# B 面四页和封套工坊共用的顶栏。返回链接由页面脚本改成上次看到的故事页。
APPBAR = ('<nav class="appbar" aria-label="报告导航"><a class="appbar-home" href="#home">⌂ 首页</a>'
          '<a class="appbar-back" href="#page-0" data-back>▶ 看年度报告</a>'
          '<div class="appbar-tabs"><span class="appbar-mark">数据明细</span><a href="#calendar">节律与日历</a><a href="#numbers">工具用量</a>'
          '<a href="#models">模型与花费</a><a href="#projects">项目明细</a></div><a class="appbar-take" href="#studio">保存分享</a></nav>')


def embedded_image(path: Path) -> str:
    return "data:image/webp;base64," + b64encode(path.read_bytes()).decode("ascii")


def build(data: dict) -> str:
    with open(TEMPLATE, encoding="utf-8") as fh:
        tpl = fh.read()
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    # Treat conversation titles and paths as JSON text in every HTML parser state.
    payload = payload.replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    year = str(data.get("year", ""))
    title = "%s AI 年度报告" % year
    assets = Path(TEMPLATE).parent
    replacements = {
        "__DATA__": payload, "__YEAR__": year, "__TITLE__": title,
        "__Q_ART__": ':root{--q-sheet:url("' + embedded_image(assets / "q-button-mascots.webp")
                     + '");--q-comic:url("' + embedded_image(assets / "cast-5.webp") + '");}',
        "__SCENE_HERO__": embedded_image(assets / "scene-hero.webp"),
        "__CARTRIDGE__": embedded_image(assets / "md-cartridge.webp"),
        "__SLEEVE__": embedded_image(assets / "md-sleeve.webp"),
        "__LIBRARY__": embedded_image(assets / "scene-project.webp"),
        "__REPORT_UI_JS__": (assets / "report_ui.js").read_text(encoding="utf-8-sig"),
        "__REPORT_CSS__": (assets / "report.css").read_text(encoding="utf-8-sig"),
        "__REPORT_POSTER_JS__": (assets / "report_poster.js").read_text(encoding="utf-8-sig"),
    }
    for name, asset in {"ART_MIXTAPE":"thumb-mixtape","ART_ARCHIVE":"thumb-archive","PASS":"bonus-pass","DJ":"bonus-dj","STAMP":"bonus-stamp"}.items():
        replacements["__" + name + "__"] = embedded_image(assets / (asset + ".webp"))
    for key, script in {"__FACTS_JS__":"report_collection.js","__BONUS_JS__":"report_bonus.js","__CHARTS_JS__":"report_charts.js",
                        "__STORY_JS__":"report_story.js","__LONGSHOT_JS__":"report_longshot.js",
                        "__MODELS_JS__":"report_models.js", "__AUDIO_JS__":"report_audio.js"}.items():
        replacements[key] = (assets / script).read_text(encoding="utf-8")
    prices = json.loads((assets / "model_prices.json").read_text(encoding="utf-8"))
    replacements["__PRICES__"] = json.dumps(prices, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    replacements["__APPBAR__"] = APPBAR
    hardware_art = {"gemini":"md-gemini", "gpt":"md-chatgpt", "claude":"md-claude",
                    "spindle":"md-spindle", "tray":"md-tray", "key":"md-key",
                    "key-hot":"md-key-hot", "grain":"md-metal"}
    art_vars = "".join('--' + key + ':url("' + embedded_image(assets / (name + ".webp")) + '");'
                       for key, name in hardware_art.items())
    replacements["__Q_ART__"] += ":root{" + art_vars + "}"
    # 每章一张专属场景背景 bg-<章节>.webp，以 CSS 变量嵌入一次，所有页面共用。
    bg_vars = "".join('--bg-' + key + ':url("' + embedded_image(assets / f"bg-{key}.webp") + '");'
                      for key in CHAPTER_BG if (assets / f"bg-{key}.webp").exists())
    missing = [key for key in CHAPTER_BG if not (assets / f"bg-{key}.webp").exists()]
    if missing:
        print("缺少章节背景：" + "、".join(f"bg-{k}.webp" for k in missing), file=sys.stderr)
    replacements["__Q_ART__"] += ":root{" + bg_vars + "}"
    for key in ("brush", "cut", "number"):
        encoded = b64encode((assets / f"letter-{key}.woff2").read_bytes()).decode("ascii")
        replacements["__Q_ART__"] += (
            f'@font-face{{font-family:Sleeve{key};src:url(data:font/woff2;base64,{encoded}) format("woff2");}}'
        )
    replacements["__Q_ART__"] += "/*" + (assets / "letter-LICENSE.txt").read_text("utf-8") + "*/"
    # 每枚称号一张插画 album-<id> 和一块铭牌 crest-<id>。缺图时退回同色系的旧图，保证报告仍能打开。
    plates = []
    for title_id in TITLE_ART:
        for kind in ("album", "crest"):
            path = assets / f"{kind}-{title_id}.webp"
            if not path.exists():
                path = assets / f"{kind}-{TITLE_ART[title_id]}.webp"
                print(f"缺少 {kind}-{title_id}.webp，暂用 {path.name}", file=sys.stderr)
            element_id = ("art-" if kind == "album" else "crest-") + title_id
            plates.append(f'<img hidden id="{element_id}" src="{embedded_image(path)}" alt="">')
    tpl = tpl.replace('<script id="payload"', "".join(plates) + '<script id="payload"')
    return re.sub("|".join(map(re.escape, replacements)), lambda match: replacements[match[0]], tpl)


def main():
    ap = argparse.ArgumentParser(description="AI 年终报告 · HTML 渲染器")
    ap.add_argument("--data", required=True, help="collect.py 产出的 JSON")
    ap.add_argument("--out", default=None)
    args = ap.parse_args()

    if not os.path.exists(args.data):
        sys.exit("找不到数据文件：%s（先运行 collect.py）" % args.data)
    with open(args.data, encoding="utf-8") as fh:
        data = json.load(fh)

    if not data.get("totals", {}).get("sessions"):
        sys.exit("数据里没有可读取的会话，先确认 collect.py 的输出，再来渲染。")

    html = build(data)
    out = args.out or os.path.join("out", "AI年终报告-%s.html" % data.get("year", ""))
    os.makedirs(os.path.dirname(os.path.abspath(out)) or ".", exist_ok=True)
    with open(out, "w", encoding="utf-8") as fh:
        fh.write(html)
    print("报告已生成：", os.path.abspath(out), "（%.0f KB）" % (len(html.encode("utf-8")) / 1024))


if __name__ == "__main__":
    main()
