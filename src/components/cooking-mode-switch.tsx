import { Switch } from "@/components/ui/switch";
import { useWakeLock } from "@/hooks/use-wake-lock";

/** Cooking mode switch: while it's on, the phone's screen stays awake. */
export function CookingModeSwitch({ className = "" }: { className?: string }) {
  const { enabled, error, toggle } = useWakeLock();

  return (
    <div className={className}>
      {/* The whole row is the label, so tapping anywhere on it flips the switch. */}
      <label className="flex items-center justify-between gap-4 py-1 cursor-pointer">
        <span>
          <span className="block text-sm font-medium">Cooking mode</span>
          <span className="block mt-0.5 text-xs text-muted-foreground">Keeps your screen on</span>
        </span>
        <Switch
          checked={enabled}
          onCheckedChange={toggle}
          aria-label="Cooking mode, keeps your screen on"
          className="data-[state=checked]:bg-accent data-[state=unchecked]:bg-ink/20"
        />
      </label>
      {error && (
        <p role="alert" className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
