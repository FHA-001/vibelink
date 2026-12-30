// The one place where card prices live. Change a number here and both the
// Cards page and the card designer update. No imports, so any page can use it.
export const CARD_PRICES = {
  essential: 9500,
  premium: 13500,
  team: 10000, // per card, from 5 cards, logo included
} as const;

export function formatNaira(amount: number): string {
  return `₦${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}