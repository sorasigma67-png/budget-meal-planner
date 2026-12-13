import asyncio
import json
import random
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable
from urllib.parse import quote, urlparse

from playwright.async_api import BrowserContext, Page, Response, Route, async_playwright

from ..db import BACKEND_DIR, init_db, upsert_price
from .catalog_rules import ProductRule
from .parser_utils import extract_candidates_from_json, select_best_product
from .session import STATE_FILES

DEBUG_DIR = BACKEND_DIR / "debug_xhr"


def parse_proxy_config(proxy_url: str | None) -> dict[str, str] | None:
    if not proxy_url or not proxy_url.strip():
        return None
    parsed = urlparse(proxy_url.strip())
    if not parsed.scheme or not parsed.hostname:
        return None
    port = f":{parsed.port}" if parsed.port else ""
    cfg: dict[str, str] = {"server": f"{parsed.scheme}://{parsed.hostname}{port}"}
    if parsed.username:
        cfg["username"] = parsed.username
    if parsed.password:
        cfg["password"] = parsed.password
    return cfg


class BasePlaywrightScraper:
    store: str = ""
    base_url: str = ""
    xhr_url_keywords: tuple[str, ...] = (
        "search",
        "catalog",
        "product",
        "goods",
        "offer",
        "items",
    )

    def __init__(
        self,
        log_fn: Callable[[str], None] | None = None,
        debug: bool = False,
        headless: bool = True,
        persist_to_db: bool = True,
        proxy_url: str | None = None,
        state_file_override: Path | None = None,
    ) -> None:
        self.log_fn = log_fn
        self.debug = debug
        self.headless = headless
        self.persist_to_db = persist_to_db
        self.proxy_url = proxy_url
        self.state_file_override = state_file_override
        self.errors: list[str] = []
        self.store_blocked_reason: str | None = None

    def _log(self, msg: str) -> None:
        print(msg, flush=True)
        if self.log_fn is not None:
            self.log_fn(msg)

    def build_search_url(self, query: str) -> str:
        raise NotImplementedError

    def build_fallback_search_url(self, query: str) -> str | None:
        return None

    _ignored_xhr_hosts: tuple[str, ...] = (
        "mc.yandex.",
        "yandex.net",
        "sentry",
        "google-analytics",
        "googletagmanager",
        "doubleclick",
        "adfox",
        "top-fwz1",
        "vk.com",
        "mindbox",
    )

    def _is_relevant_xhr(self, response: Response) -> bool:
        try:
            ctype = (response.headers.get("content-type") or "").lower()
            if "json" not in ctype:
                return False
            url_low = response.url.lower()
            if any(bad in url_low for bad in self._ignored_xhr_hosts):
                return False
            url_no_query = url_low.split("?", 1)[0]
            return any(kw in url_no_query for kw in self.xhr_url_keywords)
        except Exception:
            return False

    async def extract_dom_candidates(self, page: Page) -> list[dict[str, Any]]:
        """Fallback DOM extractor overridden by store scrapers if XHR fails."""
        return []

    async def _route_handler(self, route: Route) -> None:
        if route.request.resource_type in ("image", "font", "media"):
            await route.abort()
        else:
            await route.continue_()

    async def _detect_antibot(self, page: Page) -> str | None:
        try:
            title = (await page.title() or "").lower()
            body_text = await page.evaluate(
                "() => (document.body?.innerText || '').slice(0, 600).toLowerCase()"
            )
            markers = (
                "http 403",
                "403 forbidden",
                "captcha",
                "капча",
                "подтвердите, что вы не робот",
                "verify you are human",
                "доступ ограничен",
                "servicepipe",
                "ddos-guard",
                "qrator",
                "cloudflare",
            )
            for marker in markers:
                if marker in title or marker in body_text:
                    return marker
        except Exception:
            pass
        return None

    def _save_debug_dump(
        self,
        product_id: str,
        query: str,
        page_url: str,
        page_title: str,
        xhr_payloads: list[dict[str, Any]],
        dom_candidates: list[dict[str, Any]],
    ) -> Path:
        DEBUG_DIR.mkdir(parents=True, exist_ok=True)
        ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
        out_path = DEBUG_DIR / f"{self.store}_{product_id}_{ts}.json"
        dump = {
            "store": self.store,
            "product_id": product_id,
            "query": query,
            "page_url": page_url,
            "page_title": page_title,
            "xhr_count": len(xhr_payloads),
            "xhr_payloads": xhr_payloads,
            "dom_candidates": dom_candidates,
        }
        out_path.write_text(json.dumps(dump, ensure_ascii=False, indent=2), encoding="utf-8")
        return out_path

    async def scrape_rules(
        self,
        rules: list[ProductRule],
        should_stop: Callable[[], bool] | None = None,
    ) -> list[dict[str, Any]]:
        if self.persist_to_db:
            init_db()
        self.errors = []
        self.store_blocked_reason = None
        results: list[dict[str, Any]] = []
        state_path = self.state_file_override or STATE_FILES.get(self.store)

        launch_kwargs: dict[str, Any] = {"headless": self.headless}
        proxy_cfg = parse_proxy_config(self.proxy_url)
        if proxy_cfg:
            launch_kwargs["proxy"] = proxy_cfg

        async with async_playwright() as pw:
            browser = await pw.chromium.launch(**launch_kwargs)
            ctx_kwargs: dict[str, Any] = {
                "locale": "ru-RU",
                "viewport": {"width": 1366, "height": 860},
                "extra_http_headers": {
                    "Accept-Language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
                },
                "user_agent": (
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/131.0.0.0 Safari/537.36"
                ),
            }
            if state_path and state_path.exists() and state_path.stat().st_size > 2:
                ctx_kwargs["storage_state"] = str(state_path)
                self._log(f"[{self.store}] Загружена сохранённая сессия: {state_path.name}")
            else:
                self._log(f"[{self.store}] Сохранённая сессия не найдена, запуск без state_*.json")

            context: BrowserContext = await browser.new_context(**ctx_kwargs)
            await context.route("**/*", self._route_handler)
            page = await context.new_page()

            try:
                for idx, rule in enumerate(rules):
                    if should_stop and should_stop():
                        self._log(f"[{self.store}] Парсинг остановлен пользователем.")
                        break

                    record = await self._scrape_single(page, rule)
                    if record:
                        results.append(record)

                    if self.store_blocked_reason:
                        self._log(f"[{self.store}] Остановка обхода: {self.store_blocked_reason}")
                        break

                    if idx < len(rules) - 1:
                        if should_stop and should_stop():
                            break
                        await asyncio.sleep(random.uniform(1.5, 3.5))
            finally:
                await context.close()
                await browser.close()

        return results

    async def _scrape_single(self, page: Page, rule: ProductRule) -> dict[str, Any] | None:
        captured_json: list[dict[str, Any]] = []
        json_arrived = asyncio.Event()

        async def on_response(response: Response) -> None:
            if not self._is_relevant_xhr(response):
                return
            try:
                if response.status >= 400:
                    return
                data = await response.json()
                captured_json.append({"url": response.url, "status": response.status, "data": data})
                if extract_candidates_from_json(data, base_url=self.base_url):
                    json_arrived.set()
            except Exception:
                pass

        listener = lambda resp: asyncio.create_task(on_response(resp))
        page.on("response", listener)

        search_url = self.build_search_url(rule.query)
        page_title = ""
        nav_status = None
        nav_server = ""
        try:
            try:
                nav_resp = await page.goto(search_url, wait_until="domcontentloaded", timeout=15000)
                if nav_resp is not None:
                    nav_status = nav_resp.status
                    nav_server = (nav_resp.headers.get("server") or "").strip()
            except Exception as nav_err:
                self.errors.append(f"Ошибка загрузки {search_url}: {nav_err}")
                self._log(f"[{self.store}] «{rule.query}» -> ошибка загрузки страницы: {nav_err}")

            # Wait up to 11s for at least one relevant JSON response unless navigation returned 401/403
            if nav_status not in (401, 403):
                try:
                    await asyncio.wait_for(json_arrived.wait(), timeout=11.0)
                    await asyncio.sleep(0.8)
                except asyncio.TimeoutError:
                    pass

            try:
                page_title = await page.title()
            except Exception:
                page_title = ""

            antibot = await self._detect_antibot(page)
            if nav_status in (401, 403) or antibot:
                srv_note = f" ({nav_server})" if nav_server else ""
                status_note = f"HTTP {nav_status}" if nav_status in (401, 403) else f"защита ({antibot})"
                reason = f"{status_note}{srv_note} на {self.base_url} — нужна сессия или домашний IP"
                self.store_blocked_reason = reason
                self.errors.append(reason)
                self._log(f"[{self.store}] «{rule.query}» -> {reason}")

            xhr_candidates: list[dict[str, Any]] = []
            for entry in captured_json:
                xhr_candidates.extend(
                    extract_candidates_from_json(entry["data"], base_url=self.base_url)
                )

            source = "xhr"
            raw_candidates = xhr_candidates
            dom_candidates: list[dict[str, Any]] = []

            if not raw_candidates and not self.store_blocked_reason:
                dom_candidates = await self.extract_dom_candidates(page)
                if dom_candidates:
                    raw_candidates = dom_candidates
                    source = "dom"

            # Secondary fallback URL on HTTP 200 when primary page yielded nothing
            fallback_url = self.build_fallback_search_url(rule.query)
            if (
                not raw_candidates
                and not self.store_blocked_reason
                and fallback_url
                and nav_status == 200
            ):
                try:
                    fb_resp = await page.goto(fallback_url, wait_until="domcontentloaded", timeout=15000)
                    if fb_resp is not None and fb_resp.status == 200:
                        await asyncio.sleep(2.0)
                        for entry in captured_json:
                            xhr_candidates.extend(
                                extract_candidates_from_json(entry["data"], base_url=self.base_url)
                            )
                        if xhr_candidates:
                            raw_candidates = xhr_candidates
                            source = "xhr"
                        else:
                            dom_candidates = await self.extract_dom_candidates(page)
                            if dom_candidates:
                                raw_candidates = dom_candidates
                                source = "dom"
                except Exception:
                    pass

            best = select_best_product(raw_candidates, rule)
            if best:
                best["store"] = self.store
                best["source"] = source
                if not best.get("url"):
                    best["url"] = search_url
                best["updated_at"] = datetime.now(timezone.utc).isoformat()
                if self.persist_to_db:
                    upsert_price(best)

                weight_str = (
                    f"{best['units_count']} шт"
                    if best.get("units_count")
                    else f"{int(best['weight_grams'])} г"
                    if best.get("weight_grams")
                    else "?"
                )
                self._log(
                    f"[{self.store}] «{rule.query}» -> XHR: {len(captured_json)} -> "
                    f"товаров: {len(raw_candidates)} ({source}) -> "
                    f"выбран: {best['product_title']} ({weight_str}) — "
                    f"{best['display_price']} ₽/{best['display_unit']}"
                )
                return best

            # Nothing selected
            if not antibot and nav_status not in (401, 403):
                self.errors.append(f"{rule.product_id}: подходящий товар не найден")
            if self.debug:
                dump_path = self._save_debug_dump(
                    product_id=rule.product_id,
                    query=rule.query,
                    page_url=page.url,
                    page_title=page_title,
                    xhr_payloads=captured_json,
                    dom_candidates=dom_candidates,
                )
                self._log(
                    f"[{self.store}] «{rule.query}» -> XHR: {len(captured_json)} -> "
                    f"товаров: {len(raw_candidates)} ({source}) -> подходящий товар не найден "
                    f"(debug сохранен: {dump_path.name})"
                )
            else:
                self._log(
                    f"[{self.store}] «{rule.query}» -> XHR: {len(captured_json)} -> "
                    f"товаров: {len(raw_candidates)} ({source}) -> подходящий товар не найден"
                )
            return None
        finally:
            try:
                page.remove_listener("response", listener)
            except Exception:
                pass
