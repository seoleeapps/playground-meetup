import { randomUUID, randomBytes, createHash } from "node:crypto";
import { eligible, day, koreanDate } from "./data.mjs";
const check = (ok, message = "요청을 확인하거나 새로고침해 주세요.") => {
  if (!ok) throw new Error(message);
};
export class InviteCodeError extends Error {
  name = "InviteCodeError";
}
const checkInvite = (ok) => {
  if (!ok) throw new InviteCodeError();
};
const safe = (id) =>
  typeof id === "string" &&
  /^[a-zA-Z0-9_-]{1,128}$/.test(id) &&
  !(id in Object.prototype);
const hash = (s) => createHash("sha256").update(s).digest("hex");
const key = (u) => "people/" + u;
const plan = (id) => "plans/" + id;
export async function act(tx, u, x, now) {
  check(safe(u));
  const me = await tx.get(key(u)),
    op = x.op;
  if (op === "register") {
    check(
      typeof x.name === "string" && /^[가-힣a-zA-Z0-9]{2,12}$/.test(x.name),
      "별명은 한글, 영문, 숫자 2~12자로 입력해 주세요.",
    );
    if (!me)
      tx.set(key(u), {
        name: x.name,
        accepted: now,
        friends: {},
        incoming: {},
        outgoing: {},
        blocked: {},
        plans: {},
      });
    return {};
  }
  if (!me && op === "list") return { registered: false };
  check(me, "보호자 등록이 필요합니다.");
  const save = () => tx.set(key(u), me);
  const entries = (obj) =>
    Object.entries(obj).map(([uid, name]) => ({ uid, name }));
  const notify = (users, id) => {
    if (users.length)
      tx.set("events/" + randomUUID(), { users, id, until: now + 3600000 });
  };
  const plans = async () => {
    const result = [];
    for (const [id, end] of Object.entries(me.plans)) {
      if (end <= now) {
        delete me.plans[id];
        continue;
      }
      const p = await tx.get(plan(id));
      if (!p || p.end <= now || !(p.host === u || p.answers[u])) {
        delete me.plans[id];
        continue;
      }
      result.push(p);
    }
    return result;
  };
  if (op === "list") {
    const list = (await plans()).map((p) => {
      const host = u === p.host;
      const attending = Object.keys(p.answers).filter(
        (a) => p.answers[a] === "yes",
      );
      return {
        id: p.id,
        revision: p.revision,
        place: p.place,
        park: p.park,
        start: p.start,
        end: p.end,
        host,
        owner: p.owner,
        response: host ? "host" : p.answers[u],
        count: attending.length + 1,
        ...(host
          ? {
              guests: Object.keys(p.answers),
              attending: attending.map((a) => me.friends[a]),
            }
          : {}),
      };
    });
    return {
      registered: true,
      name: me.name,
      friends: entries(me.friends),
      requests: entries(me.incoming),
      plans: list.sort((a, b) => a.start - b.start),
    };
  }
  if (op === "token") {
    check(typeof x.token === "string" && x.token.length < 4096);
    me.token = x.token;
    save();
    return {};
  }
  if (op === "issue") {
    if (me.code) tx.del(me.code);
    const code = randomBytes(10).toString("hex");
    me.code = "codes/" + hash(code);
    tx.set(me.code, { uid: u, until: now + day });
    save();
    return { code };
  }
  if (op === "request") {
    checkInvite(typeof x.code === "string" && /^[a-f0-9]{20}$/.test(x.code));
    const k = "codes/" + hash(x.code),
      inv = await tx.get(k);
    checkInvite(inv && inv.uid !== u && inv.until > now);
    const other = await tx.get(key(inv.uid));
    checkInvite(
      other &&
        other.code === k &&
        !other.blocked[u] &&
        !me.blocked[inv.uid] &&
        !me.friends[inv.uid] &&
        !me.incoming[inv.uid],
    );
    check(
      Object.keys(me.outgoing).length < 30 &&
        Object.keys(other.incoming).length < 30,
    );
    other.incoming[u] = me.name;
    me.outgoing[inv.uid] = other.name;
    delete other.code;
    tx.del(k);
    save();
    tx.set(key(inv.uid), other);
    return {};
  }
  if (op === "approve" || op === "reject") {
    check(safe(x.uid) && me.incoming[x.uid]);
    const other = await tx.get(key(x.uid));
    check(other?.outgoing[u] && !me.blocked[x.uid] && !other.blocked[u]);
    if (op === "approve") {
      check(
        Object.keys(me.friends).length < 60 &&
          Object.keys(other.friends).length < 60,
      );
      me.friends[x.uid] = other.name;
      other.friends[u] = me.name;
    }
    delete me.incoming[x.uid];
    delete other.outgoing[u];
    save();
    tx.set(key(x.uid), other);
    return {};
  }
  if (["remove", "block", "report", "delete"].includes(op)) {
    const deleting = op === "delete";
    const peers = new Set([
      ...Object.keys(me.friends),
      ...Object.keys(me.incoming),
      ...Object.keys(me.outgoing),
    ]);
    if (!deleting) check(peers.has(x.uid));
    for (const v of deleting ? peers : [x.uid]) {
      const other = await tx.get(key(v));
      for (const k of ["friends", "incoming", "outgoing"]) {
        delete me[k][v];
        if (other) delete other[k][u];
      }
      if (other) tx.set(key(v), other);
    }
    if (op === "report")
      tx.set("reports/" + randomUUID(), { by: u, target: x.uid, created: now });
    if (op === "report" || op === "block") me.blocked[x.uid] = true;
    for (const p of await plans()) {
      if (deleting && p.host === u) {
        tx.del(plan(p.id));
        continue;
      }
      const removed = p.host === u ? x.uid : u;
      if (deleting || p.host === x.uid || p.host === u) {
        delete p.answers[removed];
        tx.set(plan(p.id), p);
      }
    }
    if (deleting) {
      if (me.code) tx.del(me.code);
      tx.del(key(u));
    } else save();
    return {};
  }
  if (op === "create" || op === "edit") {
    await plans();
    const { start, end, guests, park } = x;
    check(
      Number.isSafeInteger(start) &&
        Number.isSafeInteger(end) &&
        start > now &&
        end > start &&
        end - start <= 10800000 &&
        koreanDate(start) <= koreanDate(now + 7 * day),
      "7일 이내의 미래 시각과 최대 3시간을 선택하세요.",
    );
    check(
      Array.isArray(guests) &&
        guests.length &&
        guests.length <= 30 &&
        guests.every((v) => safe(v) && me.friends[v]),
      "초대할 친구를 선택하세요.",
    );
    check(typeof park === "string" && /^\d+$/.test(park));
    const info = await tx.park(park);
    check(
      eligible(info, now, end),
      "현재 검사 정보로는 약속을 만들 수 없습니다.",
    );
    const editing = op === "edit";
    if (editing) check(safe(x.id));
    const id = editing ? x.id : randomUUID();
    const old = editing ? await tx.get(plan(id)) : null;
    if (editing) {
      check(old?.host === u && old.end > now && old.revision === x.revision);
      for (const v of Object.keys(old.answers).filter(
        (v) => !guests.includes(v),
      )) {
        const peer = await tx.get(key(v));
        if (peer) {
          delete peer.plans[id];
          tx.set(key(v), peer);
        }
      }
    }
    const answers = {};
    for (const v of new Set([...guests, u])) {
      const person = v === u ? me : await tx.get(key(v));
      check(v === u || person?.friends[u]);
      person.plans = Object.fromEntries(
        Object.entries(person.plans).filter(([, until]) => until > now),
      );
      check(Object.keys(person.plans).length < 60 || person.plans[id]);
      person.plans[id] = end;
      tx.set(key(v), person);
      if (v !== u) answers[v] = "pending";
    }
    tx.set(plan(id), {
      id,
      park,
      place: info.name,
      host: u,
      owner: me.name,
      start,
      end,
      revision: (old?.revision || 0) + 1,
      answers,
    });
    notify(Object.keys(answers), id);
    return { id };
  }
  check(safe(x.id));
  const p = await tx.get(plan(x.id));
  check(p && p.end > now && p.revision === x.revision);
  if (op === "cancel" && p.host === u) {
    for (const v of [u, ...Object.keys(p.answers)]) {
      const peer = await tx.get(key(v));
      if (peer) {
        delete peer.plans[p.id];
        tx.set(key(v), peer);
      }
    }
    tx.del(plan(p.id));
    notify(Object.keys(p.answers), p.id);
    return {};
  }
  check(
    op === "reply" &&
      p.answers[u] &&
      me.friends[p.host] &&
      typeof x.yes === "boolean",
  );
  const value = x.yes ? "yes" : "no";
  if (p.answers[u] !== value) {
    p.answers[u] = value;
    tx.set(plan(p.id), p);
    notify([p.host], p.id);
  }
  return {};
}
