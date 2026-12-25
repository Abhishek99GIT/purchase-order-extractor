"use client";

import { AllCommunityModule, ModuleRegistry, themeQuartz } from "ag-grid-community";
import { AgGridReact, type AgGridReactProps } from "ag-grid-react";
import { useLayoutEffect, useRef, useState } from "react";

// Register once for the whole app (module scope runs once per bundle).
ModuleRegistry.registerModules([AllCommunityModule]);

/** AG Grid theme matched to the MUI theme. */
export const gridTheme = themeQuartz.withParams({
  accentColor: "#1e5aa8",
  fontFamily: '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  fontSize: 14,
  headerFontWeight: 600,
  borderRadius: 8,
  wrapperBorderRadius: 8,
  spacing: 7,
});

/**
 * Thin wrapper so every grid shares the theme and sensible defaults.
 *
 * Next.js keeps visited pages alive in a hidden React <Activity> and shows them again on Back.
 * Hiding detaches refs, and AG Grid (which builds itself in a ref callback from the props of its
 * FIRST render) destroys itself; when shown again it rebuilds from those stale props, so a list
 * that had no rows yet on first render stayed on "Loading..." forever. Layout effects are cleaned
 * up on hide and re-run on show, so we use that to give the grid a fresh mount from current props.
 */
export function DataGrid<T>(props: AgGridReactProps<T>) {
  const wasHidden = useRef(false);
  const [mountKey, setMountKey] = useState(0);
  useLayoutEffect(() => {
    if (wasHidden.current) {
      wasHidden.current = false;
      setMountKey((k) => k + 1);
    }
    return () => {
      wasHidden.current = true;
    };
  }, []);

  return (
    <AgGridReact<T>
      key={mountKey}
      theme={gridTheme}
      defaultColDef={{ resizable: true, sortable: true, suppressMovable: true, ...props.defaultColDef }}
      {...props}
    />
  );
}
