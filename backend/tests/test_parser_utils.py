import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

from fastapi.testclient import TestClient

from backend import db
from backend.main import app
from backend.scrapers.catalog_rules import CATALOG_RULES
from backend.scrapers.parser_utils import (
    extract_candidates_from_json,
    normalize_price_rub,
    parse_weight_and_unit,
    select_best_product,
)


class TestParserUtils(unittest.TestCase):
    def test_parse_weight_multipack_grams_kg_volume_and_eggs(self):
        self.assertEqual(parse_weight_and_unit("Творог 5% 200 г")["weight_grams"], 200.0)
        self.assertEqual(parse_weight_and_unit("Филе куриное 0,85 кг")["weight_grams"], 850.0)
        self.assertEqual(parse_weight_and_unit("Творог 2х100г")["weight_grams"], 200.0)
        self.assertEqual(parse_weight_and_unit("Молоко 2.5% 930 мл")["weight_grams"], 930.0)
        eggs = parse_weight_and_unit("Яйцо куриное С1 10 шт", is_eggs=True)
        self.assertEqual(eggs["units_count"], 10)
        self.assertEqual(eggs["weight_grams"], 600.0)

    def test_normalize_kopecks_vs_rubles(self):
        rule = CATALOG_RULES["cottage_cheese_5"]
        w = parse_weight_and_unit("Творог 5% 200 г")
        # 8400 kopecks = 84 RUB for 200g -> 42 RUB / 100g
        norm = normalize_price_rub(8400, w, rule)
        self.assertIsNotNone(norm)
        self.assertEqual(norm["raw_price_rub"], 84.0)
        self.assertEqual(norm["price_per_100g"], 42.0)

        # Direct rubles 79.99 RUB for 200g -> 40.0 RUB / 100g
        norm2 = normalize_price_rub(79.99, w, rule)
        self.assertIsNotNone(norm2)
        self.assertAlmostEqual(norm2["price_per_100g"], 40.0, places=1)

    def test_extract_json_prefers_promo_and_filters_stopwords(self):
        payload = {
            "data": {
                "items": [
                    {
                        "name": "Сырок творожный глазированный 5% 45 г",
                        "price": 35,
                        "slug": "/product/syrok",
                    },
                    {
                        "name": "Творог 5% Простоквашино 200 г",
                        "prices": {"regularPrice": 110, "promoPrice": 84},
                        "slug": "/product/tvorog-5",
                    },
                    {
                        "name": "Творог 5% Красная цена 180 г",
                        "price": 69,
                        "slug": "/product/tvorog-kp",
                    },
                ]
            }
        }
        candidates = extract_candidates_from_json(payload, base_url="https://magnit.ru")
        self.assertEqual(len(candidates), 3)

        best = select_best_product(candidates, CATALOG_RULES["cottage_cheese_5"])
        self.assertIsNotNone(best)
        self.assertEqual(best["product_title"], "Творог 5% Красная цена 180 г")
        self.assertAlmostEqual(best["price_per_100g"], 38.33, places=2)
        self.assertEqual(best["url"], "https://magnit.ru/product/tvorog-kp")

    def test_sqlite_immediate_upsert_and_api(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_db = Path(tmpdir) / "test.db"
            db.init_db(tmp_db)
            db.upsert_price(
                {
                    "product_id": "cottage_cheese_5",
                    "store": "magnit",
                    "product_title": "Творог 5% 200 г",
                    "raw_price": 80,
                    "weight_grams": 200,
                    "units_count": None,
                    "price_per_100g": 40.0,
                    "display_price": 40.0,
                    "display_unit": "100 г",
                    "url": "https://magnit.ru/p/1",
                    "source": "xhr",
                },
                db_path=tmp_db,
            )
            db.upsert_price(
                {
                    "product_id": "cottage_cheese_5",
                    "store": "monetka",
                    "product_title": "Творог 5% 180 г",
                    "raw_price": 63,
                    "weight_grams": 180,
                    "units_count": None,
                    "price_per_100g": 35.0,
                    "display_price": 35.0,
                    "display_unit": "100 г",
                    "url": "https://www.monetka.ru/p/2",
                    "source": "xhr",
                },
                db_path=tmp_db,
            )
            payload = db.get_prices_payload(tmp_db)
            self.assertEqual(len(payload["items"]), 2)
            self.assertEqual(payload["by_product"]["cottage_cheese_5"]["best"]["store"], "monetka")

        client = TestClient(app)
        resp = client.get("/api/health")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json(), {"status": "ok"})

    def test_safe_migration_and_price_history_delta(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_db = Path(tmpdir) / "legacy.db"
            # Simulate Stage 1 schema with existing row
            with closing(sqlite3.connect(str(tmp_db))) as conn:
                with conn:
                    conn.execute(
                        """
                        CREATE TABLE scraped_prices (
                            product_id TEXT NOT NULL,
                            store TEXT NOT NULL,
                            product_title TEXT NOT NULL,
                            raw_price REAL NOT NULL,
                            weight_grams REAL,
                            units_count INTEGER,
                            price_per_100g REAL NOT NULL,
                            display_price REAL NOT NULL,
                            display_unit TEXT NOT NULL,
                            url TEXT,
                            source TEXT,
                            updated_at TEXT NOT NULL,
                            PRIMARY KEY (product_id, store)
                        )
                        """
                    )
                    conn.execute(
                        """
                        INSERT INTO scraped_prices VALUES (
                            'cottage_cheese_5', 'magnit', 'Творог 5% 300г',
                            150.0, 300.0, NULL, 50.0, 50.0, '100 г',
                            'https://magnit.ru/1', 'xhr', '2026-12-13T09:00:00+00:00'
                        )
                        """
                    )

            db.init_db(tmp_db)
            # First run seeded 1 baseline history row; now update price to 44.0 (-12%)
            db.upsert_price(
                {
                    "product_id": "cottage_cheese_5",
                    "store": "magnit",
                    "product_title": "Творог 5% 300г",
                    "raw_price": 132.0,
                    "weight_grams": 300.0,
                    "units_count": None,
                    "price_per_100g": 44.0,
                    "display_price": 44.0,
                    "display_unit": "100 г",
                    "url": "https://magnit.ru/1",
                    "source": "xhr",
                },
                db_path=tmp_db,
            )
            payload = db.get_prices_payload(tmp_db)
            item = payload["by_product"]["cottage_cheese_5"]["magnit"]
            self.assertEqual(item["prev_price_per_100g"], 50.0)
            self.assertEqual(item["price_change_pct"], -12.0)

            # Price increase +8% (from 50 to 54 on another store)
            db.upsert_price(
                {
                    "product_id": "chicken_fillet",
                    "store": "monetka",
                    "product_title": "Филе 1000г",
                    "raw_price": 500.0,
                    "weight_grams": 1000.0,
                    "units_count": None,
                    "price_per_100g": 50.0,
                    "display_price": 50.0,
                    "display_unit": "100 г",
                    "url": "",
                    "source": "xhr",
                },
                db_path=tmp_db,
            )
            db.upsert_price(
                {
                    "product_id": "chicken_fillet",
                    "store": "monetka",
                    "product_title": "Филе 1000г",
                    "raw_price": 540.0,
                    "weight_grams": 1000.0,
                    "units_count": None,
                    "price_per_100g": 54.0,
                    "display_price": 54.0,
                    "display_unit": "100 г",
                    "url": "",
                    "source": "xhr",
                },
                db_path=tmp_db,
            )
            payload2 = db.get_prices_payload(tmp_db)
            cf = payload2["by_product"]["chicken_fillet"]["monetka"]
            self.assertEqual(cf["price_change_pct"], 8.0)

    def test_stage2_endpoints_network_custom_meals_and_state(self):
        client = TestClient(app)

        net = client.get("/api/network-info")
        self.assertEqual(net.status_code, 200)
        net_json = net.json()
        self.assertIn("ip", net_json)
        self.assertIn("url", net_json)

        created = client.post(
            "/api/custom-meals",
            json={
                "name": "Тестовый творог с бананом",
                "category": "snack",
                "equipment": ["none"],
                "prepMinutes": 3,
                "ingredients": [
                    {"productId": "cottage_cheese_5", "grams": 180, "scalable": True},
                    {"productId": "banana", "grams": 100, "scalable": False},
                ],
                "shortSteps": ["Смешать."],
            },
        )
        self.assertEqual(created.status_code, 200)
        meal_id = created.json()["item"]["id"]
        self.assertTrue(meal_id.startswith("custom_"))

        listed = client.get("/api/custom-meals").json()["items"]
        self.assertTrue(any(m["id"] == meal_id for m in listed))

        deleted = client.delete(f"/api/custom-meals/{meal_id}")
        self.assertEqual(deleted.status_code, 200)

        put_res = client.put("/api/state/shoppingDays", json={"value": 3})
        self.assertEqual(put_res.status_code, 200)
        get_res = client.get("/api/state").json()["state"]
        self.assertEqual(get_res["shoppingDays"]["value"], 3)


if __name__ == "__main__":
    unittest.main()
