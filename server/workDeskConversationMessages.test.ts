import { describe, expect, it } from "vitest";
import {
  mapTaskStatusToMessageStatus,
  boundConversationQueryLimit,
  normalizeConversationTitle,
  normalizeWorkDeskUsagePeriodDays,
} from "./workDeskConversationMessages";

describe("mapTaskStatusToMessageStatus", () => {
  it.each([
    ["queued", "queued"],
    ["retry_wait", "queued"],
    ["running", "running"],
    ["completed", "completed"],
    ["failed", "failed"],
    ["cancelled", "cancelled"],
    ["unknown", "queued"],
  ] as const)("maps %s to %s without inventing a terminal result", (taskStatus, messageStatus) => {
    expect(mapTaskStatusToMessageStatus(taskStatus)).toBe(messageStatus);
  });
});

describe("conversation input normalization", () => {
  it("bounds query limits and falls back for non-finite values", () => {
    expect(boundConversationQueryLimit(0, 30, 100)).toBe(1);
    expect(boundConversationQueryLimit(-9, 30, 100)).toBe(1);
    expect(boundConversationQueryLimit(500, 30, 100)).toBe(100);
    expect(boundConversationQueryLimit(12.9, 30, 100)).toBe(12);
    expect(boundConversationQueryLimit(Number.NaN, 30, 100)).toBe(30);
    expect(boundConversationQueryLimit(Number.POSITIVE_INFINITY, 30, 100)).toBe(30);
  });

  it("normalizes Bengali titles and truncates by Unicode code point", () => {
    expect(normalizeConversationTitle("  বাংলা   গবেষণা  ")).toBe("বাংলা গবেষণা");
    expect(normalizeConversationTitle("ক".repeat(161))).toBe("ক".repeat(160));
    expect(normalizeConversationTitle("😀".repeat(161))).toBe("😀".repeat(160));
    expect(normalizeConversationTitle("   ")).toBe("");
  });
});


describe("usage dashboard reporting periods", () => {
  it("defaults safely to 30 days, preserves all-time selection, and accepts only supported windows", () => {
    expect(normalizeWorkDeskUsagePeriodDays()).toBe(30);
    expect(normalizeWorkDeskUsagePeriodDays(undefined)).toBe(30);
    expect(normalizeWorkDeskUsagePeriodDays(null)).toBeNull();
    expect(normalizeWorkDeskUsagePeriodDays(7)).toBe(7);
    expect(normalizeWorkDeskUsagePeriodDays(30)).toBe(30);
    expect(normalizeWorkDeskUsagePeriodDays(90)).toBe(90);
    expect(normalizeWorkDeskUsagePeriodDays(365)).toBe(30);
    expect(normalizeWorkDeskUsagePeriodDays(Number.NaN)).toBe(30);
  });
});
