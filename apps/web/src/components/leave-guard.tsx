"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react";

/**
 * Stops the user from leaving a page with unfinished work (a PO being added, unsaved edits).
 * A page turns it on with useLeaveGuard; while it is on, in-app links ask that page first
 * (it shows its own dialog), the browser Back button is caught, and closing or reloading the
 * tab shows the browser's own "Leave site?" prompt.
 */

/** href: where the user wanted to go; null means the browser Back button. */
type OnAttempt = (href: string | null) => void;

interface LeaveGuardApi {
  /** Navigate in-app, unless a page has a guard on; then that page decides. */
  navigate: (href: string) => void;
  register: (onAttempt: OnAttempt | null) => void;
}

const LeaveGuardContext = createContext<LeaveGuardApi | null>(null);

export function LeaveGuardProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const guard = useRef<OnAttempt | null>(null);
  const api = useMemo<LeaveGuardApi>(
    () => ({
      navigate: (href) => (guard.current ? guard.current(href) : router.push(href)),
      register: (onAttempt) => {
        guard.current = onAttempt;
      },
    }),
    [router],
  );
  return <LeaveGuardContext.Provider value={api}>{children}</LeaveGuardContext.Provider>;
}

function useLeaveGuardApi(): LeaveGuardApi {
  const api = useContext(LeaveGuardContext);
  if (!api) throw new Error("LeaveGuardProvider is missing");
  return api;
}

/** In-app navigation that respects an active guard. */
export function useGuardedNavigate() {
  return useLeaveGuardApi().navigate;
}

/** A next/link that asks the active guard first. */
export function GuardedLink({ href, onClick, ...rest }: ComponentProps<typeof Link> & { href: string }) {
  const navigate = useGuardedNavigate();
  return (
    <Link
      href={href}
      {...rest}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        // Let the browser handle new-tab clicks; they do not leave this page.
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigate(href);
      }}
    />
  );
}

/**
 * Turns the guard on while `active`. `onAttempt` runs when the user tries to leave;
 * the page shows its dialog and navigates itself if the user agrees.
 */
export function useLeaveGuard(active: boolean, onAttempt: OnAttempt) {
  const { register } = useLeaveGuardApi();
  const latest = useRef(onAttempt);
  useEffect(() => {
    latest.current = onAttempt;
  });

  const attempt = useCallback((href: string | null) => latest.current(href), []);

  useEffect(() => {
    if (!active) return;
    register(attempt);

    // Closing or reloading the tab: browsers only allow their own generic prompt.
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();

    // Back button: keep an extra entry for this same page on top of the history. Pressing Back
    // lands on the original entry (same page, so Next.js shows no change); we put the extra
    // entry back and ask. Next.js copies its router state into entries we push.
    window.history.pushState(null, "", window.location.href);
    const onPopState = () => {
      window.history.pushState(null, "", window.location.href);
      attempt(null);
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("popstate", onPopState);
    return () => {
      register(null);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("popstate", onPopState);
    };
  }, [active, attempt, register]);
}
