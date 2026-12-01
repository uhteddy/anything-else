import GameSubHeader from "@/lib/components/GameSubHeader";
import QuizEditorForm from "@/lib/components/QuizEditorForm";

export default function CreateQuizPage() {
  return (
    <main className="flex min-h-screen flex-col bg-base-200 px-4 py-6">
      <GameSubHeader backHref="/host" backLabel="← Back to Quizzes" />
      <div className="py-8">
        <QuizEditorForm />
      </div>
    </main>
  );
}
