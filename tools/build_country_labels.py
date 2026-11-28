"""从 world-countries 数据集生成地图中文国名标注。

用法: python tools/build_country_labels.py
输出: assets/country-labels.json  [{name, lat, lng, area}]
"""
import json
import os
import urllib.request

URL = "https://cdn.jsdelivr.net/npm/world-countries@5.0.0/countries.json"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "country-labels.json")


def main():
    data = json.load(urllib.request.urlopen(urllib.request.Request(
        URL, headers={"User-Agent": "MapGuessr-course/1.0"}), timeout=60))
    labels = []
    for c in data:
        latlng = c.get("latlng") or []
        if len(latlng) != 2:
            continue
        zho = (c.get("translations") or {}).get("zho") or {}
        name = zho.get("common") or c["name"]["common"]
        labels.append({
            "name": name,
            "nameEn": c["name"]["common"],
            "lat": round(float(latlng[0]), 3),
            "lng": round(float(latlng[1]), 3),
            "area": int(c.get("area") or 0),
        })
    labels.sort(key=lambda x: -x["area"])
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(labels, f, ensure_ascii=False, separators=(",", ":"))
    print(f"written {OUT} ({len(labels)} countries, {os.path.getsize(OUT)//1024} KB)")


if __name__ == "__main__":
    main()
