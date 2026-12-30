import React, { useRef, useEffect } from "react";

const prepareCanvas = (canvas, size) => {
  if (!canvas) {
    return null;
  }
  if (canvas.width !== size || canvas.height !== size) {
    canvas.width = size;
    canvas.height = size;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return null;
  }
  ctx.clearRect(0, 0, size, size);
  return ctx;
};

const drawBackgroundImage = (ctx, size, image, imageVisible, imageOpacity) => {
  ctx.globalAlpha = imageOpacity;
  if (imageVisible && image) {
    ctx.drawImage(image, 0, 0, size, size);
  }
};

const drawCells = (ctx, cellN, cellSize, palettes, paletteKey, data) => {
  const palette = palettes.find((x) => x.key === paletteKey);
  if (!palette) {
    return;
  }
  const colorHexByKey = new Map(
    palette.colors.map((color) => [color.key, color.hex])
  );

  ctx.globalAlpha = 1.0;
  for (let i = 0; i < cellN; i++) {
    for (let j = 0; j < cellN; j++) {
      const cell = data[i * cellN + j];
      if (!cell || cell.colorKey === null) {
        continue;
      }
      const hex = colorHexByKey.get(cell.colorKey);
      if (!hex) {
        continue;
      }
      ctx.fillStyle = hex;
      ctx.fillRect(j * cellSize, i * cellSize, cellSize, cellSize);
    }
  }
};

const drawGrid = (ctx, cellN, cellSize, size) => {
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 1;
  for (let i = 0; i < cellN; i++) {
    if (i % 10 === 0) {
      // Major grid
      ctx.globalAlpha = 0.8;
    } else if (i % 5 === 0) {
      // Middle grid
      ctx.globalAlpha = 0.4;
    } else {
      // Minor grid
      ctx.globalAlpha = 0.2;
    }

    const pos = i * cellSize + 0.5;

    // Horizontal line
    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();

    // Vertical line
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.stroke();
  }
};

const drawHighlight = (ctx, cellSize, mouseI, mouseJ) => {
  ctx.globalAlpha = 0.8;
  ctx.strokeStyle = "#f00";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.rect(mouseJ * cellSize, mouseI * cellSize, cellSize, cellSize);
  ctx.stroke();
};

export const Canvas = ({
  cellN,
  cellSize,
  gridEnabled,
  mouseI,
  mouseJ,
  mouseHandlerCreator,
  palettes,
  paletteKey,
  data,
  image,
  imageVisible,
  imageOpacity,
}) => {
  const imageCanvasRef = useRef(null);
  const cellsCanvasRef = useRef(null);
  const gridCanvasRef = useRef(null);
  const highlightCanvasRef = useRef(null);

  const size = Math.max(0, Number(cellN) * Number(cellSize) || 0);

  // Background image layer
  useEffect(() => {
    const ctx = prepareCanvas(imageCanvasRef.current, size);
    if (!ctx) {
      return;
    }
    drawBackgroundImage(ctx, size, image, imageVisible, imageOpacity);
  }, [size, image, imageVisible, imageOpacity]);

  // Cells layer
  useEffect(() => {
    const ctx = prepareCanvas(cellsCanvasRef.current, size);
    if (!ctx) {
      return;
    }
    drawCells(ctx, cellN, cellSize, palettes, paletteKey, data);
  }, [size, cellN, cellSize, palettes, paletteKey, data]);

  // Grid layer
  useEffect(() => {
    const ctx = prepareCanvas(gridCanvasRef.current, size);
    if (!ctx || !gridEnabled) {
      return;
    }
    drawGrid(ctx, cellN, cellSize, size);
  }, [size, cellN, cellSize, gridEnabled]);

  // Highlight layer
  useEffect(() => {
    const ctx = prepareCanvas(highlightCanvasRef.current, size);
    if (!ctx) {
      return;
    }
    drawHighlight(ctx, cellSize, mouseI, mouseJ);
  }, [size, cellSize, mouseI, mouseJ]);

  const layerStyle = { position: "absolute", left: 0, top: 0 };

  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <canvas
        ref={imageCanvasRef}
        data-layer="image"
        style={{ ...layerStyle, pointerEvents: "none" }}
      />
      <canvas
        ref={cellsCanvasRef}
        data-layer="cells"
        style={{ ...layerStyle, pointerEvents: "none" }}
      />
      <canvas
        ref={gridCanvasRef}
        data-layer="grid"
        style={{ ...layerStyle, pointerEvents: "none" }}
      />
      <canvas
        ref={highlightCanvasRef}
        data-layer="highlight"
        style={layerStyle}
        onMouseMove={mouseHandlerCreator(highlightCanvasRef)}
        onMouseDown={mouseHandlerCreator(highlightCanvasRef)}
      />
    </div>
  );
};
