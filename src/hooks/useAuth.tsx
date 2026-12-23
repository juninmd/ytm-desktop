import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "../lib/i18n";
import {
  GOOGLE_PERMISSIONS_URL,
  beginDeviceFlow,
  demoSession,
  isDesktop,
  openVerificationUrl,
  pollDeviceFlow,
  restoreSession,
  revocationFailed,
  signOut,
  type DeviceCode,
  type Session,
} from "../lib/auth";

export type AuthStatus = "restoring" | "signed-out" | "awaiting" | "granted" | "error";

export type AuthApi = {
  status: AuthStatus;
  session: Session | null;
  deviceCode: DeviceCode | null;
  error: string | null;
  /** Non-blocking warning, e.g. sign-out could not revoke the grant on Google (#52). */
  notice: string | null;
  /** True while the preview backend stands in for the Rust one. */
  simulated: boolean;
  secondsLeft: number;
  start: () => Promise<void>;
  cancel: () => void;
  leave: () => Promise<void>;
  openVerification: () => Promise<void>;
  /** Skips authentication entirely; the prototype runs on mock catalogue data. */
  enterDemo: () => void;
};

export function useAuth(): AuthApi {
  const [status, setStatus] = useState<AuthStatus>("restoring");
  const [session, setSession] = useState<Session | null>(null);
  const [deviceCode, setDeviceCode] = useState<DeviceCode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  // Read through a ref so the polling effect never restarts on a language change.
  const { t } = useI18n();
  const tRef = useRef(t);
  tRef.current = t;

  /** Increments on every `cancel()` so in-flight polls can tell they are stale. */
  const generation = useRef(0);

  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    // #28: erro transitório (rede/proxy) não desloga — tenta de novo com
    // backoff antes de cair para a tela de login. `Ok(null)` (revogado) não retenta.
    const attempt = async (tryNum: number) => {
      try {
        const restored = await restoreSession();
        if (cancelled) return;
        setSession(restored);
        setStatus("signed-out");
      } catch {
        if (cancelled) return;
        if (tryNum < 3) {
          timer = window.setTimeout(() => void attempt(tryNum + 1), 1000 * 2 ** tryNum);
        } else {
          setStatus("signed-out");
        }
      }
    };
    void attempt(0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  // Polling loop. Runs only while a device code is outstanding.
  useEffect(() => {
    if (status !== "awaiting" || !deviceCode) return;
    const run = generation.current;
    let timer = 0;
    // RFC 8628 section 3.5: every slow_down raises the interval by 5 s for all later polls.
    let interval = deviceCode.interval;
    // #17: erros transitórios de rede não abortam um login já autorizado no
    // Google — retenta até 5 vezes seguidas (sucesso de poll zera o contador).
    let transientErrors = 0;

    const schedule = (seconds: number) => {
      timer = window.setTimeout(async () => {
        if (generation.current !== run) return;
        try {
          const result = await pollDeviceFlow(deviceCode.deviceCode);
          if (generation.current !== run) return;
          transientErrors = 0;
          if (result.status === "granted") {
            // Hold on the confirmation beat before handing over to the player.
            setStatus("granted");
            window.setTimeout(() => {
              if (generation.current === run) setSession(result.session);
            }, 900);
            return;
          }
          if (result.status === "denied") {
            setError(tRef.current("auth.denied"));
            setStatus("error");
            return;
          }
          if (result.status === "expired") {
            setError(tRef.current("auth.expired"));
            setStatus("error");
            return;
          }
          if (result.status === "slow-down") interval += 5;
          schedule(interval);
        } catch (cause) {
          if (generation.current !== run) return;
          transientErrors++;
          if (transientErrors < 5) {
            schedule(interval);
            return;
          }
          setError(cause instanceof Error ? cause.message : String(cause));
          setStatus("error");
        }
      }, Math.max(seconds, 1) * 1000);
    };

    schedule(deviceCode.interval);
    return () => window.clearTimeout(timer);
  }, [status, deviceCode]);

  // Countdown against the provider's expiry window.
  useEffect(() => {
    if (status !== "awaiting" || !deviceCode) return;
    setSecondsLeft(deviceCode.expiresIn);
    const timer = window.setInterval(() => {
      setSecondsLeft((left) => {
        if (left <= 1) {
          window.clearInterval(timer);
          setError(tRef.current("auth.expired"));
          setStatus("error");
          return 0;
        }
        return left - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status, deviceCode]);

  const start = useCallback(async () => {
    const run = (generation.current += 1);
    setError(null);
    setNotice(null);
    try {
      const code = await beginDeviceFlow();
      if (generation.current !== run) return;
      setDeviceCode(code);
      setStatus("awaiting");
    } catch (cause) {
      if (generation.current !== run) return;
      setError(cause instanceof Error ? cause.message : String(cause));
      setStatus("error");
    }
  }, []);

  const cancel = useCallback(() => {
    generation.current += 1;
    setDeviceCode(null);
    setError(null);
    setStatus("signed-out");
  }, []);

  const leave = useCallback(async () => {
    // #11: falha do signOut (ex.: cofre indisponível) não pode virar unhandled
    // rejection nem prender a UI como conectada — o estado local sempre limpa
    // e o erro fica visível.
    setNotice(null);
    try {
      const outcome = await signOut();
      if (revocationFailed(outcome)) {
        setNotice(tRef.current("auth.revokeFailed", { url: GOOGLE_PERMISSIONS_URL }));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSession(null);
      setDeviceCode(null);
      setStatus("signed-out");
    }
  }, []);

  const openVerification = useCallback(async () => {
    if (!deviceCode) return;
    await openVerificationUrl(deviceCode.verificationUrl);
  }, [deviceCode]);

  const enterDemo = useCallback(() => {
    generation.current += 1;
    setSession(demoSession());
    setStatus("signed-out");
  }, []);

  return {
    status,
    session,
    deviceCode,
    error,
    notice,
    simulated: !isDesktop(),
    secondsLeft,
    start,
    cancel,
    leave,
    openVerification,
    enterDemo,
  };
}
