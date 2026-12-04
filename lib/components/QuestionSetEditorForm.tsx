"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import ArcadeButton from "@/lib/components/ArcadeButton";
import ArcadeCard from "@/lib/components/ArcadeCard";
import type { QuestionSetQuestionInput } from "@/lib/game/types";

type QuestionSetEditorFormProps = {
  questionSetId?: string;
  initialTitle?: string;
  initialQuestions?: QuestionSetQuestionInput[];
};

type EditorQuestionItem = QuestionSetQuestionInput & {
  _key: string;
};

const EMPTY_QUESTION: QuestionSetQuestionInput = {
  question: "",
  correctAnswer: "",
  timeLimitSeconds: 45,
};

export default function QuestionSetEditorForm({
  questionSetId,
  initialTitle = "",
  initialQuestions = [{ ...EMPTY_QUESTION }],
}: QuestionSetEditorFormProps) {
  const router = useRouter();
  const nextKeyRef = useRef(Math.max(initialQuestions.length, 1));

  const [title, setTitle] = useState(initialTitle);
  const [items, setItems] = useState<EditorQuestionItem[]>(() => {
    const source = initialQuestions.length > 0 ? initialQuestions : [{ ...EMPTY_QUESTION }];
    return source.map((q, idx) => ({
      question: q.question,
      correctAnswer: q.correctAnswer,
      timeLimitSeconds: q.timeLimitSeconds ?? 45,
      _key: `q-${idx}`,
    }));
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function updateItem(idx: number, patch: Partial<QuestionSetQuestionInput>) {
    setItems((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  }

  function moveItem(idx: number, delta: -1 | 1) {
    setItems((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  }

  function addItem() {
    const key = `q-${nextKeyRef.current++}`;
    setItems((prev) => [...prev, { ...EMPTY_QUESTION, _key: key }]);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        title,
        questions: items.map(({ question, correctAnswer, timeLimitSeconds }) => ({
          question,
          correctAnswer,
          timeLimitSeconds,
        })),
      };
      const res = await fetch(
        questionSetId ? `/api/question-sets/${questionSetId}` : "/api/question-sets",
        {
          method: questionSetId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to save question set.");
        return;
      }
      router.push("/host");
      router.refresh();
    } catch {
      setError("Failed to save question set.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ArcadeCard accentColor="bg-secondary" accentSize="sm" bodyClassName="gap-4 p-6">
        <h1 className="text-3xl font-black">
          {questionSetId ? "Edit Question Set" : "Create Question Set"}
        </h1>
        <label className="fieldset">
          <span className="fieldset-legend text-xs font-extrabold uppercase">Question Set Title</span>
          <input
            required
            className="input input-lg w-full border-2 border-base-300 font-bold"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Photosynthesis & Cell Biology"
          />
        </label>
      </ArcadeCard>

      {items.map((q, idx) => (
        <ArcadeCard key={q._key} accentColor="bg-primary" accentSize="sm" bodyClassName="gap-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-black">Question {idx + 1}</h2>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                disabled={idx === 0}
                onClick={() => moveItem(idx, -1)}
                aria-label={`Move question ${idx + 1} up`}
              >
                ↑
              </button>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                disabled={idx === items.length - 1}
                onClick={() => moveItem(idx, 1)}
                aria-label={`Move question ${idx + 1} down`}
              >
                ↓
              </button>
              <button
                type="button"
                className="btn btn-sm btn-error btn-outline"
                disabled={items.length <= 1}
                onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
              >
                Delete
              </button>
            </div>
          </div>

          <label className="fieldset">
            <span className="fieldset-legend text-xs font-extrabold uppercase">Prompt</span>
            <textarea
              required
              rows={2}
              className="textarea w-full border-2 border-base-300 text-base"
              value={q.question}
              onChange={(e) => updateItem(idx, { question: e.target.value })}
              placeholder="Ask an open-ended why/how question…"
            />
          </label>

          <label className="fieldset">
            <span className="fieldset-legend text-xs font-extrabold uppercase">
              Reference Answer (for Jev grading)
            </span>
            <textarea
              required
              rows={2}
              className="textarea w-full border-2 border-base-300 text-base"
              value={q.correctAnswer}
              onChange={(e) => updateItem(idx, { correctAnswer: e.target.value })}
              placeholder="Write the ideal answer Jev will compare responses against…"
            />
          </label>

          <label className="fieldset max-w-xs">
            <span className="fieldset-legend text-xs font-extrabold uppercase">
              Time Limit (30–300 seconds)
            </span>
            <input
              type="number"
              min={30}
              max={300}
              required
              className="input border-2 border-base-300 font-mono font-bold"
              value={q.timeLimitSeconds ?? ""}
              onChange={(e) =>
                updateItem(idx, {
                  timeLimitSeconds: e.target.value === "" ? undefined : Number(e.target.value),
                })
              }
            />
          </label>
        </ArcadeCard>
      ))}

      {error && (
        <p className="rounded-box bg-error/15 px-4 py-3 text-sm font-bold text-error">{error}</p>
      )}

      <div className="flex flex-wrap justify-between gap-3">
        <ArcadeButton
          type="button"
          variant="neutral"
          disabled={items.length >= 50}
          onClick={addItem}
        >
          + Add Question ({items.length}/50)
        </ArcadeButton>

        <ArcadeButton type="submit" variant="primary" size="lg" disabled={saving}>
          {saving ? "Saving…" : questionSetId ? "Save Changes" : "Save Question Set"}
        </ArcadeButton>
      </div>
    </form>
  );
}
