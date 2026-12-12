import type { SupportedStorage } from "@supabase/supabase-js";

let rememberDevice = true;

export function setRememberDevice(remember: boolean) {
  rememberDevice = remember;
}

export const authStorage: SupportedStorage = {
  getItem(key) {
    const temporaryValue = window.sessionStorage.getItem(key);
    if (temporaryValue !== null) {
      rememberDevice = false;
      return temporaryValue;
    }

    const persistentValue = window.localStorage.getItem(key);
    if (persistentValue !== null) {
      rememberDevice = true;
      return persistentValue;
    }
    return null;
  },
  setItem(key, value) {
    if (rememberDevice) {
      window.localStorage.setItem(key, value);
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, value);
      window.localStorage.removeItem(key);
    }
  },
  removeItem(key) {
    window.localStorage.removeItem(key);
    window.sessionStorage.removeItem(key);
  },
};
