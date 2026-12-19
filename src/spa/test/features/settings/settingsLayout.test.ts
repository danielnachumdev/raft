import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  sectionOff,
  settingsDirty,
  settingsNavIds,
  SETTINGS_NAV_GROUPS,
} from "../../../src/features/settings/settingsLayout.ts";
import type { SettingsDocument } from "../../../src/features/settings/settingsApi.ts";

const sectionsDir = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../src/features/settings/sections",
);

const doc = (interval: number) =>
  ({ metrics: { interval } }) as unknown as SettingsDocument;

describe("settingsDirty", () => {
  const saved = JSON.stringify(doc(60));

  it("is clean before the document loads", () => {
    expect(settingsDirty({ mode: "form", draft: null, savedJson: "", yamlText: "", yamlBaseline: "" })).toBe(false);
  });

  it("tracks form edits against the saved document", () => {
    const base = { mode: "form" as const, savedJson: saved, yamlText: "", yamlBaseline: "" };
    expect(settingsDirty({ ...base, draft: doc(60) })).toBe(false);
    expect(settingsDirty({ ...base, draft: doc(90) })).toBe(true);
  });

  it("in YAML mode counts text edits and carried-over form edits", () => {
    const base = { mode: "yaml" as const, savedJson: saved, yamlBaseline: "a: 1\n" };
    expect(settingsDirty({ ...base, draft: doc(60), yamlText: "a: 1\n" })).toBe(false);
    expect(settingsDirty({ ...base, draft: doc(60), yamlText: "a: 2\n" })).toBe(true);
    expect(settingsDirty({ ...base, draft: doc(90), yamlText: "a: 1\n" })).toBe(true);
  });
});

describe("settings section index", () => {
  it("links only to SectionCard ids that exist", () => {
    const sources = readdirSync(sectionsDir)
      .filter((name) => name.endsWith(".tsx"))
      .map((name) => readFileSync(join(sectionsDir, name), "utf8"))
      .join("\n");
    for (const id of settingsNavIds()) {
      expect(sources, id).toMatch(new RegExp(`id="${id}"`));
    }
  });

  it("has unique ids across groups", () => {
    const ids = settingsNavIds();
    expect(new Set(ids).size).toBe(ids.length);
    expect(SETTINGS_NAV_GROUPS.every((g) => g.items.length > 0)).toBeTruthy();
  });

  it("marks toggle-able sections off only when explicitly disabled", () => {
    const healing = { id: "settings-healing", label: "Healing", key: "healing" };
    const logging = { id: "settings-logging", label: "Logging" };
    expect(sectionOff(healing, { healing: false })).toBe(true);
    expect(sectionOff(healing, { healing: true })).toBe(false);
    expect(sectionOff(healing, {})).toBe(false);
    expect(sectionOff(logging, { logging: false })).toBe(false);
  });
});
