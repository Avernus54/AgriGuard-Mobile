const PI_URL = "http://10.42.0.1:5000";

// Must match SETUP_TOKEN in provision_server.py.
// Replace this placeholder with your newly generated token.
const SETUP_TOKEN = "YOUR_NEW_TOKEN";

async function piRequest(path: string, options: RequestInit = {}) {
  const response = await fetch(`${PI_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-Setup-Token": SETUP_TOKEN,
      ...options.headers,
    },
  });

  const responseText = await response.text();

  let data: any;

  try {
    data = JSON.parse(responseText);
  } catch {
    data = { error: responseText };
  }

  if (!response.ok) {
    throw new Error(
      `HTTP ${response.status}: ${
        data.error || data.message || "Request failed"
      }`,
    );
  }

  return data;
}

export async function checkPiStatus() {
  return piRequest("/health");
}

export async function connectPiWifi(ssid: string, password: string) {
  return piRequest("/connect", {
    method: "POST",
    body: JSON.stringify({
      ssid,
      password,
    }),
  });
}
