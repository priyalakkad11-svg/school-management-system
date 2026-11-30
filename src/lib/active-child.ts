export const ACTIVE_CHILD_STORAGE_KEY = "educore_active_child";
export const ACTIVE_CHILD_CHANGE_EVENT = "educore:active-child-changed";

export function getStoredActiveChildId(): string {
  if (typeof window === "undefined") return "";
  try {
    const fromStorage = window.localStorage.getItem(ACTIVE_CHILD_STORAGE_KEY);
    if (fromStorage) return fromStorage;
  } catch {
    // ignore storage access errors
  }
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${ACTIVE_CHILD_STORAGE_KEY}=`));
  return match ? decodeURIComponent(match.split("=").slice(1).join("=")) : "";
}

export function setStoredActiveChildId(childId: string): void {
  if (typeof window === "undefined" || !childId) return;
  try {
    window.localStorage.setItem(ACTIVE_CHILD_STORAGE_KEY, childId);
  } catch {
    // ignore storage access errors
  }
  document.cookie = `${ACTIVE_CHILD_STORAGE_KEY}=${encodeURIComponent(childId)}; path=/; max-age=2592000; SameSite=Lax`;
  window.dispatchEvent(new CustomEvent<string>(ACTIVE_CHILD_CHANGE_EVENT, { detail: childId }));
}

export function pickActiveChildId(validIds: string[], preferredId?: string | null): string {
  if (validIds.length === 0) return "";
  if (preferredId && validIds.includes(preferredId)) return preferredId;
  const stored = getStoredActiveChildId();
  if (stored && validIds.includes(stored)) return stored;
  return validIds[0];
}
