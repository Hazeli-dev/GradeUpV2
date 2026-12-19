import { Node, mergeAttributes, type JSONContent } from "@tiptap/core";

import { parseMathText, type MathSegment } from "@/lib/math-text";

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

/** Spesifikasi renderHTML TipTap dari segmen rumus. */
function segmentSpec(segment: MathSegment): unknown {
  switch (segment.type) {
    case "text":
      return segment.value;
    case "fraction": {
      const inner: unknown[] = [
        "span",
        { class: "gu-fraction__inner", "aria-hidden": "true" },
      ];
      if (segment.whole) {
        inner.push([
          "span",
          { class: "gu-fraction__whole" },
          segment.whole,
        ]);
      }
      inner.push([
        "span",
        { class: "gu-fraction__stack" },
        [
          "span",
          { class: "gu-fraction__num" },
          ...segment.numerator.map(segmentSpec),
        ],
        [
          "span",
          { class: "gu-fraction__den" },
          ...segment.denominator.map(segmentSpec),
        ],
      ]);
      return [
        "span",
        {
          "data-type": "math",
          class: "gu-fraction",
          role: "math",
          "aria-label": segment.label,
        },
        inner,
      ];
    }
    case "sqrt": {
      const tall = segment.radicand.some((s) => s.type === "fraction");
      return [
        "span",
        {
          "data-type": "math",
          class: tall ? "gu-sqrt gu-sqrt--tall" : "gu-sqrt",
          role: "math",
          "aria-label": segment.label,
        },
        ["span", { class: "gu-sqrt__sign", "aria-hidden": "true" }, "√"],
        [
          "span",
          { class: "gu-sqrt__radicand", "aria-hidden": "true" },
          ...segment.radicand.map(segmentSpec),
        ],
      ];
    }
    case "sup":
      return [
        "span",
        { "data-type": "math" },
        ...segment.base.map(segmentSpec),
        [
          "sup",
          { class: "gu-sup" },
          ...segment.exponent.map(segmentSpec),
        ],
      ];
    case "sub":
      return [
        "span",
        { "data-type": "math" },
        ...segment.base.map(segmentSpec),
        [
          "sub",
          { class: "gu-sub" },
          ...segment.subscript.map(segmentSpec),
        ],
      ];
    default:
      return "";
  }
}

/**
 * Node inline rumus untuk materi (TipTap read-only): pecahan
 * bertumpuk, akar bervinculum, superskrip pangkat, dan
 * subskrip basis logaritma. Segmen hasil parseMathText
 * disimpan di attrs hanya untuk render sesaat di halaman
 * belajar — content_json tersimpan tidak diubah.
 */
export const MathNode = Node.create({
  name: "math",
  group: "inline",
  inline: true,
  atom: true,
  selectable: false,

  addAttributes() {
    return {
      segment: { default: null },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-type="math"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const segment = (HTMLAttributes as Record<string, unknown>)
      .segment as MathSegment | null;
    if (!segment) return ["span", { "data-type": "math" }, ""] as never;
    return segmentSpec(segment) as never;
  },
});

/**
 * Salin content_json materi dengan teks rumus menjadi node
 * rumus: pecahan "1/2"/"1 5/6", akar "√3/2"/"√(16/25)",
 * pangkat "a^m", subskrip "log_a". Teks di dalam blok kode
 * serta teks ber-mark kode/tautan dibiarkan apa adanya.
 * Dokumen asli tidak dimutasi.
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
    const segments = parseMathText(node.text);
    if (!segments.some((segment) => segment.type !== "text")) {
      return [node];
    }
    return segments
      .filter((segment) => segment.type !== "text" || segment.value !== "")
      .map((segment) =>
        segment.type === "text"
          ? { type: "text", text: segment.value, marks: node.marks }
          : { type: "math", attrs: { segment } },
      );
  };

  return walk(content);
}
