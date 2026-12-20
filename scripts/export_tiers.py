"""按店导出档位和有来源的规则。只读本地资料，不连接领航。"""

import argparse
import csv
import hashlib
import json
import re
import subprocess
from decimal import Decimal
from pathlib import Path

from export_knowledge import ROOT, STORES, check, export, read

PC, MOBILE = "端游", "手游"
TOP, SECRET = "绝密", "机密"
DELTA = "三角洲行动"
MODES = {"absolute": TOP, "secret": SECRET, "companion": "", "package": ""}
PRICE = re.compile(
    r"价格(?:（元）|r)?|订单价格(?:（元）)?|点单价 r|售价R|r|门票r|学费|小时价|每点价格|服务费元/件|额外服务费元/局|端游r|手游r|基础r|.*追加r"
)
GRID = {"服务", "地图", "类别", "方式（元／人）", "目标物资", "老板玩法", "老板段位", "游戏端、难度与地图"}
AFTER = re.compile(
    "售后|异常|转退|退单|转单|换人|退款|赔付|赔偿|补偿|补时|炸补|炸单|漏带|漏开|外挂|中途|存单|战损"
)
FINISH = re.compile(
    "交付|保底|结单|结算|有效|累计|达标|过关|通关|任务|目标|计入|计次|完成|失败|进度|时长|计时|扣血|撤离|抵扣|收集|局数|统计|追加|计数"
)
OLD = "机密、手游及规则调整前的订单"
NEW = "端游绝密新单"


def clean(s):
    return (
        re.sub(r"\[([^]]+)\]\([^)]+\)", r"\1", s)
        .replace("**", "")
        .replace("板板", "老板")
        .replace("打手", "陪玩")
        .strip()
    )


def money(value):
    s = re.sub(r"元(?:/小时|/点)?$", "", str(value).strip()).replace(" ", "")
    if s == "咨询":
        return {"type": "咨询", "fen": None}
    match = re.fullmatch(r"(\d+(?:\.\d{1,2})?)(起|–(\d+))?", s)
    check(match, value)
    low = int(Decimal(match[1]) * 100)
    if match[2]:
        high = int(match[3]) * 100 if match[3] else None
        check(high is None or high >= low, s)
        return {"type": "区间" if high else "起价", "fen": None, "min_fen": low, "max_fen": high}
    return {"type": "定价", "fen": low}


def cells(line):
    return [clean(s) for s in line.strip().strip("|").split("|")]


def blocks(path):
    """保留原文件行号。声浪的版本标记对同一小节的下级标题也有效。"""
    lines = path.read_text().splitlines()
    heads = {}
    scope = ""
    i = 0
    while i < len(lines):
        pos = i + 1
        line = lines[i].strip()
        i += 1
        if h := re.match(r"^(#+) (.+)", line):
            level = len(h[1])
            heads = {k: v for k, v in heads.items() if k < level}
            heads[level] = clean(h[2])
            if level <= 3:
                scope = ""
            continue
        if not line or 1 not in heads:
            continue
        if clean(line) in (NEW, OLD, "以下为端游绝密新单。", TOP, SECRET, "端游－机密", "端游－绝密"):
            scope = NEW if NEW in line else clean(line)
            if scope in (OLD, NEW):
                heads = {k: v for k, v in heads.items() if k <= 3}
            continue
        section = " / ".join(v for k, v in heads.items() if k >= 2) or "概述"
        if line.startswith("|") and i < len(lines) and re.match(r"\|\s*:?-+", lines[i]):
            cols = cells(line)
            i += 1
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                row = cells(lines[i])
                check(len(row) == len(cols), (path, i + 1))
                rows.append(row)
                i += 1
            yield section, scope, pos, cols, rows
        elif not line.startswith(("[", "---")):
            yield section, scope, pos, [], [clean(line.removeprefix("- "))]


def axis(s, choices):
    values = [v for v in choices if v in s]
    return values[0] if len(values) == 1 else ""


def axes(text):
    return axis(text, (PC, MOBILE)), axis(text, (TOP, SECRET))


def in_scope(row, section, scope):
    is_new = row["platform"] == PC and row["difficulty"] == TOP
    if scope in (OLD, NEW) and (scope == NEW) != is_new:
        return False
    p, d = axes(section + ("" if scope in (OLD, NEW) else scope))
    if (p and row["platform"] and p != row["platform"]) or (
        d and row["difficulty"] and d != row["difficulty"]
    ):
        return False
    if "已购" in section and is_new and row["edition"] == "声浪价表":
        return False
    if row["role"] == "加购" and scope == NEW:
        return False
    if "一陪二" in section and "双陪（2名陪玩）" in row["section"]:
        return False
    if "原常规版" in section and row["difficulty"] == SECRET:
        return False
    if "端游机密版" in section and row["difficulty"] != SECRET:
        return False
    if "飞鼠巡塔规则" in section and "飞鼠巡塔" not in row["section"]:
        return False
    if "飞鼠巡塔" in row["section"] and "有效撤离计次" in section:
        return False
    if "通用计费说明" in section and is_new:
        return False
    num = re.search(r" / (0[1-9]|1[0-3]) ", section)
    if num and row["terms"].get("编号", num[1]) != num[1]:
        return False
    for level in ("基础版", "进阶版"):
        if level + "规则" in section and row["terms"].get("套餐", level) != level:
            return False
    return True


def topic(section, body):
    if AFTER.search(section) or AFTER.search(body):
        return "aftersale"
    if FINISH.search(section) or FINISH.search(body):
        return "completion"
    return "delivery"


def sl_prices(section, cols, row, rows):
    pairs = [j - 1 for j, h in enumerate(cols) if "钻" in h]
    check(pairs and min(pairs) >= 0, (section, cols))
    for j in pairs:
        if row[j] == "—" and row[j + 1] == "—":
            continue
        facts = {h: row[k] for k, h in enumerate(cols) if k not in pairs and k - 1 not in pairs}
        price = money(row[j])
        diamonds = int(row[j + 1])
        check(price["fen"] == diamonds * 10, (section, row))
        price["diamonds"] = diamonds
        unit = "小时" if "小时" in cols[j] + row[0] else "次" if "加购" in cols[j] else "单"
        role = "已含差价" if "女陪加价" in section else "加购" if "加购" in cols[j] else "主档"
        if role == "加购":
            facts["适用范围"] = "端游机密、手游绝密保留玩法的订单"
        yield cols[j], price, unit, role, facts


def xa_prices(section, cols, row, rows):
    first = cols[0]
    if first == "地图" and cols[1] == "物品与价格":
        for part in row[1].split("；"):
            m = re.fullmatch(r"(.+?)(\d+)元", part)
            check(m, row)
            yield m[1], money(m[2]), "件", "附加费用", {"地图": row[0]}
    elif first in GRID and (first != "地图" or "版·" in cols[1] or "价格元" in cols[1]):
        if first == "类别" and row[0] not in ("绝密陪", "机密陪"):
            return
        for j, c in enumerate(cols[1:], 1):
            if row[j] == "—":
                continue
            value, *target = row[j].split("／")
            facts = {first: row[0]}
            if target:
                facts["基础保底w"] = target[0].rstrip("w")
            unit = {
                "类别": "人·小时",
                "方式（元／人）": "人·包天",
                "老板玩法": "盒",
                "老板段位": "把" if "把" in section else "小时",
            }.get(first, "单")
            if first == "类别":
                for other in rows[2:]:
                    facts[other[0]] = other[j]
            yield c.split("：")[0], money(value), unit, "主档", facts
    elif "元/人/小时" in cols:
        facts = dict(zip(cols[:1] + cols[2:5], row[:1] + row[2:5]))
        yield cols[1], money(row[1]), "人·小时", "主档", facts
        for c, v in zip(cols[5:], row[5:]):
            for kind, val in zip(("双陪", "单陪"), v.split("/"), strict=True):
                yield c.split("双")[0] + kind, money(val), "人·包天", "主档", {"档位": row[0]}
    else:
        indexes = [j for j, c in enumerate(cols) if PRICE.fullmatch(c) or c in ("元/小时", "6小时r")]
        for j in indexes:
            c = cols[j]
            if row[j] == "—":
                continue
            facts = {k: v for i, (k, v) in enumerate(zip(cols, row)) if i not in indexes}
            unit = {"元/小时": "小时", "6小时r": "6小时", "服务费元/件": "件", "额外服务费元/局": "局"}.get(
                c, "单"
            )
            if "/" in row[j]:
                unit = row[j].split("/")[-1]
            role = "附加费用" if "服务费" in c else "加购" if "追加r" in c or "加仓" in section else "主档"
            yield c, money(row[j]), unit, role, facts


def tier(code, edition, section, col, price, unit, role, facts, source, platform, difficulty, game=DELTA):
    return {
        "code": code,
        "edition": edition,
        "game": game,
        "platform": platform or None,
        "difficulty": difficulty or None,
        "section": section,
        "option": col,
        "price": price,
        "unit": unit,
        "role": role,
        "terms": facts,
        "source": source,
        "delivery": [],
        "completion": [],
        "aftersale": [],
        "review": [],
        "is_active": False,
    }


def rule(data, key, section, body, scope="", field=None):
    data["rules"][key] = {
        "section": section,
        "scope": scope,
        "field": field or topic(section, body),
        "text": body,
    }


def attach(row, key, data):
    row[data["rules"][key]["field"]].append(key)


def manuals(data, vault, item, xa, matched):
    name = item["name"]
    code = item["code"]
    path = vault / item["source"]["path"]
    platforms = []
    if xa:
        manual = vault / "20_产品与交付" / DELTA / item["category"] / path.name
        platforms = json.loads(read(manual, vault)[0]["platforms"])
    edition = "声浪价表"
    if xa:
        edition = "仅售后" if item["source_status"] != "current" else "手册参考" if matched else "仅手册"
    prices = path
    if xa and name == "金弹收集者":
        prices = ROOT / "俱乐部玩法共享基础库/25_共用价目" / DELTA / path.name
    if edition == "仅售后":
        prices = manual
    start = len(data["tiers"])
    keys = [code + ":summary"] if xa else []
    if xa:
        rule(data, keys[0], "总纲", item["subtitle"], field="delivery")
    unpriced = {}
    for page in dict.fromkeys((path, prices)):
        origin = str(page.relative_to(ROOT))
        for section, scope, pos, cols, rows in blocks(page):
            if xa and page == path and not section.startswith("二 细则"):
                continue
            if page != path and (not cols or cols[1] not in ("基础r", "模式")):
                continue
            if not xa and section.startswith("价目表 / "):
                sub = section.split(" / ")[1]
                if "－" in sub:
                    unpriced.setdefault(sub, [])
                    if not cols:
                        if " / 技术陪玩" in section and rows == ["暂不列价。"]:
                            data["unpriced"].append({"code": code, "section": section, "reason": rows[0]})
                            continue
                        unpriced[sub] += rows
            if (
                xa
                and name == "大富翁"
                and not cols
                and (m := re.fullmatch(r"(\d+)元，初始基础保底(\d+)W。", rows[0]))
            ):
                cols = ["价格", "基础保底w"]
                rows = [list(m.groups())]
                pos -= 2
            if cols and page == prices and (xa or section.startswith("价目表")):
                extract = xa_prices if xa else sl_prices
                found = False
                for line, values in enumerate(rows, pos + 2):
                    for col, price, unit, role, facts in extract(section, cols, values, rows):
                        found = True
                        info = " ".join(
                            [section, col]
                            + [
                                facts.get(k, "")
                                for k in (
                                    "游戏端别",
                                    "平台",
                                    "模式",
                                    "等级",
                                    "版本",
                                    "类别",
                                    "游戏端、难度与地图",
                                )
                            ]
                        )
                        p, d = axes(info)
                        if not p and len(platforms) == 1:
                            p = platforms[0]
                        if xa and name == "常规陪玩-手游" and "地图" in facts:
                            d = facts["地图"]
                        if xa and name in (
                            "极星守望入侵玩法",
                            "塔主大人单",
                            "沙保连连看",
                            "撬开BOSS的保险柜",
                            "炫彩海克斯",
                        ):
                            d = TOP
                        row = tier(
                            code, edition, section, col, price, unit, role, facts, f"{origin}#L{line}", p, d
                        )
                        if xa and not p:
                            row["manual_platforms"] = platforms
                        if not xa and name == "听令开火" and (p, d, price["fen"]) == (PC, TOP, 44800):
                            check(facts["基础保底（w）"].rstrip("w") == "1388", facts)
                            row["review"].append("S01")
                        data["tiers"].append(row)
                if found:
                    continue
            if page != path:
                continue
            if cols:
                body = "\n".join("，".join(f"{c}={v}" for c, v in zip(cols, r)) for r in rows)
            else:
                body = rows[0]
            if not body or body.startswith(("价格单位为", "暂不展示", "w表示")):
                continue
            if section.startswith("价目表") and any(
                x in body for x in ("不接新单", "未列", "暂不列", "暂无新单报价", "不另设机密版")
            ):
                continue
            key = f"{code}:L{pos}"
            rule(data, key, section, body, scope)
            keys.append(key)
    group = data["tiers"][start:]
    check(group, name)
    for row in group:
        for k in keys:
            r = data["rules"][k]
            if in_scope(row, r["section"], r["scope"]):
                attach(row, k, data)
    if not xa:
        for sub, notes in unpriced.items():
            if not any(sub in r["section"] for r in group):
                data["unpriced"].append({"code": code, "section": sub, "reason": " ".join(notes)})
        check(len(unpriced) == 4, (name, unpriced))


def h5_prices(data, entry, code):
    platform = {"pc": PC, "mobile": MOBILE}[entry["platform"]]
    game = DELTA if entry["game"] == "三角洲" else entry["game"]
    key = entry["key"]
    check(key not in data["posters"], key)
    files = ["xingan-h5/assets/kook/" + f + ".webp" for f in entry["poster"]]
    check(files and all((ROOT / f).is_file() for f in files), key)
    data["posters"][key] = {
        "post": entry["post"],
        "name": entry["name"],
        "files": files,
        "consult_only": entry["consultOnly"],
    }
    keys = []

    def add(title, content, field=None):
        if content:
            ref = f"{code}:{key}:{len(keys)}"
            rule(data, ref, title, clean(content), field=field)
            keys.append(ref)

    add("服务内容", entry["summary"], "delivery")
    add("下单前", entry.get("notice"))
    data["posters"][key]["listing_note"] = clean(entry.get("note", ""))
    for text in entry["order"]:
        add("下单约定", text)
    for title, text in entry.get("rules", []):
        add(title, text)
    for title, text in entry.get("playNotes", {}).items():
        add(title, text)
    for mode in entry["modes"]:
        scope = mode["mode"]
        difficulty = MODES[scope]
        rates = {r["key"]: r["value"] for r in mode["rates"]}
        source = f"{key}/{scope}"
        if not rates:
            check(
                not mode["tables"]
                and entry["manual"] == "物资对赌单"
                and platform == PC
                and difficulty == SECRET,
                key,
            )
            data["tiers"].append(
                tier(
                    code,
                    "兴安海报",
                    "咨询",
                    "无有效价表",
                    money("咨询"),
                    "",
                    "咨询",
                    {},
                    source,
                    platform,
                    difficulty,
                    game,
                )
            )
            data["tiers"][-1]["version"] = key
            data["tiers"][-1]["review"].append("X01")
            # 原帖错配的银行图不进入商品图或报价索引。
            data["posters"][key]["files"] = []
            data["posters"][key]["status"] = "仅咨询，送审稿不作上架凭证"
            for k in keys:
                attach(data["tiers"][-1], k, data)
        available = list(keys)
        for i, t in enumerate(mode["tables"]):
            if "每把抵扣（元）" not in t["columns"] and (t.get("supplement") or t.get("note")):
                ref = f"{code}:{source}:table{i}"
                text = t.get("note", "")
                if t.get("supplement"):
                    text += "\n" + "\n".join(
                        "，".join(f"{c}={v}" for c, v in zip(t["columns"], r)) for r in t["rows"]
                    )
                rule(data, ref, t["name"], clean(text), field="delivery")
                available.append(ref)
        for i, t in enumerate(mode["tables"]):
            cols = t["columns"]
            amounts = {j for j, c in enumerate(cols) if "（元" in c}
            for n, values in enumerate(t["rows"]):
                check(len(cols) == len(values), (source, values))
                for j in sorted(amounts):
                    cell = f"{i}-{n}-{j}"
                    if cell not in rates and not t.get("supplement"):
                        if values[j] == "未列价":
                            data["unpriced"].append(
                                {
                                    "code": code,
                                    "section": t["name"] + " " + str(values[0]) + " " + cols[j],
                                    "reason": "海报未列价。",
                                }
                            )
                        check(values[j] in ("—", "-", "", None, "未列价"), (source, cols[j], values))
                        continue
                    col = cols[j]
                    value = rates.pop(cell, values[j])
                    check(value == values[j], (key, value, values[j]))
                    facts = {
                        c: str(v)
                        for k, (c, v) in enumerate(zip(cols, values))
                        if k not in amounts and not (" 保障" in c and not col.startswith(c[:2]))
                    }
                    unit = (
                        col.split("（元/")[1][:-1]
                        if "（元/" in col
                        else {"每小段": "小段", "每大段": "大段", "每局": "局", "每把抵扣": "把"}.get(
                            col.split("（")[0], "单"
                        )
                    )
                    if "每局" in str(values[0]):
                        unit = "局"
                    if "包天" in t["name"] and unit == "人":
                        unit = "人·包天"
                    role = "附加费用" if t.get("supplement") else "主档"
                    if t["name"] in ("附加项目", "教学局") and game == "瓦罗兰特":
                        unit = (
                            "服务段"
                            if t["name"] == "附加项目"
                            else "10分钟/次"
                            if facts["项目"] == "对枪十分钟"
                            else "小时"
                        )
                    if "加仓" in col:
                        unit = "次"
                    if col == "每把抵扣（元）":
                        role = "禁止向客户收取"
                    if "物品" in facts and "特殊红品" in t["name"]:
                        unit = "件"
                    facts = {k: clean(v) for k, v in facts.items()}
                    row = tier(
                        code,
                        "兴安海报",
                        t["name"],
                        col,
                        money(value),
                        unit,
                        role,
                        facts,
                        f"{source}/{cell}",
                        platform,
                        difficulty,
                        game,
                    )
                    row["version"] = key
                    for k in available:
                        r = data["rules"][k]
                        if r["section"] in entry.get("playNotes", {}) and r["section"] not in values:
                            continue
                        if (
                            entry["name"] == "三角洲 · 常规陪玩"
                            and scope != "package"
                            and "包天可存单" in r["text"]
                        ):
                            continue
                        attach(row, k, data)
                    data["tiers"].append(row)
        check(not rates, (source, rates))


def policies(data, vault, doc, xa):
    customer = vault / "10_客户服务"
    pages = {n["code"]: vault / n["source"]["path"] for n in doc["notices"]}
    if xa:
        path = customer / "各玩法交付与售后.md"
        meta, _, digest = read(path, vault)
        check(
            meta["brand"] == doc["brand"]
            and meta["visibility"] == "public-text"
            and meta["status"] == "current",
            path,
        )
        topics = (
            "三角洲通用处理",
            "黑潮特殊情况",
            "唐王菜单的逐局复算",
            "英雄联盟下单须知",
            "瓦罗兰特下单须知",
            "英雄联盟与瓦罗兰特售后",
        )
        for section, scope, line, cols, rows in blocks(path):
            if cols and cols[0] == "商品":
                check(cols == ["商品", "交付与留证", "结单标准", "售后办法"], cols)
                for n, (names, *texts) in enumerate(rows, line + 2):
                    for title in names.split("、"):
                        check(title not in data["standards"] and all(texts), title)
                        data["standards"][title] = {
                            "line": n,
                            "delivery": texts[0],
                            "completion": texts[1],
                            "aftersale": texts[2],
                        }
                continue
            for label in topics:
                if label not in section.split(" / "):
                    continue
                policy = data["policies"].setdefault(
                    label, {"source": str(path.relative_to(ROOT)), "sha256": digest, "sections": []}
                )
                text = (
                    "\n".join("，".join(f"{c}={v}" for c, v in zip(cols, r, strict=True)) for r in rows)
                    if cols
                    else rows[0]
                )
                policy["sections"].append({"section": section, "scope": scope, "line": line, "text": text})
        check(set(data["policies"]) == set(topics), path)
        for prefix in ("A01", "A02", "A03"):
            (path,) = (customer / "公开规范").glob(prefix + " *.md")
            pages[prefix] = path
    else:
        for f in (
            "通用售后规则",
            "三角洲行动/三角洲售后规则",
            "公开规范/换人与退单",
            "公开规范/异常对局保障",
            "规则说明/护航交付规则",
            "规则说明/三角洲服务规则",
        ):
            path = customer / (f + ".md")
            pages[path.stem] = path
    for k, p in pages.items():
        meta, _body, digest = read(p, vault)
        check(meta["visibility"] == "public-text" and meta.get("brand", doc["brand"]) == doc["brand"], p)
        parts = []
        for section, scope, line, cols, rows in blocks(p):
            if section.startswith(("客服视角", "陪玩视角", "三 示例", "四 QA")):
                continue
            if cols:
                text = "\n".join("，".join(f"{c}={v}" for c, v in zip(cols, r)) for r in rows)
            else:
                text = rows[0]
            if text:
                parts.append(
                    {"section": section, "scope": scope, "line": line, "text": text.replace("板板", "老板")}
                )
        check(parts, p)
        data["policies"][k] = {"source": str(p.relative_to(ROOT)), "sha256": digest, "sections": parts}


def policy_ids(item, row, xa):
    if not xa:
        ids = [item["notice"]]
        if item["notice"] != "shenglang-companion":
            ids += ["shenglang-guard", "护航交付规则"]
        return ids + [
            "shenglang-delta",
            "shenglang-general",
            "三角洲售后规则",
            "通用售后规则",
            "换人与退单",
            "异常对局保障",
            "三角洲服务规则",
        ]
    if row["game"] != DELTA:
        return [row["game"] + "下单须知", "英雄联盟与瓦罗兰特售后"]
    ids = ["A01", "A02", "A03", "xingan-general"]
    if item["name"] == "黑潮爆破陪玩":
        ids.append("黑潮特殊情况")
    if item["name"] == "唐王大人的菜单":
        ids.append("唐王菜单的逐局复算")
    ids.append("三角洲通用处理")
    if row["platform"] and item["category"] in ("陪玩单", "体验单", "常规单", "趣味单", "黑潮爆破"):
        kind = "companion" if item["category"] in ("陪玩单", "黑潮爆破") else "guard"
        ids.insert(0, "xingan-" + kind + ("-pc" if row["platform"] == PC else "-mobile"))
    return ids


def review(row, item, xa):
    p, d = row["platform"], row["difficulty"]
    name = item["name"]
    ids = row["review"]
    if not xa:
        if "禁上" in item["audit"]:
            ids.append("S02")
        elif "待核" in item["audit"]:
            ids.append("S03")
        return
    if row["edition"] == "仅售后":
        return
    if row["edition"] == "仅手册":
        ids.append("X12")
    if row["game"] != DELTA:
        ids.append("X10")
    elif item.get("poster_only"):
        ids.append("X11")

    if row["edition"] != "兴安海报" and not p and not row.get("manual_platforms"):
        ids.append("X16")
    if name == "物资对赌单" and (p, d) == (PC, SECRET) and "X01" not in ids:
        ids.append("X01")
    if name == "金弹收集者" and (p, d) == (PC, SECRET):
        ids.append("X23")
    if name == "大富翁":
        ids.append("X20")
    if name == "寻枪令":
        ids.append("X21")
    if name in ("渡鸦路灯限时趣味单", "限时保底单", "周年庆限定红-双护陪做", "周年庆限定红-代做代肝"):
        ids.append("X22")
    if name == "黑洞遨游" and (p, d) == (PC, TOP) and "监狱" in str(row["terms"]) + row["section"]:
        ids.append("X02")
    if name == "超额累计单" and d == SECRET:
        ids.append("X06")
    if name == "赛龙舟" and (p, d) == (PC, SECRET):
        ids.append("X07")
    if name == "盲盒猜猜乐" and p == MOBILE:
        ids.append("X17")
    if name == "极星守望入侵玩法" and row["terms"].get("编号") in ("08", "09", "13"):
        ids.append("X14")
    if name == "黄金矿工-常规版" and row["difficulty"] is None:
        ids.append("X19")
    if name == "一命通关" and row["price"]["fen"] == 68800:
        ids.append("X18")
    by_name = {
        "超级雇佣兵": "X03",
        "黑潮爆破陪玩": "X04",
        "钓鱼陪玩": "X05",
        "超临界AZ3玩法": "X08",
        "群星赛季33代做": "X09",
        "常规物资单": "X13",
        "德穆兰任务单": "X15",
    }
    if name in by_name:
        ids.append(by_name[name])


def classify(row, item):
    ids = row["decision_ids"] = row.pop("review")
    archive = [k for k in ids if k in {"X09", "X16", "X19", "X22", "X24"}]
    pending = [k for k in ids if k in {"S02", "S03", "X01"}]
    if "X12" in ids:
        if "X22" in ids or item["name"] == "S12微光3×3安全箱":
            archive.append("X12")
        else:
            pending.append("X12")
    if "X13" in ids and row["platform"] == PC:
        pending.append("X13")
    row["review"] = pending
    if "S02" in pending or "S03" in pending:
        row["channel_status"] = {
            "东东": "待整改审核" if "S02" in pending else "待渠道回执",
            "领航自营": "待独立审核",
        }
    row["archive_ids"] = archive
    row["conditional_evidence"] = ["X21"] if "X21" in ids else []
    if pending:
        status = "待凭证"
    elif "X09" in archive or "X22" in archive or "X12" in archive:
        status = "活动封存"
    elif archive:
        status = "历史核对"
    elif row["edition"] in ("手册参考", "仅售后"):
        status = "仅供核对"
    elif row["role"] != "主档":
        status = "非独立商品"
    elif row["price"]["type"] != "定价" or not row["unit"] or not row["platform"]:
        status = "人工报价"
    else:
        status = "待门店配置"
    row["availability"] = status


def apply_tariff(row, name):
    # 以业务字段定位，避免海报重排行列后把新价套到别的档位。
    terms = row["terms"]
    if name == "英雄联盟 · 打分" and terms["分段"] == "0–600":
        key = {"T2（元/2分）": "P01", "T1（元/2分）": "P02"}[row["option"]]
        unit = "分"
    elif name == "咱俩练练单":
        key = {"娱乐": "P03", "技术（传奇／荣耀）": "P04", "明星": "P05"}[terms["档位"]]
        unit = "单"
    elif name == "跑刀与部门任务" and row["section"] == "部门等级代肝":
        key = {"1→2级": "P06", "2→3级": "P07", "3→4级": "P08"}[terms["升级区间"]]
        unit = "点"
    else:
        return
    amount = row["price"]["fen"]
    check(type(amount) is int and amount > 0 and amount % 100 == 0, key)
    row["price_change"] = key
    if unit == "单":
        check(row["unit"] == unit, key)
        row["checks"].update(ticket_only=True, prepaid_companion_minutes=30)
    else:
        check(row["unit"] == "2" + unit, key)
        row["checks"].update(
            actual_unit=unit,
            units_per_price=2,
            fen_per_unit=amount // 2,
            manual_if_odd=True,
            split_by_band=True,
        )


def enrich(data, row, item, xa):
    facts = row["terms"]
    name = item["name"]
    if name == "撬开BOSS的保险柜" and not xa and "双选" in str(facts):
        facts["加购已含"] = "已含双选价，不能再加 388 元"
    if name == "九九归一" and xa:
        facts["小金目标"] = "开局指定 1 种，成功撤离累计同款 9 个，另须打满基础保底"
    if name == "一命通关" and xa:
        facts["套餐"] = {68800: "基础版", 128800: "进阶版"}[row["price"]["fen"]]
        facts["通关要求"] = "依次通过五关，同时交齐套餐保底"
    if facts.get("交付时间或单位") == "每小时":
        row["unit"] = "小时"
    if name == "常规陪玩-手游" and not row["difficulty"] and row["unit"] == "人·包天":
        facts["时长与陪法"] = (
            row["option"] if row["edition"] != "兴安海报" else row["section"] + row["option"]
        )
    if name == "黑潮爆破陪玩" and row["unit"] == "小时":
        row["unit"] = "人·小时"
    row["policies"] = policy_ids(item, row, xa)
    review(row, item, xa)
    if row["edition"] == "兴安海报" and not item.get("poster_only"):
        # 同名手册仅供核对；只有档位与保底均一致的指定条目补入套餐明细。
        if name in (
            "九九归一",
            "一命通关",
            "体验单",
            "嘉豪物资单",
            "熬鹰单",
            "你的护不行-枪械版",
            "血包兑保底",
            "打空100M",
        ):
            refs = [
                r
                for r in data["tiers"]
                if r["code"] == row["code"]
                and r["edition"] == "手册参考"
                and r["platform"] == row["platform"]
                and r["difficulty"] == row["difficulty"]
                and r["price"]["fen"] == row["price"]["fen"]
                and r["role"] == row["role"] == "主档"
            ]
            (ref,) = refs
            original = ref["terms"]
            if name == "打空100M":
                raw = original["双陪合计打空"]
                amount = int(raw[:-1]) * (10000 if raw.endswith("亿") else 1)
                check(
                    amount
                    == int(facts.get("双陪合计打空（万）", 0))
                    + 10000 * int(facts.get("打空额度（亿哈夫币）", 0)),
                    row["source"],
                )
            else:
                listed = next(
                    original[k]
                    for k in ("基础保底w", "套餐保底w", "保底w", "套餐权益", "血包保底")
                    if k in original
                )
                check(
                    listed.removeprefix("累计保底：").rstrip("w")
                    == facts.get("保底（万）", facts.get("基础保底（万）", facts.get("累计保底（万）"))),
                    row["source"],
                )
            if name == "你的护不行-枪械版":
                check(original["基础目标"] == facts["基础目标（把）"] + "把", row["source"])
            for field in (
                "套餐",
                "统计及赖子限制",
                "适用条件",
                "指定枪械",
                "保证撤离率",
                "补保底期间每炸一把",
            ):
                if field in facts or (field == "套餐" and "档位" in facts):
                    continue
                if field in ref["terms"]:
                    facts[field] = ref["terms"][field]
            row["reference"] = ref["source"]
        row["manual_rules"] = [
            k
            for k, r in data["rules"].items()
            if k.startswith(row["code"] + ":L") and in_scope(row, r["section"], r["scope"])
        ]
    if name == "金弹收集者":
        facts["弹种"] = "紫弹" if row["difficulty"] == SECRET else "金弹"
    if row.get("version"):
        listing = data["posters"][row["version"]]["name"]
        if listing.startswith("超额累计单 · "):
            facts["地图"] = listing.split(" · ")[1].removesuffix("版")
    if name == "物资银行护航单" and row["role"] == "加购":
        row["terms"]["适用范围"] += "，或调整前明确约定加仓的已购订单"
    if row["role"] in ("加购", "附加费用", "已含差价", "禁止向客户收取"):
        ref = row["code"] + ":component"
        rule(
            data,
            ref,
            "费用明细",
            "这项金额不能单独作为主单的结单条件。按已购项目核对实际发生的数量、资格和费用。",
            field="completion",
        )
        attach(row, ref, data)
    if row.get("version") and row["role"] == "主档" and name == "跑刀与部门任务":
        department = row["section"] == "部门等级代肝"
        row["aftersale"] = [k for k in row["aftersale"] if ("部门" in data["rules"][k]["text"]) == department]
        if department:
            row["delivery"] = [k for k in row["delivery"] if ":table" not in k]
            facts["交付"] = "按约定部门等级区间和实际升级点数核对，超出 1000w 的战损由代肝补足"
        else:
            facts["交付"] = "按所选跑刀档位、安全箱格数和目标物资核对，参考用时不作为保证时限"
    if row.get("version") and name in (
        "体验单",
        "嘉豪物资单",
        "熬鹰单",
        "你的护不行-枪械版",
        "血包兑保底",
        "打空100M",
    ):
        if not row["completion"] and row["role"] == "主档":
            row["completion"].append(row["delivery"][0])
        if row.get("reference"):
            for k in row["manual_rules"]:
                r = data["rules"][k]
                if r["section"].endswith(
                    (
                        "结单条件",
                        "逐人计入保底",
                        "结单与规则",
                        "清图方式：满足任一",
                        "炸单判定与追加",
                        "结算与活动",
                    )
                ) or ("撤离率" in r["text"] and name in ("熬鹰单", "打空100M")):
                    attach(row, k, data)
    if (
        row["edition"] == "兴安海报"
        and row["role"] == "主档"
        and name in ("常规陪玩-端游", "常规陪玩-手游")
        and row["unit"] == "人·小时"
    ):
        for r in data["tiers"]:
            if (
                r["code"] != row["code"]
                or r["edition"] != "手册参考"
                or r["unit"] != "人·小时"
                or r["difficulty"] != row["difficulty"]
            ):
                continue
            if (
                r["terms"].get("档位", r["option"]) == facts["档位"]
                and row["price"]["fen"] == r["price"]["fen"]
            ):
                row["reference"] = r["source"]
                facts.update({k: v for k, v in r["terms"].items() if k.startswith("双陪")})
        if row.get("reference"):
            for k in row["manual_rules"]:
                rule_text = data["rules"][k]
                if "包天" not in rule_text["text"] and any(
                    t in rule_text["section"] for t in ("补时与退款", "换人与存单", "时长与结单分别判断")
                ):
                    attach(row, k, data)
    if row["edition"] == "仅售后":
        row["completion"].append(row["delivery"][0])
    if row.get("version") and name in ("一命通关", "九九归一"):
        for k in row["manual_rules"]:
            r = data["rules"][k]
            if any(h in r["section"] for h in ("五关路线", "玩法与结单", "进阶版规则")) or (
                name == "九九归一" and "专属须知" in r["section"]
            ):
                attach(row, k, data)
    row["checks"] = checks(row, name)
    if row["edition"] == "兴安海报" and row["role"] == "主档":
        apply_tariff(row, name)
    if name in ("物资对赌单", "极星守望入侵玩法"):
        row["checks"].pop("listed_guarantee_w", None)
    if xa and name in data["standards"]:
        standard = data["standards"][name]
        for field in ("delivery", "completion", "aftersale"):
            key = f"{row['code']}:standard:{field}"
            rule(data, key, "本店执行标准", standard[field], field=field)
            row[field].insert(0, key)
        if row.get("version"):
            for k in row.get("manual_rules", []):
                if data["rules"][k]["section"].endswith("适用条件"):
                    attach(row, k, data)
    if not row["aftersale"] and row["edition"] == "仅售后":
        ref = row["code"] + ":after"
        rule(data, ref, "售后核对", "仅处理已购订单，保留成交时的更高保障。", field="aftersale")
        attach(row, ref, data)
    classify(row, item)
    if row.get("version"):
        check(
            data["posters"][row["version"]]["consult_only"]
            == (row["availability"] in ("活动封存", "待凭证")),
            row["version"],
        )
    for field in ("delivery", "completion", "aftersale"):
        check(row[field] and all(k in data["rules"] for k in row[field]), (name, field, row["source"]))
    check(set(row["policies"]) <= data["policies"].keys(), row["code"])
    row["platform_code"] = {PC: "PC", MOBILE: "MOBILE"}.get(row["platform"])
    row["security_level"] = {TOP: "TOP_SECRET", SECRET: "CONFIDENTIAL"}.get(row["difficulty"])
    signature = [row[k] for k in ("code", "edition", "source", "option", "price", "terms")]
    row["id"] = (
        row["code"] + "-" + hashlib.sha256(json.dumps(signature, sort_keys=True).encode()).hexdigest()[:16]
    )


def build(store):
    xa = store == "xingan"
    doc = export(store)
    vault = ROOT / (doc["brand"] + "玩法库")
    items = {i["name"]: i for i in doc["gameplays"] + doc["aftersale_only"]}
    data = {
        "store": store,
        "brand": doc["brand"],
        "review_required": True,
        "products": {},
        "tiers": [],
        "policies": {},
        "rules": {},
        "standards": {},
        "rules_version": doc["rules_version"],
        "unpriced": [],
        "posters": {},
    }
    policies(data, vault, doc, xa)
    entries = []
    if xa:
        entries = json.loads(
            subprocess.check_output(["node", str(ROOT / "scripts/read_h5.mjs")]), parse_float=Decimal
        )
    else:
        catalog = (vault / "20_产品与交付/服务目录.md").read_text()
        audit = {
            Path(s.split("](")[1].split(")")[0]).stem: cells(s)[2]
            for s in catalog.splitlines()
            if s.startswith("| [")
        }
    for name, item in items.items():
        data["products"][item["code"]] = item
        if not xa:
            item["audit"] = audit[name]
            restricted = any(term in item["audit"] for term in ("禁上", "待核"))
            check(restricted == (item["availability"] == "仅核原单"), name)
        manuals(data, vault, item, xa, any(e["manual"] == name for e in entries))
    for entry in entries:
        if entry["manual"]:
            code = items[entry["manual"]]["code"]
        else:
            code = "xingan-h5-" + hashlib.sha256((entry["game"] + entry["name"]).encode()).hexdigest()[:12]
            data["products"][code] = {
                "name": entry["name"],
                "code": code,
                "category": {
                    "群星赛季33代做": "任务单",
                    "男女搭配 干活好累": "陪玩单",
                    "劳模单": "陪玩单",
                }.get(entry["name"], "趣味单" if entry["game"] == "三角洲" else entry["game"]),
                "subtitle": clean(entry["summary"]),
                "game": DELTA if entry["game"] == "三角洲" else entry["game"],
                "poster_only": True,
                "is_active": False,
            }
        h5_prices(data, entry, code)
    versions = {
        (r["code"], r["platform"], r["difficulty"]) for r in data["tiers"] if r["edition"] == "兴安海报"
    }
    ids = set()
    for row in data["tiers"]:
        if (
            row["edition"] == "手册参考"
            and row["platform"]
            and row["difficulty"]
            and (row["code"], row["platform"], row["difficulty"]) not in versions
        ):
            row["review"].append("X24")
        enrich(data, row, data["products"][row["code"]], xa)
        check(row["id"] not in ids, row["source"])
        ids.add(row["id"])
    if xa:
        check(
            sorted(r["price_change"] for r in data["tiers"] if "price_change" in r)
            == [f"P{i:02}" for i in range(1, 9)],
            "兴安计价变更",
        )
    for code, product in data["products"].items():
        variants = [r for r in data["tiers"] if r["code"] == code]
        product["game"] = variants[0]["game"]
        if product.get("poster_only"):
            product["notice"] = product["game"] + "下单须知" if product["game"] != DELTA else "xingan-general"
        product["availability"] = (
            "按档核对"
            if any(r["availability"] in ("待门店配置", "人工报价") for r in variants)
            else "仅核原单"
        )
    return data


def checks(row, name):
    """只把价表明确的数值转成可比较的条件，不把追加、小时目标和单局门槛当整单基础。"""
    terms = row["terms"]
    result = {}
    for field in (
        "基础保底（w）",
        "基础保底",
        "基础保底w",
        "基础保底 w",
        "套餐保底w",
        "基础保底（万）",
        "累计保底（万）",
        "累计带出物资w",
        "保底（万）",
        "保底w",
        "保底",
        "物资保底",
    ):
        if value := terms.get(field):
            result["listed_guarantee_w"] = int(value.rstrip("wW"))
    if row["role"] != "主档":
        return result
    if "X21" in row["review"]:
        count = int(str(terms.get("枪械（把）", terms.get("不同枪械"))).rstrip("把"))
        result["badge_bonus_w"] = {12: 888, 15: 1288, 18: 2288}[count]
    if "X14" in row["review"]:
        result.update(
            {
                "08": {"cumulative_w": 2888, "same_round_safes": 3, "round_min_w": 988},
                "09": {"cumulative_w": 3888},
                "13": {"cumulative_w": 1088, "bonus_per_kill_w": {"vehicle": 100, "other": 50}},
            }[terms["编号"]]
        )
    if "X15" in row["review"] and "任务代肝" in row["section"]:
        result["loss_excess_above_w"] = 2000
    if row["code"].startswith("xingan-"):
        if name == "常规物资单":
            if row["platform"] == PC:
                result.update(
                    kills={"op": ">=", "value": 5},
                    single_round_w={"op": ">", "value": 600 if row["difficulty"] == TOP else 300},
                )
            elif row["difficulty"] == TOP:
                result.update(
                    kills={"op": ">=", "value": 3},
                    map_w={
                        m: {"op": ">" if m == "航天" else ">=", "value": 600}
                        for m in ("航天", "巴克什", "监狱")
                    },
                    double_down_percent=[0, 50, 100],
                )
        if name == "超级雇佣兵":
            result.update(
                balance_min_fen=50000 if row["difficulty"] == TOP else 30000,
                failure_credit_fen=1200 if row["difficulty"] == TOP else 800,
            )
        if name == "一命通关":
            result["failures_before_rollback"] = 3 if terms["套餐"] == "基础版" else 1
        if "X06" in row["review"]:
            limits = {"巴克什": 500, "航天": 600}
            if row["edition"] == "兴安海报":
                result["excess_only_above_w"] = limits[terms["地图"]]
            else:
                result["excess_only_above_w_by_map"] = limits
        if "X02" in row["review"]:
            result.update(black_hole_counts_extraction=False, black_hole_counts_loot=False)
        if "X23" in row["review"]:
            result.update(ammo_credit_w=600, ammo_credit_count=50, non_overlapping_evacuation_pairs=True)
        if "X08" in row["review"] and terms.get("项目") == "样本搜寻客":
            result.update(detectors=4 if row["difficulty"] == TOP else 6, safe_box_counts=True)
    elif name == "黑洞遨游":
        result.update(black_hole_counts_extraction=False, black_hole_counts_loot=True)
    if name == "金弹收集者":
        value = terms.get("累计缴获", terms.get("金弹（发）", terms.get("子弹（发）", terms.get("玩法保底"))))
        result["ammo_count"] = int(re.match(r"\d+", value)[0])
    if name == "九九归一" and row["code"].startswith("xingan-"):
        result.update(selected_types=1, same_item_count=9, successful_extraction=True)
        result["minimum_w_by_map"] = {"巴克什": 600, "监狱": 600, "航天": 800}
        result["wildcards"] = {"困难版": "排除千万撤离", "狂暴版": "不可抵扣"}.get(
            terms["套餐"], "按本单赖子清单"
        )
    if name == "跑刀与部门任务" and "目标（万）" in terms:
        result["target_w"] = int(terms["目标（万）"])
    if name == "你的护不行-枪械版" and row["code"].startswith("xingan-"):
        result["gun_value_excluding_ammo_w"] = {"op": ">", "value": 70 if row["difficulty"] == TOP else 50}
    if name == "一命通关":
        result["stages"] = 5 if row["code"].startswith("xingan-") else 6
    if "单局撤离须超过（万）" in terms:
        result["single_round_w"] = {"op": ">", "value": int(terms["单局撤离须超过（万）"])}
    if name == "单局物资护航单" and "单局目标" in terms:
        result["single_round_w"] = {"op": ">=", "value": int(terms["单局目标"].rstrip("w"))}
    if name == "限时清图单":
        result.update(
            kills={"op": ">=", "value": 4},
            single_round_w={"op": ">=", "value": 600 if row["difficulty"] == TOP else 300},
        )
    if name == "一命通关" and result["stages"] == 6:
        result["retry"] = "保留已通过关卡，在当前关重试"
    if name == "打空100M" and row["code"].startswith("xingan-"):
        result.update(evacuation_percent=35 if row["difficulty"] == TOP else 50)
    if name == "常规陪玩-端游" and row["unit"] == "人·小时" and terms.get("双陪物资保底（w）", "—") != "—":
        result["double_goal_logic"] = "物资或人头达到一项，同时满足有效时长"
    if name == "物资对赌单" and "单局撤离要求" in terms:
        limit = re.search(r">(\d+)w", terms["单局撤离要求"])
        if limit:
            result["single_round_w"] = {"op": ">", "value": int(limit[1])}
    if name == "黄金矿工-常规版":
        result.update(red_w_per_cell=40 if row["difficulty"] == SECRET else 100, gold_w_per_cell=10)
    if name == "常规陪玩-端游" and row["unit"] == "人·小时":
        rank = terms.get("档位", row["option"])
        if rank in ("大师", "王者", "传奇", "荣耀"):
            result["double_round_kills"] = dict(zip(("大师", "王者", "传奇", "荣耀"), range(2, 6)))[rank]
    if name == "物资银行护航单" and "最多对局数" in terms:
        total = int(terms["选择继续后的总物资目标"].rstrip("w"))
        check(total == result["listed_guarantee_w"] + int(terms["超局免费追加"].rstrip("w")), row["source"])
        result.update(round_limit=int(terms["最多对局数"].rstrip("局")), continued_total_w=total)
    for field in (
        "人头目标（人/小时）",
        "两人合计目标（人/小时）",
        "物资目标（w/小时）",
        "两人合计目标（w/小时）",
    ):
        if field in terms:
            result["hourly_kills" if "人/小时" in field else "hourly_w"] = int(terms[field])
    return result


def csv_rows(data):
    yield (
        "门店",
        "来源版本",
        "游戏",
        "玩法",
        "海报名",
        "游戏端",
        "难度",
        "分组",
        "计价项目",
        "费用性质",
        "报价类型",
        "元",
        "起价或下限元",
        "上限元",
        "单位",
        "原表钻数",
        "交付条件与目标",
        "如何交付",
        "结单标准",
        "售后与异常",
        "结单依据",
        "售后依据",
        "手册专属售后参考（须核版本）",
        "适用须知",
        "执行编号",
        "受理范围",
        "待补凭证",
        "附加权益凭证",
        "封存或旧单依据",
        "计价变更",
        "来源定位",
        "档位标识",
    )

    def yuan(p):
        return str(Decimal(p) / 100) if p is not None else ""

    for row in sorted(
        data["tiers"],
        key=lambda r: (
            ("声浪价表", "兴安海报", "仅手册", "手册参考", "仅售后").index(r["edition"]),
            data["products"][r["code"]]["name"],
        ),
    ):
        p = row["price"]
        name = data["products"][row["code"]]["name"]
        listing = data["posters"].get(row.get("version"), {}).get("name", "")
        terms = "，".join(f"{k}={v if v is not None else '待确认'}" for k, v in row["terms"].items())

        def detail(field, row=row):
            return "\n".join(dict.fromkeys(data["rules"][k]["text"] for k in row[field]))

        yield (
            data["brand"],
            row["edition"],
            row["game"],
            name,
            listing,
            row["platform"],
            row["difficulty"],
            row["section"],
            row["option"],
            row["role"],
            p["type"],
            yuan(p["fen"]),
            yuan(p.get("min_fen")),
            yuan(p.get("max_fen")),
            row["unit"],
            p.get("diamonds"),
            terms,
            detail("delivery"),
            detail("completion"),
            detail("aftersale"),
            row.get("completion_basis", ""),
            row.get("aftersale_basis", ""),
            "\n".join(
                dict.fromkeys(
                    data["rules"][k]["text"]
                    for k in row.get("manual_rules", [])
                    if data["rules"][k]["field"] == "aftersale" and k not in row["aftersale"]
                )
            ),
            "、".join(row["policies"]),
            "、".join(row["decision_ids"]),
            row["availability"],
            "、".join(row["review"]),
            "、".join(row["conditional_evidence"]),
            "、".join(row["archive_ids"]),
            row.get("price_change", ""),
            row["source"],
            row["id"],
        )


def write(data, out):
    out.mkdir(parents=True, exist_ok=False)
    (out / "tiers.json").write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    with (out / "tiers.csv").open("x", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        for values in csv_rows(data):
            writer.writerow(
                [
                    "'" + v if isinstance(v, str) and v.lstrip().startswith(("=", "+", "-", "@")) else v
                    for v in values
                ]
            )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("store", choices=STORES)
    parser.add_argument("output", type=Path, help="仓库外的新目录，已存在则停止")
    args = parser.parse_args()
    check(not args.output.resolve().is_relative_to(ROOT), args.output)
    write(build(args.store), args.output)
