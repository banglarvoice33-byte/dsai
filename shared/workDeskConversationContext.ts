export type WorkDeskCompletedTurn = {
  prompt: string;
  result_text: string;
};

export type WorkDeskContextMessage = {
  role: "user" | "assistant";
  content: string;
};

/**
 * Build bounded multi-turn context from completed, owner-scoped WorkDesk tasks.
 * Newest turns are preferred; the returned messages remain in chronological order.
 * This is context shaping, not a security boundary—system instructions stay server-owned.
 */
export function buildWorkDeskConversationContext(
  turns: readonly WorkDeskCompletedTurn[],
  maxCharacters = 4_000,
  maxTurns = 4,
): WorkDeskContextMessage[] {
  const characterLimit = Number.isSafeInteger(maxCharacters)
    ? Math.max(0, Math.min(maxCharacters, 12_000))
    : 4_000;
  const turnLimit = Number.isSafeInteger(maxTurns) ? Math.max(0, Math.min(maxTurns, 8)) : 4;
  let remaining = characterLimit;
  const newestFirst: WorkDeskContextMessage[] = [];

  for (let index = turns.length - 1, usedTurns = 0; index >= 0 && usedTurns < turnLimit; index -= 1) {
    const turn = turns[index];
    const prompt = String(turn?.prompt ?? "").trim();
    const answer = String(turn?.result_text ?? "").trim();
    if (!prompt || !answer || remaining < 2) continue;

    const answerText = answer.slice(-Math.min(2_000, Math.floor(remaining / 2)));
    remaining -= answerText.length;
    const promptText = prompt.slice(-Math.min(2_000, remaining));
    remaining -= promptText.length;
    if (!promptText || !answerText) continue;

    newestFirst.push(
      { role: "assistant", content: answerText },
      { role: "user", content: promptText },
    );
    usedTurns += 1;
  }

  const chronological: WorkDeskContextMessage[] = [];
  for (let index = newestFirst.length - 1; index >= 0; index -= 1) {
    chronological.push(newestFirst[index]);
  }
  return chronological;
}
