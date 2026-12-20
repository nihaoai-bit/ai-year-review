#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把新生成的称号插画和铭牌整理成报告使用的尺寸，写入 assets/。

usage:
    python scripts/ingest_art.py --src 生成图目录

目录里按 album-<id>.png 和 crest-<id>.png 命名。插画居中裁成 3:4 并缩到 625×836；
铭牌按不透明区域裁边，宽度缩到 1160。需要 Pillow。
"""
from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image

ASSETS = Path(__file__).resolve().parent.parent / "assets"


def album(src: Path, dst: Path) -> None:
    im = Image.open(src).convert("RGB")
    w, h = im.size
    target = 3 / 4
    if w / h > target:
        nw = int(h * target)
        im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = int(w / target)
        top = int((h - nh) * 0.35)
        im = im.crop((0, top, w, top + nh))
    im.resize((625, 836), Image.LANCZOS).save(dst, "WEBP", quality=88, method=6)


def crest(src: Path, dst: Path) -> None:
    im = Image.open(src).convert("RGBA")
    alpha = im.getchannel("A").point(lambda a: 255 if a > 24 else 0)
    box = alpha.getbbox()
    if not box:
        raise SystemExit(f"{src.name} 没有不透明区域，铭牌需要透明背景")
    im = im.crop(box)
    w, h = im.size
    im.resize((1160, max(1, round(h * 1160 / w))), Image.LANCZOS).save(dst, "WEBP", quality=90, method=6)


def background(src: Path, dst: Path) -> None:
    """章节场景背景：居中裁成 16:9，缩到 1600×900。"""
    im = Image.open(src).convert("RGB")
    w, h = im.size
    if w / h > 16 / 9:
        nw = round(h * 16 / 9)
        im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = round(w * 9 / 16)
        im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    im.resize((1600, 900), Image.LANCZOS).save(dst, "WEBP", quality=80, method=6)


def main() -> None:
    ap = argparse.ArgumentParser(description="整理称号插画与铭牌")
    ap.add_argument("--src", required=True, help="放 album-<id>.png / crest-<id>.png 的目录")
    args = ap.parse_args()
    done = 0
    for path in sorted(Path(args.src).glob("*.png")):
        kind, _, title_id = path.stem.partition("-")
        if kind not in ("album", "crest", "bg") or not title_id:
            continue
        out = ASSETS / f"{kind}-{title_id}.webp"
        {"album": album, "crest": crest, "bg": background}[kind](path, out)
        print("写入", out.name)
        done += 1
    print(f"共整理 {done} 张。重新运行 render.py 即可生效。")


if __name__ == "__main__":
    main()
