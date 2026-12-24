import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Tour } from "@/components/myyes/extras";
import { clientFromProfile, staffFromProfile } from "@/domain/roles";
import { tourKey, useTourStatus } from "@/lib/tour-status";

/** The tour as the shell opens it. */
function Page({ userId }: { userId: number | undefined }) {
  const [replay, setReplay] = useState(false);
  const tour = useTourStatus(userId);
  return (
    <>
      <button onClick={() => setReplay(true)}>Replay tour</button>
      <Tour
        admin={false}
        open={replay || !tour.done}
        onClose={() => {
          setReplay(false);
          tour.finish();
        }}
      />
    </>
  );
}
const isOpen = () => screen.queryByRole("dialog") !== null;
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name, hidden: true }));
const saved = (id: number) => localStorage.getItem(tourKey(id));

/** Node's own empty `localStorage` hides jsdom's, so the tests bring a small one. */
const storage = (blocked = false) => {
  const items = new Map<string, string>();
  const run = <T,>(work: () => T) => {
    if (blocked) throw new Error("blocked");
    return work();
  };
  return {
    getItem: (key: string) => run(() => items.get(key) ?? null),
    setItem: (key: string, value: string) => run(() => void items.set(key, value)),
  };
};

beforeEach(() => void vi.stubGlobal("localStorage", storage()));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the product tour", () => {
  it.each([
    ["Skip tour", () => press("Skip tour")],
    ["the X", () => press("Close")],
    [
      "Done",
      () => {
        for (let i = 0; i < 3; i++) press("Next");
        expect(saved(1)).toBeNull();
        press("Done");
      },
    ],
  ])("opens once and is saved at once by %s", (_name, finish) => {
    render(<Page userId={1} />);
    expect(isOpen()).toBe(true);
    finish();
    expect(localStorage.getItem("product_tour_completed_1")).toBe("true");
    expect(isOpen()).toBe(false);
    cleanup(); // a refresh, or signing out and in
    render(<Page userId={1} />);
    expect(isOpen()).toBe(false);
  });
  it("comes back when it was left open without an answer", () => {
    render(<Page userId={1} />);
    cleanup();
    render(<Page userId={1} />);
    expect(isOpen()).toBe(true);
  });
  it("keeps each user's status apart, also in one tab", () => {
    const { rerender } = render(<Page userId={1} />);
    press("Skip tour");
    rerender(<Page userId={2} />);
    expect(isOpen()).toBe(true);
    expect(saved(2)).toBeNull();
    rerender(<Page userId={1} />);
    expect(isOpen()).toBe(false);
  });
  it("replays on request and stays done", () => {
    localStorage.setItem(tourKey(1), "true");
    render(<Page userId={1} />);
    press("Replay tour");
    expect(isOpen()).toBe(true);
    press("Skip tour");
    expect(isOpen()).toBe(false);
    expect(saved(1)).toBe("true");
  });
  it("closes when another tab finishes it", () => {
    render(<Page userId={1} />);
    localStorage.setItem(tourKey(1), "true");
    fireEvent(window, new StorageEvent("storage", { key: tourKey(1) }));
    expect(isOpen()).toBe(false);
  });
  it("does not open before the user or the saved status is known", () => {
    render(<Page userId={undefined} />);
    expect(isOpen()).toBe(false);
    const Status = () => <>{String(useTourStatus(1).done)}</>;
    expect(renderToString(<Status />)).toBe("true");
  });
  it("still closes when the browser blocks storage", () => {
    vi.stubGlobal("localStorage", storage(true));
    render(<Page userId={99} />);
    expect(isOpen()).toBe(true);
    press("Skip tour");
    expect(isOpen()).toBe(false);
  });
  it("knows the user by the platform's id", () => {
    const profile = {
      id: 42,
      email: "a@yes.example",
      firstName: "Ada",
      lastName: "Demo",
      role: { id: 1, code: "x", name: "X" },
      permissions: [],
      modules: [],
      scope: { allSites: true },
    };
    expect(staffFromProfile(profile).id).toBe(42);
    expect(
      clientFromProfile(profile as unknown as Parameters<typeof clientFromProfile>[0]).id,
    ).toBe(42);
  });
});
