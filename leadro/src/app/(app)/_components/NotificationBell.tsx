import { BellIcon, Menu, buttonClass, cx } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import type { Actor } from "@/server/core";
import { countOwnUnread, listOwnNotifications, renderNotification, type NotificationView } from "@/server/notifications";
import { formatRelativeTime } from "../../_lib/format";

/** Where a notification links to. Only targets with a screen today get a link; opening it re-checks access. */
function hrefOf(notification: NotificationView): string | undefined {
  if (notification.targetType === "job" && notification.targetId) return `/jobs?job=${encodeURIComponent(notification.targetId)}`;
  return undefined;
}

async function loadInbox(actor: Actor): Promise<{ unread: number; latest: NotificationView[] } | null> {
  try {
    const [{ unread }, page] = await Promise.all([countOwnUnread(actor), listOwnNotifications(actor, { limit: 6, unread: false })]);
    return { unread, latest: page.data };
  } catch {
    // A missing `notifications.view` grant must not break every page: the bell then says it is unavailable.
    return null;
  }
}

/**
 * The notification centre in the top bar: unread count on the bell, the latest six in a panel.
 * Text is rendered here, in the viewer's language, from each row's template key (rows hold no text).
 */
export async function NotificationBell({ actor, t, locale, timeZone }: { actor: Actor; t: TranslateFn; locale: string; timeZone: string }) {
  const inbox = await loadInbox(actor);
  const unread = inbox?.unread ?? 0;
  return (
    <Menu
      triggerLabel={unread > 0 ? `${t("SHELL.NOTIFICATIONS")}, ${t("SHELL.UNREAD_COUNT", { count: unread })}` : t("SHELL.NOTIFICATIONS")}
      triggerClassName={cx(buttonClass("onDark", "md"), "relative w-10 !px-0 focus-visible:ring-offset-deep")}
      trigger={
        <>
          <BellIcon width={18} height={18} />
          {unread > 0 ? (
            <span aria-hidden="true" className="absolute -end-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-coral-ink px-1 text-[10px] font-semibold text-white ring-2 ring-deep">
              <bdi>{unread > 9 ? "9+" : unread}</bdi>
            </span>
          ) : null}
        </>
      }
      panelClassName="w-80"
    >
      <div className="flex items-center justify-between px-3 py-2">
        <p className="text-sm font-semibold text-ink">{t("SHELL.NOTIFICATIONS")}</p>
        {unread > 0 ? <p className="text-xs text-ink-muted">{t("SHELL.UNREAD_COUNT", { count: unread })}</p> : null}
      </div>
      {!inbox ? (
        <p className="px-3 pb-3 text-sm text-ink-muted">{t("SHELL.NOTIFICATIONS_UNAVAILABLE")}</p>
      ) : inbox.latest.length === 0 ? (
        <p className="px-3 pb-3 text-sm text-ink-muted">{t("SHELL.NOTIFICATIONS_EMPTY")}</p>
      ) : (
        <ul className="max-h-96 overflow-y-auto">
          {inbox.latest.map((notification) => {
            const text = renderNotification(t, notification);
            const href = hrefOf(notification);
            const body = (
              <>
                <span className="flex items-start gap-2">
                  {notification.readAt ? null : <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-coral" />}
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-ink">{text.title}</span>
                    <span className="mt-0.5 block text-xs text-ink-muted">{text.body}</span>
                    <span className="mt-1 block text-xs text-ink-subtle">{formatRelativeTime(notification.createdAt, locale, timeZone)}</span>
                  </span>
                </span>
              </>
            );
            return (
              <li key={notification.id}>
                {href ? (
                  <a href={href} className="block rounded-lg px-3 py-2 hover:bg-surface-sunken">
                    {body}
                  </a>
                ) : (
                  <div className="px-3 py-2">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Menu>
  );
}
