import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { Platform } from "react-native";
import "react-native-url-polyfill/auto";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

// Web storage that safely handles server-side rendering
const webStorage = {
  getItem: async (storageKey: string) => {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(storageKey);
  },

  setItem: async (storageKey: string, value: string) => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(storageKey, value);
  },

  removeItem: async (storageKey: string) => {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(storageKey);
  },
};

// Use AsyncStorage on Android/iOS and localStorage on web
const authStorage = Platform.OS === "web" ? webStorage : AsyncStorage;

export const supabase = createClient(url, key, {
  auth: {
    storage: authStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
