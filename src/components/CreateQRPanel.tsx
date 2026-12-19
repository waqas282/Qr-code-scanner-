import { Check, Download, ScanLine } from 'lucide-react';

interface CreateQRPanelProps {
  qrInput: string;
  hasQrImage: boolean;
  downloadedRecently: boolean;
  onChangeInput: (val: string) => void;
  onDownloadGenerated: () => void;
  onTestGenerated: () => void;
}

const PRESETS = [
  { label: 'Sample Number', value: '9842105573' },
  { label: 'Website Link', value: 'https://example.com/verify/4820' },
  { label: 'Wi-Fi Login', value: 'WIFI:T:WPA;S:StudioGuest;P:BluePass2026;;' },
];

export function CreateQRPanel({
  qrInput,
  hasQrImage,
  downloadedRecently,
  onChangeInput,
  onDownloadGenerated,
  onTestGenerated,
}: CreateQRPanelProps) {
  return (
    <div className="mt-4 rounded-2xl border border-sky-400/20 bg-[#06122e]/85 p-4 shadow-inner">
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((preset) => {
          const active = qrInput === preset.value;
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() => onChangeInput(preset.value)}
              className={`min-h-[38px] cursor-pointer rounded-xl px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] whitespace-nowrap ${
                active
                  ? 'border border-[#38bdf8]/50 bg-[#0ea5e9]/20 text-[#7dd3fc]'
                  : 'border border-sky-300/15 bg-sky-950/50 text-sky-100/80 hover:bg-sky-900/50 hover:text-white'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <div className="mt-3">
        <div className="mb-1.5 flex items-center justify-between">
          <label htmlFor="qr-generator-input" className="text-xs font-medium text-sky-100">
            Enter Number, Link, or Text
          </label>
          <span className="font-mono text-[11px] text-sky-300/75 tabular-nums">
            {qrInput.length} chars
          </span>
        </div>
        <textarea
          id="qr-generator-input"
          rows={3}
          value={qrInput}
          onChange={(e) => onChangeInput(e.target.value)}
          placeholder="Type numbers, a URL, or any message..."
          className="w-full resize-none rounded-xl border border-sky-300/20 bg-[#040c22] px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-sky-300/40 focus:border-[#38bdf8] focus:outline-none focus:ring-2 focus:ring-[#38bdf8]/25"
        />
      </div>

      {/* Download & Test Buttons Placed Directly Below the Input Field */}
      <div className="mt-3.5 flex w-full items-center gap-2.5">
        <button
          type="button"
          disabled={!hasQrImage}
          onClick={onDownloadGenerated}
          className="flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#38bdf8] via-[#0ea5e9] to-[#2563eb] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_6px_20px_rgba(14,165,233,0.35)] transition-transform duration-150 hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] whitespace-nowrap"
        >
          {downloadedRecently ? (
            <>
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Downloaded PNG</span>
            </>
          ) : (
            <>
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Download QR</span>
            </>
          )}
        </button>

        <button
          type="button"
          disabled={!hasQrImage}
          onClick={onTestGenerated}
          className="flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-sky-300/20 bg-sky-950/60 px-4 py-2.5 text-sm font-semibold text-white transition-transform duration-150 hover:bg-sky-900/60 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] whitespace-nowrap"
        >
          <ScanLine className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Test Scan</span>
        </button>
      </div>
    </div>
  );
}
