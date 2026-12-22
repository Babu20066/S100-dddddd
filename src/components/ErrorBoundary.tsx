import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertCircle, RefreshCw, Home } from 'lucide-react';
import { Button, Card } from '../../UI';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
    const msg = String(error?.message || error || '');
    const isStaleChunkOrHookMismatch =
      /Cannot read properties of null \(reading '(useState|useEffect|useRef|useMemo|useCallback|useContext)'\)|Invalid hook call|Failed to fetch dynamically imported module|Importing a module script failed/i.test(msg);
    if (isStaleChunkOrHookMismatch && typeof window !== 'undefined') {
      try {
        const lastReload = Number(sessionStorage.getItem('s100_chunk_recovery_ts') || '0');
        const now = Date.now();
        if (now - lastReload > 15000) {
          sessionStorage.setItem('s100_chunk_recovery_ts', String(now));
          window.location.reload();
        }
      } catch {
        // Ignore storage errors
      }
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    if (this.props.onReset) {
      this.props.onReset();
    } else {
      window.location.reload();
    }
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-[400px] flex items-center justify-center p-6">
          <Card className="max-w-md w-full p-8 text-center space-y-6 border-red-100 bg-red-50/30">
            <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto">
              <AlertCircle className="w-8 h-8" />
            </div>
            
            <div className="space-y-2">
              <h2 className="text-xl font-black uppercase tracking-tight text-red-900">System Interrupted</h2>
              <p className="text-sm font-medium text-red-700/70">
                A runtime exception occurred in this module. Our automated systems have logged the event.
              </p>
            </div>

            {process.env.NODE_ENV === 'development' && this.state.error && (
              <div className="p-4 bg-black/5 rounded-xl text-left overflow-auto max-h-32">
                <code className="text-[10px] font-mono text-red-800 break-all">
                  {this.state.error.toString()}
                </code>
              </div>
            )}

            <div className="flex flex-col gap-3 pt-4">
              <Button 
                onClick={this.handleReset}
                className="w-full py-4 bg-red-600 hover:bg-red-700 text-white flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                Attempt Recovery
              </Button>
              <Button 
                variant="secondary"
                onClick={() => window.location.href = '/'}
                className="w-full py-4 flex items-center justify-center gap-2"
              >
                <Home className="w-4 h-4" />
                Return to Base
              </Button>
            </div>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
