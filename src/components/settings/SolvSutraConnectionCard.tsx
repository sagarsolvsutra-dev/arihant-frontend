'use client';

import { useEffect, useState } from 'react';
import subscriptionApi from '@/lib/subscriptionApi';

/**
 * Where this install checks its subscription — shown, and changeable.
 *
 * The connect form asks for a key, a secret and a project id, never a URL. So after the first
 * successful connect the Super Admin URL saved against this install is frozen, and because a
 * saved row deliberately WINS over the API's SOLVSUTRA_API_URL, correcting the deployment
 * variable has no effect whatsoever. Without this card an install set up against an old Super
 * Admin can never be repointed.
 *
 * Two things it is careful about:
 *   - it reports what the SERVER stored, re-read after saving, never what was typed;
 *   - it shows the environment's URL when that differs, so adopting it is one click rather than
 *     retyping a value already configured on the host.
 *
 * Deliberately self-contained — own fetch, own draft state, own inline status line rather than a
 * toast — so the same component drops into every product without depending on a UI kit.
 */
export default function SolvSutraConnectionCard() {
  const [conn, setConn] = useState<any>(null);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  /**
   * The URL is read-only until Edit is pressed.
   *
   * This is the address the install asks about its own subscription, on a card people open to
   * check the connection — not to change it. A live box next to a Save button is one stray
   * keystroke away from pointing the app at nothing.
   */
  const [editing, setEditing] = useState(false);

  const load = async () => {
    try {
      const c = await subscriptionApi.getConfig();
      setConn(c);
      setDraft(c.apiUrl);
      return c;
    } catch {
      // An unreachable backend is already reported by the rest of the screen.
      return null;
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (!conn) return null;

  const commit = async (next: string) => {
    const url = next.trim().replace(/[/]+$/, '');
    if (!url) {
      setMsg({ ok: false, text: 'Enter the Super Admin URL.' });
      return;
    }
    if (url === conn.apiUrl) {
      setMsg({ ok: false, text: 'That is already the URL in force.' });
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      await subscriptionApi.saveApiUrl(url);
      /**
       * Re-read rather than trusting the request. The server can legitimately keep a different
       * value — it refuses a loopback URL from a non-local request, for one — and reporting the
       * value we sent would announce a change that did not happen.
       */
      const after = await load();
      const stored = after?.apiUrl ?? '';
      setMsg(
        stored === url
          ? { ok: true, text: 'Saved. This install now checks ' + stored }
          : { ok: false, text: 'The server kept ' + stored + ' — it did not accept ' + url + '.' }
      );
      window.dispatchEvent(new Event('subscription:refresh'));
    } catch (err: any) {
      setMsg({ ok: false, text: err?.message || 'Could not update the URL.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-900">SolvSutra connection</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Where this app checks its subscription
            {conn.projectName ? ' — connected as ' + conn.projectName : ''}
          </p>
        </div>
        <span
          className={conn.source === 'database' ? 'shrink-0 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700' : 'shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-500'}
          title={
            conn.source === 'database'
              ? "Saved on this install. This value wins over the API's SOLVSUTRA_API_URL."
              : "Falling back to the API's SOLVSUTRA_API_URL — nothing is saved on this install yet."
          }
        >
          {conn.source === 'database' ? 'Saved here' : 'From environment'}
        </span>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          commit(draft);
        }}
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        <div className="min-w-0 flex-1">
          <label htmlFor="solvsutra-api-url" className="mb-1 block text-xs font-semibold text-slate-600">
            Super Admin URL
          </label>
          <input
            id="solvsutra-api-url"
            type="url"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={!editing}
            placeholder={conn.envApiUrl || "https://your-super-admin.example.com/api"}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
          />
        </div>
        {editing ? (
          <div className="flex shrink-0 gap-2">
            <button type="submit" disabled={saving} className="shrink-0 rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-900 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400">
          {saving ? 'Checking…' : 'Save URL'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => { setDraft(conn.apiUrl || ''); setEditing(false); setMsg(null); }}
              className="shrink-0 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-400"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => { setEditing(true); setMsg(null); }}
            className="shrink-0 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Edit
          </button>
        )}
      </form>

      {/* The case that keeps catching people out: the host already has the right URL, but a row
          saved against an older Super Admin is overriding it. Offer to adopt it rather than
          making someone retype a value they have already configured. */}
      {conn.envApiUrl && conn.envDiffers ? (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          The API&apos;s own <span className="font-mono break-all">SOLVSUTRA_API_URL</span> is{' '}
          <span className="font-mono break-all">{conn.envApiUrl}</span>, but this install is calling{' '}
          <span className="font-mono break-all">{conn.apiUrl}</span> because a saved value overrides it.{' '}
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setDraft(conn.envApiUrl);
              commit(conn.envApiUrl);
              setEditing(false);
            }}
            className="font-semibold underline underline-offset-2"
          >
            Use the environment URL
          </button>
        </div>
      ) : null}

      <p className="mt-2 text-xs text-slate-500">
        Saving re-checks the stored API key against this URL first, so a wrong address is refused
        instead of replacing one that works.
      </p>
      {msg ? <p className={msg.ok ? 'mt-2 text-xs font-semibold text-emerald-700' : 'mt-2 text-xs font-semibold text-red-700'}>{msg.text}</p> : null}
    </div>
  );
}
