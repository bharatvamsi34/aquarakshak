// Acceptance test 6: a saved entry survives a restart (same database file, new process state).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb } from "./db.ts";
import { Clock } from "./clock.ts";
import { seedSample } from "./seed.ts";
import { saveSession } from "./records.ts";
import { diaryFor, listPonds } from "./repo.ts";

test("saved session is still there after closing and reopening the database", () => {
  const dir = mkdtempSync(join(tmpdir(), "aquarakshak-"));
  const file = join(dir, "test.sqlite");
  try {
    const clock = new Clock();
    let db = openDb(file);
    seedSample(db, clock.today());
    saveSession(db, clock, {
      pondId: "pond-2", report: { text: "test", symptoms: ["off_feed"] }, since: null, feed: null, tested: true,
      readings: [{ param: "do", value: 2.8, unit: "mg/L", takenAt: clock.nowIso() }],
    });
    db.close();

    db = openDb(file);
    const items = diaryFor(db, "pond-2");
    assert.equal(items.filter((i) => i.kind === "session").length, 1);
    assert.equal(listPonds(db, clock.today())[1].lastDo?.value, 2.8);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
