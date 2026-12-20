"""按店导出客服参考问答，不读取竞品档案、内部核对提示或员工结算。"""

import argparse
import json
import re

from export_knowledge import ROOT, STORES, check, read


def export_replies(store):
    brand = STORES[store]
    vault = ROOT / (brand + "玩法库")
    customer = vault / "10_客户服务"
    page = vault / "40_点单与客服/标准回复.md"
    meta, body, digest = read(page, vault)
    check(
        meta["brand"] == brand
        and meta["type"] == "reply-reference"
        and meta["visibility"] == "internal"
        and meta["status"] == "current",
        page,
    )
    prefix = {"xingan": "XA", "shenglang": "SL"}[store]
    rows = []
    seen = set()
    topic = ""
    for line in body.splitlines():
        if line.startswith("## "):
            topic = line[3:]
        if not line.startswith("|") or line.startswith(("| 编号 |", "| ---")):
            continue
        code, question, answer, note, link = (v.strip() for v in line.strip("|").split("|"))
        check(
            topic
            and question
            and answer
            and note
            and re.fullmatch(prefix + r"\d{2}", code)
            and code not in seen,
            line,
        )
        check(all(other not in question + answer for other in STORES.values() if other != brand), code)
        seen.add(code)
        m = re.fullmatch(r"\[([^]]+)\]\(<([^#]+)#([^>]+)>\)", link)
        check(m and m[1].replace("、", "") == m[3], link)
        path = (page.parent / m[2]).resolve()
        policy, text, sha = read(path, customer)
        check(policy["visibility"] == "public-text", path)
        if store == "xingan":
            check(text.startswith(f"# {brand}") and policy.get("brand", brand) == brand, path)
        else:
            check(policy.get("brand") == brand, path)
        check(re.search(r"^#+ " + re.escape(m[1]) + "$", text, re.MULTILINE), link)
        rows.append(
            {
                "code": store + "-" + code.lower(),
                "topic": topic,
                "question": question,
                "answer": answer,
                "is_active": False,
                "source": {"path": str(path.relative_to(vault)), "section": m[1], "sha256": sha},
            }
        )
    check(rows, page)
    return {
        "store": store,
        "brand": brand,
        "review_required": True,
        "source_sha256": digest,
        "rules_version": meta["effective"],
        "replies": rows,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("store", choices=STORES)
    print(json.dumps(export_replies(parser.parse_args().store), ensure_ascii=False, indent=2))
