#!/usr/bin/env python3
"""
幫每個「上課地點」（課程的 venue）查座標，給前端算距離、畫地圖。

對每組（中心, venue）依序試：
  1. 人工指定  data/venue_overrides.csv 有的，直接用（人工確認過的最優先）
  2. 不是實體地點  空白、「線上」→ 線上不給座標；空白用中心本部
  3. 中心本部    「中心本部」「本部3樓」「樂齡中心1樓」這類 → 用 centers.csv 的中心座標
  4. 地址        venue 裡有「…路…號」「…里…號」→ 查 OpenStreetMap（Nominatim），查不到就退到路名或村里
  5. 地名        「新光國小」「什乃」「嘉田社區」→ 加上區名查；查到的結果要在同一區才算
  6. 都查不到    用中心本部座標，標成大概位置

輸出：
  data/venue_coords.json         {"中心|venue": {lat, lng, precision, label}}，export_web_data.py 讀這個
  data/venue_geocode_review.csv  每個地點一列，precision 不是 address/place 的要人工看；
                                 看完把正確座標填進 data/venue_overrides.csv（欄位：center,venue,lat,lng,address,note；address 給 Google 地圖搜尋用，可空白）

precision：address＝門牌、street＝只到路名或村里、place＝地名查到（名稱要對得上）、center＝用中心本部、
           approx＝查不到先放中心本部（人工填的備註寫了「只到路名／大概／估的」也算 street）、trip＝外縣市校外教學、online＝線上課、manual＝人工指定

Nominatim 每秒最多查 1 次；查過的結果（含查不到）存在 data/geocode_cache.json，和 geocode_centers.py 共用。
用法：python3 geocode_venues.py                       # 全部
      python3 geocode_venues.py --only 東區 北區 中西區   # 只查幾區，其他區保留上次結果
"""

from __future__ import annotations

import argparse
import csv
import json
import re
import time
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path

from course_data import merge_courses
from geocode_centers import ADDRESSES as CENTER_ADDRESSES

BASE = Path(__file__).resolve().parent
CACHE = BASE / "data" / "geocode_cache.json"
OUT = BASE / "data" / "venue_coords.json"
REVIEW = BASE / "data" / "venue_geocode_review.csv"
OVERRIDES = BASE / "data" / "venue_overrides.csv"
CENTERS = BASE / "centers.csv"
NOMINATIM = "https://nominatim.openstreetmap.org/search"
UA = "leling-scraper/1.0 (Tainan senior-learning course map; https://github.com/Tinghedy/leling-scraper)"
LAT, LNG = (22.85, 23.42), (120.0, 120.67)

ONLINE = re.compile(r"線上|視訊|google ?meet|zoom", re.I)
# 外縣市（校外教學）：不給座標，前端顯示「校外教學」
TRIP = re.compile(r"[縣]|高雄|嘉義市|臺中|台中|臺北|台北|新北|桃園|新竹|彰化|雲林|屏東|花蓮|臺東|台東|宜蘭|澎湖")
# 指中心本部的寫法（可帶樓層、教室）
AT_CENTER = re.compile(r"^(中心)?本部|^(\S{1,3}區|\S{2})?樂齡(學習)?中心|^[一二三四五六1-6]\s*樓$|^\d?F$")
# 太籠統、查了也不準的地點名稱
GENERIC = {"活動中心", "圖書館", "教室", "社區"}
NOISE = re.compile(r"拓點教室|拓點|多功能教室|教室|中心本部|本部|分班|社區照顧關懷據點|照顧關懷據點|關懷據點|據點|"
                   r"社區發展協會|發展協會|協會|[一二三四五六\d]\s*樓|\d+F|校長室旁|中庭廣場|川堂|圖書室|操場|籃球場|"
                   r"風雨球場|樂齡文心讀書會|樂齡")
DISTRICTS: list[str] = []   # main() 從 centers.csv 填入

_last = 0.0


def nominatim(q: str, cache: dict) -> dict | None:
    """查一次；只收臺南市範圍內的結果。結果（含查不到）都存進快取。"""
    global _last
    if q in cache:
        return cache[q]
    time.sleep(max(0.0, 1.1 - (time.time() - _last)))
    url = NOMINATIM + "?" + urllib.parse.urlencode({"q": q, "format": "jsonv2", "limit": 1, "countrycodes": "tw"})
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "zh-TW"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            hits = json.loads(r.read().decode("utf-8"))
    finally:
        _last = time.time()
    hit = None
    if hits:
        lat, lng = float(hits[0]["lat"]), float(hits[0]["lon"])
        if LAT[0] <= lat <= LAT[1] and LNG[0] <= lng <= LNG[1]:
            hit = {"lat": round(lat, 6), "lng": round(lng, 6), "name": hits[0].get("display_name", "")}
    cache[q] = hit
    CACHE.write_text(json.dumps(cache, ensure_ascii=False, indent=1), encoding="utf-8")
    return hit


def extract_address(venue: str, district: str) -> str | None:
    """從 venue 裡找出「…號」的地址，補成「臺南市X區…號」。"""
    v = re.sub(r"\s+(?=[\d號])", "", venue).replace("台南", "臺南")
    for tok in re.split(r"[()（）:：,，/\s・]|(?<!\d)-|-(?!\d)", v):
        m = re.match(r".*?\d+(?:[之\-]\d+)?號", tok)
        if not m:
            continue
        addr = m.group(0)
        if addr.startswith("臺南市"):
            addr = addr[3:]
        if not any(addr.startswith(d) for d in DISTRICTS):
            short = district[:-1]                       # 「新化和平街…」→ 去掉開頭的「新化」
            if len(short) >= 2 and addr.startswith(short) and not addr[len(short):].startswith(("里", "村")):
                addr = addr[len(short):]
            addr = district + addr
        return "臺南市" + addr
    return None


def address_variants(addr: str) -> list[tuple[str, str]]:
    """由精確到粗略：完整地址 → 去掉「X鄰」和樓層 → 只到路名或村里。"""
    out = [("address", addr)]
    no_lin = re.sub(r"\d+鄰", "", addr)
    if no_lin != addr:
        out.append(("address", no_lin))
    street = re.sub(r"[\d\-之]+號$", "", no_lin)
    street = re.sub(r"\d+巷(\d+弄)?$", "", street)
    if street != no_lin:
        out.append(("street", street))
    return out


def place_names(venue: str, district: str) -> list[str]:
    """把 venue 整理成可以查的地名，由具體到寬鬆。"""
    inside = re.findall(r"[（(](.*?)[)）]", venue)       # 括號裡的名稱（例如「…17號-仁愛里活動中心」）排在後面再試
    v = re.sub(r"[（(].*?[)）]", " ", venue)
    v = re.sub(r"[^\s\-:：]*\d+(?:[之\-]\d+)?\s*號\S*", " ", v)  # 去掉地址本身
    v = v.replace("臺南市", "").replace("台南市", "")
    for d in DISTRICTS:
        v = v.replace(d, "")
    v = v.strip(" -:：・")
    words = v.split()
    whole = "".join(words)
    core = NOISE.sub("", whole).strip(" -:：・")
    village = re.sub(r"(社區|活動中心|關懷中心|聯合活動中心|漁民活動中心|里)$", "", core)
    names = []
    for n in (whole, core, words[0] if words else "", core.replace("社區", "社區活動中心") if core.endswith("社區") else ""):
        n = n.strip(" -:：・")
        if len(n) >= 2 and n not in names and n not in GENERIC:
            names.append(n)
    for part in inside:
        part = re.sub(r"[^\s\-:：]*\d+(?:[之\-]\d+)?\s*號\S*", "", part.replace(" ", ""))
        for d in DISTRICTS:
            part = part.replace(d, "")
        part = part.strip(" -:：・")
        if len(part) >= 3 and part not in names and part not in GENERIC and not re.search(r"\d", part):
            names.append(part)
    # 只剩兩三個字的（什乃、嘉田、竹新）多半是村里名或聚落名
    if 2 <= len(village) <= 3:
        for n in (village + "里", village):
            if n not in names:
                names.append(n)
    return names


def in_district(hit: dict, district: str) -> bool:
    return district in hit["name"]


def core_of(name: str) -> str:
    """地名的核心字：「西賢據點」→ 西賢、「裕聖活動中心」→ 裕聖、「嘉田里」→ 嘉田"""
    c = NOISE.sub("", name)
    c = re.sub(r"(社區|聯合活動中心|漁民活動中心|活動中心|關懷中心|里|村)$", "", c)
    return c or name


def name_matches(hit: dict, name: str) -> bool:
    """OpenStreetMap 會把不相干的店家當成結果（「西賢據點」→ 玩具店），查到的名稱要含有地名的核心字才算。"""
    first = hit["name"].split(",")[0].strip()
    core = core_of(name)
    return core in first or first in name


def km(a: dict, b: dict) -> float:
    """兩點直線距離（公里）"""
    from math import asin, cos, radians, sin, sqrt
    dlat, dlng = radians(b["lat"] - a["lat"]), radians(b["lng"] - a["lng"])
    h = sin(dlat / 2) ** 2 + cos(radians(a["lat"])) * cos(radians(b["lat"])) * sin(dlng / 2) ** 2
    return 6371 * 2 * asin(sqrt(h))


def hit_precision(hit: dict) -> str:
    """查到的是「某某里」整個村里，只算到村里；其他算地點本身。"""
    return "street" if re.search(r"[里村]$", hit["name"].split(",")[0].strip()) else "place"


def load_centers() -> dict[str, dict]:
    with CENTERS.open(encoding="utf-8-sig", newline="") as f:
        return {r["name"]: r for r in csv.DictReader(f)}


def load_overrides() -> dict[tuple[str, str], dict]:
    if not OVERRIDES.exists():
        return {}
    with OVERRIDES.open(encoding="utf-8-sig", newline="") as f:
        return {(r["center"], r["venue"]): r for r in csv.DictReader(f) if r.get("lat") and r.get("lng")}


def _locate(center: str, district: str, venue: str, centers: dict, overrides: dict, cache: dict,
           siblings: list[str]) -> dict:
    """siblings：同一間中心的其他 venue 寫法，用來找有地址的同一個地點。"""
    c = centers.get(center, {})
    at_center = {"lat": float(c["lat"]), "lng": float(c["lng"])} if c.get("lat") else {"lat": None, "lng": None}
    center_ok = bool(c.get("lat")) and not c.get("geo_approx")
    none = {"lat": None, "lng": None}
    v = venue.replace(" ", "")

    if (center, venue) in overrides:
        o = overrides[(center, venue)]
        note = o.get("note", "")
        # 人工填的座標，備註寫了只到路名、大概、估的，還是當大概位置（地圖上畫虛線圈）
        prec = "street" if re.search(r"只到路名|大概|估的", note) else "manual"
        return {"lat": float(o["lat"]), "lng": float(o["lng"]), "precision": prec, "query": note}
    if ONLINE.search(venue):
        return {**none, "precision": "online", "query": ""}
    if TRIP.search(venue) and "臺南" not in venue and "台南" not in venue:
        return {**none, "precision": "trip", "query": "外縣市"}
    if not v or v in GENERIC:
        return {**at_center, "precision": "center" if center_ok else "approx", "query": "中心本部"}
    if AT_CENTER.search(v) and center_ok:
        return {**at_center, "precision": "center", "query": "中心本部"}

    found = lambda hit, prec, q: {"lat": hit["lat"], "lng": hit["lng"], "precision": prec, "query": q,  # noqa: E731
                                   "matched": hit["name"]}
    addr = extract_address(venue, district)
    if not addr:
        # 同一間中心另一種寫法有地址的（「西門據點」↔「西門據點（國華街二段71巷10號）」），沿用那筆
        key = re.sub(r"[\s（(].*$", "", venue.strip())
        for sib in siblings:
            if sib != venue and len(key) >= 2 and sib.startswith(key) and extract_address(sib, district):
                r = _locate(center, district, sib, centers, overrides, cache, [])
                if r["precision"] not in ("approx",):
                    return {**r, "query": f"同「{sib}」"}
    variants = address_variants(addr) if addr else []
    # 1. 門牌
    for prec, q in variants:
        if prec == "address":
            hit = nominatim(q, cache)
            if hit:
                return found(hit, "address", q)
    # 有寫地址的，先查到路名或村里，地名查到的位置要在它附近才算（免得「赤崁據點（郡緯街29號）」跑去赤崁樓）
    street = None
    for prec, q in variants:
        if prec == "street":
            hit = nominatim(q, cache)
            if hit:
                street = found(hit, "street", q)
                break
    # 2. 地名（要在同一區、名稱對得上）
    names = place_names(venue, district)
    for n in names:
        q = f"臺南市{district}{n}"
        hit = nominatim(q, cache)
        if hit and in_district(hit, district) and name_matches(hit, n):
            if street and km(hit, street) > 0.8:
                continue
            return found(hit, hit_precision(hit), q)
    # 3. 地址退到路名或村里
    if street:
        return street
    # 4. 地名夠長、夠特別的（四草大眾廟綠色隧道），不限同一區再查一次
    for n in names[:1]:
        if len(n) >= 5:
            q = f"臺南市{n}"
            hit = nominatim(q, cache)
            if hit and name_matches(hit, n):
                return found(hit, hit_precision(hit), q)

    if AT_CENTER.search(v):
        return {**at_center, "precision": "approx", "query": "中心本部（中心座標是大概位置）"}
    return {**at_center, "precision": "approx", "query": "查不到，先放中心本部"}


def address_of(center: str, district: str, venue: str, loc: dict, overrides: dict) -> str | None:
    """給 Google 地圖搜尋用的確切地址；不知道就 None（前端改用「臺南市X區＋地點名稱」去搜）。
    順序：人工填的 → venue 自己寫的地址 → 同一地點另一種寫法的地址 → 中心本部的地址 → OpenStreetMap 查到的地點名稱"""
    if loc["precision"] in ("online", "trip"):
        return None
    o = overrides.get((center, venue))
    if o and o.get("address"):
        return o["address"].strip()
    addr = extract_address(venue, district)
    if addr:
        return addr
    m = re.match(r"同「(.*)」", loc.get("query", ""))
    if m and (addr := extract_address(m.group(1), district)):
        return addr
    # 真的在中心本部的才用中心地址；「查不到，先放中心本部」的不算（地點其實不在那裡）
    if loc["precision"] == "center" or loc.get("query", "").startswith("中心本部"):
        a = CENTER_ADDRESSES.get(center)
        return a.replace("台南", "臺南") if a else None
    if loc["precision"] == "place" and loc.get("matched"):
        poi = loc["matched"].split(",")[0].strip()
        poi = re.sub(r"^[臺台]南市", "", poi)
        poi = poi[len(district):] if poi.startswith(district) else poi
        return f"臺南市{district}{poi}"
    return None


def locate(center: str, district: str, venue: str, centers: dict, overrides: dict, cache: dict,
           siblings: list[str]) -> dict:
    loc = _locate(center, district, venue, centers, overrides, cache, siblings)
    return {**loc, "address": address_of(center, district, venue, loc, overrides)}


def main() -> None:
    ap = argparse.ArgumentParser(description="幫上課地點查座標")
    ap.add_argument("--only", nargs="+", metavar="區", help="只查這些區，例如 --only 東區 北區 中西區；其他區保留上次的結果")
    args = ap.parse_args()

    cache = json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else {}
    centers, overrides = load_centers(), load_overrides()
    DISTRICTS[:] = sorted({r["district"] for r in centers.values() if r.get("district")}, key=len, reverse=True)
    rows = merge_courses(json.loads((BASE / "data" / "courses.json").read_text(encoding="utf-8")))
    counts = Counter((r["center"], r["district"], r.get("venue") or "") for r in rows)
    todo = {k: n for k, n in counts.items() if not args.only or k[1] in args.only}

    # venue_coords.json 每個地點存完整結果（含查詢字串），--only 時其他區沿用舊的
    coords = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    for i, ((center, district, venue), n) in enumerate(sorted(todo.items()), 1):
        sibs = [k[2] for k in counts if k[0] == center]
        loc = locate(center, district, venue, centers, overrides, cache, sibs)
        coords[f"{center}|{venue}"] = {"district": district, "center": center, "venue": venue, "courses": n, **loc}
        print(f"\r{i}/{len(todo)}", end="", flush=True)
    print()
    # 課程資料裡已經沒有的地點拿掉；課數用最新的
    for key in list(coords):
        center, _, venue = key.partition("|")
        k = next((k for k in counts if k[0] == center and k[2] == venue), None)
        if k is None:
            del coords[key]
        else:
            coords[key]["courses"] = counts[k]
    OUT.write_text(json.dumps(coords, ensure_ascii=False, indent=1), encoding="utf-8")

    order = {"approx": 0, "street": 1, "place": 2, "center": 3, "address": 4, "manual": 5, "trip": 6, "online": 7}
    review = sorted(coords.values(), key=lambda r: (r["district"], order[r["precision"]], r["venue"]))
    with REVIEW.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["district", "precision", "center", "venue", "courses", "address", "lat", "lng",
                                          "query", "matched", "check"])
        w.writeheader()
        for r in review:
            check = f"https://www.google.com/maps?q={r['lat']},{r['lng']}" if r["lat"] is not None else ""
            w.writerow({**{k: r.get(k, "") for k in w.fieldnames}, "check": check})
    if not OVERRIDES.exists():
        OVERRIDES.write_text("center,venue,lat,lng,address,note\n", encoding="utf-8-sig")

    shown = [r for r in review if not args.only or r["district"] in args.only]
    for d in sorted({r["district"] for r in shown}, key=lambda d: (args.only or []).index(d) if args.only else 0):
        rs = [r for r in shown if r["district"] == d]
        parts = []
        for p in order:
            n_loc = sum(1 for r in rs if r["precision"] == p)
            if n_loc:
                parts.append(f"{p} {n_loc} 處/{sum(r['courses'] for r in rs if r['precision'] == p)} 門")
        print(f"  {d}：" + "、".join(parts))
    missing = len(counts) - len(coords)
    print(f"→ {OUT.relative_to(BASE)}、{REVIEW.relative_to(BASE)}" + (f"（還有 {missing} 處沒查）" if missing else ""))


if __name__ == "__main__":
    main()
