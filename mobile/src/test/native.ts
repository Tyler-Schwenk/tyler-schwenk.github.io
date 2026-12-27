/** stand-ins for the phone parts the tests' code touches. runs before every test file. */

jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));

jest.mock("react-native-keyboard-controller", () => require("react-native-keyboard-controller/jest"));

jest.mock("@react-native-community/netinfo", () => require("@react-native-community/netinfo/jest/netinfo-mock"));

jest.mock("react-native-worklets", () => require("react-native-worklets/lib/module/mock"));

jest.mock("expo-secure-store", () => {
  const saved = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => saved.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => void saved.set(key, value)),
    deleteItemAsync: jest.fn(async (key: string) => void saved.delete(key)),
  };
});

jest.mock("~/player/nativePlayer", () => ({
  createNativePlayer: () => ({ currentTime: 0, play: jest.fn(), pause: jest.fn(), load: jest.fn(), seekTo: jest.fn(), showOnLockScreen: jest.fn(), onStatus: jest.fn() }),
}));
