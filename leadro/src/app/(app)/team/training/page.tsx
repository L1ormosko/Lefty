import Link from "next/link";
import { PageHeader, Pill, TextInput, buttonClass } from "@/components/ui";
import { can } from "@/server/authz";
import { listCourses } from "@/server/training";
import { formatCount } from "../../../_lib/format";
import { requireFullSession } from "../../../_lib/page-context";
import { ListTable } from "../../_components/ListTable";
import { ActionDialog } from "../../admin/_components/ActionDialog";
import { AdminField } from "../../admin/_components/AdminField";
import { AccessDenied } from "../../admin/_components/AdminPage";
import { loadForPage } from "../../admin/_lib/page-guard";
import { createCourseAction } from "../actions";

/**
 * The training catalog (spec 5.8, HR): every course with its category and how long a completion stays valid; HR adds courses
 * (`createCourse`, `training.manage` over the tenant). Assigning a course happens on the employee's Training tab.
 */
export default async function TrainingCatalogPage() {
  const { actor, t, locale } = await requireFullSession();
  const loaded = await loadForPage(() => listCourses(actor, { limit: 100, includeArchived: true }));
  if (loaded.denied) return <AccessDenied t={t} />;
  const mayManage = await can(actor, "training.manage", {});
  const addCourse = mayManage.allowed ? (
    <ActionDialog triggerLabel={t("PEOPLE.ADD_COURSE")} triggerVariant="primary" title={t("PEOPLE.ADD_COURSE")} submitLabel={t("COMMON.CREATE")} cancelLabel={t("COMMON.CANCEL")} closeLabel={t("COMMON.CLOSE")} action={createCourseAction}>
      <AdminField label={t("PEOPLE.COURSE_NAME")} htmlFor="course-name" required>
        <TextInput id="course-name" name="name" required maxLength={200} />
      </AdminField>
      <AdminField label={t("PEOPLE.COURSE_CODE")} htmlFor="course-code" hint={t("PEOPLE.COURSE_CODE_HINT")} required>
        <TextInput id="course-code" name="code" required dir="ltr" maxLength={63} pattern="[a-z0-9][a-z0-9_.\-]*" />
      </AdminField>
      <AdminField label={t("PEOPLE.CATEGORY")} htmlFor="course-category">
        <TextInput id="course-category" name="category" maxLength={100} />
      </AdminField>
      <AdminField label={t("PEOPLE.VALIDITY_DAYS")} htmlFor="course-validity" hint={t("PEOPLE.VALIDITY_HINT")}>
        <TextInput id="course-validity" name="validityDays" type="number" min={1} max={36500} dir="ltr" />
      </AdminField>
      <AdminField label={t("PEOPLE.DESCRIPTION")} htmlFor="course-description">
        <TextInput id="course-description" name="description" maxLength={4000} />
      </AdminField>
    </ActionDialog>
  ) : undefined;

  return (
    <div className="mx-auto max-w-[86rem] space-y-5">
      <Link href="/team" className={buttonClass("ghost", "sm")}>{t("PEOPLE.BACK_TO_TEAM")}</Link>
      <PageHeader title={t("PEOPLE.TRAINING_CATALOG")} description={t("PEOPLE.CATALOG_INTRO")} actions={addCourse} />
      <ListTable
        caption={t("PEOPLE.TRAINING_CATALOG")}
        rows={loaded.data.data}
        rowKey={(course) => course.id}
        emptyTitle={t("PEOPLE.CATALOG_EMPTY_TITLE")}
        emptyDescription={t("PEOPLE.CATALOG_EMPTY_DESCRIPTION")}
        emptyAction={addCourse}
        columns={[
          {
            key: "name",
            header: t("PEOPLE.COURSE"),
            cell: (course) => (
              <span className="block max-w-lg">
                <span dir="auto" className="block font-medium text-ink">{course.name}</span>
                {course.description ? <span dir="auto" className="block text-xs text-ink-muted">{course.description}</span> : null}
              </span>
            ),
          },
          { key: "category", header: t("PEOPLE.CATEGORY"), cell: (course) => <span className="text-ink-muted"><bdi>{course.category ?? "—"}</bdi></span> },
          { key: "validity", header: t("PEOPLE.VALIDITY"), cell: (course) => <span className="text-ink">{course.validityDays ? t("PEOPLE.VALID_FOR_DAYS", { days: formatCount(course.validityDays, locale) }) : t("TRAINING.RECORD.NO_EXPIRY")}</span> },
          { key: "state", header: t("FINANCE_UI.COL_STATUS"), cell: (course) => <Pill tone={course.active ? "done" : "idle"}>{t(course.active ? "TRAINING.COURSE.ACTIVE" : "TRAINING.COURSE.ARCHIVED")}</Pill> },
        ]}
      />
    </div>
  );
}
