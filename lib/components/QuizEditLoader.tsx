"use client";

import { useEffect, useState } from "react";
import QuizEditorForm from "@/lib/components/QuizEditorForm";
import type { QuizWithQuestions } from "@/lib/game/types";

export default function QuizEditLoader({ quizId }: { quizId: string }) {
  const [quiz, setQuiz] = useState<QuizWithQuestions | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/quizzes/${quizId}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "Failed to load quiz.");
        if (active) setQuiz(data.quiz);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load quiz.");
      });
    return () => {
      active = false;
    };
  }, [quizId]);

  if (error) {
    return <p className="mx-auto max-w-lg rounded-box bg-error/15 p-4 text-center font-bold text-error">{error}</p>;
  }
  if (!quiz) {
    return (
      <div className="flex justify-center py-12">
        <span className="loading loading-lg loading-spinner" />
      </div>
    );
  }
  return (
    <QuizEditorForm
      quizId={quiz.id}
      initialTitle={quiz.title}
      initialQuestions={quiz.questions}
    />
  );
}
