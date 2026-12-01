import type { ReactNode } from "react";
import { EmptyState, cx } from "@/components/ui";

export interface ListColumn<Row> {
  key: string;
  /** Already-translated header; `srOnly` hides it visually (an actions column). */
  header: string;
  cell: (row: Row) => ReactNode;
  srOnly?: boolean;
  /** Numbers line up at the end of the cell. */
  numeric?: boolean;
  className?: string;
  /** Leaves the column out (e.g. nothing in it is visible to the viewer). */
  hidden?: boolean;
}

export interface ListTableProps<Row> {
  caption: string;
  columns: ListColumn<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  emptyTitle: string;
  emptyDescription: string;
  emptyAction?: ReactNode;
  /** Rows that deserve attention get a coral bar at the start. */
  isHot?: (row: Row) => boolean;
}

/**
 * The workspace list in the pilot's look (the jobs list): a white panel, quiet small headers, hairline rows that tint on
 * hover, tabular numbers. Server-rendered; cells are plain content, so the table stays a table for screen readers.
 */
export function ListTable<Row>({ caption, columns: allColumns, rows, rowKey, emptyTitle, emptyDescription, emptyAction, isHot }: ListTableProps<Row>) {
  const columns = allColumns.filter((column) => !column.hidden);
  if (rows.length === 0) {
    return (
      <div className="rounded-panel border border-line bg-surface">
        <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
      </div>
    );
  }
  const header = "px-4 pb-2 pt-3 text-start text-xs font-medium text-ink-muted";
  return (
    <div className="overflow-x-auto rounded-panel border border-line bg-surface">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-line">
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" className={cx(header, column.numeric ? "text-end" : undefined, column.className)}>
                {column.srOnly ? <span className="sr-only">{column.header}</span> : column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className="border-t border-line/70 first:border-t-0 hover:bg-surface-subtle">
              {columns.map((column, index) => (
                <td
                  key={column.key}
                  className={cx(
                    "px-4 py-3 align-middle",
                    column.numeric ? "whitespace-nowrap text-end font-semibold tabular-nums text-ink" : undefined,
                    index === 0 && isHot?.(row) ? "border-s-[3px] border-s-coral" : undefined,
                    column.className,
                  )}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
