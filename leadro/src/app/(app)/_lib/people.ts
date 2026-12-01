import type { Actor } from "@/server/core";
import { loadAccountSummary } from "../../_lib/account-queries";
import { loadPeopleNames } from "../../_lib/job-rows";

/**
 * Employee names the viewer may see (`listEmployees`), plus the viewer's OWN name: a person always knows who they are,
 * even when their role cannot list colleagues (Lead Operations' employee grant names a record set no service resolves
 * yet), so "Priya Shah" appears on her own calls and cases instead of "a team member".
 */
export async function loadPeopleWithViewer(actor: Actor): Promise<{ byEmployee: Map<string, string>; byUser: Map<string, string> }> {
  const [people, own] = await Promise.all([loadPeopleNames(actor), loadAccountSummary(actor)]);
  if (actor.employeeId) {
    if (!people.byEmployee.has(actor.employeeId)) people.byEmployee.set(actor.employeeId, own.displayName);
    if (!people.byUser.has(actor.userId)) people.byUser.set(actor.userId, own.displayName);
  }
  return people;
}
