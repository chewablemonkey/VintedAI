import React, { useState, useEffect } from 'react';
import './Loader.css';

const loadingSteps = [
  'Scanning image content...',
  'Detecting brand & category...',
  'Enhancing colours & contrast...',
  'Generating listing details...',
  'Finalising premium post...',
];

interface LoaderProps {
  error?: string | null;
  onRetry?: () => void;
  batchInfo?: { current: number; total: number };
}

export const Loader: React.FC<LoaderProps> = ({ error, onRetry, batchInfo }) => {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (error) return;
    const interval = setInterval(() => {
      setStepIndex((prev) => (prev < loadingSteps.length - 1 ? prev + 1 : prev));
    }, 900);
    return () => clearInterval(interval);
  }, [error]);

  if (error) {
    return (
      <div className="loader-container animate-fade-in glass-panel">
        <div className="loader-error-icon">⚠️</div>
        <h3 className="loader-text" style={{ color: 'var(--error, #ef4444)', marginTop: '0.5rem' }}>
          Analysis Failed
        </h3>
        <p className="loader-subtext" style={{ maxWidth: '380px', lineHeight: 1.6, marginTop: '0.5rem' }}>
          {error}
        </p>
        {onRetry && (
          <button
            className="btn-primary"
            style={{ marginTop: '1.5rem', padding: '0.6rem 1.5rem' }}
            onClick={onRetry}
          >
            Try Again
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="loader-container animate-fade-in glass-panel">
      <div className="loader-spinner"></div>
      <h3 className="loader-text">AI is working...</h3>
      {batchInfo && (
        <p className="loader-subtext" style={{ fontWeight: '600', color: 'var(--primary-color)', marginTop: '0.25rem' }}>
          Processing Item {batchInfo.current} of {batchInfo.total}
        </p>
      )}
      <p className="loader-subtext" style={{ marginTop: '0.25rem' }}>{loadingSteps[stepIndex]}</p>
    </div>
  );
};
