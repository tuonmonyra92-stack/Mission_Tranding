/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  Clock,
  FileCheck2,
  Loader2,
  MapPin,
  Sparkles,
  Users,
  Wand2,
} from 'lucide-react';
import { formatDestinationsWithDistricts } from '../data/cambodiaDistricts';
import { formatOrgPresetName, LanguageMode, tr } from '../utils/i18n';

export type AssistantTone = 'government' | 'corporate' | 'technical';

export interface ObjectiveSuggestionItem {
  styleLabel: string;
  titleSuggestion: string;
  objective: string;
  expectedOutcome: string;
}

interface MissionObjectiveAssistantProps {
  destinations: string[];
  destinationDistricts?: Record<string, string[]>;
  organization?: string;
  subOrganization?: string;
  title?: string;
  durationDays?: number;
  transportation?: string;
  teamSize?: number;
  purposeNotes: string;
  onPurposeNotesChange: (next: string) => void;
  languageMode?: LanguageMode;
  onApplySuggestion: (
    suggestion: ObjectiveSuggestionItem,
    includeTitle: boolean
  ) => void;
}

const PURPOSE_TEMPLATES = [
  {
    km: 'ត្រួតពិនិត្យប្រតិបត្តិការសាខា និងផ្ទៀងផ្ទាត់បញ្ជីគណនេយ្យ',
    en: 'Branch Operations & Accounting Audit',
  },
  {
    km: 'ដំឡើង ត្រួតពិនិត្យ និងថែទាំប្រព័ន្ធបច្ចេកវិទ្យាព័ត៌មាន និងបណ្តាញ',
    en: 'IT Systems & Network Deployment',
  },
  {
    km: 'រៀបចំវគ្គបណ្តុះបណ្តាលពង្រឹងសមត្ថភាពបុគ្គលិកតាមតំបន់',
    en: 'Regional Staff Training & Coaching',
  },
  {
    km: 'ជួបប្រជុំសម្របសម្រួលជាមួយអាជ្ញាធរមូលដ្ឋាន និងដៃគូសហការ',
    en: 'Stakeholder & Partner Coordination',
  },
  {
    km: 'ចុះវាយតម្លៃវឌ្ឍនភាពគម្រោង និងប្រមូលទិន្នន័យជាក់ស្តែង',
    en: 'Project Evaluation & Data Collection',
  },
] as const;

export default function MissionObjectiveAssistant({
  destinations,
  destinationDistricts,
  organization,
  subOrganization,
  title,
  durationDays,
  transportation,
  teamSize,
  purposeNotes,
  onPurposeNotesChange,
  languageMode = 'bilingual',
  onApplySuggestion,
}: MissionObjectiveAssistantProps) {
  const t = (km: string, en: string) => tr(languageMode, km, en);

  const [tone, setTone] = useState<AssistantTone>('government');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [suggestions, setSuggestions] = useState<ObjectiveSuggestionItem[]>([]);
  const [appliedIndex, setAppliedIndex] = useState<number | null>(null);

  const destinationSummary =
    destinations.length > 0
      ? formatDestinationsWithDistricts(destinations, destinationDistricts, languageMode)
      : t('មិនទាន់ជ្រើសរើសខេត្តគោលដៅ', 'No destination selected yet');

  const handleSuggest = async () => {
    const cleanPurpose = purposeNotes.trim();
    if (!cleanPurpose && destinations.length === 0 && !(title || '').trim()) {
      setError(
        t(
          'សូមជ្រើសរើសខេត្តគោលដៅ ឬវាយបញ្ចូលគោលបំណងនៃបេសកកម្មជាមុនសិន។',
          'Please select a destination or enter a brief mission purpose first.'
        )
      );
      return;
    }

    setIsLoading(true);
    setError('');
    setAppliedIndex(null);

    try {
      const response = await fetch('/api/ai/suggest-objectives', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purpose: cleanPurpose,
          destinations,
          destinationDistricts,
          organization,
          subOrganization,
          title,
          durationDays,
          transportation,
          teamSize,
          tone,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        suggestions?: ObjectiveSuggestionItem[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(
          typeof data?.error === 'string' && data.error
            ? data.error
            : t('មានបញ្ហាក្នុងការទាក់ទងជំនួយការ AI', 'Failed to reach AI assistant.')
        );
      }

      if (!Array.isArray(data.suggestions) || data.suggestions.length === 0) {
        throw new Error(
          t('AI មិនទាន់អាចបង្កើតសំណេរបានទេ។ សូមព្យាយាមម្តងទៀត។', 'No suggestions returned. Please try again.')
        );
      }

      setSuggestions(data.suggestions);
    } catch (err: any) {
      setError(
        err?.message ||
          t(
            'មិនអាចភ្ជាប់ទៅកាន់ម៉ាស៊ីនមេ ឬ AI Key មិនទាន់ត្រូវបានកំណត់!',
            'Unable to connect to server or AI service.'
          )
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-gradient-to-br from-amber-500/12 via-amber-500/5 to-sky-500/5 backdrop-blur-md border border-amber-400/35 dark:border-amber-400/25 rounded-2xl p-5 space-y-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="p-2 bg-gradient-to-b from-amber-400 to-amber-500 text-black rounded-xl shadow-sm shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white font-sans">
              {t('ម៉ូឌុលជំនួយការ AI ស្នើសំណេរកម្មវត្ថុផ្លូវការ', 'AI Official Objective Suggestion Assistant')}
            </h4>
            <p className="text-[11px] text-amber-800 dark:text-amber-300/90 mt-0.5">
              {t(
                'ប្រើព័ត៌មានទីតាំងគោលដៅ និងគោលបំណងរបស់អ្នក ដើម្បីណែនាំសំណេរភាសាខ្មែររដ្ឋបាលផ្លូវការ ៣ ជម្រើសភ្លាមៗ។',
                'Uses your destination & purpose to suggest 3 tailored formal Khmer administrative drafts.'
              )}
            </p>
          </div>
        </div>

        {/* Document Tone Switcher */}
        <div className="flex items-center gap-1 p-1 glass-subpanel rounded-xl shrink-0 self-start">
          {(
            [
              { id: 'government', km: 'រដ្ឋបាលរដ្ឋ', en: 'Official' },
              { id: 'corporate', km: 'ក្រុមហ៊ុន', en: 'Corporate' },
              { id: 'technical', km: 'បច្ចេកទេស', en: 'Technical' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTone(item.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                tone === item.id
                  ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black font-bold shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t(item.km, item.en)}
            </button>
          ))}
        </div>
      </div>

      {/* Auto-Synced Context Pills */}
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
            destinations.length > 0
              ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-800 dark:text-emerald-300 font-semibold'
              : 'glass-subpanel text-slate-500 dark:text-slate-400'
          }`}
        >
          <MapPin className="w-3.5 h-3.5 shrink-0" />
          <span>{destinationSummary}</span>
        </span>

        {organization && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg glass-subpanel text-slate-700 dark:text-slate-300">
            <Building2 className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="truncate max-w-[220px]">
              {formatOrgPresetName(organization, languageMode)}
            </span>
          </span>
        )}

        {typeof durationDays === 'number' && durationDays > 0 && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg glass-subpanel text-slate-700 dark:text-slate-300 font-mono tabular-nums">
            <Clock className="w-3 h-3 text-sky-500 shrink-0" />
            <span>
              {durationDays} {t('ថ្ងៃ', 'days')}
            </span>
          </span>
        )}

        {typeof teamSize === 'number' && teamSize > 0 && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg glass-subpanel text-slate-700 dark:text-slate-300 font-mono tabular-nums">
            <Users className="w-3 h-3 text-indigo-500 shrink-0" />
            <span>
              {teamSize} {t('នាក់', 'staff')}
            </span>
          </span>
        )}
      </div>

      {/* Quick Purpose Chips */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block">
          {t('គំរូគោលបំណងរហ័ស៖', 'Quick Mission Purpose Templates:')}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {PURPOSE_TEMPLATES.map((tpl) => (
            <button
              key={tpl.km}
              type="button"
              onClick={() =>
                onPurposeNotesChange(
                  purposeNotes.trim() ? `${purposeNotes.trim()} · ${tpl.km}` : tpl.km
                )
              }
              className="px-2.5 py-1 rounded-lg glass-subpanel hover:border-amber-500/45 text-[11px] text-slate-700 dark:text-slate-200 hover:text-amber-700 dark:hover:text-amber-300 transition cursor-pointer"
            >
              + {t(tpl.km, tpl.en)}
            </button>
          ))}
        </div>
      </div>

      {/* Purpose / Draft Notes Input */}
      <div className="space-y-2">
        <textarea
          value={purposeNotes}
          onChange={(e) => onPurposeNotesChange(e.target.value)}
          placeholder={t(
            'វាយគោលបំណងនៃការចុះបេសកកម្ម ឧ. ចុះពិនិត្យសាខា ដំឡើងប្រព័ន្ធ Network និងប្រជុំជាមួយក្រុមការងារខេត្ត...',
            'Describe the mission purpose e.g. audit provincial branches, install network equipment, and train local staff...'
          )}
          className="w-full h-20 p-3 text-xs glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
        />

        {error && (
          <div className="flex items-start gap-2 text-red-600 dark:text-red-400 text-xs bg-red-500/10 backdrop-blur-sm p-2.5 border border-red-400/30 rounded-lg">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {t(
              'គន្លឹះ៖ អ្នកអាចចុចបង្កើតដោយគ្រាន់តែជ្រើសរើសខេត្តគោលដៅក៏បាន ឬបន្ថែមគោលបំណងខាងលើដើម្បីទទួលបានសំណេរកាន់តែច្បាស់។',
              'Tip: Works with just a destination selected, or add specific purpose notes above for tailored wording.'
            )}
          </span>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void handleSuggest()}
            className="px-4 py-2 text-xs bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-bold rounded-xl border border-white/40 transition shadow-[0_6px_16px_rgba(245,158,11,0.25),inset_0_1px_0_rgba(255,255,255,0.45)] flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{t('កំពុងណែនាំសំណេរផ្លូវការ...', 'Suggesting formal drafts...')}</span>
              </>
            ) : (
              <>
                <Wand2 className="w-3.5 h-3.5" />
                <span>{t('ស្នើសំណេរកម្មវត្ថុផ្លូវការ (៣ ជម្រើស)', 'Suggest Formal Objectives')}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* AI Generated Formal Suggestions */}
      {suggestions.length > 0 && (
        <div className="space-y-3 pt-2 border-t border-amber-500/20">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              {t('ជ្រើសរើសសំណេរផ្លូវការណាមួយខាងក្រោម៖', 'Select one of the official Khmer drafts below:')}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {suggestions.map((item, idx) => {
              const isApplied = appliedIndex === idx;
              return (
                <div
                  key={idx}
                  className={`rounded-xl p-4 space-y-2.5 border transition ${
                    isApplied
                      ? 'bg-emerald-500/10 border-emerald-500/45'
                      : 'glass-subpanel border-slate-200/80 dark:border-white/10 hover:border-amber-500/45'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-[10.5px] font-bold">
                      {item.styleLabel}
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.titleSuggestion && (
                        <button
                          type="button"
                          onClick={() => {
                            onApplySuggestion(item, true);
                            setAppliedIndex(idx);
                          }}
                          className="px-2.5 py-1 rounded-lg glass-subpanel hover:bg-amber-500/15 text-slate-700 dark:text-slate-200 text-[11px] font-semibold transition cursor-pointer"
                        >
                          {t('ប្រើទាំងចំណងជើង + កម្មវត្ថុ', 'Apply Title + Objective')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onApplySuggestion(item, false);
                          setAppliedIndex(idx);
                        }}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1 cursor-pointer ${
                          isApplied
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber-500 hover:bg-amber-400 text-black'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>
                          {isApplied
                            ? t('បានប្រើសំណេរនេះ', 'Applied')
                            : t('ប្រើកម្មវត្ថុនេះ', 'Use Objective')}
                        </span>
                      </button>
                    </div>
                  </div>

                  {item.titleSuggestion && (
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      <span className="text-slate-500 dark:text-slate-400 font-normal">
                        {t('ចំណងជើងស្នើ៖', 'Suggested Title:')}{' '}
                      </span>
                      {item.titleSuggestion}
                    </div>
                  )}

                  <div className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed bg-white/60 dark:bg-black/20 rounded-lg p-2.5 border border-slate-200/70 dark:border-white/[0.06]">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {t('ប្រការ ២ (កម្មវត្ថុ)៖ ', 'Article 2 (Objective): ')}
                    </span>
                    {item.objective}
                  </div>

                  {item.expectedOutcome && (
                    <div className="text-[11.5px] text-slate-700 dark:text-slate-300 leading-relaxed">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {t('លទ្ធផលរំពឹងទុក៖ ', 'Expected Outcome: ')}
                      </span>
                      {item.expectedOutcome}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
