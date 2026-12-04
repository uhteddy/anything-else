"use client";

import { useEffect, useState } from "react";
import QuestionSetEditorForm from "@/lib/components/QuestionSetEditorForm";
import type { QuestionSetWithQuestions } from "@/lib/game/types";

export default function QuestionSetEditLoader({ questionSetId }: { questionSetId: string }) {
  const [questionSet, setQuestionSet] = useState<QuestionSetWithQuestions | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/question-sets/${questionSetId}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "Failed to load question set.");
        if (active) setQuestionSet(data.questionSet);
      })
      .catch((err: unknown) => {
        if (active)
          setError(err instanceof Error ? err.message : "Failed to load question set.");
      });
    return () => {
      active = false;
    };
  }, [questionSetId]);

  if (error) {
    return (
      <p className="mx-auto max-w-lg rounded-box bg-error/15 p-4 text-center font-bold text-error">
        {error}
      </p>
    );
  }
  if (!questionSet) {
    return (
      <div className="flex justify-center py-12">
        <span className="loading loading-lg loading-spinner" />
      </div>
    );
  }
  return (
    <QuestionSetEditorForm
      questionSetId={questionSet.id}
      initialTitle={questionSet.title}
      initialQuestions={questionSet.questions}
    />
  );
}
