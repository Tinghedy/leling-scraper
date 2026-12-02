#!/usr/bin/env python3
"""
把 data/courses.json 整理成 React 前端（web/）要讀的靜態資料。之後接 Supabase 時，這支改成寫進資料庫。

  web/public/data/courses.json   合併後的課程（同一門課的重複公告合併成一筆，見 course_data.merge_courses）
                                 只留前端用得到的欄位；不含 lat/lng、講師、推論欄位
  web/public/data/meta.json      資料更新日期（合併前最新一筆貼文或公告的 post_date）、相鄰行政區
  web/public/data/tainan_map.json  行政區地圖（tainan_map.json 原樣複製）

用法：python3 export_web_data.py
"""

from __future__ import annotations

import json
import shutil
from pathlib import Path

from course_data import NEIGHBORS, merge_courses

BASE = Path(__file__).resolve().parent
OUT = BASE / "web" / "public" / "data"
FIELDS = ("course_name", "center", "district", "venue", "weekday", "start_time", "end_time", "time_slot",
          "domain", "dates", "source_type", "source_urls")


def main() -> None:
    rows = json.loads((BASE / "data" / "courses.json").read_text(encoding="utf-8"))
    merged = merge_courses(rows)
    courses = [{"id": i, **{k: c.get(k) for k in FIELDS}} for i, c in enumerate(merged)]
    meta = {"updated": max((c.get("post_date") or "" for c in rows), default=""), "neighbors": NEIGHBORS}
    OUT.mkdir(parents=True, exist_ok=True)
    dump = {"ensure_ascii": False, "separators": (",", ":")}
    (OUT / "courses.json").write_text(json.dumps(courses, **dump), encoding="utf-8")
    (OUT / "meta.json").write_text(json.dumps(meta, **dump), encoding="utf-8")
    shutil.copyfile(BASE / "tainan_map.json", OUT / "tainan_map.json")
    print(f"{len(rows)} 列 → 合併成 {len(courses)} 門課 → {OUT.relative_to(BASE)}/")


if __name__ == "__main__":
    main()
