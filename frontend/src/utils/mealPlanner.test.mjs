import test from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCTS, PRODUCTS_BY_ID } from '../data/products.js';
import { CATEGORIES, MEALS, MEALS_BY_ID, QUICK_SNACK_COMBOS } from '../data/meals.js';
import {
  aggregateShoppingList,
  calcMealNutrition,
  calcPlanTotals,
  calculateBjuNorm,
  parseStaticPricesJson,
  resolveEffectivePrices,
} from './nutrition.js';
import { buildMealPlan, findReplacementForSlot } from './mealPlanner.js';

test('data integrity: 38+ products, 50+ meals, 12+ per category, 10+ quick combos', () => {
  assert.ok(PRODUCTS.length >= 38, `Expected >= 38 products, got ${PRODUCTS.length}`);
  assert.ok(MEALS.length >= 50, `Expected >= 50 meals, got ${MEALS.length}`);
  assert.ok(
    QUICK_SNACK_COMBOS.length >= 10,
    `Expected >= 10 quick combos, got ${QUICK_SNACK_COMBOS.length}`
  );

  for (const p of PRODUCTS) {
    assert.ok(p.pricePer100g > 0, `Product ${p.id} price must be > 0`);
    assert.ok(p.packWeightGrams > 0, `Product ${p.id} packWeightGrams must be > 0`);
    assert.ok(p.calories > 0, `Product ${p.id} calories must be > 0`);
  }

  for (const meal of MEALS) {
    assert.ok(CATEGORIES.includes(meal.category), `Invalid category in ${meal.id}`);
    assert.ok(meal.prepMinutes >= 2 && meal.prepMinutes <= 25, `Prep time out of range in ${meal.id}`);
    assert.ok(meal.shortSteps.length >= 1, `Expected >= 1 step in ${meal.id}`);
    for (const ing of meal.ingredients) {
      assert.ok(PRODUCTS_BY_ID[ing.productId], `Missing product ${ing.productId} in ${meal.id}`);
      assert.ok(ing.grams > 0, `Invalid grams in ${meal.id}`);
    }
  }

  for (const combo of QUICK_SNACK_COMBOS) {
    for (const ing of combo.ingredients) {
      assert.ok(PRODUCTS_BY_ID[ing.productId], `Missing product ${ing.productId} in combo ${combo.id}`);
      assert.ok(ing.grams > 0);
    }
  }

  const counts = Object.fromEntries(
    CATEGORIES.map((cat) => [cat, MEALS.filter((m) => m.category === cat).length])
  );
  assert.ok(counts.breakfast >= 12, `Breakfasts >= 12, got ${counts.breakfast}`);
  assert.ok(counts.lunch >= 15, `Lunches >= 15, got ${counts.lunch}`);
  assert.ok(counts.dinner >= 15, `Dinners >= 15, got ${counts.dinner}`);
  assert.ok(counts.snack >= 12, `Snacks >= 12, got ${counts.snack}`);

  for (const cat of CATEGORIES) {
    const noCook = MEALS.filter((m) => m.category === cat && m.equipment.includes('none'));
    assert.ok(noCook.length >= 2, `Category ${cat} needs >= 2 no-cook meals, got ${noCook.length}`);
  }
});

test('dynamic pricing updates meal cost and shopping list total', () => {
  const meal = MEALS_BY_ID.l_chicken_buckwheat;
  const baseStats = calcMealNutrition(meal, PRODUCTS_BY_ID, {}, 1);
  const customPrices = { chicken_fillet: 100 }; // up from 40 -> +60/100g * 170g = +102 RUB
  const updatedStats = calcMealNutrition(meal, PRODUCTS_BY_ID, customPrices, 1);

  assert.ok(updatedStats.cost > baseStats.cost + 90);
  assert.equal(updatedStats.protein, baseStats.protein);
});

test('default plan (450 RUB, 120g protein, 2200 kcal) fits within budget and hits protein target', () => {
  const settings = {
    budget: 450,
    targetProtein: 120,
    targetCalories: 2200,
    equipment: ['none', 'microwave', 'multicooker', 'stove'],
  };

  const result = buildMealPlan({
    settings,
    productsById: PRODUCTS_BY_ID,
    customPrices: {},
    meals: MEALS,
  });

  assert.ok(result.totals.cost <= 450, `Expected cost <= 450, got ${result.totals.cost}`);
  assert.ok(
    result.totals.protein >= 112,
    `Expected protein >= 112g within 450 RUB, got ${result.totals.protein}`
  );
  assert.equal(result.hint, null);
});

test('no-cook equipment filter selects only none-compatible meals', () => {
  const settings = {
    budget: 500,
    targetProtein: 110,
    targetCalories: 2000,
    equipment: ['none'],
  };

  const result = buildMealPlan({
    settings,
    productsById: PRODUCTS_BY_ID,
    customPrices: {},
    meals: MEALS,
  });

  for (const cat of CATEGORIES) {
    const meal = MEALS_BY_ID[result.plan[cat].mealId];
    assert.ok(
      meal.equipment.includes('none'),
      `Expected no-cook meal for ${cat}, got ${meal.id}`
    );
  }
});

test('locked slots are preserved during rebuild', () => {
  const settings = {
    budget: 500,
    targetProtein: 120,
    targetCalories: 2200,
    equipment: ['none', 'microwave', 'multicooker', 'stove'],
  };

  const initial = buildMealPlan({
    settings,
    productsById: PRODUCTS_BY_ID,
    customPrices: {},
    meals: MEALS,
  });

  const lockedPlan = {
    ...initial.plan,
    breakfast: {
      mealId: 'b_cottage_banana_oats',
      scale: 1.25,
      locked: true,
    },
  };

  const rebuilt = buildMealPlan({
    settings,
    currentPlan: lockedPlan,
    productsById: PRODUCTS_BY_ID,
    customPrices: {},
    meals: MEALS,
    randomize: true,
  });

  assert.equal(rebuilt.plan.breakfast.mealId, 'b_cottage_banana_oats');
  assert.equal(rebuilt.plan.breakfast.scale, 1.25);
  assert.equal(rebuilt.plan.breakfast.locked, true);
});

test('infeasible budget returns closest plan and actionable Russian hint', () => {
  const settings = {
    budget: 180,
    targetProtein: 150,
    targetCalories: 2200,
    equipment: ['none', 'microwave', 'multicooker', 'stove'],
  };

  const result = buildMealPlan({
    settings,
    productsById: PRODUCTS_BY_ID,
    customPrices: {},
    meals: MEALS,
  });

  assert.ok(result.plan.breakfast.mealId);
  assert.ok(typeof result.hint === 'string' && result.hint.length > 15);
  assert.ok(result.status === 'over_budget' || result.status === 'protein_short');
});

test('replace slot picks a different valid meal in the same category', () => {
  const settings = {
    budget: 450,
    targetProtein: 120,
    targetCalories: 2200,
    equipment: ['none', 'microwave', 'multicooker', 'stove'],
  };

  const initial = buildMealPlan({
    settings,
    productsById: PRODUCTS_BY_ID,
    customPrices: {},
    meals: MEALS,
  });

  const replacement = findReplacementForSlot({
    category: 'lunch',
    currentPlan: initial.plan,
    settings,
    productsById: PRODUCTS_BY_ID,
    customPrices: {},
    meals: MEALS,
  });

  assert.notEqual(replacement.mealId, initial.plan.lunch.mealId);
  assert.equal(MEALS_BY_ID[replacement.mealId].category, 'lunch');
});

test('shopping aggregation sums multi-day quantities and pack counts accurately', () => {
  const plan = {
    breakfast: { mealId: 'b_cottage_banana_oats', scale: 1, locked: false },
    lunch: { mealId: 'l_chicken_buckwheat', scale: 1, locked: false },
    dinner: { mealId: 'd_cottage_salad_bread', scale: 1, locked: false },
    snack: { mealId: 's_cottage_apple', scale: 1, locked: false },
  };

  // Cottage cheese appears in breakfast (200g), dinner (200g), snack (160g) = 560g/day
  const list3Days = aggregateShoppingList(plan, 3, MEALS_BY_ID, PRODUCTS_BY_ID, {});
  const cottage = list3Days.items.find((i) => i.productId === 'cottage_cheese_5');

  assert.ok(cottage);
  assert.equal(cottage.totalGrams, 560 * 3); // 1680g
  assert.equal(cottage.packsCount, Math.ceil(1680 / 200)); // 9 packs

  const dayTotals = calcPlanTotals(plan, MEALS_BY_ID, PRODUCTS_BY_ID, {});
  assert.ok(Math.abs(list3Days.totalCost - dayTotals.cost * 3) <= 10);
});

test('blacklist excludes meals from plan generation and replacement', () => {
  const settings = {
    budget: 500,
    targetProtein: 110,
    targetCalories: 2000,
    equipment: ['none', 'microwave', 'multicooker', 'stove'],
  };

  const blacklisted = ['b_cottage_banana_oats', 'l_chicken_buckwheat'];
  const result = buildMealPlan({
    settings,
    productsById: PRODUCTS_BY_ID,
    customPrices: {},
    meals: MEALS,
    blacklistedIds: blacklisted,
  });

  assert.notEqual(result.plan.breakfast.mealId, 'b_cottage_banana_oats');
  assert.notEqual(result.plan.lunch.mealId, 'l_chicken_buckwheat');

  const rep = findReplacementForSlot({
    category: 'breakfast',
    currentPlan: result.plan,
    settings,
    productsById: PRODUCTS_BY_ID,
    customPrices: {},
    meals: MEALS,
    blacklistedIds: blacklisted,
  });
  assert.notEqual(rep.mealId, 'b_cottage_banana_oats');
});

test('smart shopping list deducts pantry, rounds real scraped packs, and groups by department', () => {
  const plan = {
    breakfast: { mealId: 'b_cottage_banana_oats', scale: 1, locked: false },
    lunch: { mealId: 'l_chicken_buckwheat', scale: 1, locked: false },
    dinner: { mealId: 'd_cottage_salad_bread', scale: 1, locked: false },
    snack: { mealId: 's_cottage_apple', scale: 1, locked: false },
  };
  // Cottage cheese: 200 + 200 + 160 = 560g * 1 day = 560g
  // Pantry has 80g left -> need 480g. Scraped pack is 300g @ 110 RUB -> 2 packs = 600g, leftover 120g, cost = 220 RUB
  const res = aggregateShoppingList(plan, 1, MEALS_BY_ID, PRODUCTS_BY_ID, {}, {
    pantry: {
      cottage_cheese_5: { inStock: true, gramsLeft: 80 },
      buckwheat: { inStock: true, gramsLeft: null },
    },
    scrapedByProduct: {
      cottage_cheese_5: {
        best: {
          store: 'monetka',
          product_title: 'Творог 5% Монетка 300г',
          weight_grams: 300,
          raw_price: 110,
        },
      },
    },
  });

  const cottage = res.toBuyItems.find((i) => i.productId === 'cottage_cheese_5');
  assert.ok(cottage);
  assert.equal(cottage.toBuyGrams, 480);
  assert.equal(cottage.packsToBuy, 2);
  assert.equal(cottage.boughtGrams, 600);
  assert.equal(cottage.leftoverGrams, 120);
  assert.equal(cottage.packCost, 220);

  // Buckwheat fully in pantry -> moved to pantryItems
  assert.ok(res.pantryItems.some((i) => i.productId === 'buckwheat'));
  assert.ok(!res.toBuyItems.some((i) => i.productId === 'buckwheat'));

  // Departments populated
  const deptIds = res.groupedToBuy.map((g) => g.id);
  assert.ok(deptIds.includes('dairy_eggs'));
  assert.ok(deptIds.includes('meat_fish'));
  assert.ok(res.toBuyPackCost > 0);
});

test('parseStaticPricesJson parses static prices.json, computes discounts and eggs 10 pcs', () => {
  const sample = {
    meta: {
      updated_at: '2026-12-13T10:00:00Z',
      stores: { magnit: { status: 'ok', updated_count: 2, errors: [] } },
    },
    products: [
      {
        id: 'cottage_cheese_5',
        magnit: {
          name: 'Творог 5% 300г',
          pack_price: 110,
          weight_g: 300,
          price_per_100g: 36.67,
          prev_price_per_100g: 42.0,
          url: 'https://magnit.ru/',
        },
        monetka: {
          name: 'Творог 5% 200г',
          pack_price: 80,
          weight_g: 200,
          price_per_100g: 40.0,
          prev_price_per_100g: 37.0,
          url: 'https://www.monetka.ru/',
        },
      },
      {
        id: 'eggs',
        magnit: {
          name: 'Яйца С1 10 шт',
          pack_price: 114,
          weight_g: 600,
          price_per_100g: 19.0,
          prev_price_per_100g: null,
        },
        monetka: null,
      },
    ],
  };

  const parsed = parseStaticPricesJson(sample);
  assert.equal(parsed.meta.updated_at, '2026-12-13T10:00:00Z');
  const cottage = parsed.byProduct.cottage_cheese_5;
  assert.equal(cottage.best.store, 'magnit');
  assert.equal(cottage.magnit.display_unit, '100 г');
  assert.ok(cottage.magnit.price_change_pct < -12);
  assert.ok(cottage.monetka.price_change_pct > 8);

  const eggs = parsed.byProduct.eggs;
  assert.equal(eggs.magnit.display_unit, '10 шт');
  assert.equal(eggs.magnit.display_price, 114);
});

test('calculateBjuNorm computes Mifflin-St Jeor macros and resolveEffectivePrices separates manual edits', () => {
  const norm = calculateBjuNorm({
    sex: 'male',
    age: 25,
    weightKg: 75,
    heightCm: 178,
    activity: 'medium',
    goal: 'maintain',
  });
  assert.ok(norm.targetCalories >= 2200 && norm.targetCalories <= 3000);
  assert.ok(norm.targetProtein >= 120);
  assert.ok(norm.targetFat >= 60);
  assert.ok(norm.targetCarbs >= 200);

  const manualPrices = {};
  const effective = resolveEffectivePrices(
    PRODUCTS,
    { chicken_fillet: { best: { price_per_100g: 35 } } },
    'best_store',
    {},
    manualPrices
  );
  assert.equal(effective.chicken_fillet, 35);
  assert.equal(Object.keys(manualPrices).length, 0);
});

test('extraSnacks integrate into totals, shopping list, and fit-day planner', () => {
  const settings = {
    budget: 550,
    targetProtein: 130,
    targetCalories: 2300,
    targetFat: 70,
    targetCarbs: 260,
    equipment: ['none', 'microwave', 'multicooker', 'stove'],
  };
  const extraSnacks = [
    {
      id: 'snack_store_1',
      name: 'Творог 5% + банан',
      ingredients: [
        { productId: 'cottage_cheese_5', grams: 200, scalable: false },
        { productId: 'banana', grams: 120, scalable: false },
      ],
      scale: 1,
      locked: true,
    },
  ];
  const res = buildMealPlan({
    settings,
    productsById: PRODUCTS_BY_ID,
    customPrices: {},
    meals: MEALS,
    extraSnacks,
  });
  assert.ok(res.totals.cost <= 550, `Expected total cost <= 550, got ${res.totals.cost}`);
  assert.ok(res.totals.protein >= 115);

  const shopping = aggregateShoppingList(res.plan, 1, MEALS_BY_ID, PRODUCTS_BY_ID, {}, { extraSnacks });
  assert.ok(shopping.items.some((i) => i.productId === 'cottage_cheese_5'));
});

test('smart rotation produces varied meals when called repeatedly with recentMealIds', () => {
  const settings = {
    budget: 500,
    targetProtein: 120,
    targetCalories: 2200,
    targetFat: 65,
    targetCarbs: 260,
    equipment: ['none', 'microwave', 'multicooker', 'stove'],
  };

  const first = buildMealPlan({
    settings,
    productsById: PRODUCTS_BY_ID,
    customPrices: {},
    meals: MEALS,
  });

  const firstIds = CATEGORIES.map((c) => first.plan[c].mealId);
  const second = buildMealPlan({
    settings,
    currentPlan: first.plan,
    productsById: PRODUCTS_BY_ID,
    customPrices: {},
    meals: MEALS,
    recentMealIds: firstIds,
    randomize: true,
  });

  const secondIds = CATEGORIES.map((c) => second.plan[c].mealId);
  const changedCount = firstIds.filter((id, i) => id !== secondIds[i]).length;
  assert.ok(changedCount >= 2, `Expected >= 2 rotated meals, got ${changedCount}`);
});
