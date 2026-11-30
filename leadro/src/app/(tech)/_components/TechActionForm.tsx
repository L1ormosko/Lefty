"use client";

import { useActionState, useRef, type ReactNode } from "react";
import { buttonClass, cx, type ButtonSize, type ButtonVariant } from "@/components/ui";
import { FormAlert } from "../../_components/FormAlert";
import { INITIAL_FORM_STATE, type FormState } from "../../_lib/form-state";

export type TechAction = (previous: FormState, formData: FormData) => Promise<FormState>;

export interface TechActionFormProps {
  action: TechAction;
  /** Ask the browser for the device position first (shift start/end, arrival). */
  withLocation?: boolean;
  /** Hidden values (job id ...). */
  hidden?: Record<string, string>;
  /** Fields shown above the button (outcome choice, note text). */
  children?: ReactNode;
  /** Text of the (large, full-width) submit button. */
  submitLabel: string;
  /** Shown on the button while the action runs. */
  pendingLabel: string;
  submitIcon?: ReactNode;
  /** Default `primary`: the yellow step button. */
  variant?: ButtonVariant;
  /** Default `lg` (56 px, a thumb-sized target). */
  size?: ButtonSize;
  /** Default true: the button spans the width of the screen. */
  fullWidth?: boolean;
  buttonClassName?: string;
  className?: string;
}

/** How long to wait for a position before sending "no position" with its reason (a technician must never be stuck). */
const POSITION_TIMEOUT_MS = 8000;

/**
 * A field-app form bound to a server action, with an inline result (errors as an alert, success as a status) and, when
 * asked, the device position: `latitude`/`longitude`/`accuracy`/`deviceTime`, or `exception` = PERMISSION_DENIED /
 * GPS_DISABLED / POOR_SIGNAL when the browser cannot give one. The server decides what that means.
 */
export function TechActionForm({ action, withLocation, hidden, children, submitLabel, pendingLabel, submitIcon, variant = "primary", size = "lg", fullWidth = true, buttonClassName, className }: TechActionFormProps) {
  const [state, formAction, isPending] = useActionState(action, INITIAL_FORM_STATE);
  const formRef = useRef<HTMLFormElement>(null);
  const located = useRef(false);

  function setField(name: string, value: string) {
    const input = formRef.current?.elements.namedItem(name);
    if (input instanceof HTMLInputElement) input.value = value;
  }

  return (
    <form
      ref={formRef}
      action={formAction}
      className={className}
      onSubmit={(event) => {
        if (!withLocation || located.current || typeof navigator === "undefined" || !navigator.geolocation) return;
        event.preventDefault();
        const submitAgain = () => {
          located.current = true;
          formRef.current?.requestSubmit();
          located.current = false;
        };
        navigator.geolocation.getCurrentPosition(
          (position) => {
            setField("latitude", String(position.coords.latitude));
            setField("longitude", String(position.coords.longitude));
            setField("accuracy", String(Math.round(position.coords.accuracy)));
            setField("deviceTime", new Date(position.timestamp).toISOString());
            submitAgain();
          },
          (error) => {
            setField("exception", error.code === error.PERMISSION_DENIED ? "PERMISSION_DENIED" : error.code === error.TIMEOUT ? "POOR_SIGNAL" : "GPS_DISABLED");
            submitAgain();
          },
          { enableHighAccuracy: true, timeout: POSITION_TIMEOUT_MS, maximumAge: 60_000 },
        );
      }}
    >
      {Object.entries(hidden ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {withLocation ? (
        <>
          <input type="hidden" name="latitude" />
          <input type="hidden" name="longitude" />
          <input type="hidden" name="accuracy" />
          <input type="hidden" name="deviceTime" />
          <input type="hidden" name="exception" />
        </>
      ) : null}
      {children}
      {state.error ? (
        <div className="mb-3">
          <FormAlert tone="danger">{state.error}</FormAlert>
        </div>
      ) : null}
      {state.success ? (
        <div className="mb-3">
          <FormAlert tone="success">{state.success}</FormAlert>
        </div>
      ) : null}
      <button type="submit" disabled={isPending} className={cx(buttonClass(variant, size), fullWidth && "w-full", buttonClassName)}>
        {submitIcon}
        {isPending ? pendingLabel : submitLabel}
      </button>
    </form>
  );
}
