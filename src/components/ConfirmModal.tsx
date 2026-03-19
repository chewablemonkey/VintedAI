import React, { createContext, useContext, useCallback, useState } from 'react';
import './ConfirmModal.css';

interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  dangerous?: boolean;
}

interface ConfirmContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ConfirmContext = createContext<ConfirmContextValue | null>(null);

// eslint-disable-next-line react-refresh/only-export-components
export const useConfirm = (): ConfirmContextValue => {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used inside <ConfirmProvider>');
  return ctx;
};

export const ConfirmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<{
    open: boolean;
    options: ConfirmOptions;
    resolve: (v: boolean) => void;
  } | null>(null);

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise(resolve => {
      setState({ open: true, options, resolve });
    });
  }, []);

  const handleChoice = (value: boolean) => {
    state?.resolve(value);
    setState(null);
  };

  return (
    <ConfirmContext.Provider value={{ confirm }}>
      {children}
      {state?.open && (
        <div className="confirm-overlay" onClick={() => handleChoice(false)}>
          <div className="confirm-modal glass-panel" onClick={e => e.stopPropagation()}>
            {state.options.title && (
              <h3 className="confirm-title">{state.options.title}</h3>
            )}
            <p className="confirm-message">{state.options.message}</p>
            <div className="confirm-actions">
              <button className="btn-secondary" onClick={() => handleChoice(false)}>
                {state.options.cancelLabel ?? 'Cancel'}
              </button>
              <button
                className={`btn-primary confirm-btn-confirm${state.options.dangerous ? ' confirm-btn-danger' : ''}`}
                onClick={() => handleChoice(true)}
              >
                {state.options.confirmLabel ?? 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
};
