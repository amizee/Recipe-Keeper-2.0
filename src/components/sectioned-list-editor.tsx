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
  groupRows,
  isHeading,
  moveRows,
  type HeadingRow,
  type ItemRow,
  type RowGroup,
} from "@/lib/recipe-import";
import { ADD_BUTTON_PRESS, ADDED_ROW, useJustAdded, useRevealWhenAdded } from "@/lib/added-row";
import { cn } from "@/lib/utils";

/** Headings are called "sections" on screen. */
type RowKind = "item" | "heading";
/** What is being dragged: one item, or a heading along with its items. */
type DragData = { kind: RowKind; start: number; end: number; label: string };
/** A gap that something can be dropped into, before the row at `index`. */
type SlotData = { kind: RowKind; index: number };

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

/** What an item needs to lay itself out: its place in the list and its controls. */
export type ItemParts<Item> = {
  /** Counts items only, from 1, across all sections. */
  number: number;
  handle: ReactNode;
  actions: ReactNode;
  onChange: (row: Item) => void;
};

/**
 * An editable list with section headings and drag-to-reorder: the ingredients
 * or the steps, on the import and edit pages.
 */
export function SectionedListEditor<Item extends ItemRow>({
  title,
  itemName,
  sectionPlaceholder,
  rows,
  onUpdate,
  createItem,
  getLabel,
  renderItem,
}: {
  title: string;
  /** What one item is called, in lower case: "ingredient" or "step". */
  itemName: string;
  sectionPlaceholder: string;
  rows: (Item | HeadingRow)[];
  onUpdate: (update: (rows: (Item | HeadingRow)[]) => (Item | HeadingRow)[]) => void;
  createItem: () => Item;
  /** The item's own text, shown while it's dragged. May be empty. */
  getLabel: (row: Item) => string;
  renderItem: (row: Item, parts: ItemParts<Item>) => ReactNode;
}) {
  const [dragging, setDragging] = useState<DragData | null>(null);
  // The row just added, so it can be highlighted, scrolled to and focused.
  const [justAdded, markAdded] = useJustAdded<string>();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor),
  );

  const replaceRow = (row: Item | HeadingRow) =>
    onUpdate((current) => current.map((existing) => (existing.id === row.id ? row : existing)));

  /** Adds a row before the one at `index`. */
  const insertRow = (index: number, row: Item | HeadingRow) => {
    markAdded(row.id);
    onUpdate((current) => [...current.slice(0, index), row, ...current.slice(index)]);
  };

  /** Removes a row, always leaving at least one item to fill in. */
  const removeRow = (id: string) =>
    onUpdate((current) => {
      const next = current.filter((row) => row.id !== id);
      return next.some((row) => !isHeading(row)) ? next : [...next, createItem()];
    });

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    if (!over) return;
    const { start, end } = dragData(active);
    const { index } = over.data.current as SlotData;
    onUpdate((current) => moveRows(current, start, end, index));
  };

  const itemNumbers = new Map(
    rows.filter((row) => !isHeading(row)).map((row, index) => [row.id, index + 1]),
  );

  const renderItems = (group: RowGroup<Item>) =>
    group.items.map(({ row, index }) => (
      <DraggableItem
        key={row.id}
        id={row.id}
        index={index}
        itemName={itemName}
        label={getLabel(row).trim() || `New ${itemName}`}
        isNew={row.id === justAdded}
        onAddHeading={() => insertRow(index, createEmptyHeading())}
        onRemove={() => removeRow(row.id)}
      >
        {(controls) =>
          renderItem(row, {
            ...controls,
            number: itemNumbers.get(row.id) ?? 0,
            onChange: replaceRow,
          })
        }
      </DraggableItem>
    ));

  const groups = groupRows(rows);

  return (
    <div className={EDITOR_CARD}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 md:mb-4">
        <h2 className="font-display text-xl md:text-2xl">{title}</h2>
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
            onClick={() => insertRow(rows.length, createItem())}
          >
            <Plus /> <span className="capitalize">{itemName}</span>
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
          {/* Lets an item be dropped above the first heading. */}
          {groups[0]?.heading && (
            <DropSlot kind="item" index={0} className="absolute inset-x-0 -top-2" />
          )}
          {groups.map((group) =>
            group.heading ? (
              <ListSection
                key={group.heading.id}
                heading={group.heading}
                start={group.start}
                end={group.end}
                itemName={itemName}
                placeholder={sectionPlaceholder}
                isNew={group.heading.id === justAdded}
                onChange={replaceRow}
                onRemove={removeRow}
                onAddItem={() => insertRow(group.end, createItem())}
              >
                {renderItems(group)}
              </ListSection>
            ) : (
              <div key="no-heading" className="relative space-y-1.5 sm:space-y-3">
                {renderItems(group)}
                <DropSlot
                  kind="item"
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

function DraggableItem({
  id,
  index,
  itemName,
  label,
  isNew,
  onAddHeading,
  onRemove,
  children,
}: {
  id: string;
  index: number;
  itemName: string;
  label: string;
  isNew: boolean;
  onAddHeading: () => void;
  onRemove: () => void;
  children: (controls: { handle: ReactNode; actions: ReactNode }) => ReactNode;
}) {
  const { setNodeRef, handle, isDragging } = useDragHandle(id, {
    kind: "item",
    start: index,
    end: index + 1,
    label,
  });
  const revealRef = useRevealWhenAdded<HTMLDivElement>(isNew);

  // Phones: a ⋯ menu. Wider: both buttons shown.
  const actions = (
    <>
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
        aria-label={`Remove ${itemName}`}
        title={`Remove ${itemName}`}
        onClick={onRemove}
      >
        <Trash2 className="text-muted-foreground" />
      </Button>
    </>
  );

  return (
    <div ref={revealRef} className={cn("relative rounded-md", isNew && ADDED_ROW)}>
      <DropSlot kind="item" index={index} className="absolute inset-x-0 -top-1.5" />
      <div ref={setNodeRef} className={cn(isDragging && "opacity-40")}>
        {children({ handle, actions })}
      </div>
    </div>
  );
}

/** A section heading and the items under it, as one box. */
function ListSection({
  heading,
  start,
  end,
  itemName,
  placeholder,
  isNew,
  onChange,
  onRemove,
  onAddItem,
  children,
}: {
  heading: HeadingRow;
  start: number;
  end: number;
  itemName: string;
  placeholder: string;
  isNew: boolean;
  onChange: (row: HeadingRow) => void;
  onRemove: (id: string) => void;
  onAddItem: () => void;
  children: ReactNode;
}) {
  const { setNodeRef, handle, isDragging } = useDragHandle(heading.id, {
    kind: "heading",
    start,
    end,
    label: heading.text.trim() || "New section",
  });
  const revealRef = useRevealWhenAdded<HTMLDivElement>(isNew);

  return (
    <div className="relative">
      <DropSlot kind="heading" index={start} className="absolute inset-x-0 -top-2" />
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
            placeholder={placeholder}
            aria-label={`Section of ${itemName}s`}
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
            <DropSlot kind="item" index={end} className="absolute inset-x-0 -top-1.5" />
            <Button
              variant="ghost"
              size="sm"
              className={cn("text-muted-foreground max-sm:h-7", ADD_BUTTON_PRESS)}
              onClick={onAddItem}
            >
              <Plus /> Add {itemName}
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
