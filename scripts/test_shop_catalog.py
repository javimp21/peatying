import json
import unittest
from pathlib import Path

from build_shop_catalog import apply_post_rules, ingredients_key, merge_curated, parse_quantity


SCRIPTS = Path(__file__).resolve().parent
GUIDES = SCRIPTS.parent / "src/main/resources/static/productos"


class CatalogTest(unittest.TestCase):
    def test_review_does_not_follow_a_reformulated_barcode(self):
        recipe = "Tomate, sal, az\u00facar."
        review = {ingredients_key("salsas", "123", recipe): {"matiz": None, "motivo": "Tomate sin aditivos."}}
        for label, expected in [(recipe, "limpio"), (recipe + " E-330.", "con_matiz")]:
            product = {"code": "123", "ingredients_text": label, "tier": "con_matiz", "matiz": "E-330"}
            merge_curated([{"id": "salsas", "products": [product]}], {"reviewed_notes": review})
            self.assertEqual(product["tier"], expected)
            if expected == "con_matiz":
                self.assertEqual(product["matiz"], "E-330")

    def test_sugar_does_not_mask_an_independent_caveat(self):
        config = json.loads((SCRIPTS / "shop_config.json").read_bytes())
        for extra, expected in [("", "limpio"), (" y fibra", "con_matiz")]:
            product = {"code": "123", "brands": [], "ingredients_text": "Tomate, sal, az\u00facar" + extra}
            item = {"product": product, "display_name": "Salsa", "tier": "con_matiz",
                    "matiz": "Az\u00facar a\u00f1adido" + extra}
            approved = [item]
            apply_post_rules(config, "salsas", approved, dict(dropped=0, upgraded=0, downgraded=0))
            self.assertEqual(approved[0]["tier"], expected)

    def test_sauce_ratings_and_explanations_agree_in_both_guides(self):
        for market in ("es", "us"):
            catalog = json.loads((GUIDES / f"catalogo-{market}.json").read_bytes())
            sauces = next(c for c in catalog["categories"] if c["id"] == "salsas")
            self.assertNotIn("flag added sugar", sauces["discard_summary"].lower())
            for group in sauces["products"]:
                for product in [group, *group.get("variants", [])]:
                    with self.subTest(market=market, code=product["code"]):
                        self.assertEqual(product["tier"] == "limpio", not product.get("matiz"))
                        self.assertNotRegex(product.get("matiz") or "", r"(?i)\b(az[u\u00fa]car(?:es)?|sugars?)\b")
                        self.assertNotRegex(product["motivo"], r"(?i)az[u\u00fa]car es un matiz|sugar is a caveat")

    def test_parse_quantity_decimals_and_multipacks(self):
        self.assertEqual(parse_quantity("6×125 g"), ("mass", 750.0))
        self.assertEqual(parse_quantity("1,5 l"), ("volume", 1500.0))
        self.assertEqual(parse_quantity("2 x 0,5L"), ("volume", 1000.0))

    def test_traces_disclaimer_does_not_discard_clean_product(self):
        config = json.loads((SCRIPTS / "shop_config.json").read_bytes())
        product = {"code": "124", "brands": [], "ingredients_text": "Tomate, sal. Puede contener trazas de soja y frutos de cáscara."}
        item = {"product": product, "display_name": "Tomate triturado", "tier": "limpio", "matiz": None}
        approved = [item]
        apply_post_rules(config, "salsas", approved, dict(dropped=0, upgraded=0, downgraded=0))
        self.assertEqual(len(approved), 1)
        self.assertEqual(approved[0]["tier"], "limpio")

    def test_salsas_combines_multiple_force_con_matiz_caveats(self):
        config = json.loads((SCRIPTS / "shop_config.json").read_bytes())
        product = {"code": "125", "brands": [], "ingredients_text": "Tomate, aceite de oliva, sal, ácido cítrico."}
        item = {"product": product, "display_name": "Tomate frito", "tier": "limpio", "matiz": None}
        approved = [item]
        apply_post_rules(config, "salsas", approved, dict(dropped=0, upgraded=0, downgraded=0))
        self.assertEqual(approved[0]["tier"], "con_matiz")
        self.assertIn("no virgen extra", approved[0]["matiz"].lower())
        self.assertIn("cítrico", approved[0]["matiz"].lower())

    def test_platos_preparados_sugar_does_not_mask_other_caveat(self):
        config = json.loads((SCRIPTS / "shop_config.json").read_bytes())
        product = {"code": "126", "brands": [], "ingredients_text": "Caldo, azúcar, fibra vegetal"}
        item = {"product": product, "display_name": "Caldo preparado", "tier": "con_matiz",
                "matiz": "Azúcar añadido y fibra vegetal"}
        approved = [item]
        apply_post_rules(config, "platos-preparados", approved, dict(dropped=0, upgraded=0, downgraded=0))
        self.assertEqual(approved[0]["tier"], "con_matiz")
