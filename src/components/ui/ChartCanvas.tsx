import { useEffect, useRef } from 'react';
import {
  Chart,
  ChartConfiguration,
  ChartType,
  registerables,
} from 'chart.js';
import { useTheme } from '../../store/useTheme';

Chart.register(...registerables);
Chart.defaults.font.family = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
Chart.defaults.color = '#64748b';

interface ChartCanvasProps<TType extends ChartType = ChartType> {
  config: ChartConfiguration<TType>;
  height?: number;
  className?: string;
}

export function ChartCanvas<TType extends ChartType = ChartType>({
  config,
  height = 260,
  className = '',
}: ChartCanvasProps<TType>) {
  const { theme } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart<TType> | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const textColor = theme === 'dark' ? '#cbd5e1' : theme === 'comfort' ? '#5e4f3f' : '#64748b';
    const gridColor =
      theme === 'dark'
        ? 'rgba(148, 163, 184, 0.14)'
        : theme === 'comfort'
        ? 'rgba(130, 108, 82, 0.16)'
        : 'rgba(15, 23, 42, 0.08)';

    Chart.defaults.color = textColor;

    // Shallow-clone scales to inject readable tick/grid colors for active theme
    const baseOptions = (config.options || {}) as Record<string, unknown>;
    const baseScales = (baseOptions.scales || {}) as Record<string, Record<string, unknown>>;
    const themedScales: Record<string, Record<string, unknown>> = {};
    for (const [key, scale] of Object.entries(baseScales)) {
      themedScales[key] = {
        ...scale,
        ticks: {
          ...((scale.ticks as Record<string, unknown>) || {}),
          color: textColor,
          backdropColor: 'transparent',
        },
        grid: {
          ...((scale.grid as Record<string, unknown>) || {}),
          color: gridColor,
        },
        ...(scale.pointLabels
          ? {
              pointLabels: {
                ...((scale.pointLabels as Record<string, unknown>) || {}),
                color: textColor,
              },
            }
          : {}),
        ...(scale.angleLines
          ? {
              angleLines: {
                ...((scale.angleLines as Record<string, unknown>) || {}),
                color: gridColor,
              },
            }
          : {}),
      };
    }

    const basePlugins = (baseOptions.plugins || {}) as Record<string, unknown>;
    const baseLegend = (basePlugins.legend || {}) as Record<string, unknown>;
    const themedConfig: ChartConfiguration<TType> = {
      ...config,
      options: {
        ...baseOptions,
        scales: Object.keys(themedScales).length > 0 ? themedScales : undefined,
        plugins: {
          ...basePlugins,
          legend: {
            ...baseLegend,
            labels: {
              ...((baseLegend.labels as Record<string, unknown>) || {}),
              color: textColor,
            },
          },
        },
      } as ChartConfiguration<TType>['options'],
    };

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    chartRef.current = new Chart(canvas, themedConfig);

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [config, theme]);

  return (
    <div className={`relative w-full ${className}`} style={{ height: `${height}px` }}>
      <canvas ref={canvasRef} />
    </div>
  );
}
