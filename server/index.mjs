import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { getMessaging } from "firebase-admin/messaging";
import { getStorage } from "firebase-admin/storage";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { setGlobalOptions } from "firebase-functions/v2";
import { act, InviteCodeError } from "./social.mjs";
setGlobalOptions({ region: "asia-northeast3", maxInstances: 8 });
initializeApp();
const db = getFirestore();
const bucket = () => getStorage().bucket(process.env.CATALOG_BUCKET);
let cache;
const fixtureTime = Date.now();
async function catalog() {
  if (
    process.env.FUNCTIONS_EMULATOR === "true" &&
    process.env.GCLOUD_PROJECT === "demo-playground"
  ) {
    const { default: fixtures } = await import("./fixture.json", {
      with: { type: "json" },
    });
    return {
      version: "fixture-" + fixtureTime,
      parks: fixtures.map((p) => ({ ...p, updated: fixtureTime })),
    };
  }
  const manifest = JSON.parse(
    (await bucket().file("catalog/latest.json").download())[0],
  );
  if (cache?.version !== manifest.version) {
    const parks = JSON.parse(
      (
        await bucket()
          .file("catalog/" + manifest.version + ".json")
          .download()
      )[0],
    );
    cache = { ...manifest, parks };
  }
  return cache;
}
export const directory = onCall(async ({ data }) => {
  const { version, parks } = await catalog();
  return data?.version === version ? { version } : { version, parks };
});
export const social = onCall(async ({ auth, data }) => {
  if (!auth?.token.email_verified)
    throw new HttpsError("unauthenticated", "이메일 인증이 필요합니다.");
  if (process.env.SOCIAL_DISABLED === "true" && data.op !== "delete")
    throw new HttpsError("unavailable", "점검 중입니다.");
  const uid = auth.uid;
  if (data.op === "delete" && Date.now() - auth.token.auth_time * 1000 > 300000)
    throw new HttpsError("failed-precondition", "다시 로그인해 주세요.");
  const park = ["create", "edit"].includes(data.op)
    ? (await catalog()).parks.find((p) => p.id === data.park)
    : null;
  const result = await db
    .runTransaction(async (t) => {
      const now = Date.now();
      const pending = new Map();
      const tx = {
        get: async (k) =>
          pending.has(k) ? pending.get(k) : (await t.get(db.doc(k))).data(),
        set: (k, v) => pending.set(k, v),
        del: (k) => pending.set(k, null),
        park: () => park,
      };
      const id = data.requestId;
      const receipt =
        typeof id === "string" &&
        /^[a-f0-9-]{36}$/.test(id) &&
        data.op === "create"
          ? "receipts/" + uid + "-" + id
          : null;
      if (data.op === "create" && !receipt)
        throw new HttpsError("invalid-argument", "요청 번호가 필요합니다.");
      if (receipt) {
        const old = await tx.get(receipt);
        if (old) return { id: old.id };
      }
      if (await tx.get("deleted/" + uid)) return { deleted: true };
      const value = await act(tx, uid, data, now);
      if (receipt) tx.set(receipt, { ...value, until: now + 86400000 });
      if (data.op === "delete")
        tx.set("deleted/" + uid, { until: now + 86400000 });
      for (const [k, v] of pending)
        if (v) t.set(db.doc(k), v);
        else t.delete(db.doc(k));
      return value;
    })
    .catch((error) => {
      if (error instanceof InviteCodeError)
        throw new HttpsError(
          "failed-precondition",
          "사용할 수 없는 초대 코드입니다.",
          { reason: "invite-unavailable" },
        );
      throw new HttpsError(
        "failed-precondition",
        "처리하지 못했습니다. 권한과 최신 상태를 확인하세요.",
      );
    });
  if (data.op === "delete") await getAuth().deleteUser(uid);
  return result;
});
export const push = onDocumentCreated("events/{eventId}", async (e) => {
  const event = e.data.data();
  if (event.until <= Date.now() || process.env.SOCIAL_DISABLED === "true")
    return;
  const plan = (await db.doc("plans/" + event.id).get()).data();
  for (const uid of event.users) {
    const person = (await db.doc("people/" + uid).get()).data();
    if (
      !person?.token ||
      (plan &&
        (plan.end <= Date.now() ||
          !(
            uid === plan.host ||
            (plan.answers[uid] && person.friends[plan.host])
          )))
    )
      continue;
    await getMessaging()
      .send({
        token: person.token,
        notification: {
          title: "모두의 놀이터",
          body: "놀이 약속에 새 소식이 있어요.",
        },
      })
      .catch(() => console.warn("푸시 수신 실패"));
  }
  await e.data.ref.delete();
});
export const expire = onSchedule("every 30 minutes", async () => {
  for (const name of ["plans", "events", "codes", "receipts", "deleted"]) {
    const items = await db
      .collection(name)
      .where(name === "plans" ? "end" : "until", "<=", Date.now())
      .get();
    const writer = db.bulkWriter();
    for (const item of items.docs)
      writer.delete(item.ref, { lastUpdateTime: item.updateTime });
    await writer.close();
  }
});
