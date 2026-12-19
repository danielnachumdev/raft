import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { PageHeader } from "../../src/app/PageHeader.tsx";
import { ExternalUrlLinks } from "../../src/shared/ExternalUrlLinks.tsx";
import { StatusBadge } from "../../src/features/status/StatusBadge.tsx";
import { RecommendationList } from "../../src/shared/recommendations/RecommendationList.tsx";
import { renderUi } from "../helpers/render.tsx";

describe("misc chrome", () => {
  it("renders crumbs, urls, badges, and recommendation apply", async () => {
    renderUi(
      <>
        <PageHeader
          title="Demo"
          subtitle="Hint"
          crumbs={[{ label: "Status", to: "/" }]}
        />
        <ExternalUrlLinks urls={["https://demo.example.com"]} />
        <StatusBadge value="running" />
        <RecommendationList
          items={[
            {
              id: "rec-1",
              title: "Open port 443",
              summary: "Permit HTTPS",
            },
          ]}
          onApply={() => undefined}
          onDismiss={async () => undefined}
        />
      </>,
      { rbac: false },
    );
    expect(screen.getByRole("heading", { name: "Demo" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Status" })).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "https://demo.example.com" })
        .getAttribute("href"),
    ).toBe("https://demo.example.com");
    expect(screen.getByTitle("Status: running")).toBeTruthy();
    expect(screen.getByText("Open port 443")).toBeTruthy();
  });
});
