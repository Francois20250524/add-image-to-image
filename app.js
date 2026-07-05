(function (root) {
  "use strict";

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function fitRect(sourceWidth, sourceHeight, targetWidth, targetHeight) {
    const scale = Math.min(targetWidth / sourceWidth, targetHeight / sourceHeight);
    const width = Math.round(sourceWidth * scale);
    const height = Math.round(sourceHeight * scale);
    return {
      width,
      height,
      x: Math.round((targetWidth - width) / 2),
      y: Math.round((targetHeight - height) / 2),
      scale,
    };
  }

  function createOverlayPlacement(base, overlay) {
    const maxWidth = base.width * 0.3;
    const maxHeight = base.height * 0.3;
    const fitted = fitRect(overlay.width, overlay.height, maxWidth, maxHeight);
    return {
      x: Math.round((base.width - fitted.width) / 2),
      y: Math.round((base.height - fitted.height) / 2),
      width: fitted.width,
      height: fitted.height,
      opacity: 1,
    };
  }

  function downloadName(fileName) {
    const clean = String(fileName || "")
      .replace(/\.[^.]+$/, "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return clean ? `${clean}-overlay.png` : "add-image-to-image.png";
  }

  const api = {
    clamp,
    fitRect,
    createOverlayPlacement,
    downloadName,
  };

  function init() {
    const doc = root.document;
    if (!doc) return;

    const canvas = doc.getElementById("editorCanvas");
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    const baseInput = doc.getElementById("baseInput");
    const overlayInput = doc.getElementById("overlayInput");
    const downloadButton = doc.getElementById("downloadButton");
    const resetButton = doc.getElementById("resetButton");
    const centerButton = doc.getElementById("centerButton");
    const sampleButton = doc.getElementById("sampleButton");
    const opacityInput = doc.getElementById("opacityInput");
    const scaleInput = doc.getElementById("scaleInput");
    const statusLine = doc.getElementById("statusLine");
    const dimensionLine = doc.getElementById("dimensionLine");
    const baseName = doc.getElementById("baseName");
    const overlayName = doc.getElementById("overlayName");

    const state = {
      base: null,
      overlay: null,
      overlayBox: null,
      originalOverlay: null,
      baseFileName: "",
      dragging: false,
      dragOffsetX: 0,
      dragOffsetY: 0,
    };

    function setStatus(message) {
      statusLine.textContent = message;
    }

    function setCanvasSize(width, height) {
      canvas.width = Math.max(1, Math.round(width));
      canvas.height = Math.max(1, Math.round(height));
    }

    function drawEmpty() {
      setCanvasSize(1200, 760);
      ctx.fillStyle = "#fffaf1";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#efe3d2";
      for (let x = -70; x < canvas.width; x += 120) {
        ctx.fillRect(x, 0, 48, canvas.height);
      }
      ctx.fillStyle = "#201b16";
      ctx.font = "700 62px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText("Add Image to Image", canvas.width / 2, canvas.height / 2 - 22);
      ctx.fillStyle = "#7d746a";
      ctx.font = "28px Arial, sans-serif";
      ctx.fillText("Upload a base image, then place another image on top.", canvas.width / 2, canvas.height / 2 + 34);
      ctx.strokeStyle = "#201b16";
      ctx.lineWidth = 6;
      ctx.strokeRect(58, 58, canvas.width - 116, canvas.height - 116);
      dimensionLine.textContent = "Waiting for images";
      downloadButton.disabled = true;
    }

    function draw() {
      if (!state.base) {
        drawEmpty();
        return;
      }

      setCanvasSize(state.base.naturalWidth, state.base.naturalHeight);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(state.base, 0, 0, canvas.width, canvas.height);

      if (state.overlay && state.overlayBox) {
        ctx.save();
        ctx.globalAlpha = state.overlayBox.opacity;
        ctx.drawImage(
          state.overlay,
          state.overlayBox.x,
          state.overlayBox.y,
          state.overlayBox.width,
          state.overlayBox.height
        );
        ctx.restore();
        drawOverlayFrame();
      }

      dimensionLine.textContent = `${canvas.width} x ${canvas.height}px`;
      downloadButton.disabled = false;
    }

    function drawOverlayFrame() {
      const box = state.overlayBox;
      ctx.save();
      ctx.strokeStyle = "#e75d3c";
      ctx.lineWidth = Math.max(2, canvas.width / 800);
      ctx.setLineDash([Math.max(10, canvas.width / 100), Math.max(8, canvas.width / 120)]);
      ctx.strokeRect(box.x, box.y, box.width, box.height);
      ctx.restore();
    }

    function readImage(file) {
      return new Promise((resolve, reject) => {
        if (!file || !file.type.startsWith("image/")) {
          reject(new Error("Please choose an image file."));
          return;
        }
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("This image could not be loaded."));
        img.src = URL.createObjectURL(file);
      });
    }

    async function handleBaseUpload(file) {
      try {
        const image = await readImage(file);
        state.base = image;
        state.baseFileName = file.name;
        baseName.textContent = file.name;
        if (state.overlay) placeOverlay();
        setStatus("Base image loaded. Add an overlay image or use the sample.");
        draw();
      } catch (error) {
        setStatus(error.message);
      }
    }

    async function handleOverlayUpload(file) {
      try {
        const image = await readImage(file);
        state.overlay = image;
        state.originalOverlay = { width: image.naturalWidth, height: image.naturalHeight };
        overlayName.textContent = file.name;
        placeOverlay();
        setStatus("Overlay image loaded. Drag it on the canvas to position it.");
        draw();
      } catch (error) {
        setStatus(error.message);
      }
    }

    function placeOverlay() {
      if (!state.base || !state.overlay) return;
      state.overlayBox = createOverlayPlacement(
        { width: state.base.naturalWidth, height: state.base.naturalHeight },
        { width: state.overlay.naturalWidth, height: state.overlay.naturalHeight }
      );
      state.originalOverlay = {
        width: state.overlayBox.width,
        height: state.overlayBox.height,
      };
      opacityInput.value = "100";
      scaleInput.value = "100";
    }

    function updateOverlayScale(percent) {
      if (!state.overlayBox || !state.originalOverlay) return;
      const centerX = state.overlayBox.x + state.overlayBox.width / 2;
      const centerY = state.overlayBox.y + state.overlayBox.height / 2;
      const ratio = percent / 100;
      state.overlayBox.width = Math.max(8, Math.round(state.originalOverlay.width * ratio));
      state.overlayBox.height = Math.max(8, Math.round(state.originalOverlay.height * ratio));
      state.overlayBox.x = Math.round(centerX - state.overlayBox.width / 2);
      state.overlayBox.y = Math.round(centerY - state.overlayBox.height / 2);
      keepOverlayInBounds();
      draw();
    }

    function keepOverlayInBounds() {
      if (!state.overlayBox) return;
      const box = state.overlayBox;
      box.x = clamp(box.x, -box.width + 24, canvas.width - 24);
      box.y = clamp(box.y, -box.height + 24, canvas.height - 24);
    }

    function pointFromEvent(event) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * canvas.width,
        y: ((event.clientY - rect.top) / rect.height) * canvas.height,
      };
    }

    function isInsideOverlay(point) {
      const box = state.overlayBox;
      return (
        box &&
        point.x >= box.x &&
        point.x <= box.x + box.width &&
        point.y >= box.y &&
        point.y <= box.y + box.height
      );
    }

    function centerOverlay() {
      if (!state.overlayBox) return;
      state.overlayBox.x = Math.round((canvas.width - state.overlayBox.width) / 2);
      state.overlayBox.y = Math.round((canvas.height - state.overlayBox.height) / 2);
      draw();
    }

    function download() {
      if (!state.base) {
        setStatus("Upload a base image before downloading.");
        return;
      }
      canvas.toBlob((blob) => {
        if (!blob) {
          setStatus("Could not prepare the PNG. Try a smaller image.");
          return;
        }
        const link = doc.createElement("a");
        const objectUrl = URL.createObjectURL(blob);
        link.download = downloadName(state.baseFileName);
        link.href = objectUrl;
        doc.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1200);
        setStatus("PNG downloaded. You can adjust and download again.");
      }, "image/png");
    }

    function makeSampleImage(type) {
      const sample = doc.createElement("canvas");
      sample.width = type === "base" ? 1400 : 480;
      sample.height = type === "base" ? 900 : 260;
      const sampleCtx = sample.getContext("2d");
      const gradient = sampleCtx.createLinearGradient(0, 0, sample.width, sample.height);
      if (type === "base") {
        gradient.addColorStop(0, "#f7ead8");
        gradient.addColorStop(0.55, "#fffaf1");
        gradient.addColorStop(1, "#cfd9bd");
        sampleCtx.fillStyle = gradient;
        sampleCtx.fillRect(0, 0, sample.width, sample.height);
        sampleCtx.fillStyle = "#201b16";
        sampleCtx.font = "700 96px Georgia, serif";
        sampleCtx.fillText("Studio Base", 90, 175);
        sampleCtx.fillStyle = "rgba(231,93,60,.22)";
        sampleCtx.fillRect(86, 212, 420, 28);
        sampleCtx.fillStyle = "rgba(62,111,143,.18)";
        sampleCtx.beginPath();
        sampleCtx.arc(1050, 250, 170, 0, Math.PI * 2);
        sampleCtx.fill();
        sampleCtx.fillStyle = "#87964d";
        sampleCtx.fillRect(0, 640, sample.width, 260);
        sampleCtx.fillStyle = "rgba(32,27,22,.14)";
        for (let x = 40; x < sample.width; x += 120) {
          sampleCtx.fillRect(x, 640, 42, 260);
        }
      } else {
        gradient.addColorStop(0, "#201b16");
        gradient.addColorStop(1, "#e75d3c");
        sampleCtx.fillStyle = gradient;
        sampleCtx.fillRect(0, 0, sample.width, sample.height);
        sampleCtx.fillStyle = "#fffaf1";
        sampleCtx.font = "700 82px Georgia, serif";
        sampleCtx.textAlign = "center";
        sampleCtx.fillText("MARK", sample.width / 2, 158);
      }
      const image = new Image();
      image.src = sample.toDataURL("image/png");
      return new Promise((resolve) => {
        image.onload = () => resolve(image);
      });
    }

    async function loadSample() {
      state.base = await makeSampleImage("base");
      state.overlay = await makeSampleImage("overlay");
      state.baseFileName = "sample-base.png";
      baseName.textContent = "sample-base.png";
      overlayName.textContent = "sample-logo.png";
      placeOverlay();
      setStatus("Sample loaded. Drag the logo, change opacity, then download.");
      draw();
    }

    baseInput.addEventListener("change", () => handleBaseUpload(baseInput.files[0]));
    overlayInput.addEventListener("change", () => handleOverlayUpload(overlayInput.files[0]));
    downloadButton.addEventListener("click", download);
    sampleButton.addEventListener("click", loadSample);
    centerButton.addEventListener("click", centerOverlay);
    resetButton.addEventListener("click", () => {
      placeOverlay();
      draw();
    });

    opacityInput.addEventListener("input", () => {
      if (!state.overlayBox) return;
      state.overlayBox.opacity = clamp(Number(opacityInput.value) / 100, 0.05, 1);
      draw();
    });

    scaleInput.addEventListener("input", () => {
      updateOverlayScale(Number(scaleInput.value));
    });

    canvas.addEventListener("pointerdown", (event) => {
      if (!state.overlayBox) return;
      const point = pointFromEvent(event);
      if (!isInsideOverlay(point)) return;
      state.dragging = true;
      state.dragOffsetX = point.x - state.overlayBox.x;
      state.dragOffsetY = point.y - state.overlayBox.y;
      canvas.setPointerCapture(event.pointerId);
    });

    canvas.addEventListener("pointermove", (event) => {
      if (!state.dragging || !state.overlayBox) return;
      const point = pointFromEvent(event);
      state.overlayBox.x = Math.round(point.x - state.dragOffsetX);
      state.overlayBox.y = Math.round(point.y - state.dragOffsetY);
      keepOverlayInBounds();
      draw();
    });

    canvas.addEventListener("pointerup", (event) => {
      state.dragging = false;
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }
    });

    canvas.addEventListener("wheel", (event) => {
      if (!state.overlayBox) return;
      event.preventDefault();
      const next = clamp(Number(scaleInput.value) + (event.deltaY > 0 ? -5 : 5), 10, 300);
      scaleInput.value = String(next);
      updateOverlayScale(next);
    }, { passive: false });

    drawEmpty();
  }

  if (typeof root.document !== "undefined") {
    root.addEventListener("DOMContentLoaded", init);
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  root.ImageOverlayApp = api;
})(typeof window !== "undefined" ? window : globalThis);
