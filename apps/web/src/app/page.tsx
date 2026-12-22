import { Suspense } from "react";
import { PoListView } from "@/components/po-list/po-list-view";

// Reads filters from the URL, so it renders in the browser inside a Suspense boundary.
export default function HomePage() {
  return (
    <Suspense>
      <PoListView />
    </Suspense>
  );
}
