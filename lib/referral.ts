// Referral link support: a partner shares vibelink.name.ng/cards?ref=CODE,
// the code is remembered on the device and prefilled at checkout, where it
// is validated again (client and server) before any discount is applied.

const STORAGE_KEY = "vibelink-referral-code";
const CODE_RE = /^[A-Z0-9][A-Z0-9-]{2,31}$/;

/** Normalise a code from a URL or storage; null when it cannot be a code. */
export function cleanReferralCode(value: string | null | undefined): string | null {
  if (!value) return null;
  const code = value.trim().toUpperCase();
  return CODE_RE.test(code) ? code : null;
}

/** Read ?ref=CODE from the current URL, remember it, and return it. */
export function captureReferralCode(): string | null {
  if (typeof window === "undefined") return null;
  const fromUrl = cleanReferralCode(
    new URLSearchParams(window.location.search).get("ref"),
  );
  if (fromUrl) {
    try {
      window.localStorage.setItem(STORAGE_KEY, fromUrl);
    } catch {
      // Storage unavailable (private mode): the URL code still applies now.
    }
    return fromUrl;
  }
  return storedReferralCode();
}

/** The code remembered from an earlier referral link, if any. */
export function storedReferralCode(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return cleanReferralCode(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}
