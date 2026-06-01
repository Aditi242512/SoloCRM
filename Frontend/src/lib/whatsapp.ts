/** Digits-only phone for wa.me (strips spaces, +, dashes, parentheses). */
export function normalizePhoneForWhatsApp(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function buildWhatsAppWebUrl(phone: string, message: string): string | null {
  const digits = normalizePhoneForWhatsApp(phone);
  if (!digits) return null;
  const text = message.trim();
  if (!text) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
