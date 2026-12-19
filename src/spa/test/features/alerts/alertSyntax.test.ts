import { describe, expect, it } from "vitest";
import {
  alertDocumentJson,
  alertDocumentYaml,
} from "../../../src/features/alerts/alertDocumentYaml.ts";
import {
  ALERT_EXAMPLES_GITHUB_URL,
  ALERT_SYNTAX_EXAMPLE,
} from "../../../src/features/alerts/alertSyntaxExamples.ts";

describe("alert syntax guide helpers", () => {
  it("dumps the demo document as YAML with rule ids", () => {
    const yaml = alertDocumentYaml(ALERT_SYNTAX_EXAMPLE);
    expect(yaml).toMatch(/^version: 1$/m);
    expect(yaml).toMatch(/id: demo-api-5xx-rate/);
    expect(yaml).toMatch(/signal: metrics\.http/);
    expect(yaml).toMatch(/target: demo-api/);
    expect(yaml).not.toMatch(/ops@|192\.168\.|token/i);
  });

  it("dumps the demo document as pretty JSON", () => {
    const json = alertDocumentJson(ALERT_SYNTAX_EXAMPLE);
    const parsed = JSON.parse(json) as typeof ALERT_SYNTAX_EXAMPLE;
    expect(parsed.version).toBe(1);
    expect(parsed.rules[0]?.id).toBe("demo-api-5xx-rate");
    const condition = parsed.rules[1]?.condition;
    expect(
      condition && "signal" in condition ? condition.signal : null,
    ).toBe("control.container_status");
  });

  it("points at the checked-in examples tree", () => {
    expect(ALERT_EXAMPLES_GITHUB_URL).toMatch(/examples\/alerts$/);
  });
});
