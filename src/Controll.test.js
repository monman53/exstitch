import { render, screen } from "@testing-library/react";
import { Controll } from "./Controll";

test("design size follows the painted cells, including color zero", () => {
  const data = Array.from({ length: 36 }, () => ({ colorKey: null }));
  const view = () => <Controll cellN="6" cellNHandler={() => {}} data={data} />;
  const { rerender } = render(view());
  screen.getByText("Design size (cells): 0 × 0");

  data[1 * 6 + 4].colorKey = 0;
  rerender(view());
  screen.getByText("Design size (cells): 1 × 1");

  data[3 * 6 + 1].colorKey = 2;
  rerender(view());
  screen.getByText("Design size (cells): 4 × 3");

  data[1 * 6 + 4].colorKey = null;
  rerender(view());
  screen.getByText("Design size (cells): 1 × 1");
});
