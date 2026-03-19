import { GoogleGenerativeAI } from '@google/generative-ai';
import type { AppSettings } from '../components/SettingsModal';

export interface VintedListing {
  title: string;
  description: string;
  brand: string;
  color: string;
  size: string;
  defects: string;
  estimatedDateOfManufacture: string;
  condition: string;
  category: string;
  suggestedPrice: string;
}

export interface EnhancementResponse {
  listingDetails: VintedListing;
}

// Required fields for basic validation
const REQUIRED_FIELDS: (keyof VintedListing)[] = [
  'title', 'description', 'brand', 'color', 'size',
  'defects', 'estimatedDateOfManufacture', 'condition', 'category', 'suggestedPrice',
];

function validateListing(raw: unknown): VintedListing {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error('AI returned an invalid response (not a JSON object).');
  }
  const obj = raw as Record<string, unknown>;
  for (const field of REQUIRED_FIELDS) {
    if (typeof obj[field] !== 'string') {
      throw new Error(`AI response is missing required field: "${field}".`);
    }
  }
  return obj as unknown as VintedListing;
}

/**
 * Compresses an image data URL to max 1024px on the longest side at JPEG 0.82 quality.
 */
function compressImage(dataUrl: string, maxPx = 1024, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const { naturalWidth: w, naturalHeight: h } = img;
      const ratio = Math.min(1, maxPx / Math.max(w, h));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const compressed = canvas.toDataURL('image/jpeg', quality);
      const kb = Math.round((compressed.length * 0.75) / 1024);
      console.log(`[VintedAI] Compressed: ${w}x${h} → ${canvas.width}x${canvas.height} (~${kb}KB)`);
      resolve(compressed);
    };
    img.onerror = () => reject(new Error('Failed to load image for compression'));
    img.src = dataUrl;
  });
}

function dataUrlToGenerativePart(dataUrl: string) {
  const base64Data = dataUrl.split(',')[1];
  const mimeType = dataUrl.split(';')[0].split(':')[1];
  return { inlineData: { data: base64Data, mimeType } };
}

// Model priority list — prefer last-used model to avoid re-trying from the top every time
const ALL_MODEL_CANDIDATES = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-2.0-flash-exp',
  'gemini-1.5-pro-latest',
  'gemini-1.5-pro',
];

const LAST_USED_MODEL_KEY = 'VINTED_AI_LAST_MODEL';

function getModelCandidates(): string[] {
  const last = localStorage.getItem(LAST_USED_MODEL_KEY);
  if (last && ALL_MODEL_CANDIDATES.includes(last)) {
    return [last, ...ALL_MODEL_CANDIDATES.filter(m => m !== last)];
  }
  return ALL_MODEL_CANDIDATES;
}

// Delays for retry with backoff (ms): 0ms, 1s, 2s, 4s
const RETRY_DELAYS = [0, 1000, 2000, 4000];

async function withRetry<T>(fn: () => Promise<T>, retries = 2, delayMs = 1000): Promise<T> {
  let lastError: Error = new Error('Unknown error');
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) {
      await new Promise(r => setTimeout(r, delayMs * attempt));
    }
    try {
      return await fn();
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      // Don't retry on fatal errors
      if (
        lastError.message.includes('API_KEY_INVALID') ||
        lastError.message.includes('API key not valid') ||
        lastError.message.includes('RESOURCE_EXHAUSTED') ||
        lastError.message.includes('timed out')
      ) {
        throw lastError;
      }
    }
  }
  throw lastError;
}

export const generateListing = async (
  imageUrls: string[],
  settings: AppSettings,
  isRegeneration: boolean = false
): Promise<EnhancementResponse> => {
  if (!settings.apiKey) {
    throw new Error('API Key is missing. Please add it via the ⚙️ Settings button.');
  }

  const genAI = new GoogleGenerativeAI(settings.apiKey);

  const customFooterInstruction = settings.customFooter?.trim()
    ? `\n    Make sure to append this exact text to the very end of the description: "${settings.customFooter}"`
    : '';

  const toneContext = isRegeneration
    ? `Act as a ${settings.toneOfVoice || 'professional vintage & streetwear reseller'}. IMPORTANT: This is a regeneration request. Provide a NEW, FRESH variation of the title and description. Do not just return your previous answer.`
    : `Act as a ${settings.toneOfVoice || 'professional vintage & streetwear reseller'}.`;

  const prompt = `
    You are analysing clothing product images for a Vinted reselling listing.
    ${toneContext}
    Look at all provided images carefully, then return ONLY a valid JSON object (no markdown, no backticks, no explanation) with these exact string keys:
    {
      "title": "catchy, SEO-friendly title max 60 chars",
      "description": "thorough, appealing product description${customFooterInstruction}",
      "brand": "detected brand name or Unbranded",
      "color": "primary color(s)",
      "size": "estimated size if visible e.g. M, L, XL, 32W or Not specified",
      "defects": "visible defects/stains or None visible",
      "estimatedDateOfManufacture": "era e.g. Late 1990s, Early 2000s or Modern",
      "condition": "one of: New with tags | New without tags | Very good | Good | Satisfactory",
      "category": "e.g. Men / Clothes / Tops & t-shirts",
      "suggestedPrice": "realistic resale price with ${settings.currency || 'GBP'} currency e.g. ${settings.currency === 'EUR' ? '€' : settings.currency === 'USD' ? '$' : '£'}25.00"
    }
  `;

  console.log(`[VintedAI] Compressing ${imageUrls.length} image(s)...`);
  const compressedUrls = await Promise.all(imageUrls.map(url => compressImage(url)));
  const imageParts = compressedUrls.map(url => dataUrlToGenerativePart(url));

  const start = Date.now();
  let lastError: Error | null = null;

  for (const modelName of getModelCandidates()) {
    try {
      const listingDetails = await withRetry(async () => {
        console.log(`[VintedAI] Trying model: ${modelName}`);
        const model = genAI.getGenerativeModel({ model: modelName });

        const apiCall = model.generateContent([prompt, ...imageParts]);
        const timeout = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Request timed out after 45 seconds.')), 45000)
        );

        const result = await Promise.race([apiCall, timeout]);
        let jsonString = result.response.text().trim();

        // Strip markdown code fences that Gemini sometimes adds
        if (jsonString.startsWith('```')) {
          jsonString = jsonString.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
        }

        const parsed = JSON.parse(jsonString) as unknown;
        return validateListing(parsed);
      }, 2, RETRY_DELAYS[1]);

      console.log(`[VintedAI] Success with model: ${modelName}`);
      localStorage.setItem(LAST_USED_MODEL_KEY, modelName);

      // Enforce minimum 3s loader display
      const elapsed = Date.now() - start;
      if (elapsed < 3000) {
        await new Promise(r => setTimeout(r, 3000 - elapsed));
      }

      return { listingDetails };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[VintedAI] Model ${modelName} failed:`, msg);

      if (msg.includes('API_KEY_INVALID') || msg.includes('API key not valid')) {
        throw new Error('Your Gemini API key is invalid. Please update it in ⚙️ Settings.');
      }
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota')) {
        throw new Error('Gemini API quota exceeded. Please wait and try again.');
      }
      if (msg.includes('timed out')) {
        throw err;
      }

      lastError = err instanceof Error ? err : new Error(msg);
      continue;
    }
  }

  const errorMsg = lastError?.message?.slice(0, 200) || 'Unknown error';
  throw new Error(`All Gemini models failed. Last error: ${errorMsg}`);
};
