import csv
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from export_replies import export_replies
from export_review import evidence_rows
from export_store import bundle, knowledge
from export_tiers import build


class StoreTest(unittest.TestCase):
    def test_store_files(self):
        for store, count, replies, ready, held, proofs in (
            ("xingan", 1808, 50, 862, 90, 90),
            ("shenglang", 658, 35, 299, 300, 300),
        ):
            with self.subTest(store=store), tempfile.TemporaryDirectory() as tmp:
                out = Path(tmp) / store
                bundle(store, out)

                def load_file(name, out=out, store=store):
                    payload = json.loads((out / f"{name}.json").read_text(encoding="utf-8"))
                    self.assertEqual(payload["store"], store)
                    return payload

                kb = load_file("knowledge")
                pilot = load_file("pilot")
                raw = load_file("tiers")
                load_file("summary")
                self.assertNotIn("声浪" if store == "xingan" else "兴安", json.dumps(kb, ensure_ascii=False))
                self.assertEqual(len(kb["replies"]), replies)
                rows = {r["id"]: r for r in kb["tiers"]}
                self.assertEqual(len(rows), count)
                self.assertEqual(set(rows), {r["id"] for r in raw["tiers"]})
                for row in rows.values():
                    self.assertFalse(row["is_active"])
                    for field in ("delivery", "completion", "aftersale"):
                        self.assertTrue(row[field])
                    self.assertTrue(set(row["policies"]) <= kb["policies"].keys())
                    if row["role"] in ("禁止向客户收取", "已含差价"):
                        self.assertIsNone(row["price"])
                with (out / "evidence.csv").open(encoding="utf-8-sig", newline="") as f:
                    evidence = list(csv.DictReader(f))
                self.assertEqual(len(evidence), proofs)
                self.assertEqual(
                    {e["档位标识"] for e in evidence if e["限制范围"] == "档位"},
                    {k for k, r in rows.items() if r["availability"] == "待凭证"},
                )
                self.assertEqual(sum(bool(r["review"]) for r in rows.values()), held)
                listed = {r["tier_id"] for r in pilot["service_items"]}
                self.assertEqual(len(listed), ready)
                excluded = {r["tier_id"] for r in pilot["excluded"]}
                self.assertFalse(listed & excluded)
                self.assertEqual(listed | excluded, rows.keys())
                self.assertEqual(ready + len(pilot["excluded"]), count)
                self.assertTrue(all(not r["is_active"] for r in pilot["gameplays"]))
                self.assertTrue(all(not r["fields"]["is_active"] for r in pilot["club_content"]))
                for item in pilot["service_items"]:
                    r = rows[item["tier_id"]]
                    self.assertEqual(r["availability"], "待门店配置")
                    self.assertEqual(item["fields"]["price"], r["price"]["fen"])
                    self.assertEqual(item["fields"]["price"] % 100, 0)
                    self.assertFalse(item["fields"]["is_active"])
                    self.assertNotIn("分账", item["fields"]["rules"])
                if store == "xingan":
                    self.assertFalse(any("10 店币" in r["reason"] for r in pilot["excluded"]))
                    self.assertEqual({e["编号"] for e in evidence}, {"X01", "X12", "X13"})
                    self.assertEqual(len({e["玩法"] for e in evidence if e["编号"] == "X12"}), 9)
                    for file, count_ids, field in [
                        ("archive", 225, "archive_ids"),
                        ("benefits", 6, "conditional_evidence"),
                    ]:
                        with (out / f"{file}.csv").open(encoding="utf-8-sig", newline="") as csvfile:
                            records = list(csv.DictReader(csvfile))
                        self.assertEqual(len(records), count_ids)
                        self.assertEqual(
                            {(e["档位标识"], e["编号"]) for e in records},
                            {(k, v) for k, r in rows.items() for v in r[field]},
                        )
                    self.assertEqual(sum(r["availability"] == "活动封存" for r in rows.values()), 63)
                    self.assertEqual(sum(r["availability"] == "历史核对" for r in rows.values()), 108)
                    self.assertFalse(
                        any(r["archive_ids"] or r["review"] for k, r in rows.items() if k in listed)
                    )
                    self.assertFalse(raw["posters"]["142258116392649216"]["files"])
                    self.assertEqual(sum(p["consult_only"] for p in raw["posters"].values()), 8)
                    self.assertEqual(sum("xingan-r2-" in str(p["files"]) for p in raw["posters"].values()), 3)
                    changes = {r["price_change"]: r for r in pilot["service_items"] if r["price_change"]}
                    self.assertEqual(sorted(changes), [f"P{i:02}" for i in range(1, 9)])
                    for key, amount, unit in zip(
                        sorted(changes),
                        [7, 9, 49, 59, 89, 3, 5, 7],
                        ["2分"] * 2 + ["单"] * 3 + ["2点"] * 3,
                        strict=True,
                    ):
                        change = changes[key]
                        fields = change["fields"]
                        self.assertEqual((fields["price"], fields["price_unit"]), (amount * 100, unit))
                        if unit == "单":
                            self.assertEqual(change["checks"]["prepaid_companion_minutes"], 30)
                            self.assertTrue(change["checks"]["ticket_only"])
                        else:
                            checks = change["checks"]
                            self.assertTrue(checks["manual_if_odd"] and checks["split_by_band"])
                            self.assertEqual(
                                checks["fen_per_unit"] * checks["units_per_price"], fields["price"]
                            )
                            self.assertIn("人工核价", fields["rules"])
                            if unit == "2点":
                                self.assertIn("实际升级点数", change["variant"][2]["交付"])
                    self.assertEqual(101 * changes["P01"]["checks"]["fen_per_unit"], 35350)
                    self.assertEqual(
                        3 * changes["P06"]["checks"]["fen_per_unit"]
                        + 5 * changes["P07"]["checks"]["fen_per_unit"],
                        1700,
                    )
                    self.assertTrue(any(rows[k]["conditional_evidence"] == ["X21"] for k in listed))
                    (diamond,) = [
                        r
                        for r in rows.values()
                        if "外服" in r["name"] and r["terms"].get("段位") == "钻2 → 钻1"
                    ]
                    self.assertEqual(diamond["price"]["fen"], 40000)
                    self.assertIn(diamond["id"], listed)
                    for r in rows.values():
                        if r["name"] == "金弹收集者" and r["difficulty"] == "绝密":
                            self.assertNotIn("188 元 288 发", str(r))
                        if "X02" in r["decision_ids"]:
                            self.assertFalse(r["checks"]["black_hole_counts_loot"])
                        if "X13" in r["decision_ids"] and r["platform"] == "端游":
                            self.assertIn("X13", r["review"])
                            self.assertEqual(r["checks"]["kills"], {"op": ">=", "value": 5})
                else:
                    self.assertEqual(len({r["玩法"] for r in evidence}), 31)
                    self.assertEqual({r["编号"] for r in evidence}, {"S02", "S03"})
                    self.assertFalse((out / "archive.csv").exists())
                    for r in rows.values():
                        if r["review"]:
                            self.assertEqual(r["channel_status"]["领航自营"], "待独立审核")
                            self.assertIn(r["channel_status"]["东东"], ("待整改审核", "待渠道回执"))
                    (heard,) = [r for r in rows.values() if r["name"] == "听令开火"]
                    self.assertEqual(heard["review"], ["S03"])
                    for item in raw["products"].values():
                        if item["availability"] == "仅核原单":
                            self.assertTrue(item["subtitle"].startswith("暂不接新单"))
                    self.assertEqual(heard["checks"]["listed_guarantee_w"], 1388)
                with self.assertRaises(FileExistsError):
                    bundle(store, out)

    def test_wrong_store_and_private_register(self):
        data = build("xingan")
        with self.assertRaises(ValueError):
            knowledge(data, export_replies("shenglang"))
        for visibility in ("public", "internal"):
            empty = ({"status": "current", "visibility": visibility}, "", None)
            with patch("export_review.read", return_value=empty), self.assertRaises(ValueError):
                list(evidence_rows(data))
