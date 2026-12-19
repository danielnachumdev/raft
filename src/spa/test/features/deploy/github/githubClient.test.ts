import { afterEach, describe, expect, it } from "vitest";
import { appResourceCache } from "../../../../src/shared/cache/index.ts";
import {
  deleteGithubAccount,
  fetchDeployJob,
  fetchGithubRepos,
  fetchGithubSession,
  logoutGithub,
  saveGithubConfig,
  startGithubDeploy,
} from "../../../../src/features/deploy/github/client.ts";
import {
  installJsonFetch,
  jsonResponse,
} from "../../../helpers/jsonFetch.ts";

const session = {
  authenticated: false,
  active_account_id: null,
  accounts: [],
};

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
  appResourceCache.clear();
});

describe("github client remaining operations", () => {
  it("refreshes session and repos, then logs out and deletes an account", async () => {
    const mock = installJsonFetch((url, init) => {
      const method = (init?.method ?? "GET").toUpperCase();
      if (url === "/api/github/session") return jsonResponse({ ...session, authenticated: true });
      if (url === "/api/github/repos") return jsonResponse({ repos: [{ full_name: "org/demo" }] });
      if (url === "/api/github/logout" && method === "POST") return jsonResponse(session);
      if (url === "/api/github/accounts/acct-a" && method === "DELETE") {
        return jsonResponse(session);
      }
      throw new Error(`${url} ${method}`);
    });
    restore = mock.restore;
    await fetchGithubSession();
    await fetchGithubSession({ refresh: true });
    await fetchGithubRepos();
    await fetchGithubRepos({ refresh: true });
    expect(mock.calls.filter((c) => c.url === "/api/github/session").length).toBe(2);
    expect(await logoutGithub()).toEqual(session);
    expect(await deleteGithubAccount("acct-a")).toEqual(session);
  });

  it("saves config and starts or polls a deploy job", async () => {
    const job = { id: "job-1", status: "queued" };
    const mock = installJsonFetch((url, init) => {
      const method = (init?.method ?? "GET").toUpperCase();
      if (url === "/api/github/config" && method === "POST") {
        return jsonResponse({ configured: true, clientId: "cid" });
      }
      if (url === "/api/github/deploy" && method === "POST") {
        expect(JSON.parse(String(init?.body)).manifest_path).toBe(".raft/app.yaml");
        return jsonResponse(job);
      }
      if (url === "/api/github/deploy/job-1") return jsonResponse(job);
      throw new Error(`${url} ${method}`);
    });
    restore = mock.restore;
    expect(
      await saveGithubConfig({ clientId: "cid", clientSecret: "secret" }),
    ).toEqual({ configured: true, clientId: "cid" });
    expect(await startGithubDeploy("org/demo", "main", "  ")).toEqual(job);
    expect(await fetchDeployJob("job-1")).toEqual(job);
  });

  it("throws API details on failed github calls", async () => {
    const mock = installJsonFetch(() =>
      jsonResponse({ detail: "github down" }, 502),
    );
    restore = mock.restore;
    await expect(fetchGithubSession({ refresh: true })).rejects.toThrow(
      "github down",
    );
    await expect(startGithubDeploy("org/demo", "main")).rejects.toThrow(
      "github down",
    );
    await expect(fetchDeployJob("job-1")).rejects.toThrow("github down");
  });

  it("treats a missing repos array as empty", async () => {
    const mock = installJsonFetch(() => jsonResponse({}));
    restore = mock.restore;
    expect(await fetchGithubRepos({ refresh: true })).toEqual([]);
  });
});
