/** MemoryRouter + optional RBAC wrap for SPA component tests. */

import { render, type RenderOptions } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { RbacProvider } from "../../src/features/rbac/RbacContext.tsx";

export type RenderUiOptions = Omit<RenderOptions, "wrapper"> & {
  route?: string;
  rbac?: boolean;
};

/** Render ``ui`` under MemoryRouter; RBAC session fetch is mocked by spaFetch. */
export function renderUi(ui: ReactElement, opts: RenderUiOptions = {}) {
  const { route = "/", rbac = true, ...rest } = opts;
  function Wrapper(props: { children: ReactNode }) {
    const inner = rbac ? (
      <RbacProvider>{props.children}</RbacProvider>
    ) : (
      props.children
    );
    return <MemoryRouter initialEntries={[route]}>{inner}</MemoryRouter>;
  }
  return render(ui, { wrapper: Wrapper, ...rest });
}
