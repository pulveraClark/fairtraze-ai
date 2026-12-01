import { ADMIN_PAGE_SIZES, isAdminPageSize } from "../lib/adminPageSize";
import type { AdminPageSize } from "../lib/adminPageSize";

interface Props {
  page:         number;
  totalPages:   number;
  total:        number;
  pageSize:     number;
  onPage:       (p: number) => void;
  onPageSize:   (n: AdminPageSize) => void;
  label?:       string;
}

/** Page numbers to show: first, last, and the neighbours of the current page, with "…" for gaps. */
export function pageNumbers(page: number, totalPages: number): Array<number | "gap"> {
  const keep = new Set<number>([1, totalPages, page - 1, page, page + 1]);
  const nums = [...keep].filter((n) => n >= 1 && n <= totalPages).sort((a, b) => a - b);
  const out: Array<number | "gap"> = [];
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1]! > 1) out.push("gap");
    out.push(n);
  });
  return out;
}

const BTN = "min-h-8 rounded-lg border px-2.5 text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600";
const BTN_ON = `${BTN} border-slate-300 bg-white text-slate-800 hover:bg-slate-50`;
const BTN_OFF = `${BTN} border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed`;

/** Footer of the admin user list: "1-5 of 17 users", rows per page, Prev / numbers / Next. Always shown (even with one page). */
export function AdminPagination({ page, totalPages, total, pageSize, onPage, onPageSize, label = "users" }: Props) {
  const start = total === 0 ? 0 : Math.min((page - 1) * pageSize + 1, total);
  const end   = Math.min(page * pageSize, total);
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-slate-100 px-4 py-2 sm:px-6">
      <p className="text-xs text-slate-700" aria-live="polite">{start}-{end} of {total} {label}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
          Rows per page
          <select
            value={pageSize}
            onChange={(e) => { const n = Number(e.target.value); if (isAdminPageSize(n)) onPageSize(n); }}
            className="min-h-8 cursor-pointer rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            {ADMIN_PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => onPage(page - 1)} disabled={page <= 1} className={page <= 1 ? BTN_OFF : BTN_ON}>
            Prev
          </button>
          {pageNumbers(page, totalPages).map((n, i) =>
            n === "gap" ? (
              <span key={`gap-${i}`} aria-hidden="true" className="px-1 text-xs text-slate-600">…</span>
            ) : (
              <button
                key={n}
                type="button"
                onClick={() => onPage(n)}
                aria-current={n === page ? "page" : undefined}
                aria-label={`Page ${n}`}
                className={n === page
                  ? `${BTN} border-indigo-600 bg-indigo-600 text-white`
                  : BTN_ON}
              >
                {n}
              </button>
            ),
          )}
          <button type="button" onClick={() => onPage(page + 1)} disabled={page >= totalPages} className={page >= totalPages ? BTN_OFF : BTN_ON}>
            Next
          </button>
        </div>
      </div>
    </nav>
  );
}
