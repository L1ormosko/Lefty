"use client";

import { useState, useTransition, type ReactNode } from "react";
import { buttonClass } from "@/components/ui";
import type { ExportResultState } from "../actions";

export interface ExportButtonProps {
  label: string;
  busyLabel: string;
  doneLabel: string;
  /** Server action that returns the CSV (or a translated refusal). */
  action: (formData: FormData) => Promise<ExportResultState>;
  /** Hidden inputs describing the report (rendered on the server). */
  children: ReactNode;
}

/**
 * Exports the report on screen: the server action runs the export (permissions, cap and the export log are the service's) and
 * returns the CSV text, which the browser saves as a file. The result is announced next to the button.
 */
export function ExportButton({ label, busyLabel, doneLabel, action, children }: ExportButtonProps) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  return (
    <form
      className="inline-flex flex-wrap items-center gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setMessage(null);
        startTransition(async () => {
          const result = await action(data);
          if (!result.ok) {
            setMessage({ tone: "error", text: result.error });
            return;
          }
          const url = URL.createObjectURL(new Blob([result.content], { type: result.contentType }));
          const link = document.createElement("a");
          link.href = url;
          link.download = result.fileName;
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          setMessage({ tone: "ok", text: doneLabel });
        });
      }}
    >
      {children}
      <button type="submit" className={buttonClass("secondary")} disabled={pending}>
        {pending ? busyLabel : label}
      </button>
      <span role="status" className={message?.tone === "error" ? "text-sm text-danger" : "text-sm text-success"}>
        {message?.text}
      </span>
    </form>
  );
}
