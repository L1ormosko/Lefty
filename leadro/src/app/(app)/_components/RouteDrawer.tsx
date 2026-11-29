"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Drawer } from "@/components/ui";

export interface RouteDrawerProps {
  title: string;
  subtitle?: ReactNode;
  closeLabel: string;
  /** Where closing goes: the same page without the `?job=` parameter (filters kept). */
  closeHref: string;
  footer?: ReactNode;
  children: ReactNode;
}

/**
 * A drawer whose open state lives in the URL (`?job=<id>`): the server renders its content, a link opens it, and
 * closing (button, Escape, backdrop) navigates back to the list URL. Links stay shareable and the back button works.
 */
export function RouteDrawer({ title, subtitle, closeLabel, closeHref, footer, children }: RouteDrawerProps) {
  const router = useRouter();
  // The drawer renders into a portal on document.body, which does not exist on the server: mount after hydration.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return (
    <Drawer open title={title} subtitle={subtitle} closeLabel={closeLabel} width="wide" footer={footer} onClose={() => router.push(closeHref, { scroll: false })}>
      {children}
    </Drawer>
  );
}
