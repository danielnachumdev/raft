import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LogViewer } from "../../../src/features/logs/LogViewer.tsx";
import { ServiceLogs } from "../../../src/features/logs/ServiceLogs.tsx";
import { renderUi } from "../../helpers/render.tsx";
import { afterEach } from "vitest";
import { installSpaFetch } from "../../helpers/spaFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("LogViewer", () => {
  it("shows connecting, lines, filter empty, and expand", async () => {
    const user = userEvent.setup();
    const { rerender } = renderUi(
      <LogViewer
        title="Logs"
        overlayTitle="Logs — demo-api"
        text=""
        busy
        error={null}
        connectingLabel="Connecting…"
        controls={null}
      />,
      { rbac: false },
    );
    expect(screen.getByText("Connecting…")).toBeTruthy();

    rerender(
      <LogViewer
        title="Logs"
        overlayTitle="Logs — demo-api"
        text={"demo-api ready\nERROR boom\n"}
        busy={false}
        error={null}
        connectingLabel="Connecting…"
        controls={null}
      />,
    );
    expect(await screen.findByText("demo-api ready")).toBeTruthy();
    await user.type(screen.getByLabelText("Filter value 1"), "nomatch");
    expect(await screen.findByText("No lines match this filter.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Expand" }));
    expect(screen.getByRole("button", { name: "Collapse" })).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Expand" })).toBeTruthy();
  });

  it("shows an error alert", () => {
    renderUi(
      <LogViewer
        title="Logs"
        overlayTitle="Logs"
        text=""
        busy={false}
        error="Failed to load logs."
        connectingLabel="Loading logs…"
        controls={null}
      />,
      { rbac: false },
    );
    expect(screen.getByRole("alert").textContent).toContain("Failed to load logs.");
  });
});

describe("ServiceLogs snapshot", () => {
  it("loads retained logs when the service is stopped", async () => {
    restore = installSpaFetch().restore;
    renderUi(<ServiceLogs service="demo-api" running={false} />);
    expect(await screen.findByText("demo-api ready")).toBeTruthy();
    expect(screen.getByLabelText("Follow")).toBeTruthy();
  });
});
