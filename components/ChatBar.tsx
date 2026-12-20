'use client';

import { useEffect, useState } from 'react';
import { Mic, Search, Send } from 'lucide-react';

const PLACEHOLDERS = [
  'Qui me doit de l’argent ?',
  'Combien j’ai gagné cette semaine ?',
  'Dites votre journée...',
];

interface ChatBarProps {
  onOpenChat: (options?: { startVoice?: boolean }) => void;
}

export function ChatBar({ onOpenChat }: ChatBarProps) {
  const [placeholderIdx, setPlaceholderIdx] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setPlaceholderIdx((prev) => (prev + 1) % PLACEHOLDERS.length);
    }, 3200);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="border-t border-[#171715]/[0.08] bg-white/95 px-3 py-2 backdrop-blur-md">
      <div className="mx-auto flex min-h-[46px] max-w-[680px] items-center gap-1.5 rounded-xl border border-[#171715]/12 bg-[#f7f7f4] pl-3 pr-1.5 transition focus-within:border-[#3D7A3E]">
        <button
          type="button"
          onClick={() => onOpenChat()}
          aria-label="Ouvrir l'assistant Zando"
          className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 text-left"
        >
          <Search className="h-4 w-4 shrink-0 text-[#23221f]/45" />
          <span className="truncate text-[14.5px] font-medium text-[#23221f]/55">
            {PLACEHOLDERS[placeholderIdx]}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onOpenChat()}
          aria-label="Écrire à l'assistant"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-[#3D7A3E] transition hover:bg-[#eef4ed]"
        >
          <Send className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => onOpenChat({ startVoice: true })}
          aria-label="Dicter un message vocal"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#3D7A3E] text-[#f6f5f1] transition hover:bg-[#316432]"
        >
          <Mic className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
