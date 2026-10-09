"use client";

import React, { useEffect, useState } from "react";
import { User, KeyRound, Loader2 } from "lucide-react";
import { api } from "@/lib/apiClient";
import { toast } from "@/lib/toast";

/**
 * The account holder's own details and password.
 *
 * Narrow on purpose: role, company and permissions are not on this form and the endpoint behind
 * it ignores them if sent. Changing those is an admin action, from Staff or Super Admin → Users.
 */
export default function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState({ name: "", email: "", phone: "" });
  const [role, setRole] = useState("");
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwords, setPasswords] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .me()
      .then((res: any) => {
        if (cancelled || !res?.user) return;
        setProfile({
          name: res.user.name || "",
          email: res.user.email || "",
          phone: res.user.phone || "",
        });
        setRole(res.user.role || "");
      })
      .catch(() => {
        // apiClient already toasts the failure; the empty form is the fallback.
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();

    const errors: Record<string, string> = {};
    if (!profile.name.trim()) errors.name = "Name is required";
    if (!profile.email.trim()) errors.email = "Email is required";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(profile.email.trim()))
      errors.email = "Enter a valid email address";
    if (profile.phone.trim() && !/^\d{10}$/.test(profile.phone.trim()))
      errors.phone = "Enter a 10-digit phone number";

    setProfileErrors(errors);
    if (Object.keys(errors).length) return;

    setSavingProfile(true);
    try {
      const res = await api.updateProfile({
        name: profile.name.trim(),
        email: profile.email.trim(),
        phone: profile.phone.trim(),
      });
      // The header reads the stored user, so it has to be rewritten or the page shows the new
      // details while the chrome around it shows the old ones.
      if (res?.user && typeof window !== "undefined") {
        const stored = localStorage.getItem("user");
        const merged = { ...(stored ? JSON.parse(stored) : {}), ...res.user };
        localStorage.setItem("user", JSON.stringify(merged));
      }
      toast.success("Profile updated");
    } catch {
      // apiClient toasts the message already.
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();

    const errors: Record<string, string> = {};
    if (!passwords.currentPassword) errors.currentPassword = "Enter your current password";
    if (passwords.newPassword.length < 6)
      errors.newPassword = "New password must be at least 6 characters";
    if (passwords.newPassword !== passwords.confirmPassword)
      errors.confirmPassword = "The passwords do not match";

    setPasswordErrors(errors);
    if (Object.keys(errors).length) return;

    setSavingPassword(true);
    try {
      await api.updatePassword({
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });
      toast.success("Password updated");
      setPasswords({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch {
      // apiClient toasts the message already.
    } finally {
      setSavingPassword(false);
    }
  };

  const field =
    "w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900";
  const labelCls = "mb-1.5 block text-xs font-semibold text-gray-700";
  const errCls = "mt-1 text-xs font-medium text-red-600";

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-lg font-bold text-gray-900">સેટિંગ્સ (Settings)</h1>
        <p className="mt-0.5 text-xs text-gray-500">Your own account details and password</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-gray-200 bg-white p-6">
          <h2 className="mb-4 flex items-center gap-2 border-b border-gray-100 pb-3 text-sm font-bold text-gray-900">
            <User size={16} className="text-gray-500" />
            My details
            {role && (
              <span className="ml-auto rounded-md bg-gray-900 px-2 py-0.5 text-[11px] font-semibold capitalize text-white">
                {role.replace("_", " ")}
              </span>
            )}
          </h2>

          {loading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-gray-400">
              <Loader2 size={16} className="animate-spin" /> Loading…
            </div>
          ) : (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className={labelCls}>
                  Name <span className="text-red-500">*</span>
                </label>
                <input
                  className={field}
                  value={profile.name}
                  onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                />
                {profileErrors.name && <p className={errCls}>{profileErrors.name}</p>}
              </div>

              <div>
                <label className={labelCls}>
                  Email <span className="text-red-500">*</span>
                </label>
                <input
                  className={field}
                  type="email"
                  placeholder="you@company.com"
                  value={profile.email}
                  onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                />
                {profileErrors.email && <p className={errCls}>{profileErrors.email}</p>}
                {/* The email is both the login identity and where a reset code goes, so the
                    consequence of changing it is spelled out rather than discovered. */}
                <p className="mt-1 text-[11px] text-gray-400">
                  You sign in with this, and the password-reset code is sent here.
                </p>
              </div>

              <div>
                <label className={labelCls}>Phone</label>
                <input
                  className={field}
                  inputMode="numeric"
                  placeholder="9999999999"
                  value={profile.phone}
                  onChange={(e) =>
                    setProfile({ ...profile, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })
                  }
                />
                {profileErrors.phone && <p className={errCls}>{profileErrors.phone}</p>}
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="flex items-center justify-center gap-2 rounded-lg bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-black disabled:bg-gray-400"
              >
                {savingProfile && <Loader2 size={14} className="animate-spin" />}
                Save details
              </button>
            </form>
          )}
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-6">
          <h2 className="mb-4 flex items-center gap-2 border-b border-gray-100 pb-3 text-sm font-bold text-gray-900">
            <KeyRound size={16} className="text-gray-500" />
            Change password
          </h2>

          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label className={labelCls}>
                Current password <span className="text-red-500">*</span>
              </label>
              <input
                className={field}
                type="password"
                autoComplete="current-password"
                value={passwords.currentPassword}
                onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
              />
              {passwordErrors.currentPassword && (
                <p className={errCls}>{passwordErrors.currentPassword}</p>
              )}
            </div>

            <div>
              <label className={labelCls}>
                New password <span className="text-red-500">*</span>
              </label>
              <input
                className={field}
                type="password"
                autoComplete="new-password"
                placeholder="At least 6 characters"
                value={passwords.newPassword}
                onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
              />
              {passwordErrors.newPassword && <p className={errCls}>{passwordErrors.newPassword}</p>}
            </div>

            <div>
              <label className={labelCls}>
                Confirm new password <span className="text-red-500">*</span>
              </label>
              <input
                className={field}
                type="password"
                autoComplete="new-password"
                value={passwords.confirmPassword}
                onChange={(e) => setPasswords({ ...passwords, confirmPassword: e.target.value })}
              />
              {passwordErrors.confirmPassword && (
                <p className={errCls}>{passwordErrors.confirmPassword}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={savingPassword}
              className="flex items-center justify-center gap-2 rounded-lg bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-black disabled:bg-gray-400"
            >
              {savingPassword && <Loader2 size={14} className="animate-spin" />}
              Change password
            </button>
          </form>

          <p className="mt-4 border-t border-gray-100 pt-3 text-[11px] text-gray-400">
            Forgotten it instead? Use &ldquo;Forgot password?&rdquo; on the login screen to have a
            6-digit code emailed to the address above.
          </p>
        </div>
      </div>
    </div>
  );
}
