import GameSubHeader from "@/lib/components/GameSubHeader";
import QuestionSetEditorForm from "@/lib/components/QuestionSetEditorForm";

export default function CreateQuestionSetPage() {
  return (
    <main className="flex min-h-screen flex-col bg-base-200 px-4 py-6">
      <GameSubHeader backHref="/host" backLabel="← Back to Question Sets" />
      <div className="py-8">
        <QuestionSetEditorForm />
      </div>
    </main>
  );
}
