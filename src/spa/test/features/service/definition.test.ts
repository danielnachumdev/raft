import { describe, expect, it } from "vitest";
import { YamlHighlighter } from "../../../src/features/settings/YamlHighlighter.ts";

describe("service definition YAML display", () => {
  it("highlights applied App manifest keys for Definition panel", () => {
    const yaml = [
      "apiVersion: raft/v1",
      "kind: App",
      "metadata:",
      "  name: demo-api",
      "spec:",
      "  publicHost: demo-api.test",
      "  tls: off",
    ].join("\n");
    const html = new YamlHighlighter().highlightHtml(yaml);
    expect(html).toMatch(/class="yh-key">apiVersion</);
    expect(html).toMatch(/class="yh-key">name</);
    expect(html).toMatch(/demo-api/);
  });
});
