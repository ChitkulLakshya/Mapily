#!/usr/bin/env python3
"""Build public/data/places-<city>.json from Overture Maps open data.

Overture republishes its places dataset every month. This reads only the parts
of the files that cover a city, keeps dining places it is reasonably confident
still exist, and writes a compact JSON file for the site.

    pip install pyarrow fsspec aiohttp
    python scripts/build-places.py            # every city
    python scripts/build-places.py hyderabad  # one city
"""
import concurrent.futures as cf
import json
import math
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import fsspec
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.parquet as pq

BUCKET = "https://overturemaps-us-west-2.s3.amazonaws.com/"
OUT = Path(__file__).resolve().parent.parent / "public" / "data"
MIN_CONFIDENCE = 0.7
AREA_RADIUS_KM = 3

# west, south, east, north
CITIES = {
    "hyderabad": (78.25, 17.25, 78.65, 17.60),
    "bengaluru": (77.45, 12.82, 77.78, 13.14),
}

COLUMNS = ["id", "confidence", "websites", "phones", "addresses", "names",
           "operating_status", "taxonomy", "bbox"]

# Overture lists hundreds of tiny colonies; areas.json holds the names people use.
AREAS = json.loads((Path(__file__).resolve().parent / "areas.json").read_text(encoding="utf-8"))

NOT_DINING = {"internet_cafe", "hookah_bar", "cafeteria", "food_and_drink"}

CATEGORY = [
    ("Food Trucks", {"food_truck_stand", "food_stand", "street_vendor"}),
    ("Cafes", {"cafe", "coffee_shop", "tea_room", "bubble_tea_shop", "coffee_roastery"}),
    ("Breakfast", {"breakfast_and_brunch_restaurant", "bagel_shop", "diner", "south_indian_restaurant"}),
    ("Desserts", {"bakery", "ice_cream_shop", "dessert_shop", "candy_store", "chocolatier", "donut_shop",
                  "cupcake_shop", "frozen_yogurt_shop", "indian_sweets_shop", "waffle_restaurant", "patisserie_cake_shop"}),
    ("Fast Food", {"fast_food_restaurant", "pizza_restaurant", "burger_restaurant", "chicken_restaurant",
                   "taco_restaurant", "hot_dog_restaurant", "fish_and_chips_restaurant", "chicken_wings_restaurant"}),
    ("Snacks", {"sandwich_shop", "smoothie_juice_bar", "salad_bar", "delicatessen", "doner_kebab_restaurant",
                "dumpling_restaurant", "food_court"}),
    ("Bars", {"bar", "pub", "lounge", "brewery", "cocktail_bar", "sports_bar", "beer_bar", "gastropub",
              "wine_bar", "speakeasy", "beer_garden", "whiskey_bar"}),
]
# Names often say more than Overture's generic "restaurant" does.
NOT_A_VENUE = re.compile(r"\b(regional office|head office|corporate office|pvt|private limited|ltd|caterers?|catering)\b", re.I)
# Filed under food by mistake. A plain "hospital" is no reason to drop a place: many cafés are in one.
NOT_FOOD = re.compile(r"\b(clinic|surgeon|dental|physician|specialist doctor|preschool|high school|salon|overseas bank)\b"
                      r"|\b(best|trauma)\b.*\bhospital\b|^manipal hospital blr", re.I)
NOT_A_WEBSITE = re.compile(r"(facebook|instagram|pinterest|twitter|youtube|goo\.gl|bit\.ly|zomato|swiggy|justdial|google)\.?", re.I)
NAME_RULES = [
    ("Breakfast", re.compile(r"\b(tiffins?|idl[iy]|dosa|udupi|darshini)\b", re.I)),
    ("Snacks", re.compile(r"\b(chaat|chat bhandar|pani ?puri|bajji|mirchi|samosa|momos?|juice)\b", re.I)),
    ("Food Trucks", re.compile(r"\b(food truck|on wheels)\b", re.I)),
]


def latest_release():
    xml = urllib.request.urlopen(BUCKET + "?list-type=2&prefix=release/&delimiter=/").read().decode()
    return sorted(re.findall(r"<Prefix>release/([\d.-]+)/</Prefix>", xml))[-1]


def files_for(release, theme, kind):
    prefix = urllib.parse.quote(f"release/{release}/theme={theme}/type={kind}/")
    xml = urllib.request.urlopen(f"{BUCKET}?list-type=2&prefix={prefix}").read().decode()
    return re.findall(r"<Key>([^<]*\.parquet)</Key>", xml)


def read_box(key, box, columns):
    west, south, east, north = box
    fs = fsspec.filesystem("https", client_kwargs={"trust_env": True})
    f = pq.ParquetFile(fs.open(BUCKET + key, block_size=2 ** 20))
    meta = f.metadata
    names = [meta.schema.column(i).path for i in range(meta.num_columns)]
    col = {k: names.index(f"bbox.{k}") for k in ("xmin", "xmax", "ymin", "ymax")}
    groups = []
    for i in range(meta.num_row_groups):
        s = {k: meta.row_group(i).column(c).statistics for k, c in col.items()}
        if (s["xmin"].min <= east and s["xmax"].max >= west and
                s["ymin"].min <= north and s["ymax"].max >= south):
            groups.append(i)
    if not groups:
        return None
    t = f.read_row_groups(groups, columns=columns)
    b = t["bbox"].combine_chunks()
    x, y = b.field("xmin"), b.field("ymin")
    return t.filter(pc.and_(pc.and_(pc.greater(x, west), pc.less(x, east)),
                            pc.and_(pc.greater(y, south), pc.less(y, north))))


def read_all(files, box, columns):
    with cf.ThreadPoolExecutor(8) as pool:
        tables = [t for t in pool.map(lambda k: read_box(k, box, columns), files) if t is not None]
    return pa.concat_tables(tables).to_pylist()


def squash(name):
    return re.sub(r"[^a-z0-9]", "", name.lower())


def area_finder(rows, wanted):
    """Return a function naming the closest neighbourhood to a point."""
    known = {squash(a): a for a in wanted}
    centres = [(known.get(squash(clean((r["names"] or {}).get("primary")))),
                (r["bbox"]["ymin"] + r["bbox"]["ymax"]) / 2,
                (r["bbox"]["xmin"] + r["bbox"]["xmax"]) / 2)
               for r in rows]
    centres = [c for c in centres if c[0]]
    print("  no map point for:", ", ".join(sorted(set(wanted) - {c[0] for c in centres})) or "none")

    def nearest(lat, lng):
        kx = 111.32 * math.cos(math.radians(lat))
        name, d2 = min(((n, ((a - lat) * 110.57) ** 2 + ((o - lng) * kx) ** 2) for n, a, o in centres),
                       key=lambda c: c[1])
        return name if d2 <= AREA_RADIUS_KM ** 2 else None

    return nearest


def categorise(name, kind):
    for cat, kinds in CATEGORY:
        if kind in kinds:
            return cat
    for cat, rule in NAME_RULES:
        if rule.search(name):
            return cat
    return "Restaurants"


def clean(text):
    return re.sub(r"\s+", " ", text or "").strip(" ,.-")


def convert(row, area_of):
    tax = row["taxonomy"] or {}
    if "food_and_drink" not in (tax.get("hierarchy") or []) or tax.get("primary") in NOT_DINING:
        return None
    if (row["confidence"] or 0) < MIN_CONFIDENCE:
        return None
    if row["operating_status"] not in (None, "open"):
        return None
    name = clean((row["names"] or {}).get("primary"))
    # One- and two-character names and bare numbers are data-entry noise.
    if len(name) < 3 or not re.search(r"[^\W\d_]{2}", name) or NOT_A_VENUE.search(name) or NOT_FOOD.search(name):
        return None
    addr = (row["addresses"] or [{}])[0]
    street = clean(addr.get("freeform"))
    place = {
        "id": row["id"],
        "name": name,
        "category": categorise(name, tax["primary"]),
        "kind": tax["primary"],
        "lat": round((row["bbox"]["ymin"] + row["bbox"]["ymax"]) / 2, 5),
        "lng": round((row["bbox"]["xmin"] + row["bbox"]["xmax"]) / 2, 5),
        "confidence": round(row["confidence"], 2),
    }
    if street:
        place["address"] = street[:140]
    area = area_of(place["lat"], place["lng"])
    if area:
        place["area"] = area
    phone = next((p for p in row["phones"] or [] if p.startswith("+91")), None)
    if phone:
        place["phone"] = phone
    site = (row["websites"] or [None])[0]
    if site and re.match(r"https?://", site) and not NOT_A_WEBSITE.search(site):
        place["website"] = site.split("?")[0]
    return place


# Words that don't tell two neighbours apart. "Bakery" does: Paradise and Paradise Bakery are different shops.
PLAIN = set("the and a n of restaurant restaurants resto family bar pub kitchen cafe café hotel pizza coffee roasters "
            "house shop center centre multicuisine veg fine dine dining outlet store "
            "hyderabad secunderabad bangalore bengaluru telangana karnataka india".split())


def split_name(name, area_words):
    """What sets a place apart, and which branch it says it is: "Domino's Pizza | Sun City" → "dominos", "city sun"."""
    def words(text, skip=frozenset()):
        found = re.findall(r"\w+", re.sub(r"['’.]", "", text.lower()))
        return " ".join(sorted({w for w in found if w not in PLAIN and w not in skip}))
    head, *rest = re.split(r"\s*[|@,]\s*|\s+[-–]\s+", name)
    return words(head, area_words) or words(name) or squash(name) or name, words(" ".join(rest))


def dedupe(places, areas):
    """Drop repeat listings: the same name close by keeps the surest one, with any details it lacked."""
    area_words = {w for a in areas for w in re.findall(r"\w+", a.lower()) if len(w) > 3}
    kept, seen = [], {}
    for p in sorted(places, key=lambda p: -p["confidence"]):
        core, branch = split_name(p["name"], area_words)
        same = seen.setdefault(core, [])

        def is_twin(other):
            q, q_branch = other
            # Roughly 150 m, or 40 m when each names a different branch: a tech park can hold two Chai Points.
            near = .0004 if branch and q_branch and branch != q_branch else .0014
            return abs(p["lat"] - q["lat"]) < near and abs(p["lng"] - q["lng"]) < near

        twin = next((q for q in same if is_twin(q)), None)
        if twin:
            for key in ("address", "phone", "website"):
                if key in p:
                    twin[0].setdefault(key, p[key])
            continue
        same.append((p, branch))
        kept.append(p)
    return kept


def main():
    wanted = sys.argv[1:] or list(CITIES)
    release = latest_release()
    place_files = files_for(release, "places", "place")
    division_files = files_for(release, "divisions", "division")
    OUT.mkdir(parents=True, exist_ok=True)
    for city in wanted:
        box = CITIES[city]
        area_of = area_finder(read_all(division_files, box, ["names", "bbox"]), AREAS[city])
        rows = read_all(place_files, box, COLUMNS)
        places = dedupe([p for p in (convert(r, area_of) for r in rows) if p], AREAS[city])
        doc = {"city": city, "release": release, "source": "Overture Maps Foundation", "places": places}
        path = OUT / f"places-{city}.json"
        path.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"{city}: {len(places)} places from {len(rows)} records, {path.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
