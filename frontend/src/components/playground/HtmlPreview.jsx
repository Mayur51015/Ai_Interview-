import { useState } from 'react';
import { Smartphone, Tablet, Monitor, RotateCcw, ExternalLink } from 'lucide-react';

/**
 * HtmlPreview Component
 * Renders HTML, CSS, and client-side JavaScript safely inside an isolated sandboxed iframe.
 */
export default function HtmlPreview({ code }) {
  const [viewport, setViewport] = useState('full'); // 'full' | 'tablet' | 'mobile'
  const [key, setKey] = useState(0);

  const getViewportWidth = () => {
    switch (viewport) {
      case 'mobile':
        return '375px';
      case 'tablet':
        return '768px';
      default:
        return '100%';
    }
  };

  return (
    <div className="flex flex-col h-full space-y-3">
      {/* Viewport Control Bar */}
      <div className="flex items-center justify-between p-2 bg-[#17181D] border border-[#27282F] rounded-lg text-xs">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setViewport('full')}
            className={`p-1.5 rounded flex items-center gap-1 ${
              viewport === 'full' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
            title="Desktop (100% Width)"
          >
            <Monitor className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Desktop</span>
          </button>
          <button
            onClick={() => setViewport('tablet')}
            className={`p-1.5 rounded flex items-center gap-1 ${
              viewport === 'tablet' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
            title="Tablet (768px Width)"
          >
            <Tablet className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Tablet</span>
          </button>
          <button
            onClick={() => setViewport('mobile')}
            className={`p-1.5 rounded flex items-center gap-1 ${
              viewport === 'mobile' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
            title="Mobile (375px Width)"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Mobile</span>
          </button>
        </div>

        <button
          onClick={() => setKey((prev) => prev + 1)}
          className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-[#252830] transition-colors flex items-center gap-1 text-[11px]"
          title="Reload Iframe"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reload</span>
        </button>
      </div>

      {/* Sandboxed Iframe Container */}
      <div className="flex-1 w-full bg-white rounded-lg overflow-hidden border border-[#2A2B32] flex justify-center">
        <iframe
          key={key}
          title="Live HTML/CSS Preview"
          srcDoc={code}
          sandbox="allow-scripts allow-modals"
          style={{ width: getViewportWidth(), height: '100%', border: 'none' }}
          className="transition-all duration-200"
        />
      </div>
    </div>
  );
}
