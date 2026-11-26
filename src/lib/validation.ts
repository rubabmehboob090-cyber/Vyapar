import { Timestamp } from 'firebase/firestore';

export const LIMITS = {
  ID_MAX: 128,
  NAME_MAX: 140,
  FULL_NAME_MAX: 120,
  EMAIL_MAX: 200,
  PHONE_MIN: 5,
  PHONE_MAX: 30,
  CITY_MAX: 80,
  ADDRESS_MAX: 250,
  BRAND_MAX: 100,
  CATEGORY_MAX: 80,
  UNIT_MAX: 40,
  IMAGE_URL_MAX: 500,
  NOTIF_TITLE_MAX: 140,
  NOTIF_MSG_MAX: 400,
} as const;

export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export function sanitizeString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function isValidImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > LIMITS.IMAGE_URL_MAX) return false;
  if (trimmed.startsWith('/src/assets/images/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function slugifyForId(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

export function makeUniqueId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'id';
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 10);
  return `${cleanPrefix}_${ts}_${rand}`.slice(0, LIMITS.ID_MAX);
}

export function makeProductId(name: string, brand: string, unit: string): string {
  const slugName = slugifyForId(name) || 'item';
  const slugBrand = slugifyForId(brand);
  const slugUnit = slugifyForId(unit) || 'unit';
  // Deterministic short hash ensures collision safety within 128 char inventoryId bounds
  const raw = `${name.trim().toLowerCase()}|${brand.trim().toLowerCase()}|${unit.trim().toLowerCase()}`;
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(36);
  const parts = ['prod', slugName.slice(0, 18), slugBrand.slice(0, 10), slugUnit.slice(0, 8), hex].filter(Boolean);
  return parts.join('_').slice(0, 64);
}

export function formatCurrency(amount: number): string {
  if (!Number.isFinite(amount)) return 'Rs. 0';
  return `Rs. ${amount.toLocaleString('en-US', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatQuantity(qty: number): string {
  if (!Number.isFinite(qty)) return '0';
  return qty.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function formatTimestamp(ts: Timestamp | null | undefined): string {
  if (!ts) return 'Just now';
  try {
    return ts.toDate().toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function extractFriendlyError(err: unknown): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message);
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.includes('Missing or insufficient permissions')) {
          return 'Action blocked by security rules. Please verify your account permissions and input values.';
        }
        return parsed.error;
      }
    } catch {
      // Not JSON
    }
    if (err.message.includes('auth/email-already-in-use')) {
      return 'An account with this email already exists.';
    }
    if (err.message.includes('auth/invalid-credential') || err.message.includes('auth/wrong-password')) {
      return 'Invalid email or password.';
    }
    if (err.message.includes('auth/user-not-found')) {
      return 'No account found for this email address.';
    }
    if (err.message.includes('auth/weak-password')) {
      return 'Password must be at least 6 characters long.';
    }
    if (err.message.includes('auth/operation-not-allowed')) {
      return 'auth/operation-not-allowed';
    }
    if (err.message.includes('auth/popup-closed-by-user')) {
      return 'Google sign-in popup was closed before completing.';
    }
    return err.message;
  }
  return 'An unexpected error occurred.';
}
