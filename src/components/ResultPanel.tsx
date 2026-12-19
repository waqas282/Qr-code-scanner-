import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, ExternalLink, Mail, Phone, Trash2, X } from 'lucide-react';
import { classifyQRPayload, type ScanRecord } from '../utils/qrDecoder';

interface ResultPanelProps {
  activeResult: string | null;
  activeSource: 'upload' | 'camera' | null;
  history: ScanRecord[];
  onClearActive: () => void;
  onSelectHistory: (record: ScanRecord) => void;
  onClearHistory: () => void;
}

export function ResultPanel({
  activeResult,
  activeSource,
  history,
  onClearActive,
  onSelectHistory,
  onClearHistory,
}: ResultPanelProps) {
  const [copiedMain, setCopiedMain] = useState(false);
  const [copiedWifiPass, setCopiedWifiPass] = useState(false);
  const [copiedHistoryId, setCopiedHistoryId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const classified = activeResult ? classifyQRPayload(activeResult) : null;

  const copyText = async (text: string, onSuccess: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onSuccess();
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      onSuccess();
    }
  };

  const handleCopyMain = () => {
    if (!activeResult) return;
    copyText(activeResult, () => {
      setCopiedMain(true);
      window.setTimeout(() => setCopiedMain(false), 2000);
    });
  };

  const handleCopyWifiPass = (password: string) => {
    copyText(password, () => {
      setCopiedWifiPass(true);
      window.setTimeout(() => setCopiedWifiPass(false), 2000);
    });
  };

  const handleCopyHistory = (record: ScanRecord) => {
    copyText(record.data, () => {
      setCopiedHistoryId(record.id);
      window.setTimeout(() => setCopiedHistoryId(null), 1600);
    });
  };

  const formatTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (!activeResult && history.length === 0) {
    return null;
  }

  return (
    <div className="mt-5 space-y-3">
      {/* Extracted Result Card (shown only when a scan result is active) */}
      {activeResult && classified && (
        <div className="rounded-2xl border border-[#38bdf8]/40 bg-[#06122e]/95 p-4 transition-all duration-200">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#38bdf8]">
                Extracted Code / Number
              </h2>
              <p className="mt-1 text-xs text-sky-200/75">
                <span>{classified.label}</span>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span className="tabular-nums">{classified.detail}</span>
                {activeSource && (
                  <>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>{activeSource === 'camera' ? 'Live Camera' : 'Uploaded Image'}</span>
                  </>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onClearActive}
              aria-label="Clear extracted result"
              className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg text-sky-200/70 transition-colors hover:bg-sky-900/40 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3 max-h-36 overflow-y-auto rounded-xl border border-sky-300/15 bg-[#040c22] px-3.5 py-2.5 font-mono text-base font-semibold leading-relaxed text-white break-all select-all tabular-nums">
            {activeResult}
          </div>

          {classified.wifi && (
            <div className="mt-3 space-y-1.5 border-t border-sky-300/15 pt-3 text-xs">
              <div className="flex items-center justify-between gap-4">
                <span className="text-sky-200/70">Network</span>
                <span className="font-mono font-medium text-slate-100 truncate">
                  {classified.wifi.ssid || 'Hidden'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-sky-200/70">Security</span>
                <span className="font-mono text-slate-200">{classified.wifi.security}</span>
              </div>
              {classified.wifi.password && (
                <div className="flex items-center justify-between gap-4">
                  <span className="text-sky-200/70">Password</span>
                  <button
                    type="button"
                    onClick={() => handleCopyWifiPass(classified.wifi!.password)}
                    className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 font-mono font-medium text-[#38bdf8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8]"
                  >
                    <span>{copiedWifiPass ? 'Password Copied' : classified.wifi.password}</span>
                    {copiedWifiPass ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopyMain}
              className="flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#38bdf8] via-[#0ea5e9] to-[#2563eb] px-4 py-2 text-sm font-semibold text-white shadow-[0_6px_20px_rgba(14,165,233,0.35)] transition-transform duration-150 hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] whitespace-nowrap"
            >
              {copiedMain ? (
                <>
                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Copy Result</span>
                </>
              )}
            </button>

            {classified.href && (
              <a
                href={classified.href}
                target={classified.kind === 'url' ? '_blank' : undefined}
                rel={classified.kind === 'url' ? 'noopener noreferrer' : undefined}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-sky-300/20 bg-sky-950/60 px-4 py-2 text-sm font-semibold text-white transition-transform duration-150 hover:bg-sky-900/60 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] whitespace-nowrap"
              >
                {classified.kind === 'email' ? (
                  <>
                    <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Send Email</span>
                  </>
                ) : classified.kind === 'phone' ? (
                  <>
                    <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Call Number</span>
                  </>
                ) : (
                  <>
                    <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Open Link</span>
                  </>
                )}
              </a>
            )}
          </div>
        </div>
      )}

      {/* Compact Collapsible Recent Scans Drawer (no side strip) */}
      {history.length > 0 && (
        <div className="border-t border-white/[0.08] pt-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setHistoryOpen((prev) => !prev)}
              className="flex min-h-[40px] cursor-pointer items-center gap-2 text-xs font-medium text-slate-300 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00d4ff]"
            >
              <span>Recent Scans ({history.length})</span>
              {historyOpen ? (
                <ChevronUp className="h-4 w-4 text-slate-400" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
              )}
            </button>

            {historyOpen && (
              <button
                type="button"
                onClick={onClearHistory}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-400 transition-colors hover:text-rose-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00d4ff]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            )}
          </div>

          {historyOpen && (
            <ul className="mt-2 divide-y divide-white/[0.06] rounded-xl border border-white/[0.06] bg-black/30 px-2">
              {history.slice(0, 5).map((item) => {
                const isSelected = activeResult === item.data;
                const isCopied = copiedHistoryId === item.id;
                return (
                  <li key={item.id} className="flex items-center justify-between gap-2 py-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectHistory(item)}
                      className="flex min-h-[44px] min-w-0 flex-1 cursor-pointer flex-col justify-center rounded-lg px-2 text-left transition-colors hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00d4ff]"
                    >
                      <span
                        className={`truncate font-mono text-xs font-medium ${
                          isSelected ? 'text-[#00d4ff]' : 'text-slate-200'
                        }`}
                      >
                        {item.data}
                      </span>
                      <span className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                        {item.label} · {formatTime(item.scannedAt)}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyHistory(item)}
                      aria-label={`Copy ${item.label}`}
                      className="flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00d4ff]"
                    >
                      {isCopied ? (
                        <Check className="h-4 w-4 text-[#00ffcc]" aria-hidden="true" />
                      ) : (
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
