import { afterEach, describe, expect, it } from "vitest";
import {
  decodeSettingsYaml,
  encodeSettingsYaml,
  fetchSettings,
  fetchSettingsYaml,
  putSettings,
  putSettingsYaml,
  type SettingsDocument,
} from "../../../src/features/settings/settingsApi.ts";
import {
  installJsonFetch,
  jsonResponse,
  textResponse,
} from "../../helpers/jsonFetch.ts";

const document = { logging: { level: "INFO" } } as unknown as SettingsDocument;
const payload = {
  path: "/tmp/settings.yaml",
  document,
  sections: [],
  notes: [],
  yaml: "logging: {}\n",
};

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("settings API", () => {
  it("loads, saves, and converts YAML", async () => {
    const mock = installJsonFetch((url, init) => {
      const method = (init?.method ?? "GET").toUpperCase();
      if (url === "/api/settings" && method === "GET") return jsonResponse(payload);
      if (url === "/api/settings" && method === "PUT") return jsonResponse(payload);
      if (url === "/api/settings/yaml" && method === "GET") return jsonResponse(payload);
      if (url === "/api/settings/yaml" && method === "PUT") return jsonResponse(payload);
      if (url === "/api/settings/yaml/encode") {
        return jsonResponse({ yaml: payload.yaml, document, sections: [] });
      }
      if (url === "/api/settings/yaml/decode") {
        return jsonResponse({ document, sections: [] });
      }
      throw new Error(`${url} ${method}`);
    });
    restore = mock.restore;
    expect(await fetchSettings()).toEqual(payload);
    expect(await putSettings(document)).toEqual(payload);
    expect(await fetchSettingsYaml()).toEqual(payload);
    expect(await putSettingsYaml(payload.yaml)).toEqual(payload);
    expect((await encodeSettingsYaml(document)).yaml).toBe(payload.yaml);
    expect((await decodeSettingsYaml(payload.yaml)).document).toEqual(document);
  });

  it("throws detail or a labeled status", async () => {
    const detailed = installJsonFetch(() =>
      jsonResponse({ detail: "settings locked" }, 403),
    );
    restore = detailed.restore;
    await expect(fetchSettings()).rejects.toThrow("settings locked");
    detailed.restore();

    const unlabeled = installJsonFetch(() => textResponse("x", 500));
    restore = unlabeled.restore;
    await expect(fetchSettings()).rejects.toThrow("settings 500");
  });
});
