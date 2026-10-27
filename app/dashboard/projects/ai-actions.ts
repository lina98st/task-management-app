
"use server";

import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import { GoogleGenAI } from "@google/genai";
import { revalidatePath } from "next/cache";

export type SuggestedTask = {
  title: string;
  description: string;
  priority: "LOW" | "MEDIUM" | "HIGH";
};

export async function generateProjectTasks(
  projectId: string,
): Promise<SuggestedTask[]> {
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

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
  });

  const response = await ai.models.generateContent({
    model: "gemini-3.8-flash",
    contents: `
Generate exactly 5 practical tasks for this project.

Project name: ${project.name}
Project description: ${project.description || "No description provided"}

Return task titles, short descriptions and priorities.
Use only LOW, MEDIUM or HIGH for priority.
`,
    config: {
      responseMimeType: "application/json",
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

  const parsed: unknown = JSON.parse(response.text || "[]");

  if (!Array.isArray(parsed)) {
    throw new Error("Invalid AI response");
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
    throw new Error("AI did not generate 5 valid tasks");
  }

  return validTasks;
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
