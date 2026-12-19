"""
Construye el borrador del catálogo de la guía de productos (peatying.com) para un país.

  1. Open Food Facts (search.openfoodfacts.org): candidatos por categoría y supermercado.
  2. Pre-filtro determinista (aditivos y regex de ingredientes) + cupo equilibrado entre supermercados.
  3. Claude Haiku: clasifica cada candidato (limpio / con_matiz / aceptable / descartar) y detecta OCR roto.
  4. Contraste live con la web de Mercadona (producto retirado, ingredientes actuales, precio).
  5. Escribe data/shop/es-draft.json y data/shop/es-draft-summary.md.

Todo se cachea en data/shop/cache, así que se puede relanzar sin repetir peticiones.

Uso (desde la raíz del proyecto, con ANTHROPIC_API_KEY en el entorno):
  python scripts/build_shop_catalog.py
  python scripts/build_shop_catalog.py --categories quesos,zumos --no-mercadona-check
  python scripts/build_shop_catalog.py --refresh-off --refresh-llm
"""
import argparse
import hashlib
import html
import json
import os
import re
import shutil
import ssl
import subprocess
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict
from datetime import datetime, timezone

ANTHROPIC_URL = "https://api.anthropic.com/v1/messages"
BROWSER_UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
              "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")
TIERS = ("limpio", "con_matiz", "aceptable", "descartar")
TIER_ORDER = {"limpio": 0, "con_matiz": 1, "aceptable": 2}
LOCAL_IMAGE_PREFIX = "/productos/img/"
CUSTOM_IMAGE_EXTENSIONS = (".webp", ".png", ".jpg", ".jpeg")
PHOTO_ORIGINS = (
    ("Mercadona", "https://prod-mercadona.imgix.net/"),
    ("Consum", "https://cdn-consum.aktiosdigitalservices.com/"),
    ("BM", "https://cdn-bm.aktiosdigitalservices.com/"),
    ("Eroski", "https://supermercado.eroski.es/"),
    ("Caprabo", "https://www.capraboacasa.com/"),
    ("Amazon", "https://m.media-amazon.com/"),
    ("Aldi", "https://s7g10.scene7.com/"),
    ("Alcampo", "https://www.compraonline.alcampo.es/"),
    ("Bonpreu", "https://www.compraonline.bonpreuesclat.cat/"),
)
OFFICIAL_IMAGE_HOSTS = tuple(host for _, host in PHOTO_ORIGINS)
HTML_PACKSHOT_SITES = (
    ("Eroski", "https://supermercado.eroski.es/es/search/results/?q={code}",
     r"https://supermercado\.eroski\.es/+images/(\d+)\.jpg", "https://supermercado.eroski.es/images/"),
    (None, "https://www.capraboacasa.com/es/search/results/?q={code}",
     r"https://www\.capraboacasa\.com/+images/(\d+)\.jpg", "https://www.capraboacasa.com/images/"),
)
PACKSHOT_APIS = (
    ("Consum", "https://tienda.consum.es/api/rest/V1.0/catalog/product?ean={code}",
     "https://cdn-consum.aktiosdigitalservices.com/"),
    ("BM", "https://www.online.bmsupermercados.es/api/rest/V1.0/catalog/product?ean={code}",
     "https://cdn-bm.aktiosdigitalservices.com/"),
)
GENERIC_STORE = "Varios supermercados"
MERCADONA_LINK = re.compile(r"tienda\.mercadona\.es/product/(\d+)")

usage = {"input_tokens": 0, "cache_read_input_tokens": 0, "cache_creation_input_tokens": 0, "output_tokens": 0}


def log(msg):
    print(msg, flush=True)


def http_json(req, timeout=120, retries=5):
    """Hace la petición y, si el servidor pide calma (429/5xx), espera y reintenta."""
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read())
        except urllib.error.HTTPError as e:
            body = e.read()[:300]
            if e.code in (429, 500, 502, 503, 504, 529) and attempt < retries - 1:
                try:
                    wait = float(e.headers.get("retry-after") or 5 * (attempt + 1))
                except ValueError:
                    wait = 5 * (attempt + 1)
                log(f"   {e.code}, espero {wait:.0f} s…")
                time.sleep(min(wait, 120))
                continue
            raise RuntimeError(f"HTTP {e.code}: {body!r}") from None
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            if attempt < retries - 1:
                time.sleep(5 * (attempt + 1))
                continue
            raise RuntimeError(f"Red: {e}") from None


def load_json(path, default):
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    return default


def _atomic_write_json(path, data, **dump_kwargs):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    tmp = f"{path}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, **dump_kwargs)
    os.replace(tmp, path)


def save_json(path, data):
    _atomic_write_json(path, data, indent=2)


# ---------------------------------------------------------------- Paso 1: Open Food Facts

def off_search(cfg, q, page_size):
    body = json.dumps({"q": q, "page_size": page_size, "sort_by": "-unique_scans_n",
                       "fields": cfg["off"]["fields"], "langs": ["es", "en"]}).encode()
    req = urllib.request.Request(cfg["off"]["search_url"], data=body, method="POST", headers={
        "Content-Type": "application/json", "User-Agent": cfg["off"]["user_agent"]})
    data = http_json(req)
    time.sleep(cfg["off"]["request_delay_seconds"])
    return data.get("hits") or []


def fetch_category_off(cfg, category, cache_dir, refresh):
    """Devuelve [{"hit": ..., "via_store": id|None}] sin deduplicar; cacheado por categoría."""
    path = os.path.join(cache_dir, f"off_{category['id']}.json")
    if not refresh and os.path.exists(path):
        return load_json(path, [])
    country = cfg["country"]
    base = f'countries:"{country["off_country_tag"]}" -obsolete:true lang:"{country["off_lang"]}"'
    raw = []
    for off_query in category["off_queries"]:
        for store in cfg["stores"]:
            q = f"{base} {off_query} {store['off_query']}"
            try:
                hits = off_search(cfg, q, cfg["off"]["per_store_page_size"])
            except RuntimeError as e:
                log(f"   AVISO OFF [{category['id']} / {store['id']}]: {e}")
                continue
            raw += [{"hit": h, "via_store": store["id"]} for h in hits]
        try:
            hits = off_search(cfg, f"{base} {off_query}", cfg["off"]["general_page_size"])
        except RuntimeError as e:
            log(f"   AVISO OFF [{category['id']} / general]: {e}")
            hits = []
        raw += [{"hit": h, "via_store": None} for h in hits]
    save_json(path, raw)
    return raw


def as_list(value):
    if isinstance(value, list):
        return [str(v).strip() for v in value if str(v).strip()]
    if isinstance(value, str):
        return [v.strip() for v in value.split(",") if v.strip()]
    return []


def localized(value):
    """Texto que puede venir como str o como dict de idiomas (es -> main -> en)."""
    if isinstance(value, str):
        return value
    if isinstance(value, dict):
        for key in ("es", "main", "en"):
            if value.get(key):
                return value[key]
    return ""


def pick_image(hit):
    return hit.get("image_front_url") or hit.get("image_front_small_url") or None


def normalize_hits(cfg, raw):
    """Deduplica por EAN y normaliza tiendas, marcas, textos e imagen."""
    store_names = {s["id"]: s["name"] for s in cfg["stores"]}
    products = {}
    for item in raw:
        hit, via = item["hit"], item["via_store"]
        code = str(hit.get("code") or "").strip()
        if not code:
            continue
        p = products.get(code)
        if p is None:
            brands = []
            for b in as_list(hit.get("brands")):
                b = re.sub(r"^[a-z]{2}:", "", b)
                if b and b not in brands:
                    brands.append(b)
            ingredients = localized(hit.get("ingredients_text"))
            p = products[code] = {
                "code": code, "hit": hit, "brands": brands, "stores_set": set(),
                "product_name": localized(hit.get("product_name")).strip(),
                "ingredients_text": (ingredients or "").strip(),
                "image_url": pick_image(hit), "quantity": hit.get("quantity") or "",
                "link": hit.get("link") or "",
                "additives": [str(a) for a in (hit.get("additives") or [])],
                "categories": as_list(hit.get("categories")),
                "last_modified_t": hit.get("last_modified_t"),
                "unique_scans_n": hit.get("unique_scans_n") or 0,
            }
            haystack = " ".join(as_list(hit.get("stores")) + as_list(hit.get("brands"))).lower()
            for s in cfg["stores"]:
                if any(re.search(rf"(?<!\w){re.escape(t.lower())}(?!\w)", haystack) for t in s["match_tokens"]):
                    p["stores_set"].add(s["name"])
        if via:
            p["stores_set"].add(store_names[via])
    for p in products.values():
        p["stores"] = sorted(p.pop("stores_set")) or [GENERIC_STORE]
    return list(products.values())


# ---------------------------------------------------------------- Paso 2: pre-filtro

def clean_html(text):
    return html.unescape(re.sub(r"<[^>]+>", " ", text or ""))


def prefilter_reason(cfg, category, p, ingredients_text, check_dates=True):
    """Devuelve el motivo de descarte o None si el producto pasa."""
    if len((ingredients_text or "").strip()) < 5:
        return "sin ingredientes"
    if check_dates and p.get("last_modified_t"):
        year = datetime.fromtimestamp(p["last_modified_t"], tz=timezone.utc).year
        if year < cfg["off"]["min_last_modified_year"]:
            return "ficha antigua"
    hard = cfg["global_hard_reject"]
    bad_additives = set(hard["additives"]) | set(category.get("hard_reject_additives", []))
    if any(a in bad_additives for a in p["additives"]):
        return "aditivo prohibido"
    text = clean_html(ingredients_text)
    for pattern in hard["strip_before_regex"]:
        text = re.sub(pattern, "", text, flags=re.IGNORECASE)
    for pattern in hard["ingredient_regexes"] + category.get("hard_reject_regexes", []):
        if re.search(pattern, text, flags=re.IGNORECASE):
            return "ingrediente prohibido"
    return None


def balanced_quota(products, store_order, limit):
    """Selección round-robin entre tiendas (por -unique_scans_n) hasta `limit` productos sin repetir EAN."""
    buckets = defaultdict(list)
    for p in products:
        for s in p["stores"]:
            buckets[s].append(p)
    order = [s for s in store_order if s in buckets] + [s for s in buckets if s not in store_order]
    for s in order:
        buckets[s].sort(key=lambda p: -p["unique_scans_n"])
    chosen, seen = [], set()
    while len(chosen) < limit and any(buckets[s] for s in order):
        for s in order:
            while buckets[s] and buckets[s][0]["code"] in seen:
                buckets[s].pop(0)
            if buckets[s] and len(chosen) < limit:
                p = buckets[s].pop(0)
                seen.add(p["code"])
                chosen.append(p)
    return chosen


# ---------------------------------------------------------------- Paso 3: Haiku

def ingredients_key(category_id, code, ingredients):
    return f"{category_id}:{code}:{hashlib.sha256(ingredients.encode('utf-8')).hexdigest()[:12]}"


def llm_call(cfg, system_prompt, category, batch):
    payload = [{"code": p["code"], "product_name": p["product_name"], "brands": p["brands"],
                "stores": p["stores"], "quantity": p["quantity"], "ingredients_text": p["ingredients_text"],
                "additives": p["additives"], "categories": p["categories"][:8]} for p in batch]
    user = (f"category_id: {category['id']}\ncategory_name: {category['name']}\n\n"
            f"Candidatos:\n{json.dumps(payload, ensure_ascii=False, separators=(',', ':'))}")
    body = json.dumps({
        "model": cfg["llm"]["model"], "max_tokens": cfg["llm"]["max_tokens"],
        "thinking": {"type": "disabled"},
        "system": [{"type": "text", "text": system_prompt, "cache_control": {"type": "ephemeral"}}],
        "messages": [{"role": "user", "content": user}],
    }).encode()
    req = urllib.request.Request(ANTHROPIC_URL, data=body, method="POST", headers={
        "content-type": "application/json", "anthropic-version": "2023-06-01",
        "x-api-key": os.environ["ANTHROPIC_API_KEY"]})
    data = http_json(req, timeout=300)
    for k in usage:
        usage[k] += (data.get("usage") or {}).get(k) or 0
    if data.get("stop_reason") == "max_tokens":
        raise ValueError("respuesta cortada por max_tokens")
    text = "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text").strip()
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text)
    parsed = json.loads(text)
    if not isinstance(parsed, list):
        raise ValueError("la respuesta no es un array")
    return parsed


def valid_result(r):
    return isinstance(r, dict) and r.get("tier") in TIERS and r.get("code") is not None


def classify(cfg, system_prompt, category, products, cache, refresh):
    """Devuelve {code: resultado}. Usa caché y reintenta una vez los códigos que falten o vengan mal."""
    results, pending = {}, []
    for p in products:
        key = ingredients_key(category["id"], p["code"], p["ingredients_text"])
        if not refresh and key in cache:
            results[p["code"]] = cache[key]
        else:
            pending.append(p)
    size = cfg["llm"]["batch_size"]
    for i in range(0, len(pending), size):
        batch = pending[i:i + size]
        todo = batch
        for attempt in range(2):
            try:
                answer = llm_call(cfg, system_prompt, category, todo)
            except (RuntimeError, ValueError, json.JSONDecodeError) as e:
                log(f"   AVISO Haiku [{category['id']}] intento {attempt + 1}: {e}")
                continue
            for r in answer:
                if valid_result(r) and str(r["code"]) in {p["code"] for p in todo}:
                    results[str(r["code"])] = r
            todo = [p for p in batch if p["code"] not in results]
            if not todo:
                break
        for p in todo:
            log(f"   AVISO: sin clasificación válida para {p['code']}; se descarta")
            results[p["code"]] = {"code": p["code"], "tier": "descartar", "display_name": p["product_name"],
                                  "matiz": None, "motivo": "Sin respuesta válida del clasificador", "_invalid": True}
        for p in batch:
            r = results[p["code"]]
            if not r.get("_invalid"):
                cache[ingredients_key(category["id"], p["code"], p["ingredients_text"])] = r
    return results


# ---------------------------------------------------------------- Paso 4: Mercadona live

def norm_text(text):
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s]", " ", clean_html(text).lower())).strip()


def mercadona_fetch(cfg, product_id):
    """Devuelve ("ok", json) | ("gone", None) | ("error", motivo)."""
    live = cfg["mercadona_live_check"]
    req = urllib.request.Request(live["base_url"].format(product_id=product_id),
                                 headers={"User-Agent": BROWSER_UA, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return "ok", json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return ("gone", None) if e.code == 404 else ("error", f"HTTP {e.code}")
    except (urllib.error.URLError, TimeoutError, ConnectionError, ValueError) as e:
        return "error", str(e)
    finally:
        time.sleep(live["request_delay_seconds"])


def mercadona_product_id(cfg, p):
    """ID de producto en tienda.mercadona.es: del link de OFF o, si no, del EAN propio (8480000 + id de 5 cifras)."""
    m = MERCADONA_LINK.search(p["link"])
    if m:
        return m.group(1)
    prefix = cfg["mercadona_live_check"].get("ean_prefix_for_id")
    code = p["code"]
    if "Mercadona" in p["stores"] and prefix and code.startswith(prefix) and len(code) == 13 and code.isdigit():
        return str(int(code[7:12]))
    return None


def add_stores_to(cfg, product):
    post = cfg.get("post_rules") or {}
    if product["code"] in (post.get("store_overrides") or {}):
        return
    extra = (post.get("add_stores") or {}).get(product["code"])
    if extra:
        product["stores"] = sorted(set(product.get("stores") or []) | set(extra), key=str.casefold)


def apply_add_stores(cfg, out_categories):
    for c in out_categories:
        for r in c["products"]:
            add_stores_to(cfg, r)


def strip_traces(cfg, html_text):
    ing_clean = clean_html(html_text)
    ing_no_traces = ing_clean
    for pattern in cfg["global_hard_reject"]["strip_before_regex"]:
        ing_no_traces = re.sub(pattern, "", ing_no_traces, flags=re.IGNORECASE)
    return ing_clean, ing_no_traces


def apply_overrides(post, code, p, set_name):
    if code in (post.get("brand_overrides") or {}):
        p["brands"] = list(post["brand_overrides"][code])
    if code in (post.get("name_overrides") or {}):
        set_name(post["name_overrides"][code])
    if code in (post.get("quantity_overrides") or {}):
        p["quantity"] = post["quantity_overrides"][code]
    if code in (post.get("store_url_overrides") or {}):
        p["store_url"] = post["store_url_overrides"][code]
    if code in (post.get("store_overrides") or {}):
        p["stores"] = list(post["store_overrides"][code])


def apply_tier_post_rules(cat_post, target, ing_no_traces, display_name, stats):
    """Apply upgrade_to_limpio_if and all matching force_con_matiz caveats without losing compound caveats."""
    search = lambda pattern, text: re.search(pattern, text, flags=re.IGNORECASE)
    matiz = target.get("matiz") or ""
    if target["tier"] == "con_matiz":
        for rule in cat_post.get("upgrade_to_limpio_if", []):
            if (search(rule["matiz_match"], matiz)
                    and not (rule.get("matiz_unless") and search(rule["matiz_unless"], matiz))
                    and not (rule.get("ingredients_unless") and search(rule["ingredients_unless"], ing_no_traces))):
                target["tier"], target["matiz"] = "limpio", None
                stats["upgraded"] += 1
                break
    matched = []
    replace_existing = False
    for rule in cat_post.get("force_con_matiz", []):
        text = ing_no_traces if rule["target"] == "ingredients" else f"{display_name} {ing_no_traces}"
        if search(rule["match"], text) and not (rule.get("unless") and search(rule["unless"], text)):
            if rule["matiz"] not in matched:
                matched.append(rule["matiz"])
            if rule.get("replace_matiz_if") and search(rule["replace_matiz_if"], target.get("matiz") or ""):
                replace_existing = True
    if not matched:
        return
    combined = " · ".join(matched)
    if target["tier"] == "limpio":
        target["tier"], target["matiz"] = "con_matiz", combined
        stats["downgraded"] += 1
    elif not target.get("matiz") or replace_existing:
        target["matiz"] = combined
    else:
        existing = target["matiz"]
        extras = [m for m in matched if m.lower() not in existing.lower()]
        if extras:
            target["matiz"] = " · ".join([existing, *extras])


def apply_post_rules(cfg, category_id, approved, stats):
    """Reglas deterministas finales (post_rules del config): descartes, subidas a limpio y bajadas a con_matiz."""
    post = cfg.get("post_rules") or {}
    cat_post = (post.get("by_category") or {}).get(category_id) or {}
    discard_codes = set(post.get("discard_codes") or []) | set(cat_post.get("discard_codes") or [])
    search = lambda pattern, text: re.search(pattern, text, flags=re.IGNORECASE)
    for item in list(approved):
        p = item["product"]
        add_stores_to(cfg, p)
        apply_overrides(post, p["code"], p, lambda name: item.__setitem__("display_name", name))
        _, ing_no_traces = strip_traces(cfg, p["ingredients_text"])
        name_brand = f"{item['display_name']} {' '.join(p['brands'])}"
        matiz = item.get("matiz") or ""
        label = f"{p['code']} · {item['display_name']}"
        why = "código excluido" if p["code"] in discard_codes else None
        if not why:
            for pattern in post.get("discard_if_ingredients_match", []) + cat_post.get("discard_if_ingredients_match", []):
                if search(pattern, ing_no_traces):
                    why = "ingredientes"
        if not why and any(search(pt, name_brand) for pt in post.get("discard_if_name_or_brand_match", [])):
            why = "nombre/marca"
        if not why and any(search(pt, f"{item['display_name']} {ing_no_traces}")
                           for pt in cat_post.get("discard_if_name_or_ingredients_match", [])):
            why = "nombre/ingredientes"
        if not why and any(search(pt, matiz) for pt in post.get("discard_if_matiz_match", [])):
            why = "matiz"
        if why:
            approved.remove(item)
            stats["dropped"] += 1
            log(f"   post_rules DESCARTADO ({why}): {label}")
            continue
        apply_tier_post_rules(cat_post, item, ing_no_traces, item["display_name"], stats)


def mercadona_check(cfg, system_prompt, category_entries, cache, refresh_llm, stats):
    """Contrasta con la web de Mercadona los aprobados de todas las categorías (modifica category_entries)."""
    for entry in category_entries:
        category, approved = entry["category"], entry["approved"]
        for item in list(approved):
            p = item["product"]
            product_id = mercadona_product_id(cfg, p)
            if not product_id:
                continue
            label = f"{p['code']} · {item['display_name']}"
            status, data = mercadona_fetch(cfg, product_id)
            if status == "gone" or (status == "ok" and data.get("published") is False):
                approved.remove(item)
                stats["discontinued"] += 1
                log(f"   Mercadona RETIRADO: {label} (id {product_id})")
                continue
            if status == "error":
                log(f"   AVISO Mercadona {product_id}: {data}; se mantiene la ficha de OFF")
                stats["unreachable"] += 1
                continue
            live_ean = str(data.get("ean") or "").strip()
            if live_ean and p["code"].isdigit() and live_ean != p["code"]:
                log(f"   AVISO Mercadona {product_id}: EAN {live_ean} != {p['code']}; se mantiene la ficha de OFF")
                stats["unreachable"] += 1
                continue
            stats["checked"] += 1
            photos = data.get("photos") or []
            official_img = (photos[0].get("regular") if photos and isinstance(photos[0], dict) else None)                 or data.get("thumbnail")
            if official_img:
                p["image_url"] = official_img
            item["mercadona_url"] = data.get("share_url")
            unit_price = ((data.get("price_instructions") or {}).get("unit_price"))
            try:
                item["price_eur"] = float(unit_price) if unit_price is not None else None
            except (TypeError, ValueError):
                item["price_eur"] = None
            live_ingredients = clean_html((data.get("nutrition_information") or {}).get("ingredients") or "").strip()
            if not live_ingredients or norm_text(live_ingredients) == norm_text(p["ingredients_text"]):
                continue
            reason = prefilter_reason(cfg, category, p, live_ingredients, check_dates=False)
            if reason:
                approved.remove(item)
                stats["dropped"] += 1
                log(f"   Mercadona DESCARTADO (pre-filtro: {reason}): {label}")
                continue
            live_p = dict(p, ingredients_text=live_ingredients)
            r = classify(cfg, system_prompt, category, [live_p], cache, refresh_llm)[p["code"]]
            if r["tier"] == "descartar":
                approved.remove(item)
                stats["dropped"] += 1
                log(f"   Mercadona DESCARTADO (Haiku: {r.get('motivo')}): {label}")
                continue
            if r["tier"] != item["tier"] or (r.get("matiz") or None) != (item["matiz"] or None):
                stats["updated"] += 1
                log(f"   Mercadona ACTUALIZADO: {label}: {item['tier']}/{item['matiz']} -> "
                    f"{r['tier']}/{r.get('matiz')}")
            item.update(tier=r["tier"], matiz=r.get("matiz"), motivo=r.get("motivo"),
                        ingredients_source="mercadona_live")
            p["ingredients_text"] = live_ingredients


# ---------------------------------------------------------------- Paso 5: salidas

def product_record(item):
    p = item["product"]
    lm = p.get("last_modified_t")
    rec = {
        "code": p["code"], "display_name": item["display_name"], "brands": p["brands"],
        "stores": p["stores"], "quantity": p["quantity"], "tier": item["tier"],
        "matiz": item["matiz"], "motivo": item["motivo"], "ingredients_text": html.unescape(p["ingredients_text"]),
        "ingredients_source": item["ingredients_source"], "image_url": p["image_url"],
        "off_url": f"https://es.openfoodfacts.org/producto/{p['code']}",
        "last_modified": datetime.fromtimestamp(lm, tz=timezone.utc).strftime("%Y-%m-%d") if lm else None,
        "unique_scans_n": p["unique_scans_n"],
    }
    if item.get("mercadona_url"):
        rec["mercadona_url"] = item["mercadona_url"]
    if item.get("price_eur") is not None:
        rec["price_eur"] = item["price_eur"]
    return rec


def merge_curated(out_categories, curated, split_rules=None):
    """Fusiona la selección curada: categorías extra al final y productos por category_id (el curado manda)."""
    known = {c["id"]: c for c in out_categories}
    for extra in curated.get("extra_categories", []):
        if extra["id"] in known:
            known[extra["id"]]["name"] = extra["name"]
            known[extra["id"]]["discard_summary"] = extra.get("discard_summary", "")
            continue
        category = {"id": extra["id"], "name": extra["name"],
                    "discard_summary": extra.get("discard_summary", ""),
                    "counts": {"off_unique": 0, "prefilter_passed": 0, "sent_to_llm": 0, "llm_discarded": 0},
                    "products": []}
        # Las categorías nuevas van delante de las de siempre del final (despensa-amazon y libros).
        tail = next((i for i, c in enumerate(out_categories) if c["id"] == "despensa-amazon"), None)
        after = next((i for i, c in enumerate(out_categories) if c["id"] == extra.get("after_category")), None)
        if after is not None:
            out_categories.insert(after + 1, category)
        elif extra["id"] in ("despensa-amazon", "libros") or tail is None:
            out_categories.append(category)
        else:
            out_categories.insert(tail, category)
        known[extra["id"]] = category
    for rule in split_rules or []:
        source, target = known.get(rule["from"]), known.get(rule["to"])
        if source is None or target is None:
            continue
        keep = set(rule.get("keep_codes") or [])
        present = {p["code"] for p in target["products"]}
        moved = [p for p in source["products"] if p["code"] not in keep]
        source["products"] = [p for p in source["products"] if p["code"] in keep]
        target["products"].extend(p for p in moved if p["code"] not in present)
    # La revisión vale para esta receta, no para cualquier reformulación con el mismo EAN.
    reviews = curated.get("reviewed_notes", {})
    for category in out_categories:
        for rec in category["products"]:
            ingredients = format_ingredients(rec.get("ingredients_text") or "")
            note = reviews.get(ingredients_key(category["id"], rec["code"], ingredients))
            if not note or rec["tier"] not in ("limpio", "con_matiz"):
                continue
            if "motivo" in note:
                rec["motivo"] = note["motivo"]
            if "matiz" in note:
                rec["matiz"] = note["matiz"]
                rec["tier"] = "con_matiz" if rec["matiz"] else "limpio"
    by_id = {c["id"]: c for c in out_categories}
    added = 0
    for item in curated.get("products", []):
        category = by_id.get(item.get("category_id"))
        if category is None:
            log(f"   AVISO curado {item.get('code')}: categoría '{item.get('category_id')}' no presente; se ignora")
            continue
        rec = {k: v for k, v in item.items() if k != "category_id"}
        rec.setdefault("brands", [])
        rec.setdefault("stores", [])
        rec.setdefault("quantity", "")
        rec.setdefault("matiz", None)
        rec.setdefault("image_url", None)
        rec.setdefault("ingredients_source", "curated")
        rec.setdefault("unique_scans_n", 0)
        for other in out_categories:
            other["products"] = [p for p in other["products"] if p["code"] != rec["code"]]
        category["products"].append(rec)
        added += 1
    return added


def format_ingredients(text):
    """Deja el texto de ingredientes limpio: sin _alérgenos_ de OFF, saltos de línea, espacios dobles ni MAYÚSCULAS."""
    if not text:
        return text
    text = re.sub(r"_([^_]+)_", r"\1", text).replace("_", "")
    text = re.sub(r"\s+", " ", text).strip()
    text = re.sub(r"\s+([,.;:)])", r"\1", text)
    text = re.sub(r"\(\s+", "(", text)
    text = re.sub(r",\s*$", ".", text)
    if len(text) >= 15 and text == text.upper() and re.search(r"[A-ZÁÉÍÓÚÑ]", text):
        text = re.sub(r"(^|\.\s+)([a-záéíóúñ])", lambda m: m.group(1) + m.group(2).upper(), text.lower())
        text = re.sub(r"\b(aove|uht|dop|igp|ue|mg)\b", lambda m: m.group(1).upper(), text)
        text = re.sub(r"\be-(\d+[a-z]?)\b", lambda m: "E-" + m.group(1), text)
        text = re.sub(r"\bespaña\b", "España", text)
        text = re.sub(r"\bfrancia\b", "Francia", text)
        text = re.sub(r"\bitalia\b", "Italia", text)
    first = re.search(r"[A-Za-zÁÉÍÓÚÑáéíóúñ]", text)
    if first and text[first.start()].islower() and not text[:first.start()].strip("(¿¡\"' "):
        text = text[:first.start()] + text[first.start()].upper() + text[first.start() + 1:]
    return text


BRAND_CANONICAL = {
    "mercadona": "Mercadona", "hacendado": "Hacendado", "dia": "Dia", "dia retail espana s.a.u.": "Dia",
    "carrefour": "Carrefour", "carrefour france": "Carrefour", "centros comerciales carrefour s.a.": "Carrefour", "carrefour-bio": "Carrefour Bio",
    "eroski": "Eroski", "eroski s.coop.": "Eroski", "auchan": "Auchan", "auchan-bio": "Auchan Bio", "aldi": "Aldi",
    "lidl": "Lidl", "consum": "Consum", "alcampo": "Alcampo", "el corte ingles": "El Corte Inglés", "milbona": "Milbona",
    "milsani": "Milsani", "gutbio": "GutBio", "flete": "Flete", "solevita": "Solevita", "kerrygold": "Kerrygold",
    "president": "Président", "lactalis beurres cremes": "Président", "danone s.a.": "Danone", "danone": "Danone",
    "calidad pascual s.a.": "Pascual", "capsa food": "Central Lechera Asturiana", "arla foods a.m.b.a": "Arla",
    "lactalis nestle p.l.r.i. s.a.": "Lactalis Nestlé",
}
BRAND_OMIT_IF_OTHER = {"congelados de navarra s.a.u."}
BRAND_SMALL_WORDS = {"de", "del", "la", "las", "los", "y", "en"}
BRAND_COMPANY_SUFFIX = re.compile(r"\s+(?:S\.?\s?A\.?\s?U\.?|S\.?\s?L\.?\s?U\.?|S\.?\s?L\.?|S\.?\s?A\.?|S\.?\s?COOP\.?)$", re.IGNORECASE)


def _fold(text):
    return "".join(ch for ch in unicodedata.normalize("NFKD", text) if not unicodedata.combining(ch)).lower().strip()


def _title_brand(text):
    words = text.split()
    return " ".join(w.lower() if i and w.lower() in BRAND_SMALL_WORDS else w[:1].upper() + w[1:].lower()
                    for i, w in enumerate(words))


def format_brands(brands):
    """Marcas legibles: nombres canónicos de OFF, sin slugs en minúsculas ni razones sociales en mayúsculas."""
    result, omitted, seen = [], [], set()
    for raw in brands or []:
        name = (raw or "").strip()
        if not name:
            continue
        key = _fold(name)
        if key in BRAND_OMIT_IF_OTHER:
            omitted.append(_title_brand(BRAND_COMPANY_SUFFIX.sub("", name)))
            continue
        if key in BRAND_CANONICAL:
            name = BRAND_CANONICAL[key]
        elif re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)+", name):
            name = _title_brand(name.replace("-", " "))
        elif name == name.lower():
            name = _title_brand(name)
        elif name == name.upper() and len(name) > 4:
            name = _title_brand(BRAND_COMPANY_SUFFIX.sub("", name).strip())
        if _fold(name) not in seen:
            seen.add(_fold(name))
            result.append(name)
    return result or [o for o in omitted if o][:1]


def format_quantity(quantity):
    """Cantidades homogéneas: '250 g', '1 kg', '1 L', '6 × 125 g'; respeta textos como '440 págs.' o '250 W · E27'."""
    if not quantity:
        return quantity
    q = re.sub(r"\s+", " ", quantity.replace("\u212e", " ")).strip()
    if not re.search(r"[A-Za-zÁÉÍÓÚáéíóúñ]{3,}\.$", q):
        q = re.sub(r"[.,;]+$", "", q).strip()
    q = re.sub(r"(\d)\s*[xX]\s*(\d)", r"\1 × \2", q)
    q = re.sub(r"(\d)\s*(?:grs?)\b\.?", r"\1 g", q, flags=re.IGNORECASE)
    q = re.sub(r"(\d)\s*g\b", r"\1 g", q, flags=re.IGNORECASE)
    q = re.sub(r"(\d)\s*(?:kg|k)\b", r"\1 kg", q, flags=re.IGNORECASE)
    q = re.sub(r"(\d)\s*(?:l|lt|litros?)\b", r"\1 L", q, flags=re.IGNORECASE)
    q = re.sub(r"(\d)\s*ml\b", r"\1 ml", q, flags=re.IGNORECASE)
    q = re.sub(r"(\d)\s*cl\b", r"\1 cl", q, flags=re.IGNORECASE)
    return re.sub(r"\s+", " ", q).strip()


def group_variants(cfg, category_id, products):
    """Junta variantes de un mismo producto (p. ej. Sin sal | Con sal) en una sola ficha con `variants`."""
    for group in (cfg.get("post_rules") or {}).get("variant_groups") or []:
        if group["category_id"] != category_id:
            continue
        by_code = {p["code"]: p for p in products}
        found = [v for v in group["variants"] if v["code"] in by_code]
        if len(found) < 2 or group["primary_code"] not in by_code:
            continue
        variants = [{**by_code[v["code"]], "label": v["label"]} for v in found]
        primary = by_code[group["primary_code"]]
        primary["name"] = group["name"]
        primary["stores"] = sorted({s for v in variants for s in v["stores"]})
        primary["variants"] = variants
        secondary = {v["code"] for v in found} - {group["primary_code"]}
        products = [p for p in products if p["code"] not in secondary]
    return products


def publish_catalog(cfg, catalog):
    """El JSON compacto que carga el navegador: sin precios ni métricas internas."""
    counts, categories = defaultdict(int), []
    for c in catalog["categories"]:
        products = []
        for r in c["products"]:
            products.append({
                "code": r["code"], "name": r["display_name"], "brands": format_brands(r["brands"]),
                "stores": list(((cfg.get("post_rules") or {}).get("store_overrides") or {}).get(r["code"]) or r["stores"]),
                "quantity": format_quantity(r.get("quantity") or ""), "tier": r["tier"], "matiz": r.get("matiz"),
                "motivo": r.get("motivo"),
                "ingredients": r.get("ingredients_text") if c["id"] == "libros" else format_ingredients(r.get("ingredients_text")),
                "source": r.get("ingredients_source"), "image": r.get("image_url"),
                "off_url": r.get("off_url"),
                "store_url": ((cfg.get("post_rules") or {}).get("store_url_overrides") or {}).get(r["code"]) or r.get("store_url") or r.get("mercadona_url"),
                "amazon_url": r.get("amazon_url"), "updated": r.get("last_modified")})
        products = group_variants(cfg, c["id"], products)
        for p in products:
            for s in p["stores"]:
                counts[s] += 1
        categories.append({"id": c["id"], "name": c["name"], "discard_summary": c["discard_summary"],
                           "products": products})
    stores = sorted(counts, key=lambda s: (s == GENERIC_STORE, -counts[s], s))
    return {"generated_at": catalog["generated_at"],
            "country": {"code": cfg["country"]["code"], "name": cfg["country"]["name"]},
            "stores": stores, "categories": categories}


def save_compact_json(path, data):
    _atomic_write_json(path, data, separators=(",", ":"))


class NetError(Exception):
    """Fallo de red o respuesta de bloqueo: no se cachea como 'sin foto' porque puede ser pasajero."""


def safe_url(url):
    return urllib.parse.quote(url, safe=":/%?&=+,;@~!$'()*#")


def is_cert_error(error):
    reason = getattr(error, "reason", None)
    return (isinstance(error, ssl.SSLCertVerificationError) or isinstance(reason, ssl.SSLCertVerificationError)
            or "CERTIFICATE_VERIFY_FAILED" in str(error))


def curl_run(url, headers=None, timeout=15, body=True, byte_range=None):
    """curl con la verificación TLS normal (SChannel en Windows): solo se usa si urllib no valida el certificado."""
    exe = shutil.which("curl.exe") or shutil.which("curl")
    if not exe:
        raise NetError("curl no disponible")
    args = [exe, "-sS", "-L", "--max-time", str(timeout), "-A", BROWSER_UA]
    for key, value in (headers or {}).items():
        args += ["-H", f"{key}: {value}"]
    if byte_range:
        args += ["-r", byte_range]
    args += ["-o", "-" if body else os.devnull, "-w", "\n%{http_code}", safe_url(url)]
    try:
        out = subprocess.run(args, capture_output=True, timeout=timeout + 5).stdout
    except (subprocess.SubprocessError, OSError) as e:
        raise NetError(str(e)) from None
    text, _, code = out.decode("utf-8", "ignore").rpartition("\n")
    if not code.strip().isdigit() or code.strip() == "000":
        raise NetError("curl sin respuesta")
    return int(code), text


def http_get_text(url, headers=None, timeout=15):
    """(estado HTTP, texto). Usa urllib y, solo si no valida el certificado, curl (sin desactivar nunca la verificación)."""
    req = urllib.request.Request(safe_url(url), headers={"User-Agent": BROWSER_UA, **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, resp.read().decode("utf-8", "ignore")
    except urllib.error.HTTPError as e:
        return e.code, ""
    except (urllib.error.URLError, ssl.SSLError, TimeoutError, ConnectionError, OSError) as e:
        if is_cert_error(e):
            return curl_run(url, headers, timeout)
        raise NetError(str(e)) from None


def official_image_ok(url):
    """True si la foto existe (HEAD; si el CDN lo bloquea, GET leyendo solo el inicio). Fallo de red: NetError."""
    for method in ("HEAD", "GET"):
        req = urllib.request.Request(safe_url(url), method=method, headers={"User-Agent": BROWSER_UA})
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                if method == "GET":
                    resp.read(1024)
                return resp.status == 200
        except urllib.error.HTTPError as e:
            if e.code in (403, 405) and method == "HEAD":
                continue
            return False
        except (urllib.error.URLError, ssl.SSLError, TimeoutError, ConnectionError, OSError) as e:
            if is_cert_error(e):
                status, _ = curl_run(url, timeout=15, body=False, byte_range="0-1023")
                return status in (200, 206)
            raise NetError(str(e)) from None
    return False


# ---- Comparación de productos (para fuentes sin EAN: Aldi y fichas de Alcampo sin EAN) ----

STOPWORDS = {"de", "la", "el", "los", "las", "con", "sin", "en", "y", "para", "del", "al", "un", "una", "por", "a",
             "aldi", "alcampo", "auchan", "producto", "ud", "uds", "pack"}
ALDI_PRIVATE_BRANDS = {"milsani", "gut bio", "gutbio", "moser roth", "choceur", "deluxe", "mamia", "lacura", "nur nur",
                       "tandil", "bio", "mccaffrey", "cucina", "grandessa", "gran bodega", "ocean sea", "las cuarenta"}
FLAVORS = ("fresa", "vainilla", "chocolate", "limon", "naranja", "coco", "pina", "platano", "melocoton", "cafe",
           "caramelo", "natural", "griego", "frambuesa", "arandano", "mango", "avellana", "nata", "yogur")
ANIMALS = ("cabra", "oveja")
UNIT_FACTOR = {"kg": 1000, "g": 1, "gr": 1, "ml": 1, "cl": 10, "dl": 100, "l": 1000}


def norm_words(text):
    text = unicodedata.normalize("NFD", (text or "").lower()).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9%]+", " ", text).strip()


def stem_word(word):
    return word[:-1] if len(word) > 3 and word.endswith("s") else word


def significant_tokens(text):
    return {stem_word(t) for t in norm_words(re.sub(r"\(.*?\)", " ", text)).split() if t not in STOPWORDS and len(t) > 1}


def main_noun(text):
    for token in norm_words(re.sub(r"\(.*?\)", " ", text)).split():
        if token not in STOPWORDS and len(token) >= 3:
            return stem_word(token)
    return None


def parse_quantity(text):
    t = unicodedata.normalize("NFD", (text or "").lower().replace("×", "x")).encode("ascii", "ignore").decode()
    t = re.sub(r"(\d),(\d)", r"\1.\2", t)
    t = re.sub(r"[^a-z0-9.%]+", " ", t).strip()
    m = re.search(r"(\d+)\s*x\s*(\d+(?:\.\d+)?)\s*(kg|gr?|ml|cl|dl|l)\b", t)
    count = 1
    if m:
        count, value, unit = int(m.group(1)), float(m.group(2)), m.group(3)
    else:
        m = re.search(r"(\d+(?:\.\d+)?)\s*(kg|gr?|ml|cl|dl|l)\b", t)
        if not m:
            return None
        value, unit = float(m.group(1)), m.group(2)
    return ("mass" if unit in ("kg", "g", "gr") else "volume"), value * UNIT_FACTOR[unit] * count


def quantities_compatible(a, b):
    qa, qb = parse_quantity(a), parse_quantity(b)
    if not qa or not qb:
        return True
    return qa[0] == qb[0] and abs(qa[1] - qb[1]) <= 0.10 * max(qa[1], qb[1])


def modifier_profile(text):
    t = " " + norm_words(text) + " "
    fat = "semi" if re.search(r"semidesnatad", t) else "desnatada" if re.search(r"desnatad|\b0%", t) else \
        "entera" if re.search(r"\bentera\b", t) else None
    animals = {a for a in ANIMALS if f" {a} " in t} or {"vaca"}
    return {
        "salt": "sin" if " sin sal " in t else "con" if " con sal " in t else None,
        "fat": fat,
        "lactose": " sin lactosa " in t,
        "bio": bool(re.search(r"\b(bio|ecologic\w*|organic\w*)\b", t)),
        "nosugar": bool(re.search(r"sin azucar", t)),
        "integral": " integral " in t,
        "flavors": {stem_word(f) for f in FLAVORS if re.search(rf"\b{f}s?\b", t)},
        "animals": animals,
    }


def modifiers_conflict(a, b):
    pa, pb = modifier_profile(a), modifier_profile(b)
    if pa["salt"] and pb["salt"] and pa["salt"] != pb["salt"]:
        return True
    if pa["fat"] and pb["fat"] and pa["fat"] != pb["fat"]:
        return True
    for key in ("lactose", "bio", "nosugar", "integral"):
        if pa[key] != pb[key]:
            return True
    return pa["flavors"] != pb["flavors"] or pa["animals"] != pb["animals"]


NOISE_TOKENS = {"uht", "pasteurizada", "pasteurizado", "tradicional", "clasica", "clasico", "original", "fresca", "fresco"}


def same_product(r, title, page_text=""):
    """Criterio estricto para fichas sin EAN: mismas palabras clave (sin contar la marca), sin modificadores
    contrarios y cantidad dentro del ±10 %."""
    name = r["display_name"]
    noun = main_noun(name)
    if not noun or noun != main_noun(title):
        return False
    brand_tokens = set()
    for b in r.get("brands") or []:
        brand_tokens |= significant_tokens(b)
    mine = significant_tokens(name) - brand_tokens - NOISE_TOKENS
    theirs = significant_tokens(title) - brand_tokens - NOISE_TOKENS
    if not mine or mine != theirs:
        return False
    if modifiers_conflict(name, title):
        return False
    quantity_title = title if parse_quantity(title) else page_text[:600]
    return quantities_compatible(r.get("quantity") or "", quantity_title)


def strip_tags(html_text):
    cleaned = re.sub(r"<script.*?</script>|<style.*?</style>", " ", html_text, flags=re.S)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", cleaned))).strip()


# ---- Fuentes por EAN con API (Consum, BM) o búsqueda web (Eroski, Caprabo) ----

def source_api(store, api, host, r):
    status, text = http_get_text(api.format(code=r["code"]), {"Accept": "application/json"})
    time.sleep(0.08)
    if status in (400, 404):
        return None
    if status != 200:
        raise NetError(f"HTTP {status}")
    for prod in json.loads(text).get("products") or []:
        if str(prod.get("ean") or "").strip() != r["code"]:
            continue
        candidates = [m.get("url") if isinstance(m, dict) else m for m in (prod.get("media") or [])]
        candidates.append((prod.get("productData") or {}).get("imageURL"))
        url = next((u for u in candidates if isinstance(u, str) and u.startswith(host)), None)
        page = (prod.get("productData") or {}).get("url")
        if url and official_image_ok(url):
            return {"url": url, "store": store, "page_url": page if isinstance(page, str) and page.startswith("https://") else None}
    return None


def source_html(store, search_url, image_pattern, image_base, site, r):
    """Eroski y Caprabo: se busca el EAN en su web y solo se acepta si sale UN único producto."""
    status, text = http_get_text(search_url.format(code=r["code"]), timeout=15)
    time.sleep(0.10)
    if status in (400, 404):
        return None
    if status != 200:
        raise NetError(f"HTTP {status}")
    ids = list(dict.fromkeys(re.findall(image_pattern, text)))
    if len(ids) != 1:
        return None
    page = None
    link = re.search(rf'href="(https://{re.escape(site)}(?::443)?/+es/productdetail/{ids[0]}-[^"?]*)', text)
    if link:
        page = link.group(1).replace(":443/", "/")
    for url in (f"{image_base}{ids[0]}_x.jpg", f"{image_base}{ids[0]}.jpg"):
        if official_image_ok(url):
            return {"url": url, "store": store, "page_url": page}
    return None


# ---- Aldi (sitemap + ficha + Scene7) ----

ALDI_SITEMAP = "https://www.aldi.es/sitemaps/.aldi-nord-sitemap-products.xml"
ALCAMPO_SITEMAPS = ("https://www.compraonline.alcampo.es/sitemaps/sitemap-products-part1.xml",
                    "https://www.compraonline.alcampo.es/sitemaps/sitemap-products-part2.xml")
BONPREU_SITEMAPS = ("https://www.compraonline.bonpreuesclat.cat/sitemaps/sitemap-products-part1.xml",)
SITEMAP_INDEXES = {}


def cached_sitemap(name, urls, cache_dir, with_images=False):
    """Lista de [url, imagen] de un sitemap de productos, cacheada en disco."""
    if name in SITEMAP_INDEXES:
        return SITEMAP_INDEXES[name]
    path = os.path.join(cache_dir, f"{name}_sitemap.json")
    entries = load_json(path, None)
    if entries is None:
        entries = []
        for url in urls:
            status, text = http_get_text(url, timeout=120)
            if status != 200:
                raise NetError(f"sitemap {name}: HTTP {status}")
            if with_images:
                entries += [[m.group(1), m.group(2)] for m in re.finditer(
                    r"<loc>([^<]+)</loc>\s*<image:image>\s*<image:loc>([^<]+)</image:loc>", text)]
            else:
                entries += [[u, None] for u in re.findall(r"<loc>([^<]+)</loc>", text)]
        save_json(path, entries)
    SITEMAP_INDEXES[name] = entries
    return entries


def product_query_tokens(r):
    brand_tokens = set()
    for b in r.get("brands") or []:
        brand_tokens |= significant_tokens(b)
    return significant_tokens(r["display_name"]) | brand_tokens


def top_slugs(entries, slug_of, r, limit, bonus_tokens=(), require_brand=False):
    """Los `limit` mejores candidatos por solapamiento de palabras, exigiendo el sustantivo principal en el slug."""
    wanted = product_query_tokens(r)
    noun = main_noun(r["display_name"])
    brand_tokens = set()
    if require_brand:
        for b in r.get("brands") or []:
            brand_tokens |= significant_tokens(b) - {"bio", "eco", "ecologico"}
    scored = []
    for entry in entries:
        slug = {stem_word(t) for t in norm_words(slug_of(entry[0])).split()}
        if noun not in slug or (brand_tokens and not brand_tokens & slug):
            continue
        score = len(wanted & slug) + sum(2 for b in bonus_tokens if b in slug)
        if score:
            scored.append((score, entry))
    scored.sort(key=lambda s: -s[0])
    return [entry for _, entry in scored[:limit]]


def aldi_slug(url):
    return re.sub(r"-\d+\.html$", "", url.rsplit("/", 1)[-1]).replace("-", " ")


def source_aldi(cache_dir, r):
    entries = cached_sitemap("aldi", (ALDI_SITEMAP,), cache_dir)
    for url, _ in top_slugs(entries, aldi_slug, r, 5):
        status, text = http_get_text(url, timeout=20)
        time.sleep(0.12)
        if status != 200:
            continue
        h1 = re.search(r"<h1[^>]*>(.*?)</h1>", text, re.S)
        og = re.search(r'<meta[^>]+property="og:image"[^>]+content="([^"]+)"', text)
        if not h1 or not og or "scene7.com" not in og.group(1):
            continue
        title = strip_tags(h1.group(1))
        visible = strip_tags(text)
        after = visible.find(title)
        page_text = visible[after:after + 700] if after >= 0 else visible[:700]
        if not same_product(r, title, page_text):
            continue
        private = [b for b in r.get("brands") or [] if "aldi" not in norm_words(b) and norm_words(b) not in ALDI_PRIVATE_BRANDS]
        if private and not any(norm_words(b) in norm_words(visible) for b in private):
            continue
        image = og.group(1).split("?")[0] + "?bfc=on&wid=768&fmt=webp-alpha"
        if official_image_ok(image):
            log(f"   MATCH aldi: {r['code']} | {r['display_name']} -> {title} | {url}")
            return {"url": image, "store": "Aldi", "page_url": url}
    return None


# ---- Alcampo y Bonpreu (sitemap con fotos + EAN en la ficha SSR) ----

BLOCKED_SOURCES = {}
EAN_LIKE = re.compile(r"(?<!\d)\d{13}(?!\d)")
SITEMAP_MATCHES = {"alcampo": 0, "bonpreu": 0}


def shop_slug(url):
    return re.sub(r"/\d+$", "", url.split("/products/", 1)[-1]).replace("-", " ")


def source_compraonline(name, urls, store, base_host, cache_dir, r, limit):
    entries = cached_sitemap(name, urls, cache_dir, with_images=True)
    is_auchan = any(re.search(r"auchan|alcampo", norm_words(b)) for b in r.get("brands") or [])
    secondary_allowed = name == "alcampo" and "Alcampo" in r["stores"] and is_auchan
    code_pattern = re.compile(rf"(?<!\d){re.escape(r['code'])}(?!\d)")
    for url, image in top_slugs(entries, shop_slug, r, limit, ("auchan", "alcampo") if is_auchan else (), True):
        status, text = http_get_text(url, {"Accept": "text/html", "Accept-Language": "es-ES,es;q=0.9"}, timeout=25)
        time.sleep(0.35)
        if status in (202, 403, 429):
            BLOCKED_SOURCES[name] = BLOCKED_SOURCES.get(name, 0) + 1
            raise NetError(f"{name}: bloqueo HTTP {status}")
        BLOCKED_SOURCES[name] = 0
        if status != 200:
            continue
        exact = bool(code_pattern.search(text))
        rule = "EAN"
        if not exact:
            has_ean_like = any(not m.startswith(("17", "18")) for m in EAN_LIKE.findall(text))
            if not secondary_allowed or has_ean_like:
                continue
            h1 = re.search(r"<h1[^>]*>(.*?)</h1>", text, re.S)
            title = strip_tags(h1.group(1)) if h1 else ""
            if not title or not re.search(r"auchan|alcampo", norm_words(title + " " + shop_slug(url))):
                continue
            if not same_product(r, title, title):
                continue
            rule = "título"
        candidates = [image] + ([image.replace("500x500", "300x300")] if image and "500x500" in image else [])
        photo = next((c for c in candidates if c and official_image_ok(c)), None)
        if photo:
            SITEMAP_MATCHES[name] += 1
            log(f"   MATCH {name} ({rule}): {r['code']} | {r['display_name']} | {url}")
            return {"url": photo, "store": store, "page_url": url}
    return None


# ---- Orquestación ----

PACKSHOT_SOURCES = ("consum", "bm", "eroski", "caprabo", "alcampo", "bonpreu")
LEGACY_TRIED = ["consum", "bm", "eroski", "caprabo"]


def run_source(source, cache_dir, r):
    if BLOCKED_SOURCES.get(source, 0) >= 3:
        raise NetError(f"{source} bloqueado en esta ejecución")
    if source == "aldi":
        return source_aldi(cache_dir, r)
    if source in ("consum", "bm"):
        store, api, host = next(p for p in PACKSHOT_APIS if p[0].lower() == source)
        return source_api(store, api, host, r)
    if source in ("eroski", "caprabo"):
        store, search_url, pattern, base = next(s for s in HTML_PACKSHOT_SITES if (s[0] or "caprabo").lower() == source)
        return source_html(store, search_url, pattern, base, "supermercado.eroski.es" if store else "www.capraboacasa.com", r)
    if source == "alcampo":
        return source_compraonline("alcampo", ALCAMPO_SITEMAPS, "Alcampo", "www.compraonline.alcampo.es", cache_dir, r, 4)
    return source_compraonline("bonpreu", BONPREU_SITEMAPS, None, "www.compraonline.bonpreuesclat.cat", cache_dir, r, 3)


WARNINGS = {"shown": 0}


def warn(message):
    WARNINGS["shown"] += 1
    if WARNINGS["shown"] <= 8:
        log(f"   AVISO {message}")


def source_of_entry(entry):
    url = entry.get("url") or ""
    for name, host in PHOTO_ORIGINS:
        if url.startswith(host) and name.lower() in PACKSHOT_SOURCES + ("aldi",):
            return name.lower()
    return None


def source_order(r):
    order = list(PACKSHOT_SOURCES)
    if "Alcampo" in r["stores"]:
        order.remove("alcampo")
        order.insert(0, "alcampo")
    if "Aldi" in r["stores"]:
        order.insert(0, "aldi")
    return order


def has_store_link(r):
    return bool(r.get("store_url") or r.get("mercadona_url"))


def mercadona_index(cfg_live, cache_dir):
    """Índice [{id, name, thumbnail}] de todos los productos del catálogo online de Mercadona (cacheado)."""
    path = os.path.join(cache_dir, "mercadona_index.json")
    cached = load_json(path, None)
    if cached:
        return cached
    headers = {"User-Agent": BROWSER_UA, "Accept": "application/json"}
    base = "https://tienda.mercadona.es/api/categories/"
    index, seen = [], set()
    try:
        top = http_json(urllib.request.Request(f"{base}?lang=es&wh=mad1", headers=headers), timeout=30)
        for group in top.get("results", []):
            for sub in group.get("categories", []):
                time.sleep(cfg_live["request_delay_seconds"])
                detail = http_json(urllib.request.Request(f"{base}{sub['id']}/?lang=es&wh=mad1", headers=headers), timeout=30)
                for leaf in detail.get("categories", []):
                    for prod in leaf.get("products", []):
                        if prod["id"] not in seen:
                            seen.add(prod["id"])
                            index.append({"id": prod["id"], "name": prod.get("display_name") or "",
                                          "thumbnail": prod.get("thumbnail")})
    except (RuntimeError, ValueError, KeyError) as e:
        log(f"   AVISO índice Mercadona incompleto: {e}")
        return index
    save_json(path, index)
    return index


def mercadona_catalog_packshots(cfg_live, out_categories, cache_dir, cache):
    """Productos de Mercadona sin foto oficial o sin enlace de ficha: busca por nombre y acepta solo EAN exacto."""
    def needs_work(r):
        entry = cache.get(r["code"]) or {}
        no_photo = not (r.get("image_url") or "").startswith(OFFICIAL_IMAGE_HOSTS)
        lost_link = entry.get("store") == "Mercadona" and not entry.get("page_url") and not has_store_link(r)
        return no_photo or lost_link

    pending = [r for c in out_categories for r in c["products"]
               if "Mercadona" in r["stores"] and r["code"].isdigit() and needs_work(r)]
    if not pending:
        return 0
    index = mercadona_index(cfg_live, cache_dir)
    tokens = lambda text: set(norm_text(text).split())
    gained = 0
    for r in pending:
        wanted = tokens(r["display_name"])
        ranked = sorted(index, key=lambda e: (-len(wanted & tokens(e["name"])), len(e["name"])))[:5]
        for entry in ranked:
            if not wanted & tokens(entry["name"]):
                break
            status, data = mercadona_fetch({"mercadona_live_check": cfg_live}, entry["id"])
            if status != "ok" or str(data.get("ean") or "").strip() != r["code"]:
                continue
            photos = data.get("photos") or []
            url = (photos[0].get("regular") if photos and isinstance(photos[0], dict) else None) or data.get("thumbnail")
            page = f"https://tienda.mercadona.es/product/{entry['id']}/"
            if url:
                cache[r["code"]] = {"url": url, "store": "Mercadona", "page_url": page, "tried": ["mercadona"]}
                r["image_url"] = url
                if not has_store_link(r):
                    r["store_url"] = page
                gained += 1
            break
    return gained


def photo_origin(url):
    for name, host in PHOTO_ORIGINS:
        if url.startswith(host):
            return name
    if url.startswith(LOCAL_IMAGE_PREFIX):
        return "Local"
    return "OFF" if url else "sin foto"


def apply_custom_images(out_categories, img_dir="src/main/resources/static/productos/img"):
    """Fotos propias en static/productos/img/<código>.<ext>: mandan sobre OFF y sobre los packshots de las tiendas."""
    if not os.path.isdir(img_dir):
        return 0
    found = {}
    for name in os.listdir(img_dir):
        stem, ext = os.path.splitext(name)
        # La carpeta se comparte con el catálogo de EE. UU., que usa otro espacio de códigos.
        if stem.startswith("us-"):
            continue
        ext = ext.lower()
        if ext in CUSTOM_IMAGE_EXTENSIONS and (stem not in found or CUSTOM_IMAGE_EXTENSIONS.index(ext) < found[stem][0]):
            found[stem] = (CUSTOM_IMAGE_EXTENSIONS.index(ext), name)
    codes = set()
    applied = 0
    for c in out_categories:
        for r in c["products"]:
            codes.add(r["code"])
            if r["code"] in found:
                r["image_url"] = f"{LOCAL_IMAGE_PREFIX}{found[r['code']][1]}"
                applied += 1
    for stem in sorted(set(found) - codes):
        log(f"   AVISO foto local sin producto: {found[stem][1]} (ningún code {stem} en el catálogo)")
    log(f"== Fotos locales propias aplicadas: {applied}")
    return applied


def apply_packshot_entry(r, entry):
    """Aplica al producto la foto oficial, la tienda y la ficha que dice una entrada de la caché de packshots."""
    if entry.get("url"):
        r["image_url"] = entry["url"]
        if entry.get("store") and entry["store"] not in r["stores"]:
            r["stores"] = sorted([s for s in r["stores"] if s != GENERIC_STORE] + [entry["store"]])
    if entry.get("page_url") and not has_store_link(r):
        r["store_url"] = entry["page_url"]


def apply_cached_packshots(out_categories, cache_dir):
    """Sin red: reaplica lo ya guardado en packshots_cache.json (p. ej. tras fusionar los curados otra vez)."""
    cache = load_json(os.path.join(cache_dir, "packshots_cache.json"), {})
    applied = 0
    for c in out_categories:
        for r in c["products"]:
            entry = cache.get(r["code"])
            if entry:
                apply_packshot_entry(r, entry)
                applied += bool(entry.get("url"))
    log(f"== Fotos oficiales reaplicadas desde la caché: {applied}")


def packshot_enrich(cfg_live, out_categories, cache_dir, disabled=False):
    """Foto oficial de estudio y enlace directo a la ficha de la tienda cuando el producto coincide (EAN exacto)."""
    path = os.path.join(cache_dir, "packshots_cache.json")
    cache = load_json(path, {})
    queries = merc = 0
    if not disabled:
        log("== Fotos oficiales y fichas de tienda (Aldi / Consum / BM / Eroski / Caprabo / Alcampo / Bonpreu / Mercadona)")
        for c in out_categories:
            for r in c["products"]:
                code = r["code"]
                if not (code.isdigit() and len(code) >= 8):
                    continue
                has_official = (r.get("image_url") or "").startswith(OFFICIAL_IMAGE_HOSTS)
                entry = cache.get(code)
                if has_official and entry is None:
                    continue
                if entry is None:
                    entry = {"url": None, "store": None, "page_url": None, "tried": []}
                elif "tried" not in entry:
                    entry["tried"] = list(LEGACY_TRIED) if not entry.get("url") else []
                    entry.setdefault("page_url", None)
                cache[code] = entry
                if entry["url"] and not entry.get("page_url") and not entry.get("page_checked"):
                    source = source_of_entry(entry)
                    if source:
                        try:
                            refreshed = run_source(source, cache_dir, r)
                            queries += 1
                            if refreshed and refreshed.get("page_url"):
                                entry["page_url"] = refreshed["page_url"]
                            entry["page_checked"] = True
                        except NetError as e:
                            warn(f"{code} ({source}): {e}")
                    else:
                        entry["page_checked"] = True
                if not entry["url"]:
                    for source in source_order(r):
                        if source in entry["tried"]:
                            continue
                        try:
                            hit = run_source(source, cache_dir, r)
                        except NetError as e:
                            warn(f"{code} ({source}): {e}")
                            continue
                        queries += 1
                        entry["tried"].append(source)
                        if hit:
                            entry.update(hit)
                            break
                if queries and queries % 40 == 0:
                    save_json(path, cache)
                apply_packshot_entry(r, entry)
        save_json(path, cache)
        if cfg_live.get("enabled"):
            merc = mercadona_catalog_packshots(cfg_live, out_categories, cache_dir, cache)
            save_json(path, cache)
    by_origin = defaultdict(int)
    links = {"store_url": 0, "amazon_url": 0, "solo off_url": 0}
    for c in out_categories:
        for r in c["products"]:
            by_origin[photo_origin(r.get("image_url") or "")] += 1
            links["store_url" if has_store_link(r) else "amazon_url" if r.get("amazon_url") else "solo off_url"] += 1
    log(f"   consultas nuevas: {queries} · fotos de Mercadona por catálogo: {merc} · reparto de fotos: {dict(by_origin)}")
    log(f"   enlaces: {links}")


def md_cell(text):
    return str(text or "").replace("|", "/").replace("\n", " ")


def write_summary(path, catalog, store_stats, merc, post_stats, models):
    s = catalog["stats"]
    lines = [f"# Borrador del catálogo — {catalog['country']}", "",
             f"Generado: {catalog['generated_at']}", "", "## Resumen global", "",
             f"- Candidatos únicos de Open Food Facts: {s['off_unique']}",
             f"- Descartados por pre-filtro: {s['prefilter_dropped']}",
             f"- Enviados a Haiku: {s['sent_to_llm']}",
             f"- Aprobados finales: {s['approved']} (limpio: {s['limpio']}, con matiz: {s['con_matiz']}, aceptable: {s['aceptable']})",
             f"- Con imagen: {s['with_image']} de {s['approved']}", "",
             "## Por categoría", "",
             "| Categoría | OFF | Pre-filtro OK | A Haiku | Limpio | Con matiz | Aceptable | Descartados Haiku |",
             "|---|---|---|---|---|---|---|---|"]
    for c in catalog["categories"]:
        n = c["counts"]
        lines.append(f"| {c['name']} | {n['off_unique']} | {n['prefilter_passed']} | {n['sent_to_llm']} | "
                     f"{n['limpio']} | {n['con_matiz']} | {n['aceptable']} | {n['llm_discarded']} |")
    lines += ["", "## Por supermercado (aprobados)", "", "| Supermercado | Limpio | Con matiz | Aceptable | Total |", "|---|---|---|---|---|"]
    for name, v in sorted(store_stats.items(), key=lambda kv: -sum(kv[1].values())):
        lines.append(f"| {name} | {v['limpio']} | {v['con_matiz']} | {v['aceptable']} | {sum(v.values())} |")
    lines += ["", "## Contraste live con Mercadona", ""]
    if merc is None:
        lines.append("Desactivado.")
    else:
        lines += [f"- Contrastados (200 OK): {merc['checked']}", f"- Retirados / no publicados: {merc['discontinued']}",
                  f"- Descartados tras ingredientes live: {merc['dropped']}",
                  f"- Con tier/matiz actualizado: {merc['updated']}",
                  f"- Inalcanzables (se mantiene OFF): {merc['unreachable']}"]
    lines += ["", "## Post-reglas deterministas", "",
              f"- Descartados: {post_stats['dropped']}", f"- Bajados a con matiz: {post_stats['downgraded']}",
              f"- Subidos a limpio: {post_stats['upgraded']}"]
    lines += ["", f"## Consumo de tokens ({models})", ""]
    lines += [f"- {k}: {v}" for k, v in (s.get("llm_usage") or usage).items()]
    lines += ["", "## Productos aprobados", ""]
    for c in catalog["categories"]:
        lines += [f"### {c['name']} ({len(c['products'])})", ""]
        for p in c["products"]:
            lines.append(f"- [{p['tier']}] {md_cell(p['display_name'])} | {md_cell(', '.join(p['brands']))} | "
                         f"{md_cell(', '.join(p['stores']))} | {md_cell(p['matiz'] or '-')} | "
                         f"{md_cell(p['ingredients_text'])}")
        lines.append("")
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--config", default="scripts/shop_config.json")
    ap.add_argument("--out", default="data/shop/es-draft.json")
    ap.add_argument("--summary", default="data/shop/es-draft-summary.md")
    ap.add_argument("--cache-dir", default="data/shop/cache")
    ap.add_argument("--refresh-off", action="store_true", help="ignora la caché de Open Food Facts")
    ap.add_argument("--refresh-llm", action="store_true", help="ignora la caché de clasificaciones")
    ap.add_argument("--categories", help="IDs de categoría separados por comas")
    ap.add_argument("--no-mercadona-check", action="store_true", help="salta el contraste live con Mercadona")
    ap.add_argument("--no-packshot-enrich", action="store_true",
                    help="no busca fotos oficiales por EAN en Consum y BM")
    ap.add_argument("--curated", default="scripts/shop_curated_es.json",
                    help="productos curados a mano que se fusionan (se ignora si no existe)")
    ap.add_argument("--republish-draft", action="store_true",
                    help="reconstruye el catálogo desde --out (sin red ni LLM): descartes, curados y fotos locales")
    ap.add_argument("--publish", default="src/main/resources/static/productos/catalogo-es.json",
                    help="JSON compacto para la web (/productos)")
    args = ap.parse_args()

    cfg = load_json(args.config, None)
    if cfg is None:
        sys.exit(f"No existe {args.config}")
    if args.republish_draft:
        return republish_draft(cfg, args)
    if not os.environ.get("ANTHROPIC_API_KEY"):
        sys.exit("Falta ANTHROPIC_API_KEY en el entorno")
    with open(cfg["llm"]["prompt_file"], encoding="utf-8") as f:
        system_prompt = f.read()
    categories = cfg["categories"]
    if args.categories:
        wanted = {c.strip() for c in args.categories.split(",") if c.strip()}
        unknown = wanted - {c["id"] for c in categories}
        if unknown:
            sys.exit(f"Categorías desconocidas: {', '.join(sorted(unknown))}")
        categories = [c for c in categories if c["id"] in wanted]

    llm_path = os.path.join(args.cache_dir, "llm_cache.json")
    cache = load_json(llm_path, {})
    store_order = [s["name"] for s in cfg["stores"]]
    entries = []

    for category in categories:
        log(f"== {category['name']}")
        raw = fetch_category_off(cfg, category, args.cache_dir, args.refresh_off)
        products = normalize_hits(cfg, raw)
        survivors = [p for p in products if not prefilter_reason(cfg, category, p, p["ingredients_text"])]
        chosen = balanced_quota(survivors, store_order, category["max_candidates_to_llm"])
        log(f"   OFF únicos: {len(products)} · pre-filtro OK: {len(survivors)} · a Haiku: {len(chosen)}")
        results = classify(cfg, system_prompt, category, chosen, cache, args.refresh_llm)
        save_json(llm_path, cache)
        approved = []
        for p in chosen:
            r = results[p["code"]]
            if r["tier"] == "descartar":
                continue
            approved.append({"product": p, "tier": r["tier"], "matiz": r.get("matiz"),
                             "motivo": r.get("motivo"), "ingredients_source": "off",
                             "display_name": (r.get("display_name") or p["product_name"]).strip()})
        entries.append({"category": category, "approved": approved, "off_unique": len(products),
                        "prefilter_passed": len(survivors), "sent": len(chosen),
                        "llm_discarded": len(chosen) - len(approved)})
        log(f"   aprobados: {len(approved)}")

    merc = None
    if cfg["mercadona_live_check"]["enabled"] and not args.no_mercadona_check:
        log("== Contraste live con Mercadona")
        merc = {"checked": 0, "discontinued": 0, "dropped": 0, "updated": 0, "unreachable": 0}
        mercadona_check(cfg, system_prompt, entries, cache, args.refresh_llm, merc)
        save_json(llm_path, cache)
        log(f"   {merc}")

    log("== Post-reglas deterministas")
    post_stats = {"dropped": 0, "downgraded": 0, "upgraded": 0}
    for e in entries:
        apply_post_rules(cfg, e["category"]["id"], e["approved"], post_stats)
    log(f"   {post_stats}")

    out_categories = []
    totals = {"off_unique": 0, "prefilter_dropped": 0, "sent_to_llm": 0, "approved": 0, "limpio": 0, "con_matiz": 0,
              "aceptable": 0, "with_image": 0, "curated": 0}
    for e in entries:
        records = [product_record(i) for i in e["approved"]]
        counts = {"off_unique": e["off_unique"], "prefilter_passed": e["prefilter_passed"],
                  "sent_to_llm": e["sent"], "llm_discarded": e["llm_discarded"]}
        out_categories.append({"id": e["category"]["id"], "name": e["category"]["name"],
                               "discard_summary": e["category"]["discard_summary"],
                               "counts": counts, "products": records})
        totals["off_unique"] += e["off_unique"]
        totals["prefilter_dropped"] += e["off_unique"] - e["prefilter_passed"]
        totals["sent_to_llm"] += e["sent"]

    curated = load_json(args.curated, None) if args.curated else None
    if curated:
        totals["curated"] = merge_curated(out_categories, curated, (cfg.get("post_rules") or {}).get("split_categories"))
        log(f"== Curados fusionados: {totals['curated']}")
    apply_add_stores(cfg, out_categories)

    packshot_enrich(cfg["mercadona_live_check"], out_categories, args.cache_dir,
                    disabled=args.no_packshot_enrich)
    apply_custom_images(out_categories)
    finalize_catalog(cfg, args, out_categories, totals, merc, post_stats, dict(usage))


def finalize_catalog(cfg, args, out_categories, totals, merc, post_stats, llm_usage):
    """Ordena, cuenta y escribe el borrador, el resumen y el JSON publicado."""
    store_stats = defaultdict(lambda: {"limpio": 0, "con_matiz": 0, "aceptable": 0})
    for c in out_categories:
        # Las fichas manuales y los borradores antiguos no pasan por apply_post_rules.
        # Revisar un aviso mixto en vez de borrar automáticamente el resto del matiz.
        if c["id"] in ("salsas", "platos-preparados", "conservas-vegetales", "leche-yogur"):
            for r in c["products"]:
                if re.search(r"\baz[uú]car(?:es)?\b", r.get("matiz") or "", re.IGNORECASE):
                    raise ValueError(f"{r['code']}: revisar el matiz sin penalizar el azúcar: {r['matiz']}")
        c["products"].sort(key=lambda r: (TIER_ORDER.get(r["tier"], 2), -r["unique_scans_n"]))
        n_limpio, n_matiz, n_aceptable = (sum(1 for r in c["products"] if r["tier"] == t)
                                          for t in ("limpio", "con_matiz", "aceptable"))
        c["counts"].update(limpio=n_limpio, con_matiz=n_matiz, aceptable=n_aceptable)
        for r in c["products"]:
            for s in r["stores"]:
                store_stats[s][r["tier"]] += 1
        totals["approved"] += len(c["products"])
        totals["limpio"] += n_limpio
        totals["con_matiz"] += n_matiz
        totals["aceptable"] += n_aceptable
        totals["with_image"] += sum(1 for r in c["products"] if r["image_url"])
    catalog = {"generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
               "country": cfg["country"]["name"],
               "stats": {**totals, "mercadona_live": merc, "post_rules": post_stats, "llm_usage": llm_usage},
               "categories": out_categories}
    save_json(args.out, catalog)
    write_summary(args.summary, catalog, store_stats, merc, post_stats, cfg["llm"]["model"])
    if args.publish:
        save_compact_json(args.publish, publish_catalog(cfg, catalog))
        log(f"Publicado: {args.publish}")
    log(f"Hecho: {args.out} · {args.summary}")
    log(f"Totales: {totals} · tokens: {llm_usage}")


def republish_draft(cfg, args):
    """Reconstruye el catálogo desde el borrador ya generado: sin llamadas HTTP ni al LLM."""
    draft = load_json(args.out, None)
    if draft is None:
        sys.exit(f"No existe {args.out}: hay que generar el borrador primero")
    old = draft.get("stats") or {}
    post = cfg.get("post_rules") or {}
    global_discard = set(post.get("discard_codes") or [])
    out_categories = draft["categories"]
    config_categories = {c["id"]: c for c in cfg["categories"]}
    post_stats = dict(old.get("post_rules") or {"dropped": 0, "downgraded": 0, "upgraded": 0})
    search = lambda pattern, text: re.search(pattern, text, flags=re.IGNORECASE)
    removed = 0
    for c in out_categories:
        if c["id"] in config_categories:
            c["name"] = config_categories[c["id"]]["name"]
            c["discard_summary"] = config_categories[c["id"]]["discard_summary"]
        cat_post = (post.get("by_category") or {}).get(c["id"]) or {}
        discard = global_discard | set(cat_post.get("discard_codes") or [])
        ing_patterns = post.get("discard_if_ingredients_match", []) + cat_post.get("discard_if_ingredients_match", [])
        name_patterns = cat_post.get("discard_if_name_or_ingredients_match") or []
        kept = []
        for r in c["products"]:
            add_stores_to(cfg, r)
            apply_overrides(post, r["code"], r, lambda name: r.__setitem__("display_name", name))
            _, ing_no_traces = strip_traces(cfg, r.get("ingredients_text") or "")
            name_brand = f"{r['display_name']} {' '.join(r.get('brands') or [])}"
            if (r["code"] in discard
                    or any(search(pt, ing_no_traces) for pt in ing_patterns)
                    or any(search(pt, name_brand) for pt in post.get("discard_if_name_or_brand_match", []))
                    or any(search(pt, f"{r['display_name']} {ing_no_traces}") for pt in name_patterns)
                    or any(search(pt, r.get("matiz") or "") for pt in post.get("discard_if_matiz_match", []))):
                removed += 1
                continue
            apply_tier_post_rules(cat_post, r, ing_no_traces, r["display_name"], post_stats)
            kept.append(r)
        c["products"] = kept
    log(f"== Republicando el borrador: {removed} producto(s) excluido(s) por código o reglas")
    totals = {"off_unique": old.get("off_unique", 0), "prefilter_dropped": old.get("prefilter_dropped", 0),
              "sent_to_llm": old.get("sent_to_llm", 0), "approved": 0, "limpio": 0, "con_matiz": 0,
              "aceptable": 0, "with_image": 0, "curated": 0}
    curated = load_json(args.curated, None) if args.curated else None
    if curated:
        totals["curated"] = merge_curated(out_categories, curated, (cfg.get("post_rules") or {}).get("split_categories"))
        log(f"== Curados fusionados: {totals['curated']}")
    apply_add_stores(cfg, out_categories)
    apply_cached_packshots(out_categories, args.cache_dir)
    apply_custom_images(out_categories)
    finalize_catalog(cfg, args, out_categories, totals, old.get("mercadona_live"), post_stats,
                     old.get("llm_usage") or {})


if __name__ == "__main__":
    main()
