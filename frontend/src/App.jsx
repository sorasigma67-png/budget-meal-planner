import { useState, useEffect, useMemo, useRef } from 'react';
import { Plus, ShoppingBasket, Tags, Utensils } from 'lucide-react';
import { PRODUCTS, PRODUCTS_BY_ID } from './data/products.js';
import { CATEGORIES, MEALS } from './data/meals.js';
import { calcPlanTotals, parseStaticPricesJson } from './utils/nutrition.js';
import {
  buildDiagnosticHint,
  buildMealPlan,
  findReplacementForSlot,
} from './utils/mealPlanner.js';
import SummaryCard from './components/SummaryCard.jsx';
import ParametersPanel from './components/ParametersPanel.jsx';
import MealCard from './components/MealCard.jsx';
import ShoppingTab from './components/ShoppingTab.jsx';
import PricesTab from './components/PricesTab.jsx';
import CustomMealModal from './components/CustomMealModal.jsx';

const STORAGE_KEYS = {
  settings: 'ration_settings_v1',
  customPrices: 'ration_prices_v1',
  plan: 'ration_plan_v1',
  shoppingDays: 'ration_shopping_days_v1',
  checkedProducts: 'ration_checked_v1',
  pantry: 'ration_pantry_v1',
  blacklistedMealIds: 'ration_blacklist_v1',
  customMealsLocal: 'ration_custom_meals_v1',
  pricesSnapshot: 'ration_static_prices_backup_v1',
};

const DEFAULT_SETTINGS = {
  budget: 450,
  targetProtein: 120,
  targetCalories: 2200,
  equipment: ['none', 'microwave', 'multicooker', 'stove'],
  prepMode: 'daily',
  batchDays: 2,
};

const TABS = [
  { id: 'ration', label: 'Рацион', mobileLabel: 'Рацион', Icon: Utensils },
  { id: 'shopping', label: 'Покупки', mobileLabel: 'Покупки', Icon: ShoppingBasket },
  { id: 'prices', label: 'Цены', mobileLabel: 'Цены', Icon: Tags },
];

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function isValidPlan(candidate, mealsById) {
  if (!candidate || typeof candidate !== 'object') return false;
  return CATEGORIES.every((cat) => {
    const slot = candidate[cat];
    return slot && typeof slot.mealId === 'string' && Boolean(mealsById[slot.mealId]);
  });
}

export default function App() {
  const [activeTab, setActiveTab] = useState('ration');
  const [customMealModalOpen, setCustomMealModalOpen] = useState(false);

  const [customMeals, setCustomMeals] = useState(() => {
    const saved = readStorage(STORAGE_KEYS.customMealsLocal, []);
    return Array.isArray(saved) ? saved : [];
  });

  const allMeals = useMemo(() => [...MEALS, ...customMeals], [customMeals]);
  const mealsById = useMemo(
    () => Object.fromEntries(allMeals.map((m) => [m.id, m])),
    [allMeals]
  );

  const [settings, setSettings] = useState(() => {
    const saved = readStorage(STORAGE_KEYS.settings, null);
    if (!saved || typeof saved !== 'object') return DEFAULT_SETTINGS;
    return {
      budget: Number.isFinite(Number(saved.budget)) ? Number(saved.budget) : DEFAULT_SETTINGS.budget,
      targetProtein: Number.isFinite(Number(saved.targetProtein))
        ? Number(saved.targetProtein)
        : DEFAULT_SETTINGS.targetProtein,
      targetCalories: Number.isFinite(Number(saved.targetCalories))
        ? Number(saved.targetCalories)
        : DEFAULT_SETTINGS.targetCalories,
      equipment: Array.isArray(saved.equipment)
        ? saved.equipment
        : DEFAULT_SETTINGS.equipment,
      prepMode: saved.prepMode === 'batch' ? 'batch' : 'daily',
      batchDays: saved.batchDays === 3 ? 3 : 2,
    };
  });

  const [customPrices, setCustomPrices] = useState(() => {
    const saved = readStorage(STORAGE_KEYS.customPrices, {});
    return saved && typeof saved === 'object' ? saved : {};
  });

  const [blacklistedMealIds, setBlacklistedMealIds] = useState(() => {
    const saved = readStorage(STORAGE_KEYS.blacklistedMealIds, []);
    return Array.isArray(saved) ? saved : [];
  });

  const [pantry, setPantry] = useState(() => {
    const saved = readStorage(STORAGE_KEYS.pantry, {});
    return saved && typeof saved === 'object' ? saved : {};
  });

  const [plan, setPlan] = useState(() => {
    const initialMeals = [...MEALS, ...(readStorage(STORAGE_KEYS.customMealsLocal, []) || [])];
    const initialMap = Object.fromEntries(initialMeals.map((m) => [m.id, m]));
    const saved = readStorage(STORAGE_KEYS.plan, null);
    if (isValidPlan(saved, initialMap)) return saved;
    const initial = buildMealPlan({
      settings: DEFAULT_SETTINGS,
      productsById: PRODUCTS_BY_ID,
      customPrices: {},
      meals: initialMeals,
      blacklistedIds: [],
    });
    return initial.plan;
  });

  const [plannerHint, setPlannerHint] = useState(null);
  const [shoppingDays, setShoppingDays] = useState(() => {
    const saved = readStorage(STORAGE_KEYS.shoppingDays, 1);
    return [1, 3, 7].includes(saved) ? saved : 1;
  });

  const [checkedProducts, setCheckedProducts] = useState(() => {
    const saved = readStorage(STORAGE_KEYS.checkedProducts, {});
    return saved && typeof saved === 'object' ? saved : {};
  });

  const [pricesMeta, setPricesMeta] = useState(() => {
    const backup = readStorage(STORAGE_KEYS.pricesSnapshot, null);
    return backup ? parseStaticPricesJson(backup).meta : null;
  });
  const [scrapedByProduct, setScrapedByProduct] = useState(() => {
    const backup = readStorage(STORAGE_KEYS.pricesSnapshot, null);
    return backup ? parseStaticPricesJson(backup).byProduct : {};
  });
  const [reloadingPrices, setReloadingPrices] = useState(false);
  const [pricesNotice, setPricesNotice] = useState('');

  const recentReplacementsRef = useRef({
    breakfast: [],
    lunch: [],
    dinner: [],
    snack: [],
  });

  const loadPricesJson = async (bustCache = true) => {
    setReloadingPrices(true);
    setPricesNotice('');
    try {
      let raw = null;
      try {
        const url = bustCache ? `./prices.json?v=${Date.now()}` : './prices.json';
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        raw = await res.json();
      } catch {
        // Fallback to clean ./prices.json URL so Service Worker NetworkFirst cache answers offline
        const swRes = await fetch('./prices.json');
        if (!swRes.ok) throw new Error(`HTTP ${swRes.status}`);
        raw = await swRes.json();
        setPricesNotice('Офлайн-режим: показаны кэшированные цены.');
      }

      if (raw) {
        const parsed = parseStaticPricesJson(raw);
        setPricesMeta(parsed.meta);
        setScrapedByProduct(parsed.byProduct);
        writeStorage(STORAGE_KEYS.pricesSnapshot, raw);
      }
    } catch {
      setPricesNotice('Не удалось загрузить свежие цены; используются локальные данные.');
    } finally {
      setReloadingPrices(false);
    }
  };

  useEffect(() => {
    loadPricesJson(true);
  }, []);

  useEffect(() => writeStorage(STORAGE_KEYS.settings, settings), [settings]);
  useEffect(() => writeStorage(STORAGE_KEYS.customPrices, customPrices), [customPrices]);
  useEffect(() => writeStorage(STORAGE_KEYS.plan, plan), [plan]);
  useEffect(() => writeStorage(STORAGE_KEYS.shoppingDays, shoppingDays), [shoppingDays]);
  useEffect(() => writeStorage(STORAGE_KEYS.checkedProducts, checkedProducts), [checkedProducts]);
  useEffect(() => writeStorage(STORAGE_KEYS.pantry, pantry), [pantry]);
  useEffect(
    () => writeStorage(STORAGE_KEYS.blacklistedMealIds, blacklistedMealIds),
    [blacklistedMealIds]
  );
  useEffect(() => writeStorage(STORAGE_KEYS.customMealsLocal, customMeals), [customMeals]);

  const totals = useMemo(
    () => calcPlanTotals(plan, mealsById, PRODUCTS_BY_ID, customPrices),
    [plan, mealsById, customPrices]
  );

  const liveHint = useMemo(() => {
    const diagnostic = buildDiagnosticHint({ totals, settings });
    if (!diagnostic) return null;
    if (plannerHint && totals.cost <= settings.budget && totals.protein < settings.targetProtein) {
      return plannerHint;
    }
    return diagnostic;
  }, [totals, settings, plannerHint]);

  const handleUpdateSettings = (patch) => {
    setPlannerHint(null);
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      if (patch.prepMode === 'batch' && prev.prepMode !== 'batch') {
        setPlan((cur) => ({
          ...cur,
          lunch: { ...cur.lunch, locked: true },
          dinner: { ...cur.dinner, locked: true },
        }));
        if (shoppingDays === 1) setShoppingDays(3);
      }
      return next;
    });
  };

  const handleGenerate = () => {
    const result = buildMealPlan({
      settings,
      currentPlan: plan,
      productsById: PRODUCTS_BY_ID,
      customPrices,
      meals: allMeals,
      blacklistedIds: blacklistedMealIds,
      randomize: true,
    });
    setPlan(result.plan);
    setPlannerHint(result.hint);
  };

  const handleToggleLock = (category) => {
    setPlan((prev) => ({
      ...prev,
      [category]: {
        ...prev[category],
        locked: !prev[category].locked,
      },
    }));
  };

  const handleChangeScale = (category, scale) => {
    setPlannerHint(null);
    setPlan((prev) => ({
      ...prev,
      [category]: {
        ...prev[category],
        scale,
      },
    }));
  };

  const handleReplace = (category, extraBlacklist = []) => {
    setPlannerHint(null);
    const currentId = plan[category]?.mealId;
    const history = recentReplacementsRef.current[category] ?? [];
    const nextHistory = currentId ? [...history, currentId].slice(-4) : history;
    recentReplacementsRef.current[category] = nextHistory;

    const replacement = findReplacementForSlot({
      category,
      currentPlan: plan,
      settings,
      productsById: PRODUCTS_BY_ID,
      customPrices,
      meals: allMeals,
      blacklistedIds: [...blacklistedMealIds, ...extraBlacklist],
      recentIds: nextHistory,
    });

    const keepLocked =
      settings.prepMode === 'batch' && (category === 'lunch' || category === 'dinner');

    setPlan((prev) => ({
      ...prev,
      [category]: {
        mealId: replacement.mealId,
        scale: replacement.scale,
        locked: keepLocked,
      },
    }));
  };

  const handleBlacklistMeal = (mealId, category) => {
    setBlacklistedMealIds((prev) => (prev.includes(mealId) ? prev : [...prev, mealId]));
    handleReplace(category, [mealId]);
  };

  const handleRestoreBlacklisted = (mealId) => {
    setBlacklistedMealIds((prev) => prev.filter((id) => id !== mealId));
  };

  const handleRestoreAllBlacklisted = () => {
    setBlacklistedMealIds([]);
  };

  const handleCreateCustomMeal = async (payload) => {
    const created = {
      ...payload,
      id: `custom_${Date.now().toString(36)}`,
      isCustom: true,
    };

    setCustomMeals((prev) => [created, ...prev]);

    setPlan((prev) => ({
      ...prev,
      [created.category]: {
        mealId: created.id,
        scale: 1,
        locked: true,
      },
    }));
  };

  const handleDeleteCustomMeal = (mealId, category) => {
    setCustomMeals((prev) => prev.filter((m) => m.id !== mealId));
    if (plan[category]?.mealId === mealId) {
      handleReplace(category, [mealId]);
    }
  };

  const handleSetPrice = (productId, pricePer100g) => {
    setPlannerHint(null);
    setCustomPrices((prev) => ({ ...prev, [productId]: pricePer100g }));
  };

  const handleResetOnePrice = (productId) => {
    setPlannerHint(null);
    setCustomPrices((prev) => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });
  };

  const handleResetAllPrices = () => {
    setPlannerHint(null);
    setCustomPrices({});
  };

  const handleApplyBestScrapedPrices = () => {
    setPlannerHint(null);
    setCustomPrices((prev) => {
      const next = { ...prev };
      for (const [pid, entry] of Object.entries(scrapedByProduct)) {
        if (entry?.best?.price_per_100g > 0) {
          next[pid] = entry.best.price_per_100g;
        }
      }
      return next;
    });
  };

  const handleUpdatePantry = (productId, entry) => {
    setPantry((prev) => {
      const next = { ...prev };
      if (!entry?.inStock) {
        delete next[productId];
      } else {
        next[productId] = {
          inStock: true,
          gramsLeft:
            typeof entry.gramsLeft === 'number' && Number.isFinite(entry.gramsLeft)
              ? entry.gramsLeft
              : null,
        };
      }
      return next;
    });
  };

  const handleToggleChecked = (productId) => {
    setCheckedProducts((prev) => ({
      ...prev,
      [productId]: !prev[productId],
    }));
  };

  const handleClearChecked = () => {
    setCheckedProducts({});
  };

  const handleExportData = () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      customPrices,
      customMeals,
      blacklistedMealIds,
      pantry,
      shoppingDays,
      checkedProducts,
      plan,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ration-data-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportData = (data) => {
    if (!data || typeof data !== 'object') {
      throw new Error('Invalid JSON');
    }
    const nextCustomMeals = Array.isArray(data.customMeals) ? data.customMeals : customMeals;
    const mergedMeals = [...MEALS, ...nextCustomMeals];
    const mergedMap = Object.fromEntries(mergedMeals.map((m) => [m.id, m]));

    if (Array.isArray(data.customMeals)) setCustomMeals(data.customMeals);
    if (data.settings && typeof data.settings === 'object') {
      setSettings((prev) => ({ ...prev, ...data.settings }));
    }
    if (data.customPrices && typeof data.customPrices === 'object') {
      setCustomPrices(data.customPrices);
    }
    if (Array.isArray(data.blacklistedMealIds)) {
      setBlacklistedMealIds(data.blacklistedMealIds);
    }
    if (data.pantry && typeof data.pantry === 'object') {
      setPantry(data.pantry);
    }
    if ([1, 3, 7].includes(data.shoppingDays)) {
      setShoppingDays(data.shoppingDays);
    }
    if (data.checkedProducts && typeof data.checkedProducts === 'object') {
      setCheckedProducts(data.checkedProducts);
    }
    if (isValidPlan(data.plan, mergedMap)) {
      setPlan(data.plan);
    }
  };

  const batchDays = settings.prepMode === 'batch' ? (settings.batchDays === 3 ? 3 : 2) : 1;

  return (
    <div className="min-h-screen bg-[#0F1115] text-[#E6EAF2] main-safe-bottom">
      {/* Header + Desktop Nav */}
      <header className="sticky top-0 z-20 bg-[#0F1115]/90 backdrop-blur border-b border-[#262B36] safe-top">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
            <h1 className="text-sm sm:text-base font-semibold tracking-tight truncate">
              Конструктор рациона
            </h1>
            <span className="hidden sm:inline text-xs text-[#6B7280] tabular-nums">
              {totals.cost} ₽ · {totals.protein} г белка
            </span>
          </div>

          <nav className="hidden lg:flex items-center gap-1 rounded-lg bg-[#171A21] border border-[#262B36] p-1">
            {TABS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#222733] text-emerald-400'
                      : 'text-[#949CAE] hover:text-[#E6EAF2]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-6xl mx-auto px-4 py-5">
        {activeTab === 'ration' && (
          <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-5 items-start">
            <div className="space-y-4 lg:sticky lg:top-20">
              <SummaryCard totals={totals} settings={settings} hint={liveHint} />
              <ParametersPanel
                settings={settings}
                onUpdateSettings={handleUpdateSettings}
                onGenerate={handleGenerate}
                blacklistedMealIds={blacklistedMealIds}
                mealsById={mealsById}
                onRestoreBlacklisted={handleRestoreBlacklisted}
                onRestoreAllBlacklisted={handleRestoreAllBlacklisted}
                onExportData={handleExportData}
                onImportData={handleImportData}
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[#949CAE]">
                  Блюда на день{' '}
                  {batchDays > 1 ? `(обед и ужин с запасом на ${batchDays} дня)` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setCustomMealModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#171A21] border border-[#262B36] px-3 py-1.5 text-xs font-medium text-emerald-400 hover:border-emerald-500/50 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Свое блюдо
                </button>
              </div>

              {CATEGORIES.map((category) => {
                const slot = plan[category];
                const meal = mealsById[slot?.mealId];
                return (
                  <MealCard
                    key={category}
                    category={category}
                    slot={slot}
                    meal={meal}
                    productsById={PRODUCTS_BY_ID}
                    customPrices={customPrices}
                    batchDays={batchDays}
                    onToggleLock={handleToggleLock}
                    onReplace={handleReplace}
                    onChangeScale={handleChangeScale}
                    onBlacklist={handleBlacklistMeal}
                    onDeleteCustomMeal={handleDeleteCustomMeal}
                  />
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'shopping' && (
          <ShoppingTab
            plan={plan}
            days={shoppingDays}
            onChangeDays={setShoppingDays}
            mealsById={mealsById}
            productsById={PRODUCTS_BY_ID}
            customPrices={customPrices}
            pantry={pantry}
            scrapedByProduct={scrapedByProduct}
            checkedProducts={checkedProducts}
            onToggleChecked={handleToggleChecked}
            onClearChecked={handleClearChecked}
            onTogglePantry={(productId, inStock) =>
              handleUpdatePantry(productId, { inStock, gramsLeft: null })
            }
          />
        )}

        {activeTab === 'prices' && (
          <PricesTab
            products={PRODUCTS}
            customPrices={customPrices}
            pricesMeta={pricesMeta}
            scrapedByProduct={scrapedByProduct}
            pantry={pantry}
            reloadingPrices={reloadingPrices}
            pricesNotice={pricesNotice}
            onReloadPrices={() => loadPricesJson(true)}
            onApplyBestPrices={handleApplyBestScrapedPrices}
            onSetPrice={handleSetPrice}
            onResetOne={handleResetOnePrice}
            onResetAll={handleResetAllPrices}
            onUpdatePantry={handleUpdatePantry}
          />
        )}
      </main>

      {/* Modals */}
      <CustomMealModal
        open={customMealModalOpen}
        onClose={() => setCustomMealModalOpen(false)}
        onCreate={handleCreateCustomMeal}
        customPrices={customPrices}
      />

      {/* Mobile Bottom Navigation */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-[#171A21]/95 backdrop-blur border-t border-[#262B36] safe-bottom"
        aria-label="Основная навигация"
      >
        <div className="grid grid-cols-3 h-15">
          {TABS.map(({ id, mobileLabel, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-emerald-400' : 'text-[#949CAE]'
                }`}
              >
                <Icon className="w-4.5 h-4.5" />
                <span>{mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
