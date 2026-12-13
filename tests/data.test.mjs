import test from "node:test";
import assert from "node:assert/strict";
import { build, displayDate, eligible, inspectionStatus } from "../server/data.mjs";
const f = {
  pfctSn: "1",
  pfctNm: "공원",
  operYnCd: "B001",
  prvtPblcYnCd: "C002",
  instlPlaceCd: "A003",
  idrodrCd: "O002",
  latCrtsVl: "37",
  lotCrtsVl: "127",
  clsgYmd: "   ",
};
const i = { pfctSn: "1", passYn: "Y", inspYmd: "20260101", vldYmd: "20271201" };
const t = Date.parse("2026-12-01T00:00:00Z");
test("도시공원 필터와 기구 정제", () => {
  const r = { pfctSn: "1", rideSn: "1", rideStylCdNm: "그네" };
  const a = build(
    [
      f,
      { ...f, pfctSn: "2", latCrtsVl: "" },
      { ...f, pfctSn: "3", operYnCd: "B003" },
    ],
    [
      r,
      r,
      { ...r, rideSn: "2", rideStylCd: "D091" },
      { ...r, rideSn: "3", dscdYmd: "20250505" },
    ],
    [i],
    t,
  );
  assert.equal(a.length, 1);
  assert.deepEqual(a[0].equipment, { 그네: 1 });
  assert.ok(eligible(a[0], t, t));
  assert.ok(!eligible(a[0], t + 49 * 3600000, t + 49 * 3600000));
});
test("미확인 및 최신 검사 불합격 제한", () => {
  for (const exams of [[], [i, { ...i, inspYmd: "20261111", passYn: "N" }]])
    assert.equal(eligible(build([f], [], exams, t)[0], t, t), false);
});
test("달력에 없는 검사일과 미래 자료는 약속에 사용하지 않는다", () => {
  const park = build([f], [], [{ ...i, inspYmd: "20260230" }], t)[0];
  assert.equal(eligible(park, t, t), false);
  const next = build([f], [], [i], t + 1)[0];
  assert.equal(eligible(next, t, t), false);
  assert.equal(eligible(next, t + 1, t + 1), true);
});
test("날짜 없는 설치검사 합격은 날짜가 있는 최신 기록을 덮지 않는다", () => {
  const old = { ...i, inspKndCdNm: "설치검사", inspYmd: null };
  for (const exams of [[old, i], [i, old]]) {
    const park = build([f], [], exams, t)[0];
    assert.equal(park.exam.date, i.inspYmd);
    assert.ok(eligible(park, t, t));
  }
  for (const exams of [[old], [i, { ...old, passYn: "N" }]]) {
    assert.equal(eligible(build([f], [], exams, t)[0], t, t), false);
  }
});

test("한국 자정에 검사 만료를 표시하고 자료 갱신 지연과 구분한다", () => {
  const midnight = Date.parse("2026-12-02T00:00:00+09:00");
  const p = build([f], [], [{ ...i, vldYmd: "20261201" }], t)[0];
  assert.equal(inspectionStatus(p, midnight - 1), "valid");
  assert.equal(inspectionStatus(p, midnight), "expired");
  assert.equal(eligible(p, midnight - 1, midnight), false);
  assert.equal(displayDate(p.exam.until), "2026년 12월 1일");
  assert.equal(displayDate("20260230"), "미확인");
  const current = build([f], [], [i], t)[0];
  assert.equal(inspectionStatus(current, t + 172800000), "valid");
  assert.equal(inspectionStatus(current, t + 172800001), "stale");
  assert.equal(inspectionStatus({ ...current, exam: null }, t), "unknown");
  assert.equal(
    inspectionStatus(
      { ...current, exam: { ...current.exam, passed: false } },
      t,
    ),
    "unconfirmed",
  );
});
