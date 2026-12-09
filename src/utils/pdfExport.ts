/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas-pro';
import { DailyExpense, ExpenseCategory, MissionOrder } from '../types';
import {
  formatDistrictName,
  formatOrgPresetName,
  formatProvinceName,
  getCategoryLabel,
  getLocationPresetLabel,
  LanguageMode,
  tr,
} from './i18n';

export interface PersonSplitItem {
  expense: DailyExpense;
  missionLabel: string;
  splitCount: number;
  shareAmount: number;
  isPayer: boolean;
  isSettledForPerson: boolean;
}

export interface PersonSplitSummary {
  name: string;
  shareRiels: number;
  shareDollars: number;
  paidRiels: number;
  paidDollars: number;
  repaidRiels: number;
  repaidDollars: number;
  netRiels: number; // remaining balance: + means still owed back, - means still owes, 0 means cleared
  netDollars: number;
  billCount: number;
  pendingBillCount: number;
  allSettled: boolean;
  totalShareEquiv: number;
  items: PersonSplitItem[];
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatKhr(amount: number): string {
  const rounded = Math.round(amount);
  const prefix = rounded < 0 ? '-' : '';
  return `${prefix}${Math.abs(rounded).toLocaleString()} ៛`;
}

function formatUsd(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  const prefix = rounded < 0 ? '-' : '';
  return `${prefix}$${Math.abs(rounded).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

const PDF_SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function formatPdfDate(dateStr: string): string {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dayPadded = String(d).padStart(2, '0');
  const monthAbbr = PDF_SHORT_MONTHS[m - 1] || String(m).padStart(2, '0');
  return `${dayPadded} ${monthAbbr} ${y}`;
}

function formatMoney(amount: number, currency: 'រៀល' | 'ដុល្លារ'): string {
  return currency === 'រៀល' ? formatKhr(amount) : formatUsd(amount);
}

export function hasCustomSplitAmounts(exp: DailyExpense): boolean {
  if (!exp.isSplit || !exp.splitAmounts) return false;
  const participants = (exp.splitWith || []).map((n) => n.trim()).filter(Boolean);
  const count = Math.max(2, exp.splitCount || 0, participants.length);
  const equalShare = exp.amount / count;
  return Object.entries(exp.splitAmounts).some(([, val]) => {
    return typeof val === 'number' && !Number.isNaN(val) && Math.abs(val - equalShare) > 0.01;
  });
}

export function getExpensePersonShare(exp: DailyExpense, personName: string): number {
  const clean = personName.trim();
  if (
    exp.splitAmounts &&
    typeof exp.splitAmounts[clean] === 'number' &&
    !Number.isNaN(exp.splitAmounts[clean])
  ) {
    return exp.splitAmounts[clean];
  }
  const participants = (exp.splitWith || []).map((n) => n.trim()).filter(Boolean);
  const count = Math.max(2, exp.splitCount || 0, participants.length);
  return exp.amount / count;
}

export function buildPersonSplitSummaries(
  expenses: DailyExpense[],
  missions: MissionOrder[],
  exchangeRate: number,
  languageMode: LanguageMode = 'bilingual'
): {
  splitBillCount: number;
  pendingSplitBillCount: number;
  hasAnyPayer: boolean;
  people: PersonSplitSummary[];
} {
  const safeRate = exchangeRate > 0 ? exchangeRate : 4000;
  const missionMap = new Map<string, MissionOrder>();
  missions.forEach((m) => missionMap.set(m.id, m));

  const map = new Map<string, PersonSplitSummary>();

  const ensurePerson = (rawName: string): PersonSplitSummary => {
    const key = rawName.trim();
    const existing = map.get(key);
    if (existing) return existing;
    const created: PersonSplitSummary = {
      name: key,
      shareRiels: 0,
      shareDollars: 0,
      paidRiels: 0,
      paidDollars: 0,
      repaidRiels: 0,
      repaidDollars: 0,
      netRiels: 0,
      netDollars: 0,
      billCount: 0,
      pendingBillCount: 0,
      allSettled: true,
      totalShareEquiv: 0,
      items: [],
    };
    map.set(key, created);
    return created;
  };

  let splitBillCount = 0;
  let pendingSplitBillCount = 0;
  let hasAnyPayer = false;

  const sorted = [...expenses].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const timeCmp = (a.time || '').localeCompare(b.time || '');
    if (timeCmp !== 0) return timeCmp;
    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });

  sorted.forEach((exp) => {
    if (!exp.isSplit) return;
    const participants = (exp.splitWith || []).map((n) => n.trim()).filter(Boolean);
    const count = Math.max(2, exp.splitCount || 0, participants.length);
    if (participants.length === 0 && !exp.paidBy?.trim()) return;

    splitBillCount += 1;
    const linkedMission = exp.missionId ? missionMap.get(exp.missionId) : undefined;
    const missionLabel = linkedMission
      ? linkedMission.title
      : tr(languageMode, 'ចំណាយទូទៅប្រចាំថ្ងៃ', 'General Daily Expense');

    const payerName = exp.paidBy?.trim() || '';
    if (payerName) {
      hasAnyPayer = true;
    }

    const settledSet = new Set(
      (exp.settledParticipants || []).map((n) => n.trim()).filter(Boolean)
    );
    const billSettled = Boolean(exp.isSettled);
    if (!billSettled) {
      pendingSplitBillCount += 1;
    }

    const seenForBill = new Set<string>();
    let settledNonPayerAmount = 0;
    let payerInParticipants = false;

    participants.forEach((name) => {
      seenForBill.add(name);
      const personShare = getExpensePersonShare(exp, name);
      const entry = ensurePerson(name);
      entry.billCount += 1;
      const isPayer = Boolean(payerName && payerName === name);
      if (isPayer) payerInParticipants = true;

      const personSettled = billSettled || isPayer || settledSet.has(name);
      if (!isPayer && (billSettled || settledSet.has(name))) {
        settledNonPayerAmount += personShare;
      }
      if (!personSettled) {
        entry.pendingBillCount += 1;
        entry.allSettled = false;
      }

      if (exp.currency === 'រៀល') {
        entry.shareRiels += personShare;
        entry.totalShareEquiv += personShare;
        if (!isPayer) {
          if (personSettled) {
            entry.repaidRiels += personShare;
          } else {
            entry.netRiels -= personShare;
          }
        }
      } else {
        entry.shareDollars += personShare;
        entry.totalShareEquiv += personShare * safeRate;
        if (!isPayer) {
          if (personSettled) {
            entry.repaidDollars += personShare;
          } else {
            entry.netDollars -= personShare;
          }
        }
      }

      entry.items.push({
        expense: exp,
        missionLabel,
        splitCount: count,
        shareAmount: personShare,
        isPayer,
        isSettledForPerson: personSettled,
      });
    });

    if (payerName) {
      const payer = ensurePerson(payerName);
      const payerOwnShare = payerInParticipants ? getExpensePersonShare(exp, payerName) : 0;
      const totalOthersShare = Math.max(0, exp.amount - payerOwnShare);
      const repaidToPayer = billSettled
        ? totalOthersShare
        : Math.min(totalOthersShare, settledNonPayerAmount);
      const remainingReceivable = Math.max(0, totalOthersShare - repaidToPayer);

      if (!billSettled && remainingReceivable > 0.005) {
        payer.pendingBillCount += 1;
        payer.allSettled = false;
      }

      if (exp.currency === 'រៀល') {
        payer.paidRiels += exp.amount;
        payer.netRiels += remainingReceivable;
      } else {
        payer.paidDollars += exp.amount;
        payer.netDollars += remainingReceivable;
      }

      if (!seenForBill.has(payerName)) {
        payer.billCount += 1;
        payer.items.push({
          expense: exp,
          missionLabel,
          splitCount: count,
          shareAmount: 0,
          isPayer: true,
          isSettledForPerson: billSettled || remainingReceivable <= 0.005,
        });
      }
    }
  });

  const people = Array.from(map.values())
    .map((p) => ({
      ...p,
      netRiels: Math.abs(p.netRiels) < 1 ? 0 : p.netRiels,
      netDollars: Math.abs(p.netDollars) < 0.005 ? 0 : p.netDollars,
    }))
    .sort((a, b) => b.totalShareEquiv - a.totalShareEquiv);

  return {
    splitBillCount,
    pendingSplitBillCount,
    hasAnyPayer,
    people,
  };
}

/**
 * Finds a safe horizontal Y cut coordinate inside `canvas` near `targetEndY`
 * that avoids slicing through text glyphs or dark content lines.
 */
function findSafeCanvasCutY(
  canvas: HTMLCanvasElement,
  offsetY: number,
  maxSlicePx: number
): number {
  const targetEnd = offsetY + maxSlicePx;
  if (targetEnd >= canvas.height - 4) {
    return canvas.height;
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return targetEnd;

  // Search upward up to 22% of a page height for a clean whitespace / hairline gap
  const lookbackPx = Math.min(Math.floor(maxSlicePx * 0.22), targetEnd - offsetY - 40);
  if (lookbackPx <= 16) return targetEnd;

  const searchStart = targetEnd - lookbackPx;
  const searchHeight = targetEnd - searchStart;
  const xStart = Math.min(48, Math.floor(canvas.width * 0.04));
  const xEnd = Math.max(xStart + 10, canvas.width - xStart);

  const imgData = ctx.getImageData(0, searchStart, canvas.width, searchHeight).data;
  const rowWidth = canvas.width;

  let bestY = targetEnd;
  let bestPenalty = Number.POSITIVE_INFINITY;

  // Scan from bottom (targetEnd) upward so we fill as much of the page as possible
  for (let relY = searchHeight - 1; relY >= 0; relY -= 1) {
    const rowOffset = relY * rowWidth * 4;
    let darkInkCount = 0;
    let midToneCount = 0;

    for (let x = xStart; x < xEnd; x += 3) {
      const idx = rowOffset + x * 4;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];

      // Dark text / dark header / strong rules
      if (r < 210 || g < 210 || b < 210) {
        darkInkCount += 1;
        if (darkInkCount > 2) break; // Fast exit for text lines
      } else if (r < 244 || g < 244 || b < 244) {
        // Subtle borders (#cbd5e1 / #e2e8f0)
        midToneCount += 1;
      }
    }

    const penalty = darkInkCount * 1000 + midToneCount;
    if (penalty === 0) {
      return searchStart + relY;
    }
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestY = searchStart + relY;
    }
  }

  return bestY;
}

export type PdfWatermarkTone = 'slate' | 'amber' | 'emerald';

interface SlicePdfOptions {
  topMarginMm?: number;
  bottomMarginMm?: number;
  showFooter?: boolean;
  footerRef?: string;
  watermarkText?: string;
  watermarkSubtext?: string;
  watermarkTone?: PdfWatermarkTone;
}

function buildWatermarkLayerCanvas(
  widthPx: number,
  heightPx: number,
  text: string,
  subtext?: string,
  tone: PdfWatermarkTone = 'slate'
): HTMLCanvasElement | null {
  if (!text.trim()) return null;

  const wmCanvas = document.createElement('canvas');
  wmCanvas.width = Math.max(100, widthPx);
  wmCanvas.height = Math.max(100, heightPx);

  const ctx = wmCanvas.getContext('2d');
  if (!ctx) return null;

  const inkColor =
    tone === 'amber' ? '#b45309' : tone === 'emerald' ? '#065f46' : '#0f172a';

  ctx.save();
  ctx.translate(wmCanvas.width / 2, wmCanvas.height / 2);
  ctx.rotate((-32 * Math.PI) / 180);
  ctx.fillStyle = inkColor;
  ctx.strokeStyle = inkColor;

  let fontSize = 76;
  const maxTextWidth = wmCanvas.width * 0.66;
  ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", "Kantumruy Pro", "Hanuman", sans-serif`;
  while (ctx.measureText(text).width > maxTextWidth && fontSize > 38) {
    fontSize -= 4;
    ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", "Kantumruy Pro", "Hanuman", sans-serif`;
  }
  const mainWidth = Math.min(maxTextWidth, ctx.measureText(text).width);

  const subFontSize = Math.max(20, Math.round(fontSize * 0.28));
  let subWidth = 0;
  if (subtext) {
    ctx.font = `600 ${subFontSize}px "JetBrains Mono", "Plus Jakarta Sans", "Kantumruy Pro", monospace`;
    subWidth = Math.min(maxTextWidth, ctx.measureText(subtext).width);
  }

  const innerPadX = 64;
  const innerPadY = 34;
  const contentW = Math.max(mainWidth, subWidth, 320);
  const boxW = Math.min(wmCanvas.width * 0.84, contentW + innerPadX * 2);
  const boxH =
    fontSize * 1.2 + (subtext ? subFontSize * 1.55 + 24 : 0) + innerPadY * 2;

  // Double institutional security frame
  ctx.lineWidth = 6;
  ctx.strokeRect(-boxW / 2, -boxH / 2, boxW, boxH);
  ctx.lineWidth = 2;
  ctx.strokeRect(-boxW / 2 + 12, -boxH / 2 + 12, boxW - 24, boxH - 24);

  // Main watermark label
  ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", "Kantumruy Pro", "Hanuman", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const mainY = subtext ? -subFontSize * 0.72 : 0;
  ctx.fillText(text, 0, mainY, boxW - innerPadX);

  if (subtext) {
    const ruleY = mainY + fontSize * 0.62;
    const ruleHalfW = Math.min(boxW - innerPadX * 1.2, contentW) * 0.5;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-ruleHalfW, ruleY);
    ctx.lineTo(ruleHalfW, ruleY);
    ctx.stroke();

    ctx.font = `600 ${subFontSize}px "JetBrains Mono", "Plus Jakarta Sans", "Kantumruy Pro", monospace`;
    ctx.fillText(subtext, 0, ruleY + subFontSize * 0.95, boxW - innerPadX);
  }

  ctx.restore();
  return wmCanvas;
}

/**
 * Slices a tall 2x-rendered DOM canvas across portrait A4 pages with clean top/bottom
 * margins, row-safe whitespace cut points, and crisp vector running footers.
 */
function sliceCanvasToA4Pdf(
  canvas: HTMLCanvasElement,
  filename: string,
  options: SlicePdfOptions = {}
): void {
  const {
    topMarginMm = 10,
    bottomMarginMm = 13,
    showFooter = true,
    footerRef = '',
    watermarkText,
    watermarkSubtext,
    watermarkTone = 'slate',
  } = options;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidthMm = pdf.internal.pageSize.getWidth(); // 210
  const pageHeightMm = pdf.internal.pageSize.getHeight(); // 297
  const usableHeightMm = pageHeightMm - topMarginMm - bottomMarginMm;
  const pxPerMm = canvas.width / pageWidthMm;
  const maxSlicePx = Math.floor(usableHeightMm * pxPerMm);

  const slices: Array<{ startY: number; heightPx: number }> = [];
  let offsetY = 0;

  while (offsetY < canvas.height - 4) {
    const cutY = findSafeCanvasCutY(canvas, offsetY, maxSlicePx);
    const heightPx = Math.max(20, Math.min(cutY - offsetY, canvas.height - offsetY));
    slices.push({ startY: offsetY, heightPx });
    offsetY += heightPx;
  }

  const watermarkCanvas = watermarkText
    ? buildWatermarkLayerCanvas(
        canvas.width,
        maxSlicePx,
        watermarkText,
        watermarkSubtext,
        watermarkTone
      )
    : null;
  const watermarkAlpha = watermarkTone === 'amber' ? 0.075 : 0.06;

  const totalPages = Math.max(1, slices.length);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const asciiRef = footerRef.replace(/[^\x20-\x7E]/g, '').trim();
  const leftFooterText = asciiRef ? `${asciiRef}  ·  ${dateStamp}` : dateStamp;

  slices.forEach((slice, pageIndex) => {
    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = canvas.width;
    pageCanvas.height = slice.heightPx;

    const ctx = pageCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      ctx.drawImage(
        canvas,
        0,
        slice.startY,
        canvas.width,
        slice.heightPx,
        0,
        0,
        canvas.width,
        slice.heightPx
      );

      if (watermarkCanvas) {
        ctx.save();
        ctx.globalAlpha = watermarkAlpha;
        const wmOffsetY = Math.round((pageCanvas.height - watermarkCanvas.height) / 2);
        ctx.drawImage(watermarkCanvas, 0, wmOffsetY);
        ctx.restore();
      }
    }

    const sliceHeightMm = slice.heightPx / pxPerMm;
    const imgData = pageCanvas.toDataURL('image/png', 1.0);
    if (pageIndex > 0) {
      pdf.addPage();
    }
    pdf.addImage(
      imgData,
      'PNG',
      0,
      topMarginMm,
      pageWidthMm,
      sliceHeightMm,
      undefined,
      'FAST'
    );

    if (showFooter) {
      pdf.setDrawColor(226, 232, 240); // #e2e8f0
      pdf.setLineWidth(0.25);
      pdf.line(11, pageHeightMm - bottomMarginMm + 2.5, pageWidthMm - 11, pageHeightMm - bottomMarginMm + 2.5);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.5);
      pdf.setTextColor(100, 116, 139); // #64748b
      pdf.text(leftFooterText, 11, pageHeightMm - 6.2);
      pdf.text(`${pageIndex + 1} / ${totalPages}`, pageWidthMm - 11, pageHeightMm - 6.2, {
        align: 'right',
      });
    }
  });

  pdf.save(filename);
}

/**
 * Renders an off-screen HTML string at A4 width (794px) and exports a multi-page A4 PDF
 * without cutting `.pdf-keep-together` blocks or text lines across page boundaries.
 */
async function renderHtmlToA4Pdf(
  htmlBody: string,
  filename: string,
  footerRef?: string,
  watermarkOptions?: {
    watermarkText?: string;
    watermarkSubtext?: string;
    watermarkTone?: PdfWatermarkTone;
  }
): Promise<void> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-12000px';
  container.style.top = '0';
  container.style.width = '794px';
  container.style.backgroundColor = '#ffffff';
  container.style.color = '#0f172a';
  container.style.fontFamily =
    '"Plus Jakarta Sans", "Kantumruy Pro", "Hanuman", ui-sans-serif, system-ui, sans-serif';
  container.style.boxSizing = 'border-box';
  container.style.padding = '4px 40px 8px 40px';
  container.style.zIndex = '-1';
  container.innerHTML = htmlBody;

  document.body.appendChild(container);

  try {
    // Allow layout, images, and font metrics to settle
    const imgs = Array.from(container.querySelectorAll('img'));
    await Promise.all(
      imgs.map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete) return resolve();
            img.onload = () => resolve();
            img.onerror = () => resolve();
          })
      )
    );

    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );

    const containerWidthPx = 794;
    const topMarginMm = 10;
    const bottomMarginMm = 13;
    const usableHeightMm = 297 - topMarginMm - bottomMarginMm; // 274mm
    const usablePageHeightPx = (containerWidthPx * usableHeightMm) / 210; // ~1036px

    // Push non-TR `.pdf-keep-together` blocks (summary grids, cards, signatures) to next page if needed
    const keepBlocks = Array.from(
      container.querySelectorAll<HTMLElement>('.pdf-keep-together')
    ).filter((el) => el.tagName !== 'TR');

    let currentPageStart = 0;
    for (const el of keepBlocks) {
      const containerTop = container.getBoundingClientRect().top;
      const rect = el.getBoundingClientRect();
      const relTop = rect.top - containerTop;
      const relBottom = rect.bottom - containerTop;
      const elHeight = rect.height;

      while (relTop >= currentPageStart + usablePageHeightPx - 12) {
        currentPageStart += usablePageHeightPx;
      }

      const pageLimit = currentPageStart + usablePageHeightPx - 12;
      if (relBottom > pageLimit && elHeight < usablePageHeightPx - 24) {
        const nextPageStart = currentPageStart + usablePageHeightPx;
        const pushDown = Math.max(0, nextPageStart - relTop + 4);
        if (pushDown > 0) {
          el.style.marginTop = `${(parseFloat(el.style.marginTop || '0') || 0) + pushDown}px`;
          currentPageStart = nextPageStart;
        }
      }
    }

    const canvas = await html2canvas(container, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      width: containerWidthPx,
      windowWidth: containerWidthPx,
      logging: false,
    });

    sliceCanvasToA4Pdf(canvas, filename, {
      topMarginMm,
      bottomMarginMm,
      showFooter: true,
      footerRef,
      watermarkText: watermarkOptions?.watermarkText,
      watermarkSubtext: watermarkOptions?.watermarkSubtext,
      watermarkTone: watermarkOptions?.watermarkTone,
    });
  } finally {
    document.body.removeChild(container);
  }
}

export async function exportElementAsA4Pdf(
  element: HTMLElement,
  filename: string,
  options?: {
    showFooter?: boolean;
    padding?: string;
    watermarkText?: string;
    watermarkSubtext?: string;
    watermarkTone?: PdfWatermarkTone;
  }
): Promise<void> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const targetPadding = options?.padding || '4px 40px 8px 40px';
  const showFooter = options?.showFooter ?? true;

  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
    windowWidth: 960,
    logging: false,
    onclone: (clonedDoc) => {
      const target = clonedDoc.getElementById(element.id);
      if (target) {
        target.style.width = '794px';
        target.style.maxWidth = '794px';
        target.style.padding = targetPadding;
        target.style.margin = '0';
        target.style.border = 'none';
        target.style.boxShadow = 'none';
        target.style.borderRadius = '0';
        target.style.minHeight = '0';
        target.style.backgroundColor = '#ffffff';
      }

      const styleOverride = clonedDoc.createElement('style');
      styleOverride.textContent = `
        #${element.id} .print-watermark-overlay {
          display: none !important;
        }
        #${element.id} .md\\:grid-cols-3 {
          grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
        }
        #${element.id} .md\\:divide-y-0 > :not(:first-child) {
          border-top-width: 0px !important;
        }
        #${element.id} .md\\:divide-x > :not(:first-child) {
          border-left-width: 1px !important;
        }
        #${element.id} .sm\\:grid-cols-2 {
          grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        }
        #${element.id} .sm\\:grid-cols-3 {
          grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
        }
        #${element.id} .sm\\:divide-y-0 > :not(:first-child) {
          border-top-width: 0px !important;
        }
        #${element.id} .sm\\:divide-x > :not(:first-child) {
          border-left-width: 1px !important;
        }
        #${element.id} .sm\\:flex-row {
          flex-direction: row !important;
        }
        #${element.id} .sm\\:items-center {
          align-items: center !important;
        }
        #${element.id} .sm\\:grid-cols-12 {
          grid-template-columns: repeat(12, minmax(0, 1fr)) !important;
        }
        #${element.id} .sm\\:col-span-7 {
          grid-column: span 7 / span 7 !important;
        }
        #${element.id} .sm\\:col-span-6 {
          grid-column: span 6 / span 6 !important;
        }
        #${element.id} .sm\\:col-span-5 {
          grid-column: span 5 / span 5 !important;
        }
        #${element.id} .sm\\:text-left {
          text-align: left !important;
        }
        #${element.id} .sm\\:text-right {
          text-align: right !important;
        }
        #${element.id} .sm\\:items-end {
          align-items: flex-end !important;
        }
        #${element.id} table {
          min-width: 0 !important;
          width: 100% !important;
        }
      `;
      clonedDoc.head.appendChild(styleOverride);
    },
  });

  const footerBase = filename.replace(/\.pdf$/i, '');
  sliceCanvasToA4Pdf(canvas, filename, {
    topMarginMm: 10,
    bottomMarginMm: showFooter ? 13 : 10,
    showFooter,
    footerRef: footerBase,
    watermarkText: options?.watermarkText,
    watermarkSubtext: options?.watermarkSubtext,
    watermarkTone: options?.watermarkTone,
  });
}

function buildInstitutionalHeaderHtml(
  orgLabel: string,
  subOrgLabel: string,
  languageMode: LanguageMode,
  extraMeta?: string
): string {
  return `
    <div class="pdf-keep-together" style="margin-bottom:16px;">
      <div style="height:4px;background:linear-gradient(90deg,#0f172a 0%,#0f172a 74%,#d97706 74%,#f59e0b 100%);border-radius:2px;margin-bottom:14px;"></div>
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:1.5px solid #0f172a;padding-bottom:12px;">
        <div style="display:flex;align-items:center;gap:11px;">
          <img src="/logo.png" alt="Logo" crossorigin="anonymous" style="width:40px;height:40px;border-radius:50%;object-fit:cover;border:1.5px solid #d97706;flex-shrink:0;" />
          <div>
            <div style="font-size:13px;font-weight:700;color:#0f172a;line-height:1.35;">${escapeHtml(orgLabel)}</div>
            <div style="font-size:10.5px;font-weight:600;color:#475569;margin-top:2px;">${escapeHtml(subOrgLabel)}</div>
            ${extraMeta ? `<div style="font-size:9.5px;color:#64748b;margin-top:3px;font-family:'JetBrains Mono',monospace;">${extraMeta}</div>` : ''}
          </div>
        </div>
        <div style="text-align:right;flex-shrink:0;">
          <div style="font-family:'Moul',serif;font-size:11.5px;color:#0f172a;">${
            languageMode === 'en' ? 'KINGDOM OF CAMBODIA' : 'ព្រះរាជាណាចក្រកម្ពុជា'
          }</div>
          <div style="font-family:'Moul',serif;font-size:9.5px;color:#475569;margin-top:3px;">${
            languageMode === 'en' ? 'NATION · RELIGION · KING' : 'ជាតិ សាសនា ព្រះមហាក្សត្រ'
          }</div>
          <div style="width:48px;height:1.5px;background:#d97706;margin:5px 0 0 auto;"></div>
        </div>
      </div>
    </div>
  `;
}

interface PdfSignatoryOptions {
  digitalSignatureDataUrl?: string;
  officialStampDataUrl?: string;
  signedByName?: string;
  signatoryTitle?: string;
  preparedByName?: string;
}

function buildSignatoryFooterHtml(
  t: (km: string, en: string) => string,
  todayDisplay: string,
  sig?: PdfSignatoryOptions
): string {
  const hasDigitalVisual = Boolean(sig?.digitalSignatureDataUrl || sig?.officialStampDataUrl);
  const stampHtml = sig?.officialStampDataUrl
    ? `<img src="${sig.officialStampDataUrl}" alt="Official Stamp" style="height:64px;width:64px;object-fit:contain;opacity:0.86;transform:rotate(-6deg);" />`
    : '';
  const signatureImgHtml = sig?.digitalSignatureDataUrl
    ? `<img src="${sig.digitalSignatureDataUrl}" alt="Digital Signature" style="height:46px;max-width:145px;object-fit:contain;${
        sig?.officialStampDataUrl ? 'margin-left:-32px;position:relative;z-index:2;' : ''
      }" />`
    : '';

  return `
    <div class="pdf-keep-together" style="margin-top:26px;padding-top:14px;border-top:1px solid #cbd5e1;display:grid;grid-template-columns:1fr 1fr;gap:32px;font-size:10.5px;color:#0f172a;">
      <div style="text-align:center;">
        <div style="font-weight:700;color:#0f172a;">${t('រៀបចំរបាយការណ៍ដោយ', 'Prepared By')}</div>
        <div style="font-size:9.5px;color:#64748b;margin-top:2px;">${escapeHtml(todayDisplay)}</div>
        <div style="height:60px;display:flex;align-items:flex-end;justify-content:center;padding-bottom:4px;">
          ${
            sig?.preparedByName
              ? `<span style="font-size:10.5px;font-weight:600;color:#334155;">${escapeHtml(
                  sig.preparedByName
                )}</span>`
              : ''
          }
        </div>
        <div style="border-top:1px solid #94a3b8;max-width:200px;margin:0 auto;padding-top:4px;font-size:9.5px;color:#475569;">
          ${t('ហត្ថលេខា និងឈ្មោះ', 'Signature & Name')}
        </div>
      </div>
      <div style="text-align:center;">
        <div style="font-weight:700;color:#0f172a;">${t('បានពិនិត្យ និងអនុម័ត', 'Verified & Approved By')}</div>
        <div style="font-size:9.5px;color:#64748b;margin-top:2px;">${escapeHtml(
          sig?.signatoryTitle || t('គណនេយ្យ / ប្រធានអង្គភាព', 'Finance / Department Head')
        )}</div>
        <div style="height:60px;display:flex;align-items:center;justify-content:center;position:relative;">
          ${
            hasDigitalVisual
              ? `<div style="display:inline-flex;align-items:center;justify-content:center;">${stampHtml}${signatureImgHtml}</div>`
              : ''
          }
        </div>
        <div style="border-top:1px solid #94a3b8;max-width:200px;margin:0 auto;padding-top:4px;font-size:9.5px;color:#0f172a;font-weight:${
          sig?.signedByName ? '700' : '400'
        };">
          ${escapeHtml(sig?.signedByName || t('ហត្ថលេខា និងត្រា', 'Signature & Stamp'))}
        </div>
        ${
          hasDigitalVisual
            ? `<div style="font-size:8.5px;color:#047857;margin-top:2px;font-weight:600;">✓ ${t(
                'ហត្ថលេខាឌីជីថល',
                'Digital Signature'
              )} · ${escapeHtml(todayDisplay)}</div>`
            : ''
        }
      </div>
    </div>
  `;
}

export interface PdfPaymentQrOptions {
  paymentQrImageDataUrl?: string;
  paymentQrBankName?: string;
  paymentQrAccountName?: string;
  paymentQrAccountNumber?: string;
  paymentQrAmountLabel?: string;
  paymentQrNote?: string;
}

function buildPaymentQrBlockHtml(
  t: (km: string, en: string) => string,
  qr?: PdfPaymentQrOptions
): string {
  if (!qr?.paymentQrImageDataUrl) return '';
  return `
    <div class="pdf-keep-together" style="margin-top:20px;border:1.5px solid #cbd5e1;border-radius:10px;overflow:hidden;background:#f8fafc;">
      <div style="background:#0f172a;color:#ffffff;padding:7px 14px;display:flex;align-items:center;justify-content:space-between;font-size:10.5px;">
        <span style="font-weight:700;letter-spacing:0.02em;">${t(
          'ស្កេន QR CODE ដើម្បីទូទាត់សងប្រាក់ (SCAN TO REPAY)',
          'SCAN QR CODE TO REPAY'
        )}</span>
        <span style="font-size:9.5px;color:#fbbf24;font-weight:700;">KHQR / BANK TRANSFER</span>
      </div>
      <div style="padding:12px 14px;display:flex;align-items:center;gap:16px;background:#ffffff;">
        <div style="padding:6px;border:1px solid #e2e8f0;border-radius:8px;background:#ffffff;flex-shrink:0;">
          <img src="${qr.paymentQrImageDataUrl}" alt="Repayment QR Code" style="width:108px;height:108px;object-fit:contain;display:block;" />
        </div>
        <div style="flex:1;min-width:0;font-size:10.5px;line-height:1.55;color:#0f172a;">
          <div style="font-size:11.5px;font-weight:700;color:#0f172a;margin-bottom:3px;">
            ${t('ព័ត៌មានគណនីទទួលប្រាក់សងវិញ', 'Repayment Account Details')}
          </div>
          ${
            qr.paymentQrBankName
              ? `<div><span style="color:#64748b;">${t('ធនាគារ / App៖', 'Bank / App:')}</span> <strong>${escapeHtml(
                  qr.paymentQrBankName
                )}</strong></div>`
              : ''
          }
          ${
            qr.paymentQrAccountName
              ? `<div><span style="color:#64748b;">${t('ឈ្មោះគណនី៖', 'Account Name:')}</span> <strong>${escapeHtml(
                  qr.paymentQrAccountName
                )}</strong></div>`
              : ''
          }
          ${
            qr.paymentQrAccountNumber
              ? `<div><span style="color:#64748b;">${t('លេខគណនី៖', 'Account No:')}</span> <strong style="font-family:'JetBrains Mono',monospace;">${escapeHtml(
                  qr.paymentQrAccountNumber
                )}</strong></div>`
              : ''
          }
          ${
            qr.paymentQrAmountLabel
              ? `<div style="margin-top:5px;display:inline-block;padding:4px 9px;border-radius:6px;background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;font-weight:700;font-family:'JetBrains Mono',monospace;font-size:10.5px;">${t(
                  'ទឹកប្រាក់ត្រូវសង៖',
                  'Amount Due:'
                )} ${escapeHtml(qr.paymentQrAmountLabel)}</div>`
              : ''
          }
          <div style="margin-top:5px;font-size:9.5px;color:#64748b;">
            ${escapeHtml(
              qr.paymentQrNote ||
                t(
                  'សូមស្កេន QR Code ខាងឆ្វេងតាមកម្មវិធីធនាគារ (ABA / ACLEDA / Bakong KHQR) ដើម្បីទូទាត់សងប្រាក់។',
                  'Scan the QR code using your mobile banking app (ABA / ACLEDA / Bakong KHQR) to settle repayment.'
                )
            )}
          </div>
        </div>
      </div>
    </div>
  `;
}

interface CombinedPdfParams extends PdfPaymentQrOptions {
  expenses: DailyExpense[];
  missions: MissionOrder[];
  exchangeRate: number;
  organization?: string;
  subOrganization?: string;
  subtitle?: string;
  missionTitle?: string;
  digitalSignatureDataUrl?: string;
  officialStampDataUrl?: string;
  signedByName?: string;
  signatoryTitle?: string;
  preparedByName?: string;
  languageMode?: LanguageMode;
  filename?: string;
}

export async function exportCombinedExpensesPdf({
  expenses,
  missions,
  exchangeRate,
  organization,
  subOrganization,
  subtitle,
  missionTitle,
  digitalSignatureDataUrl,
  officialStampDataUrl,
  signedByName,
  signatoryTitle,
  preparedByName,
  paymentQrImageDataUrl,
  paymentQrBankName,
  paymentQrAccountName,
  paymentQrAccountNumber,
  paymentQrAmountLabel,
  paymentQrNote,
  languageMode = 'bilingual',
  filename,
}: CombinedPdfParams): Promise<void> {
  const t = (km: string, en: string) => tr(languageMode, km, en);
  const orgLabel = formatOrgPresetName(
    organization || t('ព្រះរាជាណាចក្រកម្ពុជា', 'Kingdom of Cambodia'),
    languageMode
  );
  const subOrgLabel = formatOrgPresetName(
    subOrganization || t('ប្រព័ន្ធគ្រប់គ្រងបេសកកម្ម និងចំណាយ', 'Mission & Expense Management System'),
    languageMode
  );
  const subtitleLabel = subtitle || t('របាយការណ៍សរុបការចំណាយរួម', 'Combined Expense Report');
  const safeRate = exchangeRate > 0 ? exchangeRate : 4000;
  const missionMap = new Map<string, MissionOrder>();
  missions.forEach((m) => missionMap.set(m.id, m));

  const sortedExpenses = [...expenses].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const timeCmp = (a.time || '').localeCompare(b.time || '');
    if (timeCmp !== 0) return timeCmp;
    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });

  const totalRiels = sortedExpenses
    .filter((e) => e.currency === 'រៀល')
    .reduce((s, e) => s + e.amount, 0);
  const totalDollars = sortedExpenses
    .filter((e) => e.currency === 'ដុល្លារ')
    .reduce((s, e) => s + e.amount, 0);
  const totalEquivRiels = totalRiels + totalDollars * safeRate;

  // Category aggregation
  const catMap = new Map<string, { riels: number; dollars: number; count: number }>();
  sortedExpenses.forEach((e) => {
    const cur = catMap.get(e.category) || { riels: 0, dollars: 0, count: 0 };
    if (e.currency === 'រៀល') cur.riels += e.amount;
    else cur.dollars += e.amount;
    cur.count += 1;
    catMap.set(e.category, cur);
  });

  const splitSummary = buildPersonSplitSummaries(sortedExpenses, missions, safeRate, languageMode);
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayDisplay = formatPdfDate(todayStr);

  const uniqueCombinedMissionTitles = Array.from(
    new Set(
      sortedExpenses
        .map((e) => (e.missionId ? missionMap.get(e.missionId)?.title : undefined))
        .filter((v): v is string => Boolean(v && v.trim()))
    )
  );
  const resolvedCombinedMissionTitle =
    missionTitle ||
    (uniqueCombinedMissionTitles.length > 0
      ? uniqueCombinedMissionTitles.join(' · ')
      : t('ចំណាយទូទៅប្រចាំថ្ងៃ', 'General Daily Expenses'));
  const combinedTotalEquivUsd = totalEquivRiels / safeRate;

  const categoryRowsHtml = Array.from(catMap.entries())
    .map(
      ([cat, v], idx) => `
        <tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};border-bottom:1px solid #e2e8f0;">
          <td style="padding:7px 10px;font-weight:600;color:#0f172a;">${escapeHtml(
            getCategoryLabel(cat as ExpenseCategory, languageMode)
          )}</td>
          <td style="padding:7px 10px;text-align:center;font-family:'JetBrains Mono',monospace;color:#475569;">${v.count}</td>
          <td style="padding:7px 10px;text-align:right;font-family:'JetBrains Mono',monospace;color:#0f172a;">${formatKhr(v.riels)}</td>
          <td style="padding:7px 10px;text-align:right;font-family:'JetBrains Mono',monospace;color:#0f172a;">${formatUsd(v.dollars)}</td>
          <td style="padding:7px 10px;text-align:right;font-family:'JetBrains Mono',monospace;font-weight:700;color:#0f172a;">${formatKhr(
            v.riels + v.dollars * safeRate
          )}</td>
        </tr>
      `
    )
    .join('');

  const splitOverviewHtml =
    splitSummary.people.length > 0
      ? `
        <div class="pdf-keep-together" style="margin-top:20px;">
          <h2 style="font-size:11.5px;font-weight:700;color:#0f172a;margin:0 0 8px 0;padding-bottom:5px;border-bottom:1.5px solid #0f172a;letter-spacing:0.02em;text-transform:uppercase;">
            ${t(
              '២. សង្ខេបការបែងចែកចំណាយតាមឈ្មោះមនុស្សម្នាក់ៗ',
              '2. Split Expense Summary by Person'
            )}
          </h2>
          <table style="width:100%;border-collapse:collapse;font-size:10.5px;">
            <thead>
              <tr style="background:#0f172a;color:#ffffff;">
                <th style="padding:7px 8px;text-align:center;width:32px;font-weight:600;">${t('ល.រ', 'No.')}</th>
                <th style="padding:7px 8px;text-align:left;font-weight:600;">${t('ឈ្មោះ', 'Name')}</th>
                <th style="padding:7px 8px;text-align:center;font-weight:600;">${t('វិក្កយបត្រ', 'Bills')}</th>
                <th style="padding:7px 8px;text-align:right;font-weight:600;">${t('ចំណែកត្រូវគិត (រៀល)', 'Share (KHR)')}</th>
                <th style="padding:7px 8px;text-align:right;font-weight:600;">${t('ចំណែកត្រូវគិត ($)', 'Share (USD)')}</th>
                ${
                  splitSummary.hasAnyPayer
                    ? `<th style="padding:7px 8px;text-align:right;font-weight:600;">${t('បានចេញមុន', 'Paid Upfront')}</th>
                       <th style="padding:7px 8px;text-align:right;font-weight:600;">${t('សមតុល្យសុទ្ធ', 'Net Balance')}</th>`
                    : ''
                }
              </tr>
            </thead>
            <tbody>
              ${splitSummary.people
                .map((p, idx) => {
                  const paidParts = [
                    p.paidRiels > 0 ? formatKhr(p.paidRiels) : '',
                    p.paidDollars > 0 ? formatUsd(p.paidDollars) : '',
                  ]
                    .filter(Boolean)
                    .join(' + ');
                  const netEquiv = p.netRiels + p.netDollars * safeRate;
                  const netColor = netEquiv > 0 ? '#047857' : netEquiv < 0 ? '#b91c1c' : '#047857';
                  const netText =
                    (p.netRiels !== 0 ? formatKhr(p.netRiels) : '') +
                    (p.netRiels !== 0 && p.netDollars !== 0 ? ' / ' : '') +
                    (p.netDollars !== 0 ? formatUsd(p.netDollars) : '');
                  const settledText = netText || t('ទូទាត់រួច', 'Cleared');
                  return `
                    <tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};border-bottom:1px solid #e2e8f0;">
                      <td style="padding:7px 8px;text-align:center;font-family:'JetBrains Mono',monospace;color:#64748b;">${idx + 1}</td>
                      <td style="padding:7px 8px;font-weight:700;color:#0f172a;">${escapeHtml(p.name)}</td>
                      <td style="padding:7px 8px;text-align:center;font-family:'JetBrains Mono',monospace;color:#475569;">${p.billCount}</td>
                      <td style="padding:7px 8px;text-align:right;font-family:'JetBrains Mono',monospace;">${
                        p.shareRiels > 0 ? formatKhr(p.shareRiels) : '—'
                      }</td>
                      <td style="padding:7px 8px;text-align:right;font-family:'JetBrains Mono',monospace;">${
                        p.shareDollars > 0 ? formatUsd(p.shareDollars) : '—'
                      }</td>
                      ${
                        splitSummary.hasAnyPayer
                          ? `<td style="padding:7px 8px;text-align:right;font-family:'JetBrains Mono',monospace;">${
                              paidParts || '—'
                            }</td>
                             <td style="padding:7px 8px;text-align:right;font-family:'JetBrains Mono',monospace;font-weight:700;color:${netColor};">${
                              settledText
                            }</td>`
                          : ''
                      }
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `
      : '';

  const ledgerRowsHtml = sortedExpenses
    .map((exp, idx) => {
      const m = exp.missionId ? missionMap.get(exp.missionId) : undefined;
      const sourceLabel = m ? m.title : t('ចំណាយទូទៅ', 'General');
      const splitCount = Math.max(2, exp.splitCount || 0, exp.splitWith?.length || 0);
      const customSplit = hasCustomSplitAmounts(exp);
      const splitListText = exp.splitWith?.length
        ? customSplit
          ? exp.splitWith
              .map((n) => `${n} (${formatMoney(getExpensePersonShare(exp, n), exp.currency)})`)
              .join(', ')
          : exp.splitWith.join(', ')
        : '';
      const splitNote = exp.isSplit
        ? `<div style="font-size:9px;color:#0369a1;margin-top:2px;">${t('ចែក', 'Split')} ${splitCount} ${t('នាក់', 'ppl')}${
            customSplit
              ? t(' (កំណត់តាមម្នាក់ៗ)', ' (Custom)')
              : ` (${formatMoney(exp.amount / splitCount, exp.currency)}/${t('ម្នាក់', 'ea')})`
          }${splitListText ? ` · ${escapeHtml(splitListText)}` : ''}${
            exp.paidBy ? ` · ${t('ចេញមុន៖', 'Paid by:')} ${escapeHtml(exp.paidBy)}` : ''
          } · ${exp.isSettled ? t('✓ ទូទាត់រួច', '✓ Cleared') : t('រង់ចាំទូទាត់', 'Pending')}</div>`
        : '';

      const locationMeta = [
        exp.province ? formatProvinceName(exp.province, languageMode) : '',
        exp.province && exp.district
          ? formatDistrictName(exp.province, exp.district, languageMode)
          : exp.district || '',
        exp.location ? getLocationPresetLabel(exp.location, languageMode) : '',
      ]
        .filter(Boolean)
        .join(' · ');
      return `
        <tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};border-bottom:1px solid #e2e8f0;">
          <td style="padding:6px 7px;text-align:center;font-family:'JetBrains Mono',monospace;color:#64748b;">${idx + 1}</td>
          <td style="padding:6px 7px;white-space:nowrap;font-family:'JetBrains Mono',monospace;color:#334155;">${escapeHtml(
            formatPdfDate(exp.date)
          )}${exp.time ? `<div style="font-size:8.5px;color:#64748b;margin-top:1px;">${escapeHtml(exp.time)}</div>` : ''}</td>
          <td style="padding:6px 7px;white-space:nowrap;font-weight:500;color:#1e293b;">${escapeHtml(
            getCategoryLabel(exp.category, languageMode)
          )}</td>
          <td style="padding:6px 7px;">
            <div style="font-weight:600;color:#0f172a;">${escapeHtml(exp.description)}</div>
            <div style="font-size:9px;color:#64748b;margin-top:1px;">${escapeHtml(sourceLabel)}${
        locationMeta ? ` · ${escapeHtml(locationMeta)}` : ''
      }${exp.receiptNote ? ` · ${escapeHtml(exp.receiptNote)}` : ''}</div>
            ${splitNote}
          </td>
          <td style="padding:6px 7px;text-align:right;font-family:'JetBrains Mono',monospace;white-space:nowrap;color:#0f172a;">${
            exp.currency === 'រៀល' ? formatKhr(exp.amount) : '—'
          }</td>
          <td style="padding:6px 7px;text-align:right;font-family:'JetBrains Mono',monospace;white-space:nowrap;color:#0f172a;">${
            exp.currency === 'ដុល្លារ' ? formatUsd(exp.amount) : '—'
          }</td>
        </tr>
      `;
    })
    .join('');

  const html = `
    <div style="font-size:11px;line-height:1.5;color:#0f172a;">
      ${buildInstitutionalHeaderHtml(orgLabel, subOrgLabel, languageMode)}

      <div class="pdf-keep-together" style="text-align:center;margin-bottom:16px;">
        <h1 style="font-family:'Moul',serif;font-size:15px;margin:0;color:#0f172a;">${escapeHtml(subtitleLabel)}</h1>
        <div style="font-size:11px;font-weight:700;color:#0f172a;margin-top:5px;">
          ${t('បេសកកម្ម៖', 'Mission:')} <span style="color:#b45309;">${escapeHtml(resolvedCombinedMissionTitle)}</span>
        </div>
        <div style="width:52px;height:2px;background:#0f172a;margin:7px auto 0;"></div>
        <div style="font-size:10.5px;color:#475569;margin-top:6px;">
          ${t(
            `កាលបរិច្ឆេទនាំចេញ៖ ${todayDisplay} · ចំនួនប្រតិបត្តិការ៖ ${sortedExpenses.length} · អត្រាប្តូរប្រាក់៖ $1 = ${safeRate.toLocaleString()} ៛`,
            `Exported: ${todayDisplay} · Entries: ${sortedExpenses.length} · Exchange Rate: $1 = ${safeRate.toLocaleString()} KHR`
          )}
        </div>
      </div>

      <div class="pdf-keep-together" style="display:grid;grid-template-columns:repeat(3,1fr);border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;margin-bottom:18px;">
        <div style="padding:11px 14px;background:#ffffff;border-right:1px solid #e2e8f0;">
          <div style="font-size:9.5px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.03em;">${t('សរុបជា រៀល', 'Total (KHR)')}</div>
          <div style="font-size:15.5px;font-weight:700;font-family:'JetBrains Mono',monospace;color:#0f172a;margin-top:4px;">${formatKhr(
            totalRiels
          )}</div>
        </div>
        <div style="padding:11px 14px;background:#ffffff;border-right:1px solid #e2e8f0;">
          <div style="font-size:9.5px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.03em;">${t('សរុបជា ដុល្លារ', 'Total (USD)')}</div>
          <div style="font-size:15.5px;font-weight:700;font-family:'JetBrains Mono',monospace;color:#0f172a;margin-top:4px;">${formatUsd(
            totalDollars
          )}</div>
          ${
            totalDollars === 0 && combinedTotalEquivUsd > 0
              ? `<div style="font-size:9.5px;color:#047857;font-family:'JetBrains Mono',monospace;margin-top:2px;">${t(
                  'សមមូល៖',
                  'Equiv.:'
                )} ${formatUsd(combinedTotalEquivUsd)}</div>`
              : ''
          }
        </div>
        <div style="padding:11px 14px;background:#f0fdf4;">
          <div style="font-size:9.5px;font-weight:700;color:#047857;text-transform:uppercase;letter-spacing:0.03em;">${t('សមមូលរួមសរុប', 'Total Equivalent')}</div>
          <div style="font-size:15.5px;font-weight:700;color:#065f46;font-family:'JetBrains Mono',monospace;margin-top:4px;">${formatKhr(
            totalEquivRiels
          )}</div>
          <div style="font-size:10.5px;font-weight:700;color:#047857;font-family:'JetBrains Mono',monospace;margin-top:1px;">${formatUsd(
            combinedTotalEquivUsd
          )}</div>
        </div>
      </div>

      <div class="pdf-keep-together">
        <h2 style="font-size:11.5px;font-weight:700;color:#0f172a;margin:0 0 8px 0;padding-bottom:5px;border-bottom:1.5px solid #0f172a;letter-spacing:0.02em;text-transform:uppercase;">
          ${t('១. សង្ខេបការចំណាយតាមប្រភេទ', '1. Summary by Category')}
        </h2>
        <table style="width:100%;border-collapse:collapse;font-size:10.5px;">
          <thead>
            <tr style="background:#0f172a;color:#ffffff;">
              <th style="padding:7px 10px;text-align:left;font-weight:600;">${t('ប្រភេទចំណាយ', 'Category')}</th>
              <th style="padding:7px 10px;text-align:center;font-weight:600;">${t('ចំនួន', 'Count')}</th>
              <th style="padding:7px 10px;text-align:right;font-weight:600;">${t('រៀល', 'KHR')}</th>
              <th style="padding:7px 10px;text-align:right;font-weight:600;">${t('ដុល្លារ', 'USD')}</th>
              <th style="padding:7px 10px;text-align:right;font-weight:600;">${t('សមមូលរួម', 'Total Equiv.')}</th>
            </tr>
          </thead>
          <tbody>
            ${categoryRowsHtml}
          </tbody>
          <tfoot>
            <tr style="background:#f1f5f9;border-top:2px solid #0f172a;border-bottom:2px solid #0f172a;font-weight:700;color:#0f172a;">
              <td style="padding:7px 10px;">${t('សរុបរួម', 'Total')}</td>
              <td style="padding:7px 10px;text-align:center;font-family:'JetBrains Mono',monospace;">${sortedExpenses.length}</td>
              <td style="padding:7px 10px;text-align:right;font-family:'JetBrains Mono',monospace;">${formatKhr(totalRiels)}</td>
              <td style="padding:7px 10px;text-align:right;font-family:'JetBrains Mono',monospace;">${formatUsd(totalDollars)}</td>
              <td style="padding:7px 10px;text-align:right;font-family:'JetBrains Mono',monospace;">${formatKhr(totalEquivRiels)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      ${splitOverviewHtml}

      <div style="margin-top:20px;">
        <h2 class="pdf-keep-together" style="font-size:11.5px;font-weight:700;color:#0f172a;margin:0 0 8px 0;padding-bottom:5px;border-bottom:1.5px solid #0f172a;letter-spacing:0.02em;text-transform:uppercase;">
          ${
            splitSummary.people.length > 0
              ? t('៣. បញ្ជីលម្អិតការចំណាយទាំងអស់', '3. Itemized Expense Ledger')
              : t('២. បញ្ជីលម្អិតការចំណាយទាំងអស់', '2. Itemized Expense Ledger')
          }
        </h2>
        <table style="width:100%;border-collapse:collapse;font-size:10px;">
          <thead>
            <tr style="background:#0f172a;color:#ffffff;">
              <th style="padding:7px;text-align:center;width:28px;font-weight:600;">${t('ល.រ', 'No.')}</th>
              <th style="padding:7px;text-align:left;font-weight:600;">${t('កាលបរិច្ឆេទ', 'Date')}</th>
              <th style="padding:7px;text-align:left;font-weight:600;">${t('ប្រភេទ', 'Category')}</th>
              <th style="padding:7px;text-align:left;font-weight:600;">${t('បរិយាយ & ការបែងចែក', 'Description & Split')}</th>
              <th style="padding:7px;text-align:right;font-weight:600;">${t('រៀល', 'KHR')}</th>
              <th style="padding:7px;text-align:right;font-weight:600;">${t('ដុល្លារ', 'USD')}</th>
            </tr>
          </thead>
          <tbody>
            ${ledgerRowsHtml}
          </tbody>
          <tfoot>
            <tr style="background:#f1f5f9;border-top:2px solid #0f172a;border-bottom:2px solid #0f172a;font-weight:700;color:#0f172a;">
              <td colspan="4" style="padding:7px 8px;text-align:right;">${t('សរុបរួម', 'Grand Total')}</td>
              <td style="padding:7px 8px;text-align:right;font-family:'JetBrains Mono',monospace;">${formatKhr(
                totalRiels
              )}</td>
              <td style="padding:7px 8px;text-align:right;font-family:'JetBrains Mono',monospace;">${formatUsd(
                totalDollars
              )}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      ${buildPaymentQrBlockHtml(t, {
        paymentQrImageDataUrl,
        paymentQrBankName,
        paymentQrAccountName,
        paymentQrAccountNumber,
        paymentQrAmountLabel,
        paymentQrNote,
      })}

      ${buildSignatoryFooterHtml(t, todayDisplay, {
        digitalSignatureDataUrl,
        officialStampDataUrl,
        signedByName,
        signatoryTitle,
        preparedByName,
      })}
    </div>
  `;

  const resolvedName = filename || `combined-expenses-${todayStr}.pdf`;
  await renderHtmlToA4Pdf(html, resolvedName, resolvedName.replace(/\.pdf$/i, ''));
}

interface PerPersonPdfParams extends PdfPaymentQrOptions {
  expenses: DailyExpense[];
  missions: MissionOrder[];
  exchangeRate: number;
  organization?: string;
  subOrganization?: string;
  subtitle?: string;
  missionTitle?: string;
  digitalSignatureDataUrl?: string;
  officialStampDataUrl?: string;
  signedByName?: string;
  signatoryTitle?: string;
  preparedByName?: string;
  filterPersonName?: string;
  languageMode?: LanguageMode;
  filename?: string;
  watermarkText?: string;
  watermarkSubtext?: string;
  watermarkTone?: PdfWatermarkTone;
}

export async function exportPerPersonSplitPdf({
  expenses,
  missions,
  exchangeRate,
  organization,
  subOrganization,
  subtitle,
  missionTitle,
  digitalSignatureDataUrl,
  officialStampDataUrl,
  signedByName,
  signatoryTitle,
  preparedByName,
  paymentQrImageDataUrl,
  paymentQrBankName,
  paymentQrAccountName,
  paymentQrAccountNumber,
  paymentQrAmountLabel,
  paymentQrNote,
  filterPersonName,
  languageMode = 'bilingual',
  filename,
  watermarkText,
  watermarkSubtext,
  watermarkTone,
}: PerPersonPdfParams): Promise<void> {
  const t = (km: string, en: string) => tr(languageMode, km, en);
  const orgLabel = formatOrgPresetName(
    organization || t('ព្រះរាជាណាចក្រកម្ពុជា', 'Kingdom of Cambodia'),
    languageMode
  );
  const subOrgLabel = formatOrgPresetName(
    subOrganization || t('ប្រព័ន្ធគ្រប់គ្រងបេសកកម្ម និងចំណាយ', 'Mission & Expense Management System'),
    languageMode
  );
  const subtitleLabel =
    subtitle ||
    t('របាយការណ៍បែងចែកការចំណាយតាមឈ្មោះមនុស្សម្នាក់ៗ', 'Per-Person Split Expense & Settlement Report');
  const safeRate = exchangeRate > 0 ? exchangeRate : 4000;
  const missionMap = new Map<string, MissionOrder>();
  missions.forEach((m) => missionMap.set(m.id, m));
  const splitSummary = buildPersonSplitSummaries(expenses, missions, safeRate, languageMode);
  const targetPeople = filterPersonName
    ? splitSummary.people.filter((p) => p.name === filterPersonName)
    : splitSummary.people;

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayDisplay = formatPdfDate(todayStr);

  // Deduplicate split bills across target people for grand totals and mission names
  const uniqueSplitBillsMap = new Map<string, DailyExpense>();
  targetPeople.forEach((person) => {
    person.items.forEach((it) => {
      uniqueSplitBillsMap.set(it.expense.id, it.expense);
    });
  });
  const uniqueSplitBills = Array.from(uniqueSplitBillsMap.values());
  const uniqueSplitMissionTitles = Array.from(
    new Set(
      uniqueSplitBills
        .map((e) => (e.missionId ? missionMap.get(e.missionId)?.title : undefined))
        .filter((v): v is string => Boolean(v && v.trim()))
    )
  );
  const resolvedSplitMissionTitle =
    missionTitle ||
    (uniqueSplitMissionTitles.length > 0
      ? uniqueSplitMissionTitles.join(' · ')
      : t('ចំណាយទូទៅប្រចាំថ្ងៃ', 'General Daily Expenses'));

  const splitBillsTotalRiels = uniqueSplitBills
    .filter((e) => e.currency === 'រៀល')
    .reduce((sum, e) => sum + e.amount, 0);
  const splitBillsTotalDollars = uniqueSplitBills
    .filter((e) => e.currency === 'ដុល្លារ')
    .reduce((sum, e) => sum + e.amount, 0);
  const splitBillsEquivRiels = splitBillsTotalRiels + splitBillsTotalDollars * safeRate;
  const splitBillsEquivUsd = splitBillsEquivRiels / safeRate;

  const totalOverviewHtml =
    uniqueSplitBills.length > 0
      ? `
        <div class="pdf-keep-together" style="display:grid;grid-template-columns:repeat(3,1fr);border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;margin-bottom:18px;">
          <div style="padding:10px 14px;background:#ffffff;border-right:1px solid #e2e8f0;">
            <div style="font-size:9.5px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.03em;">${t('សរុបលុយរៀល', 'Total (KHR)')}</div>
            <div style="font-size:15px;font-weight:700;font-family:'JetBrains Mono',monospace;color:#0f172a;margin-top:3px;">${formatKhr(
              splitBillsTotalRiels
            )}</div>
          </div>
          <div style="padding:10px 14px;background:#ffffff;border-right:1px solid #e2e8f0;">
            <div style="font-size:9.5px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.03em;">${t('សរុបលុយដុល្លារ', 'Total (USD)')}</div>
            <div style="font-size:15px;font-weight:700;font-family:'JetBrains Mono',monospace;color:#047857;margin-top:3px;">${formatUsd(
              splitBillsTotalDollars > 0 ? splitBillsTotalDollars : splitBillsEquivUsd
            )}</div>
            ${
              splitBillsTotalDollars === 0 && splitBillsEquivUsd > 0
                ? `<div style="font-size:9px;color:#64748b;margin-top:1px;">${t('សមមូលពីប្រាក់រៀល', 'Equivalent in USD')}</div>`
                : ''
            }
          </div>
          <div style="padding:10px 14px;background:#f0fdf4;">
            <div style="font-size:9.5px;font-weight:700;color:#047857;text-transform:uppercase;letter-spacing:0.03em;">${t('សមមូលសរុបរួម', 'Total Equivalent')}</div>
            <div style="font-size:14.5px;font-weight:700;color:#065f46;font-family:'JetBrains Mono',monospace;margin-top:3px;">${formatKhr(
              splitBillsEquivRiels
            )}</div>
            <div style="font-size:10.5px;font-weight:700;color:#047857;font-family:'JetBrains Mono',monospace;margin-top:1px;">${formatUsd(
              splitBillsEquivUsd
            )}</div>
          </div>
        </div>
      `
      : '';

  const summaryTableHtml =
    targetPeople.length > 1
      ? `
      <div class="pdf-keep-together" style="margin-bottom:20px;">
        <h2 style="font-size:11.5px;font-weight:700;color:#0f172a;margin:0 0 8px 0;padding-bottom:5px;border-bottom:1.5px solid #0f172a;letter-spacing:0.02em;text-transform:uppercase;">
          ${t(
            'តារាងសង្ខេបរួម — ចំណែកត្រូវគិតសម្រាប់មនុស្សម្នាក់ៗ',
            'Overview — Individual Split Shares & Settlement'
          )}
        </h2>
        <table style="width:100%;border-collapse:collapse;font-size:10.5px;">
          <thead>
            <tr style="background:#0f172a;color:#ffffff;">
              <th style="padding:7px 8px;text-align:center;width:30px;font-weight:600;">${t('ល.រ', 'No.')}</th>
              <th style="padding:7px 8px;text-align:left;font-weight:600;">${t('ឈ្មោះ', 'Name')}</th>
              <th style="padding:7px 8px;text-align:center;font-weight:600;">${t('លើកចូលរួម', 'Bills')}</th>
              <th style="padding:7px 8px;text-align:right;font-weight:600;">${t('ចំណែក (រៀល)', 'Share (KHR)')}</th>
              <th style="padding:7px 8px;text-align:right;font-weight:600;">${t('ចំណែក ($)', 'Share (USD)')}</th>
              ${
                splitSummary.hasAnyPayer
                  ? `<th style="padding:7px 8px;text-align:right;font-weight:600;">${t('បានចេញមុន', 'Paid Upfront')}</th>
                     <th style="padding:7px 8px;text-align:right;font-weight:600;">${t('សមតុល្យទូទាត់', 'Net Balance')}</th>`
                  : ''
              }
            </tr>
          </thead>
          <tbody>
            ${targetPeople
              .map((p, idx) => {
                const paidParts = [
                  p.paidRiels > 0 ? formatKhr(p.paidRiels) : '',
                  p.paidDollars > 0 ? formatUsd(p.paidDollars) : '',
                ]
                  .filter(Boolean)
                  .join(' + ');
                const netEquiv = p.netRiels + p.netDollars * safeRate;
                const netLabel =
                  netEquiv > 0
                    ? t('ត្រូវទទួលវិញ ', 'Receives ')
                    : netEquiv < 0
                    ? t('ត្រូវបង់ ', 'Owes ')
                    : '';
                const netColor = netEquiv > 0 ? '#047857' : netEquiv < 0 ? '#b91c1c' : '#334155';
                const netText = [
                  p.netRiels !== 0 ? formatKhr(p.netRiels) : '',
                  p.netDollars !== 0 ? formatUsd(p.netDollars) : '',
                ]
                  .filter(Boolean)
                  .join(' / ');

                return `
                  <tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};border-bottom:1px solid #e2e8f0;">
                    <td style="padding:7px 8px;text-align:center;font-family:'JetBrains Mono',monospace;color:#64748b;">${idx + 1}</td>
                    <td style="padding:7px 8px;font-weight:700;color:#0f172a;">${escapeHtml(p.name)}</td>
                    <td style="padding:7px 8px;text-align:center;font-family:'JetBrains Mono',monospace;color:#475569;">${p.billCount}</td>
                    <td style="padding:7px 8px;text-align:right;font-family:'JetBrains Mono',monospace;">${
                      p.shareRiels > 0 ? formatKhr(p.shareRiels) : '—'
                    }</td>
                    <td style="padding:7px 8px;text-align:right;font-family:'JetBrains Mono',monospace;">${
                      p.shareDollars > 0 ? formatUsd(p.shareDollars) : '—'
                    }</td>
                    ${
                      splitSummary.hasAnyPayer
                        ? `<td style="padding:7px 8px;text-align:right;font-family:'JetBrains Mono',monospace;">${
                            paidParts || '—'
                          }</td>
                           <td style="padding:7px 8px;text-align:right;font-family:'JetBrains Mono',monospace;font-weight:700;color:${netColor};">${netLabel}${
                            netText || '0'
                          }</td>`
                        : ''
                    }
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `
      : '';

  const individualCardsHtml =
    targetPeople.length > 0
      ? targetPeople
          .map((p, personIdx) => {
            const paidParts = [
              p.paidRiels > 0 ? formatKhr(p.paidRiels) : '',
              p.paidDollars > 0 ? formatUsd(p.paidDollars) : '',
            ]
              .filter(Boolean)
              .join(' + ');

            const shareParts = [
              p.shareRiels > 0 ? formatKhr(p.shareRiels) : '',
              p.shareDollars > 0 ? formatUsd(p.shareDollars) : '',
            ]
              .filter(Boolean)
              .join(' + ');

            const netEquiv = p.netRiels + p.netDollars * safeRate;
            const netStatus =
              netEquiv > 0
                ? t('ត្រូវទទួលប្រាក់វិញ', 'Receives')
                : netEquiv < 0
                ? t('ត្រូវបង់បន្ថែម', 'Owes')
                : t('ទូទាត់រួច & សម្អាតប្រាក់', 'Settled & Cleared');
            const netBg =
              netEquiv > 0 ? '#f0fdf4' : netEquiv < 0 ? '#fef2f2' : '#f0fdf4';
            const netColor =
              netEquiv > 0 ? '#047857' : netEquiv < 0 ? '#b91c1c' : '#047857';
            const netAmounts = [
              p.netRiels !== 0 ? formatKhr(Math.abs(p.netRiels)) : '',
              p.netDollars !== 0 ? formatUsd(Math.abs(p.netDollars)) : '',
            ]
              .filter(Boolean)
              .join(' + ');

            const paidEquivUsd = (p.paidRiels + p.paidDollars * safeRate) / safeRate;
            const netEquivUsd = Math.abs(netEquiv) / safeRate;
            const shareEquivUsd = p.totalShareEquiv / safeRate;

            const billSumRiels = p.items
              .filter((it) => it.expense.currency === 'រៀល')
              .reduce((sum, it) => sum + it.expense.amount, 0);
            const billSumDollars = p.items
              .filter((it) => it.expense.currency === 'ដុល្លារ')
              .reduce((sum, it) => sum + it.expense.amount, 0);
            const billSumEquivUsd = (billSumRiels + billSumDollars * safeRate) / safeRate;

            const billTotalLabel = [
              billSumRiels > 0 ? formatKhr(billSumRiels) : '',
              billSumDollars > 0 ? formatUsd(billSumDollars) : '',
            ]
              .filter(Boolean)
              .join(' + ');

            const itemRowsHtml = p.items
              .map((item, idx) => {
                const exp = item.expense;
                const locationMeta = [
                  exp.province ? formatProvinceName(exp.province, languageMode) : '',
                  exp.province && exp.district
                    ? formatDistrictName(exp.province, exp.district, languageMode)
                    : exp.district || '',
                  exp.location ? getLocationPresetLabel(exp.location, languageMode) : '',
                ]
                  .filter(Boolean)
                  .join(' · ');
                return `
                  <tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};border-bottom:1px solid #e2e8f0;">
                    <td style="padding:5.5px 6px;text-align:center;font-family:'JetBrains Mono',monospace;color:#64748b;">${idx + 1}</td>
                    <td style="padding:5.5px 6px;font-family:'JetBrains Mono',monospace;white-space:nowrap;color:#334155;">${escapeHtml(
                      formatPdfDate(exp.date)
                    )}${exp.time ? `<div style="font-size:8.5px;color:#64748b;">${escapeHtml(exp.time)}</div>` : ''}</td>
                    <td style="padding:5.5px 6px;">
                      <div style="font-weight:600;color:#0f172a;">${escapeHtml(exp.description)}</div>
                      <div style="font-size:9px;color:#64748b;margin-top:2px;line-height:1.45;">
                        <div>${escapeHtml(getCategoryLabel(exp.category, languageMode))} · ${escapeHtml(item.missionLabel)}${
                          locationMeta ? ` · ${escapeHtml(locationMeta)}` : ''
                        }</div>
                        <div>${
                          exp.paidBy
                            ? `${t('ចេញមុន៖', 'Paid by:')} <strong style="color:#0f172a;">${escapeHtml(exp.paidBy)}</strong> · `
                            : ''
                        }${
                          item.isSettledForPerson
                            ? `<span style="color:#047857;font-weight:600;">${t('✓ ទូទាត់រួច', '✓ Cleared')}</span>`
                            : `<span style="color:#b45309;font-weight:600;">${t('មិនទាន់ទូទាត់', 'Pending')}</span>`
                        }</div>
                      </div>
                    </td>
                    <td style="padding:5.5px 6px;text-align:right;font-family:'JetBrains Mono',monospace;white-space:nowrap;">${formatMoney(
                      exp.amount,
                      exp.currency
                    )}</td>
                    <td style="padding:5.5px 6px;text-align:center;color:#475569;">${
                      item.splitCount
                    } ${t('នាក់', 'ppl')}</td>
                    <td style="padding:5.5px 6px;text-align:right;font-family:'JetBrains Mono',monospace;font-weight:700;color:#0369a1;white-space:nowrap;">${
                      item.shareAmount > 0 ? formatMoney(item.shareAmount, exp.currency) : '—'
                    }</td>
                  </tr>
                `;
              })
              .join('');

            return `
              <div class="pdf-keep-together" style="border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;margin-bottom:16px;background:#ffffff;">
                <div style="display:flex;justify-content:space-between;align-items:center;background:#f8fafc;border-bottom:1px solid #e2e8f0;padding:10px 14px;">
                  <div>
                    <div style="font-size:13px;font-weight:700;color:#0f172a;">
                      ${personIdx + 1}. ${escapeHtml(p.name)}
                    </div>
                    <div style="font-size:10px;color:#64748b;margin-top:2px;">
                      ${t(
                        `ចូលរួម ${p.billCount} ប្រតិបត្តិការ · សមមូលចំណែក៖ ${formatKhr(p.totalShareEquiv)} (${formatUsd(shareEquivUsd)})`,
                        `${p.billCount} bill(s) · Share Equiv.: ${formatKhr(p.totalShareEquiv)} (${formatUsd(shareEquivUsd)})`
                      )}
                    </div>
                  </div>
                  <div style="text-align:right;">
                    <div style="font-size:9.5px;font-weight:600;color:#64748b;text-transform:uppercase;">${t('ចំណែកសរុបត្រូវគិត', 'Total Share')}</div>
                    <div style="font-size:13.5px;font-weight:700;font-family:'JetBrains Mono',monospace;color:#0369a1;margin-top:2px;">
                      ${shareParts || '0 ៛'}
                    </div>
                    <div style="font-size:10px;font-weight:700;font-family:'JetBrains Mono',monospace;color:#047857;margin-top:1px;">
                      ≈ ${formatUsd(shareEquivUsd)}
                    </div>
                  </div>
                </div>

                <div style="padding:10px 14px;">
                  ${
                    splitSummary.hasAnyPayer
                      ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;font-size:10.5px;">
                          <div style="background:#f8fafc;border:1px solid #e2e8f0;padding:7px 10px;border-radius:6px;">
                            <span style="color:#475569;">${t('បានចេញប្រាក់មុនសរុប៖ ', 'Total Paid Upfront: ')}</span>
                            <strong style="font-family:'JetBrains Mono',monospace;color:#0f172a;">${
                              paidParts || '0'
                            }</strong>
                            ${
                              paidEquivUsd > 0 && p.paidDollars === 0
                                ? ` <span style="font-size:9.5px;color:#047857;font-family:'JetBrains Mono',monospace;">(${formatUsd(
                                    paidEquivUsd
                                  )})</span>`
                                : ''
                            }
                          </div>
                          <div style="background:${netBg};border:1px solid #e2e8f0;padding:7px 10px;border-radius:6px;color:${netColor};">
                            <span>${netStatus}: </span>
                            <strong style="font-family:'JetBrains Mono',monospace;">${
                              netAmounts || '0'
                            }</strong>
                            ${
                              netEquivUsd > 0 && p.netDollars === 0
                                ? ` <span style="font-size:9.5px;font-family:'JetBrains Mono',monospace;">(${formatUsd(
                                    netEquivUsd
                                  )})</span>`
                                : ''
                            }
                          </div>
                        </div>`
                      : ''
                  }

                  <table style="width:100%;border-collapse:collapse;font-size:10px;">
                    <thead>
                      <tr style="background:#1e293b;color:#ffffff;">
                        <th style="padding:6px;text-align:center;width:28px;font-weight:600;">${t('ល.រ', 'No.')}</th>
                        <th style="padding:6px;text-align:left;font-weight:600;">${t('កាលបរិច្ឆេទ', 'Date')}</th>
                        <th style="padding:6px;text-align:left;font-weight:600;">${t('បរិយាយការចំណាយ', 'Expense Description')}</th>
                        <th style="padding:6px;text-align:right;font-weight:600;">${t('វិក្កយបត្រពេញ', 'Full Bill')}</th>
                        <th style="padding:6px;text-align:center;font-weight:600;">${t('ចែក', 'Split')}</th>
                        <th style="padding:6px;text-align:right;font-weight:600;">${t('ចំណែករបស់គាត់', 'Person Share')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${itemRowsHtml}
                    </tbody>
                    <tfoot>
                      <tr style="background:#f1f5f9;border-top:1.5px solid #0f172a;font-weight:700;color:#0f172a;">
                        <td colspan="3" style="padding:6px;text-align:right;">${t('សរុបរួម (រៀល & ដុល្លារ)', 'Total (KHR & USD)')}</td>
                        <td style="padding:6px;text-align:right;font-family:'JetBrains Mono',monospace;white-space:nowrap;">
                          <div>${billTotalLabel || '0 ៛'}</div>
                          <div style="font-size:9px;color:#047857;">≈ ${formatUsd(billSumEquivUsd)}</div>
                        </td>
                        <td style="padding:6px;text-align:center;color:#475569;">${p.items.length}</td>
                        <td style="padding:6px;text-align:right;font-family:'JetBrains Mono',monospace;color:#0369a1;white-space:nowrap;">
                          <div>${shareParts || '0 ៛'}</div>
                          <div style="font-size:9px;color:#047857;">≈ ${formatUsd(shareEquivUsd)}</div>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            `;
          })
          .join('')
      : `<div style="padding:24px;text-align:center;border:1px dashed #cbd5e1;border-radius:8px;color:#64748b;">
          ${t(
            'មិនទាន់មានទិន្នន័យការចំណាយចែកគ្នាសម្រាប់នាំចេញទេ។',
            'No shared split expense data available to export.'
          )}
        </div>`;

  const singleDebtor =
    filterPersonName && targetPeople.length === 1
      ? targetPeople[0]
      : null;
  const singleDebtorNetEquiv = singleDebtor
    ? singleDebtor.netRiels + singleDebtor.netDollars * safeRate
    : 0;
  const autoQrAmountLabel =
    paymentQrAmountLabel ||
    (singleDebtor && singleDebtorNetEquiv < -0.5
      ? `${[
          singleDebtor.netRiels < 0 ? formatKhr(Math.abs(singleDebtor.netRiels)) : '',
          singleDebtor.netDollars < 0 ? formatUsd(Math.abs(singleDebtor.netDollars)) : '',
        ]
          .filter(Boolean)
          .join(' + ')} (≈ ${formatUsd(Math.abs(singleDebtorNetEquiv) / safeRate)})`
      : undefined);

  const html = `
    <div style="font-size:11px;line-height:1.5;color:#0f172a;">
      ${buildInstitutionalHeaderHtml(orgLabel, subOrgLabel, languageMode)}

      <div class="pdf-keep-together" style="text-align:center;margin-bottom:16px;">
        <h1 style="font-family:'Moul',serif;font-size:15px;margin:0;color:#0f172a;">
          ${escapeHtml(
            filterPersonName ? `${subtitleLabel} — ${filterPersonName}` : subtitleLabel
          )}
        </h1>
        <div style="font-size:11px;font-weight:700;color:#0f172a;margin-top:5px;">
          ${t('បេសកកម្ម៖', 'Mission:')} <span style="color:#b45309;">${escapeHtml(resolvedSplitMissionTitle)}</span>
        </div>
        <div style="width:52px;height:2px;background:#0f172a;margin:7px auto 0;"></div>
        <div style="font-size:10.5px;color:#475569;margin-top:6px;">
          ${t(
            `កាលបរិច្ឆេទនាំចេញ៖ ${todayDisplay} · ចំនួនមនុស្ស៖ ${targetPeople.length} នាក់ · វិក្កយបត្រចែកគ្នា៖ ${uniqueSplitBills.length} · អត្រា៖ $1 = ${safeRate.toLocaleString()} ៛`,
            `Exported: ${todayDisplay} · People: ${targetPeople.length} · Split Bills: ${uniqueSplitBills.length} · Rate: $1 = ${safeRate.toLocaleString()} KHR`
          )}
        </div>
      </div>

      ${totalOverviewHtml}
      ${summaryTableHtml}
      ${individualCardsHtml}
      ${buildPaymentQrBlockHtml(t, {
        paymentQrImageDataUrl,
        paymentQrBankName,
        paymentQrAccountName,
        paymentQrAccountNumber,
        paymentQrAmountLabel: autoQrAmountLabel,
        paymentQrNote,
      })}
      ${buildSignatoryFooterHtml(t, todayDisplay, {
        digitalSignatureDataUrl,
        officialStampDataUrl,
        signedByName,
        signatoryTitle,
        preparedByName,
      })}
    </div>
  `;

  const safePersonSlug = filterPersonName
    ? filterPersonName.replace(/[^a-zA-Z0-9\u1780-\u17FF_-]+/g, '-')
    : 'all-people';
  const resolvedName = filename || `split-expenses-${safePersonSlug}-${todayStr}.pdf`;
  await renderHtmlToA4Pdf(html, resolvedName, resolvedName.replace(/\.pdf$/i, ''), {
    watermarkText,
    watermarkSubtext,
    watermarkTone,
  });
}

export interface PaymentQrSlipPdfParams {
  qrImageDataUrl: string;
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  amountLabel?: string;
  payerName?: string;
  missionTitle?: string;
  note?: string;
  organization?: string;
  subOrganization?: string;
  languageMode?: LanguageMode;
  filename?: string;
}

export async function exportPaymentQrSlipPdf({
  qrImageDataUrl,
  bankName,
  accountName,
  accountNumber,
  amountLabel,
  payerName,
  missionTitle,
  note,
  organization,
  subOrganization,
  languageMode = 'bilingual',
  filename,
}: PaymentQrSlipPdfParams): Promise<void> {
  const t = (km: string, en: string) => tr(languageMode, km, en);
  const orgLabel = formatOrgPresetName(
    organization || t('ព្រះរាជាណាចក្រកម្ពុជា', 'Kingdom of Cambodia'),
    languageMode
  );
  const subOrgLabel = formatOrgPresetName(
    subOrganization || t('បង្កាន់ដៃ QR Code សម្រាប់ទូទាត់សងប្រាក់', 'Repayment QR Code Slip'),
    languageMode
  );
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayDisplay = formatPdfDate(todayStr);

  const html = `
    <div style="font-size:11px;line-height:1.55;color:#0f172a;">
      ${buildInstitutionalHeaderHtml(orgLabel, subOrgLabel, languageMode)}

      <div style="text-align:center;margin:10px 0 22px;">
        <h1 style="font-family:'Moul',serif;font-size:16px;margin:0;color:#0f172a;">
          ${t('បង្កាន់ដៃ QR CODE សម្រាប់ស្កេនសងប្រាក់', 'REPAYMENT QR CODE SLIP')}
        </h1>
        ${
          missionTitle
            ? `<div style="font-size:11.5px;font-weight:700;color:#b45309;margin-top:6px;">${t(
                'បេសកកម្ម៖',
                'Mission:'
              )} ${escapeHtml(missionTitle)}</div>`
            : ''
        }
        <div style="font-size:10.5px;color:#64748b;margin-top:4px;">${todayDisplay}</div>
      </div>

      <div style="max-width:440px;margin:0 auto;border:2px solid #0f172a;border-radius:14px;overflow:hidden;background:#ffffff;">
        <div style="background:#0f172a;color:#ffffff;padding:12px 18px;display:flex;align-items:center;justify-content:space-between;">
          <span style="font-weight:700;font-size:12px;">${escapeHtml(
            bankName || 'KHQR / BANK PAYMENT'
          )}</span>
          <span style="font-size:10px;color:#fbbf24;font-weight:700;">SCAN TO REPAY</span>
        </div>

        <div style="padding:22px 20px;text-align:center;">
          ${
            payerName
              ? `<div style="font-size:11.5px;color:#475569;margin-bottom:6px;">${t(
                  'អ្នកត្រូវទូទាត់សង៖',
                  'Repayment From:'
                )} <strong style="color:#0f172a;">${escapeHtml(payerName)}</strong></div>`
              : ''
          }
          ${
            amountLabel
              ? `<div style="display:inline-block;padding:6px 16px;border-radius:8px;background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;font-size:16px;font-weight:700;font-family:'JetBrains Mono',monospace;margin-bottom:14px;">${escapeHtml(
                  amountLabel
                )}</div>`
              : ''
          }
          <div style="display:inline-block;padding:12px;border:1px solid #cbd5e1;border-radius:12px;background:#ffffff;">
            <img src="${qrImageDataUrl}" alt="Payment QR Code" style="width:230px;height:230px;object-fit:contain;display:block;" />
          </div>

          <div style="margin-top:16px;padding-top:12px;border-top:1px dashed #cbd5e1;font-size:11.5px;space-y:4px;">
            ${
              accountName
                ? `<div style="font-weight:700;font-size:13px;color:#0f172a;">${escapeHtml(
                    accountName
                  )}</div>`
                : ''
            }
            ${
              accountNumber
                ? `<div style="font-family:'JetBrains Mono',monospace;color:#334155;font-weight:600;margin-top:2px;">${escapeHtml(
                    accountNumber
                  )}</div>`
                : ''
            }
            ${
              note
                ? `<div style="font-size:10px;color:#64748b;margin-top:8px;">${escapeHtml(note)}</div>`
                : ''
            }
          </div>
        </div>
      </div>
    </div>
  `;

  const resolvedName = filename || `payment-qr-repay-${todayStr}.pdf`;
  await renderHtmlToA4Pdf(html, resolvedName, resolvedName.replace(/\.pdf$/i, ''));
}
