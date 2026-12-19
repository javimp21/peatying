"""Build a review queue, never write to the published US shopping guide."""

import argparse
import gzip
import json
import re
import time
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "src/main/resources/static/productos/catalogo-us.json"
CACHE = ROOT / "data/shop/cache/us-review"
FOOD = "https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz"
PRICES = "https://datasets-server.huggingface.co/filter"
CHAINS = ("Walmart", "H-E-B", "Sam's Club", "Trader Joe's")
PROOF_TYPES = {"RECEIPT", "PRICE_TAG"}


def normalized(text):
    return re.sub(r"[\W_]+", "", text.casefold())


def gtin(value):
    if not re.fullmatch(r"[0-9]{8}|[0-9]{12,14}", value):
        return None
    if sum(int(n) * (1 if i % 2 == 0 else 3) for i, n in enumerate(reversed(value))) % 10:
        return None
    return value.zfill(14) if len(value) >= 12 else value


def references(catalog):
    result = {}
    for category in catalog["categories"]:
        for group in category["products"]:
            for product in group.get("variants") or [group]:
                key = gtin(product["code"])
                if key:
                    if key in result:
                        raise ValueError(f"Duplicate guide barcode: {key}")
                    result[key] = product
    return result


def get(url):
    return urlopen(Request(url, headers={"User-Agent": "Peatying/1.0 (https://peatying.com)"}), timeout=90)


def food_records(lines, known):
    # Only split the relevant columns in the multi-GB tab-separated export.
    header = next(lines).decode("utf-8-sig").rstrip("\r\n").split("\t")
    names = ("code", "countries_tags", "stores", "product_name", "brands", "quantity", "ingredients_text")
    indexes = [header.index(name) for name in names]
    end = max(indexes)
    aliases = {normalized(store): store for store in CHAINS}
    for line in lines:
        if b"en:united-states" not in line:
            continue
        fields = line.rstrip(b"\r\n").split(b"\t", end + 1)
        if len(fields) <= end or b"en:united-states" not in fields[indexes[1]].split(b","):
            continue
        code, _, stores, name, brand, quantity, ingredients = (fields[i].decode("utf-8", "replace") for i in indexes)
        key = gtin(code)
        if not key:
            continue
        chains = sorted({aliases[s] for s in map(normalized, stores.split(",")) if s in aliases})
        if key in known or (chains and name and brand and quantity and ingredients):
            yield key, dict(name=name, brand=brand, quantity=quantity, ingredients=ingredients, stores=chains,
                            url=f"https://world.openfoodfacts.org/product/{code}")


def collect_food_records(lines, known):
    """Stream OFF rows and merge duplicate GTINs instead of overwriting earlier data."""
    merged = {}
    for key, row in food_records(lines, known):
        existing = merged.get(key)
        if not existing:
            merged[key] = row
            continue
        existing_ing = existing.get("ingredients") or ""
        new_ing = row.get("ingredients") or ""
        use_new_ing = len(new_ing.strip()) > len(existing_ing.strip())
        merged[key] = {
            "name": existing.get("name") or row.get("name") or "",
            "brand": existing.get("brand") or row.get("brand") or "",
            "quantity": existing.get("quantity") or row.get("quantity") or "",
            "ingredients": new_ing if use_new_ing else existing_ing,
            "stores": sorted(set(existing.get("stores") or []) | set(row.get("stores") or [])),
            "url": row["url"] if (use_new_ing and not existing_ing.strip()) else existing["url"],
        }
    return merged


def price_records(known):
    for store in CHAINS:
        offset = 0
        brand = store.replace("'", "''")
        if store == "Walmart":
            where = "\"location_osm_address_country_code\"='US' AND \"location_osm_brand\" LIKE 'Walmart%'"
        else:
            where = f"\"location_osm_address_country_code\"='US' AND \"location_osm_brand\"='{brand}'"
        while True:
            params = dict(dataset="openfoodfacts/open-prices", config="default", split="prices",
                          where=where, offset=offset, length=100)
            time.sleep(2)
            with get(PRICES + "?" + urlencode(params)) as response:
                page = json.load(response)
            rows = page.get("rows") or []
            total = page.get("num_rows_total") or 0
            if page.get("partial") or (not rows and offset < total):
                raise ValueError(f"Incomplete Open Prices response for {store}")
            for entry in rows:
                row = entry.get("row") or {}
                key = gtin(row.get("product_code") or "")
                proof_type = row.get("proof_type")
                osm_brand = row.get("location_osm_brand") or ""
                row_date = row.get("date")
                row_id = row.get("id")
                brand_matches = osm_brand == store or (store == "Walmart" and osm_brand.startswith("Walmart"))
                if (key in known and not row.get("duplicate_of") and proof_type in PROOF_TYPES
                        and row.get("location_osm_address_country_code") == "US" and brand_matches
                        and row_date and row_id is not None):
                    yield dict(key=key, store=store, date=row_date, type=proof_type,
                               url=f"https://prices.openfoodfacts.org/prices/{int(row_id)}")
            offset += len(rows)
            if offset >= total or not rows:
                break


def review(known, current, previous, prices, today):
    report = dict(ingredient_changes=[], label_differences=[], store_leads=[], product_leads=[])
    leads = {}
    for key, row in current.items():
        product = known.get(key)
        if not product:
            if key not in previous:
                report["product_leads"].append(dict(gtin=key, **row))
            continue
        identity = dict(code=product["code"], name=product["name"])
        old = previous.get(key, {}).get("ingredients")
        new = row.get("ingredients") or ""
        if new and normalized(new) != normalized(old or product["ingredients"]):
            # A different first transcription is not proof of a recipe change.
            destination = "ingredient_changes" if old else "label_differences"
            report[destination].append(dict(**identity, before=old or product["ingredients"], after=new,
                                            quantity=row.get("quantity") or "", url=row["url"]))
        for store in row.get("stores") or []:
            if store not in product["stores"]:
                leads[key, store] = dict(**identity, store=store, date="", type="OFF", url=row["url"])
    for record in prices:
        key, store = record["key"], record["store"]
        product = known.get(key)
        try:
            obs_date = date.fromisoformat(str(record.get("date") or ""))
        except ValueError:
            continue
        if not product or not today - timedelta(days=365) <= obs_date <= today:
            continue
        prior = product.get("store_observations", {}).get(store)
        if store in product["stores"] and (not prior or prior["date"] >= record["date"]):
            continue
        if leads.get((key, store), {}).get("date", "") < record["date"]:
            leads[key, store] = dict(code=product["code"], name=product["name"], store=store,
                                     date=record["date"], type=record["type"], url=record.get("url") or "")
    report["store_leads"] = list(leads.values())
    return report


def baseline_from_current(current):
    return {k: {"ingredients": r.get("ingredients") or ""} for k, r in (current or {}).items()}


def update_snapshot(existing, current, prices, today, accept_baseline=False):
    """Build updated snapshot keeping the last accepted baseline unless explicitly advanced."""
    baseline = (baseline_from_current(current) if accept_baseline
                else (existing.get("baseline") if "baseline" in existing else existing.get("previous")) or {})
    return dict(as_of=today.isoformat(), current=current, baseline=baseline, prices=prices)


def save(path, data):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    tmp.replace(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh", action="store_true", help="Download OFF (~1.6 GB streamed) and US price evidence")
    parser.add_argument("--accept-baseline", action="store_true",
                        help="Advance the review baseline to the current snapshot after manual review")
    args = parser.parse_args()
    snapshot = CACHE / "snapshot.json"
    if not args.refresh and not snapshot.exists():
        parser.error("No cached data. Run with --refresh first.")
    known = references(json.loads(CATALOG.read_bytes()))
    data = json.loads(snapshot.read_bytes()) if snapshot.exists() else {}
    today = date.today()
    if args.refresh:
        print("Streaming Open Food Facts...", flush=True)
        with get(FOOD) as response, gzip.GzipFile(fileobj=response) as export:
            current = collect_food_records(export, known)
        if not known.keys() & current.keys():
            raise ValueError("No barcode matches; refusing to replace the previous snapshot")
        print("Checking Open Prices...", flush=True)
        prices = list(price_records(known))
        data = update_snapshot(data, current, prices, today, accept_baseline=args.accept_baseline)
        CACHE.mkdir(parents=True, exist_ok=True)
        save(snapshot, data)
    elif args.accept_baseline:
        data = update_snapshot(data, data.get("current") or {}, data.get("prices") or [],
                               date.fromisoformat(data["as_of"]) if data.get("as_of") else today,
                               accept_baseline=True)
        save(snapshot, data)
    baseline = (data.get("baseline") if "baseline" in data else data.get("previous")) or {}
    report = review(known, data["current"], baseline, data["prices"], today)
    path = CACHE / "review.json"
    save(path, dict(as_of=data["as_of"], **report))
    print("Manual review only:", ", ".join(f"{k}={len(v)}" for k, v in report.items()))
    print(path)


if __name__ == "__main__":
    main()
