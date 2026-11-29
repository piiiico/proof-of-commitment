import { describe, expect, test } from "bun:test";
import { latestReleaseStagedApprover } from "../src/backend/npm";

// Live registry packuments: cross-spawn stages from a local `npm run release` (no workflow),
// so only the registry's _npmUser.approver reveals it. lodash latest was published directly.
const fetchPkg = async (name: string) =>
  (await fetch(`https://registry.npmjs.org/${name}`, { signal: AbortSignal.timeout(15000) })).json() as any;

describe("latestReleaseStagedApprover (live registry)", () => {
  test("cross-spawn latest carries an approver", async () => {
    expect(latestReleaseStagedApprover(await fetchPkg("cross-spawn"))).toBe("satazor");
  }, 20000);
  test("lodash latest has none (directly published)", async () => {
    const pkg = await fetchPkg("lodash");
    expect(Object.keys(pkg.versions).length).toBeGreaterThan(50); // floor: packument parsed
    expect(latestReleaseStagedApprover(pkg)).toBeNull();
  }, 20000);
});
