// QC App · Edge Function "seller-ops" (seller's back office, seller/README.md). Runs only on the seller's own project.
// It holds no service key: every call carries the owner's own sign-in, and the database (seller.guard: owner + second
// step) decides. The one secret here is optional: SELLER_MGMT_TOKEN, a Supabase token limited to the customers'
// projects (Database: read, Project settings: read and write). Without it "is it up?" still works; restart and the usage of
// other projects answer no_key. The token never leaves this function.
//   POST {action:'check', customer}   → {ok, ms, usage}    asks the customer's server if it is up, stores the answer
//   POST {action:'restart', customer} → {ok}
//   POST {action:'keys'}              → {mgmt}             is the token there?
const URL_ = Deno.env.get('SUPABASE_URL')!;
const ORIGINS = (Deno.env.get('SELLER_ORIGINS') ?? 'https://sittikorn0349.github.io').split(',').map(s => s.trim());
const TOKEN = Deno.env.get('SELLER_MGMT_TOKEN') ?? '';
const API = 'https://api.supabase.com/v1/projects/';
// counts only, the same as seller.usage_here()
const USAGE = `select (select count(*) from public.projects where archived_at is null)::int projects, (select count(*) from public.profiles where joined)::int people,
 (select count(*) from public.inspections)::int inspections, pg_database_size(current_database())::bigint db_bytes,
 (select coalesce(sum((metadata->>'size')::bigint),0) from storage.objects)::bigint file_bytes, (select max(updated_at) from public.inspections) last_work`;

export async function handle(req: Request): Promise<Response> {
  const origin = req.headers.get('origin') ?? '';
  const head: Record<string, string> = { 'Content-Type': 'application/json', Vary: 'Origin' };
  if (ORIGINS.includes(origin)) {
    head['Access-Control-Allow-Origin'] = origin;
    head['Access-Control-Allow-Headers'] = 'authorization, apikey, content-type, x-client-info';
    head['Access-Control-Allow-Methods'] = 'POST';
  }
  const out = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: head });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head });
  if (req.method !== 'POST') return out({ error: 'method' }, 405);
  const auth = req.headers.get('authorization') ?? '', apikey = req.headers.get('apikey') ?? '';
  if (!auth.startsWith('Bearer ') || !apikey) return out({ error: 'sign_in' }, 401);
  const rpc = async (fn: string, args: unknown) => {
    const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { Authorization: auth, apikey, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error('denied');
    const t = await r.text(); return t ? JSON.parse(t) : null;
  };
  let b: { action?: string; customer?: string };
  try { b = await req.json(); } catch { return out({ error: 'body' }, 400); }
  try {
    const me = await rpc('seller_me', {});
    if (!me?.owner || !me?.aal2) return out({ error: 'denied' }, 403);
    if (b.action === 'keys') return out({ mgmt: !!TOKEN });
    if (b.action !== 'check' && b.action !== 'restart') return out({ error: 'action' }, 400);
    const t = await rpc('seller_ops_target', { p_customer: b.customer });
    if (!t || !/^[a-z]{20}$/.test(t.ref)) return out({ error: 'no_server' }, 409);
    if (b.action === 'restart') {
      if (!TOKEN) return out({ error: 'no_key' }, 409);
      const r = await fetch(API + t.ref + '/restart', { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) return out({ error: 'server_' + r.status }, 502);
      await rpc('seller_ops_log', { p_customer: b.customer, p_what: 'restart' });
      return out({ ok: true });
    }
    const from = Date.now(); let ok = false;
    try {   // the sign-in service and the database behind the data service, each asked once
      const h = { apikey: t.api_key ?? '' };
      const [a, d] = await Promise.all([fetch(`https://${t.ref}.supabase.co/auth/v1/health`, { headers: h, signal: AbortSignal.timeout(8000) }),
        fetch(`https://${t.ref}.supabase.co/rest/v1/rpc/qc_schema`, { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(8000) })]);
      ok = a.ok && d.ok; await Promise.all([a.body?.cancel(), d.body?.cancel()]);
    } catch { ok = false; }
    const ms = Date.now() - from; let usage = null;
    if (ok && TOKEN && !t.here) {
      try {
        const r = await fetch(API + t.ref + '/database/query/read-only', { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: USAGE }), signal: AbortSignal.timeout(15000) });
        if (r.ok) usage = (await r.json())?.[0] ?? null;
      } catch { /* the check itself is what counts */ }
    }
    await rpc('seller_ops_result', { p_customer: b.customer, p_ok: ok, p_ms: ms, p_usage: usage });
    return out({ ok, ms });
  } catch (e) { const d = (e as Error).message === 'denied'; return out({ error: d ? 'denied' : 'failed' }, d ? 403 : 502); }
}
Deno.serve(handle);
