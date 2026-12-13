import { CATEGORIES } from '../data/meals.js';
import { DEPARTMENTS } from '../data/products.js';

export function getProductPrice(product, customPrices = {}) {
  const override = customPrices?.[product.id];
  if (typeof override === 'number' && Number.isFinite(override) && override > 0) {
    return override;
  }
  return product.pricePer100g;
}

export function getScaledIngredients(meal, scale = 1) {
  return meal.ingredients.map((ing) => ({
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

export function calcPlanTotals(plan, mealsById, productsById, customPrices = {}) {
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
  const { pantry = {}, scrapedByProduct = {} } = options;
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

    // Pantry deduction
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

    // Real pack resolution from scraped store data (if available) or product default
    const bestScraped = scrapedByProduct?.[productId]?.best;
    const hasScrapedPack =
      bestScraped &&
      typeof bestScraped.weight_grams === 'number' &&
      bestScraped.weight_grams > 0 &&
      typeof bestScraped.raw_price === 'number' &&
      bestScraped.raw_price > 0;

    const realPackGrams = hasScrapedPack
      ? Math.round(bestScraped.weight_grams)
      : product.packWeightGrams;

    // If user customized pricePer100g, scale pack price consistently unless scraped matches
    const hasCustomOverride =
      typeof customPrices?.[productId] === 'number' &&
      Number.isFinite(customPrices[productId]) &&
      customPrices[productId] > 0;

    const realPackPrice =
      hasScrapedPack && !hasCustomOverride
        ? bestScraped.raw_price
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
      storeName: hasScrapedPack ? bestScraped.store : null,
      storeTitle: hasScrapedPack ? bestScraped.product_title : null,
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
