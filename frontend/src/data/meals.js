export const CATEGORIES = ['breakfast', 'lunch', 'dinner', 'snack'];

export const CATEGORY_LABELS = {
  breakfast: 'Завтрак',
  lunch: 'Обед',
  dinner: 'Ужин',
  snack: 'Перекус',
};

export const EQUIPMENT_OPTIONS = [
  { id: 'none', label: 'Без готовки' },
  { id: 'microwave', label: 'Микроволновка' },
  { id: 'multicooker', label: 'Мультиварка' },
  { id: 'stove', label: 'Плита' },
];

export const EQUIPMENT_LABELS = {
  none: 'Без готовки',
  microwave: 'Микроволновка',
  multicooker: 'Мультиварка',
  stove: 'Плита',
};

export const SCALES = [0.75, 1, 1.25, 1.5];

export const MEALS = [
  // ================= BREAKFAST (6) =================
  {
    id: 'b_oatmeal_milk_peanut',
    name: 'Овсянка на молоке с бананом и арахисовой пастой',
    category: 'breakfast',
    equipment: ['stove', 'microwave'],
    prepMinutes: 8,
    ingredients: [
      { productId: 'oats', grams: 75, scalable: true },
      { productId: 'milk', grams: 200, scalable: true },
      { productId: 'banana', grams: 110, scalable: false },
      { productId: 'peanut_butter', grams: 20, scalable: true },
    ],
    shortSteps: [
      'Залей хлопья молоком и вари 5 минут на плите (или 3 минуты в микроволновке).',
      'Нарежь банан, добавь арахисовую пасту и перемешай.',
    ],
  },
  {
    id: 'b_omelet_cheese_bread',
    name: 'Яичница с сыром и цельнозерновым хлебом',
    category: 'breakfast',
    equipment: ['stove'],
    prepMinutes: 10,
    ingredients: [
      { productId: 'eggs', grams: 180, scalable: true },
      { productId: 'cheese', grams: 35, scalable: true },
      { productId: 'bread', grams: 70, scalable: true },
      { productId: 'tomato', grams: 90, scalable: false },
      { productId: 'veg_oil', grams: 6, scalable: false },
    ],
    shortSteps: [
      'Разогрей сковороду с маслом, вбей 3 яйца и посыпь тертым сыром под крышкой.',
      'Подавай с ломтиками хлеба и нарезанным помидором.',
    ],
  },
  {
    id: 'b_cottage_banana_oats',
    name: 'Творог 5% с йогуртом, бананом и овсяными хлопьями',
    category: 'breakfast',
    equipment: ['none'],
    prepMinutes: 5,
    ingredients: [
      { productId: 'cottage_cheese_5', grams: 200, scalable: true },
      { productId: 'greek_yogurt', grams: 80, scalable: false },
      { productId: 'banana', grams: 110, scalable: false },
      { productId: 'oats', grams: 35, scalable: true },
    ],
    shortSteps: [
      'Смешай творог с греческим йогуртом до мягкой текстуры.',
      'Добавь овсяные хлопья и нарезанный банан, дай постоять 3 минуты.',
    ],
  },
  {
    id: 'b_overnight_oats_kefir',
    name: 'Ленивая овсянка на кефире с арахисовой пастой и яблоком',
    category: 'breakfast',
    equipment: ['none'],
    prepMinutes: 5,
    ingredients: [
      { productId: 'oats', grams: 75, scalable: true },
      { productId: 'kefir', grams: 250, scalable: true },
      { productId: 'peanut_butter', grams: 25, scalable: true },
      { productId: 'apple', grams: 130, scalable: false },
    ],
    shortSteps: [
      'Смешай хлопья с кефиром в контейнере (удобно с вечера или за 15 минут до еды).',
      'Добавь нарезанное яблоко и ложку арахисовой пасты.',
    ],
  },
  {
    id: 'b_scrambled_sausages',
    name: 'Быстрая яичница с сосисками и хлебом',
    category: 'breakfast',
    equipment: ['stove', 'microwave'],
    prepMinutes: 10,
    ingredients: [
      { productId: 'eggs', grams: 180, scalable: true },
      { productId: 'sausages', grams: 100, scalable: true },
      { productId: 'bread', grams: 60, scalable: true },
      { productId: 'cucumber', grams: 90, scalable: false },
      { productId: 'veg_oil', grams: 6, scalable: false },
    ],
    shortSteps: [
      'Нарежь сосиски кружочками и слегка обжарь (или прогрей в микроволновке).',
      'Залей яйцами, доведи до готовности и подавай с хлебом и огурцом.',
    ],
  },
  {
    id: 'b_lavash_cheese_egg_roll',
    name: 'Горячий ролл в лаваше с яйцом и сыром',
    category: 'breakfast',
    equipment: ['microwave', 'stove'],
    prepMinutes: 9,
    ingredients: [
      { productId: 'lavash', grams: 80, scalable: true },
      { productId: 'eggs', grams: 120, scalable: true },
      { productId: 'cheese', grams: 45, scalable: true },
      { productId: 'tomato', grams: 80, scalable: false },
    ],
    shortSteps: [
      'Приготовь скрембл из яиц (на сковороде или 90 сек в микроволновке с перемешиванием).',
      'Выложи на лаваш с сыром и помидором, сверни и прогрей 1 минуту.',
    ],
  },

  // ================= LUNCH (6) =================
  {
    id: 'l_chicken_buckwheat',
    name: 'Куриное филе с гречкой и капустно-морковным салатом',
    category: 'lunch',
    equipment: ['stove', 'multicooker'],
    prepMinutes: 22,
    ingredients: [
      { productId: 'chicken_fillet', grams: 170, scalable: true },
      { productId: 'buckwheat', grams: 85, scalable: true },
      { productId: 'cabbage', grams: 120, scalable: false },
      { productId: 'carrot', grams: 50, scalable: false },
      { productId: 'veg_oil', grams: 10, scalable: false },
    ],
    shortSteps: [
      'Отвари гречку (1:2 в воде 15 минут) и обжарь нарезанное куриное филе 10 минут.',
      'Нашинкуй капусту с морковью и заправь маслом.',
    ],
  },
  {
    id: 'l_thigh_rice_veggies',
    name: 'Куриные бедра с рисом и замороженными овощами',
    category: 'lunch',
    equipment: ['stove', 'multicooker'],
    prepMinutes: 25,
    ingredients: [
      { productId: 'chicken_thigh', grams: 180, scalable: true },
      { productId: 'rice', grams: 85, scalable: true },
      { productId: 'frozen_veggies', grams: 150, scalable: false },
      { productId: 'veg_oil', grams: 8, scalable: false },
    ],
    shortSteps: [
      'Поставь вариться рис; параллельно потуши нарезанное филе бедра с овощами 15 минут.',
      'Смешай готовый рис с мясом и овощами, посоли по вкусу.',
    ],
  },
  {
    id: 'l_turkey_pasta_tomato',
    name: 'Паста с филе индейки и помидорами',
    category: 'lunch',
    equipment: ['stove'],
    prepMinutes: 20,
    ingredients: [
      { productId: 'turkey_fillet', grams: 160, scalable: true },
      { productId: 'pasta', grams: 90, scalable: true },
      { productId: 'tomato', grams: 120, scalable: false },
      { productId: 'cheese', grams: 20, scalable: false },
      { productId: 'veg_oil', grams: 8, scalable: false },
    ],
    shortSteps: [
      'Отвари макароны до аль денте; индейку нарежь кубиками и обжарь 8 минут.',
      'Добавь нарезанные помидоры к индейке на 3 минуты, смешай с пастой и сыром.',
    ],
  },
  {
    id: 'l_lentils_stewed_meat',
    name: 'Красная чечевица с тушенкой и луком',
    category: 'lunch',
    equipment: ['stove', 'multicooker'],
    prepMinutes: 18,
    ingredients: [
      { productId: 'lentils', grams: 95, scalable: true },
      { productId: 'stewed_meat', grams: 130, scalable: true },
      { productId: 'onion', grams: 50, scalable: false },
      { productId: 'carrot', grams: 50, scalable: false },
    ],
    shortSteps: [
      'Вари промытую чечевицу 12–15 минут вместе с мелко нарезанным луком и морковью.',
      'За 3 минуты до готовности добавь тушенку и хорошо прогрей.',
    ],
  },
  {
    id: 'l_tuna_beans_lavash',
    name: 'Сытный боул с тунцом, фасолью, овощами и лавашем',
    category: 'lunch',
    equipment: ['none'],
    prepMinutes: 6,
    ingredients: [
      { productId: 'canned_tuna', grams: 150, scalable: true },
      { productId: 'canned_beans', grams: 150, scalable: true },
      { productId: 'cucumber', grams: 100, scalable: false },
      { productId: 'tomato', grams: 100, scalable: false },
      { productId: 'lavash', grams: 70, scalable: true },
      { productId: 'veg_oil', grams: 8, scalable: false },
    ],
    shortSteps: [
      'Слей жидкость с тунца и фасоли, соедини в миске с нарезанными огурцом и помидором.',
      'Заправь маслом и подавай с тонким лавашем (или заверни всё в ролл).',
    ],
  },
  {
    id: 'l_salmon_beans_bread',
    name: 'Горбуша с фасолью, капустным салатом и хлебом',
    category: 'lunch',
    equipment: ['none'],
    prepMinutes: 6,
    ingredients: [
      { productId: 'canned_salmon', grams: 160, scalable: true },
      { productId: 'canned_beans', grams: 140, scalable: true },
      { productId: 'cabbage', grams: 120, scalable: false },
      { productId: 'bread', grams: 80, scalable: true },
      { productId: 'veg_oil', grams: 6, scalable: false },
    ],
    shortSteps: [
      'Разомни горбушу вилкой, добавь промытую фасоль и перемешай.',
      'Нашинкуй капусту с маслом и подавай вместе с цельнозерновым хлебом.',
    ],
  },

  // ================= DINNER (6) =================
  {
    id: 'd_chicken_potatoes_cabbage',
    name: 'Тушеное куриное филе с картофелем и овощами',
    category: 'dinner',
    equipment: ['multicooker', 'stove'],
    prepMinutes: 25,
    ingredients: [
      { productId: 'chicken_fillet', grams: 170, scalable: true },
      { productId: 'potatoes', grams: 260, scalable: true },
      { productId: 'carrot', grams: 60, scalable: false },
      { productId: 'onion', grams: 50, scalable: false },
      { productId: 'veg_oil', grams: 8, scalable: false },
    ],
    shortSteps: [
      'Нарежь курицу и картофель средними кубиками, лук и морковь измельчи.',
      'Туши всё вместе с небольшим количеством воды 20–25 минут до мягкости картофеля.',
    ],
  },
  {
    id: 'd_tuna_lavash_cheese',
    name: 'Ролл с тунцом, сыром, огурцом и греческим йогуртом',
    category: 'dinner',
    equipment: ['none'],
    prepMinutes: 5,
    ingredients: [
      { productId: 'canned_tuna', grams: 150, scalable: true },
      { productId: 'lavash', grams: 80, scalable: true },
      { productId: 'cheese', grams: 30, scalable: true },
      { productId: 'greek_yogurt', grams: 60, scalable: false },
      { productId: 'cucumber', grams: 90, scalable: false },
    ],
    shortSteps: [
      'Смешай тунца с греческим йогуртом, добавь нарезанный огурец и тертый сыр.',
      'Выложи начинку на лаваш и плотно сверни ролл.',
    ],
  },
  {
    id: 'd_cottage_salad_bread',
    name: 'Творожный ужин с зеленью/овощами и хлебцами из хлеба',
    category: 'dinner',
    equipment: ['none'],
    prepMinutes: 5,
    ingredients: [
      { productId: 'cottage_cheese_5', grams: 200, scalable: true },
      { productId: 'greek_yogurt', grams: 60, scalable: false },
      { productId: 'cucumber', grams: 120, scalable: false },
      { productId: 'tomato', grams: 120, scalable: false },
      { productId: 'bread', grams: 70, scalable: true },
    ],
    shortSteps: [
      'Смешай творог с йогуртом, щепоткой соли и мелко нарезанными огурцом и помидором.',
      'Подавай с ломтиками цельнозернового хлеба.',
    ],
  },
  {
    id: 'd_eggs_frozen_veggies',
    name: 'Овощная смесь с яйцами и сыром на сковороде',
    category: 'dinner',
    equipment: ['stove', 'microwave'],
    prepMinutes: 12,
    ingredients: [
      { productId: 'frozen_veggies', grams: 220, scalable: true },
      { productId: 'eggs', grams: 180, scalable: true },
      { productId: 'cheese', grams: 30, scalable: false },
      { productId: 'veg_oil', grams: 8, scalable: false },
    ],
    shortSteps: [
      'Протуши замороженные овощи 6 минут (на сковороде или в микроволновке под крышкой).',
      'Вбей яйца, посыпь сыром и готовь еще 3–4 минуты до схватывания белка.',
    ],
  },
  {
    id: 'd_turkey_buckwheat_veggies',
    name: 'Индейка с гречкой и томатным салатом',
    category: 'dinner',
    equipment: ['stove', 'multicooker'],
    prepMinutes: 20,
    ingredients: [
      { productId: 'turkey_fillet', grams: 160, scalable: true },
      { productId: 'buckwheat', grams: 65, scalable: true },
      { productId: 'tomato', grams: 130, scalable: false },
      { productId: 'veg_oil', grams: 8, scalable: false },
    ],
    shortSteps: [
      'Отвари гречку и параллельно обжарь или потуши нарезанную индейку за 10 минут.',
      'Нарежь помидоры, заправь маслом и подавай гарниром.',
    ],
  },
  {
    id: 'd_sausages_potatoes_microwave',
    name: 'Картофель с сосисками и капустным салатом',
    category: 'dinner',
    equipment: ['microwave', 'stove'],
    prepMinutes: 15,
    ingredients: [
      { productId: 'potatoes', grams: 260, scalable: true },
      { productId: 'sausages', grams: 130, scalable: true },
      { productId: 'cabbage', grams: 120, scalable: false },
      { productId: 'veg_oil', grams: 8, scalable: false },
    ],
    shortSteps: [
      'Нарежь картофель дольками и свари (или запеки 9 минут в микроволновке в пакете/под крышкой).',
      'Добавь сосиски на последние 2 минуты и подавай с салатом из капусты.',
    ],
  },

  // ================= SNACK (6) =================
  {
    id: 's_cottage_apple',
    name: 'Творог 5% с нарезанным яблоком',
    category: 'snack',
    equipment: ['none'],
    prepMinutes: 4,
    ingredients: [
      { productId: 'cottage_cheese_5', grams: 160, scalable: true },
      { productId: 'apple', grams: 150, scalable: false },
      { productId: 'greek_yogurt', grams: 50, scalable: false },
    ],
    shortSteps: [
      'Смешай творог с йогуртом.',
      'Нарежь яблоко кубиками и добавь сверху.',
    ],
  },
  {
    id: 's_kefir_banana',
    name: 'Кефир с бананом и овсянкой (смузи или вприкуску)',
    category: 'snack',
    equipment: ['none'],
    prepMinutes: 3,
    ingredients: [
      { productId: 'kefir', grams: 300, scalable: true },
      { productId: 'banana', grams: 120, scalable: false },
      { productId: 'oats', grams: 30, scalable: true },
    ],
    shortSteps: [
      'Налей кефир в стакан, всыпь овсяные хлопья (можно взбить с бананом блендером).',
      'Если без блендера — съешь банан вприкуску.',
    ],
  },
  {
    id: 's_peanut_bread_banana',
    name: 'Тосты с арахисовой пастой и бананом',
    category: 'snack',
    equipment: ['none', 'microwave'],
    prepMinutes: 4,
    ingredients: [
      { productId: 'bread', grams: 70, scalable: true },
      { productId: 'peanut_butter', grams: 30, scalable: true },
      { productId: 'banana', grams: 110, scalable: false },
    ],
    shortSteps: [
      'Намажь арахисовую пасту на ломтики хлеба.',
      'Сверху выложи кружочки банана.',
    ],
  },
  {
    id: 's_yogurt_cheese_bread',
    name: 'Греческий йогурт и бутерброд с сыром',
    category: 'snack',
    equipment: ['none'],
    prepMinutes: 4,
    ingredients: [
      { productId: 'greek_yogurt', grams: 150, scalable: true },
      { productId: 'bread', grams: 60, scalable: true },
      { productId: 'cheese', grams: 35, scalable: true },
    ],
    shortSteps: [
      'Положи ломтики сыра на цельнозерновой хлеб.',
      'Дополни перекус порцией греческого йогурта.',
    ],
  },
  {
    id: 's_boiled_eggs_cucumber',
    name: 'Вареные яйца с огурцом и хлебом',
    category: 'snack',
    equipment: ['stove', 'multicooker'],
    prepMinutes: 12,
    ingredients: [
      { productId: 'eggs', grams: 120, scalable: true },
      { productId: 'cucumber', grams: 110, scalable: false },
      { productId: 'bread', grams: 50, scalable: true },
    ],
    shortSteps: [
      'Свари 2 яйца вкрутую (9–10 минут после закипания) и остуди в холодной воде.',
      'Подавай с нарезанным огурцом и хлебом.',
    ],
  },
  {
    id: 's_milk_peanut_banana',
    name: 'Молочный коктейль с бананом и арахисовой пастой',
    category: 'snack',
    equipment: ['none'],
    prepMinutes: 4,
    ingredients: [
      { productId: 'milk', grams: 280, scalable: true },
      { productId: 'banana', grams: 120, scalable: false },
      { productId: 'peanut_butter', grams: 25, scalable: true },
    ],
    shortSteps: [
      'Взбей молоко с бананом и арахисовой пастой (или размешай пасту в теплом молоке).',
      'Подавай сразу.',
    ],
  },
];

export const MEALS_BY_ID = Object.fromEntries(
  MEALS.map((meal) => [meal.id, meal])
);
