import { build } from "./data.mjs";
import { initializeApp } from "firebase-admin/app";
import { getStorage } from "firebase-admin/storage";
import { gzipSync } from "node:zlib";
import { setTimeout as wait } from "node:timers/promises";
import { createHash } from "node:crypto";
initializeApp();
const bucket = getStorage().bucket(process.env.CATALOG_BUCKET);
const sources = [
  ["PfctInfoV3", "pfc3/getPfctInfo3"],
  ["Ride4", "ride4/getRide4"],
  ["SftyInsp4", "sfty4/getSftyInsp4"],
];
async function collect([key, path]) {
  const serviceKey = process.env["DATA_GO_KR_" + key + "_AUTH"];
  if (!serviceKey) throw Error("인증 설정 누락 " + key);
  let rows = [],
    total = Infinity;
  for (let i = 1; rows.length < total; i++) {
    let body;
    for (let retry = 0; retry < 4; retry++) {
      try {
        const url = new URL("https://apis.data.go.kr/1741000/" + path);
        url.search = new URLSearchParams({
          serviceKey: decodeURIComponent(serviceKey),
          pageIndex: String(i),
          recordCountPerPage: "100",
          instlPlaceCd: "A003",
        });
        const r = await fetch(url, {
          signal: AbortSignal.timeout(20000),
          redirect: "error",
        });
        const j = await r.json();
        const { header, body: b } = j.response || j;
        if (
          header.resultCode !== "00" ||
          +b.pageIndex !== i ||
          !(+b.totalCnt > 0) ||
          !Array.isArray(b.items) ||
          !b.items.length ||
          !b.items.every((x) => x.pfctSn)
        )
          throw Error();
        body = b;
        break;
      } catch {
        await wait(1000 * 2 ** retry);
      }
    }
    if (!body) throw Error(key + " 수집 실패 페이지 " + i);
    if (i === 1) total = +body.totalCnt;
    if (+body.totalCnt !== total) throw Error(key + " 수집 중 총계 변경");
    rows.push(...body.items);
  }
  if (rows.length !== total) throw Error("누락된 페이지");
  return rows;
}
const inputs = [];
for (const source of sources) inputs.push(await collect(source));
const updated = Date.now(),
  parks = build(...inputs, updated);
const latest = bucket.file("catalog/latest.json");
const [exists] = await latest.exists();
const previous = exists ? JSON.parse((await latest.download())[0]) : null;
if (
  parks.length < Math.max(1000, (previous?.count || 0) * 0.9) ||
  parks.filter((p) => p.exam && Object.keys(p.equipment).length).length <
    parks.length * 0.8
)
  throw Error("연결률 또는 건수 이상");
const bytes = Buffer.from(JSON.stringify(parks)),
  version = createHash("sha256").update(bytes).digest("hex");
await bucket
  .file("catalog/" + version + ".json")
  .save(gzipSync(bytes), {
    metadata: {
      contentType: "application/json",
      contentEncoding: "gzip",
      cacheControl: "public,max-age=31536000,immutable",
    },
  });
await latest.save(JSON.stringify({ version, updated, count: parks.length }), {
  metadata: { contentType: "application/json", cacheControl: "no-cache" },
});
console.log("갱신 완료", parks.length);
