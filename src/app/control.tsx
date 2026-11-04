import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  loadRepellentState,
  RepellentState,
  sendRepellentCommand,
} from "@/lib/agriguard-data";

export default function ControlScreen() {
  const [repellent, setRepellent] = useState<RepellentState>({
    active: false,
    deviceStatus: "standby",
    lastSeenAt: null,
  });
  const [isSending, setIsSending] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [commandMessage, setCommandMessage] = useState<string | null>(null);

  const refreshRepellentState = useCallback(async () => {
    try {
      setRepellent(await loadRepellentState());
      setConnectionError(null);
    } catch {
      setConnectionError("The repellent status is currently unavailable.");
    }
  }, []);

  useEffect(() => {
    const refreshTimeout = setTimeout(() => void refreshRepellentState(), 0);
    return () => {
      clearTimeout(refreshTimeout);
    };
  }, [refreshRepellentState]);

  const sendCommand = async () => {
    if (isSending) return;

    setIsSending(true);
    setCommandMessage(null);

    try {
      const action = repellent.active ? "stop" : "activate";

      console.log("[REPellent] Sending:", action);

      await sendRepellentCommand(action);

      await refreshRepellentState();

      setCommandMessage("Command saved to Supabase.");
    } catch (error) {
      console.error("[REPellent] Button failed:", error);

      setCommandMessage(
        error instanceof Error
          ? error.message
          : "Command failed. Check the Expo logs.",
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <SafeAreaView edges={["top", "left", "right"]} style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.eyebrow}>FIELD CONTROL</Text>
          <Text style={styles.title}>Bird repellent</Text>
          <Text style={styles.subtitle}>
            Control the manual repellent installed at Plot A.
          </Text>

          <View
            style={[styles.heroCard, repellent.active && styles.heroCardActive]}
          >
            <View style={styles.heroTop}>
              <View style={styles.birdIconCircle}>
                <Text style={styles.birdIcon}>◒</Text>
              </View>
              <View
                style={[
                  styles.statePill,
                  repellent.active && styles.statePillActive,
                ]}
              >
                <View
                  style={[
                    styles.stateDot,
                    repellent.active && styles.stateDotActive,
                  ]}
                />
                <Text
                  style={[
                    styles.stateText,
                    repellent.active && styles.stateTextActive,
                  ]}
                >
                  {repellent.deviceStatus.toUpperCase()}
                </Text>
              </View>
            </View>
            <Text style={styles.heroTitle}>
              {repellent.active ? "Repellent is running" : "Ready when you are"}
            </Text>
            <Text style={styles.heroText}>
              {repellent.active
                ? "The Raspberry Pi has acknowledged the latest command. The mechanism is currently active."
                : "The mechanism is available for an authenticated manual command."}
            </Text>

            <Pressable
              accessibilityRole="button"
              disabled={isSending}
              onPress={sendCommand}
              style={({ pressed }) => [
                styles.commandButton,
                repellent.active && styles.commandButtonStop,
                (pressed || isSending) && styles.buttonPressed,
              ]}
            >
              <Text style={styles.commandButtonText}>
                {isSending
                  ? "Sending command…"
                  : repellent.active
                    ? "Stop repellent"
                    : "Activate repellent"}
              </Text>
              <Text style={styles.commandArrow}>→</Text>
            </Pressable>
          </View>

          <View style={styles.securityNotice}>
            <Text style={styles.demoIcon}>i</Text>
            <Text style={styles.demoText}>
              Manual commands are saved to Supabase. Once activity logging is
              enabled, each command also appears in the Activity feed.
            </Text>
          </View>

          {connectionError && (
            <Text style={styles.connectionNotice}>{connectionError}</Text>
          )}
          {commandMessage && (
            <Text style={styles.commandNotice}>{commandMessage}</Text>
          )}

          <Text style={styles.sectionTitle}>Control settings</Text>
          <View style={styles.settingsCard}>
            <View style={styles.settingRow}>
              <View style={styles.settingIcon}>
                <Text style={styles.settingEmoji}>⚙</Text>
              </View>
              <View style={styles.settingCopy}>
                <Text style={styles.settingTitle}>Automatic protection</Text>
                <Text style={styles.settingText}>
                  Trigger from your future schedule or sensor rules.
                </Text>
              </View>
              <Text style={styles.settingValue}>Coming soon</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.settingRow}>
              <View style={styles.settingIcon}>
                <Text style={styles.settingEmoji}>◷</Text>
              </View>
              <View style={styles.settingCopy}>
                <Text style={styles.settingTitle}>Command duration</Text>
                <Text style={styles.settingText}>
                  Manual operation continues until you disable it.
                </Text>
              </View>
              <Text style={styles.settingValue}>Until disabled</Text>
            </View>
          </View>

          <Text style={styles.sectionTitle}>Connection details</Text>
          <View style={styles.detailsCard}>
            <DetailRow label="Raspberry Pi receiver" value="Online" connected />
            <DetailRow
              label="Last device check"
              value={
                repellent.lastSeenAt
                  ? formatRelativeTime(repellent.lastSeenAt)
                  : "Not reported yet"
              }
            />
            <DetailRow label="Command path" value="Local demo" />
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function DetailRow({
  label,
  value,
  connected = false,
}: {
  label: string;
  value: string;
  connected?: boolean;
}) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <View style={styles.detailValueRow}>
        {connected && <View style={styles.detailDot} />}
        <Text
          style={[styles.detailValue, connected && styles.detailValueConnected]}
        >
          {value}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F5F8F4" },
  safeArea: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 17, paddingBottom: 32 },
  eyebrow: {
    color: "#5C8068",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.4,
  },
  title: {
    color: "#173A28",
    fontSize: 29,
    fontWeight: "800",
    letterSpacing: -0.7,
    marginTop: 6,
  },
  subtitle: { color: "#74857A", fontSize: 13, lineHeight: 19, marginTop: 5 },
  heroCard: {
    padding: 21,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3ECE5",
    borderRadius: 25,
    marginTop: 26,
  },
  heroCardActive: { backgroundColor: "#E6F5E9", borderColor: "#CDE9D4" },
  heroTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  birdIconCircle: {
    width: 48,
    height: 48,
    backgroundColor: "#EFF7F0",
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  birdIcon: { color: "#287A4E", fontSize: 28, fontWeight: "700" },
  statePill: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    paddingVertical: 6,
    paddingHorizontal: 9,
    borderRadius: 14,
    backgroundColor: "#F1F3F1",
  },
  statePillActive: { backgroundColor: "#CFF0D7" },
  stateDot: {
    width: 6,
    height: 6,
    borderRadius: 6,
    backgroundColor: "#9AA69D",
  },
  stateDotActive: { backgroundColor: "#2E9A58" },
  stateText: {
    color: "#6F7D73",
    fontSize: 10,
    letterSpacing: 0.8,
    fontWeight: "900",
  },
  stateTextActive: { color: "#1D7843" },
  heroTitle: {
    color: "#20402D",
    fontSize: 22,
    fontWeight: "800",
    marginTop: 23,
    letterSpacing: -0.5,
  },
  heroText: { color: "#6F8075", fontSize: 13, lineHeight: 19, marginTop: 6 },
  commandButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#1B7D4A",
    borderRadius: 15,
    paddingHorizontal: 17,
    paddingVertical: 16,
    marginTop: 23,
  },
  commandButtonStop: { backgroundColor: "#C65A44" },
  buttonPressed: { opacity: 0.76 },
  commandButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  commandArrow: { color: "#FFFFFF", fontSize: 20, fontWeight: "500" },
  securityNotice: {
    flexDirection: "row",
    gap: 10,
    backgroundColor: "#FFF7E6",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#F4E7C5",
    padding: 14,
    marginTop: 15,
    alignItems: "flex-start",
  },
  demoIcon: {
    color: "#A97918",
    fontSize: 12,
    fontWeight: "900",
    width: 18,
    height: 18,
    borderWidth: 1,
    borderColor: "#D9AF4C",
    borderRadius: 10,
    textAlign: "center",
    lineHeight: 17,
  },
  demoText: { flex: 1, color: "#806A36", fontSize: 11, lineHeight: 16 },
  connectionNotice: {
    color: "#9A6D20",
    backgroundColor: "#FFF7E7",
    borderColor: "#F0DEB5",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 10,
  },
  commandNotice: {
    color: "#35624A",
    backgroundColor: "#E7F5E9",
    borderColor: "#CDEAD4",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 10,
  },
  sectionTitle: {
    color: "#203D2B",
    fontSize: 17,
    fontWeight: "800",
    marginTop: 29,
    marginBottom: 12,
  },
  settingsCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E7EEE8",
    paddingHorizontal: 15,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 15,
    gap: 11,
  },
  settingIcon: {
    width: 32,
    height: 32,
    backgroundColor: "#EFF7F0",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 11,
  },
  settingEmoji: { color: "#347E54", fontSize: 16, fontWeight: "800" },
  settingCopy: { flex: 1 },
  settingTitle: { color: "#385242", fontSize: 12, fontWeight: "800" },
  settingText: { color: "#829187", fontSize: 11, lineHeight: 15, marginTop: 3 },
  settingValue: { color: "#348258", fontSize: 11, fontWeight: "800" },
  divider: { height: 1, backgroundColor: "#EDF1ED", marginLeft: 43 },
  detailsCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E7EEE8",
    paddingHorizontal: 16,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#EEF2EF",
  },
  detailLabel: { color: "#65766B", fontSize: 12 },
  detailValueRow: { flexDirection: "row", gap: 5, alignItems: "center" },
  detailDot: {
    width: 6,
    height: 6,
    borderRadius: 6,
    backgroundColor: "#3CAE67",
  },
  detailValue: { color: "#456452", fontSize: 11, fontWeight: "800" },
  detailValueConnected: { color: "#2B8A54" },
});

function formatRelativeTime(timestamp: string) {
  const minutes = Math.max(
    0,
    Math.round((Date.now() - new Date(timestamp).getTime()) / 60000),
  );
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return `${hours} hr${hours === 1 ? "" : "s"} ago`;
}
