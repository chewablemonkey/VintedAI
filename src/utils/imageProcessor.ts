/**
 * Advanced Image Processing Utility
 * Implements Canvas-based lighting, drop shadows, and background isolation.
 */

export interface StudioSettings {
  backgroundColor: string;
  enhanceLighting: boolean;
  addShadows: boolean;
  removeBackground: boolean;
  photoroomApiKey?: string;
}

// ─── Photoroom API ───────────────────────────────────────────────────────────

async function removeBackgroundPhotoroom(
  subjectCanvas: HTMLCanvasElement,
  apiKey: string
): Promise<boolean> {
  console.log('[Studio Tools] Calling Photoroom API for perfect extraction...');
  const blob = await new Promise<Blob>((res, rej) =>
    subjectCanvas.toBlob(b => {
      if (b) res(b);
      else rej(new Error('Canvas toBlob failed (returned null)'));
    }, 'image/jpeg', 0.8)
  );

  const formData = new FormData();
  formData.append('image_file', blob, 'image.jpg');

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout

  const response = await fetch('/api/photoroom/v1/segment', {
    method: 'POST',
    headers: { 'x-api-key': apiKey },
    body: formData,
    signal: controller.signal
  });

  clearTimeout(timeoutId);

  if (!response.ok) {
    const errorText = await response.text().catch(() => 'No error text');
    throw new Error(`Photoroom API Error: ${response.status} ${response.statusText} - ${errorText}`);
  }

  const resultBlob = await response.blob();
  const resultUrl = URL.createObjectURL(resultBlob);

  const extractedImg = new Image();
  await new Promise<void>((res, rej) => {
    extractedImg.onload = () => res();
    extractedImg.onerror = () => rej(new Error('Failed to load Photoroom result image'));
    extractedImg.src = resultUrl;
  });

  const subjectCtx = subjectCanvas.getContext('2d', { willReadFrequently: true })!;
  subjectCtx.clearRect(0, 0, subjectCanvas.width, subjectCanvas.height);
  subjectCtx.drawImage(extractedImg, 0, 0);
  URL.revokeObjectURL(resultUrl);

  console.log('[Studio Tools] Photoroom extraction successful!');
  return true;
}

// ─── Canvas MVP Background Removal ───────────────────────────────────────────

function removeBackgroundCanvas(subjectCanvas: HTMLCanvasElement): void {
  console.log('[Studio Tools] Running MVP Canvas color-distance extraction...');

  const { width: w, height: h } = subjectCanvas;
  const subjectCtx = subjectCanvas.getContext('2d', { willReadFrequently: true })!;
  const imageData = subjectCtx.getImageData(0, 0, w, h);
  const data = imageData.data;

  // Sample corners to estimate background color
  const pts = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1], [Math.floor(w / 2), 0]];
  let rSum = 0, gSum = 0, bSum = 0, samples = 0;

  for (const [px, py] of pts) {
    const idx = (py * w + px) * 4;
    if (data[idx + 3] > 0) {
      rSum += data[idx]; gSum += data[idx + 1]; bSum += data[idx + 2];
      samples++;
    }
  }

  if (samples === 0) return;

  const bgR = rSum / samples;
  const bgG = gSum / samples;
  const bgB = bSum / samples;
  const tolerance = 40;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const dist = Math.sqrt((r - bgR) ** 2 + (g - bgG) ** 2 + (b - bgB) ** 2);

    if (dist < tolerance) {
      data[i + 3] = 0;
    } else if (dist < tolerance + 20) {
      const alpha = Math.floor(((dist - tolerance) / 20) * 255);
      data[i + 3] = Math.min(data[i + 3], alpha);
    }
  }

  subjectCtx.putImageData(imageData, 0, 0);
}

// ─── Lighting Enhancement ─────────────────────────────────────────────────────

function enhanceLighting(subjectCanvas: HTMLCanvasElement): void {
  const { width: w, height: h } = subjectCanvas;
  const subjectCtx = subjectCanvas.getContext('2d', { willReadFrequently: true })!;
  const imgData = subjectCtx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const contrast = 1.15;
  const intercept = 128 * (1 - contrast);

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 0) {
      data[i]     = Math.min(255, Math.max(0, data[i]     * contrast + intercept + 10));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] * contrast + intercept + 10));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] * contrast + intercept + 10));
    }
  }

  subjectCtx.putImageData(imgData, 0, 0);
}

// ─── Main Export ──────────────────────────────────────────────────────────────

/**
 * Processes an image data URL through HTML5 Canvas to apply studio effects:
 * background removal (via Photoroom API or MVP canvas fallback), lighting
 * enhancement, drop shadows, and a new solid background colour.
 */
export async function applyStudioEffects(
  dataUrl: string,
  settings: StudioSettings
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';

    img.onload = () => {
      const { width: w, height: h } = img;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;

      // 1. Fill background
      ctx.fillStyle = settings.backgroundColor;
      ctx.fillRect(0, 0, w, h);

      // 2. Drop shadow ellipse
      if (settings.addShadows) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
        ctx.shadowBlur = Math.max(w, h) * 0.05;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = Math.max(w, h) * 0.02;
        ctx.beginPath();
        ctx.ellipse(w / 2, h * 0.9, w * 0.3, h * 0.05, 0, 0, 2 * Math.PI);
        ctx.fill();
        ctx.shadowColor = 'transparent';
      }

      // 3. Subject canvas — all removal/enhancement happens here
      const subjectCanvas = document.createElement('canvas');
      subjectCanvas.width = w;
      subjectCanvas.height = h;
      const subjectCtx = subjectCanvas.getContext('2d', { willReadFrequently: true })!;
      subjectCtx.drawImage(img, 0, 0);

      (async () => {
        try {
          // 4. Background removal
          if (settings.removeBackground) {
            let photoroomSuccess = false;
            if (settings.photoroomApiKey) {
              try {
                photoroomSuccess = await removeBackgroundPhotoroom(subjectCanvas, settings.photoroomApiKey);
              } catch (apiErr) {
                console.warn('[Studio Tools] Photoroom failed, falling back to canvas removal.', apiErr);
              }
            }
            if (!photoroomSuccess) {
              removeBackgroundCanvas(subjectCanvas);
            }
          }

          // 5. Lighting enhancement
          if (settings.enhanceLighting) {
            enhanceLighting(subjectCanvas);
          }

          // 6. Composite subject onto background
          ctx.drawImage(subjectCanvas, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        } catch (err) {
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      })();
    };

    img.onerror = () => reject(new Error('Image load error during studio processing'));
    img.src = dataUrl;
  });
}
