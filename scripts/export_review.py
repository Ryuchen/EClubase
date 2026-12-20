"""分店导出上架凭证、活动及旧单档案、赠送资格，保留每款具体核验要求。"""

import argparse
import csv
import re
from pathlib import Path

from export_knowledge import ROOT, STORES, check, read
from export_tiers import build, cells

DOCS = ROOT / "俱乐部玩法中枢库/10_知识治理"


def evidence_rows(data):
    meta, body, _ = read(DOCS / "待补凭证.md", DOCS)
    check(meta["visibility"] == "internal" and meta["status"] == "current", "待补凭证")
    prefix = {"xingan": "X", "shenglang": "S"}[data["store"]]
    evidence = {}
    for line in body.splitlines():
        if line.startswith("| " + prefix):
            code, scope, need, action = cells(line)
            check(re.fullmatch(prefix + r"\d\d", code) and code not in evidence and need and action, line)
            evidence[code] = (scope, need, action)
    vault = ROOT / (data["brand"] + "玩法库")
    path = (
        vault / "50_运营与品牌/渠道与上架" / ("上架与历史核对.md" if prefix == "X" else "逐款送审与履约.md")
    )
    meta, details, _ = read(path, vault)
    check(
        meta.get("brand") == data["brand"]
        and meta.get("status") == "current"
        and meta.get("visibility") == "internal",
        path,
    )
    catalog = {}
    for line in details.splitlines():
        if line.startswith("| ") and not line.startswith(("| 玩法 |", "| 商品 |", "| ---")):
            name, group, requirement, *_ = cells(line)
            check(name not in catalog and group and requirement, line)
            catalog[name] = (group, requirement)
    seen = set()
    covered = set()
    for row in data["tiers"]:
        check(row["code"].startswith(data["store"] + "-"), row["id"])
        for kind, ids in (
            ("档位", row["review"]),
            ("仅附加权益", row["conditional_evidence"]),
            ("封存或旧单", row["archive_ids"]),
        ):
            for key in ids:
                check(key in evidence and key in row["decision_ids"], key)
                seen.add(key)
                name = data["products"][row["code"]]["name"]
                scope, need, action = evidence[key]
                if key in ("X12", "S02", "S03"):
                    check(name in catalog, name)
                    group, requirement = catalog[name]
                    covered.add(name)
                    scope = f"{name} · {group}"
                    if key == "X12" and kind == "封存或旧单":
                        need, action = requirement, "只核原单，重开另建活动。"
                    else:
                        need = requirement + " " + need
                yield (
                    data["brand"],
                    key,
                    kind,
                    name,
                    row["edition"],
                    row["platform"],
                    row["difficulty"],
                    row["option"],
                    "，".join(f"{k}={v}" for k, v in row["terms"].items() if v is not None),
                    scope,
                    need,
                    action,
                    *(
                        [row["channel_status"]["东东"], row["channel_status"]["领航自营"]]
                        if prefix == "S"
                        else []
                    ),
                    row["source"],
                    row["id"],
                )
    check(seen == set(evidence), set(evidence) - seen)
    check(covered == set(catalog), set(catalog) - covered)


def write_evidence(data, out):
    rows = list(evidence_rows(data))
    for name, kind in (("evidence", "档位"), ("archive", "封存或旧单"), ("benefits", "仅附加权益")):
        selected = [r for r in rows if r[2] == kind]
        if selected:
            write_register(out / f"{name}.csv", selected)


def write_register(path, rows):
    with path.open("x", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(
            [
                "门店",
                "编号",
                "限制范围",
                "玩法",
                "版本",
                "端",
                "难度",
                "档位",
                "档位明细",
                "凭证适用范围",
                "缺少的凭证",
                "处理方式",
                *(["东东审核", "领航自营审核"] if rows[0][1].startswith("S") else []),
                "原始依据",
                "档位标识",
            ]
        )
        for row in rows:
            writer.writerow(
                [
                    "'" + v if isinstance(v, str) and v.lstrip().startswith(("=", "+", "-", "@")) else v
                    for v in row
                ]
            )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("store", choices=STORES)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=False)
    write_evidence(build(args.store), args.out)
