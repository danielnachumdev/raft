import { describe, expect, it } from "vitest";
import {
  ADMIN_ROLE_ID,
  bindingsWithoutRole,
  emptyRbacDocument,
  ensureAdminRole,
  isAdminRoleId,
  rbacDirty,
  removeBindingAt,
  removeRoleAt,
  upsertBinding,
  upsertRole,
} from "../../../src/features/rbac/rbacDocument.ts";

const WILDCARD_READ = "*:read";
const WILDCARD_WRITE = "*:write";

describe("rbacDocument", () => {
  it("ensureAdminRole locks admin wildcards first", () => {
    const doc = ensureAdminRole({
      version: 1,
      roles: [
        { id: "viewer", permissions: ["status:read"] },
        { id: "Admin", permissions: ["logs:read"] },
      ],
      bindings: [],
    });
    expect(doc.roles[0]?.id).toBe(ADMIN_ROLE_ID);
    expect(doc.roles[0]?.permissions).toEqual([WILDCARD_READ, WILDCARD_WRITE]);
    expect(doc.roles.length).toBe(2);
    expect(doc.roles[1]?.id).toBe("viewer");
  });

  it("refuses deleting the builtin admin role", () => {
    const roles = ensureAdminRole({
      version: 1,
      roles: [{ id: "viewer", permissions: [] }],
      bindings: [],
    }).roles;
    expect(removeRoleAt(roles, 0)).toBe(roles);
    expect(removeRoleAt(roles, 1).length).toBe(1);
    expect(isAdminRoleId("ADMIN")).toBe(true);
  });

  it("upsertRole updates custom roles only", () => {
    const roles = [
      { id: ADMIN_ROLE_ID, permissions: [WILDCARD_READ, WILDCARD_WRITE] },
      { id: "viewer", permissions: ["status:read"] },
    ];
    const next = upsertRole(
      roles,
      { id: "viewer", permissions: ["status:read", "logs:read"] },
      1,
    );
    expect(next[1]?.permissions).toEqual(["status:read", "logs:read"]);
    expect(upsertRole(roles, { id: "hacked", permissions: [] }, 0)).toEqual(roles);
  });

  it("rbacDirty compares form and yaml baselines", () => {
    const draft = {
      version: 1,
      roles: [{ id: ADMIN_ROLE_ID, permissions: [WILDCARD_READ, WILDCARD_WRITE] }],
      bindings: [],
    };
    const savedJson = JSON.stringify(draft);
    expect(rbacDirty({
        mode: "form",
        draft,
        savedJson,
        yamlText: "",
        yamlBaseline: "",
      })).toBe(false);
    expect(rbacDirty({
        mode: "yaml",
        draft,
        savedJson,
        yamlText: "version: 1\n",
        yamlBaseline: "version: 1\n",
      })).toBe(false);
    expect(rbacDirty({
        mode: "yaml",
        draft,
        savedJson,
        yamlText: "version: 2\n",
        yamlBaseline: "version: 1\n",
      })).toBe(true);
    expect(rbacDirty({
        mode: "form",
        draft: null,
        savedJson: "",
        yamlText: "",
        yamlBaseline: "",
      })).toBe(false);
  });

  it("emptyRbacDocument ships the builtin admin role", () => {
    const doc = emptyRbacDocument();
    expect(doc.roles[0]?.id).toBe(ADMIN_ROLE_ID);
    expect(doc.bindings).toEqual([]);
  });

  it("upsertRole appends unique custom roles and skips blanks", () => {
    const roles = [{ id: ADMIN_ROLE_ID, permissions: [WILDCARD_READ, WILDCARD_WRITE] }];
    expect(upsertRole(roles, { id: "  ", permissions: [] }, null)).toBe(roles);
    expect(upsertRole(roles, { id: ADMIN_ROLE_ID, permissions: [] }, null)).toBe(roles);
    const next = upsertRole(roles, { id: "viewer", permissions: ["status:read", "status:read"] }, null);
    expect(next[1]).toEqual({ id: "viewer", permissions: ["status:read"] });
    expect(upsertRole(next, { id: "viewer", permissions: ["logs:read"] }, null)).toEqual(next);
  });

  it("manages bindings and drops those for a removed role", () => {
    const added = upsertBinding([], { subject: "alice@example.com", role: " viewer " }, null);
    expect(added).toEqual([{ subject: "alice@example.com", role: "viewer" }]);
    expect(upsertBinding(added, { subject: "bob@example.com", role: "" }, null)).toBe(added);
    const updated = upsertBinding(added, { subject: "alice@example.com", role: "ops" }, 0);
    expect(updated[0]?.role).toBe("ops");
    expect(removeBindingAt(updated, 0)).toEqual([]);
    expect(bindingsWithoutRole(updated, "OPS")).toEqual([]);
  });
});
