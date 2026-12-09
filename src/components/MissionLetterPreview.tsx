/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';
import { MissionOrder } from '../types';
import { Printer, ArrowLeft, CheckCircle2, Receipt, Download, Loader2, PenTool } from 'lucide-react';
import { exportElementAsA4Pdf } from '../utils/pdfExport';
import {
  formatLocalizedDate,
  formatOrgPresetName,
  getGenderLabel,
  getMemberRoleLabel,
  getTransportLabel,
  LanguageMode,
  tr,
} from '../utils/i18n';
import { formatDestinationsWithDistricts } from '../data/cambodiaDistricts';
import { stripMissionCodePrefix } from '../utils/missionCode';
import MissionStatusBadge from './MissionStatusBadge';
import MissionApprovalStepper from './MissionApprovalStepper';
import DocumentWatermark, { getDocumentWatermarkConfig } from './DocumentWatermark';
import SignaturePadModal from './SignaturePadModal';

interface MissionLetterPreviewProps {
  mission: MissionOrder;
  savedSignatureDataUrl?: string;
  savedStampDataUrl?: string;
  languageMode?: LanguageMode;
  onBack: () => void;
  onUpdateStatus?: (id: string, status: MissionOrder['status']) => void;
  onUpdateSignature?: (
    id: string,
    sig: {
      digitalSignatureDataUrl?: string;
      officialStampDataUrl?: string;
      signedByName?: string;
      signedAt?: string;
      saveAsDefault?: boolean;
    }
  ) => void;
  onViewExpenseSummary?: (id: string) => void;
  onViewPrintableSummary?: (id: string) => void;
}

export default function MissionLetterPreview({
  mission,
  savedSignatureDataUrl,
  savedStampDataUrl,
  languageMode = 'bilingual',
  onBack,
  onUpdateStatus,
  onUpdateSignature,
  onViewExpenseSummary,
  onViewPrintableSummary,
}: MissionLetterPreviewProps) {
  const t = (kh: string, en: string) => tr(languageMode, kh, en);
  const letterRef = useRef<HTMLDivElement>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [signatureModalOpen, setSignatureModalOpen] = useState(false);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (!letterRef.current || isExportingPdf) return;
    setIsExportingPdf(true);
    setPdfError(null);

    try {
      const asciiPart = (mission.code || '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '');
      const safeName = asciiPart || mission.id.slice(0, 8);
      const watermark = getDocumentWatermarkConfig(mission.status, languageMode, mission.code);
      await exportElementAsA4Pdf(
        letterRef.current,
        `mission-letter-${safeName}.pdf`,
        {
          padding: '8px 46px 12px 46px',
          showFooter: false,
          watermarkText: watermark.text,
          watermarkSubtext: watermark.subtext,
          watermarkTone: watermark.tone,
        }
      );
    } catch (err) {
      console.error('PDF export failed:', err);
      setPdfError(
        t(
          'មិនអាចបង្កើតឯកសារ PDF បានទេ។ សូមសាកល្បងម្តងទៀត ឬប្រើប៊ូតុងបោះពុម្ព។',
          'Failed to generate PDF. Please try again or use Print Letter.'
        )
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  const formatKhmerNumber = (num: number): string => {
    const khmerDigits = ['០', '១', '២', '៣', '៤', '៥', '៦', '៧', '៨', '៩'];
    return num.toString().split('').map(digit => {
      const parsed = parseInt(digit, 10);
      return isNaN(parsed) ? digit : khmerDigits[parsed];
    }).join('');
  };

  // Extract day, month, year from signature date if possible, else use placeholders
  const parseDateKhmer = (dateStr: string) => {
    if (!dateStr) return { day: '.....', month: '..........', year: '២០២៦' };
    const dateObj = new Date(dateStr);
    if (isNaN(dateObj.getTime())) {
      // Just raw text
      return { day: '.....', month: dateStr, year: '២០២៦' };
    }
    
    const day = formatKhmerNumber(dateObj.getDate());
    const khmerMonths = [
      'មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា',
      'កក្កដា', 'សីហា', 'កញ្ញា', 'តុលា', 'វិច្ឆិកា', 'ធ្នូ'
    ];
    const month = khmerMonths[dateObj.getMonth()];
    const year = formatKhmerNumber(dateObj.getFullYear());
    
    return { day, month, year };
  };

  const signatureDate = parseDateKhmer(mission.signedDate);

  return (
    <div className="space-y-6 print:space-y-0">
      {/* Action Header bar - HIDDEN IN PRINT */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-4 rounded-2xl print:hidden">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition cursor-pointer"
            title={t('ត្រឡប់ក្រោយ', 'Back')}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white font-sans flex items-center gap-2">
              {t('លិខិតបញ្ជាបេសកកម្ម', 'Mission Order')}: {mission.title || t('គ្មានចំណងជើង', 'Untitled')}
            </h2>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-sans">
                {t('កូដ', 'Code')}: {mission.code || t('គ្មានកូដ', 'N/A')}
              </span>
              <span className="text-slate-400 dark:text-slate-500">•</span>
              <MissionStatusBadge status={mission.status} languageMode={languageMode} />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Status Progression buttons */}
          {onUpdateStatus && mission.status === 'draft' && (
            <button
              onClick={() => onUpdateStatus(mission.id, 'pending')}
              className="px-3.5 py-2 text-xs bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-semibold rounded-xl font-sans transition flex items-center gap-1.5 shadow-[0_6px_18px_rgba(245,158,11,0.28),inset_0_1px_0_rgba(255,255,255,0.45)] cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {t('ស្នើសុំការអនុម័ត', 'Request Approval')}
            </button>
          )}

          {onUpdateStatus && mission.status === 'pending' && (
            <button
              onClick={() => onUpdateStatus(mission.id, 'approved')}
              className="px-3.5 py-2 text-xs bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white font-semibold rounded-xl font-sans transition flex items-center gap-1.5 shadow-[0_6px_18px_rgba(16,185,129,0.28),inset_0_1px_0_rgba(255,255,255,0.3)] cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {t('អនុម័តលិខិត', 'Approve')}
            </button>
          )}

          {onUpdateStatus && mission.status === 'approved' && (
            <button
              onClick={() => onUpdateStatus(mission.id, 'ongoing')}
              className="px-3.5 py-2 text-xs bg-gradient-to-b from-blue-500 to-blue-600 hover:from-blue-400 hover:to-blue-500 text-white font-semibold rounded-xl font-sans transition flex items-center gap-1.5 shadow-[0_6px_18px_rgba(59,130,246,0.28),inset_0_1px_0_rgba(255,255,255,0.3)] cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {t('ចាប់ផ្តើមដំណើរការ', 'Start Mission')}
            </button>
          )}

          {onUpdateStatus && mission.status === 'ongoing' && (
            <button
              onClick={() => onUpdateStatus(mission.id, 'completed')}
              className="px-3.5 py-2 text-xs bg-gradient-to-b from-indigo-500 to-indigo-600 hover:from-indigo-400 hover:to-indigo-500 text-white font-semibold rounded-xl font-sans transition flex items-center gap-1.5 shadow-[0_6px_18px_rgba(99,102,241,0.28),inset_0_1px_0_rgba(255,255,255,0.3)] cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {t('បញ្ចប់បេសកកម្ម', 'Mark Completed')}
            </button>
          )}

          {onViewExpenseSummary && (
            <button
              onClick={() => onViewExpenseSummary(mission.id)}
              className="px-3.5 py-2 text-xs bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 backdrop-blur-md font-semibold rounded-xl font-sans transition flex items-center gap-1.5 cursor-pointer"
            >
              <Receipt className="w-4 h-4" />
              {t('សង្ខេបចំណាយ & ថវិកា', 'Expense Summary')}
            </button>
          )}

          {onUpdateSignature && (
            <button
              type="button"
              onClick={() => setSignatureModalOpen(true)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl font-sans transition flex items-center gap-1.5 border backdrop-blur-md cursor-pointer ${
                mission.digitalSignatureDataUrl || mission.officialStampDataUrl
                  ? 'bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border-indigo-500/35'
                  : 'glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 border-slate-300/60 dark:border-white/15'
              }`}
            >
              <PenTool className="w-4 h-4" />
              {mission.digitalSignatureDataUrl || mission.officialStampDataUrl
                ? t('កែហត្ថលេខា & ត្រា', 'Edit Sign & Stamp')
                : t('ចុះហត្ថលេខា & ត្រា', 'Sign & Stamp')}
            </button>
          )}

          {onViewPrintableSummary && (
            <button
              onClick={() => onViewPrintableSummary(mission.id)}
              className="px-3.5 py-2 text-xs bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/35 backdrop-blur-md font-semibold rounded-xl font-sans transition flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              {t('សង្ខេបគម្លាតបោះពុម្ព', 'Printable Summary')}
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isExportingPdf}
            className="px-3.5 py-2 text-xs bg-gradient-to-b from-emerald-400 to-emerald-500 hover:from-emerald-300 hover:to-emerald-400 disabled:opacity-60 text-black font-semibold rounded-xl font-sans transition flex items-center gap-1.5 shadow-[0_6px_18px_rgba(16,185,129,0.28),inset_0_1px_0_rgba(255,255,255,0.45)] cursor-pointer"
          >
            {isExportingPdf ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            {isExportingPdf
              ? t('កំពុងបង្កើត PDF...', 'Generating PDF...')
              : t('ទាញយក PDF', 'Download PDF')}
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="px-3.5 py-2 text-xs bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-semibold rounded-xl font-sans transition flex items-center gap-1.5 shadow-[0_6px_18px_rgba(245,158,11,0.3),inset_0_1px_0_rgba(255,255,255,0.45)] cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            {t('បោះពុម្ពលិខិត', 'Print Letter')}
          </button>
        </div>
      </div>

      {pdfError && (
        <div className="bg-red-500/15 backdrop-blur-md border border-red-400/35 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl text-xs flex items-center justify-between gap-3 print:hidden">
          <span>{pdfError}</span>
          <button
            type="button"
            onClick={() => setPdfError(null)}
            className="text-red-700 hover:text-red-900 dark:text-red-200 dark:hover:text-white font-semibold shrink-0 cursor-pointer"
          >
            {t('បិទ', 'Dismiss')}
          </button>
        </div>
      )}

      {/* Step-by-Step Mission Approval Workflow */}
      <MissionApprovalStepper
        status={mission.status}
        approvalHistory={mission.approvalHistory}
        languageMode={languageMode}
        variant="full"
        onChangeStatus={
          onUpdateStatus ? (nextStatus) => onUpdateStatus(mission.id, nextStatus) : undefined
        }
      />

      {/* Main A4 formal styled page container */}
      <div className="flex justify-center p-0 sm:p-2 md:p-4 bg-white/35 dark:bg-black/30 backdrop-blur-md min-h-screen rounded-2xl border border-white/70 dark:border-white/[0.12] print:block print:min-h-0 print:bg-white print:p-0 print:border-none print:shadow-none print:rounded-none">
        <div
          ref={letterRef}
          id="printable-mission-letter"
          className="relative overflow-hidden print:overflow-visible w-full max-w-[800px] bg-white shadow-lg p-4 sm:p-8 md:p-[60px] text-slate-900 border border-slate-200 rounded-xs print:shadow-none print:border-none print:p-0 print:w-full print:max-w-none print:min-h-0 font-sans leading-relaxed text-sm"
          style={{ minHeight: '1120px' }} // Standard A4 ratio approximation on screen
        >
          <DocumentWatermark
            status={mission.status}
            languageMode={languageMode}
            code={mission.code}
          />
          <div className="relative z-10">
          {/* Top Institutional Accent Bar */}
          <div
            className="h-1 rounded-xs mb-5"
            style={{
              background: 'linear-gradient(90deg, #0f172a 0%, #0f172a 74%, #d97706 74%, #f59e0b 100%)',
            }}
          />

          {/* Header Section */}
          <div className="print-official-header grid grid-cols-1 sm:grid-cols-12 print:grid-cols-12 gap-4 mb-8 print:mb-6 pb-4 border-b-2 border-slate-900">
            {/* Left Header: Logo + Ministry or Company name */}
            <div className="sm:col-span-6 print:col-span-6 flex items-center gap-3 text-left">
              <img
                src="/logo.png"
                alt="Logo"
                crossOrigin="anonymous"
                className="w-11 h-11 rounded-full object-cover border border-amber-500 shrink-0"
              />
              <div className="flex flex-col">
                <span className="font-bold text-[14px] font-sans text-slate-900 leading-snug">
                  {formatOrgPresetName(mission.organization, languageMode) ||
                    (languageMode === 'en' ? 'Ministry / Institution / Company' : 'ក្រសួង ឬស្ថាប័ន ឬក្រុមហ៊ុន')}
                </span>
                <span className="text-[12px] font-semibold text-slate-600 font-sans mt-0.5">
                  {formatOrgPresetName(mission.subOrganization, languageMode) ||
                    (languageMode === 'en' ? 'General Department / Unit' : 'អគ្គនាយកដ្ឋាន ឬអង្គភាព')}
                </span>
                <span className="text-[11.5px] font-mono tabular-nums text-slate-700 mt-1">
                  {(() => {
                    const cleanCode = stripMissionCodePrefix(mission.code);
                    if (languageMode === 'en') {
                      return cleanCode ? `Ref: ${cleanCode}` : 'Ref: .....................';
                    }
                    return cleanCode ? `លេខ៖ ${cleanCode}` : 'លេខ៖ .....................';
                  })()}
                </span>
              </div>
            </div>

            {/* Right Header: Kingdom motto */}
            <div className="sm:col-span-6 print:col-span-6 text-center sm:text-right print:text-right flex flex-col items-center sm:items-end print:items-end justify-center">
              <span className="font-moul font-normal text-[14px] tracking-wide text-slate-900">
                {languageMode === 'en' ? 'KINGDOM OF CAMBODIA' : 'ព្រះរាជាណាចក្រកម្ពុជា'}
              </span>
              <span className="font-moul font-normal text-[11px] tracking-wide text-slate-700 mt-1">
                {languageMode === 'en' ? 'NATION · RELIGION · KING' : 'ជាតិ សាសនា ព្រះមហាក្សត្រ'}
              </span>
              <div className="w-14 h-0.5 bg-amber-500 mt-2" />
            </div>
          </div>

          {/* Form Title */}
          <div className="print-doc-title text-center mb-8 mt-4 print:mt-3 print:mb-6">
            <h1 className="font-moul text-[19px] font-normal leading-normal text-slate-900 uppercase">
              {languageMode === 'en' ? 'MISSION ORDER' : 'លិខិតបញ្ជាបេសកកម្ម'}
            </h1>
            <div className="w-16 h-0.5 bg-slate-900 mx-auto mt-2" />
          </div>

          {/* Intro paragraph */}
          <div className="mb-5 print:mb-4 font-sans text-[14px] text-justify leading-relaxed print-avoid-break">
            {languageMode === 'en' ? (
              <>
                <span className="font-bold text-slate-800">Authorized by:</span>{' '}
                {formatOrgPresetName(mission.signatoryTitle, languageMode) || 'Director General / President'} of{' '}
                <span className="font-bold">
                  {formatOrgPresetName(mission.organization, languageMode) || 'Ministry / Company'}
                </span>
              </>
            ) : (
              <>
                <span className="font-bold text-slate-800">យើងខ្ញុំ៖</span>{' '}
                {formatOrgPresetName(mission.signatoryTitle, languageMode) || 'ប្រធានស្ថាប័ន / អគ្គនាយក'} នៃ{' '}
                <span className="font-bold">
                  {formatOrgPresetName(mission.organization, languageMode) || 'ក្រសួង ឬក្រុមហ៊ុន'}
                </span>
              </>
            )}
          </div>

          {/* Command phrase */}
          <div className="print-section-heading mb-5 print:mb-4 text-center font-bold font-sans text-[15px] tracking-wide text-slate-900 uppercase">
            {languageMode === 'en' ? 'HEREBY DIRECTS:' : 'បង្គាប់មក៖'}
          </div>

          {/* Mission members team table */}
          <div className="mb-7 print:mb-6 overflow-x-auto print:overflow-visible">
            <table className="w-full min-w-[540px] print:min-w-0 border-collapse text-left text-[12.5px] print:text-[12px]">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="p-2.5 text-center font-semibold w-[40px]">
                    {languageMode === 'en' ? 'No.' : 'ល.រ'}
                  </th>
                  <th className="p-2.5 font-semibold">
                    {languageMode === 'en' ? 'Full Name' : 'គោត្តនាម-នាមខ្លួន'}
                  </th>
                  <th className="p-2.5 text-center font-semibold w-[70px]">
                    {languageMode === 'en' ? 'Gender' : 'ភេទ'}
                  </th>
                  <th className="p-2.5 font-semibold">
                    {languageMode === 'en' ? 'Official Position' : 'មុខតំណែងផ្លូវការ'}
                  </th>
                  <th className="p-2.5 font-semibold">
                    {languageMode === 'en' ? 'Department / Unit' : 'អង្គភាពបម្រើការងារ'}
                  </th>
                  <th className="p-2.5 text-center font-semibold">
                    {languageMode === 'en' ? 'Team Role' : 'តួនាទីក្នុងក្រុម'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 border-b-2 border-slate-900">
                {mission.members && mission.members.length > 0 ? (
                  mission.members.map((member, index) => (
                    <tr key={member.id} className="even:bg-slate-50/70">
                      <td className="p-2.5 text-center font-mono tabular-nums text-slate-500">
                        {languageMode === 'en' ? index + 1 : formatKhmerNumber(index + 1)}
                      </td>
                      <td className="p-2.5 font-semibold text-slate-950 font-sans">
                        {member.name}
                      </td>
                      <td className="p-2.5 text-center text-slate-700">
                        {getGenderLabel(member.gender, languageMode === 'en' ? 'en' : 'km')}
                      </td>
                      <td className="p-2.5 text-slate-700">
                        {member.position}
                      </td>
                      <td className="p-2.5 text-slate-700">
                        {member.department}
                      </td>
                      <td className="p-2.5 text-center font-bold text-slate-900">
                        {getMemberRoleLabel(member.role, languageMode === 'en' ? 'en' : 'km')}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="p-4 text-center text-slate-400 italic">
                      {languageMode === 'en'
                        ? 'No team members added yet.'
                        : 'មិនទាន់មានសមាជិកក្រុមត្រូវបានបន្ថែមនៅឡើយ។'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Articles Section (ប្រការ / Articles) */}
          {languageMode === 'en' ? (
            <div className="space-y-4 print:space-y-3 text-[13.5px] leading-relaxed mb-10 print:mb-8 text-justify">
              <div className="print-article-item">
                <span className="font-bold text-slate-900 font-sans">Article 1: </span>
                The team members listed above are officially assigned to undertake mission duties at:{' '}
                <span className="font-bold text-slate-900 underline decoration-amber-400 underline-offset-4">
                  {mission.destinations && mission.destinations.length > 0
                    ? formatDestinationsWithDistricts(
                        mission.destinations,
                        mission.destinationDistricts,
                        'en'
                      )
                    : '.................................'}
                </span>
                .
              </div>

              <div className="print-article-item">
                <span className="font-bold text-slate-900 font-sans">Article 2: </span>
                <span className="font-bold">Objective &amp; Purpose: </span>
                <span className="text-slate-800 block mt-1.5 border border-slate-200 italic bg-slate-50 px-3.5 py-2.5 rounded-md">
                  {mission.objective ||
                    'To carry out planning, coordination, and technical fieldwork in accordance with operational agreements.'}
                </span>
              </div>

              {mission.expectedOutcome && (
                <div className="print-article-item">
                  <span className="font-bold text-slate-900 font-sans">Expected Outcome: </span>
                  <span className="text-slate-800 block pl-6 mt-1">
                    {mission.expectedOutcome}
                  </span>
                </div>
              )}

              <div className="print-article-item">
                <span className="font-bold text-slate-900 font-sans">Article 3: </span>
                The mission duration is <span className="font-bold">{mission.durationDays || 0} day(s)</span>, departing on{' '}
                <span className="font-bold">
                  {mission.startDate ? formatLocalizedDate(mission.startDate, 'en') : '........'}
                </span>{' '}
                and returning on{' '}
                <span className="font-bold">
                  {mission.endDate ? formatLocalizedDate(mission.endDate, 'en') : '........'}
                </span>{' '}
                (excluding special travel arrangements where applicable).
              </div>

              <div className="print-article-item">
                <span className="font-bold text-slate-900 font-sans">Article 4: </span>
                Assigned mode of transportation:{' '}
                <span className="font-semibold text-slate-800">
                  {mission.transportation
                    ? getTransportLabel(mission.transportation, 'en')
                    : 'Company / Official Car'}
                </span>
                .
              </div>

              <div className="print-article-item">
                <span className="font-bold text-slate-900 font-sans">Article 5: </span>
                All accommodation, meals, transportation, and field allowances for the mission team shall be borne by:{' '}
                <span className="font-semibold">
                  {formatOrgPresetName(mission.organization, 'en') || 'the Organization'}
                </span>{' '}
                in accordance with applicable financial regulations and internal policies
                {((mission.companyBudgetDollars || 0) > 0 || (mission.companyBudgetRiels || 0) > 0) && (
                  <span>
                    {' '}
                    (Approved Budget Package:{' '}
                    <span className="font-bold">
                      {[
                        (mission.companyBudgetDollars || 0) > 0
                          ? `$${(mission.companyBudgetDollars || 0).toLocaleString()}`
                          : '',
                        (mission.companyBudgetRiels || 0) > 0
                          ? `${(mission.companyBudgetRiels || 0).toLocaleString()} KHR`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' + ')}
                    </span>
                    {mission.companyBudgetNote ? ` — ${mission.companyBudgetNote}` : ''})
                  </span>
                )}
                .
              </div>

              <div className="print-article-item">
                <span className="font-bold text-slate-900 font-sans">Article 6: </span>
                {formatOrgPresetName(mission.subOrganization, 'en') || 'Relevant departments'} and the named personnel above are charged with executing this Mission Order effectively starting from the date of signature.
              </div>
            </div>
          ) : (
            <div className="space-y-4 print:space-y-3 text-[13.5px] leading-relaxed mb-10 print:mb-8 text-justify">
              <div className="print-article-item">
                <span className="font-bold text-slate-900 font-sans">ប្រការ ១៖ </span>
                ចាត់តាំងក្រុមការងារដែលមានឈ្មោះ និងតួនាទីខាងលើ ចុះបំពេញបេសកកម្មការងារជាផ្លូវការនៅ៖{' '}
                <span className="font-bold text-slate-900 underline decoration-amber-400 underline-offset-4">
                  {mission.destinations && mission.destinations.length > 0
                    ? formatDestinationsWithDistricts(
                        mission.destinations,
                        mission.destinationDistricts,
                        languageMode
                      )
                    : '.................................'}
                </span>
                ។
              </div>

              <div className="print-article-item">
                <span className="font-bold text-slate-900 font-sans">ប្រការ ២៖ </span>
                <span className="font-bold">កម្មវត្ថុ និងគោលបំណងបេសកកម្ម៖ </span>
                <span className="text-slate-800 block mt-1.5 border border-slate-200 italic bg-slate-50 px-3.5 py-2.5 rounded-md">
                  {mission.objective || 'ដើម្បីចុះបំពេញភារកិច្ចការងាររៀបចំផែនការ និងការងារបច្ចេកទេសឱ្យស្របតាមកិច្ចព្រមព្រៀងសហប្រតិបត្តិការ។'}
                </span>
              </div>

              {mission.expectedOutcome && (
                <div className="print-article-item">
                  <span className="font-bold text-slate-900 font-sans">លទ្ធផលរំពឹងទុក៖ </span>
                  <span className="text-slate-800 block pl-6 mt-1">
                    {mission.expectedOutcome}
                  </span>
                </div>
              )}

              <div className="print-article-item">
                <span className="font-bold text-slate-900 font-sans">ប្រការ ៣៖ </span>
                រយៈពេលនៃការចុះបេសកកម្មនេះមានកំណត់ <span className="font-bold">{formatKhmerNumber(mission.durationDays || 0)} ថ្ងៃ</span> ដោយចាប់ផ្តើមចេញដំណើរពីថ្ងៃទី <span className="font-bold">{mission.startDate ? parseDateKhmer(mission.startDate).day + ' ខែ' + parseDateKhmer(mission.startDate).month + ' ឆ្នាំ' + parseDateKhmer(mission.startDate).year : '........'}</span> និងវិលត្រឡប់មកវិញនៅថ្ងៃទី <span className="font-bold">{mission.endDate ? parseDateKhmer(mission.endDate).day + ' ខែ' + parseDateKhmer(mission.endDate).month + ' ឆ្នាំ' + parseDateKhmer(mission.endDate).year : '........'}</span> (មិនគិតបញ្ចូលថ្ងៃធ្វើដំណើរក្នុងករណីពិសេស)។
              </div>

              <div className="print-article-item">
                <span className="font-bold text-slate-900 font-sans">ប្រការ ៤៖ </span>
                មធ្យោបាយធ្វើដំណើរត្រូវបានកំណត់៖{' '}
                <span className="font-semibold text-slate-800">
                  {mission.transportation
                    ? getTransportLabel(mission.transportation, 'km')
                    : 'ឡានក្រុមហ៊ុន / ឡានរដ្ឋ'}
                </span>
                ។
              </div>

              <div className="print-article-item">
                <span className="font-bold text-slate-900 font-sans">ប្រការ ៥៖ </span>
                រាល់ការចំណាយលើការស្នាក់នៅ ហូបចុក មធ្យោបាយធ្វើដំណើរ និងប្រាក់ឧបត្ថម្ភផ្សេងៗរបស់ក្រុមការងារ ត្រូវដោះស្រាយ និងទូទាត់ចេញពីថវិកា៖ <span className="font-semibold">{formatOrgPresetName(mission.organization, languageMode) || 'ស្ថាប័ន'}</span> យោងតាមច្បាប់ហិរញ្ញវត្ថុ និងគោលការណ៍ផ្ទៃក្នុងជាធរមាន
                {((mission.companyBudgetDollars || 0) > 0 || (mission.companyBudgetRiels || 0) > 0) && (
                  <span>
                    {' '}
                    (កញ្ចប់ថវិកាអនុម័ត៖{' '}
                    <span className="font-bold">
                      {[
                        (mission.companyBudgetDollars || 0) > 0
                          ? `$${(mission.companyBudgetDollars || 0).toLocaleString()}`
                          : '',
                        (mission.companyBudgetRiels || 0) > 0
                          ? `${(mission.companyBudgetRiels || 0).toLocaleString()} ៛`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' + ')}
                    </span>
                    {mission.companyBudgetNote ? ` — ${mission.companyBudgetNote}` : ''})
                  </span>
                )}
                ។
              </div>

              <div className="print-article-item">
                <span className="font-bold text-slate-900 font-sans">ប្រការ ៦៖ </span>
                {formatOrgPresetName(mission.subOrganization, languageMode) || 'អង្គភាព'}ពាក់ព័ន្ធ និងសាមីខ្លួនដែលមានឈ្មោះក្នុងបញ្ជីខាងលើ ត្រូវទទួលបន្ទុកអនុវត្តលិខិតបញ្ជាបេសកកម្មនេះឱ្យមានប្រសិទ្ធភាព និងទទួលបានលទ្ធផលខ្ពស់ ចាប់ពីថ្ងៃចុះហត្ថលេខានេះតទៅ។
              </div>
            </div>
          )}

          {/* Signatures & Stamps Footer */}
          <div className="print-avoid-break mt-12 print:mt-8 grid grid-cols-1 sm:grid-cols-12 print:grid-cols-12 gap-6 sm:gap-4">
            {/* Copy-To (កន្លែងទទួល) on Left */}
            <div className="sm:col-span-6 print:col-span-6 text-left text-[11px] text-slate-500 font-sans">
              <span className="font-bold underline text-slate-600 block mb-1">
                {languageMode === 'en' ? 'Copy to:' : 'កន្លែងទទួល៖'}
              </span>
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  {languageMode === 'en' ? 'Finance & Accounting Department' : 'អង្គភាពគ្រប់គ្រងហិរញ្ញវត្ថុ'}
                </li>
                <li>
                  {languageMode === 'en' ? 'Assigned Team Members (For Execution)' : 'សាមីខ្លួន "ដើម្បីអនុម័ត និងអនុវត្ត"'}
                </li>
                <li>
                  {languageMode === 'en' ? 'Archives & Chronological File' : 'ឯកសារ - កាលប្បវត្តិ'}
                </li>
              </ul>
            </div>

            {/* Official Signature on Right */}
            <div className="sm:col-span-6 print:col-span-6 text-left sm:text-right print:text-right font-sans">
              <div className="text-slate-700 text-[12.5px] italic">
                {languageMode === 'en'
                  ? `Done at ${formatOrgPresetName(mission.signedPlace || 'រាជធានីភ្នំពេញ', 'en')}, on ${formatLocalizedDate(mission.signedDate, 'en')}`
                  : `ធ្វើនៅ ${mission.signedPlace || 'រាជធានីភ្នំពេញ'}, ថ្ងៃទី ${signatureDate.day} ខែ ${signatureDate.month} ឆ្នាំ ${signatureDate.year}`}
              </div>
              <div className="font-bold text-[13.5px] text-slate-900 mt-2.5 uppercase tracking-wide">
                {formatOrgPresetName(mission.signatoryTitle, languageMode) ||
                  (languageMode === 'en' ? 'Director General / President' : 'អគ្គនាយក / ប្រធានក្រុមហ៊ុន')}
              </div>

              {/* Official Digital Signature & Stamp */}
              <div className="relative h-[108px] print:h-[96px] flex items-center justify-start sm:justify-end print:justify-end sm:pr-6 print:pr-4">
                {mission.digitalSignatureDataUrl || mission.officialStampDataUrl ? (
                  <div className="relative inline-flex items-center justify-center min-w-[180px] h-[96px]">
                    {mission.officialStampDataUrl && (
                      <img
                        src={mission.officialStampDataUrl}
                        alt="Official Stamp"
                        className="h-24 w-24 object-contain opacity-85 -rotate-6 select-none pointer-events-none"
                      />
                    )}
                    {mission.digitalSignatureDataUrl && (
                      <img
                        src={mission.digitalSignatureDataUrl}
                        alt="Authorized Signature"
                        className={`h-16 max-w-[180px] object-contain ${
                          mission.officialStampDataUrl ? '-ml-12 relative z-10' : ''
                        }`}
                      />
                    )}
                  </div>
                ) : mission.status === 'approved' || mission.status === 'ongoing' || mission.status === 'completed' ? (
                  <div className="flex flex-col items-center gap-1 text-emerald-600/70 border border-dashed border-emerald-300 rounded-lg p-2.5 bg-emerald-50/20">
                    <span className="text-[10px] uppercase font-bold tracking-widest font-mono">
                      {t('បានអនុម័តតាមប្រព័ន្ធអេឡិចត្រូនិក', 'APPROVED ELECTRONICALLY')}
                    </span>
                    <span className="text-[9px] font-sans">
                      {languageMode === 'en' ? 'By:' : 'ដោយ៖'}{' '}
                      {mission.signatoryName || (languageMode === 'en' ? 'Authorized Signatory' : 'ប្រធានស្ថាប័ន')}
                    </span>
                  </div>
                ) : (
                  <span className="font-sans text-[11px] text-slate-400 italic">
                    {languageMode === 'en'
                      ? '( Official Signature & Stamp )'
                      : '( ហត្ថលេខា និងត្រាផ្លូវការ )'}
                  </span>
                )}
              </div>

              <div className="font-bold text-[14px] text-slate-950 font-sans underline decoration-slate-300 underline-offset-4 mt-2">
                {mission.signedByName ||
                  mission.signatoryName ||
                  (languageMode === 'en' ? 'Authorized Signatory Name' : 'ឈ្មោះអ្នកចុះហត្ថលេខា')}
              </div>
            </div>
          </div>
          </div>
        </div>
      </div>

      {onUpdateSignature && (
        <SignaturePadModal
          isOpen={signatureModalOpen}
          initialSignatureDataUrl={mission.digitalSignatureDataUrl}
          initialStampDataUrl={mission.officialStampDataUrl}
          savedDefaultSignatureDataUrl={savedSignatureDataUrl}
          savedDefaultStampDataUrl={savedStampDataUrl}
          initialSignedByName={mission.signedByName || mission.signatoryName}
          organization={mission.organization}
          signatoryTitle={mission.signatoryTitle}
          signedPlace={mission.signedPlace}
          languageMode={languageMode}
          onClose={() => setSignatureModalOpen(false)}
          onSave={(payload) => onUpdateSignature(mission.id, payload)}
        />
      )}
    </div>
  );
}
