"use client";

import React, { useEffect, useRef, useState } from "react";
import MailSettingsCard from "@/components/settings/MailSettingsCard";
import { Tabs } from "@/components/ui/Tabs";
import SolvSutraConnectionCard from "@/components/settings/SolvSutraConnectionCard";
import { User, KeyRound, Loader2, Building2, Eye, EyeOff } from "lucide-react";
import { api } from "@/lib/apiClient";

/**
 * A password box you can check before submitting.
 *
 * Its own component because each of the three boxes on this form needs its OWN visibility —
 * revealing the current password should not also reveal the new one — and that means one piece of
 * state per box rather than one flag shared by all three.
 */
function PasswordField({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  const [revealed, setRevealed] = React.useState(false);

  return (
    <div className="relative">
      <input
        {...props}
        type={revealed ? "text" : "password"}
        className={(className || "") + " pr-10"}
      />
      <button
        type="button"
        onClick={() => setRevealed((v) => !v)}
        // The label says what pressing it DOES, which is what a screen reader announces.
        aria-label={revealed ? "Hide password" : "Show password"}
        aria-pressed={revealed}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-gray-400 transition-colors hover:text-gray-600"
      >
        {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
import { toast } from "@/lib/toast";
import { useCompany } from "@/context/CompanyContext";
import { companyService } from "@/services/companyService";
import { bankAccountService } from "@/services/bankAccountService";
import Select from "@/components/ui/Select";
import { GSTIN_SHAPE } from "@/lib/gst";

// Same shape the Customer/Supplier forms validate PAN against.
const PAN_SHAPE = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i;
// Same 10-digit rule the existing Phone fields on this page already use.
const TEN_DIGITS = /^\d{10}$/;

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

  // Company letterhead. Only an admin of the company may edit it, and only the
  // fields below — name/code/isActive stay a Super Admin action (see companyService).
  const { activeCompany, reloadCompanies } = useCompany();
  const canEditCompany = role === "company_admin" || role === "super_admin";
  const [company, setCompany] = useState({
    address: "",
    phone: "",
    email: "",
    gstNo: "",
    panNo: "",
    // Tax-invoice letterhead / footer. chequeReturnCharges is held as a string
    // because it is bound to a text-ish input; it is converted on save.
    state: "",
    mobile2: "",
    jurisdiction: "",
    chequeReturnCharges: "0",
    defaultBankAccountId: "",
  });
  // For the "Default Bank Account" picker. Loaded only for an admin, since that
  // is the only role that can see the Company details card at all.
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);
  const [companyErrors, setCompanyErrors] = useState<Record<string, string>>({});
  const [savingCompany, setSavingCompany] = useState(false);
  // Prefill once per company rather than on every context value change — the context
  // reloads on tab focus / cross-tab storage events, and re-prefilling then would wipe
  // out whatever the user had half-typed into this form.
  const prefilledCompanyIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!activeCompany) return;
    if (prefilledCompanyIdRef.current === activeCompany._id) return;
    prefilledCompanyIdRef.current = activeCompany._id;
    setCompany({
      address: activeCompany.address || "",
      phone: activeCompany.phone || "",
      email: activeCompany.email || "",
      gstNo: activeCompany.gstNo || "",
      panNo: activeCompany.panNo || "",
      state: activeCompany.state || "",
      mobile2: activeCompany.mobile2 || "",
      jurisdiction: activeCompany.jurisdiction || "",
      chequeReturnCharges: String(activeCompany.chequeReturnCharges ?? 0),
      defaultBankAccountId: activeCompany.defaultBankAccountId || "",
    });
  }, [activeCompany]);

  // The Default Bank Account options. /auth/me resolves the role asynchronously,
  // so this waits on canEditCompany rather than running on mount.
  useEffect(() => {
    if (!canEditCompany) return;
    let cancelled = false;
    bankAccountService
      .getBankAccounts()
      .then((list: any) => {
        if (!cancelled) setBankAccounts(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        // Non-fatal: the picker just shows "None" and the rest of the card still saves.
      });
    return () => {
      cancelled = true;
    };
  }, [canEditCompany]);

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

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany) return;

    const errors: Record<string, string> = {};
    const gstNo = company.gstNo.trim();
    const panNo = company.panNo.trim();
    const email = company.email.trim();
    const phone = company.phone.trim();
    const state = company.state.trim();
    const mobile2 = company.mobile2.trim();
    const jurisdiction = company.jurisdiction.trim();
    const chequeRaw = company.chequeReturnCharges.trim();
    const chequeReturnCharges = chequeRaw === "" ? 0 : Number(chequeRaw);

    // Every field here is optional — a company that has no GSTIN yet should still be
    // able to save its address. Only a non-empty value is held to the format.
    if (gstNo && !GSTIN_SHAPE.test(gstNo)) errors.gstNo = "Enter a valid 15-character GSTIN";
    if (panNo && !PAN_SHAPE.test(panNo)) errors.panNo = "Enter a valid PAN (e.g. ABCDE1234F)";
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))
      errors.email = "Enter a valid email address";
    // NOTE: deliberately NOT the strict 10-digit rule the user's own profile
    // phone above uses. These two print verbatim on the tax-invoice letterhead,
    // where a country code is normal — the reference invoice this layout was
    // built from literally shows "Mobile : +91.9429880423". A digits-only rule
    // silently stripped the "+" and "." while typing and then refused to save a
    // perfectly valid letterhead. Require some digits, nothing more.
    if (phone && !/[0-9]/.test(phone)) errors.phone = "Enter a valid phone number";
    if (mobile2 && !/[0-9]/.test(mobile2)) errors.mobile2 = "Enter a valid mobile number";
    // The endpoint rejects a negative with a 400 — caught here so the user is told
    // which field is wrong instead of getting a bare toast.
    if (Number.isNaN(chequeReturnCharges) || chequeReturnCharges < 0)
      errors.chequeReturnCharges = "Cheque Return Charges cannot be negative";

    setCompanyErrors(errors);
    if (Object.keys(errors).length) return;

    setSavingCompany(true);
    try {
      // Every field is sent on every save, including the empty ones — the endpoint
      // applies a field when it is PRESENT, so omitting a cleared field would silently
      // keep the old value instead of clearing it. defaultBankAccountId is the one
      // field sent as null rather than "" when empty: it is an ObjectId ref, and ""
      // fails Mongoose's cast (the same mistake that once 500'd supplierGroupId).
      await companyService.updateMyCompany({
        address: company.address.trim(),
        phone,
        email,
        gstNo: gstNo.toUpperCase(),
        panNo: panNo.toUpperCase(),
        state,
        mobile2,
        jurisdiction,
        chequeReturnCharges,
        defaultBankAccountId: company.defaultBankAccountId || null,
      });
      setCompany({
        address: company.address.trim(),
        phone,
        email,
        gstNo: gstNo.toUpperCase(),
        panNo: panNo.toUpperCase(),
        state,
        mobile2,
        jurisdiction,
        chequeReturnCharges: String(chequeReturnCharges),
        defaultBankAccountId: company.defaultBankAccountId,
      });
      // Ledger/statement PDFs read the letterhead off the company context, so it has to
      // be refetched or they keep printing the old address until a full reload.
      reloadCompanies();
      toast.success("Company details updated");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save company details");
    } finally {
      setSavingCompany(false);
    }
  };

  // "None" first, so clearing the default bank is a normal pick rather than a
  // hidden gesture. A deactivated/removed account that is still referenced falls
  // back to the "None" placeholder (Select never renders a raw unmatched id).
  const bankAccountOptions = [
    { value: "", label: "None" },
    ...bankAccounts.map((b: any) => ({
      value: String(b._id),
      label: [b.bankName, b.accountNumber].filter(Boolean).join(" - "),
    })),
  ];

  const field =
    "w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900";
  const labelCls = "mb-1.5 block text-xs font-semibold text-gray-700";
  const errCls = "mt-1 text-xs font-medium text-red-600";

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-lg font-bold text-gray-900">Settings</h1>
        <p className="mt-0.5 text-xs text-gray-500">
          {canEditCompany
            ? "Your own account details and password, and the company letterhead"
            : "Your own account details and password"}
        </p>
      </div>

      <Tabs
        tabs={[
          {
            key: "account",
            label: "My account",
            content: (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 pt-6">
        <div className="rounded-xl border border-gray-200 bg-white p-6">
          <h2 className="mb-4 flex items-center gap-2 border-b border-gray-100 pb-3 text-sm font-bold text-gray-900">
            <User size={16} className="text-gray-500" />
            My details
            {role && (
              <span className="ml-auto rounded-md bg-brand-600 px-2 py-0.5 text-[11px] font-semibold capitalize text-white">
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
                className="flex items-center justify-center gap-2 rounded-lg bg-gradient-to-br from-brand-600 to-brand-700 hover:from-brand-700 hover:to-brand-800 px-5 py-2.5 text-sm font-semibold text-ink-invert transition-all disabled:opacity-50"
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
              <PasswordField
                className={field}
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
              <PasswordField
                className={field}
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
              <PasswordField
                className={field}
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
              className="flex items-center justify-center gap-2 rounded-lg bg-gradient-to-br from-brand-600 to-brand-700 hover:from-brand-700 hover:to-brand-800 px-5 py-2.5 text-sm font-semibold text-ink-invert transition-all disabled:opacity-50"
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

        {canEditCompany && (
          <div className="rounded-xl border border-gray-200 bg-white p-6 lg:col-span-2">
            <h2 className="mb-1 flex items-center gap-2 text-sm font-bold text-gray-900">
              <Building2 size={16} className="text-gray-500" />
              Company details
            </h2>
            <p className="mb-4 border-b border-gray-100 pb-3 text-xs text-gray-500">
              These print as the letterhead at the top of every ledger and statement PDF.
            </p>

            {!activeCompany ? (
              <div className="flex items-center gap-2 py-6 text-sm text-gray-400">
                <Loader2 size={16} className="animate-spin" /> Loading…
              </div>
            ) : (
              <form onSubmit={handleSaveCompany} autoComplete="off" className="space-y-4">
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  <div>
                    <label className={labelCls}>Company Name</label>
                    <input
                      className={`${field} cursor-not-allowed bg-gray-50 text-gray-500`}
                      name="company-name"
                      autoComplete="off"
                      value={activeCompany.name || ""}
                      disabled
                      readOnly
                    />
                    <p className="mt-1 text-[11px] text-gray-400">
                      Only a Super Admin can rename the company.
                    </p>
                  </div>

                  <div>
                    <label className={labelCls}>Phone</label>
                    <input
                      className={field}
                      name="company-phone"
                      autoComplete="off"
                      placeholder="+91.9429880423"
                      maxLength={24}
                      value={company.phone}
                      onChange={(e) => setCompany({ ...company, phone: e.target.value })}
                    />
                    {companyErrors.phone && <p className={errCls}>{companyErrors.phone}</p>}
                  </div>

                  <div>
                    <label className={labelCls}>Mobile 2</label>
                    <input
                      className={field}
                      name="company-mobile2"
                      autoComplete="off"
                      placeholder="9428070617"
                      maxLength={24}
                      value={company.mobile2}
                      onChange={(e) => setCompany({ ...company, mobile2: e.target.value })}
                    />
                    {companyErrors.mobile2 && <p className={errCls}>{companyErrors.mobile2}</p>}
                    <p className="mt-1 text-[11px] text-ink-faint">
                      The invoice prints both numbers side by side.
                    </p>
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Address</label>
                  {/* Multi-line on purpose: each line is printed as its own centered line
                      under the company name on the PDF letterhead. */}
                  <textarea
                    className={`${field} resize-y`}
                    name="company-address"
                    autoComplete="off"
                    rows={3}
                    placeholder={"Shop 12, Market Road\nSurat, Gujarat 395003"}
                    value={company.address}
                    onChange={(e) => setCompany({ ...company, address: e.target.value })}
                  />
                  <p className="mt-1 text-[11px] text-gray-400">
                    Each line is printed as a separate centered line on the letterhead.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  <div>
                    <label className={labelCls}>Email</label>
                    <input
                      className={field}
                      name="company-email"
                      autoComplete="off"
                      type="email"
                      placeholder="accounts@company.com"
                      value={company.email}
                      onChange={(e) => setCompany({ ...company, email: e.target.value })}
                    />
                    {companyErrors.email && <p className={errCls}>{companyErrors.email}</p>}
                  </div>

                  <div>
                    <label className={labelCls}>GSTIN</label>
                    <input
                      className={`${field} uppercase`}
                      name="company-gstin"
                      autoComplete="off"
                      placeholder="24ABCDE1234F1Z5"
                      maxLength={15}
                      value={company.gstNo}
                      onChange={(e) =>
                        setCompany({ ...company, gstNo: e.target.value.toUpperCase() })
                      }
                    />
                    {companyErrors.gstNo && <p className={errCls}>{companyErrors.gstNo}</p>}
                  </div>

                  <div>
                    <label className={labelCls}>PAN No.</label>
                    <input
                      className={`${field} uppercase`}
                      name="company-pan"
                      autoComplete="off"
                      placeholder="ABCDE1234F"
                      maxLength={10}
                      value={company.panNo}
                      onChange={(e) =>
                        setCompany({ ...company, panNo: e.target.value.toUpperCase() })
                      }
                    />
                    {companyErrors.panNo && <p className={errCls}>{companyErrors.panNo}</p>}
                  </div>
                </div>

                {/* Everything below is printed on the GST tax invoice specifically,
                    rather than on the generic ledger/statement letterhead above. */}
                <div className="border-t border-line pt-4">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-ink-muted">
                    Tax invoice details
                  </h3>
                  <p className="mt-0.5 text-[11px] text-ink-faint">
                    Printed on the GST tax invoice. All optional — leave a field blank to
                    keep it off the invoice.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  <div>
                    <label className={labelCls}>State</label>
                    <input
                      className={field}
                      name="company-state"
                      autoComplete="off"
                      placeholder="Gujarat - 24"
                      value={company.state}
                      onChange={(e) => setCompany({ ...company, state: e.target.value })}
                    />
                    <p className="mt-1 text-[11px] text-ink-faint">
                      Printed as &ldquo;State : {company.state.trim() || "Gujarat - 24"}&rdquo;.
                    </p>
                  </div>

                  <div>
                    <label className={labelCls}>Jurisdiction</label>
                    <input
                      className={field}
                      name="company-jurisdiction"
                      autoComplete="off"
                      placeholder="Bhachau"
                      value={company.jurisdiction}
                      onChange={(e) => setCompany({ ...company, jurisdiction: e.target.value })}
                    />
                    <p className="mt-1 text-[11px] text-ink-faint">
                      Printed as &ldquo;Subject to {company.jurisdiction.trim() || "Bhachau"}{" "}
                      Jurisdiction, E.&amp; O.E.&rdquo;
                    </p>
                  </div>

                  <div>
                    <label className={labelCls}>Cheque Return Charges</label>
                    <input
                      className={field}
                      name="company-cheque-return-charges"
                      autoComplete="off"
                      type="number"
                      min="0"
                      step="1"
                      placeholder="0"
                      value={company.chequeReturnCharges}
                      onChange={(e) =>
                        setCompany({ ...company, chequeReturnCharges: e.target.value })
                      }
                    />
                    {companyErrors.chequeReturnCharges && (
                      <p className={errCls}>{companyErrors.chequeReturnCharges}</p>
                    )}
                    <p className="mt-1 text-[11px] text-ink-faint">
                      Printed on the invoice. Leave 0 to hide the line.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  <div>
                    {/* A Select, not an input — there is no form field for the browser to
                        autofill, so the name/autoComplete pair the text inputs carry does
                        not apply here. */}
                    <Select
                      label="Default Bank Account"
                      placeholder="None"
                      options={bankAccountOptions}
                      value={company.defaultBankAccountId}
                      onChange={(v) => setCompany({ ...company, defaultBankAccountId: v })}
                      helperText="Printed on invoices when the transaction itself has no bank selected."
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingCompany}
                  className="flex items-center justify-center gap-2 rounded-lg bg-gradient-to-br from-brand-600 to-brand-700 hover:from-brand-700 hover:to-brand-800 px-5 py-2.5 text-sm font-semibold text-ink-invert transition-all disabled:opacity-50"
                >
                  {savingCompany && <Loader2 size={14} className="animate-spin" />}
                  Save company details
                </button>
              </form>
            )}
          </div>
        )}
      </div>
            ),
          },
          /*
            Admin only, and absent rather than disabled for everyone else: /subscription-config
            is admin-gated on the server, so a visible tab would just be a route to a 403.
          */
          ...(canEditCompany
            ? [
                {
                  key: "solvsutra",
                  label: "SolvSutra connection",
                  content: (
                    <div className="pt-6">
                      <SolvSutraConnectionCard />
                    </div>
                  ),
                },
                {
                  key: "mail",
                  label: "Email",
                  content: (
                    <div className="pt-6">
                      <MailSettingsCard />
                    </div>
                  ),
                },
              ]
            : []),
        ]}
      />
    </div>
  );
}
