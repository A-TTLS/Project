const CJK_REGEX = /[\u4e00-\u9fff\u3400-\u4dbf]/;
const PAREN_CJK_TRANSLATION_REGEX =
  /\s*[（(]\s*[^()（）]*[\u4e00-\u9fff\u3400-\u4dbf][^()（）]*[)）]/g;

/**
 * Returns true if the text contains any Chinese (CJK) characters.
 */
export function containsChinese(text?: string | null): boolean {
  return Boolean(text && CJK_REGEX.test(text));
}

/**
 * Removes unnecessary parenthesized Chinese translations attached to English or
 * romanized text (e.g., "Banana (香蕉)" -> "Banana",
 * "Just logged Roti Canai (印度煎饼) for breakfast" -> "Just logged Roti Canai for breakfast").
 *
 * If the text outside those parentheses already contains Chinese characters
 * (meaning the user intentionally wrote the description or meal name in Chinese),
 * the original text is preserved as-is.
 */
export function stripTranslatedChinese(text?: string | null): string {
  if (!text) return '';

  const textOutsideParens = text.replace(PAREN_CJK_TRANSLATION_REGEX, ' ');
  if (containsChinese(textOutsideParens)) {
    return text.trim();
  }

  return textOutsideParens
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,!?;:])/g, '$1')
    .trim();
}
