import { describe, expect, it } from "vitest";
import { addWorkingHours, dueState, responseDue, workingMs } from "@/domain/response-time";

describe("response-time rule", () => {
  it("is 24 hours on weekdays", () => {
    expect(responseDue("2026-12-08T16:00:00Z")).toBe("2026-12-09T16:00:00.000Z");
  });
  it("skips the weekend: Friday 3 PM is due Monday 3 PM Mountain Time", () => {
    expect(responseDue("2026-12-11T22:00:00Z")).toBe("2026-12-14T22:00:00.000Z");
  });
  it("starts counting on Monday for requests sent at the weekend", () => {
    expect(responseDue("2026-12-12T18:00:00Z")).toBe("2026-12-15T07:00:00.000Z");
  });
  it("counts working time between two instants", () => {
    expect(workingMs("2026-12-11T22:00:00Z", "2026-12-14T22:00:00Z")).toBe(24 * 3600000);
    expect(workingMs("2026-12-14T22:00:00Z", "2026-12-11T22:00:00Z")).toBe(0);
    expect(addWorkingHours("2026-12-08T16:00:00Z", 0)).toBe("2026-12-08T16:00:00.000Z");
  });
  it("shows green, yellow from 6 hours, and red when overdue", () => {
    const due = "2026-12-10T22:10:00.000Z";
    expect(dueState({ due }, "2026-12-10T15:00:00Z")).toEqual({
      light: "green",
      label: "Due in 7h 10m",
    });
    expect(dueState({ due }, "2026-12-10T17:00:00Z")).toEqual({
      light: "yellow",
      label: "Due in 5h 10m",
    });
    expect(dueState({ due }, "2026-12-10T16:10:00Z").light).toBe("yellow");
    expect(dueState({ due }, "2026-12-10T22:55:00Z")).toEqual({
      light: "red",
      label: "Overdue 45m",
    });
  });
  it("stops the countdown after a response or a close", () => {
    const due = "2026-12-10T22:00:00.000Z";
    expect(dueState({ due, responded: "2026-12-10T18:00:00Z" }, due).label).toBe("Responded");
    expect(dueState({ due, responded: "2026-12-11T18:00:00Z" }, due).label).toBe("Responded late");
    expect(dueState({ due, closed: "2026-12-10T18:00:00Z" }, due).label).toBe("Closed");
    expect(dueState({}, due).light).toBe("none");
  });
});
