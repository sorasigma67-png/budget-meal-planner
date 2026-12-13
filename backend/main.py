import asyncio
import socket
import uuid
from collections import deque
from contextlib import asynccontextmanager
from typing import Any, Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .db import (
    create_custom_meal,
    delete_custom_meal,
    get_all_app_state,
    get_price_history,
    get_prices_payload,
    init_db,
    list_custom_meals,
    set_app_state,
)
from .scrapers.catalog_rules import CATALOG_RULES
from .scrapers.magnit import MagnitScraper
from .scrapers.monetka import MonetkaScraper
from .scrapers.session import session_manager


class ScrapeRunRequest(BaseModel):
    stores: list[Literal["magnit", "monetka"]] = Field(
        default_factory=lambda: ["magnit", "monetka"]
    )
    product_ids: list[str] | None = None
    debug: bool = True


class CustomIngredientInput(BaseModel):
    productId: str
    grams: float = Field(gt=0, le=5000)
    scalable: bool = True


class CustomMealCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    category: Literal["breakfast", "lunch", "dinner", "snack"]
    equipment: list[Literal["none", "microwave", "multicooker", "stove"]] = Field(
        min_length=1
    )
    prepMinutes: int = Field(ge=1, le=180)
    ingredients: list[CustomIngredientInput] = Field(min_length=1)
    shortSteps: list[str] = Field(default_factory=list)


class AppStatePutRequest(BaseModel):
    value: Any
    updated_at: str | None = None


class _ScrapeJobState:
    def __init__(self) -> None:
        self.running: bool = False
        self.stop_requested: bool = False
        self.task: asyncio.Task | None = None
        self.logs: deque[str] = deque(maxlen=150)
        self.current_store: str | None = None
        self.processed: int = 0
        self.total: int = 0
        self.found: int = 0

    def append_log(self, msg: str) -> None:
        self.logs.append(msg)

    def to_dict(self) -> dict[str, Any]:
        return {
            "running": self.running,
            "current_store": self.current_store,
            "processed": self.processed,
            "total": self.total,
            "found": self.found,
            "logs": list(self.logs),
        }


job_state = _ScrapeJobState()


def _detect_lan_ip() -> str:
    # 1. Preferred outbound interface IP (UDP connect does not send packets)
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            ip = s.getsockname()[0]
            if ip and not ip.startswith("127."):
                return ip
    except OSError:
        pass

    # 2. Fallback to private IPv4 addresses bound to hostname
    try:
        for ip in socket.gethostbyname_ex(socket.gethostname())[2]:
            if ip.startswith(("192.168.", "10.", "172.")):
                return ip
    except OSError:
        pass

    return "127.0.0.1"


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(title="Ration Prices Scraper API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/network-info")
def api_network_info() -> dict[str, Any]:
    ip = _detect_lan_ip()
    port = 5173
    return {
        "ip": ip,
        "port": port,
        "api_port": 8000,
        "url": f"http://{ip}:{port}",
    }


@app.get("/api/prices")
def api_get_prices() -> dict[str, Any]:
    return get_prices_payload()


@app.get("/api/prices/history/{product_id}")
def api_get_price_history(product_id: str, limit: int = 30) -> dict[str, Any]:
    return {"product_id": product_id, "history": get_price_history(product_id, limit=limit)}


@app.get("/api/custom-meals")
def api_list_custom_meals() -> dict[str, Any]:
    return {"items": list_custom_meals()}


@app.post("/api/custom-meals")
def api_create_custom_meal(body: CustomMealCreateRequest) -> dict[str, Any]:
    steps = [s.strip() for s in body.shortSteps if s and s.strip()]
    if not steps:
        steps = ["Собери и приготовь выбранные ингредиенты."]
    meal = {
        "id": f"custom_{uuid.uuid4().hex[:8]}",
        "name": body.name.strip(),
        "category": body.category,
        "equipment": list(dict.fromkeys(body.equipment)),
        "prepMinutes": body.prepMinutes,
        "ingredients": [ing.model_dump() for ing in body.ingredients],
        "shortSteps": steps,
    }
    return {"item": create_custom_meal(meal)}


@app.delete("/api/custom-meals/{meal_id}")
def api_delete_custom_meal(meal_id: str) -> dict[str, Any]:
    deleted = delete_custom_meal(meal_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Блюдо не найдено")
    return {"status": "deleted", "id": meal_id}


@app.get("/api/state")
def api_get_state() -> dict[str, Any]:
    return {"state": get_all_app_state()}


@app.put("/api/state/{key}")
def api_put_state(key: str, body: AppStatePutRequest) -> dict[str, Any]:
    allowed_keys = {
        "settings",
        "customPrices",
        "plan",
        "shoppingDays",
        "checkedProducts",
        "pantry",
        "blacklistedMealIds",
    }
    if key not in allowed_keys:
        raise HTTPException(status_code=400, detail=f"Unsupported state key: {key}")
    return set_app_state(key, body.value, body.updated_at)


@app.get("/api/scrapers/status")
def api_scraper_status() -> dict[str, Any]:
    return {
        "sessions": session_manager.get_session_status(),
        "job": job_state.to_dict(),
    }


@app.post("/api/scrapers/setup/{store}")
async def api_setup_store(store: Literal["magnit", "monetka"]) -> dict[str, Any]:
    try:
        res = await session_manager.start_setup(store)
        job_state.append_log(
            f"[{store}] Открыто окно настройки города. Выберите адрес/магазин и закройте окно или нажмите «Сохранить и закрыть»."
        )
        return res
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err)) from err


@app.post("/api/scrapers/setup/{store}/confirm")
async def api_confirm_setup(store: Literal["magnit", "monetka"]) -> dict[str, Any]:
    try:
        res = await session_manager.confirm_setup(store)
        if res.get("saved"):
            job_state.append_log(f"[{store}] Сессия сохранена в state_{store}.json.")
        return res
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err)) from err


@app.post("/api/scrapers/run")
async def api_run_scrapers(body: ScrapeRunRequest) -> dict[str, Any]:
    if job_state.running:
        raise HTTPException(status_code=409, detail="Парсер уже запущен")

    if body.product_ids:
        rules = [CATALOG_RULES[pid] for pid in body.product_ids if pid in CATALOG_RULES]
    else:
        rules = list(CATALOG_RULES.values())

    if not rules:
        raise HTTPException(status_code=400, detail="Не указаны корректные товары")

    stores = list(dict.fromkeys(body.stores))
    job_state.running = True
    job_state.stop_requested = False
    job_state.logs.clear()
    job_state.processed = 0
    job_state.found = 0
    job_state.total = len(rules) * len(stores)
    job_state.current_store = None

    async def worker() -> None:
        scraper_map = {
            "magnit": MagnitScraper,
            "monetka": MonetkaScraper,
        }
        try:
            for store in stores:
                if job_state.stop_requested:
                    break
                job_state.current_store = store
                job_state.append_log(
                    f"[{store}] Запуск обновления ({len(rules)} поз., debug={body.debug})..."
                )
                scraper = scraper_map[store](
                    log_fn=job_state.append_log,
                    debug=body.debug,
                    headless=True,
                )

                orig_upsert = scraper._scrape_single

                async def tracked_scrape(page, rule, _orig=orig_upsert):
                    res = await _orig(page, rule)
                    job_state.processed += 1
                    if res:
                        job_state.found += 1
                    return res

                scraper._scrape_single = tracked_scrape  # type: ignore[method-assign]
                await scraper.scrape_rules(
                    rules,
                    should_stop=lambda: job_state.stop_requested,
                )
            job_state.append_log(
                f"Готово: обработано {job_state.processed}/{job_state.total}, найдено {job_state.found}."
            )
        except Exception as exc:
            job_state.append_log(f"Ошибка парсера: {exc}")
        finally:
            job_state.running = False
            job_state.current_store = None

    job_state.task = asyncio.create_task(worker())
    return {"status": "started", "total": job_state.total, "stores": stores}


@app.post("/api/scrapers/stop")
async def api_stop_scrapers() -> dict[str, str]:
    if not job_state.running:
        return {"status": "idle"}
    job_state.stop_requested = True
    job_state.append_log("Запрошена остановка парсинга...")
    return {"status": "stopping"}
