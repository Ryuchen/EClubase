"""生成单店客服资料和领航离线映射，不调用接口、不写库、不启用商品。"""

import argparse
import hashlib
import json
from pathlib import Path

from export_knowledge import STORES, check, export
from export_replies import export_replies
from export_review import write_evidence
from export_tiers import build, write


def public_rules(data, row, field):
    texts = []
    for key in row[field]:
        item = data["rules"][key]
        if any(word in item["section"] + item["text"] for word in ("分账", "抽成比例", "内部结算")):
            continue
        texts.append(item["text"])
    check(texts, (row["id"], field))
    return list(dict.fromkeys(texts))


def knowledge(data, replies):
    check(
        replies["store"] == data["store"] and replies["rules_version"] == data["rules_version"], data["store"]
    )
    result = {
        "store": data["store"],
        "brand": data["brand"],
        "rules_version": data["rules_version"],
        "replies": replies["replies"],
        "policies": data["policies"],
        "unpriced": data["unpriced"],
        "tiers": [],
        "review_required": True,
        "usage": "先核本店、游戏端和订单版本。只有待门店配置的主档可在核实后推荐。封存、历史核对和待凭证档位不接新单。奇数分或点按分段单价人工核算，禁止向上取整。新单核实在售后再报价，已购按原承诺。附加权益单独核实，未列价不推算。",
    }
    for row in data["tiers"]:
        check(row["code"].startswith(data["store"] + "-"), row["id"])
        product = data["products"][row["code"]]
        item = {
            k: row[k]
            for k in (
                "id",
                "code",
                "game",
                "edition",
                "platform",
                "difficulty",
                "section",
                "option",
                "role",
                "availability",
                "terms",
                "checks",
                "policies",
                "source",
                "decision_ids",
                "archive_ids",
                "review",
                "conditional_evidence",
            )
        }
        item["name"] = product["name"]
        item["category"] = product["category"]
        item["price_change"] = row.get("price_change")
        if data["store"] == "xingan" and item["name"] == "表现计费陪玩":
            item["historical_names"] = ["白嫖陪玩"]
        if "channel_status" in row:
            item["channel_status"] = row["channel_status"]
        item["is_active"] = False
        item["unit"] = row["unit"]
        item["price"] = None if row["role"] in ("禁止向客户收取", "已含差价") else row["price"]
        for field in ("delivery", "completion", "aftersale"):
            item[field] = public_rules(data, row, field)
        result["tiers"].append(item)
    return result


def pilot(data, kb):
    check(data["store"] == kb["store"] and data["rules_version"] == kb["rules_version"], data["store"])
    package = {
        "store": data["store"],
        "rules_version": data["rules_version"],
        "review_required": True,
        "coin_units_per_coin": 10,
        "gameplays": [],
        "club_content": [],
        "service_items": [],
        "excluded": [],
    }
    codes = set()
    for item in kb["tiers"]:
        key = item["id"]
        code = item["code"]
        product = data["products"][code]
        reason = item["availability"]
        if reason == "待门店配置":
            check(item["role"] == "主档" and item["price"]["type"] == "定价" and item["unit"], key)
            amount = item["price"]["fen"]
            check(type(amount) is int and amount > 0, key)
            if amount % 100:
                reason = "标价不是 10 店币的整数倍"
            elif product["category"] == "体验单":
                reason = "须单独配置体验资格、直接下单与单陪人数"
        if reason != "待门店配置":
            package["excluded"].append(
                {
                    "tier_id": key,
                    "name": item["name"],
                    "reason": reason,
                    "price": item["price"],
                    "unit": item["unit"],
                    "channel_status": item.get("channel_status"),
                    "review": item["review"],
                    "archive_ids": item["archive_ids"],
                    "platform": item["platform"],
                    "difficulty": item["difficulty"],
                }
            )
            continue
        codes.add(code)
        terms = "，".join(f"{k}={v}" for k, v in item["terms"].items() if v is not None)
        rules = "\n".join(
            dict.fromkeys([terms, *item["delivery"], *item["completion"], *item["aftersale"]])
        ).strip()
        check(0 < len(item["name"]) <= 40 and 0 < len(rules) <= 5000 and len(item["unit"]) <= 20, key)
        package["service_items"].append(
            {
                "tier_id": key,
                "gameplay_code": code,
                "game": item["game"],
                "category": product["category"],
                "variant": [item["section"], item["option"], item["terms"]],
                "price_change": item["price_change"],
                "checks": item["checks"],
                "conditional_evidence": item["conditional_evidence"],
                "policies": item["policies"],
                "fields": {
                    "name": item["name"],
                    "platform": {"端游": "PC", "手游": "MOBILE"}[item["platform"]],
                    "security_level": {"绝密": "TOP_SECRET", "机密": "CONFIDENTIAL", None: ""}[
                        item["difficulty"]
                    ],
                    "price": amount,
                    "price_unit": item["unit"],
                    "rules": rules,
                    "is_active": False,
                    "purchase_mode": "CONSULT",
                },
            }
        )
    for code in sorted(codes):
        item = data["products"][code]
        check(len(item["name"]) <= 40 and len(code) <= 40 and len(item["subtitle"]) <= 100, code)
        package["gameplays"].append(
            {"code": code, "name": item["name"], "subtitle": item["subtitle"], "is_active": False}
        )
    for code, p in data["policies"].items():
        content = "\n\n".join(f"{v['section']}\n{v['text']}" for v in p["sections"])
        title = (
            Path(p["source"]).stem
            if code.startswith(data["store"] + "-") or code in ("A01", "A02", "A03")
            else code
        )
        if code == "A03":
            title = "换人、进度与退款"
        kind = (
            "AFTERSALE_RULES"
            if any(t in title for t in ("赔付", "退单", "售后", "异常", "退款"))
            else "ORDER_RULES"
        )
        package["club_content"].append(
            {
                "policy_key": code,
                "fields": {
                    "kind": kind,
                    "title": title,
                    "content": content,
                    "code": code
                    if code.startswith(data["store"] + "-")
                    else f"{data['store']}-policy-{hashlib.sha256(code.encode()).hexdigest()[:12]}",
                    "is_active": False,
                },
            }
        )
    return package


def bundle(store, out):
    data = build(store)
    kb = knowledge(data, export_replies(store))
    package = pilot(data, kb)
    write(data, out)
    write_evidence(data, out)
    for name, payload in (("knowledge", kb), ("pilot", package), ("summary", export(store))):
        with (out / f"{name}.json").open("x", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
            f.write("\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("store", choices=STORES)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    bundle(args.store, args.out)
