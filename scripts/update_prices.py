import argparse
import asyncio
import base64
import json
import os
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.scrapers.catalog_rules import CATALOG_RULES
from backend.scrapers.magnit import MagnitScraper

DEFAULT_OUTPUT = ROOT_DIR / "frontend" / "public" / "prices.json"
STATE_ENV_VAR = "STATE_MAGNIT_B64"


def decode_state_b64(b64_value: str | None) -> Path | None:
    if not b64_value or not b64_value.strip():
        return None
    raw_bytes = base64.b64decode(b64_value.strip())
    json.loads(raw_bytes.decode("utf-8"))
    fd, tmp_path = tempfile.mkstemp(prefix="state_", suffix=".json")
    os.close(fd)
    path = Path(tmp_path)
    path.write_bytes(raw_bytes)
    return path


def load_existing_prices(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {"meta": {"updated_at": None, "stores": {}}, "products": []}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("products"), list):
            return data
    except Exception:
        pass
    return {"meta": {"updated_at": None, "stores": {}}, "products": []}


def _determine_store_status(updated_count: int, total_requested: int, had_errors: bool) -> str:
    if total_requested <= 0 or updated_count == 0:
        return "cached"
    if not had_errors and updated_count >= max(1, int(total_requested * 0.7)):
        return "ok"
    return "partial"


def merge_prices_json(
    existing_data: dict[str, Any],
    scraped_records: list[dict[str, Any]],
    errors: list[str],
    total_rules_count: int,
    now_iso: str | None = None,
) -> dict[str, Any]:
    ts = now_iso or datetime.now(timezone.utc).isoformat()
    existing_map: dict[str, dict[str, Any]] = {}
    for row in existing_data.get("products", []):
        pid = row.get("id")
        if pid:
            existing_map[pid] = {
                "id": pid,
                "magnit": row.get("magnit") if isinstance(row.get("magnit"), dict) else None,
            }

    for pid in CATALOG_RULES:
        existing_map.setdefault(pid, {"id": pid, "magnit": None})

    updated_count = 0
    for rec in scraped_records:
        pid = rec.get("product_id")
        if not pid:
            continue
        new_price_100 = float(rec.get("price_per_100g") or 0)
        if new_price_100 <= 0:
            continue

        entry = existing_map.setdefault(pid, {"id": pid, "magnit": None})
        old_store = entry.get("magnit") if isinstance(entry.get("magnit"), dict) else None

        prev_price_100 = None
        if old_store and isinstance(old_store.get("price_per_100g"), (int, float)):
            old_val = float(old_store["price_per_100g"])
            if old_val > 0:
                if abs(old_val - new_price_100) >= 0.01:
                    prev_price_100 = old_val
                elif isinstance(old_store.get("prev_price_per_100g"), (int, float)):
                    prev_price_100 = float(old_store["prev_price_per_100g"])

        entry["magnit"] = {
            "name": rec.get("product_title") or "",
            "pack_price": round(float(rec.get("raw_price") or 0), 2),
            "weight_g": round(float(rec.get("weight_grams") or 0), 1)
            if rec.get("weight_grams")
            else None,
            "price_per_100g": round(new_price_100, 2),
            "prev_price_per_100g": round(prev_price_100, 2) if prev_price_100 else None,
            "url": rec.get("url") or "",
            "updated_at": rec.get("updated_at") or ts,
        }
        updated_count += 1

    ordered_ids = list(CATALOG_RULES.keys()) + [
        pid for pid in existing_map if pid not in CATALOG_RULES
    ]
    products_out = [existing_map[pid] for pid in ordered_ids if pid in existing_map]

    return {
        "meta": {
            "updated_at": ts,
            "stores": {
                "magnit": {
                    "status": _determine_store_status(
                        updated_count, total_rules_count, bool(errors)
                    ),
                    "updated_count": updated_count,
                    "errors": errors[:15],
                }
            },
        },
        "products": products_out,
    }


async def run_update(
    product_ids: list[str] | None,
    output_path: Path,
    debug: bool,
) -> int:
    if product_ids:
        rules = [CATALOG_RULES[pid] for pid in product_ids if pid in CATALOG_RULES]
    else:
        rules = list(CATALOG_RULES.values())

    if not rules:
        print("Нет корректных продуктов для обновления.", file=sys.stderr)
        return 1

    proxy_url = os.environ.get("PROXY_URL") or None
    existing_data = load_existing_prices(output_path)
    scraped_records: list[dict[str, Any]] = []
    errors: list[str] = []
    state_override: Path | None = None

    try:
        b64_val = os.environ.get(STATE_ENV_VAR)
        if b64_val and b64_val.strip():
            try:
                state_override = decode_state_b64(b64_val)
                if state_override:
                    print(f"[magnit] Загружена сессия из {STATE_ENV_VAR}")
            except Exception as exc:
                errors.append(f"Ошибка декодирования {STATE_ENV_VAR}: {exc}")

        scraper = MagnitScraper(
            debug=debug,
            headless=True,
            persist_to_db=False,
            proxy_url=proxy_url,
            state_file_override=state_override,
        )
        try:
            scraped_records = await scraper.scrape_rules(rules)
            errors.extend(scraper.errors)
        except Exception as exc:
            errors.append(f"Сбой скрапера: {exc}")
    finally:
        if state_override is not None:
            try:
                state_override.unlink(missing_ok=True)
            except Exception:
                pass

    merged = merge_prices_json(
        existing_data=existing_data,
        scraped_records=scraped_records,
        errors=errors,
        total_rules_count=len(rules),
    )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        json.dumps(merged, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Сохранено в {output_path}: {json.dumps(merged['meta'], ensure_ascii=False)}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Автономное обновление frontend/public/prices.json (Магнит) через Playwright + XHR"
    )
    parser.add_argument(
        "--products",
        default="",
        help="Список productId через запятую (опционально)",
    )
    parser.add_argument(
        "--output",
        default=str(DEFAULT_OUTPUT),
        help="Путь к выходному prices.json",
    )
    parser.add_argument(
        "--debug",
        action="store_true",
        help="Сохранять debug_xhr JSON при 0 найденных товаров",
    )
    args = parser.parse_args()

    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

    product_ids = [p.strip() for p in args.products.split(",") if p.strip()] or None
    return asyncio.run(run_update(product_ids, Path(args.output), args.debug))


if __name__ == "__main__":
    raise SystemExit(main())
