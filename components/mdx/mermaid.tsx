'use client';

import { useEffect, useId, useState } from 'react';

type MermaidProps = {
  chart: string;
};

let mermaidModulePromise: Promise<typeof import('mermaid')> | null = null;
let mermaidInitialized = false;

async function getMermaid() {
  if (!mermaidModulePromise) {
    mermaidModulePromise = import('mermaid');
  }

  const mod = await mermaidModulePromise;
  const mermaid = mod.default;

  if (!mermaidInitialized) {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
    });
    mermaidInitialized = true;
  }

  return mermaid;
}

export function Mermaid({ chart }: MermaidProps) {
  const reactId = useId();
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function render() {
      try {
        setError(null);
        setSvg(null);

        const mermaid = await getMermaid();
        const id = `mermaid-${reactId.replaceAll(':', '')}`;

        // Validate first for better error messages.
        await mermaid.parse(chart);

        const result = await mermaid.render(id, chart);

        if (!cancelled) {
          setSvg(result.svg);
        }
      } catch (e) {
        if (!cancelled) {
          const message = e instanceof Error ? e.message : String(e);
          setError(message);
        }
      }
    }

    void render();

    return () => {
      cancelled = true;
    };
  }, [chart, reactId]);

  if (error) {
    return (
      <pre className="not-prose overflow-x-auto rounded-md border bg-muted px-4 py-3 text-sm">
        Mermaid render error: {error}
      </pre>
    );
  }

  if (!svg) {
    return (
      <div className="not-prose rounded-md border bg-muted px-4 py-3 text-sm">
        Rendering diagram6ip;
      </div>
    );
  }

  return (
    <div
      className="not-prose"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
