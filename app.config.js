const id = "com.seoleeapps.playgroundmeetup";
module.exports = {
  name: "모두의 놀이터",
  slug: "playground-meetup",
  version: "1.0.0",
  scheme: "playgroundmeetup",
  ios: {
    bundleIdentifier: id,
    googleServicesFile: "./GoogleService-Info.plist",
    infoPlist: {
      NSLocationWhenInUseUsageDescription:
        "가까운 놀이터를 거리순으로 보여줄 때만 사용합니다.",
    },
  },
  android: {
    package: id,
    googleServicesFile: "./google-services.json",
    permissions: ["android.permission.POST_NOTIFICATIONS"],
  },
  plugins: [
    "expo-sqlite",
    "@react-native-firebase/app",
    "@react-native-firebase/messaging",
    ["expo-build-properties", { ios: { useFrameworks: "static" } }],
    [
      "react-native-maps",
      { androidGoogleMapsApiKey: process.env.ANDROID_MAPS_KEY },
    ],
  ],
};
