'use client';

import { useEffect, useState } from 'react';
import { isReadOnly, subscribeAccess } from '@/lib/accessMode';
import mailConfigApi, { type MailConfig } from '@/lib/mailConfigApi';

/**
 * Where this installation sends mail from.
 *
 * These settings used to be environment-only, so changing the sending account meant editing a
 * file on the server and restarting it. A password reset is the one thing a locked-out person
 * cannot route around, which is why repointing mail without a deploy matters more here than for
 * most configuration.
 *
 * Two things this screen is deliberate about:
 *
 *   - The password is never shown, because the server never sends it back. Nothing in the browser
 *     sends mail, so it has no reason to leave the server. Leaving the field blank keeps the
 *     stored one; it does not clear it.
 *
 *   - There is a Send test. A wrong password is rejected silently at send time, and without this
 *     the first person to discover it would be whoever needed a reset code.
 *
 * Self-contained on purpose — own fetch, own state, own inline status line rather than a toast —
 * so the same component drops into every product without depending on its UI kit.
 */
export default function MailSettingsCard() {
  const [cfg, setCfg] = useState<MailConfig | null>(null);
  const [form, setForm] = useState({
    host: '', port: 587, secure: false, user: '', pass: '', fromName: '', fromEmail: '',
  });
  const [saving, setSaving] = useState(false);
  const [testTo, setTestTo] = useState('');
  const [testing, setTesting] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  /**
   * Revealing the saved password fetches it; it is not part of the settings read.
   *
   * `revealing` stops the button firing a second request while the first is in flight — without
   * it, an impatient double-click sends two.
   */
  const [revealed, setRevealed] = useState(false);
  const [revealing, setRevealing] = useState(false);

  /**
   * Nothing is editable until Edit is pressed.
   *
   * These are install-wide credentials on a screen people open to LOOK at — to check which host
   * is in force, or when it was last proven working. Leaving the fields live means a stray
   * keystroke on that screen silently changes them.
   */
  const [editing, setEditing] = useState(false);

  /**
   * A lapsed subscription makes the app read-only, and mail settings are a write.
   *
   * The api client would refuse the save anyway, but only after the form had been filled in —
   * so the Edit button is closed off instead, with the reason shown next to it. The verdict
   * arrives from the subscription poller, hence the subscription rather than a plain read.
   */
  const [readOnly, setReadOnly] = useState(isReadOnly());
  useEffect(() => subscribeAccess(() => setReadOnly(isReadOnly())), []);

  const load = async () => {
    try {
      const c = await mailConfigApi.get();
      setCfg(c);
      setForm({
        host: c.host, port: c.port, secure: c.secure, user: c.user,
        pass: '', fromName: c.fromName, fromEmail: c.fromEmail,
      });
      setTestTo((t) => t || c.lastTestTo || '');
    } catch {
      // An unreachable or forbidden endpoint is reported by the rest of the screen.
    }
  };

  useEffect(() => { load(); }, []);

  /**
   * Show the password, fetching the stored one the first time.
   *
   * Only when the box is empty: once something has been typed that is what the admin is working
   * on, and overwriting it with the saved value would throw their edit away.
   */
  const toggleReveal = async () => {
    if (revealed) { setRevealed(false); return; }

    if (!form.pass && cfg?.hasPassword) {
      setRevealing(true);
      try {
        const pass = await mailConfigApi.revealPassword();
        setForm((f) => ({ ...f, pass }));
      } catch (err: any) {
        setMsg({ ok: false, text: err?.message || 'Could not read the saved password.' });
      } finally {
        setRevealing(false);
      }
    }
    setRevealed(true);
  };

  /** Throw the edits away and go back to what is stored. */
  const cancelEdit = () => {
    if (cfg) {
      setForm({
        host: cfg.host, port: cfg.port, secure: cfg.secure, user: cfg.user,
        pass: '', fromName: cfg.fromName, fromEmail: cfg.fromEmail,
      });
    }
    setRevealed(false);
    setEditing(false);
    setMsg(null);
  };

  if (!cfg) return null;

  const save = async () => {
    if (!form.host.trim()) return setMsg({ ok: false, text: 'Enter the SMTP host.' });
    if (!form.user.trim()) return setMsg({ ok: false, text: 'Enter the SMTP username.' });
    if (!form.pass && !cfg.hasPassword) return setMsg({ ok: false, text: 'Enter the SMTP password.' });

    setSaving(true);
    setMsg(null);
    try {
      const text = await mailConfigApi.save({
        host: form.host.trim(),
        port: Number(form.port) || 587,
        secure: form.secure,
        user: form.user.trim(),
        // Blank means "keep what is stored" - the field cannot show the current value.
        pass: form.pass || undefined,
        fromName: form.fromName.trim(),
        fromEmail: form.fromEmail.trim(),
      });
      setForm((f) => ({ ...f, pass: '' }));
      setRevealed(false);
      setEditing(false);
      await load();
      setMsg({ ok: true, text });
    } catch (err: any) {
      setMsg({ ok: false, text: err?.message || 'Could not save the settings.' });
    } finally {
      setSaving(false);
    }
  };

  const sendTest = async () => {
    if (!testTo.trim()) return setMsg({ ok: false, text: 'Enter an address to send the test to.' });
    setTesting(true);
    setMsg(null);
    try {
      const text = await mailConfigApi.sendTest(testTo.trim());
      await load();
      setMsg({ ok: true, text });
    } catch (err: any) {
      setMsg({ ok: false, text: err?.message || 'Could not send the test message.' });
    } finally {
      setTesting(false);
    }
  };

  const field = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400';
  const label = 'mb-1 block text-xs font-semibold text-slate-600';

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-900">Email settings</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Used for password-reset codes and any other message this app sends.
          </p>
          {cfg.lastTestedAt ? (
            <p className="mt-1 text-xs font-semibold text-emerald-700">
              Last proven working {new Date(cfg.lastTestedAt).toLocaleString('en-IN')}
              {cfg.lastTestTo ? ' - to ' + cfg.lastTestTo : ''}
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-500">Not tested yet.</p>
            )}
          </div>
          <span
            className={
              'shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold ' +
              (cfg.source === 'database'
                ? 'border-slate-300 bg-slate-100 text-slate-700'
                : 'border-slate-200 bg-white text-slate-500')
            }
            title={
              cfg.source === 'database'
                ? "Saved on this install. These win over the API's SMTP_* variables."
                : "Falling back to the API's SMTP_* variables - nothing is saved on this install."
            }
          >
            {cfg.source === 'database' ? 'Saved here' : 'From environment'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={label}>SMTP host</label>
            <input className={field} value={form.host} disabled={!editing}
              onChange={(e) => setForm({ ...form, host: e.target.value })} placeholder="smtp.gmail.com" />
          </div>
          <div>
            <label className={label}>Port</label>
            <input className={field} type="number" value={form.port} disabled={!editing}
              onChange={(e) => {
                const port = Number(e.target.value);
                // 465 is TLS from the first byte; 587 negotiates STARTTLS.
                setForm({ ...form, port, secure: port === 465 });
              }} />
          </div>
          <div>
            <label className={label}>Username</label>
            <input className={field} value={form.user} autoComplete="off" disabled={!editing}
              onChange={(e) => setForm({ ...form, user: e.target.value })} placeholder="you@yourdomain.com" />
          </div>
          <div>
            <label className={label}>
              Password {cfg.hasPassword ? <span className="font-normal text-slate-400">(blank keeps the saved one)</span> : null}
            </label>
            {/*
              Relative so the reveal button can sit inside the box. `pr-10` keeps the typed
              characters from running underneath it.
            */}
            <div className="relative">
              <input className={field + ' pr-10'} type={revealed ? 'text' : 'password'}
                value={form.pass} autoComplete="new-password" disabled={!editing}
                onChange={(e) => setForm({ ...form, pass: e.target.value })}
                placeholder={cfg.hasPassword ? '........' : ''} />
              <button
                type="button"
                onClick={toggleReveal}
                  disabled={revealing}
                // The label says what pressing it DOES, which is what a screen reader announces.
                aria-label={revealed ? 'Hide password' : 'Show password'}
                aria-pressed={revealed}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 transition-colors hover:text-slate-600"
              >
                {revealed ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M10.7 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a18.5 18.5 0 0 1-2.2 3.2M6.6 6.6A18.4 18.4 0 0 0 2 12s3.6 7 10 7a10.1 10.1 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M2 2l20 20" />
                  </svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </div>
          <div>
            <label className={label}>From name</label>
            <input className={field} value={form.fromName} disabled={!editing}
              onChange={(e) => setForm({ ...form, fromName: e.target.value })} />
          </div>
          <div>
            <label className={label}>From address <span className="font-normal text-slate-400">(blank uses the username)</span></label>
            <input className={field} value={form.fromEmail} disabled={!editing}
              onChange={(e) => setForm({ ...form, fromEmail: e.target.value })} placeholder="noreply@yourdomain.com" />
          </div>
        </div>

        {/*
          Edit, then Save — the fields above are dead until Edit is pressed. Cancel puts back what is
          stored rather than merely closing the form, so a half-finished edit cannot be left sitting on
          screen looking like the saved settings.
        */}
        <div className="mt-4 flex flex-wrap gap-2">
          {editing ? (
            <>
              <button type="button" onClick={save} disabled={saving}
                className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-900 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400">
                {saving ? 'Saving...' : 'Save mail settings'}
              </button>
              <button type="button" onClick={cancelEdit} disabled={saving}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-400">
                Cancel
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => { setEditing(true); setMsg(null); }}
                disabled={readOnly}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400">
                Edit
              </button>
              {readOnly ? (
                <p className="self-center text-xs font-medium text-slate-500">
                  Your subscription has expired, so these settings cannot be changed until it is renewed.
                </p>
              ) : null}
            </>
        )}
      </div>

      <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4">
        <p className="text-sm font-semibold text-slate-800">Send a test message</p>
        <p className="mt-0.5 text-xs text-slate-500">
          The only way to know these settings work before someone needs a reset code.
        </p>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
          <input className={field + ' sm:flex-1'} value={testTo}
            onChange={(e) => setTestTo(e.target.value)} placeholder="you@example.com" />
          <button type="button" onClick={sendTest} disabled={testing || !cfg.configured}
            className="shrink-0 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-white disabled:cursor-not-allowed disabled:text-slate-400">
            {testing ? 'Sending...' : 'Send test'}
          </button>
        </div>
        {!cfg.configured ? <p className="mt-2 text-xs text-slate-500">Save the settings first.</p> : null}
      </div>

      {msg ? (
        <p className={'mt-3 text-xs font-semibold ' + (msg.ok ? 'text-emerald-700' : 'text-red-700')}>
          {msg.text}
        </p>
      ) : null}
    </div>
  );
}
