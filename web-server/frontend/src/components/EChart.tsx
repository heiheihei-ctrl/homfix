import { useEffect, useRef } from 'react';
import type { EChartsOption } from 'echarts';
import { echarts } from '@/lib/echarts';

interface Props {
  option: EChartsOption;
  height?: number | string;
  /** option 变化时是否清空重绘（默认复用，切换更平滑） */
  notMerge?: boolean;
  style?: React.CSSProperties;
  /** 图表初始化完成后的回调，便于外部调用 zoom / restore 等实例方法 */
  onReady?: (chart: echarts.ECharts) => void;
}

/**
 * 轻量 ECharts 容器：负责 init / setOption / resize / dispose。
 * 容器尺寸变化（侧边栏折叠、窗口缩放）通过 ResizeObserver 跟随。
 */
export default function EChart({
  option,
  height = 320,
  notMerge = false,
  style,
  onReady,
}: Props): JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  useEffect(() => {
    if (!containerRef.current) return undefined;
    const chart = echarts.init(containerRef.current, undefined, { renderer: 'canvas' });
    chartRef.current = chart;
    onReadyRef.current?.(chart);

    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(containerRef.current);
    return () => {
      observer.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    chartRef.current?.setOption(option, { notMerge });
  }, [option, notMerge]);

  return <div ref={containerRef} style={{ width: '100%', height, ...style }} />;
}
