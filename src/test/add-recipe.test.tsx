/**
 * Adds recipes the way a user does, on the real "Add a recipe" page, in all four
 * ways. Only the database, sign-in and recipe websites are stand-ins.
 */
import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { FunctionsHttpError } from "@supabase/supabase-js";

GlobalRegistrator.register({ url: "http://localhost/import" });
window.scrollTo = () => {};

type Row = Record<string, unknown>;
type DbError = { code: string; message: string };

/** What was saved, and what the stand-in database should do. */
const db = {
  recipes: [] as Row[],
  ingredients: [] as Row[],
  steps: [] as Row[],
  idsOfOthers: new Set<string>(),
  errors: {} as Record<string, DbError>,
};
type Table = "recipes" | "ingredients" | "steps";

const supabase = {
  auth: { getUser: async () => ({ data: { user: { id: "me" } }, error: null }) },
  from: (table: Table) => ({
    insert: async (values: Row | Row[]) => {
      // As Supabase does: a plain object, not an Error.
      if (db.errors[table]) return { error: db.errors[table] };
      const rows = [values].flat();
      const isTaken = (id: unknown) =>
        db.idsOfOthers.has(String(id)) || db.recipes.some((recipe) => recipe.id === id);
      if (table === "recipes" && rows.some((row) => isTaken(row.id))) {
        return { error: { code: "23505", message: "duplicate key value" } };
      }
      db[table].push(...rows);
      return { error: null };
    },
    // Only the user's own recipes, since the database hides everyone else's.
    select: () => ({
      like: () => ({
        limit: async () => ({ data: db.recipes.map(({ id }) => ({ id })), error: null }),
      }),
    }),
    delete: () => ({
      eq: async (_column: string, id: string) => {
        db.recipes = db.recipes.filter((recipe) => recipe.id !== id);
        return { error: null };
      },
    }),
  }),
  functions: {
    invoke: async (_name: string, { body }: { body: unknown }) => {
      const response = await importFunction(
        new Request("http://localhost/fn", { method: "POST", body: JSON.stringify(body) }),
      );
      return response.ok
        ? { data: await response.json(), error: null }
        : { data: null, error: new FunctionsHttpError(response) };
    },
  },
};

let importFunction: (request: Request) => Promise<Response>;
mock.module("https://deno.land/std@0.224.0/http/server.ts", () => ({
  serve: (handler: typeof importFunction) => (importFunction = handler),
}));
mock.module("@/lib/supabase/client", () => ({ supabase }));
mock.module("@/components/app-shell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => children,
}));
mock.module("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url", () => ({
  default: import.meta.resolve("pdfjs-dist/legacy/build/pdf.worker.min.mjs"),
}));

// Loaded after the stand-ins are in place. The function's path is in a variable
// so that the web app's type check doesn't follow it into Deno code.
const functionPath = "../../supabase/functions/import-recipe-url/index.ts";
await import(functionPath);
const { act, cleanup, fireEvent, render, screen, waitFor, within } =
  await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createMemoryHistory, createRootRoute, createRouter, RouterProvider } =
  await import("@tanstack/react-router");
const { Route } = await import("@/routes/import");

const realFetch = globalThis.fetch;

beforeEach(async () => {
  Object.assign(db, {
    recipes: [],
    ingredients: [],
    steps: [],
    idsOfOthers: new Set(),
    errors: {},
  });
  const router = createRouter({
    routeTree: createRootRoute({ component: Route.options.component }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
  await screen.findByRole("tab", { name: "Text" });
});

afterEach(() => {
  cleanup();
  globalThis.fetch = realFetch;
});

afterAll(() => GlobalRegistrator.unregister());

const openTab = (name: string) =>
  fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
/** The other tabs' buttons are on the page too, hidden by CSS that isn't loaded here. */
const startImport = () =>
  fireEvent.click(
    within(document.querySelector<HTMLElement>("[role=tabpanel][data-state=active]")!).getByRole(
      "button",
      { name: "Import" },
    ),
  );
const titleField = () => screen.findByLabelText<HTMLInputElement>(/^Title/);

async function save() {
  click("Save recipe");
  await screen.findByText(/Recipe saved/);
}

async function saveWithError() {
  click("Save recipe");
  return (await screen.findByRole("alert")).textContent;
}

function importText(text: string) {
  openTab("Text");
  type(screen.getByLabelText("Recipe text"), text);
  startImport();
}

async function choosePdf(content: string | Uint8Array<ArrayBuffer>) {
  const input = document.querySelector<HTMLInputElement>("input[type=file]")!;
  const file = new File([content], "recipe.pdf", { type: "application/pdf" });
  await act(async () => {
    fireEvent.change(input, { target: { files: [file] } });
  });
}

/** A one-page PDF with a line of text for each of `lines`. */
function makePdf(lines: string[]) {
  const text = lines.map((line) => `(${line}) Tj T*`).join("\n");
  const stream = `BT /F1 12 Tf 16 TL 50 740 Td\n${text}\nET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  const size = objects.length + 1;
  return new TextEncoder().encode(
    `${pdf}xref\n0 ${size}\n0000000000 65535 f \n${offsets.join("")}trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF`,
  );
}

const PANCAKES = [
  "Pancakes",
  "Serves 2",
  "Ingredients",
  "200g flour",
  "3 eggs",
  "Method",
  "1. Whisk.",
  "2. Fry.",
];

/** Checks that exactly the pancakes above were saved, in full. */
function expectPancakesSaved() {
  expect(db.recipes).toHaveLength(1);
  expect(db.recipes[0]).toMatchObject({
    id: "pancakes",
    user_id: "me",
    title: "Pancakes",
    base_servings: 2,
  });
  expect(db.ingredients).toEqual([
    { recipe_id: "pancakes", name: "Flour", qty: 200, unit: "g", section: null, sort_order: 0 },
    { recipe_id: "pancakes", name: "Eggs", qty: 3, unit: "", section: null, sort_order: 1 },
  ]);
  expect(db.steps).toEqual([
    { recipe_id: "pancakes", step_number: 1, content: "Whisk.", section: null },
    { recipe_id: "pancakes", step_number: 2, content: "Fry.", section: null },
  ]);
}

test("adds a recipe from a link", async () => {
  const recipe = {
    "@type": "Recipe",
    name: "Pancakes",
    recipeYield: "2",
    recipeIngredient: ["200g flour", "3 eggs"],
    recipeInstructions: [
      { "@type": "HowToStep", text: "Whisk." },
      { "@type": "HowToStep", text: "Fry." },
    ],
  };
  const page = `<html><script type="application/ld+json">${JSON.stringify(recipe)}</script></html>`;
  globalThis.fetch = (async () =>
    new Response(page, { headers: { "content-type": "text/html" } })) as unknown as typeof fetch;

  type(screen.getByLabelText("Recipe URL"), "https://example.com/pancakes");
  startImport();
  await titleField();
  await save();
  expectPancakesSaved();
  expect(db.recipes[0].source_url).toBe("https://example.com/pancakes");
});

test("adds a recipe from text", async () => {
  importText(PANCAKES.join("\n"));
  await save();
  expectPancakesSaved();
});

test("adds a recipe from a PDF", async () => {
  openTab("PDF");
  await choosePdf(makePdf(PANCAKES));
  await screen.findByText("1 page");
  startImport();
  await titleField();
  await save();
  expectPancakesSaved();
});

test("adds a recipe typed in by hand", async () => {
  openTab("Manual");
  type(await titleField(), "Pancakes");
  type(screen.getByLabelText(/^Base servings/), "2");
  type(screen.getByPlaceholderText("Name"), "flour");
  type(screen.getByPlaceholderText("Qty"), "200");
  type(screen.getByPlaceholderText("Unit"), "g");
  click("ingredient");
  type(screen.getAllByPlaceholderText("Name")[1], "eggs");
  type(screen.getAllByPlaceholderText("Qty")[1], "3");
  type(screen.getByLabelText("Step 1"), "Whisk.");
  click("step");
  type(screen.getByLabelText("Step 2"), "Fry.");
  await save();
  expectPancakesSaved();
});

test("saves a recipe whose id another user already has", async () => {
  db.idsOfOthers.add("pancakes");
  importText(PANCAKES.join("\n"));
  await save();
  const { id } = db.recipes[0];
  expect(id).toMatch(/^pancakes-[a-z0-9]+$/);
  expect([...db.ingredients, ...db.steps].every((row) => row.recipe_id === id)).toBe(true);
});

test("says why saving failed, and leaves no part of the recipe behind", async () => {
  db.errors.steps = { code: "42501", message: "permission denied for table steps" };
  importText(PANCAKES.join("\n"));
  expect(await saveWithError()).toBe("Save failed: permission denied for table steps");
  expect(db.recipes).toEqual([]);
});

test("asks for what's missing instead of saving", async () => {
  openTab("Manual");
  expect(await saveWithError()).toBe("Recipe title is required.");
  type(await titleField(), "Pancakes");
  expect(await saveWithError()).toBe("Add at least one ingredient before saving.");
  expect(db.recipes).toEqual([]);
});

test("saves the right amounts for commas and numbered ingredients", async () => {
  importText(
    "Bread\nIngredients\n1. 1,5 kg flour\n2. 1,000 g water\n3. 0,25 l oil\n4. Salt\nMethod\nBake.",
  );
  await save();
  expect(db.ingredients.map(({ qty, unit, name }) => [qty, unit, name])).toEqual([
    [1.5, "kg", "Flour"],
    [1000, "g", "Water"],
    [0.25, "l", "Oil"],
    [1, "", "Salt"],
  ]);
});

test("drops the last PDF's recipe when another file is chosen", async () => {
  openTab("PDF");
  await choosePdf(makePdf(PANCAKES));
  await screen.findByText("1 page");
  startImport();
  await titleField();

  await choosePdf("not a PDF");
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("isn't a PDF"));
  // Not the element itself: printing one when this fails takes forever.
  const hasSaveButton = screen.queryByRole("button", { name: "Save recipe" }) !== null;
  expect(hasSaveButton).toBe(false);
});
