#!/usr/bin/env python3
"""
台南樂齡中心 Facebook 課程貼文 — 每日批次抓取

每次執行：
  1. 從 centers.csv 挑出「最久沒抓」的 N 間（預設 10 間）
  2. 逐一呼叫 agentic-facebook fetch，中間隨機等待，降低被 Facebook 判定異常的機率
  3. 把所有抓過的貼文合併、去重，輸出成兩個 CSV：
       output/all_posts.csv   全部貼文
       output/courses.csv     判定為課程相關的貼文（用關鍵字篩選，可自行調整）

抓下來的資料一寫進硬碟就先去識別化（見 deidentify.py）：發文者換成代號、
圖片只留數量、內文遮蔽電話與 Email 等。原始的姓名與 Facebook ID 不會留在電腦上。

第一次抓某間中心時，從 SINCE 日期開始抓；之後再輪到它時，只抓上次之後的新貼文。

需要：Python 3.9+，以及已完成登入的 agentic-facebook（見 README.md）
"""

from __future__ import annotations

import csv
import hashlib
import json
import random
import shutil
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from deidentify import page_ids_in, repair_page_url, sanitize_file, sanitize_post

# ──────────────────────────── 可以調整的設定 ────────────────────────────

CENTERS_PER_RUN = 10               # 每天抓幾間
SINCE = "2025-01-01"               # 第一次抓某間中心時，從哪一天開始抓
MAX_POSTS_PER_CENTER = 300         # 每間最多抓幾則（安全上限）
MAX_PAGES = 80                     # 粉專最多往回翻幾頁（agentic-facebook 預設只有 20 頁，約 60 則）
GROUP_POSTS_PER_RUN = 50           # 社團沒有日期篩選，每次抓最新幾則
WAIT_BETWEEN_CENTERS = (90, 240)   # 每間之間隨機等待幾秒（最小, 最大）

# 安全模式（--safe）：FB 曾跳「可疑登入」時用。開看得到的瀏覽器慢慢捲，間隔拉長
SAFE = "--safe" in sys.argv
SAFE_WAIT_BETWEEN_CENTERS = (300, 600)
SAFE_GROUP_POSTS = 30

# 判定「課程貼文」的關鍵字：內文出現任一個就算
COURSE_KEYWORDS = [
    "課程", "上課", "開課", "課表", "報名", "招生", "講座", "研習",
    "工作坊", "體驗班", "學員", "講師", "老師", "堂課", "第一堂", "成果",
]

def looks_like_course(text: str) -> bool:
    return any(k in (text or "") for k in COURSE_KEYWORDS)


# 課表常做成圖片：中心發的貼文內文含這些字，才下載圖片（其他多半是長輩的活動照片）。
# 不要加「課程」：上課紀錄貼文幾乎都有這兩個字，會把一堆活動照片抓下來。
SCHEDULE_KEYWORDS = ["課程表", "課表", "活動表"]
WAIT_BETWEEN_POSTS = (30, 90)      # --refetch-images 每則之間隨機等待幾秒


def looks_like_schedule(text: str) -> bool:
    return any(k in (text or "") for k in SCHEDULE_KEYWORDS)


# 課程主題標記：一則貼文可以同時有多個標記，純粹方便之後分類，可自由增刪
TOPICS = {
    "數位科技": ["手機", "智慧型手機", "平板", "電腦", "網路", "LINE", "line", "APP", "app",
              "數位", "AI", "拍照", "視訊", "詐騙", "Google", "YouTube"],
    "健康運動": ["健康", "運動", "體適能", "肌力", "伸展", "瑜珈", "太極", "舞蹈", "律動",
              "營養", "防跌", "失智", "預防"],
    "藝術手作": ["手作", "繪畫", "書法", "藝術", "編織", "拼布", "彩繪", "花藝", "陶", "DIY"],
    "音樂表演": ["歌唱", "唱歌", "音樂", "樂器", "烏克麗麗", "陶笛", "戲劇", "表演"],
    "語言文化": ["台語", "臺語", "英語", "英文", "日語", "日文", "閩南語", "文化", "歷史", "導覽"],
    "生活財務": ["理財", "法律", "安全", "防災", "交通", "消費", "長照", "退休"],
    "社區志工": ["志工", "社區", "代間", "共餐", "關懷"],
}

# ──────────────────────────── 以下通常不用改 ────────────────────────────

BASE = Path(__file__).resolve().parent
CENTERS_FILE = BASE / "centers.csv"
STATE_FILE = BASE / "state.json"
RAW_DIR = BASE / "raw"
OUT_DIR = BASE / "output"
IMAGES_DIR = BASE / "images"
LOG_FILE = BASE / "run.log"
TAIPEI = timezone(timedelta(hours=8))

# agentic-facebook 的 exit code（來自套件本身的 exits.py）
OK, ERROR, LOGIN_REQUIRED, CHECKPOINT, NO_RESULTS, TARGET_UNAVAILABLE, SINCE_UNCONFIRMED = 0, 1, 2, 3, 4, 5, 7


def log(msg: str) -> None:
    line = f"[{datetime.now(TAIPEI):%Y-%m-%d %H:%M:%S}] {msg}"
    print(line, flush=True)
    with LOG_FILE.open("a", encoding="utf-8") as f:
        f.write(line + "\n")


def find_cli() -> str:
    """cron 的 PATH 通常很短，所以除了 PATH 也找 uv / pipx 預設的安裝位置。"""
    found = shutil.which("agentic-facebook")
    if found:
        return found
    for p in (Path.home() / ".local/bin/agentic-facebook", Path("/opt/homebrew/bin/agentic-facebook")):
        if p.exists():
            return str(p)
    sys.exit("找不到 agentic-facebook。請先照 README.md 安裝並登入。")


def load_centers() -> list[dict]:
    if not CENTERS_FILE.exists():
        sys.exit(f"找不到 {CENTERS_FILE.name}，請先建立中心清單。")
    with CENTERS_FILE.open(encoding="utf-8-sig", newline="") as f:
        rows = [r for r in csv.DictReader(f) if (r.get("url") or "").strip()]
    for r in rows:
        r["name"] = (r.get("name") or "").strip() or r["url"].strip()
        r["url"] = r["url"].strip()
        # staff：社團裡屬於中心工作人員的代號（例如「成員-3fa91c」），多個用頓號或分號隔開
        raw_staff = (r.get("staff") or "").replace(";", "、").replace("；", "、")
        r["staff"] = {s.strip() for s in raw_staff.split("、") if s.strip()}
    if not rows:
        sys.exit("centers.csv 裡沒有任何網址。")
    return rows


def load_state() -> dict:
    if STATE_FILE.exists():
        return json.loads(STATE_FILE.read_text(encoding="utf-8"))
    return {}


def save_state(state: dict) -> None:
    STATE_FILE.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")


def pick_today(centers: list[dict], state: dict) -> list[dict]:
    """還沒抓過的優先，其次是最久沒抓的；標記為無法存取的跳過。"""
    candidates = [c for c in centers if state.get(c["url"], {}).get("status") != "unavailable"]
    candidates.sort(key=lambda c: state.get(c["url"], {}).get("last_success") or "")
    return candidates[:CENTERS_PER_RUN]


def is_group(center: dict) -> bool:
    return "/groups/" in center["url"]


def slug(center: dict) -> str:
    """把網址變成檔名用的代號。profile.php?id=123 這種網址要保留 id，不然會撞名。"""
    url = center["url"].rstrip("/")
    if "id=" in url:
        tail = "id" + url.split("id=", 1)[1].split("&")[0]
    else:
        tail = url.split("/")[-1].split("?")[0]
    return "".join(ch for ch in tail if ch.isalnum() or ch in "-.") or "center"


def fetch_one(cli: str, center: dict, state: dict) -> int:
    info = state.setdefault(center["url"], {"name": center["name"]})
    info["name"] = center["name"]
    since = info.get("last_success") or SINCE
    # 檔名帶時間：同一天重跑也不會覆蓋掉先前抓到的資料
    out = RAW_DIR / f"{slug(center)}_{datetime.now(TAIPEI):%Y%m%d-%H%M%S}.json"

    if is_group(center):
        # 社團沒有日期篩選：改抓最新 N 則，重複的在合併時去掉
        n_group = SAFE_GROUP_POSTS if SAFE else GROUP_POSTS_PER_RUN
        cmd = [cli, "group", center["url"],
               "--sort", "recent",
               "--limit", str(n_group),
               "--output", str(out)]
        if SAFE:
            cmd += ["--headed", "--request-interval", "3,6"]
        log(f"抓取 {center['name']}（社團，最新 {n_group} 則）")
    else:
        cmd = [cli, "fetch", center["url"],
               "--since", since,
               "--limit", str(MAX_POSTS_PER_CENTER),
               "--max-pages", str(MAX_PAGES),
               "--output", str(out)]
        if SAFE:
            # passive：真的開瀏覽器往下捲，像人在看，不直接連打 API
            cmd += ["--mode", "passive", "--headed", "--scroll-pause", "3,7", "--max-scrolls", "60"]
        log(f"抓取 {center['name']}（{since} 之後）")
    proc = subprocess.run(cmd, capture_output=True, text=True)
    code = proc.returncode
    if proc.stderr.strip():
        log("  " + proc.stderr.strip().splitlines()[-1])

    today = date.today().isoformat()
    info["last_attempt"] = today
    info["last_exit_code"] = code

    if code in (OK, SINCE_UNCONFIRMED):
        # 一抓下來就去識別化，原始的姓名與 ID 不落地
        try:
            sanitize_file(out, is_group(center), looks_like_course, looks_like_schedule, center["staff"])
        except Exception as e:  # 檔案壞掉就不要留著含個資的原檔
            log(f"  ✗ 去識別化失敗（{e}），刪除這次的原始檔，下次再抓")
            out.unlink(missing_ok=True)
            save_state(state)
            return ERROR
        download_images(out, center)
        n = count_posts(out)
        log(f"  ✓ {n} 則" + ("（日期範圍可能沒抓完整，下次會再補）" if code == SINCE_UNCONFIRMED else ""))
        # 只有完整抓到日期範圍才往前推進，沒抓完整的下次會從同一天再抓一次
        if code == OK:
            info["last_success"] = today
        info["status"] = "ok"
    elif code == NO_RESULTS:
        log("  ○ 這段期間沒有貼文（或解析失敗，見 README 疑難排解）")
        info["last_success"] = today
        info["status"] = "ok"
        out.unlink(missing_ok=True)
    elif code == TARGET_UNAVAILABLE:
        log("  ✗ 這個網址無法存取（不存在、被限制或已停用），之後會跳過。請確認網址。")
        info["status"] = "unavailable"
        out.unlink(missing_ok=True)
    else:
        log(f"  ✗ 失敗（exit {code}），下次會再試")
        out.unlink(missing_ok=True)
    save_state(state)
    return code


def post_key(p: dict) -> str:
    return hashlib.sha1((p.get("id") or p.get("url") or "").encode("utf-8")).hexdigest()[:12]


def download_images(path: Path, center: dict) -> int:
    """把 raw 檔裡保留的圖片下載到 images/<中心>/，然後拿掉網址、只留本機路徑。回傳下載幾張。"""
    items = json.loads(path.read_text(encoding="utf-8"))
    got = 0
    for p in items:
        for i, m in enumerate(p.get("media") or []):
            url = m.pop("url", None)
            if not url or m.get("local"):
                continue
            ext = Path(urllib.parse.urlsplit(url).path).suffix.lower()
            dest = IMAGES_DIR / slug(center) / f"{post_key(p)}_{i + 1}{ext if ext in ('.jpg', '.jpeg', '.png', '.webp') else '.jpg'}"
            try:
                if not dest.exists():
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
                    with urllib.request.urlopen(req, timeout=30) as r:
                        dest.write_bytes(r.read())
                    got += 1
                m["local"] = str(dest.relative_to(BASE))
            except Exception as e:
                m["error"] = type(e).__name__  # 網址過期或下載失敗：之後可以用 --refetch-images 再抓
    path.write_text(json.dumps(items, ensure_ascii=False, indent=1), encoding="utf-8")
    if got:
        log(f"  下載 {got} 張圖片")
    return got


def count_posts(path: Path) -> int:
    try:
        return len(json.loads(path.read_text(encoding="utf-8")))
    except Exception:
        return 0


def to_taipei(iso: str | None) -> str:
    if not iso:
        return ""
    try:
        dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
        return dt.astimezone(TAIPEI).strftime("%Y-%m-%d %H:%M")
    except ValueError:
        return iso


def center_for_file(f: Path, centers: list[dict]) -> dict | None:
    by_slug = {slug(c): c for c in centers}
    return by_slug.get(f.stem.rsplit("_", 1)[0])


def sanitize_existing(centers: list[dict]) -> None:
    """把舊版留下、還含有姓名與 ID 的 raw 檔就地改寫成去識別化版本。無法復原。"""
    done = 0
    for f in sorted(RAW_DIR.glob("*.json")):
        c = center_for_file(f, centers)
        # 找不到對應中心時當成社團處理，寧可多遮
        n = sanitize_file(f, is_group(c) if c else True, looks_like_course)
        done += 1
        log(f"  已去識別化 {f.name}（{n} 則）")
    log(f"共處理 {done} 個檔案")


def dedupe_key(p: dict, c: dict | None) -> str | None:
    """同一則貼文每次抓到的 pfbid 都不一樣，所以用「中心 + 發文時間 + 內文開頭」判斷是不是同一則。
    只比開頭，因為列表頁抓到的長文會被截斷（「顯示更多」），單篇抓到的是全文。"""
    if p.get("created_at"):
        head = "".join((p.get("text") or "").split())[:40]
        return f"{c['url'] if c else ''}|{p['created_at']}|{head}"
    return p.get("id") or p.get("url")


def load_posts(centers: list[dict]) -> dict[str, dict]:
    """把 raw/ 裡所有檔案合併、去重。較新的檔案覆蓋舊的。"""
    posts: dict[str, dict] = {}
    seen_page_ids: dict[str, Counter] = {}
    for f in sorted(RAW_DIR.glob("*.json")):
        c = center_for_file(f, centers)
        group = is_group(c) if c else True
        try:
            items = json.loads(f.read_text(encoding="utf-8"))
        except Exception:
            log(f"  略過無法讀取的檔案 {f.name}")
            continue
        for p in items:
            # 舊版檔案還沒去識別化的話，先在記憶體裡處理，輸出才不會帶到個資
            p = sanitize_post(p, group, looks_like_course, looks_like_schedule, c["staff"] if c else ())
            if c and not group:
                seen_page_ids.setdefault(c["url"], Counter()).update(page_ids_in(p.get("url")))
                p["_center_url"] = c["url"]
            key = p.get("_replaces") or dedupe_key(p, c)
            if not key:
                continue
            p["_center"] = c["name"] if c else f.stem
            p["_center_obj"] = c
            p["_staff"] = c["staff"] if c else set()
            p["_key"] = key
            posts[key] = p  # 較新的檔案覆蓋舊的（互動數會更新）

    # 補回被截斷的粉專連結：優先用貼文網址裡看到的粉專 ID，centers.csv 的網址只當備用
    for p in posts.values():
        if p.get("_center_url"):
            seen = seen_page_ids.get(p["_center_url"])
            page_id = seen.most_common(1)[0][0] if seen else None
            p["url"] = repair_page_url(p.get("url"), p.get("id"), p["_center_url"], page_id)
    return posts


def author_of(p: dict) -> str:
    author = p.get("author") or ""
    return "中心人員" if author in p["_staff"] else author


def build_outputs(centers: list[dict]) -> tuple[int, int]:
    """把 raw/ 裡所有檔案合併、去重，輸出 CSV。每次都從頭重建，所以改了關鍵字重跑就會生效。"""
    posts = load_posts(centers)
    rows = []
    for p in posts.values():
        text = (p.get("text") or "").strip()
        shared = p.get("shared_post") or {}
        if not text and isinstance(shared, dict) and not p.get("text_dropped"):
            text = (shared.get("text") or "").strip()
        hits = [k for k in COURSE_KEYWORDS if k in text]
        topics = [t for t, kws in TOPICS.items() if any(k in text for k in kws)]
        author = author_of(p)
        # 社團成員的非課程貼文：只留時間與互動數，內文不留
        if p.get("text_dropped") or (author.startswith("成員-") and not hits):
            text = "（社團成員的非課程貼文，內文不保留）"
        rows.append({
            "中心": p["_center"],
            "發文者": author,
            "發文時間": to_taipei(p.get("created_at")),
            "課程相關": "是" if hits else "",
            "命中關鍵字": "、".join(hits),
            "主題標記": "、".join(topics),
            "內文": text,
            "圖片數": p.get("media_count") or 0,
            "圖片路徑": "；".join(m["local"] for m in p.get("media") or [] if m.get("local")),
            "心情數": p.get("reaction_count") or 0,
            "留言數": p.get("comment_count") or 0,
            "分享數": p.get("share_count") or 0,
            "類型": p.get("type") or "",
            "連結": p.get("url") or "",
        })
    rows.sort(key=lambda r: (r["中心"], r["發文時間"]), reverse=False)

    OUT_DIR.mkdir(exist_ok=True)
    fields = list(rows[0].keys()) if rows else ["中心", "發文時間", "課程相關", "內文", "連結"]
    courses = [r for r in rows if r["課程相關"]]
    for name, data in (("all_posts.csv", rows), ("courses.csv", courses)):
        # utf-8-sig：讓 Excel 直接打開中文不會亂碼
        with (OUT_DIR / name).open("w", encoding="utf-8-sig", newline="") as f:
            w = csv.DictWriter(f, fieldnames=fields)
            w.writeheader()
            w.writerows(data)
    return len(rows), len(courses)


def refetch_images(cli: str, centers: list[dict], since: str, limit: int | None) -> None:
    """舊資料的圖片網址已經刪掉了：把中心發的（社團則不限發文者）、像課表、有圖片但還沒下載的貼文一則一則重抓。"""
    todo = []
    for p in load_posts(centers).values():
        c = p["_center_obj"]
        if not c or not p.get("url") or to_taipei(p.get("created_at")) < since:
            continue
        # 沒有圖片的不重抓：單篇抓取也抓不到這類貼文的圖（西港 11 月課表試過），請手動存圖
        # 社團的課表常由匿名或成員帳號發，社團裡像課表的貼文不看發文者
        if (author_of(p) not in ("中心", "中心人員") and not is_group(c)) or not p.get("media_count"):
            continue
        if not looks_like_schedule(p.get("text")) or any(m.get("local") for m in p.get("media") or []):
            continue
        todo.append(p)
    todo.sort(key=lambda p: p.get("created_at") or "", reverse=True)
    todo = todo[:limit] if limit else todo
    log(f"===== 重抓課表圖片：{len(todo)} 則（{since} 之後）=====")
    for i, p in enumerate(todo):
        c = p["_center_obj"]
        out = RAW_DIR / f"{slug(c)}_{datetime.now(TAIPEI):%Y%m%d-%H%M%S}-post.json"
        log(f"抓取 {c['name']} {to_taipei(p.get('created_at'))} 的貼文（{p.get('media_count')} 張圖）")
        proc = subprocess.run([cli, "post", p["url"], "--output", str(out)], capture_output=True, text=True)
        code = proc.returncode
        if code in (OK, SINCE_UNCONFIRMED):
            sanitize_file(out, is_group(c), looks_like_course, looks_like_schedule, c["staff"])
            got = json.loads(out.read_text(encoding="utf-8"))
            # 重抓的發文時間可能差幾秒、pfbid 也會變：直接記下它取代的是哪一則，合併時才不會重複
            for q in got:
                q["_replaces"] = p["_key"]
            out.write_text(json.dumps(got, ensure_ascii=False, indent=1), encoding="utf-8")
            log(f"  ✓ 下載 {download_images(out, c)} 張")
        else:
            out.unlink(missing_ok=True)
            tail = proc.stderr.strip().splitlines()[-1] if proc.stderr.strip() else ""
            log(f"  ✗ 失敗（exit {code}）{tail}")
            if code == LOGIN_REQUIRED:
                log("!! 登入過期。請手動執行：agentic-facebook login，登入後再重跑。")
                break
            if code == CHECKPOINT:
                log("!! Facebook 對這個帳號發出安全檢查。請立刻停止，先到瀏覽器登入 Facebook 解除，並暫停幾天再抓。")
                break
        if i < len(todo) - 1:
            wait = random.uniform(*WAIT_BETWEEN_POSTS)
            log(f"  等待 {wait:.0f} 秒…")
            time.sleep(wait)


def arg_value(name: str, default: str | None = None) -> str | None:
    if name in sys.argv:
        idx = sys.argv.index(name)
        return sys.argv[idx + 1] if idx + 1 < len(sys.argv) else default
    return default


def main() -> None:
    RAW_DIR.mkdir(exist_ok=True)
    centers = load_centers()

    if "--refetch-images" in sys.argv:
        # 例如：python3 run_daily.py --refetch-images --since 2026-09-01 --limit 5
        limit = arg_value("--limit")
        refetch_images(find_cli(), centers, arg_value("--since", SINCE), int(limit) if limit else None)
        total, n_course = build_outputs(centers)
        log(f"重新整理完成：共 {total} 則貼文，其中 {n_course} 則課程相關")
        return

    if "--sanitize-existing" in sys.argv:
        sanitize_existing(centers)
        total, n_course = build_outputs(centers)
        log(f"重新整理完成：共 {total} 則貼文，其中 {n_course} 則課程相關")
        return

    if "--merge-only" in sys.argv:
        total, n_course = build_outputs(centers)
        log(f"重新整理完成：共 {total} 則貼文，其中 {n_course} 則課程相關")
        return

    cli = find_cli()
    state = load_state()
    if "--only" in sys.argv:
        # 只抓指定中心，例如：python3 run_daily.py --only 東區
        idx = sys.argv.index("--only")
        keyword = sys.argv[idx + 1] if idx + 1 < len(sys.argv) else ""
        # 可以用逗號指定多間：--only 玉井,龍崎,新營
        keys = [k for k in keyword.split(",") if k]
        today_list = [c for c in centers if any(k in c["name"] for k in keys)]
        if not today_list:
            sys.exit(f"centers.csv 裡找不到名稱包含「{keyword}」的中心。")
    else:
        today_list = pick_today(centers, state)
    if not today_list:
        log("沒有可抓的中心（全部都被標記為無法存取？請檢查 centers.csv 和 state.json）")
        return

    if SAFE:
        # 先確認登入；沒登入就停，不要讓每間都去撞登入頁
        st = subprocess.run([cli, "status", "--json"], capture_output=True, text=True)
        status = (json.loads(st.stdout or "{}") if st.stdout.strip().startswith("{") else {}).get("status")
        if status not in ("logged_in", "ok"):
            log(f"!! 登入狀態是 {status or '未知'}。請先在終端機執行：agentic-facebook login，自己登入完再重跑。")
            return

    log(f"===== 開始：今天抓 {len(today_list)} 間（清單共 {len(centers)} 間）"
        + ("［安全模式］" if SAFE else "") + " =====")
    for i, c in enumerate(today_list):
        code = fetch_one(cli, c, state)
        if code == LOGIN_REQUIRED:
            log("!! 登入過期。請手動執行：agentic-facebook login，登入後再重跑。今天先停止。")
            break
        if code == CHECKPOINT:
            log("!! Facebook 對這個帳號發出安全檢查。請立刻停止，先到瀏覽器登入 Facebook 解除，"
                "並暫停幾天再抓。重複嘗試可能讓帳號被永久停用。")
            break
        if i < len(today_list) - 1:
            wait = random.uniform(*(SAFE_WAIT_BETWEEN_CENTERS if SAFE else WAIT_BETWEEN_CENTERS))
            log(f"  等待 {wait:.0f} 秒…")
            time.sleep(wait)

    total, n_course = build_outputs(centers)
    done = sum(1 for c in centers if state.get(c["url"], {}).get("last_success"))
    log(f"===== 完成：已抓過 {done}/{len(centers)} 間；累計 {total} 則貼文，其中 {n_course} 則課程相關 =====")
    log(f"結果在 {OUT_DIR / 'courses.csv'}")


if __name__ == "__main__":
    main()
