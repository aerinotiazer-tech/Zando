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
    <div className="border-t border-[#142019]/[0.09] bg-[#f6f5f1]/95 px-3 py-2 backdrop-blur-sm">
      <div className="flex min-h-[48px] items-center gap-1.5 rounded-lg border border-[#142019]/12 bg-white pl-3 pr-1.5">
        <button
          type="button"
          onClick={() => onOpenChat()}
          aria-label="Ouvrir l'assistant Zando"
          className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 text-left"
        >
          <Search className="h-4 w-4 shrink-0 text-[#142019]/45" />
          <span className="truncate text-[14.5px] font-medium text-[#142019]/55">
            {PLACEHOLDERS[placeholderIdx]}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onOpenChat()}
          aria-label="Écrire à l'assistant"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-[#1f5a38] transition hover:bg-[#edf2eb]"
        >
          <Send className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => onOpenChat({ startVoice: true })}
          aria-label="Dicter un message vocal"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#1f5a38] text-[#f6f5f1] transition hover:bg-[#17452a]"
        >
          <Mic className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
