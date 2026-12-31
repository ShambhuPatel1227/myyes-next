import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DateInput, Picker, SearchInput } from "@/components/myyes/controls";
import {
  addDays,
  addMonths,
  clampDay,
  inLimits,
  maskDay,
  monthDays,
  parseDay,
  typedDay,
} from "@/domain/calendar";

describe("calendar days", () => {
  it("reads and writes MM/DD/YYYY without moving the day", () => {
    for (const day of ["2026-01-01", "2026-03-08", "2026-11-01", "2026-12-31", "2028-02-29"]) {
      expect(parseDay(typedDay(day))).toBe(day);
      expect(addDays(addDays(day, 1), -1)).toBe(day);
    }
    expect(typedDay("2026-12-31")).toBe("12/31/2026");
    expect(parseDay("1/5/2026")).toBe("2026-01-05");
    expect(parseDay("12312026")).toBe("2026-12-31");
    expect(parseDay("2026-12-31")).toBe("2026-12-31");
  });
  it("refuses days that do not exist and unfinished dates", () => {
    for (const text of ["", "02/30/2026", "13/01/2026", "12/31", "12/31/20", "0/1/2026", "abc"])
      expect(parseDay(text)).toBeNull();
    expect(parseDay("12/31/26", true)).toBe("2026-12-31");
  });
  it("adds slashes while typing, and not while deleting", () => {
    let text = "";
    for (const key of "12312026") text = maskDay(text + key, text);
    expect(text).toBe("12/31/2026");
    text = "";
    for (const key of "12/31/2026") text = maskDay(text + key, text);
    expect(text).toBe("12/31/2026");
    expect(maskDay("12", "12/")).toBe("12");
  });
  it("moves by month and stays in the shorter one", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-15");
    expect(addMonths("2026-01-15", -1)).toBe("2025-12-15");
  });
  it("shows six whole weeks and keeps to the limits", () => {
    const days = monthDays("2026-12-31");
    expect(days).toHaveLength(42);
    expect([days[0], days[41]]).toEqual(["2026-11-29", "2027-01-09"]);
    expect(inLimits("2026-12-31", "2026-12-31", "2026-12-31")).toBe(true);
    expect(inLimits("2026-12-30", "2026-12-31")).toBe(false);
    expect(clampDay("2026-01-01", "2026-05-01")).toBe("2026-05-01");
  });
});

function DateForm({ onDay, ...rest }: { onDay: (day: string) => void; min?: string }) {
  const [day, setDay] = useState("2026-12-15");
  return (
    <label>
      Effective date
      <DateInput
        value={day}
        onChange={(next) => {
          setDay(next);
          onDay(next);
        }}
        {...rest}
      />
    </label>
  );
}
describe("DateInput", () => {
  it("gives YYYY-MM-DD for a typed date, and nothing until it is complete", () => {
    const onDay = vi.fn();
    render(<DateForm onDay={onDay} />);
    const box = screen.getByRole<HTMLInputElement>("textbox");
    expect(box.value).toBe("12/15/2026");
    fireEvent.change(box, { target: { value: "12/1" } });
    expect(onDay).toHaveBeenLastCalledWith("");
    expect(box.value).toBe("12/1");
    fireEvent.change(box, { target: { value: "12/18/2026" } });
    expect(onDay).toHaveBeenLastCalledWith("2026-12-18");
  });
  it("says what is wrong and stops the form", () => {
    render(<DateForm onDay={() => undefined} min="2026-12-10" />);
    const box = screen.getByRole<HTMLInputElement>("textbox");
    fireEvent.change(box, { target: { value: "02/30/2026" } });
    fireEvent.blur(box);
    expect(screen.getByText("Enter the date as MM/DD/YYYY.")).toBeTruthy();
    expect(box.checkValidity()).toBe(false);
    fireEvent.change(box, { target: { value: "12/01/2026" } });
    expect(screen.getByText("Choose Dec 10, 2026 or later.")).toBeTruthy();
    fireEvent.change(box, { target: { value: "12/10/2026" } });
    expect(box.checkValidity()).toBe(true);
  });
  it("picks from the calendar and leaves out days before the minimum", () => {
    const onDay = vi.fn();
    render(<DateForm onDay={onDay} min="2026-12-10" />);
    fireEvent.click(screen.getByRole("button", { name: "Open calendar" }));
    const day = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
    expect(day("Wednesday, Dec 9, 2026").disabled).toBe(true);
    fireEvent.keyDown(day("Tuesday, Dec 15, 2026"), { key: "ArrowDown" });
    expect(document.activeElement).toBe(day("Tuesday, Dec 22, 2026"));
    fireEvent.click(day("Tuesday, Dec 22, 2026"));
    expect(onDay).toHaveBeenLastCalledWith("2026-12-22");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

const many = Array.from({ length: 12 }, (_, i) => ({ value: String(i), label: `Client ${i}` }));
describe("Picker", () => {
  it("searches a long list and chooses with the keyboard", () => {
    const onChange = vi.fn();
    render(<Picker label="Client" value="" options={many} onChange={onChange} />);
    fireEvent.click(screen.getByRole("combobox", { name: "Client" }));
    const find = screen.getByRole("combobox", { name: "Search client" });
    fireEvent.change(find, { target: { value: "client 1" } });
    expect(within(screen.getByRole("listbox")).getAllByRole("option")).toHaveLength(3);
    fireEvent.keyDown(find, { key: "ArrowDown" });
    fireEvent.keyDown(find, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("10");
    expect(screen.queryByRole("listbox")).toBeNull();
  });
  it("puts names that match as typed before looser matches", () => {
    const people = ["A", "B", "C", "D", "E", "F", "G", "H", "I"].map((x) => ({
      value: x,
      label: `Person ${x}.`,
      note: "Packer",
    }));
    const onChange = vi.fn();
    render(<Picker label="Associate" value="" options={people} onChange={onChange} />);
    fireEvent.click(screen.getByRole("combobox", { name: "Associate" }));
    const find = screen.getByRole("combobox", { name: "Search associate" });
    fireEvent.change(find, { target: { value: "person e" } });
    fireEvent.keyDown(find, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("E");
  });
  it("has no search for a short list, and does not report the same choice again", () => {
    const onChange = vi.fn();
    render(<Picker label="Site" value="1" options={many.slice(0, 3)} onChange={onChange} />);
    fireEvent.click(screen.getByRole("combobox", { name: "Site" }));
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    fireEvent.click(screen.getByRole("option", { name: "Client 1" }));
    expect(onChange).not.toHaveBeenCalled();
  });
  it("gives its value to a form", () => {
    const { container } = render(
      <form>
        <Picker label="Client" name="clientId" options={many} required />
      </form>,
    );
    const form = container.querySelector("form")!;
    expect(form.checkValidity()).toBe(false);
    fireEvent.click(screen.getByRole("combobox", { name: "Client" }));
    fireEvent.click(screen.getByRole("option", { name: "Client 4" }));
    expect(new FormData(form).get("clientId")).toBe("4");
    expect(form.checkValidity()).toBe(true);
  });
});

it("SearchInput clears its text and keeps the focus", () => {
  const onChange = vi.fn();
  render(<SearchInput label="Search staff" value="ann" onChange={onChange} />);
  fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
  expect(onChange).toHaveBeenCalledWith("");
  expect(document.activeElement).toBe(screen.getByRole("searchbox", { name: "Search staff" }));
});
