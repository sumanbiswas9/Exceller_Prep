export const APP_VERSION = "1.0.0";

/**
 * Mobile BottomTabBar hides on these active test, game, and coding routes
 * to prevent accidental navigation taps mid-attempt.
 */
export const FOCUS_ROUTE_PREFIXES = [
  "/english/situational",
  "/english/reading",
  "/english/listening",
  "/english/spoken",
  "/english/writing",
  "/english/grammar",
  "/cognitive/motion",
  "/cognitive/bubble",
  "/cognitive/deductive",
  "/ai-literacy",
  "/technical",
  "/coding/problem-solving",
  "/coding/debugging",
  "/coding/ai-assisted",
] as const;

export function isFocusRoute(pathname: string): boolean {
  return FOCUS_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/**
 * Desktop sidebar auto-collapses to an icon rail only where full horizontal
 * width is critical (currently empty so full sidebar stays expanded everywhere).
 */
export const SIDEBAR_COLLAPSE_PREFIXES: readonly string[] = [];

export function shouldCollapseSidebar(pathname: string): boolean {
  return SIDEBAR_COLLAPSE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}
