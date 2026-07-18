import salad from "@/assets/hero-salad.jpg";
import ribs from "@/assets/recipe-ribs.jpg";
import salmon from "@/assets/recipe-salmon.jpg";
import galette from "@/assets/recipe-galette.jpg";
import risotto from "@/assets/recipe-risotto.jpg";
import pasta from "@/assets/cook-pasta.jpg";
import sourdough from "@/assets/cook-sourdough.jpg";
import scallops from "@/assets/cook-scallops.jpg";
import gardenSalad from "@/assets/cook-salad.jpg";
import focaccia from "@/assets/cook-focaccia.jpg";

export type Ingredient = { name: string; qty: number; unit: string };
export type Recipe = {
  id: string;
  title: string;
  subtitle: string;
  source: string;
  image: string;
  time: string;
  baseServings: number;
  category: string;
  ingredients: Ingredient[];
  steps: string[];
  note?: string;
  cookedTimes: number;
};

export const recipes: Recipe[] = [
  {
    id: "root-salad",
    title: "Roasted Harvest Root Salad with Tahini",
    subtitle:
      "A vibrant, textural celebration of autumn produce, balanced with a creamy, nutty dressing and fresh parsley.",
    source: "Heirloom Originals",
    image: salad,
    time: "45 min",
    baseServings: 4,
    category: "Salads",
    ingredients: [
      { name: "Rainbow Carrots", qty: 500, unit: "g" },
      { name: "Red Beets", qty: 3, unit: "medium" },
      { name: "Organic Tahini", qty: 80, unit: "ml" },
      { name: "Lemon Juice", qty: 2, unit: "tbsp" },
      { name: "Flat-leaf Parsley", qty: 1, unit: "bunch" },
      { name: "Olive Oil", qty: 3, unit: "tbsp" },
      { name: "Maple Syrup", qty: 1, unit: "tsp" },
      { name: "Flaky Sea Salt", qty: 1, unit: "tsp" },
    ],
    steps: [
      "Preheat oven to 200°C. Toss roots in olive oil and sea salt until evenly coated.",
      "Roast for 35 minutes, turning halfway through until caramelized and tender.",
      "Whisk tahini with lemon juice, maple, and a splash of warm water until silky.",
      "Arrange the warm roots on a wide plate, drizzle the dressing, scatter parsley, finish with flaky salt.",
    ],
    note: "Try adding a touch of cumin to the dressing next time. Pairs beautifully with a dry Riesling.",
    cookedTimes: 3,
  },
  {
    id: "short-ribs",
    title: "Slow-Braised Short Ribs",
    subtitle: "Falling-off-the-bone beef over silky polenta with a glossy red-wine reduction.",
    source: "NYT Cooking",
    image: ribs,
    time: "4h 30m",
    baseServings: 6,
    category: "Mains",
    ingredients: [
      { name: "Beef Short Ribs, bone-in", qty: 2.5, unit: "kg" },
      { name: "Dry Red Wine", qty: 400, unit: "ml" },
      { name: "Beef Stock", qty: 500, unit: "ml" },
      { name: "Yellow Onion", qty: 2, unit: "large" },
      { name: "Garlic Cloves", qty: 6, unit: "" },
      { name: "Tomato Paste", qty: 2, unit: "tbsp" },
      { name: "Fresh Thyme", qty: 6, unit: "sprigs" },
    ],
    steps: [
      "Sear ribs in batches in a heavy Dutch oven until deeply browned on all sides.",
      "Sweat onions and garlic, stir in tomato paste and toast for one minute.",
      "Deglaze with wine, reduce by half, add stock and thyme.",
      "Return ribs, cover, and braise at 150°C for 3 hours until fork tender.",
      "Rest 20 minutes, skim fat, reduce sauce, and serve over polenta.",
    ],
    cookedTimes: 1,
  },
  {
    id: "miso-salmon",
    title: "Miso Maple Glazed Salmon",
    subtitle: "A quick weeknight hero with a sticky-sweet umami glaze and a flash of green onion.",
    source: "Bon Appétit",
    image: salmon,
    time: "25 min",
    baseServings: 2,
    category: "Mains",
    ingredients: [
      { name: "Salmon Fillets", qty: 2, unit: "pieces" },
      { name: "White Miso", qty: 2, unit: "tbsp" },
      { name: "Maple Syrup", qty: 2, unit: "tbsp" },
      { name: "Soy Sauce", qty: 1, unit: "tbsp" },
      { name: "Rice Vinegar", qty: 1, unit: "tsp" },
      { name: "Scallions, sliced", qty: 2, unit: "" },
      { name: "Toasted Sesame", qty: 1, unit: "tsp" },
    ],
    steps: [
      "Whisk miso, maple, soy, and vinegar. Marinate salmon 10 minutes.",
      "Heat a non-stick pan over medium-high. Sear salmon skin-side down 4 minutes.",
      "Flip, baste with reserved glaze, and cook 2 minutes more until lacquered.",
      "Finish with scallions and sesame. Serve with rice and a quick cucumber pickle.",
    ],
    note: "Don't let the glaze burn — pull the heat back the moment it darkens.",
    cookedTimes: 5,
  },
  {
    id: "heirloom-galette",
    title: "Heirloom Tomato Galette",
    subtitle: "Buttery, flaky pastry framing vine-ripened tomatoes and fresh thyme.",
    source: "Auntie's Cookbook",
    image: galette,
    time: "1h 15m",
    baseServings: 6,
    category: "Bakes",
    ingredients: [
      { name: "All-Purpose Flour", qty: 250, unit: "g" },
      { name: "Cold Unsalted Butter", qty: 170, unit: "g" },
      { name: "Heirloom Tomatoes", qty: 600, unit: "g" },
      { name: "Dijon Mustard", qty: 1, unit: "tbsp" },
      { name: "Gruyère, grated", qty: 80, unit: "g" },
      { name: "Fresh Thyme", qty: 4, unit: "sprigs" },
      { name: "Egg, for wash", qty: 1, unit: "" },
    ],
    steps: [
      "Rub butter into flour with salt until pea-sized. Add ice water, form a disc, chill 1 hour.",
      "Slice tomatoes, salt lightly, drain 15 minutes on paper.",
      "Roll dough to 30cm round, brush mustard, scatter cheese, layer tomatoes, fold border.",
      "Egg-wash crust, bake at 220°C for 35 minutes until deeply golden.",
    ],
    cookedTimes: 2,
  },
  {
    id: "saffron-risotto",
    title: "Saffron Risotto Milanese",
    subtitle: "Silky arborio kissed with saffron, finished with cold butter and aged parmesan.",
    source: "Imported from Salt Fat Acid Heat",
    image: risotto,
    time: "35 min",
    baseServings: 4,
    category: "Mains",
    ingredients: [
      { name: "Arborio Rice", qty: 320, unit: "g" },
      { name: "Saffron Threads", qty: 1, unit: "pinch" },
      { name: "Chicken Stock, warm", qty: 1.2, unit: "L" },
      { name: "Shallot, minced", qty: 1, unit: "" },
      { name: "Dry White Wine", qty: 120, unit: "ml" },
      { name: "Cold Butter", qty: 60, unit: "g" },
      { name: "Parmigiano-Reggiano", qty: 60, unit: "g" },
    ],
    steps: [
      "Bloom saffron in a ladle of warm stock.",
      "Sweat shallot in butter, add rice, toast until edges turn translucent.",
      "Deglaze with wine, then add stock a ladle at a time, stirring, for 18 minutes.",
      "Off heat, beat in cold butter and parmesan. Rest 2 minutes. Serve immediately.",
    ],
    cookedTimes: 4,
  },
];

export type CookLog = {
  id: string;
  recipeId: string;
  image: string;
  date: string;
  caption: string;
};

export const cookLog: CookLog[] = [
  {
    id: "1",
    recipeId: "miso-salmon",
    image: salmon,
    date: "Today",
    caption: "Glaze finally caramelised, didn't burn.",
  },
  {
    id: "2",
    recipeId: "saffron-risotto",
    image: risotto,
    date: "Yesterday",
    caption: "Used homemade stock. Worth it.",
  },
  {
    id: "3",
    recipeId: "short-ribs",
    image: ribs,
    date: "Sun",
    caption: "Braised four hours. Perfect Sunday.",
  },
  {
    id: "4",
    recipeId: "root-salad",
    image: salad,
    date: "Fri",
    caption: "Roots from the farmers market.",
  },
  {
    id: "5",
    recipeId: "heirloom-galette",
    image: galette,
    date: "Thu",
    caption: "Crust shattered. Pastry win.",
  },
  { id: "6", recipeId: "pasta", image: pasta, date: "Wed", caption: "First handmade pappardelle." },
  {
    id: "7",
    recipeId: "sourdough",
    image: sourdough,
    date: "Tue",
    caption: "Open crumb, finally.",
  },
  {
    id: "8",
    recipeId: "scallops",
    image: scallops,
    date: "Mon",
    caption: "Cast iron, dry pat, hot pan.",
  },
  {
    id: "9",
    recipeId: "focaccia",
    image: focaccia,
    date: "Sun",
    caption: "Rosemary & flaky salt.",
  },
  {
    id: "10",
    recipeId: "garden",
    image: gardenSalad,
    date: "Sat",
    caption: "Garden herbs and edible flowers.",
  },
];

export const stats = {
  streak: 14,
  cookedThisMonth: 18,
  totalRecipes: recipes.length,
  totalCooks: 112,
};

export function getRecipe(id: string) {
  return recipes.find((r) => r.id === id);
}
