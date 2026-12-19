import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  downloadBlob,
  downloadTextFile,
} from "../../../../src/features/trends/export/downloadFile.ts";

const clicks: { href: string; download: string }[] = [];
const revoked: string[] = [];
let previousDocument: unknown;
let previousCreate: typeof URL.createObjectURL;
let previousRevoke: typeof URL.revokeObjectURL;

beforeEach(() => {
  clicks.length = 0;
  revoked.length = 0;
  previousDocument = (globalThis as { document?: unknown }).document;
  previousCreate = URL.createObjectURL;
  previousRevoke = URL.revokeObjectURL;
  URL.createObjectURL = () => "blob:demo";
  URL.revokeObjectURL = (url: string) => {
    revoked.push(url);
  };
  (globalThis as { document: unknown }).document = {
    createElement: () => {
      const anchor = {
        href: "",
        download: "",
        click() {
          clicks.push({ href: anchor.href, download: anchor.download });
        },
      };
      return anchor;
    },
  };
});

afterEach(() => {
  (globalThis as { document?: unknown }).document = previousDocument;
  URL.createObjectURL = previousCreate;
  URL.revokeObjectURL = previousRevoke;
});

describe("download helpers", () => {
  it("downloads a blob and revokes the object URL", () => {
    downloadBlob(new Blob(["hi"]), "raft-trends-cpu.csv");
    expect(clicks).toEqual([
      { href: "blob:demo", download: "raft-trends-cpu.csv" },
    ]);
    expect(revoked).toEqual(["blob:demo"]);
  });

  it("wraps text as a blob download", () => {
    downloadTextFile("a,b\n", "graph.csv", "text/csv;charset=utf-8");
    expect(clicks[0]?.download).toBe("graph.csv");
  });
});
