import { PUBLIC_ERROR_MESSAGES_BN, classifyErrorKind } from "../shared/publicError";

type WithErrors = { errorCode?: string | null; errorMessage?: string | null };

/**
 * Strip raw failure signals before a task crosses the API boundary.
 * Idempotent: classify(kind) === kind, so double application is harmless.
 * Returns the same reference when there is nothing to sanitize.
 */
export function toPublicTask<T extends WithErrors>(task: T): T {
  if (!task || (!task.errorCode && !task.errorMessage)) return task;
  const kind = classifyErrorKind(task.errorCode, task.errorMessage);
  return { ...task, errorCode: kind, errorMessage: PUBLIC_ERROR_MESSAGES_BN[kind] };
}
