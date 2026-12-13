import { initializeApp } from "firebase/app";
import {
  getAuth,
  initializeAuth,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
} from "firebase/auth";
import {
  getFunctions,
  connectFunctionsEmulator,
  httpsCallable,
} from "firebase/functions";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { storage } from "./platform";
export type Park = {
  id: string;
  name: string;
  address: string;
  region: string;
  lat: number;
  lng: number;
  water: boolean;
  equipment: Record<string, number>;
  updated: number;
  exam: null | { date: string; until: string; kind: string; passed: boolean };
};
export type Person = { uid: string; name: string };
export type Plan = {
  id: string;
  revision: number;
  place: string;
  park: string;
  host: boolean;
  owner: string;
  response: string;
  count: number;
  start: number;
  end: number;
  guests?: string[];
  attending?: string[];
};
export type Account = {
  registered: boolean;
  name: string;
  friends: Person[];
  requests: Person[];
  plans: Plan[];
};
export const demo =
  __DEV__ &&
  Platform.OS === "web" &&
  process.env.EXPO_PUBLIC_USE_EMULATORS === "1";
const config = demo
  ? { projectId: "demo-playground", apiKey: "demo-only", appId: "demo" }
  : {
      apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
      projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
      appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
    };
const app = config.apiKey ? initializeApp(config) : null;

export const auth = app
  ? Platform.OS === "web"
    ? getAuth(app)
    : initializeAuth(app, {
        persistence:
          require("firebase/auth").getReactNativePersistence(AsyncStorage),
      })
  : null;
const functions = app ? getFunctions(app, "asia-northeast3") : null;
if (demo && auth && functions) {
  connectAuthEmulator(auth, "http://127.0.0.1:19099", {
    disableWarnings: true,
  });
  connectFunctionsEmulator(functions, "127.0.0.1", 15001);
}
export async function login(email: string, password: string, mode: string) {
  if (!auth) throw Error("인증 서버 연결이 필요합니다.");
  if (mode === "reset") return sendPasswordResetEmail(auth, email);
  if (mode === "join") {
    const { user } = await createUserWithEmailAndPassword(
      auth,
      email,
      password,
    );
    await sendEmailVerification(user);
  } else await signInWithEmailAndPassword(auth, email, password);
}
export async function logout() {
  if (auth) await signOut(auth);
}
export async function api(
  op: string,
  payload: Record<string, unknown> = {},
): Promise<any> {
  if (!app) throw Error("서버 연결을 확인해 주세요.");
  return (
    await httpsCallable(
      functions!,
      op === "directory" ? "directory" : "social",
    )({ ...payload, op })
  ).data;
}
export async function load(show: (p: Park[]) => void) {
  const old = await storage.getItem("catalog");
  const local = old ? JSON.parse(old) : null;
  if (local) show(local.parks);

  const next = await api("directory", { version: local?.version || "" });
  if (next.parks?.length) {
    await storage.setItem("catalog", JSON.stringify(next));
    show(next.parks);
  }
}
export function distance(
  p: Park,
  loc: { latitude: number; longitude: number },
) {
  const rad = Math.PI / 180;
  return (
    12742 *
    Math.asin(
      Math.sqrt(
        Math.sin(((p.lat - loc.latitude) * rad) / 2) ** 2 +
          Math.cos(p.lat * rad) *
            Math.cos(loc.latitude * rad) *
            Math.sin(((p.lng - loc.longitude) * rad) / 2) ** 2,
      ),
    )
  );
}
