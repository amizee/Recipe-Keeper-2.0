import { describe, expect, test } from "bun:test";
import { fixScannedFractions, joinPages, readPageLines, type TextItem } from "./pdf-layout";
import { parseRecipeText } from "./recipe-text-import";

const names = (text: string, options?: { wrapped?: boolean }) =>
  parseRecipeText(text, options).ingredients.map((i) => [i.qty, i.unit, i.name].join("|"));
const steps = (text: string, options?: { wrapped?: boolean }) =>
  parseRecipeText(text, options).steps.map((step) => step.content);

describe("parseRecipeText", () => {
  test("reads a recipe with headings", () => {
    const recipe = parseRecipeText(`Easy Pancakes
By Jane Smith
Fluffy and quick.
Prep: 10 min | Cook: 20 min | Serves 6

Ingredients
• 1½ cups flour
• 2 large eggs
- 250ml milk
Salt

Method:
1. Whisk everything together.
2. Cook for 2 minutes a side.

Notes
Freezes well.`);
    expect(recipe).toMatchObject({
      title: "Easy Pancakes",
      source: "Jane Smith",
      subtitle: "Fluffy and quick.",
      time: "30 min",
      baseServings: "6",
      note: "Freezes well.",
      warnings: [],
    });
    expect(recipe.ingredients.map((i) => [i.qty, i.unit, i.name])).toEqual([
      ["1.5", "cups", "flour"],
      ["2", "", "large eggs"],
      ["250", "ml", "milk"],
      ["1", "", "Salt"],
    ]);
    expect(recipe.steps.map((s) => s.content)).toEqual([
      "Whisk everything together.",
      "Cook for 2 minutes a side.",
    ]);
  });

  test("guesses the parts without headings", () => {
    const recipe = parseRecipeText(`Tomato pasta
200g pasta
1 tin tomatoes
2 cloves garlic
Salt and pepper

Boil the pasta until it is nearly done, then drain.
Fry the garlic, add the tomatoes and simmer.`);
    expect(recipe.title).toBe("Tomato pasta");
    expect(recipe.ingredients.map((i) => i.name)).toEqual([
      "pasta",
      "tomatoes",
      "garlic",
      "Salt and pepper",
    ]);
    expect(recipe.steps).toHaveLength(2);
    expect(recipe.warnings[0]).toContain("guessed");
  });

  test("finds steps that follow the ingredients without a heading", () => {
    const text = "Toast\nIngredients\n2 slices bread\nButter\n1. Toast the bread.\n2. Butter it.";
    expect(names(text)).toEqual(["2|slices|bread", "1||Butter"]);
    expect(steps(text)).toEqual(["Toast the bread.", "Butter it."]);
  });

  test("keeps subheadings", () => {
    const recipe = parseRecipeText(`Pie
Ingredients
For the crust
200g flour
FILLING:
3 apples

Glaze
1 egg
Method
For the crust:
Mix the flour.
Filling:
Slice the apples.`);
    expect(recipe.ingredients.map((i) => i.section)).toEqual(["For the crust", "Filling", "Glaze"]);
    expect(recipe.steps.map((s) => s.section)).toEqual(["For the crust", "Filling"]);
  });

  test("joins lines cut by the page width", () => {
    const text = `Stew
Ingredients
500 g stewing beef, trimmed of any fat and cut
into cubes
2 carrots
Method
1. Brown the beef in a large pan over a high heat for
10 minutes, then lift it out and set it aside.
2. Add the carrots.`;
    expect(names(text, { wrapped: true })).toEqual([
      "500|g|stewing beef, trimmed of any fat and cut into cubes",
      "2||carrots",
    ]);
    expect(steps(text, { wrapped: true })).toEqual([
      "Brown the beef in a large pan over a high heat for 10 minutes, then lift it out and set it aside.",
      "Add the carrots.",
    ]);
  });

  test("keeps times and yields that are part of a step", () => {
    const text = `Buns
Ingredients
1 egg
Method
1. Knead the dough on a floured board, then rest for
10 minutes.
2. Shape and bake until golden brown. This recipe
makes 12 buns.`;
    expect(steps(text, { wrapped: true })).toEqual([
      "Knead the dough on a floured board, then rest for 10 minutes.",
      "Shape and bake until golden brown. This recipe makes 12 buns.",
    ]);
  });

  test("splits wrapped steps without numbers at the gaps", () => {
    const text = `Soup
Ingredients
1 onion
Method
Chop the onion as finely as you possibly can and
then fry it.

Add water and simmer.`;
    expect(steps(text, { wrapped: true })).toEqual([
      "Chop the onion as finely as you possibly can and then fry it.",
      "Add water and simmer.",
    ]);
  });

  test("reads steps labelled Step 1, or numbered without a full stop", () => {
    const start = "Rice\nIngredients\n1 cup rice\nMethod\n";
    expect(steps(`${start}Step 1\nRinse the rice.\nStep 2: Boil it.`)).toEqual([
      "Rinse the rice.",
      "Boil it.",
    ]);
    expect(steps(`${start}1 Rinse the rice.\n2 Boil it.`)).toEqual(["Rinse the rice.", "Boil it."]);
  });

  test("reads times and servings on lines of their own, and in the ingredients heading", () => {
    const recipe = parseRecipeText(
      "Bread\nPrep Time\n15 mins\nCook Time\n1 hour\nIngredients (serves 8)\n500g flour\nMethod\nCook 20 minutes.",
    );
    expect(recipe).toMatchObject({ title: "Bread", time: "1h 15m", baseServings: "8" });
    expect(recipe.subtitle).toBe("");
  });

  test("reads ingredients listed on the heading's line", () => {
    expect(
      names("Eggs\nIngredients: 2 eggs, beaten, 1 tbsp butter\nMethod: Scramble the eggs."),
    ).toEqual(["2||eggs, beaten", "1|tbsp|butter"]);
  });

  test("warns about what's missing", () => {
    expect(parseRecipeText("").warnings).toHaveLength(4);
    expect(parseRecipeText("Just a title").title).toBe("Just a title");
  });
});

/** Text at a position, with letters half as wide as they're high. */
const item = (text: string, x: number, y: number): TextItem => ({
  text,
  x,
  y,
  width: text.length * 5,
  height: 10,
});

describe("readPageLines", () => {
  test("reads columns one after the other", () => {
    const left = ["200g plain flour", "3 medium eggs", "300ml whole milk", "1 tbsp melted butter"];
    const right = ["Whisk the flour and eggs.", "Pour in all of the milk.", "Rest it for an hour."];
    const lines = readPageLines([
      item("A long title that spans both of the columns on the page", 0, 0),
      ...left.map((text, i) => item(text, 0, 40 + i * 14)),
      ...right.map((text, i) => item(text, 160, 42 + i * 14)),
    ]).filter(Boolean);
    expect(lines.slice(1)).toEqual([...left, ...right]);
  });

  test("keeps amounts in their own column with the ingredient", () => {
    const amounts = ["200 g", "3", "300 ml"];
    const foods = ["plain white flour", "medium-sized eggs", "semi-skimmed milk"];
    expect(
      readPageLines(
        amounts.flatMap((text, i) => [item(text, 0, i * 14), item(foods[i], 80, i * 14)]),
      ),
    ).toEqual(["200 g plain white flour", "3 medium-sized eggs", "300 ml semi-skimmed milk"]);
  });

  test("marks larger gaps and joins split words", () => {
    expect(
      readPageLines([
        item("Whi", 0, 0),
        item("sk", 15, 0),
        item("Rest", 0, 14),
        item("Fry", 0, 42),
      ]),
    ).toEqual(["Whisk", "Rest", "", "Fry"]);
  });
});

test("fixScannedFractions repairs only clear misreadings", () => {
  expect(fixScannedFractions("e 1 Y2 cups flour")).toBe("e 1 1/2 cups flour");
  expect(fixScannedFractions("V3 cup sugar")).toBe("1/3 cup sugar");
  expect(fixScannedFractions("1% cups flour")).toBe("1 1/2 cups flour");
  expect(fixScannedFractions("1% milk")).toBe("1% milk");
});

test("joinPages drops page numbers and repeated headers", () => {
  expect(
    joinPages([
      ["12/31/26, 10:02 AM Pie", "Pie", "1 apple", "https://example.com/pie 1/2"],
      ["12/31/26, 10:02 AM Pie", "Bake it.", "https://example.com/pie 2/2"],
    ]),
  ).toBe("Pie\n1 apple\nBake it.");
});
