import React, { useState } from 'react';
import { HFSettings } from '../../types';
import {
  DEFAULT_HF_BASE_URL,
  HF_MODEL_CATALOG,
  testHuggingFaceConnection,
} from '../../services/huggingFaceService';
import {
  X,
  Brain,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Zap,
} from 'lucide-react';

interface AISettingsModalProps {
  settings: HFSettings;
  onSave: (next: HFSettings) => void;
  onClose: () => void;
}

export const AISettingsModal: React.FC<AISettingsModalProps> = ({
  settings,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<HFSettings>({ ...settings });
  const [showToken, setShowToken] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testHuggingFaceConnection(draft);
    setTestResult({ ok: res.ok, message: res.message });
    setTesting(false);
  };

  const handleSave = () => {
    onSave({
      ...draft,
      token: draft.token.trim(),
      defaultModel: draft.defaultModel.trim() || HF_MODEL_CATALOG[0].id,
      baseUrl: (draft.baseUrl || DEFAULT_HF_BASE_URL).trim().replace(/\/+$/, ''),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-xl w-full shadow-2xl overflow-hidden text-xs animate-in fade-in zoom-in-95">
        <div className="p-5 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-gradient-to-tr from-fuchsia-600/30 to-indigo-600/30 border border-fuchsia-500/30 text-fuchsia-300">
              <Brain className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-base text-slate-100">Hugging Face AI Settings</h3>
              <p className="text-[11px] text-slate-400">
                Inference Providers Router ({DEFAULT_HF_BASE_URL})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          <div className="p-3 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 flex items-start gap-2.5 text-[11px] text-slate-300 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Your token is stored <strong>only in your browser</strong> (<code className="text-emerald-300">localStorage</code>) and never committed to GitHub.
              Leave it empty to run workflows in <strong>Demo Mode</strong>.
            </span>
          </div>

          <div>
            <label className="flex items-center justify-between font-bold text-slate-300 uppercase tracking-wider text-[10px] mb-1.5">
              <span className="flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-fuchsia-400" />
                Hugging Face Access Token (HF_TOKEN)
              </span>
              <a
                href="https://huggingface.co/settings/tokens"
                target="_blank"
                rel="noreferrer"
                className="text-indigo-400 hover:text-indigo-300 normal-case font-semibold"
              >
                Get token ↗
              </a>
            </label>
            <div className="relative">
              <input
                type={showToken ? 'text' : 'password'}
                value={draft.token}
                onChange={(e) => setDraft({ ...draft, token: e.target.value })}
                placeholder="hf_..."
                className="w-full pl-3 pr-10 py-2.5 bg-slate-950 border border-slate-800 rounded-xl font-mono text-slate-100 focus:outline-none focus:ring-1 focus:ring-fuchsia-500"
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1"
                title={showToken ? 'Hide token' : 'Show token'}
              >
                {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[10px] text-slate-500 mt-1">
              Requires a fine-grained token with <em>Make calls to Inference Providers</em> permission (HF credits or PRO).
            </p>
          </div>

          <div>
            <label className="block font-bold text-slate-300 uppercase tracking-wider text-[10px] mb-1.5">
              Default Frontier Model
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2">
              {HF_MODEL_CATALOG.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setDraft({ ...draft, defaultModel: m.id })}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    draft.defaultModel === m.id
                      ? 'bg-fuchsia-500/15 border-fuchsia-500 text-white'
                      : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-[11px]">{m.label}</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-slate-800 text-fuchsia-300 font-bold">
                      {m.badge}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">{m.description}</p>
                </button>
              ))}
            </div>
            <input
              type="text"
              value={draft.defaultModel}
              onChange={(e) => setDraft({ ...draft, defaultModel: e.target.value })}
              placeholder="Or enter any Hugging Face model ID..."
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl font-mono text-[11px] text-fuchsia-300 focus:outline-none focus:ring-1 focus:ring-fuchsia-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-300 uppercase tracking-wider text-[10px] mb-1.5">
                Router Policy Suffix
              </label>
              <select
                value={draft.routingPolicy}
                onChange={(e) =>
                  setDraft({ ...draft, routingPolicy: e.target.value as HFSettings['routingPolicy'] })
                }
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl font-bold text-slate-200"
              >
                <option value="default">Default (Balanced)</option>
                <option value="fastest">:fastest (Lowest Latency)</option>
                <option value="cheapest">:cheapest (Lowest Cost)</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-300 uppercase tracking-wider text-[10px] mb-1.5">
                Router Base URL
              </label>
              <input
                type="text"
                value={draft.baseUrl}
                onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl font-mono text-[11px] text-slate-200"
              />
            </div>
          </div>

          {testResult && (
            <div
              className={`p-3 rounded-xl border flex items-center gap-2 text-[11px] font-semibold ${
                testResult.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span className="break-all">{testResult.message}</span>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleTest}
            disabled={testing || !draft.token.trim()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold disabled:opacity-50"
          >
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5 text-amber-400" />}
            <span>Test Connection</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-slate-400 hover:text-white font-bold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-indigo-600 hover:from-fuchsia-500 hover:to-indigo-500 text-white font-black shadow-lg shadow-fuchsia-600/20"
            >
              Save AI Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
