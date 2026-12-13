import { useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';

const STORE_NAMES = [
  { id: 'magnit', label: 'Магнит' },
  { id: 'monetka', label: 'Монетка' },
];

const STATUS_BADGES = {
  ok: { text: 'ok', cls: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300' },
  partial: { text: 'partial', cls: 'bg-amber-500/15 border-amber-500/35 text-amber-300' },
  cached: { text: 'cached', cls: 'bg-[#222733] border-[#373E4D] text-[#CBD5E1]' },
};

function formatUpdatedAt(isoString) {
  if (!isoString) return 'нет данных';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function PricesStatusCard({
  pricesMeta,
  scrapedByProduct,
  priceSourceMode,
  manualCount,
  reloading,
  loadNotice,
  onReloadPrices,
  onTogglePriceSourceMode,
}) {
  const [expandedStoreErrors, setExpandedStoreErrors] = useState({});
  const storesMeta = pricesMeta?.stores ?? {};
  const loadedCount = Object.keys(scrapedByProduct ?? {}).length;

  const toggleErrors = (storeId) => {
    setExpandedStoreErrors((prev) => ({
      ...prev,
      [storeId]: !prev[storeId],
    }));
  };

  return (
    <section className="rounded-xl bg-[#171A21] border border-[#262B36] p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-sm font-semibold text-[#E6EAF2]">
            Цены магазинов (prices.json)
          </h2>
          <p className="text-xs text-[#949CAE]">
            Обновлено: <span className="text-[#E6EAF2]">{formatUpdatedAt(pricesMeta?.updated_at)}</span>
            {' · '}позиций: {loadedCount}
            {' · '}ручных правок: {manualCount}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onReloadPrices}
            disabled={reloading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F1115] border border-[#262B36] px-3 py-1.5 text-xs font-medium text-[#E6EAF2] hover:border-[#373E4D] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${reloading ? 'animate-spin' : ''}`} />
            {reloading ? 'Загрузка...' : 'Перезагрузить свежие цены'}
          </button>

          {loadedCount > 0 && (
            <button
              type="button"
              onClick={onTogglePriceSourceMode}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                priceSourceMode === 'best_store'
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#0F1115] border-[#262B36] text-[#949CAE] hover:text-[#E6EAF2]'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {priceSourceMode === 'best_store'
                ? 'Лучшие цены из stores: включены'
                : 'Применить лучшие цены в рацион'}
            </button>
          )}
        </div>
      </div>

      {/* Store status chips with clickable error details */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {STORE_NAMES.map(({ id, label }) => {
          const st = storesMeta[id] ?? { status: 'cached', updated_count: 0, errors: [] };
          const badge = STATUS_BADGES[st.status] ?? STATUS_BADGES.cached;
          const errors = Array.isArray(st.errors) ? st.errors : [];
          const isOpen = Boolean(expandedStoreErrors[id]);

          return (
            <div
              key={id}
              className="rounded-lg bg-[#0F1115] border border-[#262B36] px-3 py-2 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-[#E6EAF2]">{label}</span>
                    <span
                      className={`rounded border px-1.5 py-0.2 text-[10px] font-semibold uppercase ${badge.cls}`}
                    >
                      {badge.text}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#949CAE] tabular-nums">
                    Обновлено: {st.updated_count ?? 0}
                    {errors.length > 0 && (
                      <span className="text-amber-300"> · ошибок: {errors.length}</span>
                    )}
                  </div>
                </div>

                {errors.length > 0 && (
                  <button
                    type="button"
                    onClick={() => toggleErrors(id)}
                    aria-expanded={isOpen}
                    title="Показать подробности ошибок"
                    className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 border border-amber-500/30 px-2 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20 cursor-pointer shrink-0"
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    {isOpen ? (
                      <ChevronUp className="w-3 h-3" />
                    ) : (
                      <ChevronDown className="w-3 h-3" />
                    )}
                  </button>
                )}
              </div>

              {isOpen && errors.length > 0 && (
                <ul className="border-t border-[#262B36] pt-2 space-y-1 text-[11px] text-amber-200/90 leading-snug">
                  {errors.map((err, idx) => (
                    <li key={idx} className="break-words">
                      • {err}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      {loadNotice && (
        <p className="text-[11px] text-amber-300">{loadNotice}</p>
      )}
    </section>
  );
}
