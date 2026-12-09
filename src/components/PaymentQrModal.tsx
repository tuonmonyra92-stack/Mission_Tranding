/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  FileText,
  Loader2,
  QrCode,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { LanguageMode, tr } from '../utils/i18n';
import {
  buildPaymentQrPayloadText,
  compressUploadedQrImage,
  generateQrDataUrlFromText,
  PaymentQrConfig,
} from '../utils/paymentQr';
import { exportPaymentQrSlipPdf, PersonSplitSummary } from '../utils/pdfExport';

interface PaymentQrModalProps {
  isOpen: boolean;
  initialConfig: PaymentQrConfig;
  splitPeople?: PersonSplitSummary[];
  initialPersonName?: string;
  exchangeRate?: number;
  missionTitle?: string;
  organization?: string;
  subOrganization?: string;
  languageMode?: LanguageMode;
  onClose: () => void;
  onSaveConfig: (config: PaymentQrConfig) => void;
}

export default function PaymentQrModal({
  isOpen,
  initialConfig,
  splitPeople = [],
  initialPersonName,
  exchangeRate = 4000,
  missionTitle,
  organization,
  subOrganization,
  languageMode = 'bilingual',
  onClose,
  onSaveConfig,
}: PaymentQrModalProps) {
  const t = (kh: string, en: string) => tr(languageMode, kh, en);
  const safeRate = exchangeRate > 0 ? exchangeRate : 4000;

  const [mode, setMode] = useState<'generate' | 'upload'>(
    initialConfig.paymentQrDataUrl ? 'upload' : 'generate'
  );
  const [bankName, setBankName] = useState(initialConfig.paymentQrBankName || 'ABA Bank / KHQR');
  const [accountName, setAccountName] = useState(initialConfig.paymentQrAccountName || '');
  const [accountNumber, setAccountNumber] = useState(initialConfig.paymentQrAccountNumber || '');
  const [qrLink, setQrLink] = useState(initialConfig.paymentQrLink || '');
  const [uploadedQrDataUrl, setUploadedQrDataUrl] = useState(initialConfig.paymentQrDataUrl || '');
  const [generatedQrDataUrl, setGeneratedQrDataUrl] = useState('');
  const [selectedDebtorName, setSelectedDebtorName] = useState(initialPersonName || '');
  const [customAmountLabel, setCustomAmountLabel] = useState('');
  const [qrNote, setQrNote] = useState('');
  const [exportingSlip, setExportingSlip] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const debtors = splitPeople.filter((p) => p.netRiels + p.netDollars * safeRate < -0.5);

  useEffect(() => {
    if (!isOpen) return;
    setBankName(initialConfig.paymentQrBankName || 'ABA Bank / KHQR');
    setAccountName(initialConfig.paymentQrAccountName || '');
    setAccountNumber(initialConfig.paymentQrAccountNumber || '');
    setQrLink(initialConfig.paymentQrLink || '');
    setUploadedQrDataUrl(initialConfig.paymentQrDataUrl || '');
    setMode(initialConfig.paymentQrDataUrl ? 'upload' : 'generate');
    setSelectedDebtorName(initialPersonName || '');
    setErrorMsg('');
  }, [isOpen, initialConfig, initialPersonName]);

  useEffect(() => {
    if (!selectedDebtorName) return;
    const person = splitPeople.find((p) => p.name === selectedDebtorName);
    if (!person) return;
    const netEquiv = person.netRiels + person.netDollars * safeRate;
    if (netEquiv < -0.5) {
      const parts = [
        person.netRiels < 0 ? `${Math.round(Math.abs(person.netRiels)).toLocaleString()} ៛` : '',
        person.netDollars < 0
          ? `$${Math.abs(person.netDollars).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
          : '',
      ].filter(Boolean);
      const usdEquiv = (Math.abs(netEquiv) / safeRate).toLocaleString(undefined, {
        maximumFractionDigits: 2,
      });
      setCustomAmountLabel(`${parts.join(' + ')} (≈ $${usdEquiv})`);
    }
  }, [selectedDebtorName, splitPeople, safeRate]);

  useEffect(() => {
    if (!isOpen || mode !== 'generate') return;
    let cancelled = false;
    const payload = buildPaymentQrPayloadText(
      {
        paymentQrLink: qrLink,
        paymentQrBankName: bankName,
        paymentQrAccountName: accountName,
        paymentQrAccountNumber: accountNumber,
      },
      customAmountLabel
    );
    if (!payload) {
      setGeneratedQrDataUrl('');
      return;
    }
    void generateQrDataUrlFromText(payload)
      .then((url) => {
        if (!cancelled) setGeneratedQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setGeneratedQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, mode, qrLink, bankName, accountName, accountNumber, customAmountLabel]);

  if (!isOpen) return null;

  const activeQrPreviewUrl = mode === 'upload' ? uploadedQrDataUrl : generatedQrDataUrl;

  const handleUploadQrFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const compressed = await compressUploadedQrImage(file);
      setUploadedQrDataUrl(compressed);
      setMode('upload');
    } catch {
      setErrorMsg(t('មិនអាចបើករូបភាព QR បានទេ។', 'Could not read the selected QR image.'));
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const buildConfigToSave = (): PaymentQrConfig => ({
    paymentQrDataUrl: mode === 'upload' && uploadedQrDataUrl ? uploadedQrDataUrl : undefined,
    paymentQrLink: qrLink.trim() || undefined,
    paymentQrBankName: bankName.trim() || undefined,
    paymentQrAccountName: accountName.trim() || undefined,
    paymentQrAccountNumber: accountNumber.trim() || undefined,
  });

  const handleSave = () => {
    onSaveConfig(buildConfigToSave());
    onClose();
  };

  const handleClear = () => {
    setUploadedQrDataUrl('');
    setQrLink('');
    setAccountName('');
    setAccountNumber('');
    setGeneratedQrDataUrl('');
    onSaveConfig({
      paymentQrDataUrl: undefined,
      paymentQrLink: undefined,
      paymentQrBankName: undefined,
      paymentQrAccountName: undefined,
      paymentQrAccountNumber: undefined,
    });
    onClose();
  };

  const handleExportQrSlipPdf = async () => {
    if (!activeQrPreviewUrl) {
      setErrorMsg(
        t(
          'សូមបញ្ចូល Link/លេខគណនី ឬបង្ហោះរូបភាព QR មុនពេលនាំចេញ PDF។',
          'Please enter a payment link/account or upload a QR image before exporting PDF.'
        )
      );
      return;
    }
    setExportingSlip(true);
    setErrorMsg('');
    try {
      onSaveConfig(buildConfigToSave());
      await exportPaymentQrSlipPdf({
        qrImageDataUrl: activeQrPreviewUrl,
        bankName: bankName.trim() || undefined,
        accountName: accountName.trim() || undefined,
        accountNumber: accountNumber.trim() || undefined,
        amountLabel: customAmountLabel.trim() || undefined,
        payerName: selectedDebtorName.trim() || undefined,
        missionTitle,
        note: qrNote.trim() || undefined,
        organization,
        subOrganization,
        languageMode,
      });
    } catch {
      setErrorMsg(t('មិនអាចនាំចេញ QR PDF បានទេ។', 'Failed to export Payment QR PDF.'));
    } finally {
      setExportingSlip(false);
    }
  };

  const handleDownloadQrPng = () => {
    if (!activeQrPreviewUrl) return;
    const a = document.createElement('a');
    a.href = activeQrPreviewUrl;
    a.download = `repayment-qr-${new Date().toISOString().slice(0, 10)}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl glass-panel border border-slate-200/80 dark:border-white/[0.16] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/[0.12] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {t('បង្កើត & នាំចេញ QR Code សម្រាប់សងប្រាក់', 'Repayment QR Code & PDF Export')}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {t(
                  'ភ្ជាប់ QR Code ទៅក្នុង PDF ឬនាំចេញសន្លឹក QR ដើម្បីឱ្យសមាជិកស្កេនសងប្រាក់វិញ',
                  'Embed a scannable QR code inside expense PDFs or export a standalone repayment QR slip'
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
            aria-label={t('បិទ', 'Close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-12 gap-5">
          {/* Left Form */}
          <div className="md:col-span-7 space-y-3.5">
            <div className="grid grid-cols-2 gap-1.5 p-1 glass-subpanel rounded-xl">
              <button
                type="button"
                onClick={() => setMode('generate')}
                className={`py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                  mode === 'generate'
                    ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t('បង្កើត QR ស្វ័យប្រវត្តិ', 'Generate QR')}
              </button>
              <button
                type="button"
                onClick={() => setMode('upload')}
                className={`py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                  mode === 'upload'
                    ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t('បង្ហោះរូប KHQR/ធនាគារ', 'Upload Bank QR')}
              </button>
            </div>

            {mode === 'generate' ? (
              <div className="space-y-2.5">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    {t('Payment Link / KHQR String / URL (ជម្រើស)', 'Payment Link / KHQR String / URL')}
                  </label>
                  <input
                    type="text"
                    value={qrLink}
                    onChange={(e) => setQrLink(e.target.value)}
                    placeholder="https://pay.ababank.com/... ឬ KHQR payload"
                    className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-3 px-4 rounded-xl border border-dashed border-amber-500/50 bg-amber-500/5 hover:bg-amber-500/10 text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>
                    {uploadedQrDataUrl
                      ? t('ប្ដូររូបភាព QR Code ធនាគារ', 'Replace Uploaded Bank QR Image')
                      : t('ជ្រើសរើសរូបភាព ABA / ACLEDA / KHQR', 'Upload ABA / ACLEDA / KHQR Image')}
                  </span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleUploadQrFile(e)}
                  className="hidden"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t('ធនាគារ / App', 'Bank / App')}
                </label>
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="ABA Bank / KHQR"
                  className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t('លេខគណនី', 'Account Number')}
                </label>
                <input
                  type="text"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="001 234 567"
                  className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                {t('ឈ្មោះគណនីទទួលប្រាក់', 'Account Holder Name')}
              </label>
              <input
                type="text"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder={t('ឧ. TUON MONYRA', 'e.g. TUON MONYRA')}
                className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
              />
            </div>

            {debtors.length > 0 && (
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t('ជ្រើសរើសអ្នកត្រូវសងប្រាក់ (សម្រាប់សន្លឹក QR PDF)', 'Target Member Who Owes (Optional)')}
                </label>
                <select
                  value={selectedDebtorName}
                  onChange={(e) => {
                    setSelectedDebtorName(e.target.value);
                    if (!e.target.value) setCustomAmountLabel('');
                  }}
                  className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                >
                  <option value="" className="bg-white dark:bg-[#1C212C]">
                    {t('-- QR ទូទៅសម្រាប់ទាំងអស់គ្នា --', '-- General Repayment QR --')}
                  </option>
                  {debtors.map((d) => {
                    const owedEquiv = Math.abs(d.netRiels + d.netDollars * safeRate);
                    return (
                      <option key={d.name} value={d.name} className="bg-white dark:bg-[#1C212C]">
                        {d.name} ({t('ជំពាក់', 'Owes')} ≈ ${(owedEquiv / safeRate).toFixed(2)})
                      </option>
                    );
                  })}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t('ទឹកប្រាក់បង្ហាញលើ QR PDF', 'Amount Label (Optional)')}
                </label>
                <input
                  type="text"
                  value={customAmountLabel}
                  onChange={(e) => setCustomAmountLabel(e.target.value)}
                  placeholder="40,000 ៛ ($10)"
                  className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t('កំណត់សម្គាល់', 'Note (Optional)')}
                </label>
                <input
                  type="text"
                  value={qrNote}
                  onChange={(e) => setQrNote(e.target.value)}
                  placeholder={t('សងប្រាក់ចំណាយបេសកកម្ម', 'Mission split repayment')}
                  className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-400/35 text-red-700 dark:text-red-300 text-xs">
                {errorMsg}
              </div>
            )}
          </div>

          {/* Right Preview Card */}
          <div className="md:col-span-5 flex flex-col items-center justify-center">
            <div className="w-full rounded-2xl border border-slate-200 dark:border-white/15 bg-white text-slate-900 overflow-hidden shadow-md">
              <div className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between text-xs font-bold">
                <span className="truncate">{bankName || 'KHQR'}</span>
                <span className="text-[10px] text-amber-400 shrink-0">SCAN TO REPAY</span>
              </div>
              <div className="p-4 flex flex-col items-center text-center space-y-2.5">
                {selectedDebtorName && (
                  <div className="text-[11px] text-slate-600">
                    {t('សងដោយ៖', 'From:')} <strong className="text-slate-900">{selectedDebtorName}</strong>
                  </div>
                )}
                {customAmountLabel && (
                  <div className="px-2.5 py-1 rounded-md bg-rose-50 border border-rose-200 text-rose-700 font-mono text-xs font-bold">
                    {customAmountLabel}
                  </div>
                )}

                {activeQrPreviewUrl ? (
                  <img
                    src={activeQrPreviewUrl}
                    alt="Repayment QR Preview"
                    className="w-40 h-40 object-contain rounded-lg border border-slate-200 p-1.5 bg-white"
                  />
                ) : (
                  <div className="w-40 h-40 rounded-lg border border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400 text-[11px] p-3 text-center">
                    <QrCode className="w-8 h-8 mb-1.5 opacity-40" />
                    <span>
                      {mode === 'upload'
                        ? t('បង្ហោះរូបភាព QR ធនាគារ', 'Upload Bank QR Image')
                        : t('បញ្ចូល Link ឬលេខគណនីដើម្បីបង្កើត QR', 'Enter link or account to generate QR')}
                    </span>
                  </div>
                )}

                <div className="text-xs leading-snug pt-1 border-t border-slate-200 w-full">
                  <div className="font-bold text-slate-900 truncate">
                    {accountName || t('ឈ្មោះគណនីទទួលប្រាក់', 'Account Holder')}
                  </div>
                  {accountNumber && (
                    <div className="font-mono text-[11px] text-slate-600">{accountNumber}</div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200/70 dark:border-white/[0.12] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={handleClear}
            className="px-3 py-2 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 transition flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t('លុប QR', 'Clear')}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {activeQrPreviewUrl && (
              <button
                type="button"
                onClick={handleDownloadQrPng}
                className="px-3 py-2 rounded-xl glass-subpanel text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 transition flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t('រូបភាព PNG', 'PNG')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleExportQrSlipPdf()}
              disabled={!activeQrPreviewUrl || exportingSlip}
              className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-500/35 text-xs font-bold transition flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              {exportingSlip ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileText className="w-3.5 h-3.5" />
              )}
              <span>{t('នាំចេញ QR PDF', 'Export QR PDF')}</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black text-xs font-bold shadow-sm transition flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{t('រក្សាទុកសម្រាប់ PDF', 'Save for PDFs')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
