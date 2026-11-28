import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { openDb } from "./db.ts";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import type { DiaryItem, PondOverview } from "../../shared/types.ts";

let server: Server;
let base = "";

before(async () => {
  const db = openDb(":memory:");
  const config = { ...loadConfig({}), webDist: "does-not-exist" };
  const { app } = createApp({ db, config });
  server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

const get = async <T>(path: string): Promise<T> => (await fetch(base + path)).json() as Promise<T>;
const post = async <T>(path: string, body?: unknown): Promise<T> =>
  (await fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) })).json() as Promise<T>;

test("health is ok", async () => {
  assert.deepEqual(await get("/health"), { status: "ok" });
});

test("config never exposes a key and defaults to browser speech", async () => {
  const c = await get<Record<string, unknown>>("/api/config");
  assert.equal(c.speechProvider, "browser");
  assert.equal(c.sarvamKeySet, false);
  assert.ok(!JSON.stringify(c).toLowerCase().includes("api_key"));
});

test("sample ponds match the brief", async () => {
  const ponds = await get<PondOverview[]>("/api/ponds");
  assert.equal(ponds.length, 2);
  const [p1, p2] = ponds;
  assert.equal(p1.nameEn, "Pond 1 East");
  assert.equal(p1.cropDay, 35);
  assert.equal(p1.lastDo?.value, 5.1);
  assert.equal(p2.nameEn, "Pond 2 West");
  assert.equal(p2.cropDay, 48);
  assert.equal(p2.lastDo?.value, 4.8);
  assert.ok(p1.isSample && p2.isSample);
  assert.equal(p2.lastConcern?.status, "closed");
});

test("each pond's diary holds only its own records, seven days of logs", async () => {
  for (const id of ["pond-1", "pond-2"]) {
    const d = await get<{ items: DiaryItem[] }>(`/api/ponds/${id}/diary`);
    assert.ok(d.items.every((i) => i.pondId === id));
    assert.equal(d.items.filter((i) => i.kind === "feed").length, 7);
    assert.equal(d.items.filter((i) => i.kind === "concern").length, 1);
  }
});

test("unknown pond is 404", async () => {
  assert.equal((await fetch(base + "/api/ponds/pond-9")).status, 404);
});

test("simulate next day advances crop day; reset restores it", async () => {
  await post("/api/demo/next-day");
  assert.equal((await get<PondOverview[]>("/api/ponds"))[0].cropDay, 36);
  await post("/api/demo/reset");
  assert.equal((await get<PondOverview[]>("/api/ponds"))[0].cropDay, 35);
  assert.equal((await get<{ dayOffset: number }>("/api/config")).dayOffset, 0);
});
