import { Stack } from "expo-router";
import { useState } from "react";

import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { checkPiStatus, connectPiWifi } from "../services/raspberryPi";

export default function WifiSetupScreen() {
  const [ssid, setSsid] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);

  const [status, setStatus] = useState("Not checked");

  // CHECK RASPBERRY PI CONNECTION
  const checkConnection = async () => {
    setChecking(true);

    try {
      const result = await checkPiStatus();

      console.log("RASPBERRY PI RESPONSE:", result);

      setStatus(result.wifi_connected ? "Connected" : "Not connected");

      Alert.alert(
        "Raspberry Pi",
        `Server reachable!\n\nWi-Fi: ${
          result.wifi_connected ? "Connected" : "Not connected"
        }\nIP Address: ${result.ip_address || "Unavailable"}`,
      );
    } catch (error) {
      console.log("RASPBERRY PI ERROR:", error);

      setStatus("Unavailable");

      Alert.alert(
        "Connection Error",
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      setChecking(false);
    }
  };

  // CONNECT RASPBERRY PI TO NEW WIFI
  const handleConnect = async () => {
    if (!ssid.trim()) {
      Alert.alert("Missing Information", "Enter a Wi-Fi name.");
      return;
    }

    if (password.length > 0 && password.length < 8) {
      Alert.alert(
        "Invalid Password",
        "Wi-Fi password must contain at least 8 characters.",
      );
      return;
    }

    setLoading(true);
    setStatus("Connecting...");

    try {
      const result = await connectPiWifi(ssid.trim(), password);

      setStatus("Connected");

      Alert.alert(
        "AgriGuard",
        result.message || "Wi-Fi connection request sent successfully.",
      );
    } catch (error) {
      console.log("WIFI CONFIGURATION ERROR:", error);

      setStatus("Connection needs verification");

      Alert.alert(
        "Wi-Fi Configuration",
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      setLoading(false);
      setPassword("");
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: "Wi-Fi Configuration",
        }}
      />

      <ScrollView contentContainerStyle={styles.container}>
        {/* HEADER */}
        <View style={styles.header}>
          <Text style={styles.brand}>AgriGuard</Text>

          <Text style={styles.title}>Raspberry Pi Setup</Text>

          <Text style={styles.subtitle}>
            Connect your AgriGuard base station to any Wi-Fi network.
          </Text>
        </View>

        {/* RASPBERRY PI STATUS */}
        <View style={styles.statusCard}>
          <Text style={styles.label}>Raspberry Pi Connection</Text>

          <Text style={styles.status}>{status}</Text>

          <Text style={styles.ip}>Setup address: 10.42.0.1</Text>

          <Pressable
            style={styles.secondaryButton}
            onPress={checkConnection}
            disabled={checking}
          >
            {checking ? (
              <ActivityIndicator color="#216B43" />
            ) : (
              <Text style={styles.secondaryText}>Check Connection</Text>
            )}
          </Pressable>
        </View>

        {/* WIFI FORM */}
        <View style={styles.form}>
          <Text style={styles.label}>Wi-Fi Network Name</Text>

          <TextInput
            style={styles.input}
            placeholder="Enter Wi-Fi SSID"
            value={ssid}
            onChangeText={setSsid}
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Text style={styles.label}>Wi-Fi Password</Text>

          <TextInput
            style={styles.input}
            placeholder="Enter Wi-Fi password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />

          {/* CONNECT BUTTON */}
          <Pressable
            style={[styles.primaryButton, loading && styles.disabled]}
            onPress={handleConnect}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryText}>Connect Raspberry Pi</Text>
            )}
          </Pressable>

          <Text style={styles.note}>
            Connect your phone to AgriGuard-Setup before sending Wi-Fi
            credentials.
          </Text>
        </View>
      </ScrollView>
    </>
  );
}

// STYLES
const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 22,
    backgroundColor: "#F7F9F7",
  },

  header: {
    marginBottom: 25,
  },

  brand: {
    fontSize: 26,
    fontWeight: "bold",
    color: "#216B43",
  },

  title: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#222",
    marginTop: 20,
  },

  subtitle: {
    color: "#777",
    marginTop: 8,
    lineHeight: 21,
  },

  statusCard: {
    backgroundColor: "#E7F4EA",
    borderRadius: 14,
    padding: 18,
    marginBottom: 25,
  },

  label: {
    fontWeight: "600",
    color: "#333",
    marginBottom: 10,
  },

  status: {
    color: "#216B43",
    fontWeight: "bold",
    fontSize: 18,
  },

  ip: {
    color: "#777",
    marginTop: 6,
  },

  form: {
    gap: 12,
  },

  input: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DDDDDD",
    borderRadius: 10,
    padding: 15,
    fontSize: 15,
    marginBottom: 8,
    color: "#222",
  },

  primaryButton: {
    backgroundColor: "#216B43",
    padding: 17,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 10,
  },

  primaryText: {
    color: "#FFFFFF",
    fontWeight: "bold",
    fontSize: 16,
  },

  secondaryButton: {
    borderWidth: 1,
    borderColor: "#216B43",
    borderRadius: 9,
    padding: 11,
    alignItems: "center",
    marginTop: 14,
  },

  secondaryText: {
    color: "#216B43",
    fontWeight: "600",
  },

  disabled: {
    opacity: 0.6,
  },

  note: {
    textAlign: "center",
    fontSize: 12,
    color: "#777",
    lineHeight: 19,
    marginTop: 12,
  },
});
