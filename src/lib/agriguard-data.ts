import { supabase } from "@/lib/supabase";

export type SoilNodeSummary = {
  id: string;
  deviceId: string;
  title: string;
  moisturePercent: number;
  moistureStatus: "Dry" | "Normal" | "Wet";
  batteryLevel: number | null;
  lastRecordedAt: string | null;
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

const fallbackDevices: DeviceSummary[] = [
  {
    id: "gateway-01",
    title: "LoRa gateway",
    detail: "Awaiting sync",
    status: "Standby",
    icon: "◌",
  },
  {
    id: "node-01",
    title: "Sensor node 01",
    detail: "Awaiting reading",
    status: "Standby",
    icon: "⌁",
  },
  {
    id: "pi-receiver",
    title: "Pi receiver",
    detail: "Awaiting sync",
    status: "Standby",
    icon: "◉",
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
      title: "Soil Moisture 1",
      moisturePercent: 42,
      moistureStatus: "Normal",
      batteryLevel: 87,
      lastRecordedAt: null,
    },
    {
      id: "node-02",
      deviceId: "Soil Moisture 2",
      title: "Soil Moisture 2",
      moisturePercent: 48,
      moistureStatus: "Normal",
      batteryLevel: 92,
      lastRecordedAt: null,
    },
    {
      id: "node-03",
      deviceId: "Soil Moisture 3",
      title: "Soil Moisture 3",
      moisturePercent: 30,
      moistureStatus: "Dry",
      batteryLevel: 76,
      lastRecordedAt: null,
    },
  ],
};

/**
 * Convert moisture percentage into
 * the AgriGuard status.
 */
function getMoistureStatus(moisture: number): string {
  if (moisture < 35) {
    return "Dry";
  }

  if (moisture <= 55) {
    return "Normal";
  }

  return "Wet";
}

/**
 * Load the latest soil moisture data
 * from Supabase.
 */
export async function loadFarmOverview(): Promise<FarmOverview> {
  const { data, error } = await supabase
    .from("soil_moisture")
    .select("id, device_id, moisture_level, battery_level, ts")
    .order("ts", { ascending: false })
    .limit(100);

  if (error) {
    console.error("SUPABASE ERROR:", error);
    throw error;
  }

  if (!data || data.length === 0) {
    console.log("NO DATA FOUND");
    return fallbackOverview;
  }

  console.log("DATA:", data);

  // Get the newest record for each soil moisture device
  const latestByDevice = new Map<string, (typeof data)[number]>();

  for (const row of data) {
    if (!latestByDevice.has(row.device_id)) {
      latestByDevice.set(row.device_id, row);
    }
  }

  // Convert the latest records into node cards
  const nodes = Array.from(latestByDevice.values())
    .slice(0, 3)
    .map((row, index) => {
      const moisture = Number(row.moisture_level);

      let moistureStatus: "Dry" | "Normal" | "Wet";

      if (moisture < 35) {
        moistureStatus = "Dry";
      } else if (moisture <= 55) {
        moistureStatus = "Normal";
      } else {
        moistureStatus = "Wet";
      }

      return {
        id: String(row.id),
        deviceId: row.device_id,
        title: `Soil Moisture ${index + 1}`,
        moisturePercent: moisture,
        moistureStatus,
        batteryLevel:
          row.battery_level !== null && row.battery_level !== undefined
            ? Number(row.battery_level)
            : null,
        lastRecordedAt: row.ts,
      };
    });

  // The newest reading overall is used for the large moisture card
  const latest = data[0];

  console.log("LATEST READING:", latest);
  console.log("NODES:", nodes);

  return {
    moisturePercent: Number(latest.moisture_level),
    nodeId: latest.device_id,
    lastRecordedAt: latest.ts,
    signalRssi: null,
    moistureTrend: [Number(latest.moisture_level)],
    devices: fallbackDevices,
    hasLiveReadings: true,
    nodes: nodes,
  };
}

export async function loadActivity(): Promise<ActivityItem[]> {
  return [];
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

  console.log("[REPellent] Saved state:", data[0].manual_active);
}
