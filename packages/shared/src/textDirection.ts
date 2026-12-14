export type TextDirection = "ltr" | "rtl";

// Hebrew through Arabic Extended-A, their presentation forms, and the
// supplementary right-to-left blocks.
export const RTL_LETTER =
  /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC\u{10800}-\u{10FFF}\u{1E800}-\u{1EFFF}]/u;
export const LETTER = /\p{L}/u;
// A slash between right-to-left letters joins words; any other slash is part of a path.
const WORD_SEPARATOR = new RegExp(
  `${/[\s\u200B\u2013\u2014]+/.source}|(?<=${RTL_LETTER.source})/(?=${RTL_LETTER.source})`,
  "u",
);

export function hasRightToLeftLetter(text: string): boolean {
  return RTL_LETTER.test(text);
}

/**
 * Words without letters do not vote. Mixed technical prose stays RTL when at
 * least 30% of words start with an RTL letter, even when an English term leads.
 */
export function textDirection(text: string): TextDirection | undefined {
  if (!RTL_LETTER.test(text)) return LETTER.test(text) ? "ltr" : undefined;
  let rtlWords = 0;
  let ltrWords = 0;
  for (const word of text.split(WORD_SEPARATOR)) {
    const letter = LETTER.exec(word)?.[0];
    if (!letter) continue;
    const direction = RTL_LETTER.test(letter) ? "rtl" : "ltr";
    if (direction === "rtl") rtlWords += 1;
    else ltrWords += 1;
  }
  const words = rtlWords + ltrWords;
  if (words === 0) return undefined;
  return rtlWords * 10 >= words * 3 ? "rtl" : "ltr";
}

/** Closes a `textDirectionIsolate` mark. */
export const POP_DIRECTIONAL_ISOLATE = "\u2069";

/**
 * Opens a Unicode bidi isolate for `text`, for native text that cannot use `<bdi>`, so a value
 * placed after a label keeps the order it has on its own. Close it with `POP_DIRECTIONAL_ISOLATE`.
 */
export function textDirectionIsolate(text: string): string {
  const direction = textDirection(text);
  return direction === "rtl" ? "\u2067" : direction === "ltr" ? "\u2066" : "\u2068";
}

const MARKDOWN_CODE_OR_URL =
  /(`{3,}|~{3,})[\s\S]*?(?:\1|$)|(`{1,2})(?!`)[\s\S]*?(?<!`)\2(?!`)|<https?:\/\/[^\s<>]+>|https?:\/\/\S+/gi;

export function markdownProseDirection(markdown: string): TextDirection | undefined {
  return textDirection(markdown.replace(MARKDOWN_CODE_OR_URL, " "));
}
