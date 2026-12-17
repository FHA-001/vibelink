// The one place where card prices live. Change a number here and both the
// Cards page and the card designer update. No imports, so any page can use it.
export const CARD_PRICES = {
  essential: 8500,
  premium: 11500,
  team: 8000, // per card, from 5 cards
} as const;

export function formatNaira(amount: number): string {
  return `₦${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}