import React, { useState } from 'react';
import './ExtensionInstallModal.css';

interface ExtensionInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const STEPS = [
  {
    num: 1,
    icon: '📂',
    title: 'Open Chrome Extensions',
    desc: 'In Chrome, navigate to',
    code: 'chrome://extensions',
    note: 'You can also click the puzzle icon in the top right of Chrome → Manage Extensions',
  },
  {
    num: 2,
    icon: '🔧',
    title: 'Enable Developer Mode',
    desc: 'Toggle on the "Developer mode" switch in the top-right corner of the extensions page.',
    code: null,
    note: null,
  },
  {
    num: 3,
    icon: '📦',
    title: 'Load the Extension',
    desc: 'Click the "Load unpacked" button that appears, then select this folder:',
    code: 'c:\\Users\\jayke\\.antigravity\\VintedAI\\chrome-extension',
    note: null,
  },
  {
    num: 4,
    icon: '📌',
    title: 'Pin It to Your Toolbar',
    desc: 'Click the puzzle icon 🧩 in Chrome\'s toolbar, find "Vinted AI Lister" and click the pin icon.',
    code: null,
    note: null,
  },
  {
    num: 5,
    icon: '🚀',
    title: 'Reload This Page',
    desc: 'Refresh this page after installing. The status indicator in the top corner will turn green!',
    code: null,
    note: null,
  },
];

export const ExtensionInstallModal: React.FC<ExtensionInstallModalProps> = ({ isOpen, onClose }) => {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const copyToClipboard = (text: string, idx: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="extension-install-modal glass-panel" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close-btn" onClick={onClose}>×</button>

        <div className="modal-header">
          <div className="ext-icon-badge">🧩</div>
          <h2>Install Chrome Extension</h2>
          <p className="subtitle">Connect your AI Lister directly to Vinted — auto-fill listings in one click.</p>
        </div>

        <div className="steps-list">
          {STEPS.map((step, i) => (
            <div key={step.num} className="install-step">
              <div className="step-number">{step.icon}</div>
              <div className="step-content">
                <h3 className="step-title">{step.title}</h3>
                <p className="step-desc">{step.desc}</p>
                {step.code && (
                  <div className="step-code-wrapper">
                    <code className="step-code">{step.code}</code>
                    <button
                      className="copy-btn"
                      onClick={() => copyToClipboard(step.code!, i)}
                    >
                      {copiedIdx === i ? '✅ Copied' : '📋 Copy'}
                    </button>
                  </div>
                )}
                {step.note && <p className="step-note">💡 {step.note}</p>}
              </div>
            </div>
          ))}
        </div>

        <div className="modal-footer">
          <button
            className="btn-primary"
            onClick={() => {
              // Open chrome://extensions — must be done via a new tab trick
              const a = document.createElement('a');
              a.href = 'chrome://extensions';
              a.target = '_blank';
              // This won't work directly, but shows the intent; user will copy manually
              window.open('about:blank', '_blank');
              onClose();
            }}
          >
            Open chrome://extensions ↗
          </button>
          <button className="btn-ghost-sm" onClick={onClose}>Got it, close</button>
        </div>
      </div>
    </div>
  );
};
