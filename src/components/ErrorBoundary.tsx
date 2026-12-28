import React from 'react';

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; resetKey?: string },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidUpdate(prevProps: { resetKey?: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#070b14] text-slate-200">
          <div className="surface-panel rounded-2xl p-6 max-w-md w-full space-y-3">
            <h2 className="font-display text-lg font-bold text-rose-400">
              Something went wrong
            </h2>
            <p className="text-xs text-slate-400 break-words">
              {this.state.error.message || 'An unexpected display error occurred.'}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="btn-primary rounded-xl px-4 py-2 text-xs font-bold"
            >
              Retry
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
