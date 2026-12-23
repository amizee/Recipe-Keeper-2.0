import { useState, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Active,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
} from "@dnd-kit/core";
import { Ellipsis, GripVertical, TableOfContents, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  createEmptyHeading,
  createEmptyIngredient,
  groupIngredientRows,
  moveIngredientRows,
  type HeadingRow,
  type IngredientGroup,
  type IngredientItemRow,
  type IngredientRow,
} from "@/lib/recipe-import";
import { ADD_BUTTON_PRESS, ADDED_ROW, useJustAdded, useRevealWhenAdded } from "@/lib/added-row";
import { cn } from "@/lib/utils";

/**
 * What is being dragged: one ingredient, or a heading along with its ingredients.
 * (Headings are called "sections" on screen.)
 */
type DragData = { kind: IngredientRow["kind"]; start: number; end: number; label: string };
/** A gap that something can be dropped into, before the row at `index`. */
type SlotData = { kind: IngredientRow["kind"]; index: number };

const dragData = (active: Active) => active.data.current as DragData;

/** Picks the gap closest to the pointer, among those that take what's being dragged. */
const nearestSlot: CollisionDetection = ({
  active,
  droppableContainers,
  droppableRects,
  pointerCoordinates,
  collisionRect,
}) => {
  const y = pointerCoordinates?.y ?? collisionRect.top + collisionRect.height / 2;
  let nearest: { id: string | number; distance: number } | null = null;
  for (const { id, data } of droppableContainers) {
    const rect = droppableRects.get(id);
    if (!rect || (data.current as SlotData).kind !== dragData(active).kind) continue;
    const distance = Math.abs(rect.top - y);
    if (!nearest || distance < nearest.distance) nearest = { id, distance };
  }
  return nearest ? [{ id: nearest.id }] : [];
};

const announcements: Announcements = {
  onDragStart: ({ active }) => `Picked up ${dragData(active).label}.`,
  onDragOver: ({ active, over }) =>
    over
      ? `${dragData(active).label} will move to position ${(over.data.current as SlotData).index + 1}.`
      : undefined,
  onDragEnd: ({ active }) => `Dropped ${dragData(active).label}.`,
  onDragCancel: ({ active }) => `Cancelled moving ${dragData(active).label}.`,
};

/** The import page's ingredient list, with headings and drag-to-reorder. */
export function IngredientEditor({
  rows,
  onUpdate,
}: {
  rows: IngredientRow[];
  onUpdate: (update: (rows: IngredientRow[]) => IngredientRow[]) => void;
}) {
  const [dragging, setDragging] = useState<DragData | null>(null);
  // The row just added, so it can be highlighted, scrolled to and focused.
  const [justAdded, markAdded] = useJustAdded<string>();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor),
  );

  const replaceRow = (row: IngredientRow) =>
    onUpdate((current) => current.map((existing) => (existing.id === row.id ? row : existing)));

  /** Adds a row before the one at `index`. */
  const insertRow = (index: number, row: IngredientRow) => {
    markAdded(row.id);
    onUpdate((current) => [...current.slice(0, index), row, ...current.slice(index)]);
  };

  /** Removes a row, always leaving at least one ingredient to fill in. */
  const removeRow = (id: string) =>
    onUpdate((current) => {
      const next = current.filter((row) => row.id !== id);
      return next.some((row) => row.kind === "ingredient")
        ? next
        : [...next, createEmptyIngredient()];
    });

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    if (!over) return;
    const { start, end } = dragData(active);
    const { index } = over.data.current as SlotData;
    onUpdate((current) => moveIngredientRows(current, start, end, index));
  };

  const renderItems = (group: IngredientGroup) =>
    group.items.map(({ row, index }) => (
      <IngredientFields
        key={row.id}
        row={row}
        index={index}
        isNew={row.id === justAdded}
        onChange={replaceRow}
        onAddHeading={() => insertRow(index, createEmptyHeading())}
        onRemove={() => removeRow(row.id)}
      />
    ));

  const groups = groupIngredientRows(rows);

  return (
    <div className={EDITOR_CARD}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 md:mb-4">
        <h2 className="font-display text-xl md:text-2xl">Ingredients</h2>
        <div className="flex gap-1.5 sm:gap-2">
          <Button
            variant="outline"
            className={cn("max-sm:h-8 max-sm:px-2.5 max-sm:text-xs", ADD_BUTTON_PRESS)}
            onClick={() => insertRow(rows.length, createEmptyHeading())}
          >
            <TableOfContents /> Section
          </Button>
          <Button
            variant="outline"
            className={cn("max-sm:h-8 max-sm:px-2.5 max-sm:text-xs", ADD_BUTTON_PRESS)}
            onClick={() => insertRow(rows.length, createEmptyIngredient())}
          >
            <Plus /> Ingredient
          </Button>
        </div>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={nearestSlot}
        accessibility={{ announcements }}
        onDragStart={({ active }) => setDragging(dragData(active))}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setDragging(null)}
      >
        <div className="relative space-y-2 sm:space-y-4">
          {/* Lets an ingredient be dropped above the first heading. */}
          {groups[0]?.heading && (
            <DropSlot kind="ingredient" index={0} className="absolute inset-x-0 -top-2" />
          )}
          {groups.map((group) =>
            group.heading ? (
              <IngredientSection
                key={group.heading.id}
                heading={group.heading}
                group={group}
                isNew={group.heading.id === justAdded}
                onChange={replaceRow}
                onRemove={removeRow}
                onAddIngredient={() => insertRow(group.end, createEmptyIngredient())}
              >
                {renderItems(group)}
              </IngredientSection>
            ) : (
              <div key="no-heading" className="relative space-y-1.5 sm:space-y-3">
                {renderItems(group)}
                <DropSlot
                  kind="ingredient"
                  index={group.end}
                  className="absolute inset-x-0 -bottom-1.5"
                />
              </div>
            ),
          )}
          <DropSlot kind="heading" index={rows.length} className="absolute inset-x-0 -bottom-2" />
        </div>

        <DragOverlay dropAnimation={null}>
          {dragging && (
            <div className="flex h-9 w-fit max-w-3/5 items-center gap-2 rounded-lg bg-card pl-1 pr-3 text-sm shadow-lg ring-1 ring-accent/40 cursor-default">
              <GripVertical className="size-4 shrink-0 text-muted-foreground" />
              <span className={cn("truncate", dragging.kind === "heading" && "font-semibold")}>
                {dragging.label}
              </span>
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

function IngredientFields({
  row,
  index,
  isNew,
  onChange,
  onAddHeading,
  onRemove,
}: {
  row: IngredientItemRow;
  index: number;
  isNew: boolean;
  onChange: (row: IngredientRow) => void;
  onAddHeading: () => void;
  onRemove: () => void;
}) {
  const label = row.name.trim() || "New ingredient";
  const { setNodeRef, handle, isDragging } = useDragHandle(row.id, {
    kind: "ingredient",
    start: index,
    end: index + 1,
    label,
  });
  const revealRef = useRevealWhenAdded<HTMLDivElement>(isNew);

  return (
    <div ref={revealRef} className={cn("relative rounded-md", isNew && ADDED_ROW)}>
      <DropSlot kind="ingredient" index={index} className="absolute inset-x-0 -top-1.5" />
      <div ref={setNodeRef} className={cn("flex items-center gap-1", isDragging && "opacity-40")}>
        {handle}
        {/* Phones: one line of name, qty, unit and a ⋯ menu. Wider: both buttons shown. */}
        <div className="grid flex-1 min-w-0 grid-cols-[minmax(0,1fr)_2.75rem_3.25rem_auto] sm:grid-cols-12 gap-1 sm:gap-2 items-center">
          <Input
            className="sm:col-span-5 max-sm:h-8 max-sm:px-2"
            placeholder="Name"
            value={row.name}
            onChange={(event) => onChange({ ...row, name: event.target.value })}
          />
          <Input
            className="sm:col-span-2 max-sm:h-8 max-sm:px-2"
            placeholder="Qty"
            inputMode="decimal"
            value={row.qty}
            onChange={(event) => onChange({ ...row, qty: event.target.value })}
          />
          <Input
            className="sm:col-span-3 max-sm:h-8 max-sm:px-2"
            placeholder="Unit"
            value={row.unit}
            onChange={(event) => onChange({ ...row, unit: event.target.value })}
          />
          <div className="sm:col-span-2 flex justify-end">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn("sm:hidden size-7", ADD_BUTTON_PRESS)}
                  aria-label={`More for ${label}`}
                >
                  <Ellipsis className="text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              {/* Don't hand focus back to ⋯ on close: a new section takes it. */}
              <DropdownMenuContent align="end" onCloseAutoFocus={(event) => event.preventDefault()}>
                <DropdownMenuItem onSelect={onAddHeading}>
                  <TableOfContents /> Add section above
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onRemove}>
                  <Trash2 /> Remove
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant="ghost"
              size="icon"
              className={cn("hidden sm:inline-flex", ADD_BUTTON_PRESS)}
              aria-label="Add section above"
              title="Add section above"
              onClick={onAddHeading}
            >
              <TableOfContents className="text-muted-foreground" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="hidden sm:inline-flex"
              aria-label="Remove ingredient"
              title="Remove ingredient"
              onClick={onRemove}
            >
              <Trash2 className="text-muted-foreground" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** A section heading and the ingredients under it, as one box. */
function IngredientSection({
  heading,
  group,
  isNew,
  onChange,
  onRemove,
  onAddIngredient,
  children,
}: {
  heading: HeadingRow;
  group: IngredientGroup;
  isNew: boolean;
  onChange: (row: IngredientRow) => void;
  onRemove: (id: string) => void;
  onAddIngredient: () => void;
  children: ReactNode;
}) {
  const { setNodeRef, handle, isDragging } = useDragHandle(heading.id, {
    kind: "heading",
    start: group.start,
    end: group.end,
    label: heading.text.trim() || "New section",
  });
  const revealRef = useRevealWhenAdded<HTMLDivElement>(isNew);

  return (
    <div className="relative">
      <DropSlot kind="heading" index={group.start} className="absolute inset-x-0 -top-2" />
      <div
        ref={revealRef}
        className={cn(
          "rounded-lg border border-line overflow-hidden",
          isDragging && "opacity-40",
          isNew && ADDED_ROW,
        )}
      >
        <div
          ref={setNodeRef}
          className="flex items-center gap-1 bg-muted pl-1 sm:pl-2 pr-1 sm:pr-3 py-0.5 border-b border-transparent focus-within:border-accent"
        >
          {handle}
          <Input
            className="border-0 px-0 font-semibold shadow-none focus-visible:ring-0 placeholder:font-normal"
            placeholder="Section, e.g. For The Topping"
            aria-label="Ingredient section"
            value={heading.text}
            onChange={(event) => onChange({ ...heading, text: event.target.value })}
          />
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0 max-sm:size-7"
            aria-label="Remove section"
            title="Remove section"
            onClick={() => onRemove(heading.id)}
          >
            <Trash2 className="text-muted-foreground" />
          </Button>
        </div>
        <div className="p-1.5 sm:p-3 sm:pl-2 space-y-1.5 sm:space-y-3">
          {children}
          <div className="relative">
            <DropSlot kind="ingredient" index={group.end} className="absolute inset-x-0 -top-1.5" />
            <Button
              variant="ghost"
              size="sm"
              className={cn("text-muted-foreground max-sm:h-7", ADD_BUTTON_PRESS)}
              onClick={onAddIngredient}
            >
              <Plus /> Add ingredient
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * The box around each part of the import and edit forms. On phones it drops the
 * card, keeping just a divider line, so the fields get the full screen width.
 */
export const EDITOR_CARD =
  "sm:rounded-2xl sm:bg-card sm:ring-1 sm:ring-line sm:p-5 lg:p-7 max-sm:border-t max-sm:border-line max-sm:pt-4";

/** Makes a row draggable by a grip, so its text boxes still work normally. */
function useDragHandle(id: string, data: DragData) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id,
    data,
  });

  const handle = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      {...attributes}
      {...listeners}
      aria-label={`Move ${data.label}`}
      title="Drag to reorder"
      className="grid h-8 w-5 sm:h-9 sm:w-6 shrink-0 cursor-default touch-none place-items-center rounded text-muted-foreground/60 transition hover:text-ink"
    >
      <GripVertical className="size-4" />
    </button>
  );

  return { setNodeRef, handle, isDragging };
}

/** A gap between rows, shown as a line while something is about to drop there. */
function DropSlot({ kind, index, className }: SlotData & { className: string }) {
  const { setNodeRef, isOver } = useDroppable({
    id: `${kind}-slot-${index}`,
    data: { kind, index } satisfies SlotData,
  });

  return (
    <div ref={setNodeRef} className={cn("pointer-events-none z-10", className)}>
      {isOver && <div className="h-0.5 -translate-y-1/2 rounded-full bg-accent" />}
    </div>
  );
}
