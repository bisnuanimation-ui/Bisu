import React, { useEffect, useRef } from 'react';

interface WaveformVisualizerProps {
  analyser: AnalyserNode | null;
  active: boolean;
  mode: 'record' | 'play' | 'idle';
  staticPeaks?: number[];
  progressRatio?: number;
}

export const WaveformVisualizer: React.FC<WaveformVisualizerProps> = ({
  analyser,
  active,
  mode,
  staticPeaks,
  progressRatio = 0,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // Subtle precision center baseline
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();

      if (active && analyser) {
        const bufferLen = analyser.frequencyBinCount;
        const timeData = new Uint8Array(bufferLen);
        const freqData = new Uint8Array(bufferLen);
        analyser.getByteTimeDomainData(timeData);
        analyser.getByteFrequencyData(freqData);

        // Background subtle spectrum bars
        const barCount = 48;
        const barStep = width / barCount;
        const barWidth = Math.max(2, barStep - 3);
        ctx.fillStyle =
          mode === 'record'
            ? 'rgba(245, 158, 11, 0.22)'
            : 'rgba(16, 185, 129, 0.20)';

        for (let i = 0; i < barCount; i++) {
          const binIdx = Math.min(bufferLen - 1, Math.floor((i / barCount) * (bufferLen * 0.45)));
          const amp = freqData[binIdx] / 255;
          const barH = Math.max(3, amp * (height * 0.78));
          const x = i * barStep + 1.5;
          const y = height - barH;
          ctx.fillRect(x, y, barWidth, barH);
        }

        // Foreground live oscilloscope trace
        ctx.strokeStyle = mode === 'record' ? '#F59E0B' : '#10B981';
        ctx.lineWidth = 2;
        ctx.beginPath();
        const slice = width / bufferLen;
        for (let i = 0; i < bufferLen; i++) {
          const v = timeData[i] / 128.0;
          const y = (v * height) / 2;
          const x = i * slice;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else if (staticPeaks && staticPeaks.length > 0) {
        // Static recorded waveform display with playback cursor
        const count = staticPeaks.length;
        const step = width / count;
        const barW = Math.max(2, step * 0.62);
        const cursorX = Math.max(0, Math.min(1, progressRatio)) * width;

        for (let i = 0; i < count; i++) {
          const amp = staticPeaks[i];
          const barH = Math.max(4, amp * (height * 0.78));
          const x = i * step + (step - barW) / 2;
          const y = (height - barH) / 2;
          const played = x <= cursorX && progressRatio > 0;
          ctx.fillStyle = played ? '#10B981' : 'rgba(148, 163, 184, 0.45)';
          ctx.beginPath();
          ctx.roundRect(x, y, barW, barH, 2);
          ctx.fill();
        }
      } else {
        // Quiet studio idle hairline wave
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let x = 0; x <= width; x += 4) {
          const y = height / 2 + Math.sin(x * 0.04) * 3;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      ctx.restore();
      if (active) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [analyser, active, mode, staticPeaks, progressRatio]);

  return (
    <div className="relative w-full h-36 sm:h-44 rounded-lg bg-[#060911] border border-slate-800 overflow-hidden">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};
