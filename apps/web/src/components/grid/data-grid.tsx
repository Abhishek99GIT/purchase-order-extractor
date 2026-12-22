"use client";

import { AllCommunityModule, ModuleRegistry, themeQuartz } from "ag-grid-community";
import { AgGridReact, type AgGridReactProps } from "ag-grid-react";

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

/** Thin wrapper so every grid shares the theme and sensible defaults. */
export function DataGrid<T>(props: AgGridReactProps<T>) {
  return (
    <AgGridReact<T>
      theme={gridTheme}
      defaultColDef={{ resizable: true, sortable: true, suppressMovable: true, ...props.defaultColDef }}
      {...props}
    />
  );
}
