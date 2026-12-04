// Test cases: PRV-14 (new) (FairTraze test case sheet)
import { describe, it, expect, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { StudentMemberWindow, type StudentMemberView } from "./StudentMemberWindow";

const view = (userId: number, name: string): StudentMemberView => ({
  userId, name, isLeader: false, functionalRoles: ["DEVELOPER"], avatarUpdatedAt: null,
  contributionShare: 0.4, githubContributionShare: null, documentContributionShare: null, flags: [], tasks: null,
});

const props = { memberCount: 2, sourceType: "GITHUB", noActivity: false, ai: null, onSelect: vi.fn(), onClose: vi.fn() };
const LINE = "Part of this work was counted at a reduced rate.";

describe("student window: reduced-rate line", () => {
  it("shows the one line on the student's OWN row when reducedNote is set", () => {
    const me = view(1, "Alice");
    render(<StudentMemberWindow {...props} member={me} members={[me]} currentUserId={1} reducedNote />);
    expect(screen.getByTestId("reduced-rate-line")).toHaveTextContent(LINE);
    expect(document.body.textContent).not.toMatch(/gini|band|team index|\d+(\.\d+)? ?(lines|characters)/i);
    cleanup();
  });

  it("is not shown when reducedNote is absent", () => {
    const me = view(1, "Alice");
    render(<StudentMemberWindow {...props} member={me} members={[me]} currentUserId={1} />);
    expect(screen.queryByText(LINE)).toBeNull();
  });

  it("is never shown on another member's row, even for a leader and even if the flag were passed", () => {
    const me = view(1, "Alice");
    const other = view(2, "Bob");
    render(<StudentMemberWindow {...props} member={other} members={[me, other]} currentUserId={1} reducedNote />);
    expect(screen.queryByText(LINE)).toBeNull();
  });
});
