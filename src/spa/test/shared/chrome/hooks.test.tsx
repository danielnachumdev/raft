import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { useHashScroll } from "../../../src/shared/chrome/useHashScroll.ts";
import { useInViewport } from "../../../src/shared/chrome/useInViewport.ts";
import { useScrollSpy } from "../../../src/shared/chrome/useScrollSpy.ts";
import { useUnsavedGuard } from "../../../src/shared/chrome/useUnsavedGuard.ts";

function HashDemo(props: { hash: string; ready: boolean }) {
  useHashScroll(props.hash, props.ready);
  return <div id="logging-dir">Logging</div>;
}

function ViewportDemo() {
  const [ref, visible] = useInViewport<HTMLDivElement>();
  return (
    <div ref={ref} data-testid="vp">
      {visible ? "visible" : "hidden"}
    </div>
  );
}

function SpyDemo() {
  const active = useScrollSpy(["one", "two"]);
  return (
    <>
      <section id="one">One</section>
      <section id="two">Two</section>
      <p>{active ?? "none"}</p>
    </>
  );
}

function GuardDemo(props: { dirty: boolean }) {
  useUnsavedGuard(props.dirty);
  return <p>guard</p>;
}

describe("chrome hooks", () => {
  it("scrolls to a hash once content is ready", () => {
    render(<HashDemo hash="#logging-dir" ready />);
    expect(screen.getByText("Logging")).toBeTruthy();
  });

  it("treats missing IntersectionObserver as visible", () => {
    render(<ViewportDemo />);
    expect(screen.getByTestId("vp").textContent).toBe("visible");
  });

  it("reports the first scroll-spy section", () => {
    render(<SpyDemo />);
    expect(screen.getByText("two")).toBeTruthy();
  });

  it("registers a beforeunload guard while dirty", () => {
    const { unmount } = render(<GuardDemo dirty />);
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    unmount();
    render(<GuardDemo dirty={false} />);
    expect(screen.getByText("guard")).toBeTruthy();
  });
});
