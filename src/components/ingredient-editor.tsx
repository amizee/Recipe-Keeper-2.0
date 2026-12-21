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
import { BetweenHorizontalStart, GripVertical, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { cn } from "@/lib/utils";

/** What is being dragged: one ingredient, or a heading along with its ingredients. */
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
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor),
  );

  const replaceRow = (row: IngredientRow) =>
    onUpdate((current) => current.map((existing) => (existing.id === row.id ? row : existing)));

  /** Adds a row before the one at `index`. */
  const insertRow = (index: number, row: IngredientRow) =>
    onUpdate((current) => [...current.slice(0, index), row, ...current.slice(index)]);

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
        onChange={replaceRow}
        onAddHeading={() => insertRow(index, createEmptyHeading())}
        onRemove={() => removeRow(row.id)}
      />
    ));

  const groups = groupIngredientRows(rows);

  return (
    <div className="rounded-2xl bg-card ring-1 ring-line p-5 lg:p-7">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 className="font-display text-2xl">Ingredients</h2>
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="max-sm:px-2.5"
            onClick={() => insertRow(rows.length, createEmptyHeading())}
          >
            <Plus /> Add heading
          </Button>
          <Button
            variant="outline"
            className="max-sm:px-2.5"
            onClick={() => insertRow(rows.length, createEmptyIngredient())}
          >
            <Plus /> Add ingredient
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
        <div className="relative space-y-4">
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
                onChange={replaceRow}
                onRemove={removeRow}
                onAddIngredient={() => insertRow(group.end, createEmptyIngredient())}
              >
                {renderItems(group)}
              </IngredientSection>
            ) : (
              <div key="no-heading" className="relative space-y-3">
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
  onChange,
  onAddHeading,
  onRemove,
}: {
  row: IngredientItemRow;
  index: number;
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

  return (
    <div className="relative">
      <DropSlot kind="ingredient" index={index} className="absolute inset-x-0 -top-1.5" />
      <div ref={setNodeRef} className={cn("flex items-center gap-1", isDragging && "opacity-40")}>
        {handle}
        <div className="grid flex-1 grid-cols-12 gap-2 items-center">
          <Input
            className="col-span-12 sm:col-span-5"
            placeholder="Name"
            value={row.name}
            onChange={(event) => onChange({ ...row, name: event.target.value })}
          />
          <Input
            className="col-span-3 sm:col-span-2"
            placeholder="Qty"
            inputMode="decimal"
            value={row.qty}
            onChange={(event) => onChange({ ...row, qty: event.target.value })}
          />
          <Input
            className="col-span-5 sm:col-span-3"
            placeholder="Unit"
            value={row.unit}
            onChange={(event) => onChange({ ...row, unit: event.target.value })}
          />
          <div className="col-span-4 sm:col-span-2 flex justify-end">
            <Button
              variant="ghost"
              size="icon"
              className="max-sm:w-8"
              aria-label="Add heading above"
              title="Add heading above"
              onClick={onAddHeading}
            >
              <BetweenHorizontalStart className="text-muted-foreground" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="max-sm:w-8"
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

/** A heading and the ingredients under it, as one box. */
function IngredientSection({
  heading,
  group,
  onChange,
  onRemove,
  onAddIngredient,
  children,
}: {
  heading: HeadingRow;
  group: IngredientGroup;
  onChange: (row: IngredientRow) => void;
  onRemove: (id: string) => void;
  onAddIngredient: () => void;
  children: ReactNode;
}) {
  const { setNodeRef, handle, isDragging } = useDragHandle(heading.id, {
    kind: "heading",
    start: group.start,
    end: group.end,
    label: heading.text.trim() || "New heading",
  });

  return (
    <div className="relative">
      <DropSlot kind="heading" index={group.start} className="absolute inset-x-0 -top-2" />
      <div
        className={cn("rounded-lg border border-line overflow-hidden", isDragging && "opacity-40")}
      >
        <div
          ref={setNodeRef}
          className="flex items-center gap-1 bg-muted pl-2 pr-1 sm:pr-3 py-0.5 border-b border-transparent focus-within:border-accent"
        >
          {handle}
          <Input
            className="border-0 px-0 font-semibold shadow-none focus-visible:ring-0 placeholder:font-normal"
            placeholder="Heading, e.g. For The Topping"
            aria-label="Ingredient heading"
            value={heading.text}
            onChange={(event) => onChange({ ...heading, text: event.target.value })}
          />
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0"
            aria-label="Remove heading"
            title="Remove heading"
            onClick={() => onRemove(heading.id)}
          >
            <Trash2 className="text-muted-foreground" />
          </Button>
        </div>
        <div className="p-3 pl-2 space-y-3">
          {children}
          <div className="relative">
            <DropSlot kind="ingredient" index={group.end} className="absolute inset-x-0 -top-1.5" />
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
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
      className="grid h-9 w-6 shrink-0 cursor-default touch-none place-items-center rounded text-muted-foreground/60 transition hover:text-ink"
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
