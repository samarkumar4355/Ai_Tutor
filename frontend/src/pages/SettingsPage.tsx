import React, { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Key, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { TUTOR_MODES, type AppSettings, type KnowledgeScope, type TutorMode } from '@/types';

interface SettingsPageProps {
  settings: AppSettings;
  onUpdated: (next: AppSettings) => void;
}

export function SettingsPage({ settings, onUpdated }: SettingsPageProps) {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [llmModel, setLlmModel] = useState(settings.llm_model);
  const [defaultMode, setDefaultMode] = useState<TutorMode>(settings.default_tutor_mode);
  const [defaultScope, setDefaultScope] = useState<KnowledgeScope>(settings.default_knowledge_scope);
  const [temperature, setTemperature] = useState(settings.temperature);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const next = await api.updateSettings({
        ...(apiKeyInput.trim() ? { gemini_api_key: apiKeyInput.trim() } : {}),
        llm_model: llmModel,
        default_tutor_mode: defaultMode,
        default_knowledge_scope: defaultScope,
        temperature,
      });
      onUpdated(next);
      setApiKeyInput('');
      toast.success('Settings saved!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleTestKey = async () => {
    setTesting(true);
    try {
      const res = await api.testKey();
      toast.success(`Gemini connected (${res.model}): "${res.reply}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Key verification failed');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <header className="px-6 py-4 border-b flex-shrink-0" style={{ borderColor: 'var(--border)' }}>
        <h1 className="font-display text-lg font-semibold" style={{ color: 'var(--text)' }}>
          Settings & Gemini Configuration
        </h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>
          Stored locally in SQLite so your API key stays on your machine
        </p>
      </header>

      <div className="flex-1 overflow-y-auto p-6">
        <form onSubmit={handleSave} className="max-w-xl space-y-6">
          {/* API Key */}
          <div className="rounded-2xl border p-5 space-y-3" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Key size={15} style={{ color: 'var(--accent)' }} />
                <h2 className="font-display text-sm font-semibold" style={{ color: 'var(--text)' }}>
                  Gemini API Key
                </h2>
              </div>
              {settings.has_api_key && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium" style={{ color: 'var(--success)' }}>
                  <CheckCircle2 size={12} />
                  Configured ({settings.masked_api_key})
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={settings.has_api_key ? 'Enter new key to replace current key' : 'AIza...'}
                  className="w-full px-3 py-2 pr-9 rounded-xl border text-sm outline-none font-mono"
                  style={{ background: 'var(--elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  className="absolute right-2.5 top-2.5"
                  style={{ color: 'var(--muted)' }}
                >
                  {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              <button
                type="button"
                onClick={handleTestKey}
                disabled={testing || !settings.has_api_key}
                className="px-3.5 py-2 rounded-xl text-xs font-medium border disabled:opacity-40"
                style={{ background: 'var(--elevated)', borderColor: 'var(--border)', color: 'var(--teal)' }}
              >
                {testing ? 'Testing...' : 'Test Key'}
              </button>
            </div>
          </div>

          {/* Model & Defaults */}
          <div className="rounded-2xl border p-5 space-y-4" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-center gap-2">
              <Sparkles size={15} style={{ color: 'var(--accent)' }} />
              <h2 className="font-display text-sm font-semibold" style={{ color: 'var(--text)' }}>
                Model & Tutoring Preferences
              </h2>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--muted)' }}>
                Gemini Model
              </label>
              <select
                value={llmModel}
                onChange={(e) => setLlmModel(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
                style={{ background: 'var(--elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
              >
                {settings.supported_models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} — {m.description}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--muted)' }}>
                  Default Tutor Mode
                </label>
                <select
                  value={defaultMode}
                  onChange={(e) => setDefaultMode(e.target.value as TutorMode)}
                  className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
                  style={{ background: 'var(--elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
                >
                  {TUTOR_MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--muted)' }}>
                  Default Knowledge Scope
                </label>
                <select
                  value={defaultScope}
                  onChange={(e) => setDefaultScope(e.target.value as KnowledgeScope)}
                  className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
                  style={{ background: 'var(--elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
                >
                  <option value="hybrid">Hybrid (Docs + General)</option>
                  <option value="knowledge_only">Docs Only (Strict RAG)</option>
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span style={{ color: 'var(--muted)' }}>Creativity (Temperature)</span>
                <span className="font-mono" style={{ color: 'var(--accent)' }}>{temperature.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.2}
                step={0.05}
                value={temperature}
                onChange={(e) => setTemperature(parseFloat(e.target.value))}
                className="w-full accent-lime-400"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl text-xs font-semibold transition-opacity hover:opacity-90"
            style={{ background: 'var(--accent)', color: '#101311' }}
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </form>
      </div>
    </div>
  );
}
