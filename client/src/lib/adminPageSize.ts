// Rows-per-page choice for the admin user list, remembered per admin in localStorage.
// Every storage call is wrapped: the page must work when storage is blocked or full.

export const ADMIN_PAGE_SIZES = [5, 10, 25] as const;
export type AdminPageSize = (typeof ADMIN_PAGE_SIZES)[number];
export const DEFAULT_ADMIN_PAGE_SIZE: AdminPageSize = 5;

const key = (adminId: number | string) => `ft_admin_users_page_size:${adminId}`;

export function isAdminPageSize(n: unknown): n is AdminPageSize {
  return ADMIN_PAGE_SIZES.includes(n as AdminPageSize);
}

export function readAdminPageSize(adminId: number | string): AdminPageSize {
  try {
    const n = Number(window.localStorage.getItem(key(adminId)));
    return isAdminPageSize(n) ? n : DEFAULT_ADMIN_PAGE_SIZE;
  } catch {
    return DEFAULT_ADMIN_PAGE_SIZE;
  }
}

export function writeAdminPageSize(adminId: number | string, size: AdminPageSize): void {
  try {
    window.localStorage.setItem(key(adminId), String(size));
  } catch {
    /* storage unavailable: the choice just is not remembered */
  }
}
