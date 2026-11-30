import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const context = vm.createContext({ console });
vm.runInContext(await readFile("roster-engine.js", "utf8"), context);
vm.runInContext(await readFile("historical-rosters.js", "utf8"), context);
const generate = context.RosterEngine.generate;
const hasScheduleConflict = context.RosterEngine.hasScheduleConflict;
const hasConsecutiveSaturday = context.RosterEngine.hasConsecutiveSaturday;
const people = Array.from({ length: 22 }, (_, index) => `EMP${String(index + 1).padStart(3, "0")}`);

assert.equal(hasScheduleConflict([{ date: "2026-08-02", assigned: ["EMP001"] }], "EMP001", "2026-08-08"), true, "Sunday followed by next Saturday must be blocked");
assert.equal(hasScheduleConflict([{ date: "2026-08-08", assigned: ["EMP001"] }], "EMP001", "2026-08-02"), true, "Reverse validation must also catch Sunday-next-Saturday conflict");
assert.equal(hasScheduleConflict([{ date: "2026-08-01", assigned: ["EMP001"] }], "EMP001", "2026-08-09"), false, "Saturday followed by next Sunday is allowed because Sunday between them is off");
assert.equal(hasScheduleConflict([{ date: "2026-08-01", assigned: ["EMP001"] }], "EMP001", "2026-08-08"), false, "Consecutive Saturdays are allowed only as a soft fallback");
assert.equal(hasConsecutiveSaturday([{ date: "2026-08-01", assigned: ["EMP001"] }], "EMP001", "2026-08-08"), true, "Consecutive Saturdays remain detectable as a soft burden rule");

const previous = { assignments: [
  { assigned: ["EMP001", "EMP002"] },
  { assigned: ["EMP001", "EMP003"] },
] };
const alternating = generate({ people, monthDate: new Date(2026, 7, 1), availability: {}, submissions: {}, rosters: { "2026-07": previous } });
assert.equal(alternating.targetLoad.EMP001, 1);
assert.equal(alternating.targetLoad.EMP002, 2);
assert.equal(alternating.targetLoad.EMP007, 2);

const julyReference = context.HISTORICAL_ROSTERS["2026-07"];
const fromJulyReference = generate({ people, monthDate: new Date(2026, 7, 1), availability: {}, submissions: {}, rosters: { "2026-07": julyReference } });
assert.equal(fromJulyReference.targetLoad.EMP001, 1, "EMP001 worked twice in July, so August target should be one shift");

for (const row of alternating.assignments) assert.equal(new Set(row.assigned).size, row.assigned.length);
for (const code of people) assert.ok(alternating.monthlyLoad[code] >= 1, `${code} must receive monthly coverage`);
for (const row of alternating.assignments) for (const code of row.assigned) assert.equal(hasScheduleConflict(alternating.assignments, code, row.date, row.date), false);

const fullTeam = Array.from({ length: 22 }, (_, index) => `EMP${String(index + 1).padStart(3, "0")}`);
const date = "2026-08-01", availability = {}, submissions = {};
for (const [index, code] of fullTeam.entries()) {
  availability[code] = { "2026-08": { [date]: true } };
  submissions[code] = { "2026-08": { savedAt: new Date(Date.UTC(2026, 6, 1, 0, index)).toISOString() } };
}
const overridden = generate({ people: fullTeam, monthDate: new Date(2026, 7, 1), availability, submissions, rosters: {} });
assert.equal(overridden.assignments[0].overrides.length, 4);
const overrideTimes = overridden.assignments[0].overrides.map((item) => new Date(item.submittedAt).getTime());
assert.deepEqual(overrideTimes, overrideTimes.slice().sort((a, b) => b - a));
for (const row of overridden.assignments) assert.equal(new Set(row.assigned).size, row.assigned.length);
for (const code of fullTeam) assert.ok(overridden.monthlyLoad[code] >= 1, `${code} must receive monthly coverage`);
for (const code of fullTeam) assert.ok(overridden.monthlyLoad[code] <= 2, `${code} must not receive more than two monthly shifts`);
for (const row of overridden.assignments) for (const code of row.assigned) assert.equal(hasScheduleConflict(overridden.assignments, code, row.date, row.date), false);

const basicPeople = Array.from({ length: 20 }, (_, index) => `EMP${String(index + 1).padStart(3, "0")}`);
const signaturePeople = ["SIG001", "SIG002", "SIG003", "SIG004"];
const splitSignatureWorkingDates = {
  SIG001: { "2026-08-02": true, "2026-08-08": true, "2026-08-16": true },
  SIG002: { "2026-08-09": true, "2026-08-17": true, "2026-08-23": true },
  SIG003: { "2026-08-03": true, "2026-08-22": true },
  SIG004: { "2026-08-10": true, "2026-08-30": true }
};
const splitRoster = generate({ people: [...basicPeople, ...signaturePeople], signaturePeople, signatureWorkingDates: splitSignatureWorkingDates, monthDate: new Date(2026, 7, 1), availability: {}, submissions: {}, rosters: {} });
for (const row of splitRoster.assignments) {
  const date = new Date(`${row.date}T12:00:00`);
  const basicAssigned = row.assigned.filter((code) => code.startsWith("EMP"));
  const signatureAssigned = row.assigned.filter((code) => code.startsWith("SIG") || code === "Different team");
  assert.equal(signatureAssigned.length, 1, `${row.date} must have exactly one signature engineer when exactly one direct entry is provided`);
  assert.equal(signatureAssigned[0] === "Different team" || Boolean(splitSignatureWorkingDates[signatureAssigned[0]]?.[row.date]), true, `${row.date} signature assignment must come from direct submitted dates or the external team fallback`);
  assert.equal(basicAssigned.length, date.getDay() === 6 ? 4 : 3, `${row.date} must have the expected basic engineer count`);
  assert.equal(row.assigned.length, date.getDay() === 6 ? 5 : 4);
}
for (const code of signaturePeople) assert.ok(splitRoster.monthlyLoad[code] >= 1, `${code} must receive signature coverage`);
for (const code of basicPeople) assert.ok(splitRoster.monthlyLoad[code] <= 2, `${code} must not receive more than two basic engineer shifts`);
for (const code of signaturePeople) assert.ok(splitRoster.monthlyLoad[code] <= 3, `${code} signature shifts should stay within the feasible monthly cap`);
for (const row of splitRoster.assignments) for (const code of row.assigned) assert.equal(hasScheduleConflict(splitRoster.assignments, code, row.date, row.date), false);
const basicDayTypes = Object.fromEntries(basicPeople.map((code) => [code, new Set()]));
for (const row of splitRoster.assignments) {
  const dayType = new Date(`${row.date}T12:00:00`).getDay();
  for (const code of row.assigned.filter((item) => item.startsWith("EMP"))) basicDayTypes[code].add(dayType);
}
const twoShiftBasicPeople = basicPeople.filter((code) => splitRoster.monthlyLoad[code] === 2);
const mixedDayTypePeople = twoShiftBasicPeople.filter((code) => basicDayTypes[code].has(6) && basicDayTypes[code].has(0));
assert.ok(mixedDayTypePeople.length >= twoShiftBasicPeople.length - 1, "Two-shift basic engineers should get one Saturday and one Sunday whenever practical");

const conflictingSignatureWorkingDates = {
  SIG001: { "2026-08-02": true },
  SIG002: { "2026-08-02": true },
  SIG003: {},
  SIG004: {}
};
const manualSignatureRoster = generate({
  people: [...basicPeople, ...signaturePeople],
  signaturePeople,
  signatureWorkingDates: conflictingSignatureWorkingDates,
  monthDate: new Date(2026, 7, 1),
  availability: {},
  submissions: {},
  rosters: {}
});
const sundayRow = manualSignatureRoster.assignments.find((row) => row.date === "2026-08-02");
assert.equal(sundayRow.assigned.filter((code) => code.startsWith("SIG")).length, 0, "Conflicting signature entries should not be auto-resolved by algorithm");
assert.ok(manualSignatureRoster.warnings.some((warning) => warning.includes("multiple signature engineers submitted")), "Conflict must produce a warning instead of auto-picking");
const missingSignatureRow = manualSignatureRoster.assignments.find((row) => row.date === "2026-08-01");
assert.ok(missingSignatureRow.assigned.includes("Different team"), "Missing direct signature entry must use Different team fallback");
assert.equal(manualSignatureRoster.warnings.some((warning) => warning.includes("no signature engineer submitted")), false, "Missing direct signature entry should not produce a warning when external team fallback is used");

console.log("Roster engine tests passed");
