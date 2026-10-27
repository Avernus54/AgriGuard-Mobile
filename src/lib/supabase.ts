import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import "react-native-url-polyfill/auto";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

console.log("SUPABASE URL:", url);
console.log("SUPABASE KEY EXISTS:", !!key);

if (!url || !key) {
  throw new Error("Supabase environment variables are missing.");
}

export const supabase = createClient(url, key, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Activate manual bird repellent
export const activateBirdRepellent = async (): Promise<boolean> => {
  const { error } = await supabase
    .from("bird_repellent_control")
    .update({ manual_active: true })
    .eq("id", 1);

  if (error) {
    console.error("Activate bird repellent error:", error.message);
    return false;
  }

  console.log("Bird repellent activated");
  return true;
};

// Disable manual bird repellent
export const disableBirdRepellent = async (): Promise<boolean> => {
  const { error } = await supabase
    .from("bird_repellent_control")
    .update({ manual_active: false })
    .eq("id", 1);

  if (error) {
    console.error("Disable bird repellent error:", error.message);
    return false;
  }

  console.log("Bird repellent disabled");
  return true;
};
