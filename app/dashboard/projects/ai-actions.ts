
"use server";

import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import { ApiError, GoogleGenAI, ThinkingLevel } from "@google/genai";
import { revalidatePath } from "next/cache";

export type SuggestedTask = {
  title: string;
  description: string;
  priority: "LOW" | "MEDIUM" | "HIGH";
};

export type GenerateTasksFailure =
  | "LIMIT_REACHED"
  | "UNAVAILABLE"
  | "TIMEOUT"
  | "INVALID_RESPONSE"
  | "FAILED";

export type GenerateTasksResult =
  | { ok: true; tasks: SuggestedTask[] }
  | { ok: false; reason: GenerateTasksFailure };

const DAILY_LIMIT = 5;
const WINDOW_MS = 24 * 60 * 60 * 1000;

// Total time budget for one generation, including retries and backoff.
// Matches the maxDuration of the projects page so the request is not cut off
// by the Vercel function limit.
const GENERATION_DEADLINE_MS = 60_000;
const GEMINI_MAX_ATTEMPTS = 2;
const RETRY_BASE_DELAY_MS = 2_000;

function classifyGeminiError(error: unknown): GenerateTasksFailure {
  if (error instanceof ApiError) {
    if (error.status === 504) return "TIMEOUT";
    if (error.status === 429 || error.status === 503) return "UNAVAILABLE";
    return "FAILED";
  }

  if (
    error instanceof Error &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  ) {
    return "TIMEOUT";
  }

  return "FAILED";
}

export async function generateProjectTasks(
  projectId: string,
): Promise<GenerateTasksResult> {
  // The budget starts with the request, so database work and retries together stay within it.
  const deadline = Date.now() + GENERATION_DEADLINE_MS;
  const session = await auth();

  if (!session?.user?.email) {
    throw new Error("Unauthorized");
  }

  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      user: {
        email: session.user.email,
      },
    },
  });

  if (!project) {
    throw new Error("Project not found");
  }

  if (!process.env.GEMINI_API_KEY) {
    throw new Error("Gemini API key is missing");
  }

  const now = new Date();
  const expiredBefore = new Date(now.getTime() - WINDOW_MS);

  // Reserve one generation before calling Gemini. A single UPDATE checks the
  // window and the counter together, so parallel requests cannot exceed the
  // limit and no interactive transaction holds a pooled connection.
  await prisma.aiGenerationLimit.createMany({
    data: {
      userId: project.userId,
      count: 0,
      windowStart: now,
    },
    skipDuplicates: true,
  });

  const reservedRows = await prisma.$queryRaw<{ count: number }[]>`
    UPDATE "AiGenerationLimit"
    SET
      "count" = CASE WHEN "windowStart" <= ${expiredBefore} THEN 1 ELSE "count" + 1 END,
      "windowStart" = CASE WHEN "windowStart" <= ${expiredBefore} THEN ${now} ELSE "windowStart" END
    WHERE "userId" = ${project.userId}
      AND ("windowStart" <= ${expiredBefore} OR "count" < ${DAILY_LIMIT})
    RETURNING "count"
  `;

  if (reservedRows.length !== 1) {
    return { ok: false, reason: "LIMIT_REACHED" };
  }

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      // Retries are handled below so that the total time stays within the deadline.
      retryOptions: { attempts: 1 },
    },
  });

  let text: string | undefined;
  let failure: GenerateTasksFailure | undefined;

  for (let attempt = 1; attempt <= GEMINI_MAX_ATTEMPTS; attempt++) {
    const remaining = deadline - Date.now();

    if (remaining <= 0) {
      failure = "TIMEOUT";
      break;
    }

    try {
      const response = await ai.models.generateContent({
        // Measured: 1–1.5 s per request, compared with 36–58 s for gemini-3.8-flash.
        model: "gemini-3.5-flash-lite",
        contents: `
Generate exactly 5 practical tasks for this project.

Project name: ${project.name}
Project description: ${project.description || "No description provided"}

Return task titles, short descriptions and priorities.
Use only LOW, MEDIUM or HIGH for priority.
`,
        config: {
          responseMimeType: "application/json",
          // Gemini 3 models use thinkingLevel; thinkingBudget is the Gemini 2.5 setting.
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
          // Each attempt may only use the time left in the overall deadline.
          abortSignal: AbortSignal.timeout(remaining),
          responseSchema: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                title: { type: "STRING" },
                description: { type: "STRING" },
                priority: {
                  type: "STRING",
                  enum: ["LOW", "MEDIUM", "HIGH"],
                },
              },
              required: ["title", "description", "priority"],
            },
          },
        },
      });

      text = response.text;
      failure = undefined;
      break;
    } catch (error) {
      failure = classifyGeminiError(error);

      // Only temporary overload errors are retried, with exponential backoff.
      if (failure !== "UNAVAILABLE" || attempt === GEMINI_MAX_ATTEMPTS) {
        break;
      }

      const backoff = RETRY_BASE_DELAY_MS * 2 ** (attempt - 1);

      if (deadline - Date.now() <= backoff) {
        break;
      }

      await new Promise((resolve) => setTimeout(resolve, backoff));
    }
  }

  if (failure) {
    return { ok: false, reason: failure };
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(text || "[]");
  } catch {
    return { ok: false, reason: "INVALID_RESPONSE" };
  }

  if (!Array.isArray(parsed)) {
    return { ok: false, reason: "INVALID_RESPONSE" };
  }

  const validTasks = parsed.filter(
    (task): task is SuggestedTask =>
      typeof task === "object" &&
      task !== null &&
      typeof task.title === "string" &&
      typeof task.description === "string" &&
      ["LOW", "MEDIUM", "HIGH"].includes(task.priority),
  );

  if (validTasks.length !== 5) {
    return { ok: false, reason: "INVALID_RESPONSE" };
  }

  return { ok: true, tasks: validTasks };
}

export async function saveGeneratedTasks(
  projectId: string,
  tasks: SuggestedTask[],
) {
  const session = await auth();

  if (!session?.user?.email) {
    throw new Error("Unauthorized");
  }

  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      user: {
        email: session.user.email,
      },
    },
    select: {
      id: true,
      userId: true,
    },
  });

  if (!project) {
    throw new Error("Project not found");
  }

  if (!Array.isArray(tasks) || tasks.length < 1 || tasks.length > 5) {
    throw new Error("Invalid task selection");
  }

  const validatedTasks = tasks.map((task) => {
    if (
      !task ||
      typeof task.title !== "string" ||
      typeof task.description !== "string" ||
      !["LOW", "MEDIUM", "HIGH"].includes(task.priority)
    ) {
      throw new Error("Invalid task data");
    }

    const title = task.title.trim();
    const description = task.description.trim();

    if (!title || title.length > 200 || description.length > 2000) {
      throw new Error("Invalid task data");
    }

    return {
      title,
      description,
      priority: task.priority,
      status: "TODO" as const,
      projectId: project.id,
      userId: project.userId,
    };
  });

  await prisma.task.createMany({
    data: validatedTasks,
  });

  revalidatePath(`/dashboard/projects/${project.id}`);
  revalidatePath("/dashboard/projects");
  revalidatePath("/dashboard/tasks");
  revalidatePath("/dashboard");
}
