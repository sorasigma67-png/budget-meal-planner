import { CATEGORIES } from '../data/meals.js';
import { DEPARTMENTS } from '../data/products.js';

export function getProductPrice(product, customPrices = {}) {
  const override = customPrices?.[product.id];
  if (typeof override === 'number' && Number.isFinite(override) && override > 0) {
    return override;
  }
  return product.pricePer100g;
}

export function resolveEffectivePrices(
  products,
  scrapedByProduct = {},
  priceSourceMode = 'best_store',
  selectedStoreByProduct = {},
  manualPrices = {}
) {
  const out = {};
  for (const product of products) {
    const pid = product.id;
    const manual = manualPrices?.[pid];
    if (typeof manual === 'number' && Number.isFinite(manual) && manual > 0) {
      out[pid] = manual;
      continue;
    }

    const chosenStore = selectedStoreByProduct?.[pid];
    if (chosenStore && scrapedByProduct?.[pid]?.[chosenStore]?.price_per_100g > 0) {
      out[pid] = scrapedByProduct[pid][chosenStore].price_per_100g;
      continue;
    }

    if (priceSourceMode === 'best_store' && scrapedByProduct?.[pid]?.best?.price_per_100g > 0) {
      out[pid] = scrapedByProduct[pid].best.price_per_100g;
      continue;
    }

    out[pid] = product.pricePer100g;
  }
  return out;
}

export function calculateBjuNorm({
  sex = 'male',
  age = 25,
  weightKg = 75,
  heightCm = 178,
  activity = 'medium',
  goal = 'maintain',
}) {
  const w = Math.max(35, Math.min(250, Number(weightKg) || 70));
  const h = Math.max(120, Math.min(230, Number(heightCm) || 175));
  const a = Math.max(14, Math.min(100, Number(age) || 25));

  const bmr = 10 * w + 6.25 * h - 5 * a + (sex === 'female' ? -161 : 5);
  const activityFactors = {
    low: 1.2,
    medium: 1.55,
    high: 1.725,
  };
  const goalMultipliers = {
    lose: 0.85,
    maintain: 1.0,
    gain: 1.12,
  };

  const tdee = bmr * (activityFactors[activity] ?? 1.55);
  const targetCalories = Math.max(
    1200,
    Math.round((tdee * (goalMultipliers[goal] ?? 1.0)) / 10) * 10
  );

  const proteinPerKg = goal === 'lose' ? 2.1 : goal === 'gain' ? 2.0 : 1.8;
  const fatPerKg = goal === 'lose' ? 0.8 : goal === 'gain' ? 1.0 : 0.9;

  const targetProtein = Math.round(w * proteinPerKg);
  const targetFat = Math.round(w * fatPerKg);
  const targetCarbs = Math.max(
    50,
    Math.round((targetCalories - targetProtein * 4 - targetFat * 9) / 4)
  );

  return {
    targetCalories,
    targetProtein,
    targetFat,
    targetCarbs,
  };
}

export function getScaledIngredients(meal, scale = 1) {
  return (meal?.ingredients ?? []).map((ing) => ({
    ...ing,
    grams: Math.round(ing.scalable ? ing.grams * scale : ing.grams),
  }));
}

export function calcMealNutrition(meal, productsById, customPrices = {}, scale = 1) {
  const ingredients = getScaledIngredients(meal, scale);
  let cost = 0;
  let protein = 0;
  let fat = 0;
  let carbs = 0;
  let calories = 0;

  const detailedIngredients = ingredients.map((ing) => {
    const product = productsById[ing.productId];
    if (!product) {
      return { ...ing, name: ing.productId, cost: 0 };
    }
    const ratio = ing.grams / 100;
    const pricePer100g = getProductPrice(product, customPrices);
    const itemCost = pricePer100g * ratio;

    cost += itemCost;
    protein += product.protein * ratio;
    fat += product.fat * ratio;
    carbs += product.carbs * ratio;
    calories += product.calories * ratio;

    return {
      ...ing,
      name: product.name,
      cost: Math.round(itemCost * 10) / 10,
    };
  });

  return {
    cost: Math.round(cost),
    rawCost: cost,
    protein: Math.round(protein * 10) / 10,
    fat: Math.round(fat * 10) / 10,
    carbs: Math.round(carbs * 10) / 10,
    calories: Math.round(calories),
    ingredients: detailedIngredients,
  };
}

export function calcPlanTotals(
  plan,
  mealsById,
  productsById,
  customPrices = {},
  extraSnacks = []
) {
  let cost = 0;
  let protein = 0;
  let fat = 0;
  let carbs = 0;
  let calories = 0;

  for (const category of CATEGORIES) {
    const slot = plan?.[category];
    if (!slot) continue;
    const meal = mealsById[slot.mealId];
    if (!meal) continue;
    const stats = calcMealNutrition(meal, productsById, customPrices, slot.scale ?? 1);
    cost += stats.rawCost;
    protein += stats.protein;
    fat += stats.fat;
    carbs += stats.carbs;
    calories += stats.calories;
  }

  for (const snack of extraSnacks ?? []) {
    const stats = calcMealNutrition(snack, productsById, customPrices, snack.scale ?? 1);
    cost += stats.rawCost;
    protein += stats.protein;
    fat += stats.fat;
    carbs += stats.carbs;
    calories += stats.calories;
  }

  return {
    cost: Math.round(cost),
    protein: Math.round(protein),
    fat: Math.round(fat),
    carbs: Math.round(carbs),
    calories: Math.round(calories),
  };
}

export function isMealAllowed(meal, selectedEquipment = []) {
  if (meal.equipment.includes('none')) return true;
  return meal.equipment.some((eq) => selectedEquipment.includes(eq));
}

export function formatWeight(grams) {
  if (grams >= 1000) {
    const kg = Math.round((grams / 1000) * 100) / 100;
    return `${kg} кг`;
  }
  return `${Math.round(grams)} г`;
}

export function aggregateShoppingList(
  plan,
  days,
  mealsById,
  productsById,
  customPrices = {},
  options = {}
) {
  const {
    pantry = {},
    scrapedByProduct = {},
    selectedStoreByProduct = {},
    extraSnacks = [],
  } = options;
  const byProduct = new Map();

  for (const category of CATEGORIES) {
    const slot = plan?.[category];
    if (!slot) continue;
    const meal = mealsById[slot.mealId];
    if (!meal) continue;

    const scaled = getScaledIngredients(meal, slot.scale ?? 1);
    for (const ing of scaled) {
      const prev = byProduct.get(ing.productId) ?? 0;
      byProduct.set(ing.productId, prev + ing.grams * days);
    }
  }

  // Extra store snacks added for today's shopping trip
  for (const snack of extraSnacks ?? []) {
    const scaled = getScaledIngredients(snack, snack.scale ?? 1);
    for (const ing of scaled) {
      const prev = byProduct.get(ing.productId) ?? 0;
      byProduct.set(ing.productId, prev + ing.grams);
    }
  }

  const items = [];
  let rationCost = 0;
  let toBuyPackCost = 0;

  for (const [productId, rawTotalGrams] of byProduct.entries()) {
    const product = productsById[productId];
    if (!product) continue;

    const totalGrams = Math.round(rawTotalGrams);
    const pricePer100g = getProductPrice(product, customPrices);
    const cost = Math.round((totalGrams / 100) * pricePer100g);
    rationCost += cost;

    const pantryEntry = pantry?.[productId];
    const inStock = Boolean(pantryEntry?.inStock);
    const gramsLeft =
      typeof pantryEntry?.gramsLeft === 'number' && Number.isFinite(pantryEntry.gramsLeft)
        ? Math.max(0, pantryEntry.gramsLeft)
        : null;

    let coveredGrams = 0;
    if (inStock) {
      coveredGrams = gramsLeft === null ? totalGrams : Math.min(totalGrams, gramsLeft);
    }
    const toBuyGrams = Math.max(0, Math.round(totalGrams - coveredGrams));
    const fullyInPantry = toBuyGrams === 0;

    const chosenStore = selectedStoreByProduct?.[productId];
    const activeScraped =
      (chosenStore && scrapedByProduct?.[productId]?.[chosenStore]) ||
      scrapedByProduct?.[productId]?.best;

    const hasScrapedPack =
      activeScraped &&
      typeof activeScraped.weight_grams === 'number' &&
      activeScraped.weight_grams > 0 &&
      typeof activeScraped.raw_price === 'number' &&
      activeScraped.raw_price > 0;

    const realPackGrams = hasScrapedPack
      ? Math.round(activeScraped.weight_grams)
      : product.packWeightGrams;

    const hasCustomOverride =
      typeof customPrices?.[productId] === 'number' &&
      Number.isFinite(customPrices[productId]) &&
      customPrices[productId] > 0 &&
      (!hasScrapedPack || Math.abs(customPrices[productId] - activeScraped.price_per_100g) > 0.05);

    const realPackPrice =
      hasScrapedPack && !hasCustomOverride
        ? activeScraped.raw_price
        : Math.round((pricePer100g * realPackGrams) / 100);

    const packsCount = Math.max(1, Math.ceil(totalGrams / realPackGrams));
    const packsToBuy = toBuyGrams > 0 ? Math.ceil(toBuyGrams / realPackGrams) : 0;
    const boughtGrams = Math.round(packsToBuy * realPackGrams);
    const leftoverGrams = Math.max(0, boughtGrams - toBuyGrams);
    const packCost = Math.round(packsToBuy * realPackPrice);
    toBuyPackCost += packCost;

    const approxUnits = product.unitWeight
      ? Math.max(1, Math.round((toBuyGrams || totalGrams) / product.unitWeight))
      : null;

    items.push({
      productId,
      product,
      department: product.department || 'other',
      totalGrams,
      coveredGrams: Math.round(coveredGrams),
      toBuyGrams,
      fullyInPantry,
      approxUnits,
      packsCount,
      packsToBuy,
      realPackGrams,
      realPackPrice: Math.round(realPackPrice),
      boughtGrams,
      leftoverGrams,
      packCost,
      storeName: hasScrapedPack ? activeScraped.store : null,
      storeTitle: hasScrapedPack ? activeScraped.product_title : null,
      cost,
    });
  }

  items.sort((a, b) => a.product.name.localeCompare(b.product.name, 'ru'));

  const toBuyItems = items.filter((i) => !i.fullyInPantry);
  const pantryItems = items.filter((i) => i.fullyInPantry);

  const groupedToBuy = DEPARTMENTS.map((dept) => {
    const deptItems = toBuyItems.filter((i) => i.department === dept.id);
    return {
      id: dept.id,
      label: dept.label,
      items: deptItems,
      packCost: deptItems.reduce((sum, i) => sum + i.packCost, 0),
    };
  }).filter((group) => group.items.length > 0);

  return {
    items,
    toBuyItems,
    pantryItems,
    groupedToBuy,
    totalCost: rationCost,
    rationCost,
    toBuyPackCost,
  };
}

function normalizeStaticStoreRecord(productId, store, rawEntry) {
  if (!rawEntry || typeof rawEntry !== 'object') return null;
  const pricePer100 = Number(rawEntry.price_per_100g);
  if (!Number.isFinite(pricePer100) || pricePer100 <= 0) return null;

  const prevPrice = Number(rawEntry.prev_price_per_100g);
  const hasPrev = Number.isFinite(prevPrice) && prevPrice > 0;
  const priceChangePct = hasPrev
    ? Math.round(((pricePer100 - prevPrice) / prevPrice) * 1000) / 10
    : null;

  const isEggs = productId === 'eggs';
  const displayPrice = isEggs
    ? Math.round(pricePer100 * 6 * 10) / 10
    : Math.round(pricePer100 * 100) / 100;

  return {
    product_id: productId,
    store,
    product_title: rawEntry.name || '',
    raw_price: Number(rawEntry.pack_price) || 0,
    weight_grams: Number(rawEntry.weight_g) || null,
    price_per_100g: pricePer100,
    prev_price_per_100g: hasPrev ? prevPrice : null,
    price_change_pct: priceChangePct,
    display_price: displayPrice,
    display_unit: isEggs ? '10 шт' : '100 г',
    url: rawEntry.url || '',
    updated_at: rawEntry.updated_at || null,
  };
}

export function parseStaticPricesJson(rawJson) {
  const meta = rawJson?.meta ?? null;
  const productsArr = Array.isArray(rawJson?.products) ? rawJson.products : [];
  const byProduct = {};

  for (const row of productsArr) {
    if (!row?.id) continue;
    const magnit = normalizeStaticStoreRecord(row.id, 'magnit', row.magnit);
    const monetka = normalizeStaticStoreRecord(row.id, 'monetka', row.monetka);

    let best = null;
    if (magnit && monetka) {
      best = magnit.price_per_100g <= monetka.price_per_100g ? magnit : monetka;
    } else {
      best = magnit ?? monetka;
    }

    if (best) {
      byProduct[row.id] = { magnit, monetka, best };
    }
  }

  return { meta, byProduct };
}
