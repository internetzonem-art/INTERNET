// Shared app constants and phone normalization helpers.
// Authentication & data now run on the built-in Express server (/api/*) with no Firebase Login required.

export const ADMIN_EMAIL = 'mkmannaf2@gmail.com';
export const CONTACT_PHONE = '9354304952';
export const PLAN_PRICE = 30;
export const PLAN_DAYS = 30;
export const APP_LOGO_PATH = '/assets/aistudio/file_0000000099cc9211b9d75e93437d95fd_4c1851b3.png';

/**
 * Normalizes a customer phone number to a consistent digit string (10 digits for Indian mobiles).
 */
export function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}
