import base64
import json
import unittest

from backend.scrapers.base import parse_proxy_config
from backend.scrapers.catalog_rules import CATALOG_RULES
from scripts.update_prices import decode_state_b64, merge_prices_json


class TestUpdatePricesCli(unittest.TestCase):
    def test_merge_preserves_previous_prices_on_error_and_sets_prev_price(self):
        existing = {
            "meta": {"updated_at": "2026-12-10T00:00:00Z", "stores": {}},
            "products": [
                {
                    "id": "cottage_cheese_5",
                    "magnit": {
                        "name": "Творог 5% 300г",
                        "pack_price": 126.0,
                        "weight_g": 300.0,
                        "price_per_100g": 42.0,
                        "prev_price_per_100g": None,
                        "url": "https://magnit.ru/",
                        "updated_at": "2026-12-10T00:00:00Z",
                    },
                    "monetka": {
                        "name": "Творог 5% 200г",
                        "pack_price": 78.0,
                        "weight_g": 200.0,
                        "price_per_100g": 39.0,
                        "prev_price_per_100g": None,
                        "url": "https://www.monetka.ru/",
                        "updated_at": "2026-12-10T00:00:00Z",
                    },
                }
            ],
        }

        scraped = {
            "magnit": [
                {
                    "product_id": "cottage_cheese_5",
                    "product_title": "Творог Хорошее дело 5% 300г",
                    "raw_price": 110.0,
                    "weight_grams": 300.0,
                    "price_per_100g": 36.67,
                    "url": "https://magnit.ru/p/1",
                    "updated_at": "2026-12-13T04:00:00Z",
                }
            ],
            "monetka": [],  # Simulate 403 / timeout failure
        }
        errors = {
            "magnit": [],
            "monetka": ["cottage_cheese_5: защита/капча (http 403)"],
        }

        merged = merge_prices_json(
            existing_data=existing,
            scraped_by_store=scraped,
            errors_by_store=errors,
            requested_stores=["magnit", "monetka"],
            total_rules_count=1,
            now_iso="2026-12-13T04:00:00Z",
        )

        by_id = {p["id"]: p for p in merged["products"]}
        cottage = by_id["cottage_cheese_5"]

        # Magnit updated and saved old price into prev_price_per_100g
        self.assertEqual(cottage["magnit"]["price_per_100g"], 36.67)
        self.assertEqual(cottage["magnit"]["prev_price_per_100g"], 42.0)

        # Monetka failed -> NEVER zeroed out, old data preserved
        self.assertEqual(cottage["monetka"]["price_per_100g"], 39.0)
        self.assertEqual(merged["meta"]["stores"]["magnit"]["status"], "ok")
        self.assertEqual(merged["meta"]["stores"]["monetka"]["status"], "cached")
        self.assertEqual(len(merged["meta"]["stores"]["monetka"]["errors"]), 1)

    def test_proxy_parser_and_b64_state_decode(self):
        cfg = parse_proxy_config("http://alice:secret@10.0.0.5:8080")
        self.assertEqual(
            cfg,
            {"server": "http://10.0.0.5:8080", "username": "alice", "password": "secret"},
        )
        self.assertIsNone(parse_proxy_config(""))

        sample_state = {"cookies": [{"name": "city", "value": "ekb"}], "origins": []}
        b64 = base64.b64encode(json.dumps(sample_state).encode("utf-8")).decode("ascii")
        tmp_path = decode_state_b64(b64)
        try:
            self.assertIsNotNone(tmp_path)
            loaded = json.loads(tmp_path.read_text(encoding="utf-8"))
            self.assertEqual(loaded["cookies"][0]["value"], "ekb")
        finally:
            if tmp_path:
                tmp_path.unlink(missing_ok=True)

    def test_catalog_rules_include_all_38_products(self):
        self.assertGreaterEqual(len(CATALOG_RULES), 38)
        for pid in ("ryazhenka", "crispbread", "cream_cheese", "broccoli_frozen", "sour_cream", "chicken_mince"):
            self.assertIn(pid, CATALOG_RULES)


if __name__ == "__main__":
    unittest.main()
