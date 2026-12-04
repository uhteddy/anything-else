import { Suspense } from "react";
import HostGameSession from "@/lib/components/HostGameSession";

async function HostGameLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <HostGameSession gameId={id} />;
}

export default function HostGamePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-base-200">
          <span className="loading loading-lg loading-spinner" />
        </div>
      }
    >
      <HostGameLoader params={params} />
    </Suspense>
  );
}
