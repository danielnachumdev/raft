import { describe, expect, it } from "vitest";
import {
  filterGithubRepos,
  type GithubRepo,
} from "../../../../src/features/deploy/github/index.ts";

function repo(fullName: string): GithubRepo {
  const [owner, name] = fullName.split("/", 2);
  return {
    full_name: fullName,
    name: name || fullName,
    owner: owner || "",
    private: false,
    default_branch: "main",
    html_url: `https://github.com/${fullName}`,
  };
}

describe("filterGithubRepos", () => {
  const repos = [
    repo("demo-org/demo-api"),
    repo("demo-org/other"),
    repo("demo-user/http-only-site"),
  ];

  it("returns all repos when query is empty", () => {
    expect(filterGithubRepos(repos, "").length).toBe(3);
    expect(filterGithubRepos(repos, "   ").length).toBe(3);
  });

  it("filters by owner or name substring", () => {
    expect(filterGithubRepos(repos, "demo-api").map((r) => r.full_name)).toEqual(["demo-org/demo-api"]);
    expect(filterGithubRepos(repos, "DEMO-ORG").map((r) => r.full_name)).toEqual(["demo-org/demo-api", "demo-org/other"]);
  });

  it("returns empty when nothing matches", () => {
    expect(filterGithubRepos(repos, "nope")).toEqual([]);
  });
});
