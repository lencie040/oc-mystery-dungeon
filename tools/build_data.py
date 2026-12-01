#!/usr/bin/env python3
"""スプレッドシートと oc_zukan のイラスト一覧から js/data.js を生成する。
使い方: python3 tools/build_data.py   (要: curl, gh は任意)"""
import csv, io, json, subprocess, urllib.request, os, re
SHEET = "1v2nMhZftw4EIEVcpOMluSK8nlz62roy7OMkh23AyvE4"
def sheet(gid):
    url = f"https://docs.google.com/spreadsheets/d/{SHEET}/export?format=csv&gid={gid}"
    return list(csv.reader(io.StringIO(urllib.request.urlopen(url).read().decode("utf-8"))))
COLORS = {"白":"#f4f4f4","水":"#5ec8f0","橙":"#f39a3d","薄水":"#a9e3f7","黄":"#f5d83b","黒":"#333333","灰":"#9a9a9a",
 "緑":"#3cae5a","黄緑":"#9ad44a","薄桃":"#f7c3d6","紫":"#8b5cc7","薄橙":"#f8c79a","薄黄":"#f9eba0","赤":"#e04545",
 "桃":"#ef7fae","薄紫":"#c6a8e8","薄赤":"#f19a9a","虹":"rainbow","薄青":"#9fb8f0","濃緑":"#1f6e3a","青":"#3d6be0",
 "青緑":"#2fa59a","茶":"#8a5a33","薄黄緑":"#cfeaa0","濃茶":"#5a3a1f","濃黄":"#d6a800","薄茶":"#c49a6c"}
def num(v):
    try: return int(float(v))
    except: return None
chars = sheet(0)
try:
    ill = subprocess.run(["gh","api","repos/lencie040/oc_zukan/contents/illust","--jq",".[].name"],capture_output=True,text=True).stdout.split()
except Exception:
    ill = []
ill = set(ill)
out = []
for x in chars[1:]:
    no = x[2]
    if not x[0] or "[" in no: continue
    st = [num(v) for v in x[17:23]]
    if any(v is None for v in st) or not x[29]: continue
    img = no + ".png" if no + ".png" in ill else (no + ".svg" if no + ".svg" in ill else "")
    out.append({"id": no, "name": x[0], "kana": x[4], "kanji": x[16] or x[0][0],
        "types": [t for t in re.split("[／/]", x[29]) if t],
        "st": st, "col": [COLORS.get(c, "") for c in x[13:16] if c],
        "group": x[34] if x[34] != "-" else "", "faction": x[35], "world": x[8],
        "ex": [m for m in x[40:43] if m], "img": img,
        "ab": [x[36].strip(), x[37].strip(), x[38].strip()], "abUnlock": x[39].strip()})
moves = sheet(1603752564)
mv = []
for x in moves[1:]:
    if not x[0]: continue
    mv.append({"name": x[0], "type": re.split("[／/]", x[1])[0], "cat": x[2], "contact": x[3] == "YES",
        "pow": x[4], "acc": x[5], "pp": x[6], "range": x[7], "prio": x[8],
        "cond": [c for c in x[9:12] if c], "eff": x[12], "desc": x[13], "ex": x[14] == "YES"})
tc = sheet(1535860723)
types = tc[0][1:]
chart = {row[0]: {types[i]: float(v) for i, v in enumerate(row[1:]) if v and float(v) != 1} for row in tc[1:] if row[0]}
p = os.path.join(os.path.dirname(__file__), "..", "js", "data.js")
with open(p, "w") as f:
    f.write("// 自動生成: tools/build_data.py\n")
    f.write("const TYPES=" + json.dumps(types, ensure_ascii=False) + ";\n")
    f.write("const TYPE_CHART=" + json.dumps(chart, ensure_ascii=False) + ";\n")
    f.write("const CHAR_DATA=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
    f.write("const SHEET_MOVES=" + json.dumps(mv, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(len(out), "chars,", len(mv), "moves,", sum(1 for c in out if c["img"]), "with images")
