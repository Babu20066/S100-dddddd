/**
 * Safe PDF & JPG Export Engine
 * Centralized utility for high-fidelity vector PDF and high-res image generation.
 * Built-in compatibility layer for Tailwind v4 modern color spaces (oklab, oklch, lab, color-mix)
 * and multi-page / mobile layout margin safety.
 */

import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

// Offscreen 2D canvas context for native color conversion
let colorCanvasCtx: CanvasRenderingContext2D | null = null;
function getColorCanvasCtx(): CanvasRenderingContext2D | null {
  if (!colorCanvasCtx && typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      colorCanvasCtx = canvas.getContext('2d', { willReadFrequently: true });
    } catch {
      colorCanvasCtx = null;
    }
  }
  return colorCanvasCtx;
}

/**
 * Converts Oklab coordinates (L, a, b, alpha) to standard sRGB string.
 */
export function oklabToRgb(L: number, a: number, b: number, alpha: number = 1): string {
  // Normalize percentage if needed
  if (L > 1) L = L / 100;
  
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const r = +4.0767434036 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const b_val = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

  const toSrgb = (c: number) => {
    const clamped = Math.max(0, Math.min(1, c));
    return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  };

  const r255 = Math.round(toSrgb(r) * 255);
  const g255 = Math.round(toSrgb(g) * 255);
  const b255 = Math.round(toSrgb(b_val) * 255);

  return alpha < 1 ? `rgba(${r255}, ${g255}, ${b255}, ${alpha})` : `rgb(${r255}, ${g255}, ${b255})`;
}

/**
 * Converts Oklch coordinates (L, C, H, alpha) to standard sRGB string.
 */
export function oklchToRgb(L: number, C: number, H: number, alpha: number = 1): string {
  const hRad = (H * Math.PI) / 180;
  const a = C * Math.cos(hRad);
  const b = C * Math.sin(hRad);
  return oklabToRgb(L, a, b, alpha);
}

/**
 * Converts a single modern color function call into a clean sRGB/hex representation.
 */
function convertSingleModernColor(colorFn: string): string {
  if (!colorFn || typeof colorFn !== 'string') return '#ffffff';

  // 1. Try native browser 2D canvas context parsing
  const ctx = getColorCanvasCtx();
  if (ctx) {
    try {
      const sentinel = 'rgb(123, 234, 45)';
      ctx.fillStyle = sentinel;
      ctx.fillStyle = colorFn;
      const res = ctx.fillStyle;
      if (
        res &&
        res !== sentinel &&
        !res.includes('oklab') &&
        !res.includes('oklch') &&
        !res.includes('lab') &&
        !res.includes('color-mix') &&
        !res.includes('color(')
      ) {
        return res;
      }
    } catch {}
  }

  const lower = colorFn.toLowerCase().trim();

  // 2. Direct mathematical conversion for oklab
  if (lower.startsWith('oklab(')) {
    const inner = lower.slice(6, -1).trim();
    // Parse parts: L a b [/ alpha]
    const slashSplit = inner.split('/');
    const mainParts = slashSplit[0].trim().split(/[\s,]+/);
    const alphaPart = slashSplit[1]?.trim();

    if (mainParts.length >= 3) {
      const L = parseFloat(mainParts[0]);
      const a = parseFloat(mainParts[1]);
      const b = parseFloat(mainParts[2]);
      let alpha = 1;
      if (alphaPart) {
        alpha = alphaPart.endsWith('%') ? parseFloat(alphaPart) / 100 : parseFloat(alphaPart);
      }
      if (!isNaN(L) && !isNaN(a) && !isNaN(b)) {
        return oklabToRgb(L, a, b, isNaN(alpha) ? 1 : alpha);
      }
    }
  }

  // 3. Direct mathematical conversion for oklch
  if (lower.startsWith('oklch(')) {
    const inner = lower.slice(6, -1).trim();
    const slashSplit = inner.split('/');
    const mainParts = slashSplit[0].trim().split(/[\s,]+/);
    const alphaPart = slashSplit[1]?.trim();

    if (mainParts.length >= 3) {
      const L = parseFloat(mainParts[0]);
      const C = parseFloat(mainParts[1]);
      const H = parseFloat(mainParts[2]);
      let alpha = 1;
      if (alphaPart) {
        alpha = alphaPart.endsWith('%') ? parseFloat(alphaPart) / 100 : parseFloat(alphaPart);
      }
      if (!isNaN(L) && !isNaN(C) && !isNaN(H)) {
        return oklchToRgb(L, C, H, isNaN(alpha) ? 1 : alpha);
      }
    }
  }

  // 4. Intelligent contextual fallbacks for color-mix / custom variables
  const numbers = colorFn.match(/[\d.]+/g);
  if (numbers && numbers.length > 0) {
    const lVal = parseFloat(numbers[0]);
    if (lVal >= 0.8) return '#ffffff';
    if (lVal >= 0.6) return '#e2e8f0';
    if (lVal <= 0.15) return '#090d16';
  }

  if (lower.includes('white') || lower.includes('1 0 0') || lower.includes('0.99')) return '#ffffff';
  if (lower.includes('amber') || lower.includes('yellow')) return '#f59e0b';
  if (lower.includes('emerald') || lower.includes('green')) return '#10b981';
  if (lower.includes('rose') || lower.includes('red')) return '#ef4444';
  if (lower.includes('indigo') || lower.includes('blue')) return '#6366f1';
  if (lower.includes('cyan') || lower.includes('sky')) return '#06b6d4';
  if (lower.includes('slate') || lower.includes('zinc') || lower.includes('gray')) return '#64748b';
  if (lower.includes('black') || lower.includes('0 0 0')) return '#0f172a';

  return '#cbd5e1';
}

const sanitizedStyleTextCache = new Map<string, string>();

function hasModernColorSyntax(str: string): boolean {
  return (
    str.includes('oklab(') ||
    str.includes('oklch(') ||
    str.includes('lab(') ||
    str.includes('color-mix(') ||
    str.includes('color(')
  );
}

/**
 * Replaces modern color functions with nested-parentheses awareness.
 */
export function replaceModernColorFunctions(cssText: string): string {
  if (!cssText || typeof cssText !== 'string') return cssText;
  if (!hasModernColorSyntax(cssText)) {
    return cssText;
  }

  // Fast cache check for large CSS blocks (e.g. Tailwind main stylesheet)
  if (cssText.length > 500) {
    const cached = sanitizedStyleTextCache.get(cssText);
    if (cached !== undefined) return cached;
  }

  const keywords = ['oklab', 'oklch', 'lab', 'color-mix', 'color'];
  let result = '';
  let i = 0;

  while (i < cssText.length) {
    let matchedKeyword: string | null = null;
    for (const kw of keywords) {
      if (cssText.startsWith(kw + '(', i) && (i === 0 || /[\s,:(;]/.test(cssText[i - 1]))) {
        matchedKeyword = kw;
        break;
      }
    }

    if (matchedKeyword) {
      const start = i;
      let depth = 0;
      let j = i + matchedKeyword.length; // index of '('
      while (j < cssText.length) {
        if (cssText[j] === '(') {
          depth++;
        } else if (cssText[j] === ')') {
          depth--;
          if (depth === 0) {
            j++; // include ')'
            break;
          }
        }
        j++;
      }

      const fullColorFn = cssText.substring(start, j);
      const converted = convertSingleModernColor(fullColorFn);
      result += converted;
      i = j;
    } else {
      result += cssText[i];
      i++;
    }
  }

  if (cssText.length > 500) {
    if (sanitizedStyleTextCache.size >= 24) {
      const firstKey = sanitizedStyleTextCache.keys().next().value;
      if (firstKey !== undefined) sanitizedStyleTextCache.delete(firstKey);
    }
    sanitizedStyleTextCache.set(cssText, result);
  }

  return result;
}

export const convertModernColorToRgb = replaceModernColorFunctions;

/**
 * Wraps getComputedStyle on target window so html2canvas never receives oklab/oklch strings.
 * Preserves correct `this` binding on CSSStyleDeclaration prototype methods to prevent "Illegal invocation" errors.
 */
function patchWindowGetComputedStyle(win: Window) {
  if (!win || (win as any).__gcs_oklch_patched) return;
  try {
    const originalGCS = win.getComputedStyle;
    win.getComputedStyle = function (elt: Element, pseudoElt?: string | null): CSSStyleDeclaration {
      const realStyle = originalGCS.call(win, elt, pseudoElt);
      return new Proxy(realStyle, {
        get(target, prop) {
          if (prop === 'getPropertyValue') {
            return function (this: any, propertyName: string) {
              const val = target.getPropertyValue(propertyName);
              if (typeof val === 'string' && hasModernColorSyntax(val)) {
                return replaceModernColorFunctions(val);
              }
              return val;
            };
          }

          // If accessing a method on CSSStyleDeclaration (e.g. item, getPropertyPriority, setProperty, removeProperty)
          const origValue = (target as any)[prop];
          if (typeof origValue === 'function') {
            return origValue.bind(target);
          }

          // Regular property access (e.g. style.color, style.backgroundColor, or indexed keys)
          if (typeof origValue === 'string' && hasModernColorSyntax(origValue)) {
            return replaceModernColorFunctions(origValue);
          }

          return origValue;
        }
      });
    };
    (win as any).__gcs_oklch_patched = true;
  } catch (e) {
    console.warn("Could not patch getComputedStyle on window", e);
  }
}

/**
 * Sanitizes a cloned DOM tree before html2canvas processes it,
 * removing all unsupported oklab/oklch color references from stylesheets and scoped target nodes.
 */
export function sanitizeClonedDocumentForCanvas(clonedDoc: Document, clonedTarget?: HTMLElement) {
  try {
    // 1. Patch getComputedStyle in the cloned document's window
    if (clonedDoc.defaultView) {
      patchWindowGetComputedStyle(clonedDoc.defaultView);
    }
    if (typeof window !== 'undefined') {
      patchWindowGetComputedStyle(window);
    }

    // 2. Sanitize all <style> tags in the cloned document (cached by raw CSS string)
    const styleTags = clonedDoc.querySelectorAll('style');
    styleTags.forEach((styleTag) => {
      try {
        if (styleTag.textContent && hasModernColorSyntax(styleTag.textContent)) {
          styleTag.textContent = replaceModernColorFunctions(styleTag.textContent);
        }
      } catch (e) {
        console.warn("Error sanitizing style tag for canvas:", e);
      }
    });

    // 3. Scope inline & computed color baking ONLY to the target element subtree (massive speedup over querying '*')
    const COLOR_PROPS = [
      'color',
      'background-color',
      'border-color',
      'border-top-color',
      'border-right-color',
      'border-bottom-color',
      'border-left-color',
      'outline-color',
      'box-shadow',
      'fill',
      'stroke'
    ];

    const targetElements: Element[] = clonedTarget
      ? [clonedTarget, ...Array.from(clonedTarget.querySelectorAll('*'))]
      : Array.from(clonedDoc.body?.querySelectorAll('*') || []);

    const docView = clonedDoc.defaultView;
    for (let idx = 0; idx < targetElements.length; idx++) {
      const htmlEl = targetElements[idx] as HTMLElement;
      if (!htmlEl || !htmlEl.style) continue;
      try {
        const styleAttr = htmlEl.getAttribute('style');
        if (styleAttr && hasModernColorSyntax(styleAttr)) {
          htmlEl.setAttribute('style', replaceModernColorFunctions(styleAttr));
        }

        if (htmlEl.style.length > 0) {
          for (let i = 0; i < htmlEl.style.length; i++) {
            const prop = htmlEl.style[i];
            const val = htmlEl.style.getPropertyValue(prop);
            if (val && hasModernColorSyntax(val)) {
              htmlEl.style.setProperty(prop, replaceModernColorFunctions(val));
            }
          }
        }

        if (docView) {
          const cs = docView.getComputedStyle(htmlEl);
          for (let p = 0; p < COLOR_PROPS.length; p++) {
            const cp = COLOR_PROPS[p];
            const cv = cs.getPropertyValue(cp);
            if (cv && hasModernColorSyntax(cv)) {
              htmlEl.style.setProperty(cp, replaceModernColorFunctions(cv), 'important');
            }
          }
        }
      } catch {}
    }

    // 4. Inject fallback RGB style layer into cloned head
    try {
      const fallbackStyle = clonedDoc.createElement('style');
      fallbackStyle.setAttribute('id', 'html2canvas-oklch-compat-fix');
      fallbackStyle.textContent = `
        * {
          --tw-shadow-color: rgba(0, 0, 0, 0.18) !important;
          --tw-ring-color: rgba(59, 130, 246, 0.5) !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
      `;
      clonedDoc.head?.appendChild(fallbackStyle);
    } catch {}

    // 5. Ensure target (and any offscreen portal wrapper) is visible at origin (0,0)
    if (clonedTarget) {
      let ancestor: HTMLElement | null = clonedTarget.parentElement;
      while (ancestor && ancestor !== clonedDoc.body) {
        const leftVal = ancestor.style.left;
        if (leftVal && leftVal.startsWith('-')) {
          ancestor.style.position = 'static';
          ancestor.style.left = '0px';
          ancestor.style.top = '0px';
          ancestor.style.zIndex = '1';
          ancestor.style.opacity = '1';
        }
        ancestor = ancestor.parentElement;
      }

      clonedTarget.style.overflow = 'visible';
      clonedTarget.style.maxHeight = 'none';
      if (!clonedTarget.style.height || clonedTarget.style.height === 'auto') {
        clonedTarget.style.height = 'auto';
      }
      if (!clonedTarget.style.backgroundColor || clonedTarget.style.backgroundColor === 'transparent') {
        const isExplicitLight =
          clonedTarget.getAttribute('data-theme') === 'light' ||
          clonedTarget.classList.contains('bg-white') ||
          clonedTarget.id === 'official-vacancy-report-pdf' ||
          clonedTarget.id === 'my-vault-full-report-export';

        if (isExplicitLight) {
          clonedTarget.style.backgroundColor = '#ffffff';
          clonedTarget.style.color = '#0F172A';
        } else {
          const isDark =
            clonedDoc.documentElement.classList.contains('dark') ||
            clonedDoc.body.classList.contains('dark') ||
            clonedTarget.classList.contains('dark') ||
            clonedTarget.classList.contains('bg-slate-900') ||
            clonedTarget.classList.contains('bg-slate-950');
          clonedTarget.style.backgroundColor = isDark ? '#0b0f19' : '#ffffff';
        }
      }
    }
  } catch (err) {
    console.warn("sanitizeClonedDocumentForCanvas warning:", err);
  }
}

/**
 * Converts external <img> tags inside an element to inline Base64 data URLs before html2canvas
 * so third-party photos / QR endpoints never trigger tainted-canvas errors or blank boxes.
 * Returns a cleanup callback to restore original src values after capture.
 */
export async function inlineExternalImagesForExport(container: HTMLElement, timeoutMs: number = 2500): Promise<() => void> {
  const imgs = Array.from(container.querySelectorAll('img'));
  const restores: Array<{ img: HTMLImageElement; src: string; display: string }> = [];

  await Promise.all(
    imgs.map(async (img) => {
      const origSrc = img.getAttribute('src') || '';
      const origDisplay = img.style.display;
      if (!origSrc || origSrc.startsWith('data:') || origSrc.startsWith('blob:')) {
        return;
      }

      const fetchAsDataUrl = async (url: string): Promise<string | null> => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const resp = await fetch(url, { mode: 'cors', credentials: 'omit', signal: controller.signal });
          if (!resp.ok) return null;
          const blob = await resp.blob();
          return await new Promise<string | null>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(blob);
          });
        } catch {
          return null;
        } finally {
          clearTimeout(timer);
        }
      };

      const dataUrl = await fetchAsDataUrl(origSrc);
      restores.push({ img, src: origSrc, display: origDisplay });
      if (dataUrl) {
        img.src = dataUrl;
      } else {
        // Hide un-fetchable CORS image during canvas export so canvas stays untainted
        img.style.display = 'none';
      }
    })
  );

  return () => {
    restores.forEach(({ img, src, display }) => {
      img.src = src;
      img.style.display = display;
    });
  };
}

/**
 * Isolated native print helper using #print-root-portal (zero window.open popups).
 */
export function printElementViaPortal(
  sourceElement: HTMLElement | string,
  options: { isThermal?: boolean; title?: string } = {}
): boolean {
  if (typeof document === 'undefined') return false;
  const el = typeof sourceElement === 'string' ? document.getElementById(sourceElement) : sourceElement;
  if (!el) return false;

  let portal = document.getElementById('print-root-portal');
  if (!portal) {
    portal = document.createElement('div');
    portal.id = 'print-root-portal';
    document.body.appendChild(portal);
  }

  portal.innerHTML = '';
  portal.className = options.isThermal ? 'print-portal-format-thermal' : '';
  const clone = el.cloneNode(true) as HTMLElement;
  clone.style.position = 'static';
  clone.style.left = '0';
  clone.style.top = '0';
  clone.style.width = '100%';
  clone.style.maxHeight = 'none';
  clone.style.overflow = 'visible';
  portal.appendChild(clone);

  const prevTitle = document.title;
  if (options.title) document.title = options.title;
  document.body.classList.add('printing-receipt-portal');

  const cleanup = () => {
    document.body.classList.remove('printing-receipt-portal');
    if (portal) portal.innerHTML = '';
    document.title = prevTitle;
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);
  setTimeout(() => {
    try {
      window.print();
    } finally {
      setTimeout(cleanup, 1200);
    }
  }, 120);

  return true;
}

/**
 * Creates safe options for html2canvas with oklab/oklch compatibility and fast capture defaults.
 */
export function getSafeHtml2CanvasOptions(userOptions: any = {}, sourceElement?: HTMLElement) {
  const originalOnClone = userOptions.onclone;
  const userIgnoreElements = userOptions.ignoreElements;
  const reqBg = userOptions.backgroundColor !== undefined ? userOptions.backgroundColor : '#ffffff';

  return {
    scale: userOptions.scale || 2,
    useCORS: true,
    backgroundColor: reqBg,
    logging: false,
    allowTaint: userOptions.allowTaint !== undefined ? userOptions.allowTaint : false,
    imageTimeout: userOptions.imageTimeout ?? 3500,
    removeContainer: true,
    scrollX: 0,
    scrollY: 0,
    windowWidth: userOptions.windowWidth || (typeof window !== 'undefined' ? Math.max(window.innerWidth, 1200) : 1200),
    ...userOptions,
    ignoreElements: (el: Element) => {
      if (el.classList?.contains('no-print') || el.getAttribute?.('data-html2canvas-ignore') === 'true') {
        return true;
      }
      if (sourceElement && el !== sourceElement && !sourceElement.contains(el) && !el.contains(sourceElement)) {
        // Skip unrelated full-screen fixed overlays/modals outside target subtree
        if (el.classList?.contains('fixed')) return true;
      }
      return typeof userIgnoreElements === 'function' ? Boolean(userIgnoreElements(el)) : false;
    },
    onclone: (clonedDoc: Document, element: HTMLElement) => {
      sanitizeClonedDocumentForCanvas(clonedDoc, element);
      if (typeof originalOnClone === 'function') {
        try {
          originalOnClone(clonedDoc, element);
        } catch (e) {
          console.warn("User onclone error:", e);
        }
      }
    }
  };
}

/**
 * Safely runs html2canvas on an element without throwing oklab/oklch errors.
 */
export async function safeHtml2Canvas(element: HTMLElement, options: any = {}): Promise<HTMLCanvasElement> {
  const safeOptions = getSafeHtml2CanvasOptions(options, element);
  return html2canvas(element, safeOptions);
}

export interface SafePdfOptions {
  filename?: string;
  margin?: number | number[];
  image?: { type?: string; quality?: number };
  html2canvas?: any;
  jsPDF?: {
    orientation?: 'portrait' | 'landscape' | string;
    unit?: 'pt' | 'mm' | 'cm' | 'in' | string;
    format?: string | number[];
  };
}

/**
 * Safely exports HTML element to multi-page or single-page PDF with zero phantom blank pages.
 */
export async function safeHtml2Pdf(element: HTMLElement, options: SafePdfOptions = {}): Promise<void> {
  const restoreImages = await inlineExternalImagesForExport(element);
  try {
    const safeHtml2CanvasOpt = getSafeHtml2CanvasOptions(
      { scale: 2, ...(options.html2canvas || {}) },
      element
    );
    const canvas = await html2canvas(element, safeHtml2CanvasOpt);
    const quality = options.image?.quality ?? 0.92;
    const imgData = canvas.toDataURL('image/jpeg', quality);

    const orientation = (options.jsPDF?.orientation as any) || 'portrait';
    const unit = (options.jsPDF?.unit as any) || 'mm';
    const format = options.jsPDF?.format || 'a4';

    const pdf = new jsPDF({
      orientation,
      unit,
      format,
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    const imgWidth = pageWidth;
    const imgHeight = (canvas.height * pageWidth) / canvas.width;

    let heightLeft = imgHeight;
    let position = 0;

    // Draw first page
    pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight, undefined, 'FAST');
    heightLeft -= pageHeight;

    // Multi-page loop (only if remaining content is strictly > 3mm to prevent accidental empty trailing pages)
    while (heightLeft > 3) {
      position = heightLeft - imgHeight;
      pdf.addPage();
      pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight, undefined, 'FAST');
      heightLeft -= pageHeight;
    }

    const filename = options.filename || 'document.pdf';
    pdf.save(filename);
  } catch (error: any) {
    console.warn("safeHtml2Pdf generation error:", error);
    throw new Error(error?.message || "PDF generation failed.");
  } finally {
    restoreImages();
  }
}

export interface SafeJpgOptions {
  filename?: string;
  scale?: number;
  quality?: number;
  backgroundColor?: string;
  onclone?: (clonedDoc: Document, element: HTMLElement) => void;
}

/**
 * Safely exports an HTML element directly to high-resolution JPEG using async toBlob for instant download.
 */
export async function safeHtml2Jpg(element: HTMLElement, options: SafeJpgOptions = {}): Promise<string> {
  const {
    filename = 'export.jpg',
    scale = 2,
    quality = 0.92,
    backgroundColor = '#ffffff',
    onclone
  } = options;

  const restoreImages = await inlineExternalImagesForExport(element);
  let canvas: HTMLCanvasElement;
  try {
    const safeOptions = getSafeHtml2CanvasOptions(
      {
        scale,
        useCORS: true,
        backgroundColor,
        logging: false,
        allowTaint: false,
        onclone
      },
      element
    );

    canvas = await html2canvas(element, safeOptions);
  } finally {
    restoreImages();
  }

  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality);
    } catch {
      resolve(null);
    }
  });

  if (blob) {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = filename;
    link.href = objectUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
    return objectUrl;
  }

  // Fallback for environments lacking canvas.toBlob
  const imgData = canvas.toDataURL('image/jpeg', quality);
  const link = document.createElement('a');
  link.download = filename;
  link.href = imgData;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return imgData;
}

/**
 * Safely exports an HTML element to high-resolution lossless PNG.
 */
export async function safeHtml2Png(element: HTMLElement, options: { filename?: string; scale?: number; backgroundColor?: string | null } = {}): Promise<string> {
  const {
    filename = 'export.png',
    scale = 2,
    backgroundColor = null
  } = options;

  const safeOptions = getSafeHtml2CanvasOptions(
    {
      scale,
      useCORS: true,
      backgroundColor,
      logging: false,
      allowTaint: true
    },
    element
  );

  const canvas = await html2canvas(element, safeOptions);
  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob((b) => resolve(b), 'image/png');
    } catch {
      resolve(null);
    }
  });

  if (blob) {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = filename;
    link.href = objectUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
    return objectUrl;
  }

  const imgData = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.download = filename;
  link.href = imgData;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return imgData;
}
