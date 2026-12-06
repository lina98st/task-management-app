"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Sparkles } from "lucide-react";
import {
  generateProjectTasks,
  saveGeneratedTasks,
  type GenerateTasksFailure,
  type SuggestedTask,
} from "./ai-actions";

type Props = {
  projectId: string;
};

const FAILURE_MESSAGES: Record<GenerateTasksFailure, string> = {
  LIMIT_REACHED:
    "You have reached the limit of 5 AI generations per 24 hours. Please try again later.",
  UNAVAILABLE:
    "The AI service is busy right now. Please try again in a moment.",
  TIMEOUT: "The AI service took too long to respond. Please try again.",
  INVALID_RESPONSE:
    "The AI returned an unexpected result. Please try again.",
  FAILED: "Could not generate tasks. Please try again.",
};

export default function AITaskGenerator({ projectId }: Props) {
  const router = useRouter();

  const [tasks, setTasks] = useState<SuggestedTask[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleGenerate() {
    setLoading(true);
    setError("");
    setTasks([]);
    setSelected([]);

    try {
      const result = await generateProjectTasks(projectId);

      if (!result.ok) {
        setError(FAILURE_MESSAGES[result.reason]);
        return;
      }

      setTasks(result.tasks);
      setSelected(result.tasks.map((_, index) => index));
    } catch {
      setError("Could not generate tasks. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    if (selected.length === 0) return;

    setSaving(true);
    setError("");

    try {
      await saveGeneratedTasks(
        projectId,
        tasks.filter((_, index) => selected.includes(index)),
      );

      setTasks([]);
      setSelected([]);
      router.refresh();
    } catch {
      setError("Could not save tasks. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function toggleTask(index: number) {
    setSelected((current) =>
      current.includes(index)
        ? current.filter((item) => item !== index)
        : [...current, index],
    );
  }

  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
            <Sparkles size={20} className="text-[var(--accent-light)]" />
            AI Task Generator
          </h2>

          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Generate task suggestions based on your project description.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading || saving}
          aria-busy={loading}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading && (
            <LoaderCircle
              size={16}
              aria-hidden="true"
              className="animate-spin motion-reduce:animate-none"
            />
          )}
          {loading ? "Generating tasks..." : "Generate tasks"}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-400">
          {error}
        </p>
      )}

      {tasks.length > 0 && (
        <div className="mt-6 space-y-4">
          <p className="text-sm text-[var(--text-muted)]">
            Select the tasks you want to add to your project.
          </p>

          {tasks.map((task, index) => (
            <label
              key={index}
              className="flex cursor-pointer items-start gap-4 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-4"
            >
              <input
                type="checkbox"
                checked={selected.includes(index)}
                onChange={() => toggleTask(index)}
                disabled={saving}
                className="mt-1 h-4 w-4 accent-violet-500"
              />

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className="font-medium text-white">{task.title}</h3>

                  <span className="rounded-md border border-[var(--border)] px-2 py-0.5 text-xs text-[var(--text-muted)]">
                    {task.priority.toLowerCase()} priority
                  </span>
                </div>

                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  {task.description}
                </p>
              </div>
            </label>
          ))}

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || selected.length === 0}
            className="rounded-lg bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving
              ? "Saving..."
              : `Add ${selected.length} selected ${
                  selected.length === 1 ? "task" : "tasks"
                }`}
          </button>
        </div>
      )}
    </section>
  );
}
