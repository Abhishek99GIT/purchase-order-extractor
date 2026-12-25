"use client";

import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider } from "@mui/material/styles";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { type ReactNode, useEffect } from "react";
import { ApiError, logClientError } from "@/lib/api/client";
import { theme } from "@/theme";

let browserQueryClient: QueryClient | undefined;

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 5_000,
        // 4xx errors (not found, validation) will not fix themselves; retry only server/network
        // errors (status 0 = no connection, e.g. a phone briefly losing Wi-Fi).
        retry: (count, err) => !(err instanceof ApiError && err.status > 0 && err.status < 500) && count < 2,
      },
    },
  });
}

/** Per Next.js docs: a fresh client per server render, one shared client in the browser. */
function getQueryClient() {
  if (typeof window === "undefined") return makeQueryClient();
  browserQueryClient ??= makeQueryClient();
  return browserQueryClient;
}

/** Uncaught browser errors go to the server log, so problems on the user's phone or laptop can be seen. */
function useReportBrowserErrors() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => logClientError("window.error", e.error ?? e.message);
    const onRejection = (e: PromiseRejectionEvent) => logClientError("unhandledrejection", e.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
}

export function Providers({ children }: { children: ReactNode }) {
  useReportBrowserErrors();
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <QueryClientProvider client={getQueryClient()}>
        {children}
        {process.env.NODE_ENV === "development" && <ReactQueryDevtools buttonPosition="bottom-left" />}
      </QueryClientProvider>
    </ThemeProvider>
  );
}
