// Public catalogue descriptions must never be used as an alternate contact channel.
// Phone numbers, emails and direct contact links are exposed only through the
// separately consent- and audit-gated contact fields.
const CONTACT_LINE = /(?:للتواصل|للاتصال|اتصل(?:وا)?\s+بنا|رقم\s+الهاتف|الهاتف|تليفون|تلفون|واتساب|واتس\s*آب|phone|call|contact|tel|mobile|whatsapp|e-?mail)/iu;
const countDigits = (value) => (String(value).match(/[0-9٠-٩۰-۹]/gu) || []).length;

/**
 * Removes direct contact details from public descriptive text.
 * Approved contact details must use the separately consent-gated fields.
 */
export const sanitizePublicText = (value, maxLength = 1200) => {
  if (typeof value !== "string") return "";
  const lines = value.split(/\r?\n/u).filter((line) =>
    !(CONTACT_LINE.test(line) && countDigits(line) >= 7)
  );
  return lines.join("\n")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/giu, "")
    .replace(/\b(?:https?:\/\/|www\.)[^\s<>"')\]]+/giu, "")
    .replace(/\b(?:wa\.me|api\.whatsapp\.com|web\.whatsapp\.com|(?:www\.)?(?:facebook|instagram|tiktok|linkedin|youtube|telegram)\.com)\/[^\s<>"')\]]*/giu, "")
    // Egyptian mobile numbers, including common spacing and country-code forms.
    .replace(/(?<![0-9٠-٩۰-۹])(?:(?:\+|00)?20[\s().-]*)?0?1[0125](?:[\s().-]*[0-9٠-٩۰-۹]){8}(?![0-9٠-٩۰-۹])/gu, "")
    // International numbers with spaces, dots, parentheses or hyphens.
    .replace(/(?<![\p{L}\p{N}])(?:\+|00)?[0-9٠-٩۰-۹](?:[\s().-]*[0-9٠-٩۰-۹]){7,14}(?![\p{L}\p{N}])/gu, "")
    // Contiguous 8–15 digit telephone-like sequences in Arabic or Latin digits.
    .replace(/(?<![\p{L}\p{N}])(?:\+|00)?[0-9٠-٩۰-۹]{8,15}(?![\p{L}\p{N}])/gu, "")
    .replace(/[ \t]{2,}/gu, " ")
    .replace(/[ \t]*\n[ \t]*/gu, "\n")
    .replace(/\n{3,}/gu, "\n\n")
    .trim()
    .slice(0, Math.max(0, maxLength));
};
