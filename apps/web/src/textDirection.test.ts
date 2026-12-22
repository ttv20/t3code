import { hasRightToLeftLetter } from "./textDirection";
import { describe, expect, it } from "vite-plus/test";

import {
  markdownFieldsDirection,
  markdownProseDirection,
  textDirection,
  withTextDirectionMark,
} from "./textDirection";

describe("textDirection", () => {
  it.each([
    ["Arabic", "اكتب دالة تجمع الأرقام", "rtl"],
    ["English", "fix the failing test", "ltr"],
    [
      "Arabic that opens with an English term",
      "StrictMode: يعيد الـ render مرتين في التطوير",
      "rtl",
    ],
    ["English quoting one Arabic word", "translate the label مرحبا for the login screen", "ltr"],
    ["a mixed line opening with English", "React مكتبة", "rtl"],
    [
      "sentences with a leading English acknowledgment",
      "Done. تم إصلاح المشكلة في الملف الرئيسي",
      "rtl",
    ],
    ["a tie that opens in Arabic", "مكتبة React", "rtl"],
    ["Arabic around numbers and punctuation", "عدّل السطر 42، ثم شغّل الاختبارات (3)", "rtl"],
    [
      "mostly Arabic sentences beside one long English one",
      "هذا مثال على paragraph يحتوي على نص عربي و English words معًا. Arabic text should flow right-to-left while English words like JavaScript, React, and API should remain left-to-right within the same line. الأرقام 1234567890 ورموز مثل @username و #hashtag و 100$ تظهر في الاتجاه الصحيح. هذه جملة لاختبار RTL rendering في المتصفح أو المحرر.",
      "rtl",
    ],
    [
      "mixed sentences above the 30 percent threshold",
      "Run the migration first. ثم شغّل الاختبارات كلها. Then deploy to staging.",
      "rtl",
    ],
    [
      "mixed sentences below the 30 percent threshold",
      "Run the migration first. ثم شغّل الاختبارات كلها. Then deploy to staging for this target.",
      "ltr",
    ],
    [
      "Arabic with inline abbreviations",
      "هذه جملة عربية تتحدث عن e.g. React i.e. TypeScript JavaScript",
      "rtl",
    ],
    [
      "an abbreviation at a sentence boundary",
      "This long English sentence describes the technology sector in the U.S. هذه جملة عربية. وهذه جملة عربية أخرى.",
      "rtl",
    ],
    ["Arabic after an unspaced em dash", "English—مرحبا بالعالم", "rtl"],
    ["a sentence tie after an unspaced em dash", "Done. Hi—זה באמת עובד", "rtl"],
    ["Hebrew words split by a zero-width space", "A שלום\u200Bעולם", "rtl"],
    [
      "sentences split by zero-width spaces",
      "one\u200Btwo\u200Bthree\u200Bfour\u200Bfive.\u200Bשלום עולם.\u200Bשלום עולם",
      "rtl",
    ],
    ["sentences split by fullwidth question marks", "שלום! This is English？ مرحبا", "rtl"],
    ["sentences split by fullwidth exclamation marks", "שלום! This is English！ مرحبا", "rtl"],
    ["sentences split by fullwidth full stops", "שלום! This is English． مرحبا", "rtl"],
    ["an abbreviation with fullwidth dots", "שלום! Try an Arabic greeting, i．e． مرحبا", "ltr"],
    ["slash-joined Hebrew words", "English. שלום/עולם", "rtl"],
    ["Arabic around a path with an Arabic file name", "راجع src/components/ui/forms/زر.tsx", "rtl"],
    [
      "Arabic around a file mention",
      "راجع @apps/web/src/components/ChatView.tsx وأصلح الخطأ",
      "rtl",
    ],
  ])("reads %s", (_, text, direction) => {
    expect(textDirection(text)).toBe(direction);
  });

  it("leaves text without letters to its surroundings", () => {
    expect(textDirection("42 — 7 ✓")).toBeUndefined();
  });

  it("uses an inclusive 30 percent of words, independently of word length", () => {
    expect(textDirection("one two three four five six seven א ב ג")).toBe("rtl");
    expect(textDirection("one two three four five six seven eight א ב")).toBe("ltr");
    expect(textDirection("one two three four five six seven אבגדהוזחט יכלמנסעפצ קרשת")).toBe("rtl");
    expect(textDirection("one two three four five six seven 123 ! 456 א ב ג")).toBe("rtl");
    expect(textDirection("one two three four five six seven שלום عالم فارسی")).toBe("rtl");
  });
});

describe("hasRightToLeftLetter", () => {
  it("does not count a byte order mark as a right-to-left letter", () => {
    expect(hasRightToLeftLetter("\uFEFFHello")).toBe(false);
  });
});

describe("withTextDirectionMark", () => {
  it.each([
    ["mostly Arabic after an English term", "API مفتاح الوصول إلى الخدمة.", "\u200f"],
    ["mostly English after an Arabic word", "مرحبا is the login screen label", "\u200e"],
    ["Arabic", "مفتاح الوصول إلى الخدمة.", ""],
    ["English", "Something is broken", ""],
    ["no letters", "123", ""],
  ])("marks %s only when its first letter misleads", (_, text, mark) => {
    expect(withTextDirectionMark(text)).toBe(mark + text);
  });
});

describe("markdownProseDirection", () => {
  it.each([
    [
      "Hebrew around a code block",
      "תתקן את זה:\n```ts\nexport function useCheckout(props: CheckoutProps) {\n  return props.items.length;\n}\n```\nותריץ שוב",
      "rtl",
    ],
    ["Hebrew around inline code", "לערוך את `apps/web/src/chat.tsx` או להשאיר `useMemo`?", "rtl"],
    ["tildes inside Arabic prose", "API ~~~ هذا نص عربي واضح", "rtl"],
    ["an escaped tilde run opening a line", "API\n\\~~~ هذا نص عربي واضح", "rtl"],
    [
      "Arabic around a tilde fence whose code holds a tilde run",
      "تحقق:\n~~~js\nconst total = items.map((item) => item.price); // ~~~ later\nconsole.log(total);\n~~~\nهل يعمل؟",
      "rtl",
    ],
    [
      "Arabic before a tilde fence on lines that end in a lone carriage return",
      "هل يعمل هذا المثال؟\r~~~js\rconst total = items.map(x => x.price).filter(Boolean);\r~~~",
      "rtl",
    ],
    [
      "Arabic around a tilde fence on lines that end in a lone carriage return",
      "API\r~~~js\rconst total = items.map(x => x.price).filter(Boolean);\r~~~\rهل يعمل هذا المثال؟",
      "rtl",
    ],
    ["Arabic inside a tilde fence", "API\n~~~\nهذا نص عربي واضح\n~~~", "ltr"],
    ["Arabic inside an unclosed tilde fence", "API\n~~~\nهذا نص عربي واضح", "ltr"],
    [
      "Arabic inside a tilde fence after a tilde run with text behind it",
      "API\n~~~\n~~~ x\nهذا نص عربي واضح\nهذا نص عربي واضح\n~~~",
      "ltr",
    ],
    ["Arabic inside a quoted tilde fence", "API\n> ~~~\n> هذا نص عربي واضح\n> ~~~", "ltr"],
    ["Arabic inside a list tilde fence", "API\n1. - ~~~\n     هذا نص عربي واضح\n     ~~~", "ltr"],
  ])("reads %s", (_, markdown, direction) => {
    expect(markdownProseDirection(markdown)).toBe(direction);
  });

  it("keeps the 30% prose threshold when flattening lines around a code fence", () => {
    const markdown =
      "هل يعمل\n~~~\nهذا نص عربي واضح جدا\n~~~\nهل يعمل الآن\nRun the full build again now";
    expect(markdownProseDirection(markdown)).toBe("rtl");
    expect(markdownProseDirection(markdown, { flatten: true })).toBe("rtl");
    const belowThreshold = markdown + " and check the result in the next step";
    expect(markdownProseDirection(belowThreshold, { flatten: true })).toBe("ltr");
  });
});

describe("markdownFieldsDirection", () => {
  it("weighs short option labels with the prose around them, not as sentences of their own", () => {
    expect(
      markdownFieldsDirection([
        "قاعدة البيانات",
        "أي محرك تريد استخدامه لتخزين البيانات في هذا المشروع؟",
        "PostgreSQL",
        "MySQL",
        "SQLite",
      ]),
    ).toBe("rtl");
  });

  it("keeps a fence left open in one field from hiding the next", () => {
    expect(
      markdownFieldsDirection(["Review", "~~~js\nconst a = one;", "هل توافق على التغيير؟"]),
    ).toBe("rtl");
  });

  it("finds a tilde fence that opens a later field", () => {
    expect(markdownFieldsDirection(["API", "~~~\nهذا نص عربي واضح\n~~~"])).toBe("ltr");
  });
});
