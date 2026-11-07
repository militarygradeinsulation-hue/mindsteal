// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
vi.mock("@tanstack/react-router", () => ({ Link: ({children}: {children: unknown}) => createElement("a", null, children as string) }));
import { HomepageBrain } from "../src/components/mp/homepage-brain";
afterEach(cleanup);
it("public brain does not contain invented citations or private profile data", () => {
  vi.spyOn(HTMLCanvasElement.prototype,"getContext").mockReturnValue(null);
  render(createElement(HomepageBrain));
  expect(screen.queryByText(/Evidence confidence/)).toBeNull();
  const navigation=screen.getByLabelText("Brain lens navigation");
  expect(navigation.querySelectorAll("button")).toHaveLength(11);
  const communication=screen.getByRole("button",{name:"Communication",exact:true});
  fireEvent.click(communication);
  expect(communication.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("button",{name:"Resume brain rotation"})).toBeTruthy();
  fireEvent.click(screen.getByRole("button",{name:"Resume brain rotation"}));
  expect(screen.getByRole("button",{name:"Pause brain rotation"})).toBeTruthy();
});