const DEFAULT_PI_URL = "http://10.42.0.1:5000";
const REQUEST_TIMEOUT_MS = 12_000;

export type PiStatus = {
  success?: boolean;
  wifi_connected?: boolean;
  ssid?: string | null;
  ip_address?: string | null;
  message?: string;
};

export type PiWifiConnection = {
  success?: boolean;
  accepted?: boolean;
  message?: string;
};

function piBaseUrl() {
  return (process.env.EXPO_PUBLIC_PI_SETUP_URL || DEFAULT_PI_URL).replace(
    /\/+$/,
    "",
  );
}

async function piRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const setupToken = process.env.EXPO_PUBLIC_PI_SETUP_TOKEN;

  try {
    const response = await fetch(`${piBaseUrl()}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(setupToken ? { "X-Setup-Token": setupToken } : {}),
        ...options.headers,
      },
    });
    const responseText = await response.text();
    let data: Record<string, unknown> = {};

    if (responseText) {
      try {
        data = JSON.parse(responseText) as Record<string, unknown>;
      } catch {
        throw new Error("Raspberry Pi returned an invalid response.");
      }
    }

    if (!response.ok) {
      const message =
        typeof data.message === "string"
          ? data.message
          : typeof data.error === "string"
            ? data.error
            : "Raspberry Pi request failed.";
      throw new Error(message);
    }

    return data as T;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Raspberry Pi did not respond. Check the setup hotspot.");
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function checkPiStatus() {
  return piRequest<PiStatus>("/health");
}

export function connectPiWifi(ssid: string, password: string) {
  return piRequest<PiWifiConnection>("/connect", {
    method: "POST",
    body: JSON.stringify({ ssid, password }),
  });
}
