import { Node, mergeAttributes, type JSONContent } from "@tiptap/core";

import { parseFractionText } from "@/lib/fraction-text";

/**
 * Node inline pecahan bertumpuk untuk materi (TipTap read-only).
 *
 * Materi tersimpan sebagai content_json; saat ditampilkan, teks
 * "1/2" / "1 5/6" diubah menjadi node ini oleh
 * `withStackedFractions` — data tersimpan tidak diubah. Render
 * memakai kelas CSS .gu-fraction yang sama dengan komponen
 * Fraction, tanpa pustaka matematika.
 */
export const FractionNode = Node.create({
  name: "fraction",
  group: "inline",
  inline: true,
  atom: true,
  selectable: false,

  addAttributes() {
    return {
      whole: { default: null },
      numerator: { default: "" },
      denominator: { default: "" },
      label: { default: "" },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-type="fraction"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const { whole, numerator, denominator, label, ...rest } =
      HTMLAttributes as Record<string, string | null>;
    const stack = [
      "span",
      { class: "gu-fraction__stack", "aria-hidden": "true" },
      ["span", { class: "gu-fraction__num" }, String(numerator ?? "")],
      ["span", { class: "gu-fraction__den" }, String(denominator ?? "")],
    ];
    const inner: unknown[] = ["span", { class: "gu-fraction__inner" }];
    if (whole) {
      inner.push([
        "span",
        { class: "gu-fraction__whole", "aria-hidden": "true" },
        String(whole),
      ]);
    }
    inner.push(stack);
    return [
      "span",
      mergeAttributes(rest, {
        "data-type": "fraction",
        class: "gu-fraction",
        role: "math",
        "aria-label": String(label ?? ""),
      }),
      inner,
    ] as never;
  },
});

/**
 * Salin content_json materi dengan teks pecahan menjadi node
 * pecahan. Teks di dalam blok kode serta teks ber-mark kode/tautan
 * dibiarkan apa adanya. Dokumen asli tidak dimutasi.
 */
export function withStackedFractions(content: JSONContent): JSONContent {
  const walk = (node: JSONContent): JSONContent => {
    if (!node.content) return node;
    return {
      ...node,
      content: node.content.flatMap((child) =>
        expandNode(child, node.type ?? ""),
      ),
    };
  };

  const expandNode = (node: JSONContent, parentType: string): JSONContent[] => {
    if (node.type !== "text" || typeof node.text !== "string") {
      return [walk(node)];
    }
    const marks = node.marks ?? [];
    const skip =
      parentType === "codeBlock" ||
      marks.some((mark) => mark.type === "code" || mark.type === "link");
    if (skip) return [node];
    const segments = parseFractionText(node.text);
    if (!segments.some((segment) => segment.type === "fraction")) {
      return [node];
    }
    return segments
      .filter((segment) => segment.type === "fraction" || segment.value !== "")
      .map((segment) =>
        segment.type === "fraction"
          ? {
              type: "fraction",
              attrs: {
                whole: segment.whole,
                numerator: segment.numerator,
                denominator: segment.denominator,
                label: segment.label,
              },
            }
          : { type: "text", text: segment.value, marks: node.marks },
      );
  };

  return walk(content);
}
