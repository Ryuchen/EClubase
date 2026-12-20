"""生成历史同行原件检索表。每列为原文关键词首次出现的行号，空白不表示该店没有规定。"""

import csv
import re
import sys

from export_knowledge import ROOT, check

ARCHIVE = ROOT / "俱乐部玩法共享基础库/60_行业研究/东东40家"
TOPICS = {
    "下单与预约": "下单|点单|预约|派单|爽约|迟到",
    "付费与续单": "支付|转账|转帐|付款|续费|续单|刷礼物",
    "计时与存单": "计时|停表|暂停|存单|有效时长",
    "会员与活动": "会员|预存|累充|累消|优惠券|赠送|VIP",
    "换人与转单": "换人|换组|换队|换陪玩|换打手|转单|改派",
    "目标与结单": "保底|达标|结单|任务完成|交付",
    "房卡与装备": "房卡|过点卡|包卡|漏卡|理包|战备|代带",
    "异常与战损": "掉线|断线|维护|闪退|外挂|作弊|炸单|战损|双倒",
    "服务与取证": "录屏|录像|取证|截图|录音|骚扰|辱骂|脏话",
    "售后与退款": "退款|退单|赔付|补偿|售后|免单|客诉|投诉",
}


def index():
    for p in sorted(ARCHIVE.glob("[0-4][0-9]_*.md")):
        if p.name.startswith("00_"):
            continue
        text = p.read_text()
        rank, club = p.stem.split("_", 1)
        check('status: "research-reference"' in text and f"club_rank: {int(rank)}\n" in text, p)
        date = re.search(r'^collected: "([0-9-]+)"$', text, re.MULTILINE)[1]
        section = ""
        record = None
        for i, line in enumerate(text.splitlines(), 1):
            if line.startswith(("## ", "### ")):
                if record:
                    yield record
                    record = None
                if line.startswith("## "):
                    section = line[3:]
                    continue
                check(re.search(r"原件\d+$", line), (p, i))
                record = {
                    "店号": rank,
                    "俱乐部": club,
                    "采集日期": date,
                    "分组": section,
                    "原件标题": line[4:],
                    "起始行": i,
                    "仓库路径": str(p.relative_to(ROOT)),
                }
            if record and not line.startswith(("!", "<", ">", "[[")):
                for topic, pattern in TOPICS.items():
                    if topic not in record and re.search(pattern, line, re.IGNORECASE):
                        record[topic] = i
        if record:
            yield record


if __name__ == "__main__":
    columns = ["店号", "俱乐部", "采集日期", "分组", "原件标题", "起始行", "仓库路径", *TOPICS]
    sys.stdout.write("\ufeff")
    writer = csv.DictWriter(sys.stdout, fieldnames=columns)
    writer.writeheader()
    for row in index():
        for key, value in row.items():
            if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")):
                row[key] = "'" + value
        writer.writerow(row)
