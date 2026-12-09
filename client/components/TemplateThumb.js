'use client';
import { useEffect, useRef, useState } from 'react';
import PortfolioRenderer from './templates';

/** Live, scaled-down render of a template (real component, not a screenshot). */
export default function TemplateThumb({ data, templateId, theme }) {
  const ref = useRef(null);
  const [scale, setScale] = useState(0.25);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / 1280));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="tpl-thumb" ref={ref} aria-hidden="true">
      <div className="tpl-thumb-inner" style={{ transform: `scale(${scale})` }}>
        <PortfolioRenderer data={{ ...data, templateId, theme: theme || data.theme }} templateId={templateId} preview />
      </div>
    </div>
  );
}
