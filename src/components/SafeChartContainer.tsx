import React, { useEffect, useRef, useState } from 'react';
import { ResponsiveContainer } from 'recharts';

interface ChartBoundaryState {
  hasError: boolean;
}

class ChartErrorBoundary extends React.Component<{ children: React.ReactNode }, ChartBoundaryState> {
  state: ChartBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ChartBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    if (process.env.NODE_ENV !== 'production') {
      console.debug('[SafeChartContainer] Recovered chart render error:', error.message);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex items-center justify-center text-[11px] font-bold opacity-60 px-3 text-center">
          Chart data unavailable for current view
        </div>
      );
    }
    return this.props.children;
  }
}

export interface SafeChartContainerProps {
  children: React.ReactElement;
  className?: string;
  minHeight?: number;
}

/**
 * Measures container dimensions via ResizeObserver before mounting Recharts'
 * ResponsiveContainer with explicit positive integer width & height.
 * Eliminates Recharts v3 "The width(-1) and height(-1) of chart should be greater than 0"
 * console warnings and prevents CSS Grid / scaled viewport overflow loops.
 */
export const SafeChartContainer: React.FC<SafeChartContainerProps> = ({
  children,
  className = '',
  minHeight = 80,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    let rafId: number | null = null;

    const measure = () => {
      const node = hostRef.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const rawW = node.clientWidth > 0 ? node.clientWidth : rect.width;
      const rawH = node.clientHeight > 0 ? node.clientHeight : rect.height;
      const nextW = Number.isFinite(rawW) ? Math.floor(rawW) : 0;
      const nextH = Number.isFinite(rawH) ? Math.floor(rawH) : 0;

      setSize((prev) => {
        if (prev.width === nextW && prev.height === nextH) return prev;
        return { width: nextW, height: nextH };
      });
    };

    measure();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => {
        if (rafId !== null) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(measure);
      });
      observer.observe(el);
      return () => {
        if (rafId !== null) cancelAnimationFrame(rafId);
        observer.disconnect();
      };
    }

    const onResize = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measure);
    };
    window.addEventListener('resize', onResize);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const canRender = size.width > 10 && size.height > 10;

  return (
    <div
      ref={hostRef}
      className={`relative w-full h-full min-w-0 overflow-hidden ${className}`}
      style={{ minHeight }}
    >
      {canRender ? (
        <ChartErrorBoundary>
          <ResponsiveContainer width={size.width} height={size.height}>
            {children}
          </ResponsiveContainer>
        </ChartErrorBoundary>
      ) : null}
    </div>
  );
};

export default SafeChartContainer;
