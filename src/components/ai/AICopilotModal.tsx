import React, { useState } from 'react';
import { HFSettings, Workflow } from '../../types';
import { generateWorkflowWithAI } from '../../services/huggingFaceService';
import { X, Sparkles, Loader2, ArrowRight, AlertCircle, Wand2 } from 'lucide-react';

interface AICopilotModalProps {
  settings: HFSettings;
  onClose: () => void;
  onLoadWorkflow: (workflow: Workflow) => void;
}

const QUICK_PROMPTS = [
  'Build a customer support triage agent that classifies urgent tickets with Hugging Face, drafts a direct reply, and notifies Slack + Email.',
  'Create an invoice extraction pipeline that parses vendor, email, amount, and priority from PDF text, summarizes it, and saves to Postgres.',
  'Ek AI onboarding workflow banao jo new signup ka intent samjhe aur personalized welcome message generate kare.',
];

export const AICopilotModal: React.FC<AICopilotModalProps> = ({
  settings,
  onClose,
  onLoadWorkflow,
}) => {
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    workflow: Workflow;
    mode: 'live' | 'demo';
    model: string;
  } | null>(null);

  const handleGenerate = async () => {
    const clean = prompt.trim();
    if (!clean) return;
    setGenerating(true);
    setError(null);
    setPreview(null);
    try {
      const result = await generateWorkflowWithAI(clean, settings);
      setPreview(result);
    } catch (err: any) {
      setError(err?.message || 'Failed to generate workflow.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden text-xs animate-in fade-in zoom-in-95">
        <div className="p-5 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-gradient-to-tr from-fuchsia-600/30 to-cyan-500/30 border border-fuchsia-500/30 text-fuchsia-300">
              <Wand2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-base text-slate-100 flex items-center gap-2">
                <span>AI Workflow Copilot</span>
                <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-fuchsia-500/20 text-fuchsia-300 uppercase">
                  {settings.token.trim() ? 'LIVE HF' : 'DEMO MODE'}
                </span>
              </h3>
              <p className="text-[11px] text-slate-400">
                Describe your automation in English or Hinglish — Hugging Face builds the full DAG graph.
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

        <div className="p-5 space-y-4">
          <div className="space-y-2">
            <label className="block font-bold text-slate-300 uppercase tracking-wider text-[10px]">
              What do you want to automate?
            </label>
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. When a support ticket arrives, classify urgency with Hugging Face, generate a direct reply, and alert Slack..."
              className="w-full p-3 bg-slate-950 border border-slate-800 rounded-2xl text-slate-100 text-xs focus:outline-none focus:ring-1 focus:ring-fuchsia-500 leading-relaxed"
            />
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPrompt(q)}
                  className="text-[10px] px-2.5 py-1 rounded-full bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-slate-300 transition-colors text-left"
                >
                  {q.slice(0, 56)}…
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 flex items-center gap-2 text-[11px]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {preview && (
            <div className="p-4 rounded-2xl bg-slate-950/80 border border-fuchsia-500/30 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-black text-sm text-white">{preview.workflow.name}</h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">{preview.workflow.description}</p>
                </div>
                <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0 uppercase">
                  {preview.mode} • {preview.workflow.nodes.length} nodes
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {preview.workflow.nodes.map((n, i) => (
                  <React.Fragment key={n.id}>
                    <span className="px-2.5 py-1 rounded-xl bg-slate-900 border border-slate-800 text-[10px] font-bold text-slate-200">
                      {n.label}
                    </span>
                    {i < preview.workflow.nodes.length - 1 && (
                      <ArrowRight className="w-3 h-3 text-slate-500" />
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between">
          <span className="text-[10px] font-mono text-slate-500 truncate max-w-[260px]">
            Model: {settings.defaultModel}
          </span>
          <div className="flex items-center gap-2">
            {preview ? (
              <button
                type="button"
                onClick={() => {
                  onLoadWorkflow(preview.workflow);
                  onClose();
                }}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black shadow-lg shadow-emerald-500/20"
              >
                <span>Load onto Canvas</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating || !prompt.trim()}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-indigo-600 hover:from-fuchsia-500 hover:to-indigo-500 text-white font-black shadow-lg shadow-fuchsia-600/20 disabled:opacity-50"
            >
              {generating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Architecting DAG...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{preview ? 'Regenerate' : 'Generate DAG Workflow'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
