"""从单店对客文档生成待复核的玩法和须知摘要。只写标准输出。"""

import argparse
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STORES = {"xingan": "兴安电竞", "shenglang": "声浪电竞"}
NOTICES = {
    "xingan": {
        "用户点单总则": "general",
        "护航单点单须知_端游": "guard-pc",
        "护航单点单须知_手游": "guard-mobile",
        "陪玩单点单须知_端游": "companion-pc",
        "陪玩单点单须知_手游": "companion-mobile",
    },
    "shenglang": {
        "通用下单须知": "general",
        "三角洲下单须知": "delta",
        "护航须知": "guard",
        "体验单须知": "trial",
        "常规单须知": "regular",
        "趣味单须知": "fun",
        "陪玩须知": "companion",
    },
}


def check(ok, path):
    if not ok:
        raise ValueError(f"请核对门店、文档格式或条目归属：{path}")


def read(path, vault):
    check(path.resolve().is_relative_to(vault), path)
    raw = path.read_bytes()
    text = raw.decode("utf-8").replace("\r\n", "\n")
    start, header, body = text.split("---\n", 2)
    check(not start and body.startswith("\n# "), path)
    # 只读取现有页头里的单行标识，正文和数组不参与解析。
    meta = {}
    for key, value in re.findall(r"^(\w+): (.+)$", header, re.MULTILINE):
        check(key not in meta, path)
        meta[key] = value.strip('"')
    return meta, body.strip(), hashlib.sha256(raw).hexdigest()


def export(store):
    brand = STORES[store]
    vault = ROOT / (brand + "玩法库")
    customer = vault / "10_客户服务"
    games = vault / "20_产品与交付/三角洲行动"
    is_xa = store == "xingan"
    public = customer / "公开规范/服务手册"
    notices, plays, aftersale = [], [], []
    seen = set()
    names = set()

    def source(path, body, section, digest):
        title = body.splitlines()[0].removeprefix("# ")
        if section:
            check(body.count(f"\n## {section}\n\n") == 1, path)
            body = body.split(f"\n## {section}\n\n")[1]
        else:
            body = body.split("\n\n", 1)[1]
        summary = body.split("\n\n", 1)[0]
        check(0 < len(summary) <= 100 and summary.endswith("。"), path)
        check(all(other not in title + summary for other in STORES.values() if other != brand), path)
        check(not re.search(r"[\n|#<>\[\]*]|://|抽成|提现|内部|待核|板板|打手", summary), path)
        return (
            title,
            summary,
            {
                "path": str(path.relative_to(vault)),
                "section": section or title,
                "sha256": digest,
            },
        )

    notice_dir = customer / "制度审阅" if is_xa else customer
    files = list(notice_dir.rglob("*.md" if is_xa else "*须知.md"))
    check(
        len(files) == len(NOTICES[store]) and {p.stem for p in files} == NOTICES[store].keys(),
        notice_dir,
    )
    codes = {p: f"{store}-{NOTICES[store][p.stem]}" for p in files}
    for path in sorted(files, key=lambda p: list(NOTICES[store]).index(p.stem)):
        meta, body, digest = read(path, vault)
        check(meta["visibility"] == "public-text", path)
        if not is_xa:
            check(meta["brand"] == brand and meta["content_role"] == "下单须知", path)
        section = "一 总纲" if is_xa else ""
        if not is_xa and codes[path] in {
            "shenglang-trial",
            "shenglang-regular",
            "shenglang-fun",
            "shenglang-guard",
        }:
            section = "买到什么"
        title, summary, ref = source(path, body, section, digest)
        check(not is_xa or title.startswith(brand), path)
        if is_xa:
            parent = None if path.stem == "用户点单总则" else f"{store}-general"
        else:
            parent_path = meta["notice_parent"]
            parent = None if parent_path == "null" else codes[vault / parent_path]
            check((parent is None) == (path.stem == "通用下单须知"), path)
        notices.append(
            {
                "code": codes[path],
                "title": title,
                "content": summary,
                "kind": "ORDER_RULES",
                "parent": parent,
                "is_active": False,
                "source": ref,
            }
        )

    previous = set()
    for row in notices:
        check(row["parent"] is None or row["parent"] in previous, row["source"]["path"])
        previous.add(row["code"])

    manuals = sorted(games.rglob("*.md"))
    check(
        manuals
        and (not is_xa or sorted(p.name for p in manuals) == sorted(p.name for p in public.glob("*.md"))),
        games,
    )
    for manual in manuals:
        meta, body, digest = read(manual, vault)
        check(
            meta["brand"] == brand and meta["game"] == "三角洲行动" and meta["type"] == "service-manual",
            manual,
        )
        status, play_id = meta["status"], meta["play_id"]
        check(
            status in {"current", "temporarily_delisted"} and re.fullmatch(r"[a-z0-9-]+", play_id),
            manual,
        )
        code = f"{store}-{play_id}"
        check(code not in seen and len(code) <= 40, manual)
        seen.add(code)
        path = public / manual.name if is_xa else manual
        name = body.splitlines()[0].removeprefix("# ")
        if is_xa:
            page, body, digest = read(path, vault)
            check(
                page.get("brand", brand) == brand
                and page["visibility"] == "public-text"
                and body.startswith(f"# {brand}｜{name}服务说明\n"),
                path,
            )
        else:
            check(name == path.stem and meta.get("visibility", "public-text") == "public-text", path)
        _, summary, ref = source(path, body, "一 总纲" if is_xa else "", digest)
        category = meta.get("subcategory", meta["category"])
        check(category == manual.parent.name and 0 < len(name) <= 40 and name not in names, manual)
        names.add(name)
        item = {
            "code": code,
            "name": name,
            "subtitle": summary,
            "category": category,
            "source": ref,
            "notice": codes[vault / meta["notice_parent"]] if not is_xa else f"{store}-general",
            "source_status": status,
            "availability": "仅核原单"
            if status != "current"
            or "暂停新购，以下只供已购订单核对。" in body
            or "## 受理范围与结单复核" in body
            else "按档核对",
            "is_active": False,
        }
        (plays if status == "current" else aftersale).append(item)

    return {
        "store": store,
        "brand": brand,
        "game": "三角洲行动",
        "rules_version": "2026-12-20-r2",
        "review_required": True,
        "notices": notices,
        "gameplays": plays,
        "aftersale_only": aftersale,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("store", choices=STORES)
    print(json.dumps(export(parser.parse_args().store), ensure_ascii=False, indent=2))
