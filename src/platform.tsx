import React from "react";
import { View, Text } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
export const storage = AsyncStorage;
export function MapPanel(_: any) {
  return (
    <View style={{ backgroundColor: "#e1f0e4", padding: 18, borderRadius: 20 }}>
      <Text>개발용 목록 보기 · 지도는 모바일 앱에서 제공됩니다.</Text>
    </View>
  );
}
export async function token(): Promise<string> {
  throw Error("모바일 앱에서 설정하세요.");
}
