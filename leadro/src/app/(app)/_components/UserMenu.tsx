import { Avatar, ChevronDownIcon, LogOutIcon, Menu, MenuItem, ShieldIcon, UserProfileCard, UsersIcon, buttonClass, cx } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import type { OwnAccountSummary } from "@/server/users";
import { logoutAction } from "../../_actions/session";

/**
 * Account menu: who you are, your sessions, security settings, sign out. A native `<details>`
 * (the shared `Menu`) keeps it keyboard accessible without any client script.
 */
export function UserMenu({ identity, t }: { identity: OwnAccountSummary; t: TranslateFn }) {
  return (
    <Menu
      triggerLabel={t("SHELL.USER_MENU")}
      triggerClassName={cx(buttonClass("ghost", "md"), "!px-1.5 sm:!pe-2.5")}
      trigger={
        <>
          <Avatar name={identity.displayName} size="sm" />
          <span className="hidden max-w-40 truncate text-sm font-medium text-ink sm:inline">{identity.displayName}</span>
          <ChevronDownIcon className="hidden text-ink-subtle sm:inline" />
        </>
      }
      panelClassName="w-72"
    >
      <p className="px-3 pt-1 text-xs text-ink-muted">{t("SHELL.SIGNED_IN_AS")}</p>
      <UserProfileCard name={identity.displayName} email={identity.email} subtitle={identity.tenantName} />
      <div className="my-1 border-t border-line" />
      <nav aria-label={t("SHELL.USER_MENU")}>
        <MenuItem href="/account/sessions" icon={<UsersIcon />}>
          {t("ACCOUNT.SESSIONS_TITLE")}
        </MenuItem>
        <MenuItem href="/account/security" icon={<ShieldIcon />}>
          {t("ACCOUNT.SECURITY_TITLE")}
        </MenuItem>
      </nav>
      <div className="my-1 border-t border-line" />
      <form action={logoutAction}>
        <MenuItem type="submit" icon={<LogOutIcon className="rtl:-scale-x-100" />}>
          {t("AUTH.SIGN_OUT")}
        </MenuItem>
      </form>
    </Menu>
  );
}
