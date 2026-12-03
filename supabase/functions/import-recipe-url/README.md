# import-recipe-url

Supabase Edge Function for deterministic (non-AI) recipe URL parsing.

## What it does

1. Accepts a POST body containing `{ "url": "https://..." }`.
2. Fetches the page server-side (avoids browser CORS issues).
3. Parses recipe data in this order:
   - JSON-LD `Recipe`
   - Microdata `recipeIngredient` / `recipeInstructions`
   - HTML/OpenGraph fallback
4. Returns an editable draft payload for the app.

## Deploy

Run from project root:

```bash
supabase functions deploy import-recipe-url
```

For local development:

```bash
supabase functions serve import-recipe-url --no-verify-jwt
```

## Response shape

The function returns:

- `sourceUrl`
- `extractionMethod`
- `warnings[]`
- `title`, `subtitle`, `source`, `imageUrl`, `time`, `baseServings`, `category`, `note`
- `ingredients[]` (`name`, `qty`, `unit`)
- `steps[]`

## Notes

- This parser is deterministic and does not use any AI model.
- The client route surfaces parser warnings so users can correct ambiguous fields before save.
