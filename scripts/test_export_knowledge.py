"""在仓库根目录运行 python3 -B -m unittest discover -s scripts。"""

import unittest
from unittest.mock import patch

import export_knowledge as kb


class KnowledgeTest(unittest.TestCase):
    def test_store_boundaries(self):
        codes = set()
        for store, route in (("xingan", "五关"), ("shenglang", "六关")):
            data = kb.export(store)
            notices = {n["code"] for n in data["notices"]}
            for item in data["notices"] + data["gameplays"] + data["aftersale_only"]:
                self.assertFalse(item["is_active"])
                self.assertNotIn(item["code"], codes)
                self.assertTrue(item["code"].startswith(store + "-"))
                codes.add(item["code"])
            games = {g["name"]: g for g in data["gameplays"]}
            self.assertIn(route, games["一命通关"]["subtitle"])
            self.assertNotIn("黄金矿工-钓鱼版", games)
            for game in games.values():
                self.assertIn(game["notice"], notices)
                self.assertEqual(game["source_status"], "current")
            if store == "xingan":
                self.assertIn("同款 9 个", games["九九归一"]["subtitle"])
                self.assertEqual([g["name"] for g in data["aftersale_only"]], ["黄金矿工-钓鱼版"])

    def test_reject_foreign_or_internal_source(self):
        read = kb.read
        for field, value in (("brand", "兴安电竞"), ("visibility", "internal"), ("status", "draft")):

            def changed(path, vault, key=field, replacement=value):
                meta, body, digest = read(path, vault)
                if path.name == "一命通关.md":
                    meta[key] = replacement
                return meta, body, digest

            with (
                self.subTest(field=field),
                patch.object(kb, "read", changed),
                self.assertRaises(ValueError),
            ):
                kb.export("shenglang")
