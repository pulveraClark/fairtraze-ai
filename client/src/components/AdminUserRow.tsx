import { Fragment } from "react";
import { OverflowMenu } from "./ui/OverflowMenu";
import type { OverflowMenuItem } from "./ui/OverflowMenu";
import { formatFullDate, formatShortDate } from "../lib/adminDate";

export interface AdminUserRecord {
  id:             number;
  name:           string;
  email:          string;
  systemRole:     "ADMIN" | "INSTRUCTOR" | "STUDENT";
  githubUsername: string | null;
  active:         boolean;
  lockedUntil:    string | null;
  createdAt:      string;
  lastLoginAt?:   string | null;
  deletedAt?:     string | null;
}

type Pending = "role" | "status" | "unlock" | undefined;

interface Props {
  u:            AdminUserRecord;
  stripe:       string;
  isSelf:       boolean;
  isPhone:      boolean;
  expanded:     boolean;
  pending:      Pending;
  selected:     boolean;
  canSelect:    boolean;
  selectTitle?: string;
  roleBadge:    Record<string, string>;
  onActivate:   () => void;
  onToggleSelect: () => void;
  onRole:       (role: string) => void;
  onSetActive:  (active: boolean) => void;
  onUnlock:     () => void;
  onDelete:     () => void;
  onOpenDetails: () => void;
}

const isLocked = (u: AdminUserRecord) => !!u.lockedUntil && new Date(u.lockedUntil).getTime() > Date.now();

function StatusPills({ u, pending }: { u: AdminUserRecord; pending: Pending }) {
  const former = !!u.deletedAt;
  return (
    <div className="flex items-center gap-1.5">
      {former ? (
        <span className="whitespace-nowrap rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-xs font-bold text-slate-600">Deleted account</span>
      ) : pending === "status" ? (
        <span className="whitespace-nowrap rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-xs font-bold text-slate-700">
          {u.active ? "Deactivating…" : "Activating…"}
        </span>
      ) : (
        <span className={`whitespace-nowrap rounded border px-1.5 py-0.5 text-xs font-bold ${
          u.active ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-100 text-slate-500"
        }`}>
          {u.active ? "Active" : "Inactive"}
        </span>
      )}
      {isLocked(u) && (
        <span
          className="whitespace-nowrap rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-xs font-bold text-amber-700"
          title="Too many failed login attempts — auto-unlocks after a cooldown, or unlock now in the menu"
        >
          Locked
        </span>
      )}
    </div>
  );
}

function RoleSelect({ u, pending, onRole }: { u: AdminUserRecord; pending: Pending; onRole: (r: string) => void }) {
  return (
    <select
      value={u.systemRole}
      onChange={(e) => onRole(e.target.value)}
      disabled={!!pending}
      aria-label={`Role for ${u.name}`}
      className="min-h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:opacity-60"
      title="Change role"
    >
      <option value="ADMIN">Admin</option>
      <option value="INSTRUCTOR">Instructor</option>
      <option value="STUDENT">Student</option>
    </select>
  );
}

/** One user: a compact ~44px line on desktop; on a phone the line expands to show the hidden columns. */
export function AdminUserRows(p: Props) {
  const { u, isSelf, isPhone, expanded, pending } = p;
  const former = !!u.deletedAt;
  const canAct = !isSelf && !former;
  const joinedFull = formatFullDate(u.createdAt);
  const lastFull = u.lastLoginAt ? formatFullDate(u.lastLoginAt) : "Never";

  const items: OverflowMenuItem[] = [
    {
      label: u.active ? "Deactivate" : "Activate",
      onSelect: () => p.onSetActive(!u.active),
    },
    ...(isLocked(u) ? [{ label: "Unlock", onSelect: p.onUnlock }] : []),
    { label: "Delete user…", tone: "danger" as const, onSelect: p.onDelete, separatorBefore: true },
  ];

  const detailsId = `user-details-${u.id}`;
  return (
    <Fragment>
      <tr
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("button, select, input, a, label, [role='menu']")) return;
          p.onActivate();
        }}
        className={`h-11 cursor-pointer text-sm transition-colors hover:bg-slate-100 ${p.stripe} ${former ? "text-slate-500" : !u.active ? "opacity-50" : ""}`}
      >
        <td className="w-9 py-1 pl-3 sm:w-10 sm:pl-5">
          <label className="ft-hit inline-flex items-center justify-center" title={p.selectTitle}>
            <input type="checkbox" aria-label={`Select ${u.name}`} disabled={!p.canSelect} checked={p.selected} onChange={p.onToggleSelect} />
          </label>
        </td>

        {/* Name + email stay together */}
        <td className="max-w-[6.5rem] px-2 py-1 sm:max-w-[16rem] sm:px-4 lg:max-w-[20rem]">
          <p className="flex items-baseline gap-1.5 leading-tight">
            <button
              type="button"
              data-open-details={u.id}
              onClick={p.onActivate}
              aria-expanded={isPhone ? expanded : undefined}
              aria-controls={isPhone && expanded ? detailsId : undefined}
              className="min-h-6 min-w-0 truncate rounded text-left font-semibold text-slate-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              {u.name}
            </button>
            {isSelf && <span className="shrink-0 text-xs font-semibold text-indigo-700">you</span>}
          </p>
          <p className="truncate text-xs leading-tight text-slate-600">{u.email}</p>
        </td>

        <td className="px-2 py-1 sm:px-4">
          <span className={`whitespace-nowrap rounded border px-1.5 py-0.5 text-xs font-bold uppercase tracking-normal sm:tracking-wide ${p.roleBadge[u.systemRole]}`}>
            {u.systemRole}
          </span>
        </td>

        <td className="hidden whitespace-nowrap px-4 py-1 sm:table-cell">
          {u.githubUsername ? <span className="font-mono text-xs text-slate-600">{u.githubUsername}</span> : <span className="text-xs text-slate-600">—</span>}
        </td>

        <td className="hidden px-4 py-1 sm:table-cell"><StatusPills u={u} pending={pending} /></td>

        <td className="hidden whitespace-nowrap px-4 py-1 md:table-cell">
          <span className="text-xs text-slate-600" title={joinedFull}>{formatShortDate(u.createdAt)}</span>
        </td>

        <td className="hidden whitespace-nowrap px-4 py-1 lg:table-cell">
          <span className="text-xs text-slate-600" title={lastFull}>{formatShortDate(u.lastLoginAt)}</span>
        </td>

        <td className="px-2 py-1 sm:px-4">
          {canAct ? (
            <div className="flex items-center justify-end gap-2">
              {!isPhone && <RoleSelect u={u} pending={pending} onRole={p.onRole} />}
              <OverflowMenu label={`More actions for ${u.name}`} items={items} focusFirstOnOpen disabled={!!pending} />
            </div>
          ) : (
            <span className="block text-right text-xs text-slate-600">—</span>
          )}
        </td>
      </tr>

      {isPhone && expanded && (
        <tr id={detailsId} className={p.stripe}>
          <td />
          <td colSpan={3} className="px-2 pb-3 pt-0">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-slate-700">
              <dt className="font-semibold">Status</dt><dd><StatusPills u={u} pending={pending} /></dd>
              <dt className="font-semibold">GitHub</dt><dd>{u.githubUsername ?? "—"}</dd>
              <dt className="font-semibold">Joined</dt><dd>{joinedFull}</dd>
              <dt className="font-semibold">Last active</dt><dd>{lastFull}</dd>
              {canAct && (<><dt className="font-semibold">Role</dt><dd><RoleSelect u={u} pending={pending} onRole={p.onRole} /></dd></>)}
            </dl>
            <button
              type="button"
              onClick={p.onOpenDetails}
              className="mt-2 min-h-8 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              Open account details
            </button>
          </td>
        </tr>
      )}
    </Fragment>
  );
}
