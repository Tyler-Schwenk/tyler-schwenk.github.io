import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

/** reads saved json, or null if there's none or it can't be read: losing a preference shouldn't stop the app. */
export async function readSaved<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch (err) {
    console.warn(`couldn't read ${key} from this phone, starting it over`, err);
    return null;
  }
}

export function save(key: string, value: unknown): void {
  AsyncStorage.setItem(key, JSON.stringify(value)).catch((err: unknown) => {
    console.warn(`couldn't save ${key} on this phone, it'll be forgotten when the app closes`, err);
  });
}

/** like readSaved, from the phone's keychain. for logins and keys. */
export async function readSecret<T>(key: string): Promise<T | null> {
  try {
    const raw = await SecureStore.getItemAsync(key);
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch (err) {
    console.warn(`couldn't read ${key} from the keychain, starting it over`, err);
    return null;
  }
}

/** null forgets it. */
export function saveSecret(key: string, value: unknown): void {
  const done = value === null ? SecureStore.deleteItemAsync(key) : SecureStore.setItemAsync(key, JSON.stringify(value));
  done.catch((err: unknown) => {
    console.warn(`couldn't save ${key} in the keychain, it'll be forgotten when the app closes`, err);
  });
}
