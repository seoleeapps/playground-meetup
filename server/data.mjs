export const day = 86400000;
export const koreanDate = (ms) =>
  new Date(ms + 9 * 3600000).toISOString().slice(0, 10).replaceAll("-", "");
const date = (value) =>
  String(value ?? "")
    .trim()
    .replaceAll("-", "");
const valid = (s) => {
  if (!/^\d{8}$/.test(s)) return false;
  const iso = s.slice(0, 4) + "-" + s.slice(4, 6) + "-" + s.slice(6);
  const ms = Date.parse(iso);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === iso;
};
export function displayDate(value) {
  return valid(value)
    ? value.slice(0, 4) +
        "년 " +
        Number(value.slice(4, 6)) +
        "월 " +
        Number(value.slice(6)) +
        "일"
    : "미확인";
}
export function inspectionStatus(p, now, end = now) {
  const exam = p?.exam;
  if (!exam || !valid(exam.date) || exam.date > koreanDate(now))
    return "unknown";
  if (!exam.passed) return "unconfirmed";
  if (!valid(exam.until) || exam.until < exam.date) return "unknown";
  if (exam.until < koreanDate(end)) return "expired";
  if (
    !Number.isFinite(p.updated) ||
    now < p.updated ||
    now - p.updated > 2 * day
  )
    return "stale";
  return "valid";
}
export function eligible(p, now, end) {
  return inspectionStatus(p, now, end) === "valid";
}
export function build(facilities, rides, checks, updated) {
  const parks = new Map();
  for (const x of facilities) {
    const lat = Number(x.latCrtsVl),
      lng = Number(x.lotCrtsVl),
      id = String(x.pfctSn);
    if (
      !/^\d+$/.test(id) ||
      !x.pfctNm ||
      x.instlPlaceCd !== "A003" ||
      x.operYnCd !== "B001" ||
      x.prvtPblcYnCd !== "C002" ||
      x.idrodrCd !== "O002" ||
      date(x.clsgYmd) ||
      !(lat > 32 && lat < 39 && lng > 124 && lng < 133)
    )
      continue;
    parks.set(id, {
      id,
      name: x.pfctNm,
      address: x.ronaAddr?.trim() || x.lotnoAddr || x.rgnCdNm || "",
      region: x.rgnCdNm || "",
      water: x.wowaStylRideCd === "X001",
      lat,
      lng,
      updated,
      equipment: {},
      exam: null,
    });
  }
  const seen = new Set();
  for (const x of rides) {
    const p = parks.get(String(x.pfctSn)),
      name = x.rideStylCdNm?.trim(),
      k = x.pfctSn + "-" + x.rideSn;
    if (
      !p ||
      !x.rideSn ||
      !name ||
      date(x.dscdYmd) ||
      /^D09[1-4]/.test(x.rideStylCd) ||
      name.includes("표면재") ||
      seen.has(k)
    )
      continue;
    seen.add(k);
    p.equipment[name] = (p.equipment[name] || 0) + 1;
  }
  for (const x of checks) {
    const p = parks.get(String(x.pfctSn));
    if (!p) continue;
    const exam = {
      date: date(x.inspYmd),
      until: date(x.vldYmd),
      passed: x.passYn === "Y",
      kind: x.inspKndCdNm || "검사",
    };
    // 과거 설치검사 합격 자료에는 검사일이 없는 행이 있다.
    // 이 기록만으로 이용을 허용하거나 이후 검사 결과를 무효화하지 않는다.
    if (!exam.date && exam.kind === "설치검사" && exam.passed) continue;
    if (!valid(exam.date)) {
      p.exam = { ...exam, passed: false, date: "미확인" };
      continue;
    }
    if (
      !p.exam ||
      exam.date > p.exam.date ||
      (exam.date === p.exam.date && !exam.passed)
    )
      p.exam = exam;
  }
  return [...parks.values()];
}
