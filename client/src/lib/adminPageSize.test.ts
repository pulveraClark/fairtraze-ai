import { describe, it, expect, afterEach, vi } from "vitest";
import { readAdminPageSize, writeAdminPageSize, DEFAULT_ADMIN_PAGE_SIZE } from "./adminPageSize";

afterEach(() => { vi.restoreAllMocks(); window.localStorage.clear(); });

describe("admin page size memory", () => {
  it("defaults to 5", () => {
    expect(DEFAULT_ADMIN_PAGE_SIZE).toBe(5);
    expect(readAdminPageSize(1)).toBe(5);
  });
  it("remembers the choice per admin", () => {
    writeAdminPageSize(1, 25);
    expect(readAdminPageSize(1)).toBe(25);
    expect(readAdminPageSize(2)).toBe(5);
  });
  it("ignores a stored value that is not 5, 10 or 25", () => {
    window.localStorage.setItem("ft_admin_users_page_size:1", "7");
    expect(readAdminPageSize(1)).toBe(5);
  });
  it("works when localStorage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(readAdminPageSize(1)).toBe(5);
    expect(() => writeAdminPageSize(1, 10)).not.toThrow();
  });
});
