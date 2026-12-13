from typing import Any
from urllib.parse import quote

from playwright.async_api import Page

from .base import BasePlaywrightScraper


class MonetkaScraper(BasePlaywrightScraper):
    store = "monetka"
    base_url = "https://www.monetka.ru"
    xhr_url_keywords = (
        "api.monetka.ru",
        "search",
        "catalog",
        "product",
        "goods",
        "offer",
        "items",
    )

    def build_search_url(self, query: str) -> str:
        return f"https://www.monetka.ru/catalog?search={quote(query)}"

    def build_fallback_search_url(self, query: str) -> str:
        return f"https://www.monetka.ru/search?q={quote(query)}"

    async def extract_dom_candidates(self, page: Page) -> list[dict[str, Any]]:
        try:
            try:
                await page.wait_for_selector(
                    'article, [class*="product"], [class*="ProductCard"], [class*="catalog-item"], [data-product-id]',
                    timeout=3000,
                )
            except Exception:
                pass
            items = await page.evaluate(
                """() => {
                    const out = [];
                    const cards = document.querySelectorAll(
                        'article, [class*="product"], [class*="ProductCard"], [class*="catalog-item"], [data-product-id]'
                    );
                    for (const card of cards) {
                        const text = (card.innerText || '').trim();
                        if (!text) continue;
                        const titleEl = card.querySelector(
                            '[class*="title"], [class*="name"], h3, h4, a'
                        );
                        const priceEl = card.querySelector(
                            '[class*="price"], [class*="cost"], [class*="Price"]'
                        );
                        const title = (titleEl?.innerText || '').trim();
                        const priceText = (priceEl?.innerText || text).match(/\\d+[.,\\s]*\\d*\\s*(?:₽|руб)/i)?.[0] || (priceEl?.innerText || '');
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
