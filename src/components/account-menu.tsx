import { CircleUserRound, LogOut, Moon, Sun } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";

/**
 * Account icon with the signed-in email and a sign-out option. With
 * `themeToggle`, the menu also switches between light and dark mode
 * (used on mobile, where there's no room for a separate button).
 */
export function AccountMenu({
  className,
  themeToggle = false,
}: {
  className: string;
  themeToggle?: boolean;
}) {
  const { user, signOut } = useAuth();
  const { theme, toggle } = useTheme();
  if (!user) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={className} aria-label="Account">
        <CircleUserRound className="size-4.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="bg-card text-card-foreground">
        <DropdownMenuLabel className="max-w-60 truncate font-normal text-muted-foreground">
          {user.email}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {themeToggle && (
          <DropdownMenuItem onSelect={toggle}>
            {theme === "dark" ? (
              <>
                <Sun /> Light mode
              </>
            ) : (
              <>
                <Moon /> Dark mode
              </>
            )}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
