"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  Mail,
  Lock,
  ArrowRight,
  Loader2,
  ShieldCheck,
  Server,
  Wifi,
  WifiOff,
  AlertCircle,
} from "lucide-react";
import { toast } from "@/lib/toast";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [backendStatus, setBackendStatus] = useState<
    "checking" | "online" | "offline"
  >("checking");

  React.useEffect(() => {
    fetch(`${API_BASE_URL.replace(/\/api$/, "")}/health`)
      .then((r) =>
        r.ok ? setBackendStatus("online") : setBackendStatus("offline")
      )
      .catch(() => setBackendStatus("offline"));
  }, []);

  // Forgot-password modal. Step 1 asks for the address, step 2 takes the 6-digit code that
  // lands in the inbox plus the new password — the same two steps as the other apps, so there is
  // one flow to learn rather than one per app.
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotStep, setForgotStep] = useState<1 | 2>(1);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotOtp, setForgotOtp] = useState("");
  const [forgotNewPassword, setForgotNewPassword] = useState("");
  const [forgotConfirm, setForgotConfirm] = useState("");
  const [forgotError, setForgotError] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [showForgotNewPassword, setShowForgotNewPassword] = useState(false);
  const [showForgotConfirm, setShowForgotConfirm] = useState(false);

  const closeForgot = () => {
    setForgotOpen(false);
    setForgotStep(1);
    setForgotOtp("");
    setForgotNewPassword("");
    setForgotConfirm("");
    setForgotError("");
    setShowForgotNewPassword(false);
    setShowForgotConfirm(false);
  };

  const postJson = async (path: string, body: unknown) => {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.message || `Request failed (HTTP ${res.status})`);
    return data;
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const address = forgotEmail.trim();
    if (!address) {
      setForgotError("Email is required");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(address)) {
      setForgotError("Please enter a valid email address");
      return;
    }
    setForgotLoading(true);
    setForgotError("");
    try {
      await postJson("/auth/forgot-password", { email: address });
      setForgotStep(2);
    } catch (err) {
      setForgotError(err instanceof Error ? err.message : "Could not send the OTP");
    } finally {
      setForgotLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(forgotOtp.trim())) {
      setForgotError("The OTP must be 6 digits");
      return;
    }
    if (forgotNewPassword.length < 6) {
      setForgotError("New password must be at least 6 characters");
      return;
    }
    if (forgotNewPassword !== forgotConfirm) {
      setForgotError("The passwords do not match");
      return;
    }
    setForgotLoading(true);
    setForgotError("");
    try {
      await postJson("/auth/reset-password", {
        email: forgotEmail.trim(),
        otp: forgotOtp.trim(),
        newPassword: forgotNewPassword,
      });
      toast.success("Password changed — sign in with the new one");
      closeForgot();
    } catch (err) {
      setForgotError(err instanceof Error ? err.message : "Could not change the password");
    } finally {
      setForgotLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    if (!email || !password) {
      setError("Please enter both email and password");
      setIsLoading(false);
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Please enter a valid email address");
      setIsLoading(false);
      return;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        const msg = data.message || "Login failed";
        setError(msg);
        toast.error(msg);
        setIsLoading(false);
        return;
      }

      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("auth-state-change"));
      }

      toast.success(`Welcome back, ${data.user.name}!`);
      setTimeout(() => {
        window.location.href = "/dashboard";
      }, 300);
    } catch (err) {
      const msg = "Network error — please try again";
      setError(msg);
      toast.error(msg);
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4 sm:p-8">
      {/* Main Card Container - Single white card */}
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-gray-200 overflow-hidden">
        {/* Top Brand Section */}
        <div className="px-8 pt-10 pb-6 text-center border-b border-gray-100">
          {/* Logo */}
          <div className="inline-flex items-center justify-center w-16 h-16 bg-gray-900 rounded-2xl shadow-lg mb-5">
            <span className="text-white font-black text-2xl tracking-tighter">
              AE
            </span>
          </div>
          {/* Title */}
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            Arihant Enterprise
          </h1>
          <p className="text-sm text-gray-500 mt-1.5">
            Inventory • Billing • Accounting • GST
          </p>
          <p className="text-xs text-gray-400 mt-1 font-gujarati">
            ઇન્વેન્ટરી • બિલિંગ • એકાઉન્ટિંગ • GST
          </p>
        </div>

        {/* Form Section */}
        <div className="px-8 py-7">
          <div className="mb-6">
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <ShieldCheck size={20} className="text-gray-900" />
              Sign in to your account
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              Enter your credentials to access the ERP system
            </p>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="mb-4 flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
              <AlertCircle size={16} className="text-red-600 shrink-0 mt-0.5" />
              <p className="text-xs text-red-700 font-medium">{error}</p>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email */}
            <div>
              <label
                htmlFor="email"
                className="text-xs font-semibold text-gray-700 block mb-1.5"
              >
                Email Address <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Mail
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                />
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  disabled={isLoading}
                  className="w-full pl-10 pr-3 py-2.5 text-sm border border-gray-300 rounded-lg bg-white text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-gray-900 transition-all disabled:bg-gray-50 disabled:cursor-not-allowed"
                  autoComplete="email"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="password"
                className="text-xs font-semibold text-gray-700 block mb-1.5"
              >
                Password <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Lock
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  disabled={isLoading}
                  className="w-full pl-10 pr-10 py-2.5 text-sm border border-gray-300 rounded-lg bg-white text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-gray-900 transition-all disabled:bg-gray-50 disabled:cursor-not-allowed"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  disabled={isLoading}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 hover:bg-gray-100 rounded-md text-gray-400 hover:text-gray-700 transition-colors disabled:cursor-not-allowed"
                  aria-label={
                    showPassword ? "Hide password" : "Show password"
                  }
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-2 bg-gray-900 hover:bg-black disabled:bg-gray-400 text-white font-semibold text-sm py-3 rounded-lg flex items-center justify-center gap-2 transition-all hover:shadow-lg active:scale-[0.98] disabled:cursor-not-allowed group"
            >
              {isLoading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  Sign In
                  <ArrowRight
                    size={16}
                    className="group-hover:translate-x-1 transition-transform"
                  />
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setForgotEmail(email);
                setForgotError("");
                setForgotOpen(true);
              }}
              className="w-full text-xs font-medium text-gray-500 hover:text-gray-900 transition-colors"
            >
              Forgot password?
            </button>
          </form>
        </div>


      </div>

      {/* Forgot Password Modal */}
      {forgotOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-gray-100 pb-3">
              <h2 className="text-base font-bold text-gray-900">Reset password</h2>
              <button
                type="button"
                onClick={closeForgot}
                className="rounded-md p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            {forgotError && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3">
                <AlertCircle size={16} className="mt-0.5 shrink-0 text-red-600" />
                <p className="text-xs font-medium text-red-700">{forgotError}</p>
              </div>
            )}

            {forgotStep === 1 ? (
              <form onSubmit={handleRequestOtp} className="space-y-4">
                <p className="text-xs text-gray-500">
                  Enter your registered email address. We&apos;ll send you a 6-digit code.
                </p>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                    Email Address <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="you@company.com"
                    autoFocus
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900"
                  />
                </div>
                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={closeForgot}
                    className="flex-1 rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium transition-colors hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="flex-1 rounded-lg bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-black disabled:bg-gray-400"
                  >
                    {forgotLoading ? "Sending..." : "Send OTP"}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <p className="text-xs text-gray-500">
                  A code has been sent to{" "}
                  <span className="font-semibold text-gray-700 break-all">{forgotEmail}</span>. It
                  works for 10 minutes.
                </p>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                    OTP <span className="text-red-500">*</span>
                  </label>
                  {/* Digits only, capped at six: the field cannot hold anything the server would
                      reject, so a typo is caught before the round trip. */}
                  <input
                    inputMode="numeric"
                    value={forgotOtp}
                    onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="------"
                    autoFocus
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 font-mono text-lg tracking-[0.4em] focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                    New Password <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showForgotNewPassword ? "text" : "password"}
                      value={forgotNewPassword}
                      onChange={(e) => setForgotNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      autoComplete="new-password"
                      className="w-full rounded-lg border border-gray-300 pl-3 pr-10 py-2.5 text-sm focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900"
                    />
                    <button
                      type="button"
                      onClick={() => setShowForgotNewPassword(!showForgotNewPassword)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 hover:bg-gray-100 rounded-md text-gray-400 hover:text-gray-700 transition-colors"
                      aria-label={showForgotNewPassword ? "Hide password" : "Show password"}
                    >
                      {showForgotNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                    Confirm Password <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showForgotConfirm ? "text" : "password"}
                      value={forgotConfirm}
                      onChange={(e) => setForgotConfirm(e.target.value)}
                      placeholder="Re-enter the new password"
                      autoComplete="new-password"
                      className="w-full rounded-lg border border-gray-300 pl-3 pr-10 py-2.5 text-sm focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900"
                    />
                    <button
                      type="button"
                      onClick={() => setShowForgotConfirm(!showForgotConfirm)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 hover:bg-gray-100 rounded-md text-gray-400 hover:text-gray-700 transition-colors"
                      aria-label={showForgotConfirm ? "Hide password" : "Show password"}
                    >
                      {showForgotConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotStep(1);
                      setForgotError("");
                    }}
                    className="flex-1 rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium transition-colors hover:bg-gray-50"
                  >
                    Use another email
                  </button>
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="flex-1 rounded-lg bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-black disabled:bg-gray-400"
                  >
                    {forgotLoading ? "Saving..." : "Set password"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Footer outside card */}
      <div className="absolute bottom-6 left-0 right-0 text-center">
        <p className="text-xs text-gray-500">
          Powered by{" "}
          <span className="font-bold text-gray-900">SolvSutra Software</span>
        </p>
        <p className="text-[10px] text-gray-400 mt-1">
          Multi-tenant ERP • GST Ready • Bilingual (EN/ગુજરાતી)
        </p>
      </div>
    </div>
  );
}