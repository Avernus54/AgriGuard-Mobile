import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type BirdActivityPayload = {
  device_id?: unknown;
  confidence?: unknown;
  model_name?: unknown;
  detected_at?: unknown;
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const ingestKey = Deno.env.get("BIRD_ACTIVITY_INGEST_KEY");
  const authorization = request.headers.get("Authorization");

  if (!ingestKey || authorization !== `Bearer ${ingestKey}`) {
    return json({ error: "Unauthorized" }, 401);
  }

  let payload: BirdActivityPayload;

  try {
    payload = await request.json();
  } catch {
    return json({ error: "Body must be valid JSON" }, 400);
  }

  const deviceId = typeof payload.device_id === "string"
    ? payload.device_id.trim()
    : "";
  const confidence = Number(payload.confidence);

  if (!deviceId || !Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
    return json(
      { error: "device_id and confidence (from 0 through 1) are required" },
      400,
    );
  }

  // Low-confidence predictions are not persisted or sent to farmers.
  if (confidence < 0.5) {
    return json({ saved: false, reason: "confidence below threshold" });
  }

  const modelName = typeof payload.model_name === "string" && payload.model_name.trim()
    ? payload.model_name.trim()
    : "AI model";
  const detectedAt = typeof payload.detected_at === "string"
    ? payload.detected_at
    : new Date().toISOString();

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: "Function is missing Supabase server credentials" }, 500);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const { data, error } = await supabase
    .from("bird_activity")
    .insert({
      device_id: deviceId,
      confidence,
      model_name: modelName,
      detected_at: detectedAt,
    })
    .select("id")
    .single();

  if (error) {
    console.error("Unable to save bird activity", error);
    return json({ error: "Unable to save bird activity" }, 500);
  }

  return json({ saved: true, id: data.id }, 201);
});
