import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import AITaskGenerator from "./AITaskGenerator";
import { generateProjectTasks } from "./ai-actions";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: jest.fn() }),
}));

jest.mock("./ai-actions", () => ({
  generateProjectTasks: jest.fn(),
  saveGeneratedTasks: jest.fn(),
}));

const mockGenerate = generateProjectTasks as jest.Mock;

const tasks = Array.from({ length: 5 }, (_, i) => ({
  title: `Task ${i + 1}`,
  description: "Description",
  priority: "MEDIUM" as const,
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("AITaskGenerator loading state", () => {
  beforeEach(() => {
    mockGenerate.mockReset();
  });

  it("shows spinner, new text and disables the button while pending", async () => {
    const pending = deferred<{ ok: true; tasks: typeof tasks }>();
    mockGenerate.mockReturnValue(pending.promise);

    render(<AITaskGenerator projectId="p1" />);
    const button = screen.getByRole("button", { name: "Generate tasks" });
    fireEvent.click(button);

    const busy = await screen.findByRole("button", { name: "Generating tasks..." });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute("aria-busy", "true");
    expect(busy.querySelector("svg")).toHaveClass("animate-spin");
    expect(busy.querySelector("svg")).toHaveAttribute("aria-hidden", "true");

    fireEvent.click(busy);
    expect(mockGenerate).toHaveBeenCalledTimes(1);

    pending.resolve({ ok: true, tasks });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Generate tasks" })).toBeEnabled(),
    );
  });

  it("restores the original state after success", async () => {
    mockGenerate.mockResolvedValue({ ok: true, tasks });
    render(<AITaskGenerator projectId="p1" />);

    fireEvent.click(screen.getByRole("button", { name: "Generate tasks" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Generate tasks" })).toBeEnabled(),
    );
    expect(screen.getByRole("button", { name: "Generate tasks" }).querySelector("svg")).toBeNull();
    expect(screen.getByText("Task 1")).toBeInTheDocument();
  });

  it("restores the original state after a failure and shows the message", async () => {
    mockGenerate.mockResolvedValue({ ok: false, reason: "UNAVAILABLE" });
    render(<AITaskGenerator projectId="p1" />);

    fireEvent.click(screen.getByRole("button", { name: "Generate tasks" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The AI service is busy right now.",
    );
    const button = screen.getByRole("button", { name: "Generate tasks" });
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute("aria-busy", "true");
  });

  it("restores the original state when the request throws", async () => {
    mockGenerate.mockRejectedValue(new Error("network"));
    render(<AITaskGenerator projectId="p1" />);

    fireEvent.click(screen.getByRole("button", { name: "Generate tasks" }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Generate tasks" })).toBeEnabled();
  });
});
