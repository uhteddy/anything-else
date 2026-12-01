import { Suspense } from "react";
import StudentGameSession from "@/lib/components/StudentGameSession";

async function StudentGameLoader({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = await params;
  return <StudentGameSession gameId={gameId} />;
}

export default function StudentGamePage({ params }: { params: Promise<{ gameId: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-base-200">
          <span className="loading loading-lg loading-spinner" />
        </div>
      }
    >
      <StudentGameLoader params={params} />
    </Suspense>
  );
}
