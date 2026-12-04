import { Suspense } from "react";
import GameSubHeader from "@/lib/components/GameSubHeader";
import QuestionSetEditLoader from "@/lib/components/QuestionSetEditLoader";

async function EditQuestionSetParams({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <QuestionSetEditLoader questionSetId={id} />;
}

export default function EditQuestionSetPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="flex min-h-screen flex-col bg-base-200 px-4 py-6">
      <GameSubHeader backHref="/host" backLabel="← Back to Question Sets" />
      <div className="py-8">
        <Suspense
          fallback={
            <div className="flex justify-center py-12">
              <span className="loading loading-lg loading-spinner" />
            </div>
          }
        >
          <EditQuestionSetParams params={params} />
        </Suspense>
      </div>
    </main>
  );
}
