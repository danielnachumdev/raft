import { describe, expect, it } from "vitest";
import {
  canSendTest,
  coerceFieldValue,
  fieldStateFromSettings,
  formatSettingsJson,
  isEmptyStrategyCatalog,
  isSecretMask,
  parseSettingsJson,
  sendTestDisabledReason,
  settingsFromFieldState,
  strategyFields,
  strategyLabel,
  strategyTypeIds,
} from "../../../src/features/notifications/notificationsHelpers.ts";
import { SECRET_MASK } from "../../../src/features/notifications/notificationsApi.ts";

const whatsapp = {
  type_id: "whatsapp",
  label: "WhatsApp (GREEN-API)",
  fields: [
    {
      key: "apiUrl",
      label: "API URL",
      kind: "url",
      required: true,
    },
    {
      key: "apiTokenInstance",
      label: "API token",
      kind: "secret",
      required: true,
    },
    {
      key: "timeoutSeconds",
      label: "Timeout",
      kind: "number",
      required: false,
    },
    {
      key: "allowInsecureHttp",
      label: "Allow HTTP",
      kind: "checkbox",
      required: false,
    },
  ],
};

describe("isEmptyStrategyCatalog", () => {
  it("is true for an empty strategies list", () => {
    expect(isEmptyStrategyCatalog([])).toBe(true);
  });

  it("is false when a type is registered", () => {
    expect(isEmptyStrategyCatalog([{ type_id: "webhook" }])).toBe(false);
  });
});

describe("strategyTypeIds / label / fields", () => {
  it("maps catalog entries without inventing types", () => {
    expect(strategyTypeIds([{ type_id: "webhook" }, { type_id: "email" }])).toEqual(["webhook", "email"]);
  });

  it("uses catalog labels and fields when present", () => {
    expect(strategyLabel([whatsapp], "whatsapp")).toBe("WhatsApp (GREEN-API)");
    expect(strategyLabel([{ type_id: "x" }], "x")).toBe("x");
    expect(strategyFields([whatsapp], "whatsapp").length).toBe(4);
    expect(strategyFields([{ type_id: "x" }], "x")).toEqual([]);
  });
});

describe("settings JSON", () => {
  it("formats and parses an opaque object", () => {
    const settings = { url: "https://hooks.example.invalid/x", token: SECRET_MASK };
    const text = formatSettingsJson(settings);
    expect(text).toMatch(/hooks\.example\.invalid/);
    expect(parseSettingsJson(text)).toEqual(settings);
  });

  it("treats blank settings text as empty object", () => {
    expect(parseSettingsJson("  ")).toEqual({});
  });

  it("rejects non-object JSON", () => {
    expect(() => parseSettingsJson("[]")).toThrow(/JSON object/);
  });
});

describe("typed field state", () => {
  it("builds settings from form values and seeds from redacted settings", () => {
    const settings = settingsFromFieldState(whatsapp.fields, {
      apiUrl: "https://api.green-api.com",
      apiTokenInstance: SECRET_MASK,
      timeoutSeconds: "10",
      allowInsecureHttp: "true",
    });
    expect(settings).toEqual({
      apiUrl: "https://api.green-api.com",
      apiTokenInstance: SECRET_MASK,
      timeoutSeconds: 10,
      allowInsecureHttp: true,
    });
    const seeded = fieldStateFromSettings(whatsapp.fields, {
      apiUrl: "https://api.green-api.com",
      apiTokenInstance: SECRET_MASK,
      allowInsecureHttp: true,
    });
    expect(seeded.apiTokenInstance).toBe(SECRET_MASK);
    expect(seeded.allowInsecureHttp).toBe("true");
    expect(seeded.timeoutSeconds).toBe("");
  });

  it("rejects non-numeric number fields", () => {
    expect(() => coerceFieldValue("number", "x")).toThrow(/numeric/);
  });
});

describe("canSendTest / sendTestDisabledReason", () => {
  it("allows send-test when the type is in the catalog", () => {
    expect(canSendTest([{ type_id: "webhook" }], "webhook")).toBe(true);
    expect(sendTestDisabledReason([{ type_id: "email" }], "webhook")).toMatch(/not in the strategy catalog/i);
  });

  it("rejects empty type and empty catalog", () => {
    expect(canSendTest([{ type_id: "webhook" }], "")).toBe(false);
    expect(sendTestDisabledReason([], "webhook")).toMatch(/No notification strategies/i);
  });
});

describe("isSecretMask", () => {
  it("detects the redaction mask only", () => {
    expect(isSecretMask(SECRET_MASK)).toBe(true);
    expect(isSecretMask("cleartext")).toBe(false);
  });
});
