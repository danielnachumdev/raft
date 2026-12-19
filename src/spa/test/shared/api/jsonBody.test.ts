import { describe, expect, it } from "vitest";
import { detailFromBody, readJsonBody } from "../../../src/shared/api/http.ts";
import { jsonResponse, textResponse } from "../../helpers/jsonFetch.ts";

describe("readJsonBody", () => {
  it("parses JSON and returns null for non-JSON bodies", async () => {
    expect(await readJsonBody(jsonResponse({ ok: true }))).toEqual({ ok: true });
    expect(await readJsonBody(textResponse("not-json"))).toBe(null);
  });
});

describe("detailFromBody", () => {
  it("reads a trimmed string detail and ignores other shapes", () => {
    expect(detailFromBody({ detail: "  disk full  " })).toBe("disk full");
    expect(detailFromBody({ detail: "   " })).toBe(null);
    expect(detailFromBody({ detail: 12 })).toBe(null);
    expect(detailFromBody(null)).toBe(null);
    expect(detailFromBody("nope")).toBe(null);
  });
});
