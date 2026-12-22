/**
 * Unified Professional Direct Native Print Engine
 * - Sizes hidden off-screen iframe to real paper dimensions (A4 / Landscape / Compact A5 / 80mm Thermal)
 *   so Tailwind responsive grids & tables NEVER collapse into narrow mobile stacks.
 * - Waits deterministically for stylesheets, fonts, canvas snapshots (QR/charts), and photos before printing.
 * - Supports Ink-Safe Light Paper normalization so dark/luxury/royal app themes print crisp & ink-friendly.
 * - Provides formal Institutional A4 Letterhead & Compact Slip HTML builders for consistent branding across all modules.
 */

export type PrintPaperFormat = 'A4' | 'A4_LANDSCAPE' | 'COMPACT_A5' | 'THERMAL_80MM';

export interface PrintLetterheadConfig {
  libraryName?: string;
  tagline?: string;
  address?: string;
  phone?: string;
  documentTitle: string;
  documentSubtitle?: string;
  metaRight?: string[];
  footerLeft?: string;
  footerRight?: string;
  showSignature?: boolean;
}

export interface DirectPrintOptions {
  title?: string;
  format?: PrintPaperFormat;
  thermal?: boolean;
  landscape?: boolean;
  orientation?: 'portrait' | 'landscape';
  inkSafe?: boolean;
  letterhead?: PrintLetterheadConfig;
  extraCss?: string;
}

export interface FormalDocumentOptions {
  title: string;
  format?: PrintPaperFormat;
  letterhead: PrintLetterheadConfig;
  bodyHtml: string;
  extraCss?: string;
}

export function escapePrintHtml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolvePaperFormat(options: DirectPrintOptions = {}): PrintPaperFormat {
  if (options.format) return options.format;
  if (options.thermal) return 'THERMAL_80MM';
  if (options.landscape || options.orientation === 'landscape') return 'A4_LANDSCAPE';
  return 'A4';
}

function getIframeDimensionsForFormat(format: PrintPaperFormat): { widthPx: number; heightPx: number } {
  switch (format) {
    case 'THERMAL_80MM':
      return { widthPx: 320, heightPx: 900 };
    case 'COMPACT_A5':
      return { widthPx: 590, heightPx: 840 };
    case 'A4_LANDSCAPE':
      return { widthPx: 1123, heightPx: 794 };
    case 'A4':
    default:
      return { widthPx: 820, heightPx: 1123 };
  }
}

function getPageCssForFormat(format: PrintPaperFormat): string {
  switch (format) {
    case 'THERMAL_80MM':
      return '@page { size: 80mm auto; margin: 2mm; }';
    case 'COMPACT_A5':
      return '@page { size: A5 portrait; margin: 6mm; }';
    case 'A4_LANDSCAPE':
      return '@page { size: A4 landscape; margin: 8mm; }';
    case 'A4':
    default:
      return '@page { size: A4 portrait; margin: 7mm; }';
  }
}

function waitForDocumentAssets(doc: Document, maxWaitMs = 2000): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    const timeoutId = window.setTimeout(finish, maxWaitMs);

    // 1. Wait for external stylesheets inside iframe
    const links = Array.from(doc.querySelectorAll('link[rel="stylesheet"]')) as HTMLLinkElement[];
    const linkPromises = links.map((link) => {
      try {
        if (link.sheet) return Promise.resolve();
      } catch {
        // Cross-origin stylesheet may throw on .sheet read; wait for load/error or timeout
      }
      return new Promise<void>((res) => {
        const done = () => {
          link.removeEventListener('load', done);
          link.removeEventListener('error', done);
          res();
        };
        link.addEventListener('load', done, { once: true });
        link.addEventListener('error', done, { once: true });
      });
    });

    // 2. Wait for all images (photos, QR PNGs, logos)
    const imgs = Array.from(doc.querySelectorAll('img'));
    const pendingImgs = imgs.filter((img) => !img.complete || img.naturalWidth === 0);
    const imgPromises = pendingImgs.map(
      (img) =>
        new Promise<void>((res) => {
          const done = () => {
            img.removeEventListener('load', done);
            img.removeEventListener('error', done);
            res();
          };
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
        })
    );

    // 3. Wait for fonts
    const fontPromise: Promise<unknown> =
      doc.fonts && typeof doc.fonts.ready?.then === 'function'
        ? doc.fonts.ready.catch(() => undefined)
        : Promise.resolve();

    Promise.all([...linkPromises, ...imgPromises, fontPromise]).then(() => {
      window.clearTimeout(timeoutId);
      // Give layout engine one paint frame before opening native print preview
      window.setTimeout(finish, 90);
    });
  });
}

function renderLetterheadHeaderHtml(lh: PrintLetterheadConfig, isCompact = false): string {
  const libName = escapePrintHtml(lh.libraryName || 'SUPER 100 SMART LIBRARY');
  const tagline = escapePrintHtml(lh.tagline || 'Official Institutional Document');
  const address = lh.address ? escapePrintHtml(lh.address) : '';
  const phone = lh.phone ? escapePrintHtml(lh.phone) : '';
  const docTitle = escapePrintHtml(lh.documentTitle);
  const docSub = lh.documentSubtitle ? escapePrintHtml(lh.documentSubtitle) : '';
  const metaRight = (lh.metaRight || []).map((m) => `<div>${escapePrintHtml(m)}</div>`).join('');

  return `
    <div class="s100-lh-header ${isCompact ? 's100-lh-compact' : ''}">
      <div class="s100-lh-accent-bar"></div>
      <div class="s100-lh-top">
        <div class="s100-lh-brand">
          <div class="s100-lh-org">${libName}</div>
          <div class="s100-lh-tag">${tagline}</div>
          ${(address || phone) ? `<div class="s100-lh-contact">${[address, phone ? `Ph: ${phone}` : ''].filter(Boolean).join('  ·  ')}</div>` : ''}
        </div>
        <div class="s100-lh-meta">
          <div class="s100-lh-doc-title">${docTitle}</div>
          ${docSub ? `<div class="s100-lh-doc-sub">${docSub}</div>` : ''}
          ${metaRight}
        </div>
      </div>
    </div>
  `;
}

function renderLetterheadFooterHtml(lh: PrintLetterheadConfig): string {
  const left = escapePrintHtml(lh.footerLeft || `${lh.libraryName || 'Super 100 Smart Library'} · Computer-Verified Record`);
  const right = escapePrintHtml(lh.footerRight || 'Official Print Copy · IST Verified');
  const sigBlock = lh.showSignature
    ? `
      <div class="s100-lh-signatures">
        <div class="s100-lh-sig-box">
          <div class="s100-lh-sig-line"></div>
          <div class="s100-lh-sig-lbl">Prepared / Checked By</div>
        </div>
        <div class="s100-lh-sig-box">
          <div class="s100-lh-sig-line"></div>
          <div class="s100-lh-sig-lbl">Authorized Signatory &amp; Seal</div>
        </div>
      </div>
    `
    : '';

  return `
    ${sigBlock}
    <div class="s100-lh-footer">
      <span>${left}</span>
      <span>${right}</span>
    </div>
  `;
}

const SHARED_FORMAL_LETTERHEAD_CSS = `
  *, *::before, *::after {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
    color-adjust: exact !important;
    animation: none !important;
    transition: none !important;
  }
  html, body {
    margin: 0 !important;
    padding: 0 !important;
    background: #ffffff !important;
    color: #0f172a !important;
    font-family: 'Plus Jakarta Sans', 'Outfit', system-ui, -apple-system, 'Segoe UI', sans-serif;
    line-height: 1.4;
    width: 100% !important;
    height: auto !important;
    overflow: visible !important;
  }
  .s100-doc-page {
    width: 100%;
    background: #ffffff;
    color: #0f172a;
  }
  .s100-lh-header {
    border: 1px solid #cbd5e1;
    border-radius: 10px;
    overflow: hidden;
    margin-bottom: 12px;
    background: #ffffff;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .s100-lh-accent-bar {
    height: 4px;
    background: linear-gradient(90deg, #0f172a 0%, #0d9488 55%, #f59e0b 100%);
  }
  .s100-lh-top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 14px;
    padding: 11px 14px;
  }
  .s100-lh-compact .s100-lh-top {
    flex-direction: column;
    gap: 6px;
    padding: 9px 11px;
  }
  .s100-lh-org {
    font-size: 16px;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: #0f172a;
    line-height: 1.15;
  }
  .s100-lh-tag {
    font-size: 10px;
    font-weight: 600;
    color: #0f766e;
    margin-top: 2px;
  }
  .s100-lh-contact {
    font-size: 9.5px;
    color: #475569;
    margin-top: 3px;
  }
  .s100-lh-meta {
    text-align: right;
    font-size: 9.5px;
    color: #475569;
    line-height: 1.45;
    flex-shrink: 0;
  }
  .s100-lh-compact .s100-lh-meta {
    text-align: left;
  }
  .s100-lh-doc-title {
    font-size: 12.5px;
    font-weight: 800;
    color: #0f172a;
    letter-spacing: 0.01em;
  }
  .s100-lh-doc-sub {
    font-size: 9.5px;
    color: #334155;
    font-weight: 600;
    margin-bottom: 2px;
  }
  .s100-kpi-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
    gap: 8px;
    margin-bottom: 12px;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .s100-kpi {
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 7px 10px;
    background: #f8fafc;
  }
  .s100-kpi-label {
    font-size: 8.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #64748b;
  }
  .s100-kpi-value {
    font-size: 14px;
    font-weight: 800;
    color: #0f172a;
    margin-top: 2px;
    font-variant-numeric: tabular-nums;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  }
  .s100-kpi-ok { background: #f0fdf4; border-color: #bbf7d0; }
  .s100-kpi-ok .s100-kpi-value { color: #15803d; }
  .s100-kpi-warn { background: #fffbeb; border-color: #fde68a; }
  .s100-kpi-warn .s100-kpi-value { color: #b45309; }
  .s100-kpi-bad { background: #fff1f2; border-color: #fecdd3; }
  .s100-kpi-bad .s100-kpi-value { color: #be123c; }

  table.s100-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 9.5px;
    margin-bottom: 10px;
  }
  table.s100-table thead {
    display: table-header-group;
  }
  table.s100-table tfoot {
    display: table-row-group;
  }
  table.s100-table th,
  table.s100-table td {
    border: 1px solid #cbd5e1;
    padding: 5px 7px;
    vertical-align: middle;
    text-align: left;
  }
  table.s100-table th {
    background: #0f172a;
    color: #ffffff;
    font-size: 8.5px;
    font-weight: 700;
    letter-spacing: 0.03em;
    text-transform: uppercase;
  }
  table.s100-table tbody tr:nth-child(even) {
    background: #f8fafc;
  }
  table.s100-table tbody tr {
    break-inside: avoid;
    page-break-inside: avoid;
  }
  table.s100-table tfoot td {
    background: #f1f5f9;
    font-weight: 800;
    color: #0f172a;
    border-top: 2px solid #0f172a;
  }
  .num {
    font-variant-numeric: tabular-nums;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  }
  .c { text-align: center !important; }
  .r { text-align: right !important; }
  .sub { font-size: 8.5px; color: #64748b; margin-top: 1px; }
  .ok { color: #15803d; font-weight: 700; }
  .warn { color: #b45309; font-weight: 700; }
  .bad { color: #be123c; font-weight: 700; }
  .tag {
    display: inline-block;
    padding: 2px 6px;
    border-radius: 4px;
    font-size: 8px;
    font-weight: 800;
    letter-spacing: 0.03em;
    text-transform: uppercase;
  }
  .tag-ok { background: #dcfce7; color: #166534; border: 1px solid #86efac; }
  .tag-warn { background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; }
  .tag-bad { background: #ffe4e6; color: #9f1239; border: 1px solid #fda4af; }
  .tag-neutral { background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; }

  .s100-lh-signatures {
    display: flex;
    justify-content: space-between;
    gap: 32px;
    margin-top: 22px;
    margin-bottom: 10px;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .s100-lh-sig-box {
    width: 190px;
    text-align: center;
  }
  .s100-lh-sig-line {
    border-bottom: 1px solid #64748b;
    height: 24px;
    margin-bottom: 4px;
  }
  .s100-lh-sig-lbl {
    font-size: 8.5px;
    font-weight: 700;
    color: #475569;
  }
  .s100-lh-footer {
    margin-top: 10px;
    padding-top: 6px;
    border-top: 1px solid #e2e8f0;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    font-size: 8.5px;
    color: #64748b;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .no-print, [data-no-print="true"] {
    display: none !important;
  }
`;

const INK_SAFE_CLONE_OVERRIDE_CSS = `
  /* Crisp ink-friendly white paper normalization for cloned dark-theme panels */
  .s100-ink-safe,
  .s100-ink-safe > * {
    background-color: #ffffff !important;
    background-image: none !important;
    color: #0f172a !important;
    box-shadow: none !important;
  }
  .s100-ink-safe [class*="bg-slate-9"],
  .s100-ink-safe [class*="bg-slate-8"],
  .s100-ink-safe [class*="bg-zinc-9"],
  .s100-ink-safe [class*="bg-zinc-8"],
  .s100-ink-safe [class*="bg-neutral-9"],
  .s100-ink-safe [class*="bg-neutral-8"],
  .s100-ink-safe [class*="bg-black"],
  .s100-ink-safe [class*="bg-[#0"],
  .s100-ink-safe [class*="bg-[#1"] {
    background-color: #f8fafc !important;
    background-image: none !important;
    color: #0f172a !important;
    border-color: #cbd5e1 !important;
  }
  .s100-ink-safe [class*="text-white"],
  .s100-ink-safe [class*="text-slate-100"],
  .s100-ink-safe [class*="text-slate-200"],
  .s100-ink-safe [class*="text-slate-300"],
  .s100-ink-safe [class*="text-amber-50"],
  .s100-ink-safe [class*="text-amber-100"],
  .s100-ink-safe [class*="text-[#FFF"] {
    color: #0f172a !important;
  }
  .s100-ink-safe [class*="text-slate-400"],
  .s100-ink-safe [class*="text-zinc-400"],
  .s100-ink-safe [class*="text-[#E5D7B3]"] {
    color: #475569 !important;
  }
  .s100-ink-safe [class*="border-slate-8"],
  .s100-ink-safe [class*="border-slate-7"],
  .s100-ink-safe [class*="border-white/"] {
    border-color: #cbd5e1 !important;
  }
  .s100-ink-safe .text-emerald-400,
  .s100-ink-safe .text-emerald-300 {
    color: #047857 !important;
  }
  .s100-ink-safe .text-amber-400,
  .s100-ink-safe .text-amber-300 {
    color: #b45309 !important;
  }
  .s100-ink-safe .text-rose-400,
  .s100-ink-safe .text-rose-300,
  .s100-ink-safe .text-red-400 {
    color: #be123c !important;
  }
  .s100-ink-safe .text-cyan-400,
  .s100-ink-safe .text-indigo-300,
  .s100-ink-safe .text-indigo-400 {
    color: #1d4ed8 !important;
  }
`;

export function buildFormalPrintDocument(options: FormalDocumentOptions): string {
  const format = options.format || 'A4';
  const pageRule = getPageCssForFormat(format);
  const isCompact = format === 'THERMAL_80MM' || format === 'COMPACT_A5';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapePrintHtml(options.title)}</title>
  <style>
    ${pageRule}
    ${SHARED_FORMAL_LETTERHEAD_CSS}
    ${options.extraCss || ''}
  </style>
</head>
<body>
  <div class="s100-doc-page">
    ${renderLetterheadHeaderHtml(options.letterhead, isCompact)}
    ${options.bodyHtml}
    ${renderLetterheadFooterHtml(options.letterhead)}
  </div>
</body>
</html>`;
}

export function printHtmlDocumentDirect(
  fullHtml: string,
  format: PrintPaperFormat = 'A4'
): boolean {
  if (typeof document === 'undefined') return false;

  try {
    const existing = document.getElementById('s100-direct-print-iframe');
    if (existing) existing.remove();

    // Auto-detect landscape or thermal from @page rule if caller didn't pass explicit format
    let resolvedFormat = format;
    if (format === 'A4') {
      if (/@page\s*\{[^}]*landscape/i.test(fullHtml)) {
        resolvedFormat = 'A4_LANDSCAPE';
      } else if (/@page\s*\{[^}]*80mm/i.test(fullHtml)) {
        resolvedFormat = 'THERMAL_80MM';
      } else if (/@page\s*\{[^}]*A5/i.test(fullHtml)) {
        resolvedFormat = 'COMPACT_A5';
      }
    }

    const { widthPx, heightPx } = getIframeDimensionsForFormat(resolvedFormat);

    const iframe = document.createElement('iframe');
    iframe.id = 's100-direct-print-iframe';
    iframe.setAttribute('aria-hidden', 'true');
    // Render off-screen at true paper width so responsive grids/tables NEVER collapse to mobile width
    iframe.style.position = 'fixed';
    iframe.style.left = '-12000px';
    iframe.style.top = '0';
    iframe.style.width = `${widthPx}px`;
    iframe.style.height = `${heightPx}px`;
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      iframe.remove();
      return false;
    }

    doc.open();
    doc.write(fullHtml);
    doc.close();

    let printed = false;
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      try {
        iframe.remove();
      } catch {}
    };

    const triggerPrint = async () => {
      if (printed) return;
      printed = true;
      try {
        await waitForDocumentAssets(doc, 2200);
      } catch {}

      const win = iframe.contentWindow;
      if (!win) {
        cleanup();
        return;
      }

      try {
        win.addEventListener('afterprint', () => window.setTimeout(cleanup, 300), { once: true });
      } catch {}
      window.setTimeout(cleanup, 60000);

      try {
        win.focus();
        win.print();
      } catch (err) {
        console.warn('[DirectPrint] Fallback window.print()', err);
        cleanup();
        window.print();
      }
    };

    iframe.onload = () => {
      window.setTimeout(triggerPrint, 60);
    };
    window.setTimeout(triggerPrint, 650);
    return true;
  } catch (err) {
    console.error('[DirectPrint] Document print failed:', err);
    return false;
  }
}

export function printHtmlElementDirect(
  elementId: string,
  options: DirectPrintOptions = {}
): boolean {
  if (typeof document === 'undefined') return false;

  const sourceEl = document.getElementById(elementId);
  if (!sourceEl) {
    console.warn(`[DirectPrint] Element #${elementId} not found.`);
    return false;
  }

  try {
    const format = resolvePaperFormat(options);
    const clone = sourceEl.cloneNode(true) as HTMLElement;
    clone.classList.remove('hidden');
    if (clone.style.display === 'none') {
      clone.style.display = 'block';
    }
    clone.style.margin = '0 auto';
    clone.style.boxShadow = 'none';
    clone.style.maxHeight = 'none';
    clone.style.overflow = 'visible';

    // Remove any no-print controls from cloned subtree
    clone.querySelectorAll('.no-print, [data-no-print="true"]').forEach((el) => el.remove());

    // Convert any active <canvas> nodes inside source to crisp PNG images (QR codes & charts)
    const origCanvases = sourceEl.querySelectorAll('canvas');
    const cloneCanvases = clone.querySelectorAll('canvas');
    origCanvases.forEach((canvas, idx) => {
      const targetCanvas = cloneCanvases[idx];
      if (!targetCanvas) return;
      try {
        const img = document.createElement('img');
        img.src = canvas.toDataURL('image/png');
        img.className = targetCanvas.className;
        img.style.width = targetCanvas.style.width || `${canvas.offsetWidth || canvas.width}px`;
        img.style.height = targetCanvas.style.height || `${canvas.offsetHeight || canvas.height}px`;
        targetCanvas.replaceWith(img);
      } catch {}
    });

    // Preserve active input/select values if any exist inside cloned printable DOM
    const origInputs = sourceEl.querySelectorAll('input, textarea');
    const cloneInputs = clone.querySelectorAll('input, textarea');
    origInputs.forEach((inp, idx) => {
      const target = cloneInputs[idx] as HTMLInputElement | HTMLTextAreaElement | undefined;
      if (!target) return;
      const val = (inp as HTMLInputElement).value;
      target.setAttribute('value', val);
      if (target.tagName === 'TEXTAREA') target.textContent = val;
    });

    // Gather all stylesheets and inline <style> blocks from parent document
    const headStyleTags = Array.from(
      document.querySelectorAll('style, link[rel="stylesheet"]')
    )
      .map((el) => el.outerHTML)
      .join('\n');

    const pageRule = getPageCssForFormat(format);
    const docTitle = options.title || 'Super 100 Print Document';
    const isThermal = format === 'THERMAL_80MM';
    const isCompactA5 = format === 'COMPACT_A5';

    const letterheadTop = options.letterhead ? renderLetterheadHeaderHtml(options.letterhead, isThermal || isCompactA5) : '';
    const letterheadBottom = options.letterhead ? renderLetterheadFooterHtml(options.letterhead) : '';

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapePrintHtml(docTitle)}</title>
  ${headStyleTags}
  <style>
    ${pageRule}
    ${SHARED_FORMAL_LETTERHEAD_CSS}
    ${options.inkSafe ? INK_SAFE_CLONE_OVERRIDE_CSS : ''}
    html, body {
      font-size: 16px !important;
      background: #ffffff !important;
      color: #0f172a !important;
    }
    .print-wrapper {
      width: ${isThermal ? '76mm' : '100%'};
      margin: 0 auto;
      padding: ${isThermal ? '1mm' : '0'};
      background: #ffffff !important;
      overflow: visible !important;
    }
    .print-content-host {
      width: 100%;
      display: flex;
      justify-content: center;
      align-items: flex-start;
    }
    .print-content-host > * {
      max-width: 100% !important;
      overflow: visible !important;
      max-height: none !important;
    }
    table {
      border-collapse: collapse;
    }
    thead {
      display: table-header-group;
    }
    tr, img {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    ${
      isThermal
        ? `
      #receipt-printable-area,
      .s100-receipt-printable {
        width: 76mm !important;
        max-width: 76mm !important;
        min-width: 74mm !important;
        padding: 6px !important;
        font-size: 10.5px !important;
        border-width: 1.5px !important;
        border-radius: 6px !important;
      }
      #receipt-printable-area h1,
      #receipt-printable-area h2 {
        font-size: 13px !important;
      }
      #receipt-printable-area .grid {
        grid-template-columns: 1fr !important;
        gap: 6px !important;
      }
      `
        : ''
    }
    ${
      isCompactA5
        ? `
      #receipt-printable-area,
      .s100-receipt-printable {
        width: 100% !important;
        max-width: 138mm !important;
        padding: 10px 12px !important;
        font-size: 11px !important;
      }
      `
        : ''
    }
    ${options.extraCss || ''}
  </style>
</head>
<body class="s100-print-body">
  <div class="print-wrapper">
    ${letterheadTop}
    <div class="print-content-host ${options.inkSafe ? 's100-ink-safe' : ''}">
      ${clone.outerHTML}
    </div>
    ${letterheadBottom}
  </div>
</body>
</html>`;

    return printHtmlDocumentDirect(html, format);
  } catch (err) {
    console.warn('[DirectPrint] Falling back to window.print():', err);
    window.print();
    return false;
  }
}
