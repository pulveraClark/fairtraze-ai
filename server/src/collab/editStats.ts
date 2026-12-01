import { prisma } from "../lib/prisma.js";
import { fetchOrderedEvents, replayEditEvents } from "./editReplay.js";
import { computeDocsCredit } from "./docsCredit.js";
import { blockPerSlot, readBlockSpans } from "./docsBlocks.js";
import { readPresentImages } from "./imageRegistry.js";
import { countEligibleImages } from "@shared/imageCredit.js";
import type { RawDocumentMemberStats } from "@shared/types.js";
import { docsReducedRate } from "@shared/reducedRate.js";

const EMPTY_EDIT_TYPE_BREAKDOWN = { substantive: 0, revision: 0, formatting: 0, trivial: 0 };

export interface RosterMember {
  userId: number;
  studentName: string;
  githubUsername: string;
}

// documentId === null → project has no Document row yet (editor never opened); return
// all-zero stats for the roster so a report can still be produced (mirrors the GitHub
// path's zero-commit case).
export async function computeDocumentRawStats(
  documentId: number | null,
  roster: RosterMember[]
): Promise<RawDocumentMemberStats[]> {
  if (documentId === null) {
    return roster.map((r) => ({
      studentName: r.studentName,
      userId: r.userId,
      githubUsername: r.githubUsername,
      retainedChars: 0,
      totalInsertedChars: 0,
      totalDeletedChars: 0,
      selfDeletedChars: 0,
      sessionCount: 0,
      sessionDates: [],
      retainedCharsByDay: {},
      weightedRetainedChars: 0,
      importedRetainedChars: 0,
      importedWeightedRetainedChars: 0,
      insertedImageCount: 0,
      countedImageCount: 0,
      editTypeBreakdown: { ...EMPTY_EDIT_TYPE_BREAKDOWN },
    }));
  }

  const events = await fetchOrderedEvents(documentId);
  const { slots, totalInserted, totalDeleted, selfDeleted, editTypeBreakdown } = replayEditEvents(events);

  // Rules v5: weighted and per-day counts come from computeDocsCredit (repeated-text rule, insert rule, per-day cap).
  // retainedChars stays the plain surviving-character count (display).
  // Block type of each surviving character comes from the saved yjsState; missing or unreadable = weight 1.0.
  const saved = await prisma.document.findUnique({ where: { id: documentId }, select: { yjsState: true } });
  const credit = computeDocsCredit(slots, blockPerSlot(readBlockSpans(saved?.yjsState), slots.length));
  const retainedChars = new Map<number, number>();
  const importedRetainedChars = new Map<number, number>();
  for (const slot of slots) {
    retainedChars.set(slot.userId, (retainedChars.get(slot.userId) ?? 0) + 1);
    if (slot.source === "IMPORT") importedRetainedChars.set(slot.userId, (importedRetainedChars.get(slot.userId) ?? 0) + 1);
  }

  const sessions = await prisma.editSession.findMany({ where: { documentId } });
  const sessionsByUser = new Map<number, { count: number; liveCount: number; dates: string[]; imageInsertCount: number }>();
  // Gross images inserted (display) still comes from every session, image-only ones included.
  const grossImages = new Map<number, number>();
  for (const s of sessions) grossImages.set(s.userId, (grossImages.get(s.userId) ?? 0) + s.imageInsertCount);

  // Images still in the saved document, once per content, big enough (shared/imageCredit.ts). The
  // project's image limit is applied by computeDocumentTeamReport.
  const eligibleImages = countEligibleImages(await readPresentImages(documentId));

  for (const s of sessions) {
    // A session with no typed characters is not a writing session, so it adds no session credit
    // (sessionCount, liveSessionCount) and no session date. That covers a session made only of image
    // inserts (images earn credit through the retained-text term only) and a delete-only session
    // (characterCount counts inserted characters only): nobody can add sessions by inserting an image
    // or deleting a character after each idle gap. A session that starts with a delete and then types
    // has characterCount > 0 and still counts.
    if (s.characterCount === 0) continue;
    const entry = sessionsByUser.get(s.userId) ?? { count: 0, liveCount: 0, dates: [], imageInsertCount: 0 };
    entry.count += 1;
    if (s.source === "LIVE") entry.liveCount += 1;
    entry.dates.push(s.startedAt.toISOString());
    sessionsByUser.set(s.userId, entry);
  }

  return roster.map((r) => {
    const sess = sessionsByUser.get(r.userId) ?? { count: 0, liveCount: 0, dates: [], imageInsertCount: 0 };
    const c = credit.get(r.userId);
    const reducedRate = c
      ? docsReducedRate({ weighted: c.weighted, repeated: c.reducedByRepeated, insertRule: c.reducedByInsertRule, dayCap: c.reducedByDayCap })
      : undefined;
    return {
      studentName: r.studentName,
      userId: r.userId,
      githubUsername: r.githubUsername,
      retainedChars: retainedChars.get(r.userId) ?? 0,
      totalInsertedChars: totalInserted.get(r.userId) ?? 0,
      totalDeletedChars: totalDeleted.get(r.userId) ?? 0,
      selfDeletedChars: selfDeleted.get(r.userId) ?? 0,
      weightedRetainedChars: credit.get(r.userId)?.weighted ?? 0,
      importedRetainedChars: importedRetainedChars.get(r.userId) ?? 0,
      importedWeightedRetainedChars: credit.get(r.userId)?.importedWeighted ?? 0,
      insertedImageCount: grossImages.get(r.userId) ?? 0,
      countedImageCount: eligibleImages.get(r.userId) ?? 0,
      editTypeBreakdown: editTypeBreakdown.get(r.userId) ?? { ...EMPTY_EDIT_TYPE_BREAKDOWN },
      sessionCount: sess.count,
      liveSessionCount: sess.liveCount,
      sessionDates: sess.dates,
      retainedCharsByDay: credit.get(r.userId)?.countedByDay ?? {},
      ...(reducedRate ? { reducedRate } : {}),
    };
  });
}
