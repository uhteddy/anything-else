import { Suspense } from "react";
import GameSubHeader from "@/lib/components/GameSubHeader";
import QuizEditLoader from "@/lib/components/QuizEditLoader";

async function EditQuizParams({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <QuizEditLoader quizId={id} />;
}

export default function EditQuizPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="flex min-h-screen flex-col bg-base-200 px-4 py-6">
      <GameSubHeader backHref="/host" backLabel="← Back to Quizzes" />
      <div className="py-8">
        <Suspense
          fallback={
            <div className="flex justify-center py-12">
              <span className="loading loading-lg loading-spinner" />
            </div>
          }
        >
          <EditQuizParams params={params} />
        </Suspense>
      </div>
    </main>
  );
}
