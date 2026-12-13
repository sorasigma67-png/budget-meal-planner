from typing import Any
from urllib.parse import quote

from playwright.async_api import Page

from .base import BasePlaywrightScraper


class MagnitScraper(BasePlaywrightScraper):
    store = "magnit"
    base_url = "https://magnit.ru"
    xhr_url_keywords = (
        "search",
        "catalog",
        "product",
        "goods",
        "offer",
        "webgateway",
        "magnit.ru/api",
    )

    def build_search_url(self, query: str) -> str:
        return f"https://magnit.ru/search?term={quote(query)}"

    async def extract_dom_candidates(self, page: Page) -> list[dict[str, Any]]:
        try:
            items = await page.evaluate(
                """() => {
                    const out = [];
                    const cards = document.querySelectorAll(
                        'article, [data-test-id*="product"], .unit-catalog-product-preview, [class*="ProductCard"], [class*="product-card"]'
                    );
                    for (const card of cards) {
                        const text = (card.innerText || '').trim();
                        if (!text) continue;
                        const titleEl = card.querySelector(
                            '[data-test-id*="title"], [class*="title"], [class*="name"], a[href*="/product/"]'
                        );
                        const priceEl = card.querySelector(
                            '[data-test-id*="price"], [class*="price-current"], [class*="actual"], [class*="price"]'
                        );
                        const title = (titleEl?.innerText || '').trim();
                        const priceText = (priceEl?.innerText || text).match(/\\d+[.,\\s]*\\d*\\s*₽/)?.[0] || (priceEl?.innerText || '');
                        const linkEl = card.querySelector('a[href]');
                        if (title && priceText) {
                            out.push({
                                title,
                                raw_price: priceText,
                                url: linkEl ? linkEl.href : '',
                            });
                        }
                    }
                    return out;
                }"""
            )
            cleaned: list[dict[str, Any]] = []
            for item in items or []:
                raw = str(item.get("raw_price") or "").replace("\xa0", " ").replace(" ", "")
                num_str = "".join(ch for ch in raw if ch.isdigit() or ch in ".,").replace(",", ".")
                try:
                    price = float(num_str)
                except ValueError:
                    continue
                if price > 0:
                    cleaned.append(
                        {
                            "title": item["title"],
                            "raw_price": price,
                            "is_kopecks_hint": False,
                            "url": item.get("url") or "",
                        }
                    )
            return cleaned
        except Exception:
            return []
