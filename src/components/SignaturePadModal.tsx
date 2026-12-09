/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Eraser,
  PenTool,
  RotateCcw,
  Sparkles,
  Stamp,
  Upload,
  X,
} from 'lucide-react';
import { LanguageMode, formatOrgPresetName, tr } from '../utils/i18n';

interface SignaturePadModalProps {
  isOpen: boolean;
  initialSignatureDataUrl?: string;
  initialStampDataUrl?: string;
  savedDefaultSignatureDataUrl?: string;
  savedDefaultStampDataUrl?: string;
  initialSignedByName?: string;
  organization?: string;
  signatoryTitle?: string;
  signedPlace?: string;
  languageMode?: LanguageMode;
  onClose: () => void;
  onSave: (payload: {
    digitalSignatureDataUrl?: string;
    officialStampDataUrl?: string;
    signedByName?: string;
    signedAt?: string;
    saveAsDefault?: boolean;
  }) => void;
}

const resizeImageToDataUrl = (
  file: File,
  maxWidth: number,
  maxHeight: number
): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const ratio = Math.min(1, maxWidth / img.width, maxHeight / img.height);
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let url = canvas.toDataURL('image/png');
        if (url.length > 140000) {
          // Re-render at smaller size with JPEG compression if large photo uploaded
          const smallCanvas = document.createElement('canvas');
          smallCanvas.width = Math.max(1, Math.round(w * 0.7));
          smallCanvas.height = Math.max(1, Math.round(h * 0.7));
          const sctx = smallCanvas.getContext('2d');
          if (sctx) {
            sctx.fillStyle = '#ffffff';
            sctx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
            sctx.drawImage(img, 0, 0, smallCanvas.width, smallCanvas.height);
            url = smallCanvas.toDataURL('image/jpeg', 0.8);
          }
        }
        resolve(url);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });

const drawCircularText = (
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number,
  inward: boolean = false
) => {
  const chars = Array.from(text);
  if (chars.length === 0) return;
  const totalAngle = endAngle - startAngle;
  const step = chars.length > 1 ? totalAngle / (chars.length - 1) : 0;

  chars.forEach((char, i) => {
    const angle = startAngle + step * i;
    ctx.save();
    ctx.translate(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    ctx.rotate(angle + (inward ? -Math.PI / 2 : Math.PI / 2));
    ctx.fillText(char, 0, 0);
    ctx.restore();
  });
};

const generateOfficialStampDataUrl = (
  orgName: string,
  titleName: string,
  color: '#b91c1c' | '#1e3a8a'
): string => {
  const size = 260;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Outer bold ring & inner thin ring
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 105, 0, Math.PI * 2);
  ctx.stroke();

  // Inner circle
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 70, 0, Math.PI * 2);
  ctx.stroke();

  // Upper curved text (Organization)
  const cleanOrg = (orgName || 'OFFICIAL MISSION OFFICE').trim().slice(0, 34);
  ctx.font = 'bold 13px sans-serif';
  drawCircularText(ctx, cleanOrg, cx, cy, 88, -Math.PI * 0.86, -Math.PI * 0.14, false);

  // Lower curved text (Title / Verified)
  const cleanTitle = (titleName || 'APPROVED SEAL').trim().slice(0, 28);
  ctx.font = 'bold 11.5px sans-serif';
  drawCircularText(ctx, cleanTitle, cx, cy, 88, Math.PI * 0.84, Math.PI * 0.16, true);

  // Small separator stars on left & right
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('★', cx - 88, cy);
  ctx.fillText('★', cx + 88, cy);

  // Center seal emblem & badge
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('★', cx, cy - 22);
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('APPROVED', cx, cy + 8);
  ctx.font = '10px monospace';
  ctx.fillText(new Date().toISOString().slice(0, 10), cx, cy + 28);

  return canvas.toDataURL('image/png');
};

export default function SignaturePadModal({
  isOpen,
  initialSignatureDataUrl,
  initialStampDataUrl,
  savedDefaultSignatureDataUrl,
  savedDefaultStampDataUrl,
  initialSignedByName = '',
  organization = '',
  signatoryTitle = '',
  signedPlace = '',
  languageMode = 'bilingual',
  onClose,
  onSave,
}: SignaturePadModalProps) {
  const t = (kh: string, en: string) => tr(languageMode, kh, en);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sigFileRef = useRef<HTMLInputElement | null>(null);
  const stampFileRef = useRef<HTMLInputElement | null>(null);
  const isDrawingRef = useRef(false);

  const [inkColor, setInkColor] = useState<'#0f172a' | '#1e3a8a'>('#1e3a8a');
  const [stampColor, setStampColor] = useState<'#b91c1c' | '#1e3a8a'>('#b91c1c');
  const [hasDrawnStroke, setHasDrawnStroke] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | undefined>(
    initialSignatureDataUrl
  );
  const [stampDataUrl, setStampDataUrl] = useState<string | undefined>(initialStampDataUrl);
  const [signedByName, setSignedByName] = useState<string>(initialSignedByName);
  const [saveAsDefault, setSaveAsDefault] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setSignatureDataUrl(initialSignatureDataUrl);
    setStampDataUrl(initialStampDataUrl);
    setSignedByName(initialSignedByName);
    setHasDrawnStroke(false);

    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (initialSignatureDataUrl) {
          const img = new Image();
          img.onload = () => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          };
          img.src = initialSignatureDataUrl;
        }
      }
    }
  }, [isOpen, initialSignatureDataUrl, initialStampDataUrl, initialSignedByName]);

  if (!isOpen) return null;

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getPointerPos(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    isDrawingRef.current = true;
    setHasDrawnStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPointerPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas) {
      setSignatureDataUrl(canvas.toDataURL('image/png'));
    }
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawnStroke(false);
    setSignatureDataUrl(undefined);
  };

  const handleUploadSignature = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (sigFileRef.current) sigFileRef.current.value = '';
    if (!file) return;
    const url = await resizeImageToDataUrl(file, 440, 160);
    setSignatureDataUrl(url);
    setHasDrawnStroke(true);
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const img = new Image();
        img.onload = () => {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          const ratio = Math.min(canvas.width / img.width, canvas.height / img.height);
          const dw = img.width * ratio;
          const dh = img.height * ratio;
          ctx.drawImage(img, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
        };
        img.src = url;
      }
    }
  };

  const handleUploadStamp = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (stampFileRef.current) stampFileRef.current.value = '';
    if (!file) return;
    const url = await resizeImageToDataUrl(file, 260, 260);
    setStampDataUrl(url);
  };

  const handleGenerateStamp = () => {
    const orgLabel = formatOrgPresetName(organization, languageMode) || signedPlace || 'OFFICIAL SEAL';
    const titleLabel =
      formatOrgPresetName(signatoryTitle, languageMode) || signedPlace || 'VERIFIED';
    setStampDataUrl(generateOfficialStampDataUrl(orgLabel, titleLabel, stampColor));
  };

  const handleApplySavedDefaults = () => {
    if (savedDefaultSignatureDataUrl) {
      setSignatureDataUrl(savedDefaultSignatureDataUrl);
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const img = new Image();
          img.onload = () => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          };
          img.src = savedDefaultSignatureDataUrl;
        }
      }
    }
    if (savedDefaultStampDataUrl) {
      setStampDataUrl(savedDefaultStampDataUrl);
    }
  };

  const handleSaveSubmit = () => {
    const finalSig =
      hasDrawnStroke && canvasRef.current ? canvasRef.current.toDataURL('image/png') : signatureDataUrl;
    onSave({
      digitalSignatureDataUrl: finalSig || undefined,
      officialStampDataUrl: stampDataUrl || undefined,
      signedByName: signedByName.trim() || undefined,
      signedAt: finalSig || stampDataUrl ? new Date().toISOString() : undefined,
      saveAsDefault,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm print:hidden">
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto glass-panel rounded-2xl border border-white/60 dark:border-white/[0.15] p-5 sm:p-6 space-y-5 shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
              <PenTool className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('ចុះហត្ថលេខាអេឡិចត្រូនិក និងត្រាផ្លូវការ', 'Digital Approval Signature & Official Stamp')}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t(
                  'គូរ ឬផ្ទុកឡើងហត្ថលេខា និងត្រាសម្រាប់បង្ហាញលើលិខិតផ្លូវការ និង PDF',
                  'Draw or upload signature & stamp to render on official letters and PDFs'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Saved Default Quick Apply */}
        {(savedDefaultSignatureDataUrl || savedDefaultStampDataUrl) && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
              {t('មានហត្ថលេខា និងត្រាលំនាំដើមរួចរាល់', 'Saved default signature/stamp available')}
            </span>
            <button
              type="button"
              onClick={handleApplySavedDefaults}
              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
            >
              {t('ប្រើលំនាំដើមដែលបានរក្សាទុក', 'Apply Saved Default')}
            </button>
          </div>
        )}

        {/* Section 1: Handwritten Signature Canvas */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <PenTool className="w-3.5 h-3.5 text-amber-500" />
              <span>{t('១. ហត្ថលេខាអ្នកអនុម័ត', '1. Approver Signature')}</span>
            </label>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setInkColor('#1e3a8a')}
                className={`w-5 h-5 rounded-full bg-[#1e3a8a] border-2 cursor-pointer ${
                  inkColor === '#1e3a8a' ? 'border-amber-400 scale-110' : 'border-white/70'
                }`}
                title={t('ទឹកប៊ិចខៀវ', 'Blue Ink')}
              />
              <button
                type="button"
                onClick={() => setInkColor('#0f172a')}
                className={`w-5 h-5 rounded-full bg-[#0f172a] border-2 cursor-pointer ${
                  inkColor === '#0f172a' ? 'border-amber-400 scale-110' : 'border-white/70'
                }`}
                title={t('ទឹកប៊ិចខ្មៅ', 'Black Ink')}
              />

              <input
                ref={sigFileRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleUploadSignature(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => sigFileRef.current?.click()}
                className="px-2.5 py-1 rounded-lg glass-subpanel text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                <span>{t('ផ្ទុកឡើង', 'Upload')}</span>
              </button>

              <button
                type="button"
                onClick={clearCanvas}
                className="px-2.5 py-1 rounded-lg glass-subpanel text-[11px] font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1 cursor-pointer"
              >
                <Eraser className="w-3 h-3" />
                <span>{t('សម្អាត', 'Clear')}</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-white border-2 border-dashed border-slate-300 overflow-hidden">
            <canvas
              ref={canvasRef}
              width={520}
              height={170}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full h-40 touch-none cursor-crosshair block"
            />
          </div>
        </div>

        {/* Section 2: Official Stamp */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Stamp className="w-3.5 h-3.5 text-rose-500" />
              <span>{t('២. ត្រាផ្លូវការស្ថាប័ន', '2. Official Institutional Stamp')}</span>
            </label>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStampColor('#b91c1c')}
                className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                  stampColor === '#b91c1c'
                    ? 'bg-red-600 text-white border-red-600'
                    : 'glass-subpanel text-slate-600 dark:text-slate-300'
                }`}
              >
                {t('ត្រាក្រហម', 'Red Seal')}
              </button>
              <button
                type="button"
                onClick={() => setStampColor('#1e3a8a')}
                className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                  stampColor === '#1e3a8a'
                    ? 'bg-blue-900 text-white border-blue-900'
                    : 'glass-subpanel text-slate-600 dark:text-slate-300'
                }`}
              >
                {t('ត្រាខៀវ', 'Blue Seal')}
              </button>
              <button
                type="button"
                onClick={handleGenerateStamp}
                className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>{t('បង្កើតត្រាមូលស្វ័យប្រវត្តិ', 'Generate Stamp')}</span>
              </button>

              <input
                ref={stampFileRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleUploadStamp(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => stampFileRef.current?.click()}
                className="px-2.5 py-1 rounded-lg glass-subpanel text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                <span>{t('ផ្ទុកឡើង', 'Upload')}</span>
              </button>

              {stampDataUrl && (
                <button
                  type="button"
                  onClick={() => setStampDataUrl(undefined)}
                  className="px-2 py-1 rounded-lg glass-subpanel text-[11px] text-rose-600 dark:text-rose-400 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-white/95 border border-slate-200 flex items-center justify-center min-h-[112px]">
            {stampDataUrl ? (
              <img
                src={stampDataUrl}
                alt="Official Stamp"
                className="h-24 w-24 object-contain opacity-90 -rotate-6"
              />
            ) : (
              <span className="text-xs text-slate-400 italic">
                {t(
                  'ចុច "បង្កើតត្រាមូលស្វ័យប្រវត្តិ" ឬផ្ទុកឡើងរូបភាពត្រា PNG',
                  'Click "Generate Stamp" or upload a transparent stamp PNG'
                )}
              </span>
            )}
          </div>
        </div>

        {/* Signer Name + Save as Default */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              {t('ឈ្មោះអ្នកចុះហត្ថលេខា', 'Signed By Name')}
            </label>
            <input
              type="text"
              value={signedByName}
              onChange={(e) => setSignedByName(e.target.value)}
              placeholder={t('ឧ. លោក ប្រធាននាយកដ្ឋាន...', 'e.g. Director General...')}
              className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
            />
          </div>

          <label className="flex items-center gap-2 p-2.5 rounded-xl glass-subpanel cursor-pointer">
            <input
              type="checkbox"
              checked={saveAsDefault}
              onChange={(e) => setSaveAsDefault(e.target.checked)}
              className="w-4 h-4 rounded accent-amber-500 cursor-pointer"
            />
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
              {t('រក្សាទុកជាហត្ថលេខា & ត្រាលំនាំដើម', 'Save as default signature & stamp')}
            </span>
          </label>
        </div>

        {/* Footer Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
          <button
            type="button"
            onClick={() => {
              onSave({
                digitalSignatureDataUrl: undefined,
                officialStampDataUrl: undefined,
                signedByName: undefined,
                signedAt: undefined,
              });
              onClose();
            }}
            className="px-3 py-2 rounded-xl glass-subpanel hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs font-semibold cursor-pointer"
          >
            {t('ដកហត្ថលេខា & ត្រាចេញ', 'Remove Signature')}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl glass-subpanel text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {t('បោះបង់', 'Cancel')}
            </button>
            <button
              type="button"
              onClick={handleSaveSubmit}
              className="px-4 py-2 rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black text-xs font-bold flex items-center gap-1.5 shadow-[0_6px_16px_rgba(245,158,11,0.28)] cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{t('បញ្ជាក់ និងប្រើលើលិខិត', 'Apply to Document')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
