'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, CheckCircle2, Circle, Copy, ExternalLink, Loader2, Lock, RefreshCw, ShieldAlert } from 'lucide-react';

type Issue = { id: string; severity: 'critical' | 'warning'; title: string; description: string; affectedItems: string[] };
type Store = {
  id: string;
  shop_domain: string;
  shop_name: string | null;
  primary_domain: string | null;
  installed: boolean;
  niche: string | null;
  target_country: string | null;
  audience: string | null;
  price_range: string | null;
  goal: string | null;
  readiness_score: number;
  readiness_issues: Issue[];
  plan_tier: 'free' | 'launch_kit' | 'dfy' | 'growth';
  last_synced_at: string | null;
  billing_subscription_id: string | null;
  billing_customer_id: string | null;
  subscription_status: string | null;
};
export type DashboardData = {
  email: string;
  stores: Array<{ id: string; shop_domain: string }>;
  store: Store | null;
  channels: Array<{ id: string; match_score: number; reason: string; copy: { title?: string; body?: string; checklist?: string[] } | null; status: string; live_url: string | null; utm_link: string; channels: { name: string; url: string; tier: number; is_free: boolean } }>;
  tasks: Array<{ id: string; day: number; week_theme: string; title: string; description: string | null; done: boolean }>;
  orders: Array<{ id: string; order_name: string; total_price: number; currency: string; utm_source: string | null; ordered_at: string }>;
  productCount: number;
};

const CATEGORIES = ['fashion', 'beauty', 'skincare', 'home', 'decor', 'electronics', 'gadgets', 'food', 'snacks', 'beverage', 'fitness', 'wellness', 'jewelry', 'accessories', 'handmade', 'crafts', 'art', 'pets', 'kids', 'gifts', 'apparel', 'footwear', 'bags', 'outdoor', 'coffee', 'stationery', 'candles', 'tech'];
const COUNTRIES = [['US', 'United States'], ['IN', 'India'], ['UK', 'United Kingdom'], ['CA', 'Canada'], ['AU', 'Australia'], ['EU', 'Europe'], ['SG', 'Singapore'], ['GLOBAL', 'Worldwide']];
const FREE_CHANNELS = 3;
const PLAN_NAME = { free: 'Free', launch_kit: 'Launch Kit', dfy: 'Done-For-You', growth: 'Growth' } as const;

async function post(path: string, body: unknown) {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

function ConnectStore() {
  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm max-w-xl">
      <h2 className="text-xl font-bold text-slate-900">Connect your Shopify store</h2>
      <p className="mt-1 text-sm text-slate-600">Read-only access to products, policies and pages. We scan the store and match it to free launch channels.</p>
      <form action="/api/shopify/auth" method="GET" className="mt-5 flex flex-col sm:flex-row gap-2">
        <input name="shop" required placeholder="your-store.myshopify.com" className="flex-grow px-4 py-2.5 rounded-xl border text-sm" />
        <button type="submit" className="px-4 py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-xl inline-flex items-center gap-1.5 justify-center">
          Connect <ArrowRight className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}

export function Dashboard({ data, notice, error }: { data: DashboardData; notice: string | null; error: string | null }) {
  const router = useRouter();
  const store = data.store;
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(error);
  const [copied, setCopied] = useState<string | null>(null);
  const paid = store ? store.plan_tier !== 'free' : false;

  const run = async (key: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(key);
    setMsg(null);
    try {
      await fn();
      if (done) setMsg(done);
      router.refresh();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const checkout = (tier: 'launch_kit' | 'dfy' | 'growth') =>
    run('checkout', async () => {
      const r = await post('/api/billing/create-checkout', { tier, storeId: store?.id, currency: store?.target_country === 'IN' ? 'INR' : 'USD' });
      window.location.href = r.url;
    });

  const portal = () =>
    run('portal', async () => {
      const r = await post('/api/billing/portal', { storeId: store?.id });
      window.location.href = r.url;
    });

  if (!store) {
    return (
      <div className="space-y-4">
        {msg && <p className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-800">{msg}</p>}
        <ConnectStore />
      </div>
    );
  }

  const issues = store.readiness_issues || [];
  const attributed = data.orders.reduce((n, o) => n + Number(o.total_price), 0);
  const tasksDone = data.tasks.filter((t) => t.done).length;
  const needsProfile = !store.niche || !store.target_country;

  return (
    <div className="space-y-8">
      {(notice || msg) && <p className={`rounded-xl border p-3 text-sm ${msg ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-emerald-50 border-emerald-200 text-emerald-900'}`}>{msg || notice}</p>}

      {/* Store header */}
      <div className="bg-slate-900 rounded-3xl p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-400">{PLAN_NAME[store.plan_tier]} plan{store.subscription_status && store.subscription_status !== 'active' ? ` · ${store.subscription_status}` : ''}</div>
          <h2 className="text-2xl font-extrabold">{store.shop_name || store.shop_domain}</h2>
          <p className="text-xs text-slate-400 mt-1">
            {store.installed ? (store.last_synced_at ? `Last scanned ${new Date(store.last_synced_at).toLocaleString()}` : 'Not scanned yet') : 'App uninstalled in Shopify. Reconnect to scan again.'}
            {' · '}
            {data.productCount} products
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {data.stores.length > 1 && (
            <select className="rounded-xl text-slate-900 text-xs px-3" value={store.id} onChange={(e) => router.push(`/dashboard?store=${e.target.value}`)}>
              {data.stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shop_domain}
                </option>
              ))}
            </select>
          )}
          <button onClick={() => run('sync', () => post('/api/stores/sync', { storeId: store.id }), 'Scan complete.')} disabled={busy === 'sync' || !store.installed} className="px-4 py-2 rounded-xl bg-white text-slate-900 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60">
            {busy === 'sync' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />} Re-scan store
          </button>
        </div>
      </div>

      {/* Launch profile */}
      <form
        id="settings"
        className="bg-white rounded-3xl border border-slate-200 p-6 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          run('profile', () => post('/api/stores/profile', { storeId: store.id, niche: f.get('niche'), target_country: f.get('target_country'), audience: f.get('audience'), price_range: f.get('price_range'), goal: f.get('goal') || undefined }), 'Saved. Channel matches updated.');
        }}
      >
        <div className="sm:col-span-5">
          <h3 className="font-bold text-slate-900">Launch profile</h3>
          <p className="text-xs text-slate-500">{needsProfile ? 'Tell us what you sell and where, so we can match channels.' : 'Change these to re-match channels.'}</p>
        </div>
        <label className="text-xs">Category<select name="niche" defaultValue={store.niche || ''} required className="mt-1 w-full rounded-lg border px-2 py-2 text-sm"><option value="" disabled>Choose…</option>{CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
        <label className="text-xs">Main market<select name="target_country" defaultValue={store.target_country || ''} required className="mt-1 w-full rounded-lg border px-2 py-2 text-sm"><option value="" disabled>Choose…</option>{COUNTRIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="text-xs">Audience<input name="audience" defaultValue={store.audience || ''} placeholder="e.g. new parents" className="mt-1 w-full rounded-lg border px-2 py-2 text-sm" /></label>
        <label className="text-xs">Price range<input name="price_range" defaultValue={store.price_range || ''} placeholder="e.g. $20–60" className="mt-1 w-full rounded-lg border px-2 py-2 text-sm" /></label>
        <button disabled={busy === 'profile'} className="rounded-lg bg-slate-900 text-white text-sm font-semibold py-2">{busy === 'profile' ? 'Saving…' : 'Save'}</button>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Readiness */}
        <div id="audit" className="bg-white rounded-3xl border border-slate-200 p-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <h3 className="font-bold text-slate-900">Store readiness</h3>
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700">{store.last_synced_at ? `${store.readiness_score}/100` : '—'}</span>
          </div>
          <div className="mt-4 space-y-3">
            {!store.last_synced_at && <p className="text-sm text-slate-500">Run a scan to see what to fix before launch.</p>}
            {store.last_synced_at && !issues.length && <p className="text-sm text-emerald-700 flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> No problems found.</p>}
            {issues.map((i) => (
              <div key={i.id} className={`p-3 rounded-xl border ${i.severity === 'critical' ? 'bg-red-50/60 border-red-200' : 'bg-amber-50/60 border-amber-200'}`}>
                <div className="flex items-start gap-2">
                  <ShieldAlert className={`w-4 h-4 shrink-0 mt-0.5 ${i.severity === 'critical' ? 'text-red-600' : 'text-amber-600'}`} />
                  <div>
                    <h4 className="text-xs font-bold text-slate-900">{i.title}</h4>
                    <p className="text-[11px] text-slate-600 mt-0.5">{i.description}</p>
                    {i.affectedItems?.length > 0 && <p className="text-[11px] text-slate-500 mt-1">{i.affectedItems.slice(0, 5).join(', ')}</p>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Channels */}
        <div id="channels" className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 p-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h3 className="font-bold text-slate-900">Matched launch channels</h3>
              <p className="text-xs text-slate-500">Free channels that fit your category and market. Match scores are rule-based (category, country, channel type).</p>
            </div>
            <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1 rounded-full">{data.channels.length}</span>
          </div>
          {needsProfile && <p className="mt-4 text-sm text-slate-500">Save your launch profile to match channels.</p>}
          <div className="mt-4 space-y-4">
            {data.channels.map((c, idx) => {
              const locked = !paid && idx >= FREE_CHANNELS;
              return (
                <div key={c.id} className={`p-4 rounded-2xl border space-y-3 ${locked ? 'bg-slate-50 border-dashed' : 'bg-slate-50 border-slate-200'}`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className={`text-sm font-bold text-slate-900 ${locked ? 'blur-[3px] select-none' : ''}`}>{locked ? 'Channel name hidden' : c.channels.name}</h4>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-100 text-blue-700">{c.match_score}</span>
                      </div>
                      <span className="text-xs text-slate-500">{c.reason}</span>
                    </div>
                    {!locked && (
                      <div className="flex items-center gap-2">
                        <select value={c.status} onChange={(e) => run(`st-${c.id}`, () => post('/api/channels/status', { storeChannelId: c.id, status: e.target.value, liveUrl: c.live_url }))} className="text-xs rounded-lg border px-2 py-1">
                          <option value="not_started">Not started</option>
                          <option value="submitted">Submitted</option>
                          <option value="live">Live</option>
                          <option value="rejected">Rejected</option>
                        </select>
                        <a href={c.channels.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600">Open <ExternalLink className="w-3.5 h-3.5" /></a>
                      </div>
                    )}
                  </div>
                  {locked ? (
                    <p className="text-xs text-slate-500 flex items-center gap-1.5"><Lock className="w-3.5 h-3.5" /> Unlock every channel, tailored copy and the 30-day plan with the Launch Kit.</p>
                  ) : (
                    <>
                      <div className="text-[11px] text-slate-500 break-all">
                        UTM link: <span className="font-mono">{c.utm_link}</span>
                        <button className="ml-2 underline" onClick={() => { navigator.clipboard.writeText(c.utm_link); setCopied(`u-${c.id}`); }}>{copied === `u-${c.id}` ? 'copied' : 'copy'}</button>
                      </div>
                      {c.copy?.body ? (
                        <div className="p-3 bg-white rounded-xl border text-xs text-slate-700 leading-relaxed relative">
                          <p className="font-semibold pr-10">{c.copy.title}</p>
                          <p className="mt-1 whitespace-pre-wrap pr-10">{c.copy.body}</p>
                          {!!c.copy.checklist?.length && <ul className="mt-2 list-disc pl-4 text-slate-500">{c.copy.checklist.map((x) => <li key={x}>{x}</li>)}</ul>}
                          <button onClick={() => { navigator.clipboard.writeText(`${c.copy?.title}\n\n${c.copy?.body}`); setCopied(c.id); }} className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-slate-100" title="Copy">
                            {copied === c.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      ) : (
                        <button disabled={busy === `cp-${c.id}`} onClick={() => (paid ? run(`cp-${c.id}`, () => post('/api/channels/copy', { storeChannelId: c.id })) : checkout('launch_kit'))} className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-900 text-white">
                          {busy === `cp-${c.id}` ? 'Writing…' : paid ? 'Write launch copy' : 'Write launch copy (Launch Kit)'}
                        </button>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 30-day plan */}
      <div id="tasks" className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-slate-100 gap-2">
          <div>
            <h3 className="font-bold text-slate-900 text-lg">30-day launch plan</h3>
            <p className="text-xs text-slate-500">Built from your store&apos;s issues and matched channels.</p>
          </div>
          {paid ? (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold px-3 py-1.5 bg-emerald-50 text-emerald-700 rounded-full border border-emerald-200">{tasksDone} of {data.tasks.length} done</span>
              <button onClick={() => run('plan', () => post('/api/tasks/rebuild', { storeId: store.id }))} className="text-xs underline">{data.tasks.length ? 'Rebuild' : 'Build my plan'}</button>
            </div>
          ) : (
            <button onClick={() => checkout('launch_kit')} className="text-xs font-bold px-3 py-1.5 rounded-lg bg-slate-900 text-white">Unlock with Launch Kit</button>
          )}
        </div>
        {paid && (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.tasks.map((t) => (
              <button key={t.id} onClick={() => run(`t-${t.id}`, () => post('/api/tasks/toggle', { taskId: t.id, done: !t.done }))} className={`text-left p-4 rounded-2xl border flex items-start gap-3 ${t.done ? 'bg-emerald-50/40 border-emerald-200' : 'bg-slate-50 border-slate-200'}`}>
                {t.done ? <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" /> : <Circle className="w-5 h-5 text-slate-300 shrink-0" />}
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600">Day {t.day} · {t.week_theme}</span>
                  <h4 className={`text-xs font-bold mt-0.5 ${t.done ? 'line-through text-slate-400' : 'text-slate-900'}`}>{t.title}</h4>
                  {t.description && <p className="text-[11px] text-slate-500 mt-1">{t.description}</p>}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Attribution + billing */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white rounded-3xl border border-slate-200 p-6">
          <h3 className="font-bold text-slate-900">Orders from launch links</h3>
          <p className="text-xs text-slate-500">Shopify orders whose landing page carried one of your StoreLaunch UTM links.</p>
          {store.plan_tier === 'growth' ? (
            <>
              <div className="mt-4 text-2xl font-extrabold">{data.orders.length} orders · {data.orders[0]?.currency || ''} {attributed.toFixed(2)}</div>
              <ul className="mt-3 text-xs text-slate-600 space-y-1">
                {data.orders.slice(0, 10).map((o) => <li key={o.id}>{o.order_name} · {o.currency} {Number(o.total_price).toFixed(2)} · {o.utm_source} · {new Date(o.ordered_at).toLocaleDateString()}</li>)}
              </ul>
            </>
          ) : (
            <p className="mt-4 text-sm text-slate-500">Included in Growth.</p>
          )}
        </div>
        <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-3">
          <h3 className="font-bold text-slate-900">Plan</h3>
          <p className="text-sm text-slate-600">This store is on <strong>{PLAN_NAME[store.plan_tier]}</strong>.</p>
          <div className="flex flex-wrap gap-2">
            {store.plan_tier === 'free' && <button onClick={() => checkout('launch_kit')} className="text-xs font-bold px-3 py-2 rounded-lg bg-slate-900 text-white">Launch Kit · one-time</button>}
            {store.plan_tier !== 'dfy' && store.plan_tier !== 'growth' && <button onClick={() => checkout('dfy')} className="text-xs font-bold px-3 py-2 rounded-lg border">Done-For-You · one-time</button>}
            {store.plan_tier !== 'growth' && <button onClick={() => checkout('growth')} className="text-xs font-bold px-3 py-2 rounded-lg border">Growth · monthly</button>}
            {store.billing_customer_id && <button onClick={portal} className="text-xs underline">Invoices and billing</button>}
          </div>
          <p className="text-[11px] text-slate-400">Prices are shown at checkout. Payments by Dodo Payments.</p>
          <button
            onClick={() => {
              if (confirm(`Disconnect ${store.shop_domain}? Its scan results, channels and plan are deleted. Also uninstall the app in Shopify.`)) run('disc', () => post('/api/stores/disconnect', { storeId: store.id }));
            }}
            className="text-[11px] text-red-600 underline"
          >
            Disconnect store
          </button>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 p-6">
        <h3 className="font-bold text-slate-900 text-sm">Connect another store</h3>
        <form action="/api/shopify/auth" method="GET" className="mt-3 flex flex-col sm:flex-row gap-2 max-w-md">
          <input name="shop" required placeholder="another-store.myshopify.com" className="flex-grow px-3 py-2 rounded-xl border text-xs" />
          <button type="submit" className="px-3 py-2 bg-slate-900 text-white text-xs font-semibold rounded-xl">Connect</button>
        </form>
      </div>
    </div>
  );
}
