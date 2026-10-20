import Link from "next/link";
import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import { redirect } from "next/navigation";
import { createProject, deleteProject } from "./actions";

export default async function ProjectsPage() {
  const session = await auth();

  if (!session?.user?.email) {
    redirect("/login");
  }

  const user = await prisma.user.findUnique({
    where: {
      email: session.user.email,
    },
  });

  if (!user) {
    redirect("/login");
  }

  const projects = await prisma.project.findMany({
    where: {
      userId: user.id,
    },
    include: {
      tasks: {
        select: {
          status: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  const totalTasks = projects.reduce(
    (sum, project) => sum + project.tasks.length,
    0,
  );

  const completedTasks = projects.reduce(
    (sum, project) =>
      sum + project.tasks.filter((task) => task.status === "DONE").length,
    0,
  );

  const overallProgress = totalTasks
    ? Math.round((completedTasks / totalTasks) * 100)
    : 0;

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-3xl font-bold text-white">Projects</h1>
        <p className="mt-2 text-[var(--text-muted)]">
          Organize your work and track project progress.
        </p>
      </header>

      {/* Overview */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Total projects", value: projects.length },
          { label: "Total tasks", value: totalTasks },
          { label: "Overall progress", value: `${overallProgress}%` },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-5"
          >
            <p className="text-sm text-[var(--text-muted)]">{stat.label}</p>
            <p className="mt-3 text-3xl font-semibold text-white">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {/* Create project */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-6">
        <div className="mb-6">
          <h2 className="text-xl font-semibold text-white">Create a project</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Start a new project and organize tasks in one place.
          </p>
        </div>

        <form action={createProject} className="space-y-5">
          <div>
            <label
              htmlFor="name"
              className="mb-2 block text-sm font-medium text-white"
            >
              Project name
            </label>
            <input
              id="name"
              name="name"
              type="text"
              required
              placeholder="e.g. Website redesign"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg-base)] px-4 py-3 text-white placeholder:text-[var(--text-dim)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="description"
              className="mb-2 block text-sm font-medium text-white"
            >
              Description
            </label>
            <textarea
              id="description"
              name="description"
              rows={3}
              placeholder="What is this project about?"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg-base)] px-4 py-3 text-white placeholder:text-[var(--text-dim)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="rounded-lg bg-[var(--accent)] px-5 py-2.5 font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
          >
            Create project
          </button>
        </form>
      </section>

      {/* Project list */}
      <section>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-semibold text-white">Your projects</h2>
          <span className="text-sm text-[var(--text-muted)]">
            {projects.length} {projects.length === 1 ? "project" : "projects"}
          </span>
        </div>

        {projects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border)] p-10 text-center">
            <p className="font-medium text-white">No projects yet</p>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              Create your first project to get started.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((project) => {
              const total = project.tasks.length;
              const completed = project.tasks.filter(
                (task) => task.status === "DONE",
              ).length;

              const progress = total
                ? Math.round((completed / total) * 100)
                : 0;

              return (
                <article
                  key={project.id}
                  className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-6 transition-colors hover:border-[var(--border-hover)]"
                >
                  <div>
                    <Link
                      href={`/dashboard/projects/${project.id}`}
                      className="text-lg font-semibold text-white hover:text-[var(--accent-light)]"
                    >
                      {project.name}
                    </Link>

                    <p className="mt-2 min-h-10 text-sm text-[var(--text-muted)]">
                      {project.description || "No description provided."}
                    </p>

                    <div className="mt-6 flex items-center justify-between text-sm">
                      <span className="text-[var(--text-muted)]">Progress</span>
                      <span className="font-medium text-white">
                        {progress}%
                      </span>
                    </div>

                    <div
                      className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--border)]"
                      role="progressbar"
                      aria-label={`${project.name} progress`}
                      aria-valuenow={progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className="h-full rounded-full bg-[var(--accent)]"
                        style={{ width: `${progress}%` }}
                      />
                    </div>

                    <p className="mt-3 text-xs text-[var(--text-muted)]">
                      {completed} of {total} tasks completed
                    </p>
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-[var(--border)] pt-4">
                    <Link
                      href={`/dashboard/projects/${project.id}`}
                      className="text-sm font-medium text-[var(--accent-light)] hover:text-white"
                    >
                      Open project
                    </Link>

                    <div className="flex items-center gap-4">
                      <Link
                        href={`/dashboard/projects/${project.id}/edit`}
                        className="text-sm text-[var(--text-muted)] hover:text-white"
                      >
                        Edit
                      </Link>

                      <form action={deleteProject.bind(null, project.id)}>
                        <button
                          type="submit"
                          className="text-sm text-red-400 hover:text-red-300"
                        >
                          Delete
                        </button>
                      </form>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
