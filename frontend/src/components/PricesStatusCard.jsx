import { AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';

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
  modifiedCount,
  reloading,
  loadNotice,
  onReloadPrices,
  onApplyBestPrices,
}) {
  const storesMeta = pricesMeta?.stores ?? {};
  const loadedCount = Object.keys(scrapedByProduct ?? {}).length;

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
            {' · '}ручных правок: {modifiedCount}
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
              onClick={onApplyBestPrices}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Применить лучшие цены в рацион
            </button>
          )}
        </div>
      </div>

      {/* Store status chips */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {STORE_NAMES.map(({ id, label }) => {
          const st = storesMeta[id] ?? { status: 'cached', updated_count: 0, errors: [] };
          const badge = STATUS_BADGES[st.status] ?? STATUS_BADGES.cached;
          const errorsCount = Array.isArray(st.errors) ? st.errors.length : 0;

          return (
            <div
              key={id}
              className="rounded-lg bg-[#0F1115] border border-[#262B36] px-3 py-2 flex items-center justify-between gap-2"
            >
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
                  {errorsCount > 0 && (
                    <span className="text-amber-300"> · ошибок: {errorsCount}</span>
                  )}
                </div>
              </div>

              {errorsCount > 0 && (
                <span
                  title={st.errors.slice(0, 3).join('\n')}
                  className="text-amber-400 shrink-0"
                >
                  <AlertCircle className="w-4 h-4" />
                </span>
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
