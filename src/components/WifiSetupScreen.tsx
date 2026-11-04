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

const API_URL = "http://10.42.0.1:5000";

// Use the same token configured in provision_server.py
const SETUP_TOKEN = "Y_gJTyYX1lsAcythZQVhIO8VhleaOMeq";

export default function WifiSetupScreen() {
  const [ssid, setSsid] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("Not connected");

  const connectWifi = async () => {
    if (!ssid.trim()) {
      Alert.alert("Missing Wi-Fi", "Enter your Wi-Fi name.");
      return;
    }

    setLoading(true);
    setStatus("Connecting...");

    try {
      const response = await fetch(`${API_URL}/connect`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Setup-Token": SETUP_TOKEN,
        },
        body: JSON.stringify({
          ssid: ssid.trim(),
          password: password,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Connection failed");
      }

      setStatus("Connected");
      Alert.alert("AgriGuard", "Raspberry Pi connected to Wi-Fi!");
    } catch (error: any) {
      setStatus("Connection needs checking");
      Alert.alert(
        "Connection Error",
        error.message || "Cannot communicate with Raspberry Pi.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>AgriGuard</Text>

      <Text style={styles.heading}>Raspberry Pi Wi-Fi Setup</Text>

      <Text style={styles.subtitle}>
        Connect your Raspberry Pi to any available Wi-Fi network.
      </Text>

      <View style={styles.statusBox}>
        <Text style={styles.label}>Raspberry Pi Status</Text>
        <Text style={styles.status}>{status}</Text>
        <Text style={styles.ip}>10.42.0.1</Text>
      </View>

      <Text style={styles.label}>Wi-Fi Network Name</Text>

      <TextInput
        style={styles.input}
        placeholder="Enter Wi-Fi name"
        value={ssid}
        onChangeText={setSsid}
        autoCapitalize="none"
      />

      <Text style={styles.label}>Wi-Fi Password</Text>

      <TextInput
        style={styles.input}
        placeholder="Enter Wi-Fi password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
      />

      <Pressable
        style={[styles.button, loading && styles.disabled]}
        onPress={connectWifi}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text style={styles.buttonText}>Connect Raspberry Pi</Text>
        )}
      </Pressable>

      <Text style={styles.note}>
        Connect your phone to the AgriGuard-Setup hotspot before submitting your
        Wi-Fi credentials.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 24,
    backgroundColor: "#F7F9F7",
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#216B43",
    marginBottom: 30,
  },
  heading: {
    fontSize: 23,
    fontWeight: "bold",
    color: "#202820",
  },
  subtitle: {
    color: "#777",
    marginTop: 8,
    marginBottom: 24,
  },
  statusBox: {
    backgroundColor: "#E7F4EA",
    padding: 18,
    borderRadius: 12,
    marginBottom: 25,
  },
  label: {
    fontWeight: "600",
    marginBottom: 9,
    color: "#333",
  },
  status: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#216B43",
  },
  ip: {
    color: "#777",
    marginTop: 5,
  },
  input: {
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#DDD",
    borderRadius: 10,
    padding: 15,
    marginBottom: 20,
    color: "#222",
  },
  button: {
    backgroundColor: "#216B43",
    padding: 17,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 10,
  },
  disabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: "white",
    fontWeight: "bold",
    fontSize: 16,
  },
  note: {
    color: "#777",
    fontSize: 12,
    textAlign: "center",
    marginTop: 20,
  },
});
