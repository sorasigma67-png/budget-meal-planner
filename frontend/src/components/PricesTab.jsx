import { useState, useMemo, useEffect } from 'react';
import { Home, RotateCcw, Search } from 'lucide-react';
import { getProductPrice } from '../utils/nutrition.js';
import PricesStatusCard from './PricesStatusCard.jsx';

const STORE_LABELS = {
  magnit: 'Магнит',
  monetka: 'Монетка',
};

function PriceChangeBadge({ pct }) {
  if (typeof pct !== 'number' || !Number.isFinite(pct) || Math.abs(pct) < 0.5) {
    return null;
  }
  const rounded = Math.round(pct);
  const dropped = rounded < 0;
  return (
    <span
      className={`rounded px-1 py-0.2 text-[10px] font-semibold tabular-nums ${
        dropped
          ? 'bg-emerald-500/20 text-emerald-300'
          : 'bg-rose-500/20 text-rose-300'
      }`}
    >
      {dropped ? `${rounded}%` : `+${rounded}%`}
    </span>
  );
}

function PriceRow({
  product,
  effectivePrices,
  isManual,
  selectedStore,
  scrapedEntry,
  pantryEntry,
  onSetManualPrice,
  onSelectStore,
  onResetOne,
  onUpdatePantry,
}) {
  const effectivePrice100 = getProductPrice(product, effectivePrices);
  const effectivePackPrice = Math.round(
    (effectivePrice100 * product.packWeightGrams) / 100
  );
  const inStock = Boolean(pantryEntry?.inStock);

  const [draft100, setDraft100] = useState(String(Math.round(effectivePrice100 * 10) / 10));
  const [draftPack, setDraftPack] = useState(String(effectivePackPrice));

  useEffect(() => {
    setDraft100(String(Math.round(effectivePrice100 * 10) / 10));
    setDraftPack(String(effectivePackPrice));
  }, [effectivePrice100, effectivePackPrice]);

  const handle100Change = (e) => {
    const raw = e.target.value;
    setDraft100(raw);
    const parsed = Number(raw);
    if (raw !== '' && Number.isFinite(parsed) && parsed > 0) {
      onSetManualPrice(product.id, parsed);
    }
  };

  const handle100Blur = () => {
    const parsed = Number(draft100);
    if (draft100 === '' || !Number.isFinite(parsed) || parsed <= 0) {
      setDraft100(String(Math.round(effectivePrice100 * 10) / 10));
    }
  };

  const handlePackChange = (e) => {
    const raw = e.target.value;
    setDraftPack(raw);
    const parsed = Number(raw);
    if (raw !== '' && Number.isFinite(parsed) && parsed > 0) {
      const pricePer100 = (parsed * 100) / product.packWeightGrams;
      onSetManualPrice(product.id, Math.round(pricePer100 * 100) / 100);
    }
  };

  const handlePackBlur = () => {
    const parsed = Number(draftPack);
    if (draftPack === '' || !Number.isFinite(parsed) || parsed <= 0) {
      setDraftPack(String(effectivePackPrice));
    }
  };

  const storeRecords = ['magnit', 'monetka']
    .map((s) => scrapedEntry?.[s])
    .filter(Boolean);

  return (
    <div className="px-4 py-3 space-y-2">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-[#E6EAF2] truncate">
              {product.name}
            </span>
            {isManual && (
              <span
                title="Ручная правка цены"
                className="inline-block w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
              />
            )}
          </div>
          <div className="text-xs text-[#949CAE] tabular-nums">
            Б {product.protein} · Ж {product.fat} · У {product.carbs} · {product.calories} ккал / 100 г · уп. {product.packWeightGrams} г
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="flex items-center gap-1.5">
            <input
              type="number"
              inputMode="decimal"
              min={1}
              step="any"
              value={draft100}
              onChange={handle100Change}
              onBlur={handle100Blur}
              aria-label={`${product.name} цена за 100 г`}
              className="w-20 rounded-lg bg-[#0F1115] border border-[#262B36] px-2.5 py-1.5 text-xs text-right text-[#E6EAF2] tabular-nums focus:outline-none focus:border-emerald-500/60"
            />
            <span className="text-[11px] text-[#6B7280] w-11">₽/100 г</span>
          </label>

          <label className="flex items-center gap-1.5">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              step="1"
              value={draftPack}
              onChange={handlePackChange}
              onBlur={handlePackBlur}
              aria-label={`${product.name} цена за упаковку`}
              className="w-20 rounded-lg bg-[#0F1115] border border-[#262B36] px-2.5 py-1.5 text-xs text-right text-[#E6EAF2] tabular-nums focus:outline-none focus:border-emerald-500/60"
            />
            <span className="text-[11px] text-[#6B7280] w-9">₽/уп</span>
          </label>

          <button
            type="button"
            onClick={() => onResetOne(product.id)}
            disabled={!isManual}
            title="Сбросить ручную цену этого продукта"
            className={`p-1.5 rounded-lg border transition-colors ${
              isManual
                ? 'bg-[#0F1115] border-[#262B36] text-[#949CAE] hover:text-[#E6EAF2] cursor-pointer'
                : 'border-transparent text-transparent pointer-events-none'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Pantry ("Есть дома") + Store chips */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() =>
            onUpdatePantry(product.id, {
              inStock: !inStock,
              gramsLeft: inStock ? null : pantryEntry?.gramsLeft ?? null,
            })
          }
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
            inStock
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : 'bg-[#0F1115] border-[#262B36] text-[#949CAE] hover:text-[#E6EAF2]'
          }`}
        >
          <Home className="w-3 h-3" />
          Есть дома
        </button>

        {inStock && (
          <label className="inline-flex items-center gap-1 text-[11px] text-[#949CAE]">
            <input
              type="number"
              min={0}
              step={10}
              value={pantryEntry?.gramsLeft ?? ''}
              onChange={(e) => {
                const raw = e.target.value;
                const val = raw === '' ? null : Math.max(0, Math.round(Number(raw) || 0));
                onUpdatePantry(product.id, { inStock: true, gramsLeft: val });
              }}
              placeholder="достаточно"
              className="w-24 rounded-md bg-[#0F1115] border border-[#262B36] px-2 py-0.5 text-[11px] text-[#E6EAF2] placeholder:text-[#6B7280] tabular-nums focus:outline-none focus:border-emerald-500/60"
            />
            <span>г</span>
          </label>
        )}

        {storeRecords.map((rec) => {
          const isSelected =
            !isManual &&
            (selectedStore === rec.store ||
              (!selectedStore && scrapedEntry?.best?.store === rec.store));
          return (
            <button
              key={rec.store}
              type="button"
              onClick={() => onSelectStore(product.id, rec.store)}
              title={`${rec.product_title} (${rec.raw_price} ₽) — выбрать цену этого магазина`}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] tabular-nums transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/20'
                  : 'bg-[#0F1115] border-[#262B36] text-[#949CAE] hover:text-[#E6EAF2]'
              }`}
            >
              <span>{STORE_LABELS[rec.store] ?? rec.store}:</span>
              <span className="font-semibold">
                {rec.display_price} ₽/{rec.display_unit}
              </span>
              <PriceChangeBadge pct={rec.price_change_pct} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function PricesTab({
  products,
  effectivePrices,
  manualPrices,
  priceSourceMode,
  selectedStoreByProduct,
  pricesMeta,
  scrapedByProduct,
  pantry,
  reloadingPrices,
  pricesNotice,
  onReloadPrices,
  onTogglePriceSourceMode,
  onSetManualPrice,
  onSelectStore,
  onResetOne,
  onResetAllManual,
  onUpdatePantry,
}) {
  const [query, setQuery] = useState('');
  const manualCount = Object.keys(manualPrices).length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => p.name.toLowerCase().includes(q));
  }, [products, query]);

  return (
    <div className="space-y-4">
      <PricesStatusCard
        pricesMeta={pricesMeta}
        scrapedByProduct={scrapedByProduct}
        priceSourceMode={priceSourceMode}
        manualCount={manualCount}
        reloading={reloadingPrices}
        loadNotice={pricesNotice}
        onReloadPrices={onReloadPrices}
        onTogglePriceSourceMode={onTogglePriceSourceMode}
      />

      <div className="rounded-xl bg-[#171A21] border border-[#262B36] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск продукта..."
            className="w-full rounded-lg bg-[#0F1115] border border-[#262B36] pl-9 pr-3 py-2 text-sm text-[#E6EAF2] placeholder:text-[#6B7280] focus:outline-none focus:border-emerald-500/60"
          />
        </div>

        <button
          type="button"
          onClick={onResetAllManual}
          disabled={manualCount === 0}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
            manualCount > 0
              ? 'bg-[#0F1115] border-[#262B36] text-[#E6EAF2] hover:border-[#373E4D] cursor-pointer'
              : 'bg-[#0F1115]/50 border-[#262B36]/50 text-[#6B7280] cursor-not-allowed'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Сбросить ручные правки{manualCount > 0 ? ` (${manualCount})` : ''}
        </button>
      </div>

      <div className="rounded-xl bg-[#171A21] border border-[#262B36] divide-y divide-[#262B36]/80">
        {filtered.length > 0 ? (
          filtered.map((product) => (
            <PriceRow
              key={product.id}
              product={product}
              effectivePrices={effectivePrices}
              isManual={typeof manualPrices[product.id] === 'number'}
              selectedStore={selectedStoreByProduct?.[product.id]}
              scrapedEntry={scrapedByProduct?.[product.id]}
              pantryEntry={pantry?.[product.id]}
              onSetManualPrice={onSetManualPrice}
              onSelectStore={onSelectStore}
              onResetOne={onResetOne}
              onUpdatePantry={onUpdatePantry}
            />
          ))
        ) : (
          <div className="px-4 py-8 text-center text-sm text-[#949CAE]">
            Ничего не найдено по запросу «{query}»
          </div>
        )}
      </div>
    </div>
  );
}
