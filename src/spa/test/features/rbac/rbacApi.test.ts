import { afterEach, describe, expect, it } from "vitest";
import {
  decodeRbacYaml,
  encodeRbacYaml,
  getRbac,
  getRbacCatalog,
  putRbac,
  type RbacDocument,
} from "../../../src/features/rbac/rbacApi.ts";
import {
  installJsonFetch,
  jsonResponse,
  textResponse,
} from "../../helpers/jsonFetch.ts";

const doc: RbacDocument = {
  version: 1,
  roles: [{ id: "admin", permissions: ["*:read", "*:write"] }],
  bindings: [],
};

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("rbac API", () => {
  it("loads the document and catalog", async () => {
    const mock = installJsonFetch((url) => {
      if (url === "/api/rbac") return jsonResponse(doc);
      if (url === "/api/rbac/catalog") {
        return jsonResponse({ permissions: ["status:read"] });
      }
      throw new Error(url);
    });
    restore = mock.restore;
    expect(await getRbac()).toEqual(doc);
    expect(await getRbacCatalog()).toEqual(["status:read"]);
  });

  it("defaults a missing catalog to an empty list", async () => {
    const mock = installJsonFetch(() => jsonResponse({}));
    restore = mock.restore;
    expect(await getRbacCatalog()).toEqual([]);
  });

  it("puts the document and round-trips YAML", async () => {
    const mock = installJsonFetch((url, init) => {
      if (url === "/api/rbac" && init?.method === "PUT") {
        return jsonResponse({ document: doc });
      }
      if (url === "/api/rbac/yaml/encode") {
        return jsonResponse({ yaml: "version: 1\n", document: doc });
      }
      if (url === "/api/rbac/yaml/decode") {
        return jsonResponse({ document: doc });
      }
      throw new Error(`${url} ${init?.method}`);
    });
    restore = mock.restore;
    expect(await putRbac(doc)).toEqual({ document: doc });
    expect(await encodeRbacYaml(doc)).toEqual({
      yaml: "version: 1\n",
      document: doc,
    });
    expect(await decodeRbacYaml("version: 1\n")).toEqual({ document: doc });
  });

  it("throws detail or a labeled status", async () => {
    const detailed = installJsonFetch(() =>
      jsonResponse({ detail: "rbac locked" }, 403),
    );
    restore = detailed.restore;
    await expect(getRbac()).rejects.toThrow("rbac locked");
    detailed.restore();

    const unlabeled = installJsonFetch(() => textResponse("nope", 500));
    restore = unlabeled.restore;
    await expect(getRbac()).rejects.toThrow("rbac 500");
  });
});
