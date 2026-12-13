import re
from typing import Any

from .catalog_rules import ProductRule

GLOBAL_STOP_WORDS: tuple[str, ...] = (
    "корм",
    "кошек",
    "собак",
    "животн",
    "лапша",
    "быстрого",
    "доширак",
    "роллтон",
    "чипсы",
    "сухарики",
    "соус",
    "приправа",
    "бульон",
    "кубик",
    "детск",
    "пюре",
    "батончик",
    "конфет",
    "шоколад",
    "печенье",
    "вафл",
    "торт",
    "пирог",
    "морожен",
    "напиток",
    "коктейль",
    "сок",
    "нектар",
    "чай",
    "кофе",
    "жевател",
    "мармелад",
    "зефир",
    "сырок",
    "творожок",
    "творожная масса",
    "масса творожная",
    "кетчуп",
    "майонез",
    "наггетс",
    "котлет",
    "пельмен",
    "вареник",
    "пицца",
    "шаурм",
    "снек",
    "попкорн",
)

_MULTIPACK_RE = re.compile(
    r"(\d+)\s*[xх×*]\s*(\d+(?:[.,]\d+)?)\s*(кг|г|гр|мл|л|шт)\b",
    re.IGNORECASE,
)
_UNIT_WEIGHT_RE = re.compile(
    r"(\d+(?:[.,]\d+)?)\s*(кг|г|гр|мл|л)\b",
    re.IGNORECASE,
)
_PCS_RE = re.compile(r"(\d+)\s*(шт|штук|яиц|яйца)\b", re.IGNORECASE)
_PER_KG_RE = re.compile(r"(?:за\s*1\s*кг|/кг|весов|цена за кг)", re.IGNORECASE)

_TITLE_KEYS = (
    "name",
    "title",
    "productName",
    "shortName",
    "fullName",
    "goodsName",
    "displayName",
    "label",
)
_PROMO_PRICE_KEYS = (
    "promoPrice",
    "discountPrice",
    "salePrice",
    "actionPrice",
    "cardPrice",
    "specialPrice",
    "finalPrice",
    "actualPrice",
    "currentPrice",
    "priceDiscount",
    "priceSale",
    "pricePromo",
    "newPrice",
)
_BASE_PRICE_KEYS = (
    "price",
    "value",
    "amount",
    "cost",
    "regularPrice",
    "basePrice",
    "oldPrice",
)
_WEIGHT_KEYS = (
    "weight",
    "netWeight",
    "mass",
    "volume",
    "packWeight",
    "unitWeight",
    "measure",
    "unitValue",
    "amount",
)
_UNIT_KEYS = ("unit", "measureUnit", "unitName", "uom", "unitLabel")
_URL_KEYS = ("url", "link", "slug", "href", "detailUrl", "webUrl", "path")


def _to_float(val: Any) -> float | None:
    if isinstance(val, bool) or val is None:
        return None
    if isinstance(val, (int, float)):
        return float(val) if val > 0 else None
    if isinstance(val, str):
        cleaned = re.sub(r"[^\d.,]", "", val).replace(",", ".")
        if not cleaned or cleaned.count(".") > 1:
            return None
        try:
            num = float(cleaned)
            return num if num > 0 else None
        except ValueError:
            return None
    return None


def _extract_price_from_obj(obj: Any) -> tuple[float | None, bool]:
    """Return (raw_price, is_kopecks_hint) from scalar or nested price dict."""
    direct = _to_float(obj)
    if direct is not None:
        return direct, False
    if not isinstance(obj, dict):
        return None, False

    is_kopecks = bool(
        obj.get("isKopecks")
        or obj.get("inKopecks")
        or str(obj.get("unit", "")).lower() in ("kop", "kopecks")
        or str(obj.get("currency", "")).lower() == "kop"
    )

    for key in _PROMO_PRICE_KEYS + _BASE_PRICE_KEYS:
        if key in obj:
            val, sub_kop = _extract_price_from_obj(obj[key])
            if val is not None:
                return val, (is_kopecks or sub_kop)
    return None, False


def _extract_product_price(node: dict[str, Any]) -> tuple[float | None, bool]:
    # Direct promo price keys first
    for key in _PROMO_PRICE_KEYS:
        if key in node:
            val, kop = _extract_price_from_obj(node[key])
            if val is not None:
                return val, kop

    # Nested price containers
    for container_key in ("prices", "priceInfo", "pricing", "offer", "offers", "cost"):
        sub = node.get(container_key)
        if isinstance(sub, list) and sub:
            sub = sub[0]
        if isinstance(sub, (dict, int, float, str)):
            val, kop = _extract_price_from_obj(sub)
            if val is not None:
                return val, kop

    # Direct `price` or `value`
    for key in ("price", "regularPrice", "basePrice", "amount"):
        if key in node:
            val, kop = _extract_price_from_obj(node[key])
            if val is not None:
                return val, kop

    return None, False


def parse_weight_and_unit(
    title: str,
    raw_weight: Any = None,
    raw_unit: str | None = None,
    is_eggs: bool = False,
    default_weight_grams: float | None = None,
) -> dict[str, Any]:
    text = f"{title or ''} {raw_weight or ''} {raw_unit or ''}".strip()

    # 1. Multipack like "2х100г" or "4*125 г"
    m_multi = _MULTIPACK_RE.search(text)
    if m_multi:
        count = int(m_multi.group(1))
        qty = float(m_multi.group(2).replace(",", "."))
        unit = m_multi.group(3).lower()
        if unit == "шт":
            return {
                "weight_grams": count * qty * (60.0 if is_eggs else 100.0),
                "units_count": int(count * qty),
                "label": f"{int(count * qty)} шт",
            }
        factor = 1000.0 if unit in ("кг", "л") else 1.0
        grams = round(count * qty * factor, 1)
        return {"weight_grams": grams, "units_count": None, "label": f"{int(grams)} г"}

    # 2. Eggs / piece count
    if is_eggs:
        m_pcs = _PCS_RE.search(text)
        if m_pcs:
            pcs = int(m_pcs.group(1))
            return {
                "weight_grams": float(pcs * 60),
                "units_count": pcs,
                "label": f"{pcs} шт",
            }
        if "десяток" in text.lower() or "10" in text:
            return {"weight_grams": 600.0, "units_count": 10, "label": "10 шт"}
        return {"weight_grams": 600.0, "units_count": 10, "label": "10 шт"}

    # 3. Standard weight/volume in title
    matches = list(_UNIT_WEIGHT_RE.finditer(text))
    if matches:
        # Prefer the last explicit pack weight if multiple numbers appear (e.g. "5% 200 г")
        m = matches[-1]
        qty = float(m.group(1).replace(",", "."))
        unit = m.group(2).lower()
        factor = 1000.0 if unit in ("кг", "л") else 1.0
        grams = round(qty * factor, 1)
        if grams > 0:
            return {"weight_grams": grams, "units_count": None, "label": f"{int(round(grams))} г"}

    # 4. Structured raw_weight + raw_unit fields if title didn't carry weight
    num_w = _to_float(raw_weight)
    if num_w is not None:
        u = str(raw_unit or "").lower()
        if u in ("kg", "кг", "l", "л"):
            grams = round(num_w * 1000.0, 1)
            return {"weight_grams": grams, "units_count": None, "label": f"{int(round(grams))} г"}
        if u in ("g", "г", "гр", "ml", "мл"):
            grams = round(num_w, 1)
            return {"weight_grams": grams, "units_count": None, "label": f"{int(round(grams))} г"}
        if u in ("pcs", "шт"):
            return {"weight_grams": None, "units_count": int(num_w), "label": f"{int(num_w)} шт"}

    # 5. Weighted produce/meat sold per kg
    if _PER_KG_RE.search(text) or default_weight_grams:
        grams = float(default_weight_grams or 1000.0)
        return {"weight_grams": grams, "units_count": None, "label": f"{int(grams)} г"}

    return {"weight_grams": None, "units_count": None, "label": ""}


def normalize_price_rub(
    raw_price: float,
    weight_info: dict[str, Any],
    rule: ProductRule,
    is_kopecks_hint: bool = False,
) -> dict[str, Any] | None:
    if raw_price is None or raw_price <= 0:
        return None

    def compute_norm(price_rub: float) -> tuple[float, float, str] | None:
        if rule.is_eggs:
            units = weight_info.get("units_count") or 10
            if units <= 0:
                return None
            display_price = round((price_rub / units) * 10.0, 2)
            # 10 eggs C1 ~ 600g -> price per 100g matches frontend's 600g pack weight
            price_per_100g = round(display_price / 6.0, 2)
            return price_per_100g, display_price, "10 шт"

        grams = weight_info.get("weight_grams")
        if not grams or grams <= 0:
            return None
        per_100g = round((price_rub / grams) * 100.0, 2)
        return per_100g, per_100g, "100 г"

    # Explicit kopecks hint
    if is_kopecks_hint:
        rub = round(raw_price / 100.0, 2)
        res = compute_norm(rub)
        if not res:
            return None
        return {
            "raw_price_rub": rub,
            "price_per_100g": res[0],
            "display_price": res[1],
            "display_unit": res[2],
        }

    direct_res = compute_norm(raw_price)
    kopecks_rub = round(raw_price / 100.0, 2)
    kopecks_res = compute_norm(kopecks_rub)

    if direct_res and rule.min_price <= direct_res[1] <= rule.max_price:
        return {
            "raw_price_rub": round(raw_price, 2),
            "price_per_100g": direct_res[0],
            "display_price": direct_res[1],
            "display_unit": direct_res[2],
        }

    # Heuristic: e.g. Magnit API sometimes returns prices in kopecks (12999 instead of 129.99)
    if (
        raw_price >= 2000
        and float(raw_price).is_integer()
        and kopecks_res
        and rule.min_price <= kopecks_res[1] <= rule.max_price
    ):
        return {
            "raw_price_rub": kopecks_rub,
            "price_per_100g": kopecks_res[0],
            "display_price": kopecks_res[1],
            "display_unit": kopecks_res[2],
        }

    if raw_price >= 5000 and kopecks_res:
        return {
            "raw_price_rub": kopecks_rub,
            "price_per_100g": kopecks_res[0],
            "display_price": kopecks_res[1],
            "display_unit": kopecks_res[2],
        }

    if direct_res:
        return {
            "raw_price_rub": round(raw_price, 2),
            "price_per_100g": direct_res[0],
            "display_price": direct_res[1],
            "display_unit": direct_res[2],
        }
    return None


def extract_candidates_from_json(payload: Any, base_url: str = "") -> list[dict[str, Any]]:
    candidates: list[dict[str, Any]] = []
    seen: set[tuple[str, float]] = set()

    def walk(node: Any) -> None:
        if isinstance(node, list):
            for item in node:
                walk(item)
            return
        if not isinstance(node, dict):
            return

        title = None
        for key in _TITLE_KEYS:
            val = node.get(key)
            if isinstance(val, str) and len(val.strip()) >= 3:
                title = val.strip()
                break

        if title:
            raw_price, is_kop = _extract_product_price(node)
            if raw_price is not None:
                raw_weight = None
                for wk in _WEIGHT_KEYS:
                    if wk in node and node[wk] is not None and not isinstance(node[wk], dict):
                        raw_weight = node[wk]
                        break

                raw_unit = None
                for uk in _UNIT_KEYS:
                    if isinstance(node.get(uk), str):
                        raw_unit = node[uk]
                        break

                url = ""
                for lk in _URL_KEYS:
                    val = node.get(lk)
                    if isinstance(val, str) and val.strip():
                        url = val.strip()
                        if url.startswith("/") and base_url:
                            url = f"{base_url.rstrip('/')}{url}"
                        break

                sig = (title.lower(), float(raw_price))
                if sig not in seen:
                    seen.add(sig)
                    candidates.append(
                        {
                            "title": title,
                            "raw_price": float(raw_price),
                            "is_kopecks_hint": is_kop,
                            "raw_weight": raw_weight,
                            "raw_unit": raw_unit,
                            "url": url,
                        }
                    )

        for val in node.values():
            if isinstance(val, (dict, list)):
                walk(val)

    walk(payload)
    return candidates


def select_best_product(
    candidates: list[dict[str, Any]],
    rule: ProductRule,
) -> dict[str, Any] | None:
    scored: list[tuple[float, float, dict[str, Any]]] = []
    stop_words = GLOBAL_STOP_WORDS + rule.extra_stop_words

    for item in candidates:
        title = str(item.get("title") or "").strip()
        if not title:
            continue
        lower = title.lower()

        if any(sw in lower for sw in stop_words):
            continue

        if rule.required_any and not any(tok in lower for tok in rule.required_any):
            continue

        weight_info = parse_weight_and_unit(
            title=title,
            raw_weight=item.get("raw_weight"),
            raw_unit=item.get("raw_unit"),
            is_eggs=rule.is_eggs,
            default_weight_grams=rule.default_weight_grams,
        )

        norm = normalize_price_rub(
            raw_price=item.get("raw_price"),
            weight_info=weight_info,
            rule=rule,
            is_kopecks_hint=bool(item.get("is_kopecks_hint")),
        )
        if not norm:
            continue

        check_price = norm["display_price"]
        if not (rule.min_price <= check_price <= rule.max_price):
            continue

        pref_hits = sum(1 for tok in rule.preferred_tokens if tok in lower)
        # Prefer matching preferred tokens slightly, then cheapest normalized price
        effective_rank = check_price - (pref_hits * 2.5)

        scored.append(
            (
                effective_rank,
                check_price,
                {
                    "product_id": rule.product_id,
                    "product_title": title,
                    "raw_price": norm["raw_price_rub"],
                    "weight_grams": weight_info.get("weight_grams"),
                    "units_count": weight_info.get("units_count"),
                    "price_per_100g": norm["price_per_100g"],
                    "display_price": norm["display_price"],
                    "display_unit": norm["display_unit"],
                    "url": item.get("url") or "",
                },
            )
        )

    if not scored:
        return None

    scored.sort(key=lambda x: (x[0], x[1]))
    return scored[0][2]
