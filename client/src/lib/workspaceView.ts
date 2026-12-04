export type WorkspaceView = "chat" | "tools";

export function parseWorkspaceView(search: string): WorkspaceView {
  const params = new URLSearchParams(search);
  return params.get("view") === "tools" || params.get("panel") === "marketplace" ? "tools" : "chat";
}

/**
 * Path, query and hash for the next view. Opening the tools sets ?view=tools; returning to the chat drops every
 * tools-related parameter, so a refresh shows the page the user is actually looking at.
 */
export function buildWorkspaceUrl(href: string, view: WorkspaceView): string {
  const url = new URL(href);
  if (view === "tools") url.searchParams.set("view", "tools");
  else for (const key of ["view", "panel", "tab"]) url.searchParams.delete(key);
  return url.pathname + url.search + url.hash;
}
