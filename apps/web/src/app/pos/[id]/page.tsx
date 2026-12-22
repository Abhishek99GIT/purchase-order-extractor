import LinearProgress from "@mui/material/LinearProgress";
import { Suspense } from "react";
import { PoDetailView } from "@/components/po-detail/po-detail-view";

// params is request data: read it inside a Suspense boundary (Cache Components).
export default function PoPage({ params }: PageProps<"/pos/[id]">) {
  return (
    <Suspense fallback={<LinearProgress />}>
      <PoPageContent params={params} />
    </Suspense>
  );
}

async function PoPageContent({ params }: { params: PageProps<"/pos/[id]">["params"] }) {
  const { id } = await params;
  return <PoDetailView id={id} />;
}
