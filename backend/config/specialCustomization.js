const choice = (id, label, price = 0, extra = {}) => ({
  id,
  label,
  price,
  available: true,
  ...extra,
});

const single = (id, label, choices, defaultValue, required = false) => ({
  id,
  label,
  type: "single",
  required,
  price: 0,
  available: true,
  defaultValue,
  choices,
});

const multi = (id, label, choices) => ({
  id,
  label,
  type: "multi",
  required: false,
  price: 0,
  available: true,
  defaultValue: [],
  choices,
});

const text = (id, label, maxLength = 300) => ({
  id,
  label,
  type: "text",
  required: false,
  price: 0,
  available: true,
  defaultValue: "",
  maxLength,
});

const portions = [
  choice("small", "Small", -150),
  choice("medium", "Medium", 0),
  choice("large", "Large", 250),
];

const baseOptions = (quantityLabel = "Quantity") => [
  single("portionSize", "Portion size", portions, "medium", true),
  {
    id: "quantity",
    label: quantityLabel,
    type: "quantity",
    required: true,
    price: 0,
    available: true,
    defaultValue: 1,
    minimum: 1,
    maximum: 50,
  },
  single(
    "vegetarian",
    "Vegetarian",
    [choice("no", "No"), choice("yes", "Yes")],
    "no"
  ),
  text("specialInstructions", "Special instructions", 120),
  text("allergyNote", "Allergy note", 200),
];

const spice = () =>
  single(
    "spiceLevel",
    "Spice level",
    [
      choice("mild", "Mild"),
      choice("medium", "Medium"),
      choice("hot", "Hot"),
      choice("extra-hot", "Extra Hot"),
    ],
    "medium"
  );

const CATEGORY_TEMPLATES = {
  burgers: [
    single("patty", "Patty type", [
      choice("chicken", "Chicken", 0, { vegetarian: false }),
      choice("beef", "Beef", 200, { vegetarian: false }),
      choice("veg", "Veg", 0, { vegetarian: true }),
    ], "chicken", true),
    spice(),
    multi("extras", "Extras", [
      choice("cheese", "Extra cheese", 100),
      choice("egg", "Egg", 80, { vegetarian: false }),
      choice("seeni-sambol", "Seeni sambol", 50, { vegetarian: true }),
      choice("pol-sambol", "Pol sambol", 50, { vegetarian: true }),
      choice("lunu-miris", "Lunu miris", 40, { vegetarian: true }),
      choice("bacon", "Bacon", 150, { vegetarian: false }),
    ]),
    multi("removeItems", "Remove items", [
      choice("onions", "Onions"),
      choice("tomato", "Tomato"),
      choice("sauce", "Sauce"),
      choice("lettuce", "Lettuce"),
    ]),
    single("sideSwap", "Side swap", [
      choice("fries", "Fries"),
      choice("salad", "Salad"),
      choice("onion-rings", "Onion rings", 100),
    ], "fries"),
    single("drink", "Drink", [
      choice("iced-tea", "Iced Tea"),
      choice("coke", "Coke"),
      choice("sprite", "Sprite"),
      choice("lime-juice", "Lime Juice"),
    ], "iced-tea"),
  ],
  kottu: [
    single("protein", "Protein choice", [
      choice("chicken", "Chicken", 0, { vegetarian: false }),
      choice("egg", "Egg", 0, { vegetarian: false }),
      choice("veg", "Veg", 0, { vegetarian: true }),
      choice("cheese", "Cheese", 100, { vegetarian: true }),
      choice("seafood", "Seafood", 250, { vegetarian: false }),
    ], "chicken", true),
    spice(),
    multi("extras", "Extras", [
      choice("extra-cheese", "Extra cheese", 100, { vegetarian: true }),
      choice("extra-egg", "Extra egg", 80, { vegetarian: false }),
      choice("extra-gravy", "Extra gravy", 50, { vegetarian: false }),
    ]),
    multi("removeItems", "Remove items", [
      choice("onions", "Onions"),
      choice("chili", "Chili"),
      choice("leeks", "Leeks"),
    ]),
  ],
  rice: [
    single("riceType", "Rice type", [
      choice("white", "White"),
      choice("red", "Red"),
      choice("yellow", "Yellow"),
      choice("basmati", "Basmati", 80),
    ], "white", true),
    single("protein", "Protein choice", [
      choice("chicken", "Chicken", 0, { vegetarian: false }),
      choice("fish", "Fish", 100, { vegetarian: false }),
      choice("egg", "Egg", 0, { vegetarian: false }),
      choice("veg", "Veg", 0, { vegetarian: true }),
    ], "chicken", true),
    multi("curryExtras", "Curry extras", [
      choice("dhal", "Dhal", 50, { vegetarian: true }),
      choice("pol-sambol", "Pol sambol", 50, { vegetarian: true }),
      choice("brinjal-moju", "Brinjal moju", 80, { vegetarian: true }),
      choice("papadam", "Papadam", 30, { vegetarian: true }),
      choice("cuttlefish-curry", "Cuttlefish curry", 180, { vegetarian: false }),
    ]),
    spice(),
  ],
  hoppers: [
    single("gravy", "Gravy choice", [
      choice("chicken-curry", "Chicken curry", 0, { vegetarian: false }),
      choice("dhal", "Dhal", 0, { vegetarian: true }),
      choice("sambol", "Sambol", 0, { vegetarian: true }),
      choice("kiri-hodi", "Kiri hodi", 0, { vegetarian: true }),
    ], "chicken-curry"),
    single("eggHopper", "Egg hopper", [
      choice("no", "No"),
      choice("yes", "Add egg", 100, { vegetarian: false }),
    ], "no"),
    spice(),
  ],
  noodles: [
    single("noodleType", "Noodle type", [
      choice("egg-noodles", "Egg noodles", 0, { vegetarian: false }),
      choice("rice-noodles", "Rice noodles", 0, { vegetarian: true }),
      choice("pasta", "Pasta", 0, { vegetarian: true }),
    ], "egg-noodles"),
    single("protein", "Protein choice", [
      choice("chicken", "Chicken", 0, { vegetarian: false }),
      choice("seafood", "Seafood", 200, { vegetarian: false }),
      choice("egg", "Egg", 0, { vegetarian: false }),
      choice("veg", "Veg", 0, { vegetarian: true }),
    ], "chicken"),
    spice(),
    multi("extras", "Extras", [
      choice("extra-vegetables", "Extra vegetables", 80, { vegetarian: true }),
      choice("extra-cheese", "Extra cheese", 100, { vegetarian: true }),
      choice("extra-egg", "Extra egg", 80, { vegetarian: false }),
    ]),
  ],
  seafood: [
    single("seafoodType", "Seafood type", [
      choice("prawn", "Prawn", 100, { vegetarian: false }),
      choice("fish", "Fish", 0, { vegetarian: false }),
      choice("crab", "Crab", 250, { vegetarian: false }),
      choice("cuttlefish", "Cuttlefish", 150, { vegetarian: false }),
    ], "fish", true),
    single("cookingStyle", "Cooking style", [
      choice("devilled", "Devilled"),
      choice("fried", "Fried"),
      choice("curry", "Curry"),
      choice("garlic-butter", "Garlic butter"),
    ], "fried"),
    spice(),
  ],
  starters: [
    single("dippingSauce", "Dipping sauce", [
      choice("chili-sauce", "Chili sauce"),
      choice("garlic-sauce", "Garlic sauce"),
      choice("mayo", "Mayo"),
    ], "chili-sauce"),
    spice(),
  ],
  desserts: [
    multi("toppings", "Toppings", [
      choice("ice-cream", "Ice cream", 150),
      choice("syrup", "Syrup", 50),
      choice("nuts", "Nuts", 100),
      choice("fruits", "Fruits", 100),
    ]),
    single("sweetness", "Sweetness level", [
      choice("less", "Less sweet"),
      choice("normal", "Normal"),
      choice("extra", "Extra sweet"),
    ], "normal"),
  ],
  beverages: [
    single("size", "Beverage size", [
      choice("small", "Small", -100),
      choice("medium", "Medium"),
      choice("large", "Large", 150),
    ], "medium"),
    single("sugarLevel", "Sugar level", [
      choice("none", "None"),
      choice("less", "Less"),
      choice("normal", "Normal"),
      choice("extra", "Extra"),
    ], "normal"),
    single("ice", "Ice", [
      choice("no-ice", "No ice"),
      choice("less-ice", "Less ice"),
      choice("normal-ice", "Normal"),
    ], "normal-ice"),
    multi("addOns", "Add-ons", [
      choice("milk", "Milk", 50),
      choice("jaggery", "Jaggery", 40),
      choice("extra-shot", "Extra shot", 100),
    ]),
  ],
};

const CATEGORY_ALIASES = {
  burgers: ["burger", "sandwich"],
  kottu: ["kottu"],
  rice: ["rice", "lamprais", "biryani"],
  hoppers: ["string hopper", "hopper", "pittu", "dosa"],
  noodles: ["noodle", "pasta", "chinese"],
  seafood: ["seafood", "prawn", "fish", "crab", "cuttlefish"],
  starters: ["starter", "short eat", "short eats"],
  desserts: ["dessert", "sweet"],
  beverages: ["beverage", "drink", "juice"],
};

const ITEM_OVERRIDES = {
  "special-burger-combo": {
    name: "Special Burger Combo",
    category: "Burgers",
    basePrice: 1250,
  },
  "special-offer-submarine-double-feast": {
    name: "Submarine Double Feast",
    category: "Sandwiches",
    basePrice: 1650,
  },
  "special-offer-mega-pizza-party-box": {
    name: "Mega Pizza Party Box",
    category: "Pizza",
    basePrice: 2100,
  },
  "special-offer-loaded-fries-supreme": {
    name: "Loaded Fries Supreme & Sliders",
    category: "Starters",
    basePrice: 980,
  },
  "demo-menu-1": { name: "Classic Cheeseburger", category: "Burgers", basePrice: 1200 },
  "demo-menu-2": { name: "Crispy Chicken Burger", category: "Burgers", basePrice: 1100 },
  "demo-menu-3": { name: "Margherita Pizza", category: "Pizza", basePrice: 1800 },
  "demo-menu-4": { name: "BBQ Chicken Pizza", category: "Pizza", basePrice: 2100 },
  "demo-menu-5": { name: "French Fries", category: "Starters", basePrice: 450 },
  "demo-menu-6": { name: "Fresh Garden Salad", category: "Starters", basePrice: 650 },
  "demo-menu-7": { name: "Iced Tea", category: "Beverages", basePrice: 350 },
  "demo-menu-8": { name: "Fresh Juice", category: "Beverages", basePrice: 400 },
};

const DEFAULT_TEMPLATE = [
  ...baseOptions(),
];

const getTemplateKey = (category) => {
  const normalized = String(category || "").toLowerCase();
  return Object.entries(CATEGORY_ALIASES).find(([, aliases]) =>
    aliases.some((alias) => normalized.includes(alias))
  )?.[0];
};

const getCustomizationOptions = (category, itemId) => {
  const key = getTemplateKey(category);
  const templateOptions = key
    ? [
        ...baseOptions(key === "hoppers" ? "Quantity per plate" : "Quantity"),
        ...CATEGORY_TEMPLATES[key],
      ]
    : [...DEFAULT_TEMPLATE];
  const itemOverride = Object.hasOwn(ITEM_OVERRIDES, String(itemId))
    ? ITEM_OVERRIDES[String(itemId)]
    : {};

  for (const override of itemOverride.options || []) {
    const index = templateOptions.findIndex((option) => option.id === override.id);

    if (index >= 0) {
      templateOptions[index] = {
        ...templateOptions[index],
        ...override,
      };
    } else {
      templateOptions.push(override);
    }
  }

  return {
    category,
    options: templateOptions,
  };
};

module.exports = {
  CATEGORY_TEMPLATES,
  ITEM_OVERRIDES,
  getCustomizationOptions,
};
