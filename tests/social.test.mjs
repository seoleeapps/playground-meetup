import test from "node:test";
import assert from "node:assert/strict";
import { act } from "../server/social.mjs";
let now = Date.parse("2026-12-01T03:00:00Z");
const db = new Map();
const tx = {
  get: async (k) => structuredClone(db.get(k)),
  set: (k, v) => db.set(k, structuredClone(v)),
  del: (k) => db.delete(k),
  park: async () => ({
    id: "1",
    name: "공원",
    updated: now,
    exam: { passed: true, date: "20260101", until: "20271231" },
  }),
};
const call = (u, op, x = {}) => act(tx, u, { op, ...x }, now);
test("일회용 연결과 비공개 약속", async () => {
  for (const u of ["a", "b", "c"])
    await call(u, "register", { name: "가족" + u });
  const { code } = await call("a", "issue");
  await call("b", "request", { code });
  await assert.rejects(call("c", "request", { code }));
  await call("a", "approve", { uid: "b" });
  const args = {
    park: "1",
    start: now + 60000,
    end: now + 3600000,
    guests: ["b"],
  };
  await assert.rejects(
    call("a", "create", { ...args, end: now + 4 * 3600000 }),
  );
  const { id } = await call("a", "create", args);
  assert.equal((await call("c", "list")).plans.length, 0);
  await assert.rejects(call("c", "reply", { id, yes: true, revision: 1 }));
  await call("b", "reply", { id, yes: true, revision: 1 });
  assert.equal((await call("a", "list")).plans[0].count, 2);
  await call("a", "edit", { ...args, id, revision: 1 });
  await assert.rejects(call("b", "reply", { id, yes: true, revision: 1 }));
  assert.equal((await call("b", "list")).plans[0].count, 1);
  await call("b", "block", { uid: "a" });
  assert.equal((await call("b", "list")).plans.length, 0);
  now += 3600001;
  assert.equal((await call("a", "list")).plans.length, 0);
});

test("잘못된 코드와 만료된 코드에 동일한 복구 안내를 반환한다", async () => {
  for (const u of ["x", "y"]) await call(u, "register", { name: "가족" + u });
  const { code } = await call("x", "issue");
  for (const value of ["123", "0".repeat(20), code]) {
    await assert.rejects(
      act(tx, "y", { op: "request", code: value }, now + 86400000),
      { name: "InviteCodeError" },
    );
  }
});
