// Fat Buddha · clima nas lojas (previsão Open-Meteo)
// Disparo: agendado a cada 30 min (cabeçalho x-cron-secret) ou pelo portal (gestão).
// Ações: atualizar | status | chave {key}  — com chave cadastrada usa o endpoint comercial (customer-api).
// Grava em public.clima_cache (chave 'previsao'); o portal lê a tabela direto.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const CUR = "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,precipitation,wind_speed_10m,is_day";
const HOR = "temperature_2m,precipitation_probability,precipitation,weather_code";
const DAY = "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,precipitation_hours,wind_speed_10m_max";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  let body: any = {}; try { body = await req.json(); } catch { /* sem corpo */ }
  const acao = body.acao || "atualizar";

  const hdr = req.headers.get("x-cron-secret");
  let cron = false, papel = "";
  if (hdr) { const { data: t } = await sb.from("cron_tokens").select("valor").eq("chave", "clima").maybeSingle(); cron = !!t && t.valor === hdr; }
  if (!cron) {
    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: u } = await sb.auth.getUser(token);
    if (!u?.user) return json({ erro: "Não autorizado." }, 401);
    const { data: me } = await sb.from("perfis").select("papel,ativo").eq("user_id", u.user.id).single();
    if (!me?.ativo) return json({ erro: "Usuário inativo." }, 403);
    papel = me.papel;
    if (acao === "chave" && !["admin", "diretoria"].includes(papel)) return json({ erro: "Apenas o administrador ou a diretoria cadastra a chave." }, 403);
  }

  const { data: seg } = await sb.from("segredos").select("valor").eq("chave", "open_meteo").maybeSingle();
  const KEY = Deno.env.get("OPEN_METEO_KEY") || seg?.valor || "";

  if (acao === "status") return json({ chave: !!KEY });
  if (acao === "chave") {
    const k = String(body.key || "").trim();
    if (!k) { await sb.from("segredos").delete().eq("chave", "open_meteo"); return json({ ok: true, chave: false }); }
    await sb.from("segredos").upsert({ chave: "open_meteo", valor: k, atualizado_em: new Date().toISOString() });
    return json({ ok: true, chave: true });
  }

  // não chama a API de novo se a última leitura tem menos de 20 minutos (a não ser no agendamento)
  const { data: cache } = await sb.from("clima_cache").select("atualizado_em").eq("chave", "previsao").maybeSingle();
  if (!cron && cache && Date.now() - new Date(cache.atualizado_em).getTime() < 20 * 60 * 1000) return json({ ok: true, cache: true });

  const { data: lojas } = await sb.from("lojas").select("id,nome,lat,lng,status").not("lat", "is", null).order("ordem");
  if (!lojas?.length) return json({ erro: "Nenhuma loja com coordenadas." }, 400);
  const base = KEY ? "https://customer-api.open-meteo.com/v1/forecast" : "https://api.open-meteo.com/v1/forecast";
  const q = new URLSearchParams({
    latitude: lojas.map((l) => l.lat).join(","), longitude: lojas.map((l) => l.lng).join(","),
    current: CUR, hourly: HOR, daily: DAY, timezone: "America/Sao_Paulo", forecast_days: "7",
  });
  if (KEY) q.set("apikey", KEY);
  const r = await fetch(`${base}?${q}`, { headers: { "User-Agent": "FatBuddhaPortal/1.0 (portalfatbuddha.com.br)" } });
  const t = await r.json().catch(() => null);
  if (!r.ok || !t) return json({ erro: (t as any)?.reason || `Open-Meteo respondeu ${r.status}` }, 502);
  const arr = Array.isArray(t) ? t : [t];
  const dados = lojas.map((l, i) => {
    const x = arr[i] || {};
    const h = x.hourly || {};
    // guarda só hoje e amanhã por hora (48 h)
    const corte = (v: any[]) => (v || []).slice(0, 48);
    return {
      loja_id: l.id, lat: l.lat, lng: l.lng,
      atual: x.current || null,
      hora: { time: corte(h.time), temp: corte(h.temperature_2m), prob: corte(h.precipitation_probability), mm: corte(h.precipitation), cod: corte(h.weather_code) },
      dia: x.daily ? { time: x.daily.time, cod: x.daily.weather_code, max: x.daily.temperature_2m_max, min: x.daily.temperature_2m_min,
        prob: x.daily.precipitation_probability_max, mm: x.daily.precipitation_sum, horas: x.daily.precipitation_hours, vento: x.daily.wind_speed_10m_max } : null,
    };
  });
  const agora = new Date().toISOString();
  await sb.from("clima_cache").upsert({ chave: "previsao", dados: { fonte: KEY ? "Open-Meteo (plano comercial)" : "Open-Meteo", lojas: dados }, atualizado_em: agora });
  return json({ ok: true, lojas: dados.length, atualizado_em: agora });
});
