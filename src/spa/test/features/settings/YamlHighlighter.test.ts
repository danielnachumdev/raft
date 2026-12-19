import { describe, expect, it } from "vitest";
import { YamlHighlighter } from "../../../src/features/settings/YamlHighlighter.ts";

const yh = new YamlHighlighter();

describe("YamlHighlighter", () => {
  it("highlights keys, scalars, and comments", () => {
    const html = yh.highlightHtml(
      [
        "# demo host settings",
        "logging:",
        "  level: info  # host log",
        "edge:",
        '  publicHost: "ops.example.com"',
        "  enabled: true",
        "  port: 443",
        "  empty: null",
        "  - demo-api",
      ].join("\n"),
    );
    expect(html).toMatch(/class="yh-comment"># demo host settings</);
    expect(html).toMatch(/class="yh-key">logging</);
    expect(html).toMatch(/class="yh-key">level</);
    expect(html).toMatch(/class="yh-string">info</);
    expect(html).toMatch(/class="yh-comment"># host log</);
    expect(html).toMatch(/class="yh-string">&quot;ops\.example\.com&quot;</);
    expect(html).toMatch(/class="yh-bool">true</);
    expect(html).toMatch(/class="yh-number">443</);
    expect(html).toMatch(/class="yh-null">null</);
    expect(html).toMatch(/class="yh-punct">- /);
    expect(html).toMatch(/class="yh-string">demo-api</);
  });

  it("escapes HTML in source text", () => {
    const html = yh.highlightHtml('note: "<script>&"</script>"');
    expect(html.includes("<script>")).toBe(false);
    expect(html).toMatch(/&lt;script&gt;/);
    expect(html).toMatch(/&amp;/);
  });

  it("round-trips token text to the original source", () => {
    const source = "a: 1\n# c\nb: 'x'\n";
    expect(yh.tokenize(source).map((t) => t.text).join("")).toBe(source);
  });
});
