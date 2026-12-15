// Verschickt Push-Nachrichten. Zwei Wege hinein:
//  1. die Datenbank mit x-push-secret (Erinnerungen, alle 5 Minuten geprüft)
//  2. eine angemeldete Person mit ihrem Token (Testnachricht, nur an eigene Geräte)
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

type Sub = { endpoint: string; p256dh: string; auth: string };

const url = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
  JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}").default;
const db = createClient(url, serviceKey, { auth: { persistSession: false } });

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const lines = [
  ["Yo, wie war dein Tag?", "Drei gute Sachen. Dauert zwei Sekunden."],
  ["Was war heute gut?", "Es darf auch einfach Käse gewesen sein."],
  ["Kurz bevor du schläfst", "Eine Sache reicht auch."],
  ["Dein Fenster ist noch dunkel", "Was hat dich heute gefreut?"],
  ["Tagesrecap", "Gab's ein Tier? Meistens gab's ein Tier."],
  ["Heute war eher nix?", "Dann reicht eine kleine Sache. Oder Schlaf."],
];

async function config() {
  let { data, error } = await db.rpc("push_config");
  if (error) throw error;
  if (!data.vapid_private) {
    const k = webpush.generateVAPIDKeys();
    await db.rpc("push_store_keys", { p_public: k.publicKey, p_private: k.privateKey });
    ({ data, error } = await db.rpc("push_config"));
    if (error) throw error;
  }
  return data as Record<string, string>;
}

async function send(subs: Sub[], cfg: Record<string, string>, test: boolean) {
  const vapidDetails = { subject: url, publicKey: cfg.vapid_public, privateKey: cfg.vapid_private };
  const results = await Promise.all(subs.map(async (s) => {
    const [title, body] = test
      ? ["Klappt!", "So meldet sich good stuff abends bei dir."]
      : lines[Math.floor(Math.random() * lines.length)];
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ title, body }),
        { vapidDetails, TTL: 3 * 3600, urgency: "high", timeout: 10000 },
      );
      return "sent";
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
        return "gone";
      }
      console.error("push failed", status, (e as { body?: string }).body ?? String(e));
      return "failed";
    }
  }));
  const count = (k: string) => results.filter((r) => r === k).length;
  return { sent: count("sent"), gone: count("gone"), failed: count("failed") };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const cfg = await config();
    const secret = req.headers.get("x-push-secret");
    if (secret) {
      if (secret !== cfg.push_secret) return json({ error: "not_allowed" }, 401);
      const { subs } = await req.json();
      return json(await send(subs ?? [], cfg, false));
    }
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
    const { data: { user } } = await db.auth.getUser(token);
    if (!user) return json({ error: "not_allowed" }, 401);
    const { data: subs, error } = await db.from("push_subscriptions")
      .select("endpoint, p256dh, auth").eq("user_id", user.id);
    if (error) throw error;
    return json(await send(subs as Sub[], cfg, true));
  } catch (e) {
    console.error(e);
    return json({ error: "server" }, 500);
  }
});
