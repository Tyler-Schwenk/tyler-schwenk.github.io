import type { ExpoConfig } from "expo/config";

// the one place the app's name is set. the fallback if a store won't take it is "The Den"
const APP_NAME = "Opium Den";
// permanent once either store has a release
const APP_ID = "live.opiumden.app";
const EAS_PROJECT_ID = "335141fe-fa5d-42be-8e25-9dbf688596dd";
const SITE_HOST = "opiumden.live";
const BACKGROUND = "#030605";
// the site's pages the app has too. the rest (/alerts, /admin) stay in the browser, and
// the site's apple-app-site-association says the same for iphones (docs/RELEASE.md)
const LINKED_PATHS = ["/set", "/dj", "/room", "/artists", "/about", "/rules", "/privacy", "/booth", "/reset"];

const config: ExpoConfig = {
  name: APP_NAME,
  slug: "opium-den",
  owner: "tyler-schwenk",
  scheme: "opiumden",
  version: "1.0.0",
  // an over the air update only reaches builds with the same version
  runtimeVersion: { policy: "appVersion" },
  updates: { url: `https://u.expo.dev/${EAS_PROJECT_ID}` },
  platforms: ["ios", "android"],
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "dark",
  backgroundColor: BACKGROUND,
  ios: {
    bundleIdentifier: APP_ID,
    supportsTablet: true,
    associatedDomains: [`applinks:${SITE_HOST}`],
    infoPlist: { ITSAppUsesNonExemptEncryption: false },
  },
  android: {
    package: APP_ID,
    // not in git, so expo's build servers get it as a file variable
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json",
    adaptiveIcon: {
      foregroundImage: "./assets/icon-foreground.png",
      monochromeImage: "./assets/icon-monochrome.png",
      backgroundColor: BACKGROUND,
    },
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: true,
        data: [{ scheme: "https", host: SITE_HOST, path: "/" }, ...LINKED_PATHS.map((pathPrefix) => ({ scheme: "https", host: SITE_HOST, pathPrefix }))],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ],
    blockedPermissions: ["android.permission.RECORD_AUDIO"],
  },
  plugins: [
    "expo-router",
    "expo-font",
    "expo-secure-store",
    "expo-image",
    "expo-status-bar",
    ["expo-audio", { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: true }],
    ["expo-notifications", { icon: "./assets/icon-monochrome.png", color: "#ff5a3a" }],
    [
      "expo-image-picker",
      {
        photosPermission: "Pick a picture for your dancer, your page or a set's cover.",
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
    ["expo-splash-screen", { image: "./assets/splash.png", imageWidth: 220, backgroundColor: BACKGROUND }],
  ],
  extra: { eas: { projectId: EAS_PROJECT_ID } },
  experiments: { typedRoutes: true, reactCompiler: true },
};

export default config;
