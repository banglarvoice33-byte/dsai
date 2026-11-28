import { describe, expect, it } from "vitest";
import { mapTaskStatusToMessageStatus } from "./workDeskConversationMessages";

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
