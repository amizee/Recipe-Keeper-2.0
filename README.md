# Heirloom

A personal recipe keeper and cooking journal. Import a recipe from almost any website, scale it to the number of people you're feeding, and keep a photo of every time you cook it.

## Features

- **Import:** paste a recipe link to get an editable draft with ingredients, steps, servings and a photo. Parsing is rule-based and uses no AI. Sites that block automatic requests can't be imported.
- **Library:** search recipes by name or ingredient, filter by category, and mark favourites.
- **Recipe page:** scale ingredients by servings, tick them off as you go, highlight the current step, keep dated cook notes, and share the recipe as text.
- **Cooking mode:** keep the screen on while you cook, on phones and tablets.
- **Journal:** log a cook with a photo, date and short caption. Browse every photo, search by recipe, and pick favourites for a slideshow.
- **Accounts:** sign in with email and password. Each person sees only their own recipes, notes and photos.
- **Light and dark themes**, on phones and desktops.

## Tech stack

| Part         | Built with                                                                                                      |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| App          | [TanStack Start](https://tanstack.com/start) (React 19, server-side rendering), TanStack Router, TanStack Query |
| Styling      | Tailwind CSS 4, Radix UI components                                                                             |
| Backend      | [Supabase](https://supabase.com): Postgres, Auth, Storage and Edge Functions                                    |
| Build        | Vite 8, Nitro, TypeScript                                                                                       |
| Package tool | [Bun](https://bun.sh)                                                                                           |

## Getting started

You need [Bun](https://bun.sh) and a Supabase project.

1. Install the dependencies:

   ```bash
   bun install
   ```

2. Create a `.env` file in the project root, using the values from your Supabase project's API settings:

   ```bash
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```

   Anything starting with `VITE_` is included in the browser code. Never put a service role key or another secret in one.

3. Set up the database, photo storage and import function. This changes the linked Supabase project, so check that it's the right one:

   ```bash
   bunx supabase login
   bunx supabase link --project-ref your-project-ref
   bunx supabase db push
   bunx supabase functions deploy import-recipe-url
   ```

4. In the Supabase dashboard, under the Auth URL settings, allow `http://localhost:8080/**` as a redirect URL. Links in account emails need this.

5. Start the app at <http://localhost:8080>:

   ```bash
   bun run dev
   ```

   Cooking mode needs HTTPS, so it won't work on a phone that opens the development server by its local network address. Test it on a deployed copy.

## Scripts

| Command             | What it does                         |
| ------------------- | ------------------------------------ |
| `bun run dev`       | Starts the development server        |
| `bun run build`     | Builds for production                |
| `bun run preview`   | Serves the production build locally  |
| `bun run lint`      | Checks code with ESLint and Prettier |
| `bun run typecheck` | Checks types                         |
| `bun run format`    | Formats every file with Prettier     |

## Project structure

```text
src/
  routes/        Pages, one file per URL (see src/routes/README.md)
  components/    Shared components; ui/ holds the basic building blocks
  hooks/         Shared React hooks
  lib/           Data access, sign-in, recipe import and theme code
  styles.css     Theme colours, fonts and global styles
supabase/
  migrations/    Database tables, access rules and storage setup
  functions/     The import-recipe-url Edge Function
public/          Icons and static images
```

## Contributing

- Add dependencies with `bun add`, not `npm install`, and commit `bun.lock`. CI fails if it's out of date.
- Make database changes as new files in `supabase/migrations`, rather than editing existing ones.
- Don't edit `src/routeTree.gen.ts`. It's generated from the files in `src/routes`.

CI runs lint, typecheck and a build on every pull request and every push to `main`. It needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as GitHub Actions secrets.

## Deployment

Nitro detects the host when it builds, so the app can run on Vercel, Netlify or a Node server. Set the two `VITE_` variables on the host before building, and add the deployed address to Supabase's Auth redirect URLs. Database migrations and the Edge Function are deployed separately, with the commands in step 3 of [Getting started](#getting-started).
