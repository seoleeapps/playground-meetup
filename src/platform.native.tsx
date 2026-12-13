import React from "react";
import MapView, { Marker } from "react-native-maps";
import { Platform, PermissionsAndroid } from "react-native";
import {
  getMessaging,
  requestPermission,
  getToken,
} from "@react-native-firebase/messaging";
export { default as storage } from "expo-sqlite/kv-store";
import type { Park } from "./service";
export function MapPanel({
  parks,
  open,
}: {
  parks: Park[];
  open: (p: Park) => void;
}) {
  const a = parks[0];
  const [box, setBox] = React.useState({
    latitude: a.lat,
    longitude: a.lng,
    latitudeDelta: 0.026,
    longitudeDelta: 0.026,
  });
  return (
    <MapView
      style={{ height: 265 }}
      initialRegion={box}
      onRegionChangeComplete={setBox}
    >
      {parks
        .filter(
          (p) =>
            Math.abs(p.lat - box.latitude) <= box.latitudeDelta / 2 &&
            Math.abs(p.lng - box.longitude) <= box.longitudeDelta / 2,
        )
        .slice(0, 100)
        .map((p) => (
          <Marker
            key={p.id}
            coordinate={{ latitude: p.lat, longitude: p.lng }}
            title={p.name}
            onPress={() => open(p)}
          />
        ))}
    </MapView>
  );
}
export async function token() {
  const m = getMessaging();
  if (
    Platform.OS === "android" &&
    Number(Platform.Version) >= 33 &&
    (await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    )) !== "granted"
  )
    throw Error("알림 권한을 확인하세요.");
  if (Platform.OS === "ios" && (await requestPermission(m)) < 1)
    throw Error("알림 권한을 확인하세요.");
  return getToken(m);
}
