// src/routes/import.tsx
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/import")({
  component: ImportPage,
});

function ImportPage() {
  return <div>Import recipe</div>;
}
