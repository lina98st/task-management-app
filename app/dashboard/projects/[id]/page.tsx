import Link from "next/link";
import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Pencil, Plus } from "lucide-react";
import AITaskGenerator from "../AITaskGenerator";

// The AI task generator action may take up to 60 seconds (see GENERATION_DEADLINE_MS).
export const maxDuration = 60;

type Props = {
  params: Promise<{ id: string }>;
};

export default async function ProjectPage({ params }: Props) {
  const session = await auth();

  if (!session?.user?.email) {
    redirect("/login");
  }

  const { id } = await params;

  const project = await prisma.project.findFirst({
    where: {
      id,
      user: {
        email: session.user.email,
      },
    },
    include: {
      tasks: {
        orderBy: {
          createdAt: "desc",
        },
      },
    },
  });

  if (!project) {
    notFound();
  }

  const completed = project.tasks.filter(
    (task) => task.status === "DONE",
  ).length;

  const progress = project.tasks.length
    ? Math.round((completed / project.tasks.length) * 100)
    : 0;

  const columns = [
    { status: "TODO", title: "To do" },
    { status: "IN_PROGRESS", title: "In progress" },
    { status: "DONE", title: "Done" },
  ] as const;

  const priorityStyles = {
    LOW: "text-blue-300 bg-blue-500/10 border-blue-500/20",
    MEDIUM: "text-amber-300 bg-amber-500/10 border-amber-500/20",
    HIGH: "text-red-300 bg-red-500/10 border-red-500/20",
  };

  return (
    <div className="space-y-8">
      <header>
        <Link
          href="/dashboard/projects"
          className="inline-flex items-center gap-2 text-sm text-[var(--text-muted)] transition-colors hover:text-white"
        >
          <ArrowLeft size={16} />
          Back to projects
        </Link>

        <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white">{project.name}</h1>

            {project.description && (
              <p className="mt-2 text-[var(--text-muted)]">
                {project.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={`/dashboard/projects/${project.id}/edit`}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[var(--bg-card)]"
            >
              <Pencil size={16} />
              Edit project
            </Link>

            <Link
              href={`/dashboard/tasks/new?projectId=${project.id}`}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              <Plus size={17} />
              New task
            </Link>
          </div>
        </div>
      </header>

      {/* Project progress */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Project progress
            </h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              {completed} of {project.tasks.length} tasks completed
            </p>
          </div>

          <span className="text-2xl font-semibold text-white">{progress}%</span>
        </div>

        <div
          className="mt-5 h-2.5 overflow-hidden rounded-full bg-[var(--border)]"
          role="progressbar"
          aria-label="Project progress"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full rounded-full bg-[var(--accent)]"
            style={{ width: `${progress}%` }}
          />
        </div>
      </section>
      {/* AI Task Generator */}
      <AITaskGenerator projectId={project.id} />
      {/* Project board */}
      <section>
        <div className="mb-5">
          <h2 className="text-xl font-semibold text-white">Project board</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Track tasks across different stages.
          </p>
        </div>

        <div className="grid items-start gap-5 lg:grid-cols-3">
          {columns.map((column) => {
            const tasks = project.tasks.filter(
              (task) => task.status === column.status,
            );

            return (
              <section
                key={column.status}
                className="min-h-64 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-4"
              >
                <div className="mb-5 flex items-center justify-between">
                  <h3 className="font-semibold text-white">{column.title}</h3>

                  <span className="rounded-md bg-[var(--bg-card)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]">
                    {tasks.length}
                  </span>
                </div>

                <div className="space-y-3">
                  {tasks.map((task) => (
                    <Link
                      key={task.id}
                      href={`/dashboard/tasks/${task.id}/edit`}
                      className="block rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4 transition-colors hover:border-[var(--accent)]"
                    >
                      <h4 className="font-medium text-white">{task.title}</h4>

                      {task.description && (
                        <p className="mt-2 line-clamp-3 text-sm text-[var(--text-muted)]">
                          {task.description}
                        </p>
                      )}

                      <div className="mt-4 flex items-center justify-between gap-2">
                        <span
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                            priorityStyles[task.priority]
                          }`}
                        >
                          {task.priority.charAt(0) +
                            task.priority.slice(1).toLowerCase()}{" "}
                          priority
                        </span>
                      </div>
                    </Link>
                  ))}

                  {tasks.length === 0 && (
                    <div className="rounded-lg border border-dashed border-[var(--border)] px-4 py-8 text-center">
                      <p className="text-sm text-[var(--text-muted)]">
                        No tasks in this stage.
                      </p>
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </section>
    </div>
  );
}
