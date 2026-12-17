/** Tiny window events let page headers open shell-level overlays. */
export const OPEN_SEARCH_EVENT = "done:open-search";
export const OPEN_NAV_EVENT = "done:open-nav";
export const OPEN_YEAR_REVIEW_EVENT = "done:open-year-review";

export function openSearchPalette(): void {
  window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));
}

export function openMobileNav(): void {
  window.dispatchEvent(new Event(OPEN_NAV_EVENT));
}

export function openYearReview(): void {
  window.dispatchEvent(new Event(OPEN_YEAR_REVIEW_EVENT));
}
