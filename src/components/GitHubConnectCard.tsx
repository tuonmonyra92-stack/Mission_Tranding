/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { AppSettings, DailyExpense, DEFAULT_APP_SETTINGS, MissionOrder } from '../types';
import { LanguageMode, tr } from '../utils/i18n';
import {
  AlertTriangle,
  Check,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  Github,
  Loader2,
  LogOut,
  RefreshCw,
} from 'lucide-react';

interface GitHubUser {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string;
  html_url: string;
}

interface GitHubBackupItem {
  id: string;
  description: string;
  updatedAt: string;
  htmlUrl: string;
  isPublic: boolean;
}

interface GitHubConnectCardProps {
  missions: MissionOrder[];
  dailyExpenses: DailyExpense[];
  settings: AppSettings;
  languageMode: LanguageMode;
  onImportBackup: (missions: MissionOrder[], expenses: DailyExpense[]) => void;
  onRestoreSettings?: (settings: AppSettings) => void;
}

const isSafeHttpsUrl = (raw?: string): boolean => {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

export default function GitHubConnectCard({
  missions,
  dailyExpenses,
  settings,
  languageMode,
  onImportBackup,
  onRestoreSettings,
}: GitHubConnectCardProps) {
  const t = (kh: string, en: string) => tr(languageMode, kh, en);

  const [configured, setConfigured] = useState<boolean>(true);
  const [callbackUrl, setCallbackUrl] = useState<string>('');
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [user, setUser] = useState<GitHubUser | null>(null);
  const [backups, setBackups] = useState<GitHubBackupItem[]>([]);
  const [loadingStatus, setLoadingStatus] = useState<boolean>(true);
  const [busyAction, setBusyAction] = useState<'connect' | 'backup' | 'list' | 'restore' | null>(null);
  const [notice, setNotice] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [copiedCallback, setCopiedCallback] = useState<boolean>(false);

  const authHeaders = useCallback(
    (tokenOverride?: string | null): Record<string, string> => {
      const headers: Record<string, string> = {
        'X-Requested-With': 'XMLHttpRequest',
      };
      const token = tokenOverride ?? sessionToken;
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      return headers;
    },
    [sessionToken]
  );

  const loadBackups = useCallback(
    async (tokenOverride?: string | null) => {
      setBusyAction('list');
      try {
        const res = await fetch('/api/github/backups', {
          credentials: 'include',
          headers: authHeaders(tokenOverride),
        });
        if (!res.ok) {
          if (res.status === 401) {
            setUser(null);
            setSessionToken(null);
            setBackups([]);
            return;
          }
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errData.error || 'Failed to load GitHub backups.');
        }
        const data = (await res.json()) as { backups?: GitHubBackupItem[] };
        setBackups(Array.isArray(data.backups) ? data.backups : []);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : t('មិនអាចទាញបញ្ជី GitHub បានទេ។', 'Failed to load GitHub backups.'));
      } finally {
        setBusyAction(null);
      }
    },
    [authHeaders]
  );

  const refreshConnection = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const [statusRes, meRes] = await Promise.all([
        fetch('/api/github/status', { credentials: 'include' }),
        fetch('/api/github/me', {
          credentials: 'include',
          headers: authHeaders(),
        }),
      ]);
      if (statusRes.ok) {
        const statusData = (await statusRes.json()) as { configured?: boolean; callbackUrl?: string };
        setConfigured(Boolean(statusData.configured));
        if (statusData.callbackUrl) setCallbackUrl(statusData.callbackUrl);
      }
      if (meRes.ok) {
        const meData = (await meRes.json()) as {
          connected?: boolean;
          sessionToken?: string;
          user?: GitHubUser | null;
        };
        if (meData.connected && meData.user) {
          if (meData.sessionToken) setSessionToken(meData.sessionToken);
          setUser(meData.user);
          await loadBackups(meData.sessionToken || null);
        } else {
          setUser(null);
          setBackups([]);
        }
      }
    } catch {
      // ignore transient startup network error
    } finally {
      setLoadingStatus(false);
    }
  }, [authHeaders, loadBackups]);

  useEffect(() => {
    void refreshConnection();
  }, [refreshConnection]);

  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      const origin = event.origin || '';
      if (
        origin !== window.location.origin &&
        !origin.endsWith('.run.app') &&
        !origin.includes('localhost')
      ) {
        return;
      }

      if (event.data?.type === 'GITHUB_OAUTH_ERROR') {
        setBusyAction(null);
        setErrorMsg(
          typeof event.data.error === 'string'
            ? event.data.error
            : t('ការតភ្ជាប់ GitHub ត្រូវបានបរាជ័យ។', 'GitHub connection failed.')
        );
        return;
      }

      if (event.data?.type === 'GITHUB_OAUTH_SUCCESS' && typeof event.data.claimCode === 'string') {
        setErrorMsg('');
        setBusyAction('connect');
        try {
          const claimRes = await fetch('/api/github/session/claim', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'XMLHttpRequest',
            },
            body: JSON.stringify({ claimCode: event.data.claimCode }),
          });
          const claimData = (await claimRes.json()) as {
            sessionToken?: string;
            user?: GitHubUser;
            error?: string;
          };
          if (!claimRes.ok || !claimData.sessionToken || !claimData.user) {
            throw new Error(claimData.error || 'Could not claim GitHub session.');
          }
          setSessionToken(claimData.sessionToken);
          setUser(claimData.user);
          setNotice(
            t(
              `បានភ្ជាប់គណនី GitHub (@${claimData.user.login}) ដោយជោគជ័យ!`,
              `Connected GitHub account (@${claimData.user.login})!`
            )
          );
          await loadBackups(claimData.sessionToken);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : t('មិនអាចភ្ជាប់ GitHub បានទេ។', 'Failed to connect GitHub.'));
        } finally {
          setBusyAction(null);
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [loadBackups, languageMode]);

  const handleConnectGitHub = async () => {
    setErrorMsg('');
    setNotice('');
    setBusyAction('connect');
    try {
      const res = await fetch('/api/github/auth-url', {
        credentials: 'include',
      });
      const data = (await res.json()) as { url?: string; error?: string; callbackUrl?: string };
      if (!res.ok || !data.url) {
        if (data.callbackUrl) setCallbackUrl(data.callbackUrl);
        if (res.status === 503) setConfigured(false);
        throw new Error(data.error || 'GitHub OAuth is not ready.');
      }

      const popup = window.open(data.url, 'github_oauth_popup', 'width=620,height=720');
      if (!popup) {
        setBusyAction(null);
        setErrorMsg(
          t(
            'កម្មវិធីរុករកបានបិទផ្ទាំង Popup។ សូមអនុញ្ញាតឱ្យបើក Popup ដើម្បីភ្ជាប់ GitHub។',
            'Popup was blocked by your browser. Please allow popups for this site to connect GitHub.'
          )
        );
      } else {
        // Release spinner if user closes popup manually
        const poll = window.setInterval(() => {
          if (popup.closed) {
            window.clearInterval(poll);
            setBusyAction((curr) => (curr === 'connect' ? null : curr));
          }
        }, 600);
      }
    } catch (err) {
      setBusyAction(null);
      setErrorMsg(err instanceof Error ? err.message : t('មិនអាចបើកទំព័រភ្ជាប់ GitHub បានទេ។', 'Failed to start GitHub connection.'));
    }
  };

  const handleDisconnect = async () => {
    setErrorMsg('');
    setNotice('');
    try {
      await fetch('/api/github/disconnect', {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(),
      });
    } finally {
      setSessionToken(null);
      setUser(null);
      setBackups([]);
      setNotice(t('បានផ្ដាច់ការតភ្ជាប់គណនី GitHub រួចរាល់។', 'Disconnected GitHub account.'));
    }
  };

  const handleSaveBackupToGitHub = async (existingGistId?: string) => {
    setErrorMsg('');
    setNotice('');
    setBusyAction('backup');
    try {
      const res = await fetch('/api/github/backups', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify({
          missions,
          dailyExpenses,
          settings,
          gistId: existingGistId,
        }),
      });
      const data = (await res.json()) as { backup?: GitHubBackupItem; error?: string };
      if (!res.ok || !data.backup) {
        throw new Error(data.error || 'Failed to save backup to GitHub.');
      }
      setNotice(
        t(
          'បានរក្សាទុកឯកសារបម្រុងទិន្នន័យទៅក្នុង GitHub Private Gist ដោយជោគជ័យ!',
          'Backup saved securely to your private GitHub Gist!'
        )
      );
      await loadBackups();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('មិនអាចរក្សាទុកទៅ GitHub បានទេ។', 'Failed to save backup to GitHub.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreFromGitHub = async (gistId: string) => {
    setErrorMsg('');
    setNotice('');
    setBusyAction('restore');
    try {
      const res = await fetch(`/api/github/backups/${encodeURIComponent(gistId)}`, {
        credentials: 'include',
        headers: authHeaders(),
      });
      const data = (await res.json()) as {
        missions?: MissionOrder[];
        dailyExpenses?: DailyExpense[];
        settings?: Partial<AppSettings>;
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.missions) || !Array.isArray(data.dailyExpenses)) {
        throw new Error(data.error || 'Failed to restore backup from GitHub.');
      }
      onImportBackup(data.missions, data.dailyExpenses);
      if (data.settings && onRestoreSettings) {
        onRestoreSettings({ ...DEFAULT_APP_SETTINGS, ...data.settings });
      }
      setNotice(
        t(
          `បានស្ដារ ${data.missions.length} បេសកកម្ម និង ${data.dailyExpenses.length} ចំណាយពី GitHub រួចរាល់!`,
          `Restored ${data.missions.length} missions and ${data.dailyExpenses.length} expenses from GitHub!`
        )
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('មិនអាចស្ដារទិន្នន័យពី GitHub បានទេ។', 'Failed to restore from GitHub.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyCallbackUrl = async () => {
    if (!callbackUrl) return;
    try {
      await navigator.clipboard.writeText(callbackUrl);
      setCopiedCallback(true);
      setTimeout(() => setCopiedCallback(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <section className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="p-2.5 rounded-xl bg-slate-900 text-white dark:bg-white/10 border border-slate-700/40 dark:border-white/15 shrink-0">
            <Github className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('ការតភ្ជាប់ GitHub និងបម្រុងទុក Gist', 'GitHub Integration & Private Backup')}
              </h3>
              {user && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                  @{user.login}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              {user
                ? t(
                    `បានភ្ជាប់ជាមួយគណនី ${user.name || user.login} · រក្សាទុក និងស្ដារបេសកកម្ម/ចំណាយជា Private GitHub Gist។`,
                    `Connected as ${user.name || user.login} · Back up and restore missions & expenses to private GitHub Gists.`
                  )
                : t(
                    'ភ្ជាប់គណនី GitHub ដើម្បីបម្រុងទុក និងស្ដារទិន្នន័យបេសកកម្ម និងចំណាយដោយសុវត្ថិភាពក្នុង Private Gist។',
                    'Connect your GitHub account to securely back up and restore mission & expense snapshots in private Gists.'
                  )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!user ? (
            <button
              type="button"
              disabled={loadingStatus || busyAction === 'connect'}
              onClick={() => void handleConnectGitHub()}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-50 font-bold rounded-xl text-xs transition flex items-center gap-2 shadow-sm cursor-pointer"
            >
              {busyAction === 'connect' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Github className="w-4 h-4" />
              )}
              <span>{t('ភ្ជាប់ជាមួយ GitHub', 'Connect GitHub')}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => void handleSaveBackupToGitHub()}
                className="px-3.5 py-2 bg-gradient-to-b from-emerald-400 to-emerald-500 hover:from-emerald-300 hover:to-emerald-400 text-black font-bold rounded-xl text-xs transition flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'backup' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="w-3.5 h-3.5" />
                )}
                <span>{t('បម្រុងទុកថ្មីទៅ GitHub', 'New GitHub Backup')}</span>
              </button>

              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => void loadBackups()}
                className="p-2 glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 rounded-xl transition cursor-pointer disabled:opacity-50"
                title={t('ផ្ទុកបញ្ជីឡើងវិញ', 'Refresh GitHub Backups')}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'list' ? 'animate-spin' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => void handleDisconnect()}
                className="px-3 py-2 glass-subpanel hover:bg-red-500/15 hover:border-red-400/40 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t('ផ្ដាច់', 'Disconnect')}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {!configured && !user && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs space-y-2">
          <div className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {t(
                'ត្រូវការកំណត់ GITHUB_CLIENT_ID និង GITHUB_CLIENT_SECRET ជាមុនសិន',
                'GitHub OAuth Credentials Required in Secrets'
              )}
            </span>
          </div>
          <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
            {t(
              'បង្កើត OAuth App នៅ GitHub Developer Settings រួចប្រើ Callback URL ខាងក្រោម ហើយបន្ថែម GITHUB_CLIENT_ID និង GITHUB_CLIENT_SECRET ក្នុង Secrets។',
              'Create a GitHub OAuth App with the callback URL below, then add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in AI Studio Settings > Secrets.'
            )}
          </p>
          {callbackUrl && (
            <div className="flex items-center gap-2 p-2 rounded-lg bg-white/70 dark:bg-black/30 border border-slate-200 dark:border-white/10">
              <code className="text-[11px] font-mono text-slate-800 dark:text-amber-300 truncate flex-1">
                {callbackUrl}
              </code>
              <button
                type="button"
                onClick={() => void handleCopyCallbackUrl()}
                className="px-2 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
              >
                {copiedCallback ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedCallback ? t('បានចម្លង', 'Copied') : t('ចម្លង URL', 'Copy')}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-400/35 text-red-700 dark:text-red-300 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {user && (
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between gap-3 p-3 rounded-xl glass-subpanel">
            <div className="flex items-center gap-2.5 min-w-0">
              {isSafeHttpsUrl(user.avatar_url) && (
                <img
                  src={user.avatar_url}
                  alt={user.login}
                  className="w-8 h-8 rounded-full border border-slate-200 dark:border-white/15 shrink-0"
                />
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {user.name || `@${user.login}`}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  @{user.login}
                </div>
              </div>
            </div>
            {isSafeHttpsUrl(user.html_url) && (
              <a
                href={user.html_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 shrink-0"
              >
                <span>{t('មើល Profile', 'GitHub Profile')}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          {backups.length > 0 ? (
            <div className="space-y-2">
              <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wide">
                {t('ឯកសារបម្រុងលើ GitHub Gist', 'Saved GitHub Gist Backups')} ({backups.length})
              </div>
              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                {backups.map((b) => (
                  <div
                    key={b.id}
                    className="p-2.5 rounded-xl glass-subpanel flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {b.description}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                        {new Date(b.updatedAt).toLocaleString()} · {b.isPublic ? 'Public' : 'Private'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => void handleSaveBackupToGitHub(b.id)}
                        className="px-2.5 py-1.5 rounded-lg glass-subpanel hover:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold transition cursor-pointer disabled:opacity-50"
                      >
                        {t('អាប់ដេត', 'Update')}
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => void handleRestoreFromGitHub(b.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 border border-sky-500/30 text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-3 h-3" />
                        <span>{t('ស្ដារ', 'Restore')}</span>
                      </button>
                      {isSafeHttpsUrl(b.htmlUrl) && (
                        <a
                          href={b.htmlUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg glass-subpanel text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                          title="Open Gist on GitHub"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-xl glass-subpanel text-xs text-slate-500 dark:text-slate-400 text-center">
              {t(
                'មិនទាន់មានឯកសារបម្រុងលើ GitHub នៅឡើយទេ។ ចុច "បម្រុងទុកថ្មីទៅ GitHub" ដើម្បីរក្សាទុក។',
                'No GitHub Gist backups yet. Click "New GitHub Backup" to create your first private snapshot.'
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
