import { supabase } from "@/lib/supabase";

export type SoilNodeSummary = {
  id: string;
  deviceId: string;
  title: string;
  moisturePercent: number | null;
  moistureStatus: "Dry" | "Normal" | "Wet" | "No reading";
  batteryLevel: number | null;
  lastRecordedAt: string | null;
  lastSeenAt: string | null;
  connectionStatus: "Online" | "Offline";
};

export type DeviceSummary = {
  id: string;
  title: string;
  detail: string;
  status: string;
  icon: string;
  batteryLevel?: number;
};

export type FarmOverview = {
  moisturePercent: number;
  nodeId: string;
  lastRecordedAt: string | null;
  signalRssi: number | null;
  moistureTrend: number[];
  devices: DeviceSummary[];
  nodes: SoilNodeSummary[];
  hasLiveReadings: boolean;
};

export type ActivityItem = {
  id: string;
  kind: "soil" | "bird" | "repellent";
  icon: string;
  title: string;
  body: string;
  timestamp: string;
  tone: string;
  iconTone: string;
};

export type RepellentState = {
  active: boolean;
  deviceStatus: string;
  lastSeenAt: string | null;
};

// A node must check in at least once during this interval to be considered online.
const NODE_HEARTBEAT_WINDOW_MS = 5 * 60 * 1000;

const fallbackDevices: DeviceSummary[] = [
  {
    id: "node-01",
    title: "Sensor node 01",
    detail: "Awaiting reading",
    status: "Standby",
    icon: "⌁",
  },
  {
    id: "bird-repellent",
    title: "Bird repellent",
    detail: "Ready to use",
    status: "Standby",
    icon: "◒",
  },
];

const fallbackTrend = [36, 38, 39, 41, 42, 42, 43];

export const fallbackOverview: FarmOverview = {
  moisturePercent: 42,
  nodeId: "node-01",
  lastRecordedAt: null,
  signalRssi: null,
  moistureTrend: fallbackTrend,
  devices: fallbackDevices,
  hasLiveReadings: false,
  nodes: [
    {
      id: "node-01",
      deviceId: "Soil Moisture 1",
      title: "Node 01",
      moisturePercent: 42,
      moistureStatus: "Normal",
      batteryLevel: 87,
      lastRecordedAt: null,
      lastSeenAt: null,
      connectionStatus: "Offline",
    },
    {
      id: "node-02",
      deviceId: "Soil Moisture 2",
      title: "Node 02",
      moisturePercent: 48,
      moistureStatus: "Normal",
      batteryLevel: 92,
      lastRecordedAt: null,
      lastSeenAt: null,
      connectionStatus: "Offline",
    },
    {
      id: "node-03",
      deviceId: "Soil Moisture 3",
      title: "Node 03",
      moisturePercent: 30,
      moistureStatus: "Dry",
      batteryLevel: 76,
      lastRecordedAt: null,
      lastSeenAt: null,
      connectionStatus: "Offline",
    },
  ],
};

/**
 * Convert moisture percentage into
 * the AgriGuard status.
 */
function getMoistureStatus(
  moisture: number,
): SoilNodeSummary["moistureStatus"] {
  if (moisture < 35) {
    return "Dry";
  }

  if (moisture <= 55) {
    return "Normal";
  }

  return "Wet";
}

function getConnectionStatus(lastSeenAt: string | null): "Online" | "Offline" {
  if (!lastSeenAt) {
    return "Offline";
  }

  const lastSeenTime = new Date(lastSeenAt).getTime();

  if (Number.isNaN(lastSeenTime)) {
    return "Offline";
  }

  return Date.now() - lastSeenTime <= NODE_HEARTBEAT_WINDOW_MS
    ? "Online"
    : "Offline";
}

function getNodeTitle(deviceId: string): string {
  return deviceId;
}

function getNodeStatusDetail(node: SoilNodeSummary): string {
  if (node.connectionStatus === "Online") {
    return "Heartbeat received";
  }

  return node.lastSeenAt ? "Heartbeat overdue" : "No heartbeat received";
}

/**
 * Load the latest soil moisture data
 * from Supabase.
 */
export async function loadFarmOverview(): Promise<FarmOverview> {
  const [soilResponse, deviceStatusResponse] = await Promise.all([
    supabase
      .from("soil_moisture")
      .select("id, device_id, moisture_level, battery_level, ts")
      .order("ts", { ascending: false })
      .limit(100),
    supabase
      .from("device_status")
      .select("device_id, last_seen")
      .order("device_id", { ascending: true }),
  ]);

  if (soilResponse.error) {
    console.error("SOIL MOISTURE ERROR:", soilResponse.error);
    throw soilResponse.error;
  }

  if (deviceStatusResponse.error) {
    console.error("DEVICE STATUS ERROR:", deviceStatusResponse.error);
    throw deviceStatusResponse.error;
  }

  const soilReadings = soilResponse.data ?? [];
  const deviceStatuses = deviceStatusResponse.data ?? [];

  // The query is newest first, so the first reading found for a device is its latest.
  const latestByDevice = new Map<string, (typeof soilReadings)[number]>();

  for (const row of soilReadings) {
    if (!latestByDevice.has(row.device_id)) {
      latestByDevice.set(row.device_id, row);
    }
  }

  const statusByDevice = new Map(
    deviceStatuses.map((row) => [row.device_id, row]),
  );

  // Include every node which has sent a heartbeat, even if it has not sent a
  // soil reading yet. Soil-only devices are shown as offline until they report
  // to device_status, rather than incorrectly appearing online.
  const deviceIds = [
    ...statusByDevice.keys(),
    ...Array.from(latestByDevice.keys()).filter(
      (deviceId) => !statusByDevice.has(deviceId),
    ),
  ];

  if (deviceIds.length === 0) {
    return fallbackOverview;
  }

  const nodes = deviceIds.map((deviceId) => {
    const latestReading = latestByDevice.get(deviceId);
    const lastSeenAt = statusByDevice.get(deviceId)?.last_seen ?? null;
    const moisture = latestReading
      ? Number(latestReading.moisture_level)
      : null;

    return {
      id: deviceId,
      deviceId,
      title: getNodeTitle(deviceId),
      moisturePercent: moisture,
      moistureStatus:
        moisture === null ? "No reading" : getMoistureStatus(moisture),
      batteryLevel:
        latestReading?.battery_level !== null &&
        latestReading?.battery_level !== undefined
          ? Number(latestReading.battery_level)
          : null,
      lastRecordedAt: latestReading?.ts ?? null,
      lastSeenAt,
      connectionStatus: getConnectionStatus(lastSeenAt),
    };
  });

  // The newest reading overall is used for the large moisture card
  const latest = soilReadings[0];

  return {
    moisturePercent: latest ? Number(latest.moisture_level) : fallbackOverview.moisturePercent,
    nodeId: latest?.device_id ?? nodes[0].deviceId,
    lastRecordedAt: latest?.ts ?? null,
    signalRssi: null,
    moistureTrend: latest ? [Number(latest.moisture_level)] : fallbackTrend,
    devices: nodes.map((node) => ({
      id: node.deviceId,
      title: node.title,
      detail: getNodeStatusDetail(node),
      status: node.connectionStatus,
      icon: "⌁",
    })),
    hasLiveReadings: nodes.some(
      (node) =>
        node.connectionStatus === "Online" && node.moisturePercent !== null,
    ),
    nodes,
  };
}

export async function loadActivity(): Promise<ActivityItem[]> {
  const [soilResponse, birdResponse, repellentResponse] = await Promise.all([
    supabase
      .from("soil_moisture")
      .select("id, device_id, moisture_level, battery_level, ts")
      .order("ts", { ascending: false })
      .limit(30),
    supabase
      .from("bird_activity")
      .select("id, device_id, confidence, model_name, detected_at")
      .order("detected_at", { ascending: false })
      .limit(30),
    supabase
      .from("repellent_activity")
      .select("id, action, source, device_id, ts")
      .order("ts", { ascending: false })
      .limit(30),
  ]);

  if (soilResponse.error) {
    console.error("SOIL ACTIVITY ERROR:", soilResponse.error);
    throw soilResponse.error;
  }

  // The two activity tables are introduced by the accompanying migration. A
  // missing or temporarily unavailable optional source must not hide readings.
  if (birdResponse.error) {
    console.warn("BIRD ACTIVITY UNAVAILABLE:", birdResponse.error.message);
  }

  if (repellentResponse.error) {
    console.warn(
      "REPELLENT ACTIVITY UNAVAILABLE:",
      repellentResponse.error.message,
    );
  }

  const soilItems: ActivityItem[] = (soilResponse.data ?? []).map((row) => {
    const moisture = Number(row.moisture_level);
    const battery = row.battery_level === null || row.battery_level === undefined
      ? null
      : Number(row.battery_level);
    const batteryText = battery === null ? "" : ` · Battery ${battery}%`;

    return {
      id: `soil-${row.id}`,
      kind: "soil",
      icon: "💧",
      title: "Soil reading received",
      body: `${row.device_id} reported ${moisture}% moisture${batteryText}.`,
      timestamp: row.ts,
      tone: "#E7F4FB",
      iconTone: "#23729A",
    };
  });

  const birdItems: ActivityItem[] = (birdResponse.data ?? []).map((row) => {
    const confidence = Number(row.confidence);
    const confidenceText = Number.isFinite(confidence)
      ? ` (${Math.round(confidence * 100)}% confidence)`
      : "";
    const modelName = row.model_name ? ` by ${row.model_name}` : "";

    return {
      id: `bird-${row.id}`,
      kind: "bird",
      icon: "🐦",
      title: "AI bird activity detected",
      body: `${row.device_id} detected bird activity${confidenceText}${modelName}.`,
      timestamp: row.detected_at,
      tone: "#FFF2DF",
      iconTone: "#B66414",
    };
  });

  const repellentItems: ActivityItem[] = (repellentResponse.data ?? []).map(
    (row) => {
      const activated = row.action === "activated";

      return {
        id: `repellent-${row.id}`,
        kind: "repellent",
        icon: "◒",
        title: activated ? "Bird repellent activated" : "Bird repellent stopped",
        body: `${row.device_id} was ${activated ? "activated" : "stopped"} by a manual command.`,
        timestamp: row.ts,
        tone: activated ? "#E6F5E9" : "#F2F4F2",
        iconTone: activated ? "#287A4E" : "#718177",
      };
    },
  );

  return [...soilItems, ...birdItems, ...repellentItems]
    .sort(
      (first, second) =>
        new Date(second.timestamp).getTime() -
        new Date(first.timestamp).getTime(),
    )
    .slice(0, 30);
}

export async function loadRepellentState(): Promise<RepellentState> {
  const { data, error } = await supabase
    .from("bird_repellent_control")
    .select("manual_active")
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    console.error("REPellent STATUS ERROR:", error.message);
    throw error;
  }

  if (!data) {
    throw new Error("Bird repellent control row with id 1 was not found.");
  }

  return {
    active: data.manual_active,
    deviceStatus: data.manual_active ? "active" : "standby",
    lastSeenAt: null,
  };
}

export async function sendRepellentCommand(
  action: "activate" | "stop",
): Promise<void> {
  console.log("[REPellent] Button command:", action);

  const newValue = action === "activate";

  const { data, error, count } = await supabase
    .from("bird_repellent_control")
    .update({ manual_active: newValue })
    .eq("id", 1)
    .select("id, manual_active");

  console.log("[REPellent] Update result:", {
    data,
    error,
    count,
  });

  if (error) {
    console.error("[REPellent] Supabase update failed:", error);
    throw error;
  }

  if (!data || data.length === 0) {
    throw new Error(
      "No row updated. Check the table, row ID, and RLS policies.",
    );
  }

  const { error: activityError } = await supabase
    .from("repellent_activity")
    .insert({
      action: newValue ? "activated" : "stopped",
      source: "manual",
      device_id: "bird_repellent",
    });

  // Command delivery must still work before the activity migration is applied.
  if (activityError) {
    console.warn("REPELLENT ACTIVITY LOG ERROR:", activityError.message);
  }

  console.log("[REPellent] Saved state:", data[0].manual_active);
}
