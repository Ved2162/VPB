"use client";
import { OtpAnimation, ButtonLoader, useApiActivity } from "@/components/loading";
import { SectionLoader } from "@/components/loading";
import { safeReturnPath } from "@/lib/http-security";
import { apiFetch } from "@/lib/api-client";
import { useEffect, useState, useRef, Suspense } from "react";
import { BrandedLink as Link } from "@/components/loading";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth, useToast } from "@/lib/store";

// Step 1: Name + Phone  →  Step 2: OTP entry  →  Step 3: Done
type Step = "phone" | "otp";

function LoginForm() {
  const [step, setStep] = useState<Step>("phone");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [masked, setMasked] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  const sending = useApiActivity("/api/otp/send");
  const [cooldown, setCooldown] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const { me, loading, refresh, setUser } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();

  // Redirect away if already logged in
  useEffect(() => {
    if (!loading && me) {
      const back = searchParams.get("back") || localStorage.getItem("vpb_back") || "";
      localStorage.removeItem("vpb_back");
      router.replace(safeReturnPath(back, me.role === "admin" ? "/admin" : me.role === "delivery" ? "/delivery" : "/account"));
    }
  }, [me, loading, router, searchParams]);

  // Countdown timer for resend
  useEffect(() => {
    if (cooldown > 0) {
      timerRef.current = setInterval(() => setCooldown((c) => c <= 1 ? (clearInterval(timerRef.current!), 0) : c - 1), 1000);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [cooldown]);

  if (verified) return <div className="mx-auto max-w-md px-4 py-12"><OtpAnimation state="verified" digits={6} /><SectionLoader label="Opening your account" /></div>;
  if (loading || me) return <SectionLoader label="Checking your account…" />;

  const sendOtp = async () => {
    if (busy || cooldown > 0) return;
    setErr("");
    if (!phone.trim()) { setErr("Enter your mobile number"); return; }
    setBusy(true);
    const r = await apiFetch("/api/otp/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone }),
    });
    const j = await r.json();
    setBusy(false);
    if (!j.ok) {
      const retry = Number(j.cooldown || j.retryAfter || r.headers.get('Retry-After'));
      if (Number.isFinite(retry) && retry > 0) setCooldown(Math.ceil(retry));
      setErr(j.error || 'Unable to send OTP. Please try again.');
      return;
    }
    setMasked(j.masked);
    setStep("otp");
    setCooldown(60);
    toast("OTP sent!");
  };

  const verifyOtp = async () => {
    if (busy) return;
    setErr("");
    if (otp.length !== 6) { setErr("Enter the 6-digit OTP"); return; }
    setBusy(true);
    const r = await apiFetch("/api/otp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ phone, otp, name: name.trim() }),
    });
    const j = await r.json();
    setBusy(false);
    if (!j.ok) {
      if (j.needName && !name.trim()) {
        setErr("Enter your name to create an account");
        setStep("phone");
        return;
      }
      setErr(j.error || 'Verification failed. Please try again.');
      return;
    }
    setVerified(true);
    // Set user in context immediately
    setUser({ id: j.user.id, name: j.user.name, phone: j.user.phone, role: j.user.role });
    toast("Welcome" + (j.isNew ? " to VPB!" : " back, " + j.user.name.split(" ")[0] + "!"));
    const back = searchParams.get("back") || localStorage.getItem("vpb_back") || "";
    localStorage.removeItem("vpb_back");
    const dest = safeReturnPath(back);
    // Use full page navigation so the browser commits the httpOnly cookie
    // before the next request hits the middleware. router.replace() is a
    // client-side navigation that sends no new request, so the cookie from
    // the OTP verify Set-Cookie header may not be available to middleware yet.
    window.location.href = dest;
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="card p-7">
        <OtpAnimation state={busy ? sending ? "sending" : "verifying" : err && step === 'otp' ? "error" : "waiting"} digits={otp.length} />
        <p className="text-[12px] font-bold uppercase tracking-[0.28em] text-[#7a1f1f]">
          {step === "phone" ? "Welcome to VPB" : "Verify OTP"}
        </p>
        <h1 className="mt-1 font-serif text-3xl font-bold">
          {step === "phone" ? "Login / Register" : "Enter OTP"}
        </h1>

        {step === "phone" ? (
          <>
            <p className="mt-1 text-sm text-stone-500">Enter your mobile number to receive an OTP.</p>
            {err && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{err}</p>}
            <div className="mt-4 space-y-3">
              <div>
                <p className="label">Full Name <span className="text-stone-400 font-normal">(for new accounts)</span></p>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="input"
                  placeholder="Your name"
                  autoComplete="name"
                />
              </div>
              <div>
                <p className="label">Mobile Number</p>
                <div className="flex gap-2">
                  <span className="flex items-center rounded-xl border border-[#e7d6b8] bg-[#f6f0e8] px-3 text-sm font-bold text-stone-600">+91</span>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    type="tel"
                    className="input flex-1"
                    placeholder="9876543210"
                    maxLength={10}
                    autoFocus
                    onKeyDown={(e) => e.key === "Enter" && sendOtp()}
                  />
                </div>
              </div>
              <button
                onClick={sendOtp}
                disabled={busy || cooldown > 0}
                className="btn-primary w-full disabled:opacity-60"
              >
                {busy ? <ButtonLoader label="Sending OTP…" /> : cooldown > 0 ? `Resend in ${cooldown}s` : "Send OTP"}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-1 text-sm text-stone-500">
              OTP sent to <b>+91 {masked}</b>. Valid for 1 minute.
            </p>
            {err && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{err}</p>}
            <div className="mt-4 space-y-3">
              <div>
                <p className="label">Enter 6-digit OTP</p>
                <input
                  aria-label="6-digit OTP"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  type="tel"
                  className="input text-center text-2xl font-bold tracking-[0.5em]"
                  placeholder="——————"
                  maxLength={6}
                  autoFocus
                  onKeyDown={(e) => e.key === "Enter" && otp.length === 6 && verifyOtp()}
                />
              </div>
              <button
                onClick={verifyOtp}
                disabled={busy || otp.length !== 6}
                className="btn-primary w-full disabled:opacity-60"
              >
                {busy ? <ButtonLoader label="Verifying…" /> : "Verify OTP"}
              </button>
              <div className="flex items-center justify-between text-sm">
                <button
                  onClick={() => { setStep("phone"); setOtp(""); setErr(""); }}
                  className="text-stone-500 hover:text-[#7a1f1f]"
                >
                  ← Change number
                </button>
                <button
                  onClick={() => { setOtp(""); setErr(""); sendOtp(); }}
                  disabled={cooldown > 0 || busy}
                  className="font-bold text-[#7a1f1f] disabled:text-stone-400 disabled:cursor-not-allowed"
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend OTP"}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-md px-4 py-12"><div className="skel h-64 rounded-[22px]" /></div>}>
      <LoginForm />
    </Suspense>
  );
}
