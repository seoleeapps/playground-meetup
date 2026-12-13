import React, { useEffect, useState, useMemo } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  TextInput,
  Linking,
  Share,
  AppState,
  Platform,
  KeyboardAvoidingView,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import * as Location from "expo-location";
import { randomUUID } from "expo-crypto";
import { storage, token, MapPanel } from "./src/platform";
import {
  api,
  auth,
  login,
  logout,
  load,
  demo,
  distance,
  type Account,
  type Park,
  type Plan,
} from "./src/service";
import { displayDate, inspectionStatus } from "./server/data.mjs";
const inspectionLabels = {
  valid: "안전검사 합격",
  expired: "안전검사 유효기간 만료",
  stale: "검사 정보 갱신 필요",
  unknown: "검사 정보 미확인",
  unconfirmed: "검사 합격 미확인",
};
const green = "#14604c",
  ink = "#172f2a",
  paper = "#faf9f3";
function B({
  label,
  on,
  active = false,
  disabled = false,
}: {
  label: string;
  on: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ selected: active, disabled }}
      onPress={on}
      style={({ pressed }) => ({
        backgroundColor: active ? green : "#e6efe8",
        borderRadius: 16,
        minHeight: 44,
        justifyContent: "center",
        paddingHorizontal: 13,
        paddingVertical: 10,
        opacity: pressed || disabled ? 0.65 : 1,
      })}
    >
      <Text
        style={{
          color: active ? "white" : green,
          fontSize: 15,
          textAlign: "center",
          fontWeight: "700",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
function H({ children }: { children: React.ReactNode }) {
  return (
    <Text style={{ fontSize: 21, color: ink, fontWeight: "800" }}>
      {children}
    </Text>
  );
}
function P({ children }: { children: React.ReactNode }) {
  return (
    <Text style={{ fontSize: 15, lineHeight: 23, color: "#456059" }}>
      {children}
    </Text>
  );
}
function Row({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", gap: 7, flexWrap: "wrap" }}>
      {children}
    </View>
  );
}
function Card({ children }: { children: React.ReactNode }) {
  return (
    <View
      style={{
        padding: 18,
        backgroundColor: "white",
        borderRadius: 22,
        gap: 12,
        borderWidth: 1,
        borderColor: "#e4e8df",
      }}
    >
      {children}
    </View>
  );
}
function Field({
  label,
  v,
  set,
  secret = false,
}: {
  label: string;
  v: string;
  set: (s: string) => void;
  secret?: boolean;
}) {
  return (
    <TextInput
      accessibilityLabel={label}
      placeholder={label}
      placeholderTextColor="#65726c"
      autoCapitalize="none"
      secureTextEntry={secret}
      value={v}
      onChangeText={set}
      style={{
        backgroundColor: "white",
        borderRadius: 14,
        borderColor: "#bfcfc5",
        borderWidth: 1,
        padding: 14,
        fontSize: 16,
        color: ink,
      }}
    />
  );
}
const tabs = ["놀이터", "약속", "친구", "내 정보"];
const when = (ms: number) =>
  new Date(ms).toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const gear = (p: Park) =>
  Object.entries(p.equipment)
    .map(([n, c]) => n + " " + c)
    .join(" · ") || "놀이기구 정보 없음";
const date = (ms: number) => new Date(ms + 32400000).toISOString().slice(0, 10);
export default function App() {
  const [tab, T] = useState(0),
    [parks, show] = useState<Park[]>([]),
    [park, open] = useState<Park | null>(null);
  const [query, Q] = useState(""),
    [filter, F] = useState(""),
    [saved, S] = useState<string[]>([]),
    [only, O] = useState(false),
    [map, M] = useState(Platform.OS !== "web"),
    [limit, L] = useState(15);
  const [loc, locate] = useState<Location.LocationObjectCoords>(),
    [msg, say] = useState(""),
    [busy, wait] = useState(false);
  const [user, U] = useState(auth?.currentUser),
    [acc, A] = useState<Account>(),
    [email, E] = useState(""),
    [password, W] = useState(""),
    [name, N] = useState(""),
    [code, C] = useState(""),
    [issued, I] = useState(""),
    [agree, G] = useState(false),
    [confirm, D] = useState(false);
  const [draft, R] = useState<Park>(),
    [edit, J] = useState<Plan>(),
    [guests, V] = useState<string[]>([]),
    [day, Y] = useState(""),
    [time, Z] = useState("16:00"),
    [length, Btime] = useState(60),
    [rid, ID] = useState("");
  const [clock, tick] = useState(Date.now);
  async function run(job: () => Promise<unknown>, ok = "") {
    if (busy) {
      say("처리 중이에요. 잠시 후 다시 시도하세요.");
      return;
    }
    wait(true);
    say("");
    try {
      await job();
      if (ok) say(ok);
    } catch (e: any) {
      if (
        e.code === "functions/failed-precondition" &&
        e.details?.reason === "invite-unavailable"
      ) {
        say(
          "이 초대 코드는 사용할 수 없어요. 보낸 분에게 새 코드를 요청해 주세요.",
        );
        return;
      }
      say(
        e.code === "functions/failed-precondition" &&
          e.message.includes("다시 로그인")
          ? "탈퇴하려면 로그아웃한 뒤 다시 로그인하세요."
          : e.code
            ? "처리하지 못했어요. 입력 내용과 연결 상태를 확인해 주세요."
            : e.message,
      );
    } finally {
      wait(false);
    }
  }
  async function refresh() {
    const current = auth?.currentUser;
    if (current?.emailVerified) {
      const a = await api("list");
      if (
        auth?.currentUser?.uid === current.uid &&
        AppState.currentState !== "background"
      )
        A(a);
    }
  }
  const action = (
    op: string,
    args: Record<string, unknown> = {},
    ok = "변경했어요.",
  ) =>
    run(async () => {
      await api(op, args);
      await refresh();
    }, ok);
  useEffect(() => {
    run(async () => {
      S(JSON.parse((await storage.getItem("saved")) || "[]"));
      await load(show);
      tick(Date.now());
    });
    const stop = auth?.onAuthStateChanged((u) => {
      U(u);
      A(undefined);
      I("");
      C("");
      D(false);
      G(false);
      if (!u) {
        R(undefined);
        N("");
        W("");
        E("");
      }
      refresh().catch(() => say("새로고침해 주세요."));
    });
    const poll = setInterval(() => {
      tick(Date.now());
      if (AppState.currentState === "active")
        refresh().catch(() => A(undefined));
    }, 30000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        locate(undefined);
        A(undefined);
      } else {
        tick(Date.now());
        refresh().catch(() => A(undefined));
      }
    });
    return () => {
      stop?.();
      clearInterval(poll);
      sub.remove();
    };
  }, []);
  const list = useMemo(() => {
    const a = parks.filter(
      (p) =>
        (!only || saved.includes(p.id)) &&
        (p.name + p.address + p.region).includes(query.trim()) &&
        (!filter || (filter === "물놀이" ? p.water : p.equipment[filter])),
    );
    return loc ? a.sort((a, b) => distance(a, loc) - distance(b, loc)) : a;
  }, [parks, query, filter, only, saved, loc]);
  function go(i: number) {
    T(i);
    open(null);
    R(undefined);
    say("");
    D(false);
  }
  function compose(p: Park, item?: Plan) {
    go(1);
    R(p);
    J(item);
    ID(randomUUID());
    V(item?.guests || []);
    Y(date(item?.start || Date.now() + 86400000));
    Z(
      item
        ? new Date(item.start + 32400000).toISOString().slice(11, 16)
        : "16:00",
    );
    Btime(item ? (item.end - item.start) / 60000 : 60);
  }
  function create() {
    run(async () => {
      const start = Date.parse(day + "T" + time + ":00+09:00"),
        end = start + length * 60000;
      if (
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
        !(start > Date.now()) ||
        !guests.length
      )
        throw Error("미래 시각과 초대할 친구를 선택하세요.");
      await api(edit ? "edit" : "create", {
        park: draft!.id,
        start,
        end,
        guests,
        requestId: rid,
        ...(edit ? { id: edit.id, revision: edit.revision } : {}),
      });
      R(undefined);
      await refresh();
    }, "약속을 저장했어요.");
  }
  function account() {
    if (!user)
      return (
        <Card>
          <H>보호자 로그인</H>
          <P>친구와 약속을 만들려면 이메일 인증이 필요해요.</P>
          <Field label="이메일" v={email} set={E} />
          <Field label="비밀번호" v={password} set={W} secret />
          <B
            label="로그인"
            active
            on={() =>
              run(async () => {
                await login(email.trim(), password, "login");
                W("");
              })
            }
          />
          <B
            label="비밀번호 재설정"
            on={() =>
              run(
                () => login(email.trim(), "", "reset"),
                "메일함을 확인하세요.",
              )
            }
          />
          {terms}
          <B
            label="인증 메일 받고 가입하기"
            on={() =>
              agree
                ? run(async () => {
                    await login(email.trim(), password, "join");
                    W("");
                  })
                : say("안내를 확인해 주세요.")
            }
          />
        </Card>
      );
    if (!user.emailVerified)
      return (
        <Card>
          <H>이메일을 확인해 주세요</H>
          <B
            label="인증 완료"
            on={() =>
              run(async () => {
                await user.reload();
                await user.getIdToken(true);
                if (!user.emailVerified)
                  throw Error("메일의 인증 링크를 먼저 열어 주세요.");
                await refresh();
              })
            }
          />
          <B label="로그아웃" on={() => run(logout)} />
        </Card>
      );
    if (!acc) return <B label="새로고침" on={() => run(refresh)} />;
    if (!acc.registered)
      return (
        <Card>
          <H>보호자 별명</H>
          <P>아이 이름이나 학교는 입력하지 마세요.</P>
          <Field label="별명 2~12자" v={name} set={N} />
          {terms}
          <B
            active
            label="시작하기"
            on={() =>
              agree
                ? action("register", { name })
                : say("안내를 확인해 주세요.")
            }
          />
          <B label="로그아웃" on={() => run(logout)} />
        </Card>
      );
    return (
      <Card>
        <H>{acc.name}</H>
        <P>{user.email}</P>
        <B
          label="약속 알림 받기"
          on={() =>
            run(
              async () => api("token", { token: await token() }),
              "알림을 켰어요.",
            )
          }
        />
        <B label="알림 끄기" on={() => action("token", { token: "" })} />
        <B
          label="로그아웃"
          on={() =>
            run(async () => {
              await api("token", { token: "" });
              await logout();
            })
          }
        />
        <B label="계정 삭제" on={() => D(true)} />
        {confirm && (
          <>
            <P>
              친구 관계와 내 약속이 삭제됩니다. 최근에 로그인하지 않았다면 다시
              로그인하세요.
            </P>
            <B
              label="삭제 확정"
              on={() =>
                run(async () => {
                  await api("delete");
                  await logout();
                })
              }
            />
            <B
              label="로그아웃 후 다시 인증"
              on={() =>
                run(async () => {
                  await api("token", { token: "" });
                  await logout();
                })
              }
            />
            <B label="돌아가기" on={() => D(false)} />
          </>
        )}
      </Card>
    );
  }
  const terms = (
    <>
      <P>
        성인 보호자만 가입할 수 있습니다. 아동 정보 공유와 괴롭힘을 금지합니다.
      </P>
      <B
        label="개인정보 처리방침"
        on={() =>
          Linking.openURL(
            "https://www.seorilabs.com/apps/playground-meetup/privacy/",
          )
        }
      />
      <B
        label={(agree ? "✓ " : "") + "성인 보호자이며 안내에 동의합니다"}
        active={agree}
        on={() => G(!agree)}
      />
    </>
  );
  function content() {
    if (tab === 0) {
      if (park) {
        const p = park,
          a = p.exam,
          status = inspectionStatus(p, clock),
          yes = saved.includes(p.id);
        return (
          <>
            <B label="‹ 놀이터 목록" on={() => open(null)} />
            <Card>
              <H>{p.name}</H>
              <P>{p.address}</P>
              <P>
                {gear(p)}
                {p.water ? " · 물놀이 시설" : ""}
              </P>
              <Row>
                <B
                  label={yes ? "★ 저장 해제" : "☆ 저장하기"}
                  active={yes}
                  on={() =>
                    run(async () => {
                      const next = yes
                        ? saved.filter((x) => x !== p.id)
                        : [...saved, p.id];
                      await storage.setItem("saved", JSON.stringify(next));
                      S(next);
                    })
                  }
                />
                <B
                  label="길찾기"
                  on={() =>
                    Linking.openURL(
                      "https://www.google.com/maps/dir/?api=1&destination=" +
                        p.lat +
                        "," +
                        p.lng,
                    )
                  }
                />
              </Row>
            </Card>
            <Card>
              <H>{inspectionLabels[status]}</H>
              {a && (
                <P>
                  {a.kind} · {displayDate(a.date)}
                  {"\n"}
                  유효기한 {displayDate(a.until)}
                </P>
              )}
              <P>
                행정안전부 · {when(p.updated)} 갱신{"\n"}현장 이용 가능 여부를
                확인하세요.
              </P>
              {status === "valid" ? (
                <B active label="이곳에서 약속 만들기" on={() => compose(p)} />
              ) : (
                <P>
                  {status === "stale"
                    ? "자료가 갱신될 때까지 새 약속을 만들 수 없어요."
                    : "유효한 검사 결과가 확인되면 약속을 만들 수 있어요."}
                </P>
              )}
            </Card>
          </>
        );
      }
      return (
        <>
          <Field label="동네 또는 놀이터 검색" v={query} set={Q} />
          <Row>
            {["그네", "미끄럼틀", "조합놀이대", "물놀이"].map((f) => (
              <B
                key={f}
                active={filter === f}
                label={f}
                on={() => F(filter === f ? "" : f)}
              />
            ))}
          </Row>
          <Row>
            <B
              label="내 주변"
              active={!!loc}
              on={() =>
                run(async () => {
                  if (loc) {
                    locate(undefined);
                    return;
                  }
                  if (
                    !(await Location.requestForegroundPermissionsAsync())
                      .granted
                  )
                    throw Error("위치 대신 동네 이름으로 검색하세요.");
                  locate(
                    (
                      await Location.getCurrentPositionAsync({
                        accuracy: Location.Accuracy.Balanced,
                      })
                    ).coords,
                  );
                })
              }
            />
            <B label="★ 저장" active={only} on={() => O(!only)} />
            {Platform.OS !== "web" && (
              <B label={map ? "목록만" : "지도"} on={() => M(!map)} />
            )}
          </Row>
          {map && !!list.length && (
            <MapPanel key={list[0].id} parks={list} open={open} />
          )}
          <P>
            {busy
              ? "불러오는 중…"
              : list.length
                ? "놀이터 " + list.length + "곳" + (loc ? " · 직선거리순" : "")
                : only && !saved.length
                  ? "저장한 놀이터가 없어요. 놀이터 상세 화면에서 ☆ 저장하기를 눌러 보세요."
                  : "조건에 맞는 놀이터가 없어요."}
          </P>
          {!busy && !list.length && (query || filter || only) ? (
            <B
              label="검색 조건 초기화"
              on={() => {
                F("");
                Q("");
                O(false);
                L(15);
              }}
            />
          ) : null}
          {list.slice(0, limit).map((p) => (
            <Pressable
              accessibilityRole="button"
              key={p.id}
              onPress={() => open(p)}
            >
              <Card>
                <H>{p.name} ›</H>
                <P>
                  {loc ? distance(p, loc).toFixed(1) + " km · " : ""}
                  {p.address}
                </P>
                <Text style={{ color: green, fontWeight: "600" }}>
                  {gear(p)}
                </Text>
              </Card>
            </Pressable>
          ))}
          {list.length > limit && (
            <B label="더 보기" on={() => L(limit + 15)} />
          )}
          <B
            label="자료 새로고침"
            on={() =>
              run(async () => {
                await load(show);
                tick(Date.now());
              })
            }
          />
        </>
      );
    }
    if (!acc?.registered || tab === 3) return account();
    if (tab === 2)
      return (
        <>
          <Card>
            <H>친구와 연결하기</H>
            <P>아는 보호자에게 코드를 보내고 연결 요청을 승인하세요.</P>
            <B
              active
              label="초대 코드 만들기"
              on={() => run(async () => I((await api("issue")).code))}
            />
            {!!issued && (
              <>
                <Text selectable>{issued}</Text>
                <P>한 번만 사용 가능 · 24시간 후 만료</P>
                <B
                  label="공유"
                  on={() =>
                    Share.share({
                      message: "모두의 놀이터 친구 초대 코드 " + issued,
                    })
                  }
                />
              </>
            )}
            <Field label="받은 코드 입력" v={code} set={C} />
            <B
              label="연결 요청"
              on={() => {
                const value = code.trim().toLowerCase();
                if (!/^[a-f0-9]{20}$/.test(value)) {
                  say("받은 초대 코드 20자리를 빠짐없이 입력해 주세요.");
                  return;
                }
                action("request", { code: value });
              }}
            />
          </Card>
          {[...acc.requests, ...acc.friends].map((p) => (
            <Card key={p.uid}>
              <H>{p.name}</H>
              <Row>
                {(acc.requests.includes(p)
                  ? [
                      ["approve", "수락"],
                      ["reject", "거절"],
                    ]
                  : [["remove", "친구 해제"]]
                )
                  .concat([
                    ["block", "차단"],
                    ["report", "신고 및 차단"],
                  ])
                  .map(([op, label]) => (
                    <B
                      key={op}
                      label={label}
                      on={() => action(op, { uid: p.uid })}
                    />
                  ))}
              </Row>
            </Card>
          ))}
        </>
      );
    if (draft)
      return (
        <Card>
          <H>{draft.name}</H>
          <P>한국 시간 · 날짜 선택</P>
          <Row>
            {Array.from({ length: 8 }, (_, i) =>
              date(clock + i * 86400000),
            ).map((d) => (
              <B
                key={d}
                label={d.slice(5)}
                active={d === day}
                on={() => Y(d)}
              />
            ))}
          </Row>
          <Field label="시작 시각 16:00" v={time} set={Z} />
          <Row>
            {[30, 60, 90, 120, 180].map((m) => (
              <B
                key={m}
                label={m + "분"}
                active={length === m}
                on={() => Btime(m)}
              />
            ))}
          </Row>
          <H>초대할 친구</H>
          {!acc.friends.length && <B label="친구 연결하기" on={() => go(2)} />}
          <Row>
            {acc.friends.map((p) => (
              <B
                key={p.uid}
                label={p.name}
                active={guests.includes(p.uid)}
                on={() =>
                  V(
                    guests.includes(p.uid)
                      ? guests.filter((v) => v !== p.uid)
                      : [...guests, p.uid],
                  )
                }
              />
            ))}
          </Row>
          {edit && <P>수정하면 참여 여부를 다시 확인합니다.</P>}
          <B
            active
            disabled={busy}
            label={busy ? "저장 중…" : edit ? "변경하기" : "초대 보내기"}
            on={create}
          />
          <B label="취소" on={() => R(undefined)} />
        </Card>
      );
    return (
      <>
        {acc.plans
          .filter((p) => p.end > clock)
          .map((p) => {
            const args = { id: p.id, revision: p.revision };
            return (
              <Card key={p.id}>
                <H>{p.place}</H>
                <P>
                  {when(p.start)} ~ {when(p.end)}
                </P>
                <P>
                  {p.owner} 주최 · {p.count}가족 참여 {p.attending?.join(", ")}
                </P>
                {p.host ? (
                  <Row>
                    <B
                      label="수정"
                      on={() => {
                        const a = parks.find((a) => a.id === p.park);
                        if (a) compose(a, p);
                        else say("시설 자료를 갱신하세요.");
                      }}
                    />
                    <B label="약속 취소" on={() => action("cancel", args)} />
                  </Row>
                ) : (
                  <Row>
                    <B
                      active={p.response === "yes"}
                      label="우리도 갈게요"
                      on={() => action("reply", { ...args, yes: true })}
                    />
                    <B
                      active={p.response === "no"}
                      label={
                        p.response === "yes" ? "참여 취소" : "이번엔 어려워요"
                      }
                      on={() => action("reply", { ...args, yes: false })}
                    />
                  </Row>
                )}
              </Card>
            );
          })}
        {!acc.plans.length && <P>예정된 약속이 없어요.</P>}
        <B active label="약속 장소 찾기" on={() => go(0)} />
      </>
    );
  }
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: paper }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={{ flex: 1, width: "100%", maxWidth: 680, alignSelf: "center" }}
        >
          <View style={{ padding: 20, gap: 6 }}>
            <Text style={{ fontSize: 13, color: "#a44415", fontWeight: "800" }}>
              {demo ? "개발용 예시 데이터" : "모두의 놀이터"}
            </Text>
            <Text style={{ fontSize: 28, fontWeight: "900", color: ink }}>
              {tab === 0 ? "어디서 놀까요?" : tabs[tab]}
            </Text>
            {!!msg && (
              <Text
                accessibilityLiveRegion="polite"
                style={{ color: "#923d15" }}
              >
                {msg}
              </Text>
            )}
          </View>
          <ScrollView
            key={tab + "-" + (park?.id || "")}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingBottom: 30,
              gap: 12,
            }}
          >
            {content()}
          </ScrollView>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-evenly",
              paddingVertical: 10,
              backgroundColor: "white",
            }}
          >
            {tabs.map((s, i) => (
              <Pressable
                key={s}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === i }}
                onPress={() => go(i)}
                style={{ padding: 12 }}
              >
                <Text
                  style={{
                    color: tab === i ? green : "#536460",
                    fontWeight: tab === i ? "900" : "500",
                    fontSize: 16,
                  }}
                >
                  {s}
                </Text>
              </Pressable>
            ))}
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
