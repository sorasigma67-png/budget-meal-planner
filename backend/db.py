import json
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

BACKEND_DIR = Path(__file__).resolve().parent
DB_PATH = BACKEND_DIR / "prices_cache.db"


def get_connection(db_path: Path = DB_PATH) -> sqlite3.Connection:
    conn = sqlite3.connect(str(db_path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db(db_path: Path = DB_PATH) -> None:
    with closing(get_connection(db_path)) as conn:
        with conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS scraped_prices (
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
                CREATE TABLE IF NOT EXISTS price_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    product_id TEXT NOT NULL,
                    store TEXT NOT NULL,
                    price_per_100g REAL NOT NULL,
                    pack_price REAL NOT NULL,
                    scraped_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_price_history_prod_store
                ON price_history (product_id, store, id DESC)
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS custom_meals (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    category TEXT NOT NULL,
                    equipment_json TEXT NOT NULL,
                    prep_minutes INTEGER NOT NULL,
                    ingredients_json TEXT NOT NULL,
                    short_steps_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS app_state (
                    key TEXT PRIMARY KEY,
                    value_json TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )

            # Seed initial price_history safely from existing scraped_prices if empty
            hist_count = conn.execute("SELECT COUNT(*) FROM price_history").fetchone()[0]
            if hist_count == 0:
                existing = conn.execute(
                    """
                    SELECT product_id, store, price_per_100g, raw_price, updated_at
                    FROM scraped_prices
                    """
                ).fetchall()
                for row in existing:
                    conn.execute(
                        """
                        INSERT INTO price_history (
                            product_id, store, price_per_100g, pack_price, scraped_at
                        ) VALUES (?, ?, ?, ?, ?)
                        """,
                        (
                            row["product_id"],
                            row["store"],
                            float(row["price_per_100g"]),
                            float(row["raw_price"]),
                            row["updated_at"],
                        ),
                    )


def upsert_price(record: dict[str, Any], db_path: Path = DB_PATH) -> None:
    init_db(db_path)
    now_iso = record.get("updated_at") or datetime.now(timezone.utc).isoformat()
    raw_price = float(record["raw_price"])
    price_per_100g = float(record["price_per_100g"])

    with closing(get_connection(db_path)) as conn:
        with conn:
            conn.execute(
                """
                INSERT INTO scraped_prices (
                    product_id, store, product_title, raw_price,
                    weight_grams, units_count, price_per_100g,
                    display_price, display_unit, url, source, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(product_id, store) DO UPDATE SET
                    product_title = excluded.product_title,
                    raw_price = excluded.raw_price,
                    weight_grams = excluded.weight_grams,
                    units_count = excluded.units_count,
                    price_per_100g = excluded.price_per_100g,
                    display_price = excluded.display_price,
                    display_unit = excluded.display_unit,
                    url = excluded.url,
                    source = excluded.source,
                    updated_at = excluded.updated_at
                """,
                (
                    record["product_id"],
                    record["store"],
                    record["product_title"],
                    raw_price,
                    record.get("weight_grams"),
                    record.get("units_count"),
                    price_per_100g,
                    float(record["display_price"]),
                    record["display_unit"],
                    record.get("url") or "",
                    record.get("source") or "xhr",
                    now_iso,
                ),
            )
            conn.execute(
                """
                INSERT INTO price_history (
                    product_id, store, price_per_100g, pack_price, scraped_at
                ) VALUES (?, ?, ?, ?, ?)
                """,
                (
                    record["product_id"],
                    record["store"],
                    price_per_100g,
                    raw_price,
                    now_iso,
                ),
            )


def get_all_prices(db_path: Path = DB_PATH) -> list[dict[str, Any]]:
    init_db(db_path)
    with closing(get_connection(db_path)) as conn:
        rows = conn.execute(
            """
            SELECT product_id, store, product_title, raw_price,
                   weight_grams, units_count, price_per_100g,
                   display_price, display_unit, url, source, updated_at
            FROM scraped_prices
            ORDER BY product_id, store
            """
        ).fetchall()
    return [dict(row) for row in rows]


def get_prices_payload(db_path: Path = DB_PATH) -> dict[str, Any]:
    items = get_all_prices(db_path)
    by_product: dict[str, dict[str, Any]] = {}

    with closing(get_connection(db_path)) as conn:
        for item in items:
            hist = conn.execute(
                """
                SELECT price_per_100g
                FROM price_history
                WHERE product_id = ? AND store = ?
                ORDER BY id DESC
                LIMIT 2
                """,
                (item["product_id"], item["store"]),
            ).fetchall()

            prev_price = None
            change_pct = None
            if len(hist) >= 2:
                curr = float(hist[0]["price_per_100g"])
                prev = float(hist[1]["price_per_100g"])
                if prev > 0:
                    prev_price = prev
                    change_pct = round(((curr - prev) / prev) * 100.0, 1)

            item["prev_price_per_100g"] = prev_price
            item["price_change_pct"] = change_pct

            pid = item["product_id"]
            entry = by_product.setdefault(pid, {"magnit": None, "monetka": None, "best": None})
            store = item["store"]
            if store in ("magnit", "monetka"):
                entry[store] = item
            best = entry["best"]
            if best is None or item["price_per_100g"] < best["price_per_100g"]:
                entry["best"] = item

    return {"items": items, "by_product": by_product}


def get_price_history(
    product_id: str, limit: int = 30, db_path: Path = DB_PATH
) -> list[dict[str, Any]]:
    init_db(db_path)
    with closing(get_connection(db_path)) as conn:
        rows = conn.execute(
            """
            SELECT id, product_id, store, price_per_100g, pack_price, scraped_at
            FROM price_history
            WHERE product_id = ?
            ORDER BY id DESC
            LIMIT ?
            """,
            (product_id, limit),
        ).fetchall()
    return [dict(r) for r in rows]


def _row_to_custom_meal(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "category": row["category"],
        "equipment": json.loads(row["equipment_json"]),
        "prepMinutes": row["prep_minutes"],
        "ingredients": json.loads(row["ingredients_json"]),
        "shortSteps": json.loads(row["short_steps_json"]),
        "createdAt": row["created_at"],
        "isCustom": True,
    }


def list_custom_meals(db_path: Path = DB_PATH) -> list[dict[str, Any]]:
    init_db(db_path)
    with closing(get_connection(db_path)) as conn:
        rows = conn.execute(
            """
            SELECT id, name, category, equipment_json, prep_minutes,
                   ingredients_json, short_steps_json, created_at
            FROM custom_meals
            ORDER BY created_at DESC
            """
        ).fetchall()
    return [_row_to_custom_meal(r) for r in rows]


def create_custom_meal(meal: dict[str, Any], db_path: Path = DB_PATH) -> dict[str, Any]:
    init_db(db_path)
    created_at = meal.get("createdAt") or datetime.now(timezone.utc).isoformat()
    with closing(get_connection(db_path)) as conn:
        with conn:
            conn.execute(
                """
                INSERT INTO custom_meals (
                    id, name, category, equipment_json, prep_minutes,
                    ingredients_json, short_steps_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    meal["id"],
                    meal["name"],
                    meal["category"],
                    json.dumps(meal["equipment"], ensure_ascii=False),
                    int(meal["prepMinutes"]),
                    json.dumps(meal["ingredients"], ensure_ascii=False),
                    json.dumps(meal["shortSteps"], ensure_ascii=False),
                    created_at,
                ),
            )
    return {**meal, "createdAt": created_at, "isCustom": True}


def delete_custom_meal(meal_id: str, db_path: Path = DB_PATH) -> bool:
    init_db(db_path)
    with closing(get_connection(db_path)) as conn:
        with conn:
            cur = conn.execute("DELETE FROM custom_meals WHERE id = ?", (meal_id,))
    return cur.rowcount > 0


def get_all_app_state(db_path: Path = DB_PATH) -> dict[str, Any]:
    init_db(db_path)
    with closing(get_connection(db_path)) as conn:
        rows = conn.execute(
            "SELECT key, value_json, updated_at FROM app_state"
        ).fetchall()
    out: dict[str, Any] = {}
    for row in rows:
        try:
            out[row["key"]] = {
                "value": json.loads(row["value_json"]),
                "updated_at": row["updated_at"],
            }
        except Exception:
            continue
    return out


def set_app_state(
    key: str, value: Any, updated_at: str | None = None, db_path: Path = DB_PATH
) -> dict[str, Any]:
    init_db(db_path)
    ts = updated_at or datetime.now(timezone.utc).isoformat()
    with closing(get_connection(db_path)) as conn:
        with conn:
            conn.execute(
                """
                INSERT INTO app_state (key, value_json, updated_at)
                VALUES (?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET
                    value_json = excluded.value_json,
                    updated_at = excluded.updated_at
                """,
                (key, json.dumps(value, ensure_ascii=False), ts),
            )
    return {"key": key, "value": value, "updated_at": ts}
