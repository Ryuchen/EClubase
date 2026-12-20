import re
import unittest
from unittest.mock import patch

import export_replies as replies
from export_knowledge import read as original_read
from index_research import ARCHIVE, index


class SupportTest(unittest.TestCase):
    def test_reply_boundaries(self):
        answers = {}
        for store, count in (("xingan", 50), ("shenglang", 35)):
            data = replies.export_replies(store)
            self.assertTrue(data["review_required"])
            self.assertEqual(len(data["replies"]), count)
            for row in data["replies"]:
                self.assertEqual(set(row), {"code", "topic", "question", "answer", "is_active", "source"})
                self.assertFalse(row["is_active"])
                self.assertTrue(row["source"]["path"].startswith("10_客户服务/"))
                self.assertNotIn(row["code"], answers)
                answers[row["code"]] = row["answer"]
        self.assertIn("至少要有一位", answers["xingan-xa07"])
        self.assertIn("各自全程录屏", answers["shenglang-sl23"])
        self.assertIn("连续 4 局", answers["xingan-xa18"])
        self.assertIn("中途连续 6 局", answers["shenglang-sl17"])

    def test_reject_foreign_or_internal_source(self):
        vault = replies.ROOT / "兴安电竞玩法库"
        meta, body, sha = replies.read(vault / "40_点单与客服/标准回复.md", vault)
        for dest in ("../../声浪电竞玩法库/10_客户服务/通用售后规则.md", "../00_工作台/店铺规范.md"):
            changed = re.sub(r"<\.\./10_客户服务/[^#]+#", "<" + dest + "#", body, count=1)

            def read_override(path, root, changed=changed):
                return (meta, changed, sha) if root == vault else original_read(path, root)

            with (
                patch.object(replies, "read", read_override),
                self.assertRaisesRegex(ValueError, "核对门店.*md$"),
            ):
                replies.export_replies("xingan")

    def test_archive_and_citations(self):
        rows = list(index())
        ranks = {f"{i:02}" for i in range(1, 41)}
        self.assertEqual(len(rows), 2097)
        self.assertEqual({r["店号"] for r in rows}, ranks)
        self.assertEqual(sum(r["分组"] == "下单须知与售后" for r in rows), 557)
        page = (ARCHIVE.parent / "东东40家规范对照.md").read_text()
        examples = re.findall(
            r"^\| \[(\d\d) [^]]+\]\(<东东40家/([^#]+)#([^>]+)>\).* (原件\d+)，第 (\d+) 行 \|$",
            page,
            re.MULTILINE,
        )
        self.assertCountEqual([case[0] for case in examples], ranks)
        for rank, filename, anchor, article, number in examples:
            self.assertTrue(filename.startswith(rank + "_"))
            lines = (ARCHIVE / filename).read_text().splitlines()
            self.assertTrue(lines[int(number) - 1].strip())
            title = next(line[4:] for line in reversed(lines[: int(number)]) if line.startswith("### "))
            self.assertTrue(title.endswith(article), title)
            self.assertEqual(re.sub(r"[^\w\s-]", "", title.lower()).replace(" ", "-"), anchor)
