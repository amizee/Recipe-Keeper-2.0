-- The subheading an ingredient is listed under, such as "For the topping".
-- Null when the recipe doesn't split its ingredients into parts.

alter table public.ingredients
  add column section text;
