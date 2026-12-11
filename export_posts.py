"""
把跟課程有關的 Facebook 貼文整理成網站「問問這堂課」要用的資料：web/public/data/posts.json。

長輩問某門課「要錢嗎」「還有名額嗎」時，前端先從這裡找出同一間中心、最相關的幾篇貼文，
再交給 Gemini（Supabase 函式 ask-course）只根據這幾篇回答。

個資：
  - 只留 中心、發文日期、內文、貼文網址；不留發文者、圖片、互動數。
  - 內文在抓的時候已經去識別化過（deidentify.py），這裡再用 scrub_text 掃一次保險。
  - 輸出檔是 FB 原文，已列在 web/.gitignore，不能進 git 或資料庫（HANDOFF.md 的個資規則）。

用法（專案根目錄）：venv/bin/python export_posts.py
"""

from __future__ import annotations

import csv
import json
from pathlib import Path

from deidentify import scrub_text

BASE = Path(__file__).resolve().parent
SRC = BASE / "output" / "all_posts.csv"
OUT = BASE / "web" / "public" / "data" / "posts.json"

MIN_LEN = 10      # 太短的（只有「課程表」幾個字）找到了也答不了問題
MAX_LEN = 1500    # 單篇太長就截斷，送給 Gemini 時前端還會再切


def main() -> None:
    posts = []
    with SRC.open(encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            if r["課程相關"] != "是":
                continue
            text = scrub_text(r["內文"]).strip()
            if len(text) < MIN_LEN:
                continue
            posts.append({
                "c": r["中心"],
                "d": r["發文時間"][:10],
                "t": text[:MAX_LEN],
                "u": r["連結"],
            })
    posts.sort(key=lambda p: p["d"], reverse=True)
    OUT.write_text(json.dumps(posts, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(posts)} 篇 → {OUT.relative_to(BASE)}（{OUT.stat().st_size // 1024} KB）")


if __name__ == "__main__":
    main()
