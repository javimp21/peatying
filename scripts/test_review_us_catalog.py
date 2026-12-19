import unittest
from datetime import date

from review_us_catalog import collect_food_records, food_records, gtin, references, review, update_snapshot


class ReviewTest(unittest.TestCase):
    def setUp(self):
        self.cup = {"code": "689544080602", "name": "Yogurt", "ingredients": "Milk, cultures.", "stores": ["Target"]}
        tub = dict(self.cup, code="689544083009", stores=["H-E-B"])
        group = dict(tub, stores=["Target", "H-E-B"], variants=[tub, self.cup])
        self.known = references({"categories": [{"products": [group]}]})
        self.key = gtin(self.cup["code"])
        self.today = date(2026, 12, 14)

    def test_matches_store_to_variant_and_not_group(self):
        lines = iter([
            b"code\tcountries_tags\tstores\tproduct_name\tbrands\tquantity\tingredients_text\n",
            b"0689544080602\ten:united-states\tHEB,Target\tYogurt\tFage\t5.3 oz\tMilk, cultures\n",
            b"0689544083009\ten:canada\tWalmart\tYogurt\tFage\t32 oz\tMilk, cultures\n",
            b"0689544080601\ten:united-states\tTarget\tYogurt\tFage\t5 oz\tMilk\n",
        ])
        rows = dict(food_records(lines, self.known))
        self.assertEqual(list(rows), [self.key])
        report = review(self.known, rows, {}, [], self.today)
        self.assertEqual([(r["code"], r["store"]) for r in report["store_leads"]], [("689544080602", "H-E-B")])
        self.assertFalse(report["label_differences"])
        self.assertFalse(report["product_leads"])

    def test_separates_source_differences_from_changes(self):
        row = {"ingredients": "Milk, cultures, guar gum", "quantity": "5.3 oz", "stores": [], "url": "https://example.org"}
        current = {self.key: row}
        first = review(self.known, current, {}, [], self.today)
        self.assertEqual(len(first["label_differences"]), 1)
        self.assertFalse(first["ingredient_changes"])
        changed = review(self.known, current, {self.key: self.cup}, [], self.today)
        self.assertEqual(changed["ingredient_changes"][0]["after"], row["ingredients"])
        self.assertFalse(review(self.known, current, current, [], self.today)["ingredient_changes"])

    def test_keeps_only_latest_recent_store_evidence(self):
        receipt = dict(key=self.key, store="Walmart", type="RECEIPT", date="2026-11-18")
        prices = [receipt, dict(receipt, date="2026-09-02"), dict(receipt, store="H-E-B", date="2024-08-17"),
                  dict(receipt, store="Target"), dict(receipt, store="Sam's Club", date="2028-01-01"),
                  dict(receipt, store="Target", date="not-a-date")]
        leads = review(self.known, {}, {}, prices, self.today)["store_leads"]
        self.assertEqual([(row["store"], row["date"]) for row in leads], [("Walmart", "2026-11-18")])

    def test_merges_duplicate_gtins_and_handles_invalid_utf8(self):
        lines = iter([
            b"code\tcountries_tags\tstores\tproduct_name\tbrands\tquantity\tingredients_text\n",
            b"689544080602\ten:united-states\tTarget\tYogurt\tFage\t5.3 oz\tMilk\n",
            b"0689544080602\ten:united-states\tWalmart,HEB\tYogurt \xff\tFage\t\tMilk, live cultures\n",
        ])
        rows = collect_food_records(lines, self.known)
        self.assertEqual(list(rows), [self.key])
        self.assertEqual(rows[self.key]["stores"], ["H-E-B", "Walmart"])
        self.assertEqual(rows[self.key]["ingredients"], "Milk, live cultures")
        self.assertEqual(rows[self.key]["quantity"], "5.3 oz")

    def test_consecutive_refreshes_keep_baseline_until_accepted(self):
        lead = {"name": "Butter", "brand": "Brand", "quantity": "8 oz", "ingredients": "Cream", "stores": ["Walmart"],
                "url": "https://world.openfoodfacts.org/product/001111000001"}
        current = {"00001111000001": lead}
        first_snap = update_snapshot({}, current, [], self.today, accept_baseline=False)
        second_snap = update_snapshot(first_snap, current, [], self.today, accept_baseline=False)
        self.assertEqual(len(review(self.known, second_snap["current"], second_snap["baseline"], [], self.today)["product_leads"]), 1)
        accepted = update_snapshot(second_snap, current, [], self.today, accept_baseline=True)
        self.assertFalse(review(self.known, accepted["current"], accepted["baseline"], [], self.today)["product_leads"])

    def test_unified_store_leads_schema(self):
        rows = {self.key: {"ingredients": self.cup["ingredients"], "quantity": "5.3 oz", "stores": ["H-E-B"], "url": "https://off.example"}}
        prices = [dict(key=self.key, store="Walmart", type="RECEIPT", date="2026-11-18", url="https://prices.example/1")]
        leads = review(self.known, rows, {}, prices, self.today)["store_leads"]
        expected_keys = {"code", "name", "store", "date", "type", "url"}
        for lead in leads:
            self.assertEqual(set(lead.keys()), expected_keys)


if __name__ == "__main__":
    unittest.main()
