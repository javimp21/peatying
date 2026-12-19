"""Extend the scanner's EAN -> Mercadona ID index from cached OFF gaps. No model calls.

Run `python scripts/index_mercadona.py` after refreshing the shop caches.
Names only rank candidates offline. Both here and at scan time we require an exact EAN.
"""
import json
import re
import unicodedata
from pathlib import Path

from build_shop_catalog import mercadona_fetch, norm_text

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "data/shop/cache"
INDEX = ROOT / "src/main/resources/mercadona-ean.properties"


def tokens(name):
    text = unicodedata.normalize("NFD", norm_text(name))
    return set(re.findall("[a-z0-9]{3,}", re.sub(r"[\u0300-\u036f]", "", text))) - {"hacendado", "con", "del", "sin"}


def main():
    config = json.loads((ROOT / "scripts/shop_config.json").read_text(encoding="utf8"))
    config["mercadona_live_check"]["request_delay_seconds"] = 1
    products = json.loads((CACHE / "mercadona_index.json").read_text(encoding="utf8"))
    candidates = [(str(p["id"]), tokens(p["name"])) for p in products]
    ids = dict(line.split("=") for line in INDEX.read_text().splitlines() if "=" in line) if INDEX.exists() else {}
    checked = set(ids.values())
    try:
        for path in sorted(CACHE.glob("off_*.json")):
            for item in json.loads(path.read_text(encoding="utf8")):
                hit = item["hit"]
                code = hit["code"]
                if not re.fullmatch(r"8402001\d{6}", code) or code in ids or hit.get("ingredients_text"):
                    continue
                words = tokens(hit.get("product_name") or "")
                if not words:
                    continue
                ranked = sorted(candidates, key=lambda c: (-len(words & c[1]), len(c[1])))
                for store_id, name in ranked[:3]:
                    if not words & name or store_id in checked:
                        continue
                    checked.add(store_id)
                    status, product = mercadona_fetch(config, store_id)
                    if status == "error":
                        raise RuntimeError(f"Mercadona unavailable: {product}")
                    if status != "ok" or str(product.get("id")) != store_id:
                        continue
                    ean = str(product.get("ean"))
                    if re.fullmatch(r"8402001\d{6}", ean) and (product.get("nutrition_information") or {}).get("ingredients"):
                        ids[ean] = store_id
                        if ean == code:
                            break
    finally:
        tmp = INDEX.with_suffix(".properties.tmp")
        tmp.write_text("".join(f"{ean}={ids[ean]}\n" for ean in sorted(ids)), encoding="ascii")
        tmp.replace(INDEX)
    print(f"{len(ids)} verified EAN mappings")


if __name__ == "__main__":
    main()
