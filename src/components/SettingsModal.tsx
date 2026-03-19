import React, { useState, useEffect } from 'react';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { useToast } from './Toast';
import { supabase } from '../services/supabaseClient';
import './SettingsModal.css';

export interface AppSettings {
  apiKey: string;
  photoroomApiKey: string;
  toneOfVoice: string;
  customFooter: string;
  currency: string;
}

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (settings: AppSettings) => void;
  initialSettings: AppSettings;
}

const CURRENCIES = [
  { code: 'GBP', symbol: '£', label: '£ GBP (British Pound)' },
  { code: 'EUR', symbol: '€', label: '€ EUR (Euro)' },
  { code: 'USD', symbol: '$', label: '$ USD (US Dollar)' },
  { code: 'AUD', symbol: 'A$', label: 'A$ AUD (Australian Dollar)' },
  { code: 'CAD', symbol: 'C$', label: 'C$ CAD (Canadian Dollar)' },
];

async function testGeminiKey(apiKey: string): Promise<boolean> {
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
  const result = await model.generateContent('Reply with the single word: ok');
  const text = result.response.text().toLowerCase().trim();
  return text.includes('ok');
}

async function testPhotoroomKey(apiKey: string): Promise<boolean> {
  // 1×1 white PNG in base64
  const tiny1x1PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQI12NgYGBgAAAABQABpfZFQAAAAAElFTkSuQmCC';
  const blob = await fetch(`data:image/png;base64,${tiny1x1PNG}`).then(r => r.blob());
  const formData = new FormData();
  formData.append('image_file', blob, 'test.png');
  const resp = await fetch('/api/photoroom/v1/segment', {
    method: 'POST',
    headers: { 'x-api-key': apiKey },
    body: formData,
  });
  return resp.ok;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose, onSave, initialSettings }) => {
  const { toast } = useToast();
  const [settings, setSettings] = useState<AppSettings>(initialSettings);
  const [testingGemini, setTestingGemini] = useState(false);
  const [testingPhotoroom, setTestingPhotoroom] = useState(false);

  useEffect(() => {
    setSettings(initialSettings);
  }, [isOpen, initialSettings]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setSettings(prev => ({ ...prev, [name]: value }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (settings.apiKey.trim()) {
      localStorage.setItem('GEMINI_API_KEY', settings.apiKey.trim());
      localStorage.setItem('APP_SETTINGS', JSON.stringify(settings));

      if (supabase) {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          if (session) {
            await supabase.from('user_settings').upsert({
              user_id: session.user.id,
              gemini_key: settings.apiKey.trim(),
              photoroom_key: settings.photoroomApiKey.trim(),
              tone_of_voice: settings.toneOfVoice,
              custom_footer: settings.customFooter,
              currency: settings.currency
            });
          }
        } catch (err) {
          console.error('Failed to save settings to cloud', err);
        }
      }

      onSave(settings);
      onClose();
    }
  };

  const handleTestGemini = async () => {
    if (!settings.apiKey.trim()) return;
    setTestingGemini(true);
    try {
      const ok = await testGeminiKey(settings.apiKey.trim());
      toast(ok ? '✅ Gemini API key is valid!' : '❌ Gemini responded unexpectedly.', ok ? 'success' : 'error');
    } catch {
      toast('❌ Gemini API key is invalid or unreachable.', 'error');
    } finally {
      setTestingGemini(false);
    }
  };

  const handleTestPhotoroom = async () => {
    if (!settings.photoroomApiKey.trim()) return;
    setTestingPhotoroom(true);
    try {
      const ok = await testPhotoroomKey(settings.photoroomApiKey.trim());
      toast(ok ? '✅ Photoroom API key is valid!' : '❌ Photoroom key rejected.', ok ? 'success' : 'error');
    } catch {
      toast('❌ Could not reach Photoroom. Check your key and network.', 'error');
    } finally {
      setTestingPhotoroom(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>API Configuration</h2>
          <p className="subtitle">Configure your API keys and listing preferences.</p>
        </div>

        <form onSubmit={handleSave}>
          {/* Gemini API Key */}
          <div className="input-group">
            <div className="settings-label-row">
              <label className="input-label">Gemini API Key* (For AI Text)</label>
              <button
                type="button"
                className="test-btn"
                disabled={!settings.apiKey.trim() || testingGemini}
                onClick={handleTestGemini}
              >
                {testingGemini ? 'Testing...' : 'Test Key'}
              </button>
            </div>
            <input
              type="password"
              name="apiKey"
              className="input-field key-input"
              placeholder="AIzaSy..."
              value={settings.apiKey || ''}
              onChange={handleChange}
              required
            />
          </div>

          {/* Photoroom API Key */}
          <div className="input-group" style={{ marginTop: '1.5rem' }}>
            <div className="settings-label-row">
              <label className="input-label">Photoroom API Key (Optional — BG Removal)</label>
              <button
                type="button"
                className="test-btn"
                disabled={!settings.photoroomApiKey.trim() || testingPhotoroom}
                onClick={handleTestPhotoroom}
              >
                {testingPhotoroom ? 'Testing...' : 'Test Key'}
              </button>
            </div>
            <input
              type="password"
              name="photoroomApiKey"
              className="input-field key-input"
              placeholder="sandbox_..."
              value={settings.photoroomApiKey || ''}
              onChange={handleChange}
            />
            <p className="step-note" style={{ marginTop: '0.5rem' }}>
              Get a free key at <a href="https://www.photoroom.com/api" target="_blank" rel="noreferrer" style={{ color: 'var(--accent-secondary)' }}>photoroom.com/api</a>
            </p>
          </div>

          {/* Currency */}
          <div className="input-group" style={{ marginTop: '1.5rem' }}>
            <label className="input-label">Listing Currency</label>
            <select
              name="currency"
              className="input-field"
              value={settings.currency || 'GBP'}
              onChange={handleChange}
            >
              {CURRENCIES.map(c => (
                <option key={c.code} value={c.code}>{c.label}</option>
              ))}
            </select>
          </div>

          {/* Tone of Voice */}
          <div className="input-group" style={{ marginTop: '1.5rem' }}>
            <label className="input-label">Listing Tone of Voice</label>
            <select
              name="toneOfVoice"
              className="input-field"
              value={settings.toneOfVoice}
              onChange={handleChange}
            >
              <option value="Professional vintage & streetwear reseller">Professional Vintage Reseller</option>
              <option value="Casual, friendly, uses emojis">Casual & Friendly 😊</option>
              <option value="Minimalist, strict facts only, high-end fashion">High-End Minimalist</option>
              <option value="Y2K trendy, hypebeast style">Hypebeast / Y2K</option>
              <option value="Budget-friendly, emphasis on great value">Budget-Friendly Deals</option>
              <option value="Luxury consignment, sophisticated language">Luxury Consignment</option>
            </select>
          </div>

          {/* Custom Footer */}
          <div className="input-group" style={{ marginTop: '1.5rem' }}>
            <label className="input-label">Custom Footer Template</label>
            <textarea
              name="customFooter"
              className="input-field"
              placeholder="e.g. Next day shipping! No returns. Message for bundles."
              value={settings.customFooter}
              onChange={handleChange}
              style={{ minHeight: '60px' }}
            />
          </div>

          <div style={{ display: 'flex', gap: '1rem', marginTop: '2.5rem' }}>
            <button type="button" className="btn-primary" style={{ flex: 1, background: 'var(--bg-panel)' }} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" style={{ flex: 2 }} disabled={!settings.apiKey.trim()}>
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
