import { describe, expect, it } from "vitest";
import {
  attachTreeDepths,
  orderByDependsTree,
} from "../../../src/features/status/model/statusDependsTree.ts";
import { statusRow } from "../../helpers/statusRow.ts";

const db = statusRow({ service: "demo-db", name: "demo-db" });
const api = statusRow({
  service: "demo-api",
  name: "demo-api",
  depends_on: ["demo-db", "missing"],
});
const web = statusRow({
  service: "demo-web",
  name: "demo-web",
  depends_on: ["demo-api"],
});

describe("orderByDependsTree", () => {
  it("nests dependencies under the parent that declares them", () => {
    const ordered = orderByDependsTree([web, api, db]);
    expect(ordered.map((r) => r.service)).toEqual([
      "demo-web",
      "demo-api",
      "demo-db",
    ]);
    expect(ordered.map((r) => r.treeDepth)).toEqual([0, 1, 2]);
  });

  it("keeps unclaimed rows and still assigns depths", () => {
    const orphan = statusRow({ service: "demo-cache", name: "demo-cache" });
    const ordered = orderByDependsTree([api, db, orphan]);
    expect(ordered.map((r) => `${r.service}:${r.treeDepth}`)).toEqual([
      "demo-api:0",
      "demo-db:1",
      "demo-cache:0",
    ]);
  });
});

describe("attachTreeDepths", () => {
  it("preserves caller order while attaching depths", () => {
    const attached = attachTreeDepths([db, api, web]);
    expect(attached.map((r) => r.service)).toEqual([
      "demo-db",
      "demo-api",
      "demo-web",
    ]);
    expect(attached.find((r) => r.service === "demo-db")?.treeDepth).toBe(2);
  });
});
