import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import SubjectCard from "@/components/SubjectCard";

const spanish = { id: "es", name: "Spanish", nativeName: "Español", icon: "🇪🇸", description: "Conversational Spanish" };

describe("SubjectCard", () => {
  it("links to lessons and shows saved progress", () => {
    const { rerender } = render(<SubjectCard language={spanish} completed={0} lessonCount={3} />);
    expect(screen.getByRole("link", { name: /Practice Spanish/ })).toHaveAttribute("href", "/lessons/es");
    expect(screen.getByText("Español")).toBeInTheDocument();
    rerender(<SubjectCard language={spanish} completed={2} lessonCount={3} />);
    expect(screen.getByText("2 of 3 complete")).toBeInTheDocument();
  });
});
