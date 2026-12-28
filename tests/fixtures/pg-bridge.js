// The real client (pwa-shell-online.js, its own Supabase calls) against the real migrations: PGlite in Node answers what
// PostgREST would, as the signed-in person, with row-level security, column rights and triggers in force.
// No Supabase project is involved. Used by phase0-online.e2e.js.
const { readFileSync, readdirSync } = require('fs');
const { join } = require('path');
const MIG = process.env.MIG_DIR || join(__dirname, '..', '..', 'supabase', 'migrations');

const STUBS = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
create schema auth; grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant execute on function auth.uid() to anon, authenticated;
create schema storage; grant usage on schema storage to anon, authenticated;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, unique (bucket_id, name));
alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to authenticated;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant execute on function storage.foldername(text) to authenticated;`;

const id = s => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error('bad name ' + s); return '"' + s + '"'; };
async function open() {
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite(); await db.exec(STUBS);
  for (const f of readdirSync(MIG).filter(f => f.endsWith('.sql')).sort()) await db.exec(readFileSync(join(MIG, f), 'utf8'));
  await db.exec(`update company set plan='org', project_quota=null, trial_until=null, join_open=true`);   // a paying customer
  const blobs = {}, log = [];
  function where(fs, args) {
    return fs.length ? ' where ' + fs.map(([op, c, v]) => {
      if (op === 'is') return `t.${id(c)} is ${v === null ? 'null' : 'not null'}`;
      if (op === 'in') { args.push(v); return `t.${id(c)}::text = any($${args.length}::text[])`; }
      args.push(v); const o = { eq: '=', neq: '<>', lt: '<', lte: '<=', gt: '>', gte: '>=', ilike: 'ilike' }[op];
      return `t.${id(c)} ${o} $${args.length}`; }).join(' and ') : '';
  }
  const cols = s => !s || s === '*' ? 't.*' : s.split(',').map(x => 't.' + id(x.trim())).join(', ');
  async function run(tx, r) {
    if (r.kind === 'rpc') {
      const p = (await tx.query(`select proretset, prorettype::regtype::text rt, proargnames n, (select array_agg(format_type(x, null) order by o) from unnest(proargtypes) with ordinality u(x, o)) ty
        from pg_proc where pronamespace = 'public'::regnamespace and proname = $1`, [r.fn])).rows[0];
      if (!p) throw Object.assign(new Error('Could not find the function public.' + r.fn), { code: 'PGRST202' });
      const ks = Object.keys(r.args || {}), ty = k => p.ty[p.n.indexOf(k)];
      ks.forEach(k => { if (!p.n || p.n.indexOf(k) < 0) throw Object.assign(new Error('Could not find the function public.' + r.fn + ' with ' + k), { code: 'PGRST202' }); });
      const call = `public.${id(r.fn)}(${ks.map(k => `${id(k)} => (select x.${id(k)} from jsonb_to_record($1::jsonb) x(${id(k)} ${ty(k)}))`).join(', ')})`;
      const a = ks.length ? [JSON.stringify(r.args)] : [];
      if (p.rt === 'void') { await tx.query(`select ${call}`, a); return null; }
      if (p.rt === 'record' || p.proretset) return (await tx.query(`select coalesce(jsonb_agg(to_jsonb(t)), '[]') v from ${call} t`, a)).rows[0].v;
      return (await tx.query(`select to_jsonb(${call}) v`, a)).rows[0].v;
    }
    const args = [], T = 'public.' + id(r.table);
    let q;
    if (r.kind === 'select') {
      q = `select ${cols(r.cols)} from ${T} t${where(r.f, args)}` + (r.order.length ? ' order by ' + r.order.map(([c, asc]) => `t.${id(c)} ${asc ? 'asc' : 'desc'}`).join(', ') : '') + (r.limit ? ' limit ' + (+r.limit) : '');
      return (await tx.query(`with r as (${q}) select coalesce(jsonb_agg(to_jsonb(r)), '[]') v from r`, args)).rows[0].v;
    }
    if (r.kind === 'insert' || r.kind === 'upsert') {
      const rows = [].concat(r.rows), ks = [...new Set(rows.flatMap(x => Object.keys(x).filter(k => x[k] !== undefined)))].map(id);
      args.push(JSON.stringify(rows));
      q = `insert into ${T} as t (${ks.join(',')}) select ${ks.join(',')} from jsonb_populate_recordset(null::${T}, $1::jsonb)`;
      if (r.kind === 'upsert') {
        const key = r.conflict ? r.conflict.split(',').map(id) : (await tx.query(`select a.attname from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = $1::regclass and i.indisprimary`, [T])).rows.map(x => id(x.attname));
        const set = ks.filter(k => !key.includes(k));
        q += ` on conflict (${key.join(',')}) do ` + (r.ignore || !set.length ? 'nothing' : 'update set ' + set.map(k => `${k} = excluded.${k}`).join(', '));
      }
    } else if (r.kind === 'update') {
      const ks = Object.keys(r.patch).filter(k => r.patch[k] !== undefined).map(id); args.push(JSON.stringify(r.patch));
      q = `update ${T} t set ${ks.map(k => `${k} = s.${k}`).join(', ')} from jsonb_populate_record(null::${T}, $1::jsonb) s${where(r.f, args)}`;
    } else if (r.kind === 'delete') q = `delete from ${T} t${where(r.f, args)}`;
    if (r.cols == null) { await tx.query(q, args); return null; }
    return (await tx.query(`with r as (${q} returning ${cols(r.cols)}) select coalesce(jsonb_agg(to_jsonb(r)), '[]') v from r`, args)).rows[0].v;
  }
  /* one request = one transaction as that person */
  async function call(uid, r) {
    if (r.kind === 'blob') return { data: blobs[r.path] || null, error: blobs[r.path] ? null : { message: 'Object not found' } };
    try {
      const data = await db.transaction(async tx => {
        await tx.exec(`select set_config('request.jwt.claim.sub', '${uid || ''}', true); set local role ${uid ? 'authenticated' : 'anon'};`);
        if (r.kind === 'upload') { await tx.query('insert into storage.objects(bucket_id, name) values ($1, $2)', [r.bucket, r.path]); return { path: r.path }; }
        if (r.kind === 'remove') return (await tx.query('delete from storage.objects where bucket_id = $1 and name = any($2) returning name', [r.bucket, r.paths])).rows;
        return run(tx, r);
      });
      if (r.kind === 'upload') blobs[r.path] = r.data;
      if (r.single && Array.isArray(data)) return { data: data[0] || null, error: null };
      return { data, error: null };
    } catch (e) {
      log.push({ uid, what: r.fn || r.kind + ' ' + (r.table || r.path), error: e.message });
      if (/duplicate key.*objects/.test(e.message)) return { data: null, error: { message: 'The resource already exists', statusCode: '409' } };
      return { data: null, error: { message: e.message, code: e.code || 'XX000' } };
    }
  }
  return { db, call, log, one: async (s, a) => { const r = (await db.query(s, a)).rows[0]; return r && Object.values(r)[0]; } };
}

/* in the page, in place of libs/supabase.min.js */
const CLIENT = `window.supabase={createClient:function(){
  function send(r){return window.__pg(r)}
  function Q(t){var r={table:t,kind:'select',f:[],order:[],cols:null};
    var q={select:function(c){r.cols=c||'*';return q},insert:function(x){r.kind='insert';r.rows=x;return q},update:function(x){r.kind='update';r.patch=x;return q},
      upsert:function(x,o){r.kind='upsert';r.rows=x;r.conflict=o&&o.onConflict;r.ignore=!!(o&&o.ignoreDuplicates);return q},delete:function(){r.kind='delete';return q},
      in:function(c,v){r.f.push(['in',c,v.map(String)]);return q},is:function(c,v){r.f.push(['is',c,v]);return q},not:function(c,o,v){r.f.push(['is',c,'not']);return q},
      order:function(c,o){r.order.push([c,!(o&&o.ascending===false)]);return q},limit:function(n){r.limit=n;return q},
      maybeSingle:function(){r.single=true;return q},single:function(){r.single=true;return q},
      then:function(a,b){return send(r).then(a,b)},catch:function(b){return send(r).catch(b)}};
    ['eq','neq','lt','lte','gt','gte','ilike'].forEach(function(o){q[o]=function(c,v){r.f.push([o,c,v]);return q}});return q}
  return {from:Q,rpc:function(fn,args){return send({kind:'rpc',fn:fn,args:args||{}})},
    auth:{getSession:function(){return Promise.resolve({data:{session:{user:{id:window.__uid,email:window.__mail,user_metadata:{}}}}})},onAuthStateChange:function(){return {data:{subscription:{unsubscribe:function(){}}}}},signOut:function(){return Promise.resolve({})}},
    storage:{from:function(b){return {
      upload:function(p,blob){return new Promise(function(ok){var f=new FileReader();f.onload=function(){ok(send({kind:'upload',bucket:b,path:p,data:f.result}))};f.readAsDataURL(blob)})},
      download:function(p){return send({kind:'blob',path:p}).then(function(r){return r.error?r:fetch(r.data).then(function(x){return x.blob()}).then(function(x){return {data:x,error:null}})})},
      remove:function(ps){return send({kind:'remove',bucket:b,paths:ps})}}}},
    channel:function(){var c={on:function(){return c},subscribe:function(f){setTimeout(function(){f('SUBSCRIBED')},0);return c},state:'joined'};return c},removeChannel:function(){}}}};`;
/* a signed-in browser of one person: page.evaluate, clicks … as in the other suites */
async function person(browser, srv, uid, mail, project, base, opt) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  await ctx.exposeFunction('__pg', r => srv.call(uid, r));
  await ctx.addInitScript(([u, m, p, ok]) => { window.__uid = u; window.__mail = m; try { if (p) localStorage.setItem('qc-online-project', p); if (ok) localStorage.setItem('qc-consent:' + u, '"2/2"'); } catch (e) {} }, [uid, mail, project, !opt || opt.consent !== false]);
  await ctx.route('**/libs/supabase.min.js*', r => r.fulfill({ contentType: 'application/javascript', body: CLIENT }));
  const page = await ctx.newPage(); page.errs = [];
  page.on('pageerror', e => page.errs.push(e.stack.split('\n').slice(0,3).join(' ')));
  await page.goto(base + 'index.html?mode=online', { waitUntil: 'load' });
  return page;
}
module.exports = { open, person };
