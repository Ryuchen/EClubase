import csv
import json
import re
import tempfile
import unittest
from collections import Counter
from pathlib import Path

from export_tiers import NEW, OLD, ROOT, build, money, sl_prices, write


def select(data, name, **filters):
    return [
        r
        for r in data["tiers"]
        if data["products"][r["code"]]["name"] == name and all(r[k] == v for k, v in filters.items())
    ]


class TierTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.xa = build("xingan")
        cls.sl = build("shenglang")

    def test_inventory_and_references(self):
        reviews = (ROOT / "俱乐部玩法中枢库/10_知识治理/逐档执行记录.md").read_text()
        codes = set()
        for d, total, products in ((self.xa, 1808, 83), (self.sl, 658, 45)):
            self.assertEqual(len(d["tiers"]), total)
            self.assertEqual(len(d["products"]), products)
            self.assertEqual(set(d["products"]), {r["code"] for r in d["tiers"]})
            self.assertEqual(total, len({r["id"] for r in d["tiers"]}))
            for r in d["tiers"]:
                self.assertFalse(r["is_active"])
                self.assertTrue(r["code"].startswith(d["store"] + "-"))
                codes.update(r["decision_ids"])
                if r["game"] != "三角洲行动":
                    self.assertEqual(r["policies"], [r["game"] + "下单须知", "英雄联盟与瓦罗兰特售后"])
                else:
                    self.assertTrue(r["policies"])
                for field in ("delivery", "completion", "aftersale"):
                    self.assertTrue(r[field])
                    for k in r[field]:
                        rule = d["rules"][k]
                        self.assertTrue(k.startswith(r["code"] + ":"))
                        if d is self.sl and rule["scope"] in (NEW, OLD):
                            self.assertEqual(
                                rule["scope"] == NEW, (r["platform"], r["difficulty"]) == ("端游", "绝密")
                            )
                if "version" in r:
                    self.assertIn(r["version"], d["posters"])
                else:
                    path, line = r["source"].rsplit("#L", 1)
                    self.assertTrue((ROOT / path).read_text().splitlines()[int(line) - 1].strip())
        self.assertEqual(codes, set(re.findall(r"^\| ([SX]\d{2}) \|", reviews, re.MULTILINE)))

    def test_separate_prices_and_archives(self):
        self.assertEqual(len(self.xa["posters"]), 145)
        h5 = [r for r in self.xa["tiers"] if r["edition"] == "兴安海报"]
        self.assertEqual(
            Counter(r["price"]["type"] for r in h5 if r["role"] == "主档"),
            {"定价": 909, "起价": 10, "区间": 10, "咨询": 1},
        )
        self.assertEqual(sum("X24" in r["archive_ids"] for r in self.xa["tiers"]), 52)
        self.assertEqual({r["edition"] for r in select(self.xa, "黄金矿工-钓鱼版")}, {"仅售后"})
        self.assertEqual(
            [r["price"]["fen"] for r in select(self.xa, "撬开BOSS的保险柜", edition="兴安海报")],
            [78800, 168800],
        )
        self.assertEqual(
            [r["price"]["fen"] for r in select(self.xa, "撬开BOSS的保险柜", edition="手册参考")],
            [68800, 128800],
        )
        self.assertEqual(len(self.sl["unpriced"]), 73)
        self.assertEqual(
            Counter(r["role"] for r in self.sl["tiers"]), {"主档": 647, "已含差价": 10, "加购": 1}
        )
        for r in self.sl["tiers"]:
            self.assertEqual(r["price"]["fen"], r["price"]["diamonds"] * 10)

    def test_conditions_and_conflict(self):
        for d, stages in ((self.xa, 5), (self.sl, 6)):
            self.assertEqual({r["checks"]["stages"] for r in select(d, "一命通关")}, {stages})
        for r in select(self.xa, "九九归一"):
            self.assertEqual((r["checks"]["selected_types"], r["checks"]["same_item_count"]), (1, 9))
        for r in select(self.xa, "黄金矿工-常规版", edition="手册参考"):
            self.assertEqual(r["checks"]["red_w_per_cell"], 40 if r["difficulty"] == "机密" else 100)
            self.assertNotEqual(r["difficulty"], "绝密")
        for p, d, limit in (("端游", "绝密", None), ("端游", "机密", 800), ("手游", "绝密", 1000)):
            row = select(self.sl, "单局物资护航单", platform=p, difficulty=d)[0]
            self.assertEqual(row["price"]["fen"], 28800)
            self.assertEqual(
                row["checks"].get("single_round_w"), {"op": ">=", "value": limit} if limit else None
            )
        (row,) = select(self.sl, "听令开火")
        self.assertIn("S01", row["decision_ids"])
        self.assertEqual(row["review"], ["S03"])
        self.assertEqual(row["checks"]["listed_guarantee_w"], 1388)
        self.assertEqual(row["price"]["fen"], 44800)
        for field in ("delivery", "completion", "aftersale"):
            for k in row[field]:
                self.assertNotRegex(self.sl["rules"][k]["text"], "1488")

    def test_no_rounding_or_overwrite(self):
        self.assertEqual(money("48.8元")["fen"], 4880)
        self.assertIsNone(money("50–90")["fen"])
        for bad in ("1.005", "8/10", "90–50", "-1"):
            with self.assertRaises(ValueError):
                money(bad)
        with self.assertRaises(ValueError):
            list(sl_prices("测试", ["元", "钻"], ["20", "201"], []))
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "draft"
            write(self.sl, out)
            with self.assertRaises(FileExistsError):
                write(self.sl, out)
            self.assertEqual(json.loads((out / "tiers.json").read_text()), self.sl)
            with (out / "tiers.csv").open(encoding="utf-8-sig", newline="") as f:
                self.assertEqual(len(list(csv.DictReader(f))), len(self.sl["tiers"]))
