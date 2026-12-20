import { getSchemaByResolvedExtensions, resolveExtensions } from "@tiptap/core";
import { Node as ProseMirrorNode } from "@tiptap/pm/model";
import StarterKit from "@tiptap/starter-kit";
import { describe, expect, it } from "vite-plus/test";

import {
  buildDocJson,
  ComposerBlockExtensions,
  ComposerCodeBlockExtension,
  ComposerCodeExtension,
  ComposerListExtensions,
} from "@t3tools/client-runtime/composer-editor/rich-text-doc";
import { composerTextDirections } from "@t3tools/client-runtime/composer-editor/text-direction";

const schema = getSchemaByResolvedExtensions(
  resolveExtensions([
    StarterKit.configure({
      blockquote: false,
      bulletList: false,
      codeBlock: false,
      heading: false,
      horizontalRule: false,
      listItem: false,
      orderedList: false,
      code: false,
    }),
    ComposerCodeExtension,
    ComposerCodeBlockExtension,
    ...ComposerListExtensions,
    ...ComposerBlockExtensions,
  ]),
);

function directions(value: string) {
  const doc = ProseMirrorNode.fromJSON(
    schema,
    buildDocJson(value, (name) => ({ label: name, description: null })),
  );
  return composerTextDirections(doc).blocks;
}

describe("composerTextDirections", () => {
  it("applies 30 percent per paragraph and ignores code when counting words", () => {
    expect(
      directions(
        "English text\none two three four five six seven א ב ג `code code code`\none two three four five six seven eight א ב",
      ),
    ).toEqual(["ltr", "rtl", "ltr"]);
  });
  it("does not count inline code toward a line's direction", () => {
    expect(directions("`useEffect` و `useLayoutEffect` في `React`")).toEqual(["rtl"]);
  });

  it("gives a list one direction, from all of its items", () => {
    expect(directions("- Vitest\n- اختبر الدالة الجديدة\n- وأضف تعليق")).toEqual(["rtl"]);
  });

  it("continues the line above until a line has letters", () => {
    expect(directions("اكتب الدالة\n\n42\nfix it")).toEqual(["rtl", "rtl", "rtl", "ltr"]);
  });

  it("keeps a code block left to right inside Arabic text", () => {
    expect(directions("اكتب الدالة\n```\n// احسب مجموع القيم هنا\n```\nثم اختبرها")).toEqual([
      "rtl",
      "ltr",
      "rtl",
    ]);
  });
});
