import asyncio
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from playwright.async_api import async_playwright

BACKEND_DIR = Path(__file__).resolve().parent.parent

STATE_FILES: dict[str, Path] = {
    "magnit": BACKEND_DIR / "state_magnit.json",
    "monetka": BACKEND_DIR / "state_monetka.json",
}

STORE_URLS: dict[str, str] = {
    "magnit": "https://magnit.ru/",
    "monetka": "https://www.monetka.ru/",
}


class _ActiveSetup:
    def __init__(self, store: str) -> None:
        self.store = store
        self.stop_event = asyncio.Event()
        self.task: asyncio.Task | None = None
        self.context = None
        self.browser = None
        self.pw = None


class SessionSetupManager:
    def __init__(self) -> None:
        self._active: dict[str, _ActiveSetup] = {}

    def get_session_status(self) -> dict[str, dict[str, Any]]:
        result: dict[str, dict[str, Any]] = {}
        for store, path in STATE_FILES.items():
            exists = path.exists() and path.stat().st_size > 2
            updated_at = (
                datetime.fromtimestamp(path.stat().st_mtime, tz=timezone.utc).isoformat()
                if exists
                else None
            )
            result[store] = {
                "saved": exists,
                "updated_at": updated_at,
                "setup_active": store in self._active,
            }
        return result

    async def start_setup(self, store: str) -> dict[str, Any]:
        if store not in STATE_FILES:
            raise ValueError(f"Unsupported store: {store}")

        if store in self._active:
            return {"status": "already_open", "store": store}

        session = _ActiveSetup(store)
        self._active[store] = session

        async def runner() -> None:
            state_path = STATE_FILES[store]
            try:
                session.pw = await async_playwright().start()
                session.browser = await session.pw.chromium.launch(headless=False)
                ctx_kwargs: dict[str, Any] = {
                    "locale": "ru-RU",
                    "viewport": {"width": 1280, "height": 840},
                }
                if state_path.exists() and state_path.stat().st_size > 2:
                    ctx_kwargs["storage_state"] = str(state_path)

                session.context = await session.browser.new_context(**ctx_kwargs)
                page = await session.context.new_page()
                page.on("close", lambda *_: session.stop_event.set())
                session.context.on("close", lambda *_: session.stop_event.set())

                try:
                    await page.goto(STORE_URLS[store], wait_until="domcontentloaded", timeout=30000)
                except Exception:
                    pass

                # Snapshot storage_state periodically while open so closing the window never loses state
                while not session.stop_event.is_set():
                    try:
                        await session.context.storage_state(path=str(state_path))
                    except Exception:
                        break
                    try:
                        await asyncio.wait_for(session.stop_event.wait(), timeout=1.5)
                    except asyncio.TimeoutError:
                        continue
            finally:
                try:
                    if session.context is not None:
                        await session.context.storage_state(path=str(state_path))
                except Exception:
                    pass
                for obj_name in ("context", "browser"):
                    obj = getattr(session, obj_name, None)
                    if obj is not None:
                        try:
                            await obj.close()
                        except Exception:
                            pass
                if session.pw is not None:
                    try:
                        await session.pw.stop()
                    except Exception:
                        pass
                self._active.pop(store, None)

        session.task = asyncio.create_task(runner())
        return {"status": "opened", "store": store}

    async def confirm_setup(self, store: str) -> dict[str, Any]:
        if store not in STATE_FILES:
            raise ValueError(f"Unsupported store: {store}")

        session = self._active.get(store)
        state_path = STATE_FILES[store]
        if session is not None:
            try:
                if session.context is not None:
                    await session.context.storage_state(path=str(state_path))
            except Exception:
                pass
            session.stop_event.set()
            if session.task is not None:
                try:
                    await asyncio.wait_for(session.task, timeout=6.0)
                except asyncio.TimeoutError:
                    pass

        saved = state_path.exists() and state_path.stat().st_size > 2
        return {"status": "saved" if saved else "not_saved", "store": store, "saved": saved}


session_manager = SessionSetupManager()
