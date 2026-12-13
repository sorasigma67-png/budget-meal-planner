import { useState, useMemo } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Home,
  RotateCcw,
} from 'lucide-react';
import { aggregateShoppingList, formatWeight } from '../utils/nutrition.js';

const HORIZONS = [
  { days: 1, label: '1 день' },
  { days: 3, label: '3 дня' },
  { days: 7, label: '7 дней' },
];

const STORE_LABELS = {
  magnit: 'Магнит',
  monetka: 'Монетка',
};

export default function ShoppingTab({
  plan,
  days,
  onChangeDays,
  mealsById,
  productsById,
  customPrices,
  pantry,
  scrapedByProduct,
  selectedStoreByProduct,
  extraSnacks,
  checkedProducts,
  onToggleChecked,
  onClearChecked,
  onTogglePantry,
}) {
  const [copied, setCopied] = useState(false);
  const [pantryExpanded, setPantryExpanded] = useState(false);

  const {
    toBuyItems,
    pantryItems,
    groupedToBuy,
    rationCost,
    toBuyPackCost,
  } = useMemo(
    () =>
      aggregateShoppingList(plan, days, mealsById, productsById, customPrices, {
        pantry,
        scrapedByProduct,
        selectedStoreByProduct,
        extraSnacks,
      }),
    [
      plan,
      days,
      mealsById,
      productsById,
      customPrices,
      pantry,
      scrapedByProduct,
      selectedStoreByProduct,
      extraSnacks,
    ]
  );

  const checkedCount = toBuyItems.filter((item) => checkedProducts[item.productId]).length;

  const sortGroupItems = (items) => {
    const unchecked = items.filter((i) => !checkedProducts[i.productId]);
    const checked = items.filter((i) => Boolean(checkedProducts[i.productId]));
    return [...unchecked, ...checked];
  };

  const handleCopy = async () => {
    const dayWord = days === 1 ? 'день' : days < 5 ? 'дня' : 'дней';
    const lines = [
      `Список покупок на ${days} ${dayWord}`,
      `Стоимость рациона: ${rationCost} ₽ | К оплате (по упаковкам): ${toBuyPackCost} ₽`,
      '',
    ];

    for (const group of groupedToBuy) {
      lines.push(`▸ ${group.label} (${group.packCost} ₽)`);
      for (const item of group.items) {
        const brandPart = item.storeTitle
          ? ` [${STORE_LABELS[item.storeName] ?? item.storeName}: ${item.storeTitle}]`
          : '';
        const packPart = `${item.packsToBuy} уп. × ${formatWeight(item.realPackGrams)}`;
        const leftoverPart =
          item.leftoverGrams > 0 ? `, остаток ~${formatWeight(item.leftoverGrams)}` : '';
        lines.push(
          `• ${item.product.name}${brandPart} — ${packPart} (нужно ${formatWeight(item.toBuyGrams)}${leftoverPart}) — ${item.packCost} ₽`
        );
      }
      lines.push('');
    }

    if (pantryItems.length > 0) {
      lines.push(
        `Уже есть дома: ${pantryItems.map((i) => i.product.name).join(', ')}`
      );
    }

    const text = lines.join('\n').trim();

    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-4">
      {/* Top controls & two summary totals */}
      <div className="rounded-xl bg-[#171A21] border border-[#262B36] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-[#E6EAF2]">Список покупок</h2>
              <span className="text-xs text-[#949CAE] tabular-nums">
                ({checkedCount}/{toBuyItems.length})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
              <span className="text-[#949CAE]">
                Общая стоимость рациона:{' '}
                <span className="text-[#E6EAF2] font-semibold">{rationCost} ₽</span>
              </span>
              <span className="text-[#949CAE]">
                Нужно докупить в магазине:{' '}
                <span className="text-emerald-400 font-semibold">{toBuyPackCost} ₽</span>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg bg-[#0F1115] border border-[#262B36] p-0.5">
              {HORIZONS.map((h) => {
                const active = days === h.days;
                return (
                  <button
                    key={h.days}
                    type="button"
                    onClick={() => onChangeDays(h.days)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#222733] text-emerald-400'
                        : 'text-[#949CAE] hover:text-[#E6EAF2]'
                    }`}
                  >
                    {h.label}
                  </button>
                );
              })}
            </div>

            {checkedCount > 0 && (
              <button
                type="button"
                onClick={onClearChecked}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F1115] border border-[#262B36] px-3 py-1.5 text-xs font-medium text-[#949CAE] hover:text-[#E6EAF2] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Снять отметки
              </button>
            )}

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B0D10] px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Скопировано
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Скопировать список
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Grouped by supermarket department */}
      {groupedToBuy.length > 0 ? (
        <div className="space-y-3">
          {groupedToBuy.map((group) => (
            <section
              key={group.id}
              className="rounded-xl bg-[#171A21] border border-[#262B36] overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-[#13161C] border-b border-[#262B36] flex items-center justify-between text-xs">
                <span className="font-semibold text-[#E6EAF2]">{group.label}</span>
                <span className="text-[#949CAE] tabular-nums">{group.packCost} ₽</span>
              </div>

              <div className="divide-y divide-[#262B36]/80">
                {sortGroupItems(group.items).map((item) => {
                  const isChecked = Boolean(checkedProducts[item.productId]);
                  return (
                    <div
                      key={item.productId}
                      className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[#1C2029] ${
                        isChecked ? 'opacity-50' : ''
                      }`}
                    >
                      <label className="flex items-start gap-3 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => onToggleChecked(item.productId)}
                          className="sr-only"
                        />
                        <span
                          className={`mt-0.5 w-4.5 h-4.5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                            isChecked
                              ? 'bg-emerald-500 border-emerald-500 text-[#0B0D10]'
                              : 'bg-[#0F1115] border-[#373E4D]'
                          }`}
                        >
                          {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>

                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`text-sm font-medium ${
                                isChecked
                                  ? 'line-through text-[#949CAE]'
                                  : 'text-[#E6EAF2]'
                              }`}
                            >
                              {item.product.name}
                            </span>
                            {item.storeTitle && (
                              <span className="text-[11px] text-emerald-400/90 truncate max-w-[240px]">
                                ({STORE_LABELS[item.storeName] ?? item.storeName}: {item.storeTitle})
                              </span>
                            )}
                          </div>

                          <div className="text-xs text-[#949CAE] tabular-nums">
                            Нужно {formatWeight(item.toBuyGrams)}
                            {item.approxUnits && (
                              <span>
                                {' '}
                                (~{item.approxUnits} {item.product.unitLabel})
                              </span>
                            )}
                            {item.coveredGrams > 0 && (
                              <span className="text-emerald-400">
                                {' '}
                                · дома {formatWeight(item.coveredGrams)}
                              </span>
                            )}
                          </div>

                          <div className="text-[11px] text-[#6B7280] tabular-nums">
                            {item.packsToBuy} уп. × {formatWeight(item.realPackGrams)} ={' '}
                            {formatWeight(item.boughtGrams)}
                            {item.leftoverGrams > 0 && (
                              <span>, остаток ~{formatWeight(item.leftoverGrams)}</span>
                            )}
                          </div>
                        </div>
                      </label>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onTogglePantry?.(item.productId, true)}
                          title="Отметить: уже есть дома"
                          className="p-1.5 rounded-lg bg-[#0F1115] border border-[#262B36] text-[#949CAE] hover:text-emerald-400 hover:border-emerald-500/40 transition-colors cursor-pointer"
                        >
                          <Home className="w-3.5 h-3.5" />
                        </button>

                        <div
                          className={`text-sm font-semibold tabular-nums text-right min-w-[52px] ${
                            isChecked ? 'line-through text-[#6B7280]' : 'text-[#E6EAF2]'
                          }`}
                        >
                          {item.packCost} ₽
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="rounded-xl bg-[#171A21] border border-[#262B36] px-4 py-8 text-center text-sm text-emerald-300">
          Все нужные продукты уже есть дома!
        </div>
      )}

      {/* Collapsed block: Already in pantry */}
      {pantryItems.length > 0 && (
        <section className="rounded-xl bg-[#171A21] border border-[#262B36] overflow-hidden">
          <button
            type="button"
            onClick={() => setPantryExpanded((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-medium text-[#949CAE] hover:text-[#E6EAF2] cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Home className="w-3.5 h-3.5 text-emerald-400" />
              Уже есть дома ({pantryItems.length})
            </span>
            {pantryExpanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>

          {pantryExpanded && (
            <div className="border-t border-[#262B36]/80 divide-y divide-[#262B36]/60">
              {pantryItems.map((item) => (
                <div
                  key={item.productId}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <span className="text-[#CBD5E1] font-medium">
                      {item.product.name}
                    </span>
                    <span className="text-[#6B7280] ml-2 tabular-nums">
                      нужно {formatWeight(item.totalGrams)} · экономия ~{item.cost} ₽
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onTogglePantry?.(item.productId, false)}
                    className="shrink-0 text-emerald-400 hover:text-emerald-300 cursor-pointer"
                  >
                    Вернуть в список
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
