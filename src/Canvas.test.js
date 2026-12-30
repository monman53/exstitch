import React from "react";
import "@testing-library/jest-dom";
import { render, fireEvent } from "@testing-library/react";
import { Canvas } from "./Canvas";
import { Root } from "./index";

function createCanvasContextSpyMap() {
  const contexts = new WeakMap();
  const spyOnGetContext = jest
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockImplementation(function () {
      if (!contexts.has(this)) {
        contexts.set(this, {
          globalAlpha: 1,
          fillStyle: "",
          strokeStyle: "",
          lineWidth: 1,
          clearRect: jest.fn(),
          drawImage: jest.fn(),
          fillRect: jest.fn(),
          beginPath: jest.fn(),
          moveTo: jest.fn(),
          lineTo: jest.fn(),
          rect: jest.fn(),
          stroke: jest.fn(),
        });
      }
      return contexts.get(this);
    });

  return {
    getContextFor: (canvas) => contexts.get(canvas),
    restore: () => spyOnGetContext.mockRestore(),
  };
}

function createProps(overrides = {}) {
  const cellN = overrides.cellN ?? 4;
  const data =
    overrides.data ??
    Array.from({ length: cellN * cellN }, (_, idx) => ({
      colorKey: idx === 0 ? 0 : null,
    }));

  return {
    cellN,
    cellSize: 10,
    gridEnabled: true,
    mouseI: 0,
    mouseJ: 0,
    mouseHandlerCreator: () => jest.fn(),
    palettes: [{ key: 0, colors: [{ key: 0, hex: "#ff0000" }] }],
    paletteKey: 0,
    data,
    image: { mockImage: true },
    imageVisible: true,
    imageOpacity: 0.5,
    ...overrides,
  };
}

describe("Canvas performance and layer separation (issue #24)", () => {
  let spyManager;

  beforeEach(() => {
    spyManager = createCanvasContextSpyMap();
  });

  afterEach(() => {
    spyManager.restore();
  });

  test("draws grid on a separate canvas layer", () => {
    const { container } = render(<Canvas {...createProps()} />);
    const canvases = container.querySelectorAll("canvas");
    expect(canvases.length).toBeGreaterThanOrEqual(4);

    const gridCanvas = container.querySelector('canvas[data-layer="grid"]');
    const cellsCanvas = container.querySelector('canvas[data-layer="cells"]');
    const imageCanvas = container.querySelector('canvas[data-layer="image"]');
    const highlightCanvas = container.querySelector(
      'canvas[data-layer="highlight"]'
    );

    expect(gridCanvas).toBeInTheDocument();
    expect(cellsCanvas).toBeInTheDocument();
    expect(imageCanvas).toBeInTheDocument();
    expect(highlightCanvas).toBeInTheDocument();

    const gridCtx = spyManager.getContextFor(gridCanvas);
    const cellsCtx = spyManager.getContextFor(cellsCanvas);
    const imageCtx = spyManager.getContextFor(imageCanvas);
    const highlightCtx = spyManager.getContextFor(highlightCanvas);

    expect(gridCtx.stroke).toHaveBeenCalled();
    expect(gridCtx.fillRect).not.toHaveBeenCalled();
    expect(gridCtx.drawImage).not.toHaveBeenCalled();

    expect(cellsCtx.fillRect).toHaveBeenCalledTimes(1);
    expect(cellsCtx.stroke).not.toHaveBeenCalled();

    expect(imageCtx.drawImage).toHaveBeenCalledTimes(1);
    expect(highlightCtx.rect).toHaveBeenCalledTimes(1);
  });

  test("only redraws affected layers when props change", () => {
    const initialProps = createProps();
    const { container, rerender } = render(<Canvas {...initialProps} />);

    const gridCtx = spyManager.getContextFor(
      container.querySelector('canvas[data-layer="grid"]')
    );
    const cellsCtx = spyManager.getContextFor(
      container.querySelector('canvas[data-layer="cells"]')
    );
    const imageCtx = spyManager.getContextFor(
      container.querySelector('canvas[data-layer="image"]')
    );
    const highlightCtx = spyManager.getContextFor(
      container.querySelector('canvas[data-layer="highlight"]')
    );

    const resetAll = () => {
      [gridCtx, cellsCtx, imageCtx, highlightCtx].forEach((ctx) => {
        ctx.clearRect.mockClear();
        ctx.drawImage.mockClear();
        ctx.fillRect.mockClear();
        ctx.stroke.mockClear();
      });
    };

    // 1. Moving mouse should ONLY redraw highlight layer
    resetAll();
    rerender(<Canvas {...initialProps} mouseI={2} mouseJ={3} />);
    expect(highlightCtx.stroke).toHaveBeenCalledTimes(1);
    expect(gridCtx.stroke).not.toHaveBeenCalled();
    expect(gridCtx.clearRect).not.toHaveBeenCalled();
    expect(cellsCtx.fillRect).not.toHaveBeenCalled();
    expect(cellsCtx.clearRect).not.toHaveBeenCalled();
    expect(imageCtx.drawImage).not.toHaveBeenCalled();
    expect(imageCtx.clearRect).not.toHaveBeenCalled();

    // 2. Toggling grid should ONLY redraw grid layer
    resetAll();
    rerender(
      <Canvas {...initialProps} mouseI={2} mouseJ={3} gridEnabled={false} />
    );
    expect(gridCtx.clearRect).toHaveBeenCalledTimes(1);
    expect(gridCtx.stroke).not.toHaveBeenCalled();
    expect(cellsCtx.fillRect).not.toHaveBeenCalled();
    expect(cellsCtx.clearRect).not.toHaveBeenCalled();
    expect(imageCtx.drawImage).not.toHaveBeenCalled();
    expect(highlightCtx.stroke).not.toHaveBeenCalled();

    // 3. Updating cell data should ONLY redraw cells layer
    resetAll();
    const updatedData = initialProps.data.slice();
    updatedData[1] = { colorKey: 0 };
    rerender(
      <Canvas
        {...initialProps}
        mouseI={2}
        mouseJ={3}
        gridEnabled={false}
        data={updatedData}
      />
    );
    expect(cellsCtx.fillRect).toHaveBeenCalledTimes(2);
    expect(gridCtx.clearRect).not.toHaveBeenCalled();
    expect(imageCtx.drawImage).not.toHaveBeenCalled();
    expect(highlightCtx.stroke).not.toHaveBeenCalled();

    // 4. Changing image opacity should ONLY redraw image layer
    resetAll();
    rerender(
      <Canvas
        {...initialProps}
        mouseI={2}
        mouseJ={3}
        gridEnabled={false}
        data={updatedData}
        imageOpacity={0.9}
      />
    );
    expect(imageCtx.drawImage).toHaveBeenCalledTimes(1);
    expect(cellsCtx.fillRect).not.toHaveBeenCalled();
    expect(gridCtx.clearRect).not.toHaveBeenCalled();
    expect(highlightCtx.stroke).not.toHaveBeenCalled();
  });

  test("forwards mouse events from the top canvas layer", () => {
    const mouseHandler = jest.fn();
    const props = createProps({
      mouseHandlerCreator: () => mouseHandler,
    });
    const { container } = render(<Canvas {...props} />);
    const highlightCanvas = container.querySelector(
      'canvas[data-layer="highlight"]'
    );

    fireEvent.mouseMove(highlightCanvas, { clientX: 15, clientY: 25 });
    fireEvent.mouseDown(highlightCanvas, {
      clientX: 15,
      clientY: 25,
      buttons: 1,
    });
    expect(mouseHandler).toHaveBeenCalledTimes(2);
  });

  test("Root integrates selective layer redraws across brush, eraser, hover, and palette edits", () => {
    const { container, getByText, getByLabelText } = render(<Root />);
    const gridCanvas = container.querySelector('canvas[data-layer="grid"]');
    const cellsCanvas = container.querySelector('canvas[data-layer="cells"]');
    const imageCanvas = container.querySelector('canvas[data-layer="image"]');
    const highlightCanvas = container.querySelector(
      'canvas[data-layer="highlight"]'
    );

    jest.spyOn(highlightCanvas, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 640,
      height: 640,
      right: 640,
      bottom: 640,
    });

    const gridCtx = spyManager.getContextFor(gridCanvas);
    const cellsCtx = spyManager.getContextFor(cellsCanvas);
    const imageCtx = spyManager.getContextFor(imageCanvas);
    const highlightCtx = spyManager.getContextFor(highlightCanvas);

    const resetAll = () => {
      [gridCtx, cellsCtx, imageCtx, highlightCtx].forEach((ctx) => {
        ctx.clearRect.mockClear();
        ctx.drawImage.mockClear();
        ctx.fillRect.mockClear();
        ctx.stroke.mockClear();
      });
    };

    // Hovering without button pressed redraws ONLY highlight layer
    resetAll();
    fireEvent.mouseMove(highlightCanvas, { clientX: 25, clientY: 35 });
    expect(highlightCtx.stroke).toHaveBeenCalledTimes(1);
    expect(gridCtx.stroke).not.toHaveBeenCalled();
    expect(cellsCtx.fillRect).not.toHaveBeenCalled();
    expect(cellsCtx.clearRect).not.toHaveBeenCalled();
    expect(imageCtx.clearRect).not.toHaveBeenCalled();

    // Painting cell (3, 2) redraws ONLY cells layer
    resetAll();
    fireEvent.mouseDown(highlightCanvas, {
      clientX: 25,
      clientY: 35,
      buttons: 1,
    });
    expect(cellsCtx.fillRect).toHaveBeenCalledTimes(1);
    expect(cellsCtx.fillRect).toHaveBeenCalledWith(20, 30, 10, 10);
    expect(gridCtx.stroke).not.toHaveBeenCalled();
    expect(highlightCtx.stroke).not.toHaveBeenCalled();

    // Changing palette color hex redraws ONLY cells layer with new hex
    resetAll();
    const colorTextInputs = container.querySelectorAll('input[type="text"]');
    fireEvent.change(colorTextInputs[0], { target: { value: "#123456" } });
    expect(cellsCtx.fillRect).toHaveBeenCalledTimes(1);
    expect(cellsCtx.fillStyle).toBe("#123456");
    expect(gridCtx.stroke).not.toHaveBeenCalled();
    expect(highlightCtx.stroke).not.toHaveBeenCalled();

    // Switching to Eraser and clicking an empty cell does NOT redraw cells layer
    fireEvent.click(getByText("Eraser"));
    resetAll();
    fireEvent.mouseDown(highlightCanvas, {
      clientX: 5,
      clientY: 5,
      buttons: 1,
    });
    expect(highlightCtx.stroke).toHaveBeenCalledTimes(1);
    expect(cellsCtx.fillRect).not.toHaveBeenCalled();
    expect(cellsCtx.clearRect).not.toHaveBeenCalled();

    // Erasing the filled cell (3, 2) clears and redraws ONLY cells layer (and highlight on move)
    resetAll();
    fireEvent.mouseDown(highlightCanvas, {
      clientX: 25,
      clientY: 35,
      buttons: 1,
    });
    expect(cellsCtx.clearRect).toHaveBeenCalledTimes(1);
    expect(cellsCtx.fillRect).not.toHaveBeenCalled();
    expect(gridCtx.stroke).not.toHaveBeenCalled();

    // Toggling grid checkbox redraws ONLY grid layer
    resetAll();
    fireEvent.click(getByLabelText("Grid visible:"));
    expect(gridCtx.clearRect).toHaveBeenCalledTimes(1);
    expect(gridCtx.stroke).not.toHaveBeenCalled();
    expect(cellsCtx.clearRect).not.toHaveBeenCalled();
    expect(highlightCtx.stroke).not.toHaveBeenCalled();
  });
});
