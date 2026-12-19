import { describe, expect, it } from "vitest";
import {
  DEPLOY_STEPS,
  currentStep,
  stepState,
} from "../../../src/features/deploy/model/wizardSteps.ts";

describe("currentStep", () => {
  it("walks connect → pick → deploy → done", () => {
    expect(currentStep(false, null, null)).toBe(0);
    expect(currentStep(true, null, null)).toBe(1);
    expect(currentStep(true, { full_name: "demo-org/demo-api" }, null)).toBe(2);
    expect(currentStep(true, null, { status: "running" })).toBe(2);
    expect(currentStep(true, null, { status: "succeeded" })).toBe(DEPLOY_STEPS.length);
  });

  it("keeps a failed deploy on the deploy step", () => {
    expect(currentStep(true, null, { status: "failed" })).toBe(2);
  });
});

describe("stepState", () => {
  it("marks earlier steps done and later steps todo", () => {
    expect([0, 1, 2].map((i) => stepState(i, 1))).toEqual(["done", "current", "todo"]);
  });
});
