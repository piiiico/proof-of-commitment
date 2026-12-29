// 2026-12-29 06:01Z: Commit Pro emailed "chalk (npm): 76 → 54/100" while the
// live /api/score/npm/chalk said 76. The npm downloads fetch had failed in the
// monitoring scan, downloadMomentum scored 0 (exactly −22), and the scan both
// persisted the degraded score AND alerted the paying subscriber on a phantom
// drop. Two-layer guard: (1) suspicious-zero-downloads profiles are unscorable
// for monitoring; (2) any alert-worthy drop earns one confirmation re-score,
// keeping the higher result (component failures only ever lower a score).
//
// Run: bun test test/pro-monitoring-phantom-drop.test.ts
import { test, expect } from "bun:test";
import { monitoringScoreFromNpmProfile, needsConfirmationRescore, pickConfirmedScore } from "../src/backend/worker.ts";

// chalk as scored in the degraded 06:00Z scan: downloads fetch failed → 0
const chalkDegraded = { commitmentScore: 54, recentWeeklyDownloads: 0, versionCount: 46, ageYears: 13.4, maintainerCount: 1 };
// chalk as scored with live data
const chalkHealthy = { commitmentScore: 76, recentWeeklyDownloads: 536_839_156, versionCount: 46, ageYears: 13.4, maintainerCount: 1 };

test("degraded scan (0 downloads on mature package) is unscorable, not a 54", () => {
  const r = monitoringScoreFromNpmProfile(chalkDegraded);
  expect(r.score).toBeNull();
  expect(r.weekly_dl).toBeNull();
});

test("live data scores normally (positive control)", () => {
  const r = monitoringScoreFromNpmProfile(chalkHealthy);
  expect(r.score).toBe(76);
  expect(r.weekly_dl).toBe(536_839_156);
});

test("young package with genuinely 0 downloads still scores", () => {
  const r = monitoringScoreFromNpmProfile({ commitmentScore: 18, recentWeeklyDownloads: 0, versionCount: 3, ageYears: 0.2, maintainerCount: 1 });
  expect(r.score).toBe(18);
});

test("≥10-pt drop triggers confirmation; small wobble does not", () => {
  expect(needsConfirmationRescore(54, 76, "HEALTHY", "MODERATE")).toBe(true);
  expect(needsConfirmationRescore(73, 76, "HEALTHY", "HEALTHY")).toBe(false);
  expect(needsConfirmationRescore(null, 76, "HEALTHY", "UNKNOWN")).toBe(false);
  expect(needsConfirmationRescore(54, null, null, "MODERATE")).toBe(false);
});

test("fresh CRITICAL crossing triggers confirmation even under 10 pts", () => {
  expect(needsConfirmationRescore(38, 45, "MODERATE", "CRITICAL")).toBe(true);
  expect(needsConfirmationRescore(38, 45, "CRITICAL", "CRITICAL")).toBe(false);
});

test("confirmation keeps the higher score — transient failure doesn't alert", () => {
  const first = { score: 54, weekly_dl: 0, maintainers: 1 };
  const rescore = { score: 76, weekly_dl: 536_839_156, maintainers: 1 };
  expect(pickConfirmedScore(first, rescore).score).toBe(76);
  // real drop reproduces → stays dropped
  expect(pickConfirmedScore(first, { score: 53, weekly_dl: 1000, maintainers: 1 }).score).toBe(54);
  // rescore itself degraded-null → keep first run
  expect(pickConfirmedScore(first, { score: null, weekly_dl: null, maintainers: 1 }).score).toBe(54);
  // first run unscorable, rescore live → rescore wins
  expect(pickConfirmedScore({ score: null, weekly_dl: null, maintainers: 1 }, rescore).score).toBe(76);
});
