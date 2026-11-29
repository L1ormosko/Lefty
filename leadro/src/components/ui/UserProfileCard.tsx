import type { ReactNode } from "react";
import { Avatar } from "./Avatar";

export interface UserProfileCardProps {
  name: string;
  /** Already-translated role/title line. */
  subtitle?: string;
  email?: string;
  /** Optional trailing content, e.g. a StatusBadge or buttons. */
  children?: ReactNode;
}

/** Compact identity card: initials avatar, name, role line, email. */
export function UserProfileCard({ name, subtitle, email, children }: UserProfileCardProps) {
  return (
    <div className="flex items-center gap-3 rounded-lg p-3">
      <Avatar name={name} size="lg" />
      <div className="min-w-0 flex-1 text-start">
        <p className="truncate text-sm font-semibold text-ink">{name}</p>
        {subtitle ? <p className="truncate text-xs text-ink-muted">{subtitle}</p> : null}
        {email ? <p className="truncate text-xs text-ink-muted">{email}</p> : null}
      </div>
      {children ? <div className="shrink-0">{children}</div> : null}
    </div>
  );
}
