"""下载真实 360° 全景（Poly Haven，CC0）并生成 data/locations.json。

用法:  python tools/fetch_panoramas.py
输出:  assets/panoramas/<slug>/n1.jpg ... (4096 x 2048, 2:1 equirectangular)
       data/locations.json

素材来源: https://polyhaven.com/hdris  (CC0，可自由使用，含中国实景)
每个资产是一个真实拍摄机位；同一地点的多个机位由 GPS 坐标换算相对方位，
方向键按朝向跳到最近的相邻机位。已下载的 jpg 会跳过，改配置后重跑只会更新 JSON。
"""

import io
import json
import math
import os
import time
import urllib.request

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "assets", "panoramas")
DATA_PATH = os.path.join(ROOT, "data", "locations.json")
SIZE = (4096, 2048)
UA = {"User-Agent": "MapGuessr-student-project/1.0 (contact: course work)"}

# 每个地点: slug / 名称 / 地区 / 简介 / 机位资产列表 / 热点
LOCATIONS = [
    {
        "slug": "shanghai",
        "name": "外滩夜景",
        "region": "上海 · 中国",
        "intro": "黄浦江边的万国建筑群与陆家嘴天际线隔江相望。",
        "assets": ["shanghai_bund"],
        "culture": {
            "title": "外滩与陆家嘴", "yaw": 31, "pitch": 8,
            "content": "外滩一侧是 20 世纪初建成的古典银行与洋行大楼，对岸陆家嘴则是 1990 年代后崛起的摩天楼群。一条黄浦江，把上海的两个时代装进了同一个画面。",
        },
        "npc": {
            "name": "夜班摄影师 阿哲", "role": "常年在外滩拍城市夜景", "yaw": -15, "pitch": -3,
            "dialogue": [
                "三件套灯最亮的时候是晚上七点到十点，之后会慢慢暗下来。",
                "想拍倒影就等江面没船的时候，风一停，整条江都是镜子。",
                "别只盯着对岸，回头看一眼老建筑的穹顶，那才是外滩的底子。",
            ],
        },
    },
    {
        "slug": "summerpalace",
        "name": "颐和园谐趣园",
        "region": "北京 · 中国",
        "intro": "万寿山东麓的园中之园，仿无锡寄畅园而建。",
        "assets": ["xiequ_yuan"],
        "culture": {
            "title": "谐趣园", "yaw": -10, "pitch": 2,
            "content": "谐趣园建于乾隆年间，仿江南无锡寄畅园：一池碧水、曲廊环绕、亭台临水。慈禧重修后改名谐趣园，取“外物寂静，中心谐和”之意，是颐和园里最有江南味道的一处。",
        },
        "npc": {
            "name": "园林讲解员 王姐", "role": "在颐和园讲了二十年园林", "yaw": 126, "pitch": 0,
            "dialogue": [
                "你看这廊子，顺着水走，一步一景，这就是江南园林的手法。",
                "乾隆下江南时看中寄畅园，回来就命人在万寿山脚下照样造了一座。",
                "早上旅行团还没到的时候最清静，能听见水声和鸟叫。",
            ],
        },
    },
    {
        "slug": "zhengyangmen",
        "name": "正阳门",
        "region": "北京 · 中国",
        "intro": "老北京内城正南门，城楼与箭楼隔街相望。",
        "assets": ["zhengyang_gate"],
        "culture": {
            "title": "正阳门与前门", "yaw": 105, "pitch": 14,
            "content": "正阳门俗称前门，是明清北京内城的正南门，皇帝祭天、亲耕都要从这里出入。现存的城楼与箭楼之间原本是瓮城，拆除后形成今天的前门大街北口。",
        },
        "npc": {
            "name": "胡同大爷 老赵", "role": "在前门附近住了六十年", "yaw": -30, "pitch": 0,
            "dialogue": [
                "我们小时候管这儿就叫前门，正阳门那是书面叫法。",
                "往南就是前门大街，早点去，豆汁儿焦圈儿都有。",
                "看城楼得站远了看，凑太近反而瞧不见全貌。",
            ],
        },
    },
    {
        "slug": "venice",
        "name": "威尼斯水巷",
        "region": "威尼斯 · 意大利",
        "intro": "没有汽车的城市，出门就是桥与贡多拉。",
        "assets": ["venice_sunset", "venetian_crossroads", "san_giuseppe_bridge", "viale_giuseppe_garibaldi"],
        "culture": {
            "title": "水巷与贡多拉", "yaw": 0, "pitch": 0,
            "content": "威尼斯建在潟湖的 118 个小岛上，400 多座桥把岛屿连成一片。贡多拉船身左右不对称，方便船夫单侧划桨直行，一艘手工造价可超过两万欧元。",
        },
        "npc": {
            "name": "船夫 卢卡", "role": "第三代贡多拉船夫", "yaw": 45, "pitch": 0,
            "dialogue": [
                "在威尼斯迷路不是意外，是正常玩法。看桥上的方向牌，写着“per San Marco”就往圣马可走。",
                "早上涨潮时有些矮桥洞过不去，我们得弯腰，客人也得低头。",
                "想坐便宜的贡多拉？找 traghetto，渡人过大运河，只要几欧元。",
            ],
        },
    },
    {
        "slug": "rome",
        "name": "罗马斗兽场",
        "region": "罗马 · 意大利",
        "intro": "两千年前能容纳五万观众的圆形竞技场。",
        "assets": ["colosseum", "circus_maximus_1", "tiber_island", "tiber_1"],
        "culture": {
            "title": "斗兽场", "yaw": 120, "pitch": 12,
            "content": "罗马斗兽场建于公元 72–80 年，原可容纳约五万名观众，地下有复杂的通道与升降装置，用来运送野兽和角斗士。外圈原是完整的一环，南半部在地震与采石中坍塌，才露出今天的剖面。",
        },
        "npc": {
            "name": "导游 索菲亚", "role": "古罗马遗址持证讲解员", "yaw": 45, "pitch": 0,
            "dialogue": [
                "别只在正面拍照，绕到南侧，能看见外墙断开的那一层，结构最清楚。",
                "旁边的马克西穆斯竞技场是赛车的地方，比斗兽场大得多，现在只剩一条长长的绿地。",
                "傍晚来最好，石头会变成蜂蜜色，人也少一半。",
            ],
        },
    },
    {
        "slug": "berlin",
        "name": "柏林国会大厦",
        "region": "柏林 · 德国",
        "intro": "玻璃穹顶下的德国议会，战后重生的政治中心。",
        "assets": ["reichstag_1", "potsdamer_platz", "paul_lobe_haus", "modern_buildings"],
        "culture": {
            "title": "国会大厦玻璃穹顶", "yaw": 115, "pitch": 6,
            "content": "国会大厦建于 1894 年，二战中严重受损，1999 年由诺曼·福斯特主持改造后重新启用。新加的玻璃穹顶可以登顶绕行，象征“民众在议会之上”，也成了柏林最受欢迎的观景点之一。",
        },
        "npc": {
            "name": "留学生 米娅", "role": "在柏林读建筑系", "yaw": 45, "pitch": 0,
            "dialogue": [
                "穹顶要网上预约，免费，但名额很抢手。",
                "波茨坦广场那一片高楼都是两德统一后建的，九十年代这儿还是一片空地。",
                "想看老柏林就别只在这儿转，往东走，博物馆岛和柏林墙遗址更值得留时间。",
            ],
        },
    },
    {
        "slug": "amsterdam",
        "name": "阿姆斯特丹博物馆广场",
        "region": "阿姆斯特丹 · 荷兰",
        "intro": "国立博物馆前的开阔草坪，运河之城的公共客厅。",
        "assets": ["museumplein", "sunny_vondelpark", "skate_park"],
        "culture": {
            "title": "博物馆广场", "yaw": 120, "pitch": 4,
            "content": "博物馆广场被荷兰国立博物馆、梵高博物馆和市立博物馆包围，是阿姆斯特丹最大的开放绿地之一。广场冬天会变成溜冰场，旁边的冯德尔公园则是本地人骑车、野餐的日常去处。",
        },
        "npc": {
            "name": "骑车人 巴斯", "role": "每天骑车穿过冯德尔公园上班", "yaw": 45, "pitch": 0,
            "dialogue": [
                "在这儿走路记得看自行车道，红色的那条不是人行道。",
                "国立博物馆光看外观就值了，里面有伦勃朗的《夜巡》。",
                "想体验本地生活，租辆自行车，沿着运河慢慢骑，比坐船自在。",
            ],
        },
    },
    {
        "slug": "qwantani",
        "name": "夸塔尼湖畔",
        "region": "自由州省 · 南非",
        "intro": "德拉肯斯堡山脚下的高原湖泊与度假村。",
        "assets": ["qwantani", "qwantani_patio", "small_harbor_01", "small_harbor_02"],
        "culture": {
            "title": "高原湖泊", "yaw": 43, "pitch": 0,
            "content": "夸塔尼位于南非自由州省的斯特克方丹湖畔，背靠德拉肯斯堡山脉。这里海拔约 1700 米，湖水用于调蓄与发电，周围是高原草原，清晨常见薄雾贴着水面。",
        },
        "npc": {
            "name": "向导 塔博", "role": "在湖区带徒步与划船", "yaw": 45, "pitch": 0,
            "dialogue": [
                "湖上风变得快，上午最适合划船，下午我们常收桨。",
                "沿着岸边走能看到很多水鸟，运气好的话还能遇见羚羊下山喝水。",
                "这里晚上没什么光害，抬头就是南十字座。",
            ],
        },
    },
]


def get_json(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
        return json.load(r)


def download(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
        return r.read()


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    meta_cache = {}
    out = {"version": 3, "title": "MapGuessr 实景版", "sources": "全景照片：Poly Haven（CC0）https://polyhaven.com", "locations": []}

    for loc in LOCATIONS:
        slug = loc["slug"]
        folder = os.path.join(OUT_DIR, slug)
        os.makedirs(folder, exist_ok=True)
        nodes = []
        coords = []
        for i, asset in enumerate(loc["assets"], start=1):
            if asset not in meta_cache:
                print(f"meta {asset} ...", flush=True)
                meta_cache[asset] = {
                    "files": get_json(f"https://api.polyhaven.com/files/{asset}"),
                    "info": get_json(f"https://api.polyhaven.com/info/{asset}"),
                }
                time.sleep(0.2)
            meta = meta_cache[asset]
            lat, lng = meta["info"]["coords"]
            coords.append((lat, lng))
            rel = f"{slug}/n{i}.jpg"
            path = os.path.join(folder, f"n{i}.jpg")
            if not os.path.exists(path):
                url = meta["files"]["tonemapped"]["url"]
                print(f"download {asset} -> {rel}", flush=True)
                raw = download(url)
                im = Image.open(io.BytesIO(raw)).convert("RGB")
                if im.size != SIZE:
                    im = im.resize(SIZE, Image.LANCZOS)
                im.save(path, quality=85, optimize=True, progressive=True)
                print(f"  saved {os.path.getsize(path)//1024} KB", flush=True)
                time.sleep(0.3)
            nodes.append({"id": f"n{i}", "panorama": f"assets/panoramas/{rel}", "x": 0, "y": 0})

        # 机位相对坐标：以主机位为原点，x 向东（米）、y 向北（米）
        lat0, lng0 = coords[0]
        for (lat, lng), node in zip(coords, nodes):
            node["x"] = round((lng - lng0) * 111320 * math.cos(math.radians(lat0)), 1)
            node["y"] = round((lat - lat0) * 110540, 1)

        culture = dict(loc["culture"])
        culture.update({"id": f"{slug}-culture", "node": "n1", "type": "culture", "label": culture["title"]})
        npc_cfg = loc["npc"]
        npc_node = "n2" if len(nodes) > 1 else "n1"
        npc = {
            "id": f"{slug}-npc", "node": npc_node, "type": "npc",
            "yaw": npc_cfg["yaw"], "pitch": npc_cfg["pitch"], "label": npc_cfg["name"],
            "npc": {
                "name": npc_cfg["name"], "role": npc_cfg["role"],
                "dialogue": [{"speaker": npc_cfg["name"].split()[-1] if " " in npc_cfg["name"] else npc_cfg["name"], "text": t} for t in npc_cfg["dialogue"]],
            },
        }
        out["locations"].append({
            "id": slug, "name": loc["name"], "region": loc["region"],
            "lat": lat0, "lng": lng0, "intro": loc["intro"],
            "startNode": "n1", "nodes": nodes, "hotspots": [culture, npc],
        })
        print(f"location {slug}: {len(nodes)} node(s)", flush=True)

    with open(DATA_PATH, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    print("written", DATA_PATH, flush=True)


if __name__ == "__main__":
    main()
