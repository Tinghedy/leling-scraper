#!/usr/bin/env python3
"""
把 data/courses.json 整理成 React 前端（web/）要讀的靜態資料。之後接 Supabase 時，這支改成寫進資料庫。

  web/public/data/courses.json   合併後的課程（同一門課的重複公告合併成一筆，見 course_data.merge_courses）
                                 只留前端用得到的欄位；不含講師、推論欄位
                                 lat/lng/geo/address＝上課地點座標、精準度、確切地址（給 Google 地圖搜尋）（來自 geocode_venues.py 的 data/venue_coords.json；
                                 還沒跑過就是 null）
  web/public/data/meta.json      資料更新日期（合併前最新一筆貼文或公告的 post_date）、相鄰行政區、
                                 anchors＝每區地圖泡泡放的位置（那區樂齡中心的座標，來自 centers.csv）
  web/public/data/tainan_map.json  行政區地圖（tainan_map.json 原樣複製）

主題（domain）：data/topic_semantic.json 有這個課名就用它（依課名語意人工判讀的 10 類，「其他」存成 null），
沒有才用 data/courses.json 原本的關鍵字結果。新抓到的課名要補進那個檔，不然會落回關鍵字分類。
子議題（subtopic）：data/subtopic_semantic.json，主題底下再依課名語意分的小類（例如健康運動→舞蹈律動、健腦防失智），
樹狀圖的小方塊用它；沒有的課名是 null（畫面上算「其他」）。

用法：python3 export_web_data.py
"""

from __future__ import annotations

import csv
import json
import shutil
from pathlib import Path

from course_data import NEIGHBORS, merge_courses

BASE = Path(__file__).resolve().parent
OUT = BASE / "web" / "public" / "data"
FIELDS = ("course_name", "center", "district", "venue", "weekday", "start_time", "end_time", "time_slot",
          "domain", "dates", "source_type", "source_urls")


def district_anchors() -> dict[str, list[float]]:
    """每區一個點：那區樂齡學習中心的座標（一區兩個中心時，用名字是「X區樂齡學習中心」的那個）"""
    out: dict[str, list[float]] = {}
    with (BASE / "centers.csv").open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            d = r.get("district") or ""
            if not d or not r.get("lat") or not r.get("lng"):
                continue
            if d not in out or r["name"] == f"{d}樂齡學習中心":
                out[d] = [float(r["lat"]), float(r["lng"])]
    return out


def main() -> None:
    rows = json.loads((BASE / "data" / "courses.json").read_text(encoding="utf-8"))
    semantic_file = BASE / "data" / "topic_semantic.json"
    semantic = json.loads(semantic_file.read_text(encoding="utf-8")) if semantic_file.exists() else {}
    sub_file = BASE / "data" / "subtopic_semantic.json"
    subtopics = json.loads(sub_file.read_text(encoding="utf-8")) if sub_file.exists() else {}
    for r in rows:
        label = semantic.get((r.get("course_name") or "").strip())
        if label:
            r["domain"] = None if label == "其他" else label
    merged = merge_courses(rows)
    coords_file = BASE / "data" / "venue_coords.json"
    coords = json.loads(coords_file.read_text(encoding="utf-8")) if coords_file.exists() else {}
    courses = []
    for i, c in enumerate(merged):
        geo = coords.get(f"{c['center']}|{c.get('venue') or ''}", {})
        courses.append({"id": i, **{k: c.get(k) for k in FIELDS},
                        "subtopic": subtopics.get((c.get("course_name") or "").strip()),
                        "lat": geo.get("lat"), "lng": geo.get("lng"), "geo": geo.get("precision"),
                        "address": geo.get("address")})
    meta = {"updated": max((c.get("post_date") or "" for c in rows), default=""), "neighbors": NEIGHBORS,
            "anchors": district_anchors()}
    OUT.mkdir(parents=True, exist_ok=True)
    dump = {"ensure_ascii": False, "separators": (",", ":")}
    (OUT / "courses.json").write_text(json.dumps(courses, **dump), encoding="utf-8")
    (OUT / "meta.json").write_text(json.dumps(meta, **dump), encoding="utf-8")
    shutil.copyfile(BASE / "tainan_map.json", OUT / "tainan_map.json")
    print(f"{len(rows)} 列 → 合併成 {len(courses)} 門課 → {OUT.relative_to(BASE)}/")
    missing = sum(1 for c in courses if c["geo"] is None)
    if missing:
        print(f"  {missing} 門課的上課地點還沒查座標，先跑 python3 geocode_venues.py")


if __name__ == "__main__":
    main()
