// Test cases: ADM-01 (new), ADM-12 (new) (FairTraze test case sheet)
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AdminPagination, pageNumbers } from "./AdminPagination";

describe("pageNumbers", () => {
  it("shows every page when few, and gaps when many", () => {
    expect(pageNumbers(1, 3)).toEqual([1, 2, 3]);
    expect(pageNumbers(1, 10)).toEqual([1, 2, "gap", 10]);
    expect(pageNumbers(5, 10)).toEqual([1, "gap", 4, 5, 6, "gap", 10]);
    expect(pageNumbers(10, 10)).toEqual([1, "gap", 9, 10]);
  });
});

describe("AdminPagination", () => {
  it("disables Prev on the first page and Next on the last; marks the current page", async () => {
    const onPage = vi.fn();
    const { rerender } = render(<AdminPagination page={1} totalPages={4} total={17} pageSize={5} onPage={onPage} onPageSize={vi.fn()} />);
    expect(screen.getByText("1-5 of 17 users")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Prev" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Page 1" })).toHaveAttribute("aria-current", "page");
    await userEvent.setup().click(screen.getByRole("button", { name: "Next" }));
    expect(onPage).toHaveBeenCalledWith(2);
    rerender(<AdminPagination page={4} totalPages={4} total={17} pageSize={5} onPage={onPage} onPageSize={vi.fn()} />);
    expect(screen.getByText("16-17 of 17 users")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("is still shown with one page, so Rows per page stays reachable", () => {
    render(<AdminPagination page={1} totalPages={1} total={2} pageSize={5} onPage={vi.fn()} onPageSize={vi.fn()} />);
    expect(screen.getByText("1-2 of 2 users")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Rows per page" })).toBeInTheDocument();
  });
});
