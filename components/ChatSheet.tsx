'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Clock,
  CloudOff,
  Loader2,
  Mic,
  PackagePlus,
  Pencil,
  Receipt,
  RefreshCw,
  Send,
  Square,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AIAction,
  AIActionType,
  AIResponse,
  ChatMessage,
  ChatTurnContext,
  ExpenseCategory,
  QueuedMessage,
  ShopDataSnapshot,
} from '@/types/shop';
import {
  aggregateUnpaidDebts,
  computeWeeklyProfitSeries,
  detectRelevantDataCard,
  formatFCFA,
  formatUnitPlural,
  isLowStock,
  sortProductsByLowestStock,
} from '@/lib/shopLogic';
import { dataLayer } from '@/lib/dataLayer';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { ConfirmDialog } from './ConfirmDialog';

interface ChatSheetProps {
  open: boolean;
  startVoiceTrigger: number;
  pendingPrompt?: { id: number; text: string } | null;
  shopData: ShopDataSnapshot;
  onClose: () => void;
  onConfirmActions: (actions: AIAction[]) => void;
  onQueueChange: (count: number) => void;
}

const SUGGESTIONS = [
  'Nouveau produit',
  'Bilan du jour',
  'Mes dettes',
  'Mon bénéfice',
  'Stock bas',
  'Relance WhatsApp',
  'Idée promo',
];
const MAX_RECORDING_SECONDS = 60;

const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  loyer: 'Loyer',
  electricite: 'Électricité',
  transport: 'Transport',
  salaires: 'Salaire',
  autre: 'Autre',
};

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function getActionMeta(type: AIActionType) {
  switch (type) {
    case 'debt':
      return {
        label: 'Dette',
        icon: Clock,
        bg: 'bg-[#f9d9e9]',
        text: 'text-[#9c3667]',
      };
    case 'sale':
      return {
        label: 'Vente payée',
        icon: ArrowDownLeft,
        bg: 'bg-[#e2ebc9]',
        text: 'text-[#3d7a3e]',
      };
    case 'purchase':
      return {
        label: 'Achat stock',
        icon: ArrowUpRight,
        bg: 'bg-[#f9f1e8]',
        text: 'text-[#8a5c16]',
      };
    case 'expense':
      return {
        label: 'Dépense',
        icon: Receipt,
        bg: 'bg-[#f9f1e8]',
        text: 'text-[#8a5c16]',
      };
    case 'debt_paid':
      return {
        label: 'Remboursement',
        icon: Check,
        bg: 'bg-[#e2ebc9]',
        text: 'text-[#3d7a3e]',
      };
    case 'product':
      return {
        label: 'Nouveau produit',
        icon: PackagePlus,
        bg: 'bg-[#e2ebc9]',
        text: 'text-[#3d7a3e]',
      };
  }
}

export function ChatSheet({
  open,
  startVoiceTrigger,
  pendingPrompt,
  shopData,
  onClose,
  onConfirmActions,
  onQueueChange,
}: ChatSheetProps) {
  const isOnline = useOnlineStatus();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [queuedItems, setQueuedItems] = useState<QueuedMessage[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isFlushingQueue, setIsFlushingQueue] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micError, setMicError] = useState('');

  // Editable draft actions per confirmation message id
  const [draftActionsMap, setDraftActionsMap] = useState<
    Record<string, AIAction[]>
  >({});

  const messagesRef = useRef<ChatMessage[]>([]);
  const isFlushingRef = useRef(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const lastVoiceTriggerRef = useRef<number>(0);
  const lastPromptIdRef = useRef<number>(0);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Hydrate persisted chat history & offline queue
  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      const saved = dataLayer.getChatMessages();
      const restoredDrafts: Record<string, AIAction[]> = {};
      for (const m of saved) {
        if (
          m.aiResponse?.intent === 'record' &&
          Array.isArray(m.aiResponse.actions) &&
          m.aiResponse.actions.length > 0 &&
          (m.confirmationState === 'pending' ||
            m.confirmationState === 'editing')
        ) {
          restoredDrafts[m.id] = m.aiResponse.actions.map((a) => ({ ...a }));
        }
      }
      const q = dataLayer.getOfflineQueue();
      messagesRef.current = saved;
      setMessages(saved);
      setDraftActionsMap(restoredDrafts);
      setQueuedItems(q);
      onQueueChange(q.length);
      setHydrated(true);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [onQueueChange]);

  // Persist chat history whenever it changes after hydration
  useEffect(() => {
    if (!hydrated) return;
    dataLayer.saveChatMessages(messages);
  }, [messages, hydrated]);

  const stopTracks = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsRecording(false);
    setRecordSeconds(0);
  }, []);

  useEffect(() => {
    return () => stopTracks();
  }, [stopTracks]);

  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => {
        scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 120);
      return () => window.clearTimeout(timer);
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
      stopTracks();
    }
  }, [open, messages.length, isLoading, stopTracks]);

  const buildRecentHistory = useCallback((): ChatTurnContext[] => {
    return messagesRef.current
      .filter((m) => m.role !== 'error' && !m.isQueued && m.text.trim().length > 0)
      .slice(-6)
      .map((m) => ({
        role: m.role === 'user' ? 'user' : 'assistant',
        text: m.text.trim().slice(0, 400),
      }));
  }, []);

  const enqueueOffline = useCallback(
    (payload: {
      text?: string;
      audioBase64?: string;
      audioMimeType?: string;
    }) => {
      const isVoice = Boolean(payload.audioBase64);
      const displayText = payload.text?.trim() || '';
      dataLayer.enqueueOfflineMessage({
        text: displayText || undefined,
        audioBase64: payload.audioBase64,
        audioMimeType: payload.audioMimeType,
      });
      const updatedQueue = dataLayer.getOfflineQueue();
      setQueuedItems(updatedQueue);
      onQueueChange(updatedQueue.length);

      setMessages((prev) => [
        ...prev,
        {
          id: `usr-q-${Date.now()}`,
          role: 'user',
          text: isVoice ? 'Message vocal mis en attente' : displayText,
          isVoice,
          isQueued: true,
          timestamp: new Date().toISOString(),
        },
      ]);
    },
    [onQueueChange]
  );

  const sendToAssistant = useCallback(
    async (payload: {
      text?: string;
      audioBase64?: string;
      audioMimeType?: string;
      skipUserBubble?: boolean;
      fromQueue?: boolean;
      forceOnline?: boolean;
    }): Promise<boolean> => {
      const displayText = payload.text?.trim() || '';
      const isVoice = Boolean(payload.audioBase64);

      if (!isOnline && !payload.forceOnline) {
        if (!payload.skipUserBubble && !payload.fromQueue) {
          enqueueOffline({
            text: payload.text,
            audioBase64: payload.audioBase64,
            audioMimeType: payload.audioMimeType,
          });
        }
        return false;
      }

      const userBubbleId = `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const history = buildRecentHistory();

      if (!payload.skipUserBubble && !payload.fromQueue) {
        setMessages((prev) => [
          ...prev,
          {
            id: userBubbleId,
            role: 'user',
            text: isVoice ? 'Message vocal envoyé...' : displayText,
            isVoice,
            timestamp: new Date().toISOString(),
          },
        ]);
      }

      setIsLoading(true);
      setMicError('');

      try {
        const snapshot = dataLayer.getAssistantSnapshot();
        const res = await fetch('/api/gemini', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: displayText || undefined,
            audioBase64: payload.audioBase64,
            audioMimeType: payload.audioMimeType,
            history,
            snapshot,
          }),
        });

        const data = (await res.json()) as AIResponse & { error?: string };

        if (!res.ok) {
          throw new Error(
            data.error ||
              "Impossible de contacter l'assistant pour le moment. Réessayez."
          );
        }

        // Mark queued bubble as sent or update live voice transcript
        if (payload.fromQueue) {
          setMessages((prev) => {
            let updated = false;
            return prev.map((m) => {
              if (!updated && m.role === 'user' && m.isQueued && Boolean(m.isVoice) === isVoice) {
                updated = true;
                return {
                  ...m,
                  isQueued: false,
                  text: isVoice && data.transcript ? data.transcript : m.text,
                };
              }
              return m;
            });
          });
        } else if (isVoice && data.transcript) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === userBubbleId ? { ...m, text: data.transcript } : m
            )
          );
        }

        const assistantId = `ast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        if (
          data.intent === 'record' &&
          Array.isArray(data.actions) &&
          data.actions.length > 0
        ) {
          setDraftActionsMap((prev) => ({
            ...prev,
            [assistantId]: data.actions.map((a) => ({ ...a })),
          }));
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: 'assistant',
              text:
                data.answer ||
                "Voici ce que j'ai compris. Vérifiez avant d'enregistrer :",
              timestamp: new Date().toISOString(),
              aiResponse: data,
              confirmationState: 'pending',
            },
          ]);
        } else if (data.needs_clarification || data.intent === 'unclear') {
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: 'assistant',
              text:
                data.needs_clarification ||
                data.answer ||
                'Pouvez-vous préciser le produit, la quantité ou le montant ?',
              timestamp: new Date().toISOString(),
              aiResponse: data,
            },
          ]);
        } else {
          const cardKind = detectRelevantDataCard(
            data.transcript || displayText,
            data.answer || ''
          );
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: 'assistant',
              text:
                data.answer || "Je n'ai pas de réponse pour cette question.",
              timestamp: new Date().toISOString(),
              aiResponse: data,
              dataCard: cardKind
                ? {
                    kind: cardKind,
                    title:
                      cardKind === 'debts'
                        ? 'Dettes en cours'
                        : cardKind === 'stock'
                        ? 'Produits en alerte'
                        : 'Bénéfice sur 7 jours',
                  }
                : null,
            },
          ]);
        }
        return true;
      } catch (err: unknown) {
        const errMsg =
          err instanceof Error
            ? err.message
            : 'Erreur réseau. Vérifiez votre connexion et réessayez.';
        if (!payload.fromQueue) {
          setMessages((prev) => [
            ...prev,
            {
              id: `err-${Date.now()}`,
              role: 'error',
              text: errMsg,
              timestamp: new Date().toISOString(),
              retryPayload: {
                text: payload.text,
                audioBase64: payload.audioBase64,
                audioMimeType: payload.audioMimeType,
              },
            },
          ]);
        }
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [buildRecentHistory, enqueueOffline, isOnline]
  );

  const flushQueue = useCallback(async () => {
    if (!isOnline || isFlushingRef.current) return;
    const pending = dataLayer.getOfflineQueue();
    if (pending.length === 0) return;

    isFlushingRef.current = true;
    setIsFlushingQueue(true);
    try {
      for (const item of pending) {
        const ok = await sendToAssistant({
          text: item.text,
          audioBase64: item.audioBase64,
          audioMimeType: item.audioMimeType,
          fromQueue: true,
        });
        if (ok) {
          dataLayer.removeOfflineMessage(item.id);
          const next = dataLayer.getOfflineQueue();
          setQueuedItems(next);
          onQueueChange(next.length);
        } else {
          break;
        }
      }
    } finally {
      isFlushingRef.current = false;
      setIsFlushingQueue(false);
    }
  }, [isOnline, onQueueChange, sendToAssistant]);

  // Auto-flush queued messages when reconnecting with sheet open
  useEffect(() => {
    if (!open || !hydrated || !isOnline || queuedItems.length === 0) return;
    const timer = window.setTimeout(() => {
      void flushQueue();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [open, hydrated, isOnline, queuedItems.length, flushQueue]);

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      stopTracks();
    }
  }, [stopTracks]);

  const startRecording = useCallback(async () => {
    if (
      typeof window === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setMicError("Votre navigateur ne permet pas l'enregistrement audio.");
      return;
    }
    setMicError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeCandidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const chosenMime =
        typeof MediaRecorder !== 'undefined' &&
        typeof MediaRecorder.isTypeSupported === 'function'
          ? mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || ''
          : '';

      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || chosenMime || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        stopTracks();

        if (blob.size < 200) {
          setMicError('Audio trop court. Parlez un peu plus longtemps.');
          return;
        }

        const reader = new FileReader();
        reader.onloadend = () => {
          const result = typeof reader.result === 'string' ? reader.result : '';
          const base64 = result.includes(',') ? result.split(',')[1] : '';
          if (base64) {
            void sendToAssistant({
              audioBase64: base64,
              audioMimeType: mimeType,
            });
          } else {
            setMicError("Impossible de lire l'audio. Réessayez.");
          }
        };
        reader.readAsDataURL(blob);
      };

      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);

      timerRef.current = window.setInterval(() => {
        setRecordSeconds((prev) => {
          if (prev + 1 >= MAX_RECORDING_SECONDS) {
            stopRecording();
            return MAX_RECORDING_SECONDS;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      stopTracks();
      setMicError(
        "Micro refusé ou indisponible. Autorisez l'accès au micro ou écrivez votre message."
      );
    }
  }, [sendToAssistant, stopRecording, stopTracks]);

  // Trigger voice automatically when opened via the mic button in ChatBar
  useEffect(() => {
    if (
      open &&
      startVoiceTrigger > 0 &&
      startVoiceTrigger !== lastVoiceTriggerRef.current
    ) {
      lastVoiceTriggerRef.current = startVoiceTrigger;
      const timer = window.setTimeout(() => {
        void startRecording();
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [open, startVoiceTrigger, startRecording]);

  // Auto-send prompt when opened via a mosaic AI use-case chip or the lavender bar
  useEffect(() => {
    if (
      open &&
      hydrated &&
      pendingPrompt &&
      pendingPrompt.text.trim() &&
      pendingPrompt.id !== lastPromptIdRef.current
    ) {
      lastPromptIdRef.current = pendingPrompt.id;
      const timer = window.setTimeout(() => {
        void sendToAssistant({ text: pendingPrompt.text.trim() });
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [open, hydrated, pendingPrompt, sendToAssistant]);

  const handleSubmitText = (e: FormEvent) => {
    e.preventDefault();
    const text = inputText.trim();
    if (!text || isLoading) return;
    setInputText('');
    void sendToAssistant({ text });
  };

  const handleSuggestion = (chip: string) => {
    if (isLoading) return;
    const prompts: Record<string, string> = {
      'Nouveau produit':
        'Ajoute un nouveau produit : Café 250g, 12 boîtes en stock, acheté 1500 F, vendu 2000 F, alerte à 4.',
      'Bilan du jour': 'Fais-moi un bilan court de ma boutique aujourd’hui.',
      'Mes dettes': 'Qui me doit de l’argent\u00A0?',
      'Mon bénéfice': 'Combien j’ai gagné cette semaine\u00A0?',
      'Stock bas': 'Quels produits sont en stock bas\u00A0?',
      'Relance WhatsApp':
        'Rédige un message WhatsApp poli et court pour rappeler une dette à mon plus gros débiteur.',
      'Idée promo':
        'Propose une idée simple de promotion ou de lot cette semaine basée sur mon stock et mes ventes.',
    };
    void sendToAssistant({ text: prompts[chip] || chip });
  };

  const handleConfirm = (msgId: string) => {
    const actions = draftActionsMap[msgId] ?? [];
    const valid = actions.filter(
      (a) =>
        (a.product.trim().length > 0 || a.type === 'debt_paid') &&
        (a.total > 0 || a.type === 'debt_paid' || a.type === 'product')
    );
    if (valid.length === 0) return;

    onConfirmActions(valid);

    setMessages((prev) => [
      ...prev.map((m) =>
        m.id === msgId ? { ...m, confirmationState: 'confirmed' as const } : m
      ),
      {
        id: `done-${Date.now()}`,
        role: 'assistant',
        text: "C'est enregistré\u00A0! Votre tableau de bord, vos dettes et votre stock sont à jour.",
        timestamp: new Date().toISOString(),
      },
    ]);
  };

  const handleToggleEdit = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? {
              ...m,
              confirmationState:
                m.confirmationState === 'editing' ? 'pending' : 'editing',
            }
          : m
      )
    );
  };

  const handleUpdateDraftAction = (
    msgId: string,
    index: number,
    patch: Partial<AIAction>
  ) => {
    setDraftActionsMap((prev) => {
      const list = [...(prev[msgId] ?? [])];
      const current = { ...list[index], ...patch };
      if (patch.type) {
        current.paid = patch.type !== 'debt';
        if (patch.type === 'expense') {
          current.category = current.category || 'autre';
          current.quantity = 1;
          current.customer = null;
        }
        if (patch.type !== 'debt') {
          current.paid_amount = undefined;
        }
      }
      if (patch.quantity !== undefined || patch.unit_price !== undefined) {
        const q = Math.max(1, Number(current.quantity) || 1);
        const up = Math.max(0, Number(current.unit_price) || 0);
        if (patch.total === undefined && up > 0) {
          current.total = Math.round(q * up);
        }
      } else if (patch.total !== undefined) {
        const q = Math.max(1, Number(current.quantity) || 1);
        current.unit_price = Math.round((Number(patch.total) || 0) / q);
      }
      list[index] = current;
      return { ...prev, [msgId]: list };
    });
  };

  const handleRemoveDraftAction = (msgId: string, index: number) => {
    setDraftActionsMap((prev) => {
      const list = (prev[msgId] ?? []).filter((_, i) => i !== index);
      return { ...prev, [msgId]: list };
    });
  };

  const handleCancelDraft = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId ? { ...m, confirmationState: 'cancelled' } : m
      )
    );
  };

  const handleClearChat = () => {
    dataLayer.clearChatMessages();
    setMessages([]);
    setDraftActionsMap({});
    setConfirmClearOpen(false);
  };

  const renderDataCard = (kind: 'debts' | 'profit' | 'stock', title: string) => {
    if (kind === 'debts') {
      const unpaid = aggregateUnpaidDebts(shopData.debts);
      return (
        <div className="bia-card bia-card-grey mt-2 p-4">
          <p className="text-sm font-extrabold text-[#141414]">{title}</p>
          <p className="bia-num text-xl text-[#141414]">
            {formatFCFA(unpaid.total, 'FCFA')}
          </p>
          {unpaid.groups.length > 0 && (
            <ul className="mt-2 divide-y divide-[#141414]/8 text-sm">
              {unpaid.groups.slice(0, 4).map((g) => (
                <li
                  key={g.customerName}
                  className="flex items-center justify-between py-1.5"
                >
                  <span className="font-bold text-[#141414]">
                    {g.customerName}
                  </span>
                  <span className="bia-num text-[#141414]">
                    {formatFCFA(g.totalAmount, 'F')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    }

    if (kind === 'profit') {
      const weekly = computeWeeklyProfitSeries(
        shopData.sales,
        shopData.expenses,
        shopData.products
      );
      return (
        <div className="bia-card bia-card-peach mt-2 p-4">
          <p className="text-sm font-extrabold text-[#141414]">{title}</p>
          <p className="bia-num text-2xl text-[#3d7a3e]">
            {formatFCFA(weekly.weekProfit, 'FCFA')}
          </p>
          <div className="mt-1.5 flex justify-between text-xs font-semibold text-[#141414]/70 tabular-nums">
            <span>Marge : {formatFCFA(weekly.weekMargin, 'F')}</span>
            <span>Dépenses : {formatFCFA(weekly.weekExpenses, 'F')}</span>
          </div>
        </div>
      );
    }

    const lowItems = sortProductsByLowestStock(shopData.products).filter((p) =>
      isLowStock(p)
    );
    return (
      <div className="bia-card bia-card-grey mt-2 p-4">
        <p className="text-sm font-extrabold text-[#141414]">{title}</p>
        {lowItems.length === 0 ? (
          <p className="mt-1 text-sm font-medium text-[#3d7a3e]">
            Aucun produit en stock bas.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-[#141414]/8 text-sm">
            {lowItems.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between py-1.5"
              >
                <span className="font-bold text-[#141414]">{p.name}</span>
                <span className="bia-num inline-flex items-center gap-1 text-[#b93815]">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {p.stock} {formatUnitPlural(p.unit, p.stock)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-x-0 bottom-0 top-0 z-50 mx-auto flex w-full max-w-[480px] flex-col bg-[#f6f5f1] shadow-2xl lg:inset-y-5 lg:left-auto lg:right-5 lg:w-[440px] lg:overflow-hidden lg:rounded-2xl lg:border lg:border-[#142019]/12"
          role="dialog"
          aria-modal="true"
          aria-label="Assistant Zando"
        >
          {/* Sheet Header */}
          <header className="flex items-center justify-between gap-2 border-b border-[#142019]/[0.09] bg-white px-4 py-3">
            <div className="min-w-0">
              <h2 className="truncate text-[17px] font-bold text-[#142019]">
                Assistant Zando
              </h2>
              <p className="truncate text-xs font-medium text-[#142019]/60">
                Produits, ventes, dettes et dépenses
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmClearOpen(true)}
                  aria-label="Effacer la conversation"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-white/80 text-[#141414]/70 shadow-sm transition hover:bg-white hover:text-[#b93815] active:scale-95"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (isRecording) stopRecording();
                  onClose();
                }}
                aria-label="Fermer l'assistant"
                className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#141414] shadow-sm active:scale-95"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </header>

          {/* Offline Notice */}
          {!isOnline && (
            <div className="flex items-center gap-2 bg-[#fbe3d8] px-4 py-2.5 text-xs font-bold text-[#b93815]">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span>
                Hors ligne — vos messages vocaux ou textes sont mis en attente.
              </span>
            </div>
          )}

          {/* Pending Offline Queue Banner */}
          {queuedItems.length > 0 && isOnline && (
            <div className="flex items-center justify-between gap-2 bg-[#e2ebc9] px-4 py-2.5 text-xs font-bold text-[#141414]">
              <span className="inline-flex items-center gap-1.5">
                <CloudOff className="h-4 w-4 shrink-0 text-[#3d7a3e]" />
                {queuedItems.length} message
                {queuedItems.length > 1 ? 's' : ''} en attente
              </span>
              <button
                type="button"
                onClick={() => void flushQueue()}
                disabled={isFlushingQueue || isLoading}
                className="min-h-[34px] rounded-full bg-[#3d7a3e] px-3 text-xs font-extrabold text-white disabled:opacity-60"
              >
                {isFlushingQueue ? 'Envoi...' : 'Envoyer'}
              </button>
            </div>
          )}

          {/* Quick Suggestion Chips */}
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-3">
            {SUGGESTIONS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => handleSuggestion(chip)}
                className="min-h-[42px] shrink-0 whitespace-nowrap rounded-full border border-white bg-white px-4 text-sm font-bold text-[#141414] shadow-sm transition hover:bg-[#e2ebc9] active:scale-[0.98]"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Messages Feed */}
          <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
            {messages.length === 0 && (
              <div className="bia-card bia-card-chartreuse mt-2 p-5">
                <p className="text-base font-extrabold text-[#141414]">
                  Dites-moi votre journée&nbsp;!
                </p>
                <p className="mt-1.5 text-sm font-medium leading-relaxed text-[#141414]/80">
                  Par exemple : « Aujourd&apos;hui j&apos;ai vendu 3 sacs de riz
                  à Moussa, il a payé 20 000 et le reste en dette, et j&apos;ai
                  payé 2 500 de transport. »
                </p>
              </div>
            )}

            {messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex flex-col items-end">
                    <div
                      className={`max-w-[85%] rounded-[20px] rounded-br-[6px] px-4 py-3 text-base font-medium shadow-sm ${
                        msg.isQueued
                          ? 'bg-[#6c757d] text-white'
                          : 'bg-[#3d7a3e] text-white'
                      }`}
                    >
                      {msg.isVoice && (
                        <span className="mb-1 flex items-center gap-1.5 text-xs font-bold text-white/85">
                          <Mic className="h-3.5 w-3.5" />
                          {msg.isQueued
                            ? 'Audio en attente'
                            : 'Audio transcrit'}
                        </span>
                      )}
                      <p className="leading-snug">{msg.text}</p>
                    </div>
                    {msg.isQueued && (
                      <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[#8a5c16]">
                        <CloudOff className="h-3 w-3" />
                        Sera envoyé dès que la connexion revient
                      </span>
                    )}
                  </div>
                );
              }

              if (msg.role === 'error') {
                return (
                  <div key={msg.id} className="flex justify-start">
                    <div className="bia-card max-w-[90%] bg-[#fbe3d8] p-4 text-[#8c2a10]">
                      <p className="text-base font-bold leading-snug">
                        {msg.text}
                      </p>
                      {msg.retryPayload && (
                        <button
                          type="button"
                          onClick={() =>
                            void sendToAssistant({
                              ...msg.retryPayload,
                              skipUserBubble: true,
                            })
                          }
                          className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-4 text-sm font-extrabold text-[#b93815] shadow-sm"
                        >
                          <RefreshCw className="h-4 w-4" />
                          <span>Réessayer</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              }

              const drafts = draftActionsMap[msg.id] ?? [];
              const isConfirmCard =
                msg.aiResponse?.intent === 'record' &&
                (msg.confirmationState === 'pending' ||
                  msg.confirmationState === 'editing' ||
                  msg.confirmationState === 'confirmed' ||
                  msg.confirmationState === 'cancelled');

              return (
                <div key={msg.id} className="flex flex-col items-start">
                  <div className="max-w-[94%] rounded-[20px] rounded-bl-[6px] border border-white bg-white px-4 py-3 text-base font-medium text-[#141414] shadow-sm">
                    <p className="leading-snug">{msg.text}</p>
                  </div>

                  {msg.dataCard && (
                    <div className="w-full max-w-[94%]">
                      {renderDataCard(msg.dataCard.kind, msg.dataCard.title)}
                    </div>
                  )}

                  {isConfirmCard && (
                    <div className="bia-card bia-card-chartreuse mt-2.5 w-full p-4">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-extrabold text-[#141414]">
                          {msg.confirmationState === 'confirmed'
                            ? 'Enregistré dans la boutique'
                            : msg.confirmationState === 'cancelled'
                            ? 'Opération annulée'
                            : 'Vérifiez avant d’enregistrer'}
                        </p>
                        {msg.confirmationState === 'confirmed' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#3d7a3e] px-2.5 py-0.5 text-xs font-bold text-white">
                            <Check className="h-3.5 w-3.5" />
                            Fait
                          </span>
                        )}
                      </div>

                      {drafts.length === 0 ? (
                        <p className="mt-2 text-sm font-medium text-[#141414]/70">
                          Aucune opération restante.
                        </p>
                      ) : msg.confirmationState === 'editing' ? (
                        <div className="mt-3 space-y-3">
                          {drafts.map((action, idx) => (
                            <div
                              key={idx}
                              className="space-y-2 rounded-2xl bg-white/95 p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <select
                                  aria-label="Type d'opération"
                                  value={action.type}
                                  onChange={(e) =>
                                    handleUpdateDraftAction(msg.id, idx, {
                                      type: e.target.value as AIActionType,
                                    })
                                  }
                                  className="min-h-[40px] rounded-full border border-[#141414]/15 bg-white px-3 text-sm font-bold"
                                >
                                  <option value="sale">Vente payée</option>
                                  <option value="debt">Dette (impayé)</option>
                                  <option value="purchase">Achat stock</option>
                                  <option value="product">Nouveau produit</option>
                                  <option value="expense">Dépense boutique</option>
                                  <option value="debt_paid">Remboursement</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRemoveDraftAction(msg.id, idx)
                                  }
                                  aria-label="Retirer cette ligne"
                                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fbe3d8] text-[#b93815]"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>

                              {action.type === 'expense' ? (
                                <>
                                  <input
                                    type="text"
                                    aria-label="Libellé de la dépense"
                                    placeholder="Ex: Transport marché"
                                    value={action.product}
                                    onChange={(e) =>
                                      handleUpdateDraftAction(msg.id, idx, {
                                        product: e.target.value,
                                      })
                                    }
                                    className="min-h-[42px] w-full rounded-full border border-[#141414]/15 px-3 text-sm font-semibold"
                                  />
                                  <div className="grid grid-cols-2 gap-2">
                                    <select
                                      aria-label="Catégorie de dépense"
                                      value={action.category || 'autre'}
                                      onChange={(e) =>
                                        handleUpdateDraftAction(msg.id, idx, {
                                          category: e.target
                                            .value as ExpenseCategory,
                                        })
                                      }
                                      className="min-h-[42px] rounded-full border border-[#141414]/15 bg-white px-3 text-sm font-semibold"
                                    >
                                      {(
                                        Object.keys(
                                          EXPENSE_CATEGORY_LABELS
                                        ) as ExpenseCategory[]
                                      ).map((cat) => (
                                        <option key={cat} value={cat}>
                                          {EXPENSE_CATEGORY_LABELS[cat]}
                                        </option>
                                      ))}
                                    </select>
                                    <input
                                      type="number"
                                      aria-label="Montant de la dépense en FCFA"
                                      min={0}
                                      inputMode="numeric"
                                      placeholder="Montant FCFA"
                                      value={action.total}
                                      onChange={(e) =>
                                        handleUpdateDraftAction(msg.id, idx, {
                                          total: Math.max(
                                            0,
                                            Number(e.target.value) || 0
                                          ),
                                        })
                                      }
                                      className="min-h-[42px] rounded-full border border-[#141414]/15 px-3 text-sm font-extrabold tabular-nums"
                                    />
                                  </div>
                                </>
                              ) : action.type === 'product' ? (
                                <>
                                  <div className="grid grid-cols-3 gap-2">
                                    <input
                                      type="text"
                                      aria-label="Nom du produit"
                                      placeholder="Ex: Café 250g"
                                      value={action.product}
                                      onChange={(e) =>
                                        handleUpdateDraftAction(msg.id, idx, {
                                          product: e.target.value,
                                        })
                                      }
                                      className="col-span-2 min-h-[42px] rounded-full border border-[#141414]/15 px-3 text-sm font-semibold"
                                    />
                                    <input
                                      type="text"
                                      aria-label="Unité"
                                      placeholder="boîte"
                                      value={action.unit ?? 'unité'}
                                      onChange={(e) =>
                                        handleUpdateDraftAction(msg.id, idx, {
                                          unit: e.target.value,
                                        })
                                      }
                                      className="min-h-[42px] rounded-full border border-[#141414]/15 px-3 text-sm font-semibold"
                                    />
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <div>
                                      <label className="mb-0.5 block px-1 text-[10px] font-bold text-[#141414]/60">
                                        Prix achat (F)
                                      </label>
                                      <input
                                        type="number"
                                        aria-label="Prix d'achat en FCFA"
                                        min={0}
                                        inputMode="numeric"
                                        value={action.buy_price ?? 0}
                                        onChange={(e) =>
                                          handleUpdateDraftAction(msg.id, idx, {
                                            buy_price: Math.max(0, Number(e.target.value) || 0),
                                          })
                                        }
                                        className="min-h-[40px] w-full rounded-full border border-[#141414]/15 px-3 text-sm font-bold tabular-nums"
                                      />
                                    </div>
                                    <div>
                                      <label className="mb-0.5 block px-1 text-[10px] font-bold text-[#141414]/60">
                                        Prix vente (F)
                                      </label>
                                      <input
                                        type="number"
                                        aria-label="Prix de vente en FCFA"
                                        min={0}
                                        inputMode="numeric"
                                        value={action.sell_price ?? action.unit_price ?? 0}
                                        onChange={(e) => {
                                          const sp = Math.max(0, Number(e.target.value) || 0);
                                          handleUpdateDraftAction(msg.id, idx, {
                                            sell_price: sp,
                                            unit_price: sp,
                                          });
                                        }}
                                        className="min-h-[40px] w-full rounded-full border border-[#141414]/15 px-3 text-sm font-extrabold tabular-nums"
                                      />
                                    </div>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <div>
                                      <label className="mb-0.5 block px-1 text-[10px] font-bold text-[#141414]/60">
                                        Stock initial
                                      </label>
                                      <input
                                        type="number"
                                        aria-label="Stock initial"
                                        min={0}
                                        inputMode="numeric"
                                        value={action.quantity}
                                        onChange={(e) =>
                                          handleUpdateDraftAction(msg.id, idx, {
                                            quantity: Math.max(0, Number(e.target.value) || 0),
                                          })
                                        }
                                        className="min-h-[40px] w-full rounded-full border border-[#141414]/15 px-3 text-sm font-bold tabular-nums"
                                      />
                                    </div>
                                    <div>
                                      <label className="mb-0.5 block px-1 text-[10px] font-bold text-[#141414]/60">
                                        Seuil alerte
                                      </label>
                                      <input
                                        type="number"
                                        aria-label="Seuil d'alerte"
                                        min={0}
                                        inputMode="numeric"
                                        value={action.alert_threshold ?? 5}
                                        onChange={(e) =>
                                          handleUpdateDraftAction(msg.id, idx, {
                                            alert_threshold: Math.max(0, Number(e.target.value) || 0),
                                          })
                                        }
                                        className="min-h-[40px] w-full rounded-full border border-[#141414]/15 px-3 text-sm font-bold tabular-nums"
                                      />
                                    </div>
                                  </div>
                                </>
                              ) : (
                                <>
                                  <div className="grid grid-cols-3 gap-2">
                                    <input
                                      type="text"
                                      aria-label="Produit"
                                      placeholder="Produit"
                                      value={action.product}
                                      onChange={(e) =>
                                        handleUpdateDraftAction(msg.id, idx, {
                                          product: e.target.value,
                                        })
                                      }
                                      className="col-span-2 min-h-[42px] rounded-full border border-[#141414]/15 px-3 text-sm font-semibold"
                                    />
                                    <input
                                      type="number"
                                      aria-label="Quantité"
                                      min={1}
                                      inputMode="numeric"
                                      value={action.quantity}
                                      onChange={(e) =>
                                        handleUpdateDraftAction(msg.id, idx, {
                                          quantity: Math.max(
                                            1,
                                            Number(e.target.value) || 1
                                          ),
                                        })
                                      }
                                      className="min-h-[42px] rounded-full border border-[#141414]/15 px-3 text-sm font-semibold tabular-nums"
                                    />
                                  </div>

                                  <div className="grid grid-cols-2 gap-2">
                                    <input
                                      type="text"
                                      aria-label="Client"
                                      placeholder="Client (optionnel)"
                                      value={action.customer ?? ''}
                                      onChange={(e) =>
                                        handleUpdateDraftAction(msg.id, idx, {
                                          customer: e.target.value || null,
                                        })
                                      }
                                      className="min-h-[42px] rounded-full border border-[#141414]/15 px-3 text-sm font-semibold"
                                    />
                                    <input
                                      type="number"
                                      aria-label="Montant total en FCFA"
                                      min={0}
                                      inputMode="numeric"
                                      placeholder="Total FCFA"
                                      value={action.total}
                                      onChange={(e) =>
                                        handleUpdateDraftAction(msg.id, idx, {
                                          total: Math.max(
                                            0,
                                            Number(e.target.value) || 0
                                          ),
                                        })
                                      }
                                      className="min-h-[42px] rounded-full border border-[#141414]/15 px-3 text-sm font-extrabold tabular-nums"
                                    />
                                  </div>

                                  {action.type === 'debt' && (
                                    <div>
                                      <label className="mb-1 block px-1 text-[11px] font-bold text-[#141414]/65">
                                        Avance déjà payée (FCFA, optionnel)
                                      </label>
                                      <input
                                        type="number"
                                        aria-label="Avance déjà payée en FCFA"
                                        min={0}
                                        max={action.total}
                                        inputMode="numeric"
                                        placeholder="0"
                                        value={action.paid_amount ?? 0}
                                        onChange={(e) =>
                                          handleUpdateDraftAction(msg.id, idx, {
                                            paid_amount: Math.max(
                                              0,
                                              Math.min(
                                                action.total,
                                                Number(e.target.value) || 0
                                              )
                                            ),
                                          })
                                        }
                                        className="min-h-[40px] w-full rounded-full border border-[#141414]/15 px-3 text-sm font-bold tabular-nums"
                                      />
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => void startRecording()}
                            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-white/80 text-sm font-bold text-[#141414]"
                          >
                            <Mic className="h-4 w-4 text-[#3d7a3e]" />
                            <span>Re-dicter</span>
                          </button>
                        </div>
                      ) : (
                        <ul className="mt-3 space-y-2">
                          {drafts.map((action, idx) => {
                            const meta = getActionMeta(action.type);
                            const Icon = meta.icon;
                            const partial =
                              action.type === 'debt' &&
                              (action.paid_amount ?? 0) > 0;
                            const remaining = Math.max(
                              0,
                              action.total - (action.paid_amount ?? 0)
                            );
                            return (
                              <li
                                key={idx}
                                className="flex items-center justify-between gap-2.5 rounded-2xl bg-white/90 px-3 py-2.5"
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <div
                                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${meta.bg} ${meta.text}`}
                                  >
                                    <Icon className="h-4 w-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-extrabold text-[#141414]">
                                      {action.type === 'expense'
                                        ? `Dépense · ${action.product}`
                                        : action.type === 'product'
                                        ? `Produit · ${action.product}`
                                        : `${meta.label} · ${action.quantity} ${action.product}`}
                                    </p>
                                    <p className="truncate text-xs font-semibold text-[#141414]/65">
                                      {action.type === 'expense'
                                        ? EXPENSE_CATEGORY_LABELS[
                                            action.category || 'autre'
                                          ]
                                        : action.type === 'product'
                                        ? `Stock ${action.quantity} ${formatUnitPlural(
                                            action.unit || 'unité',
                                            action.quantity
                                          )} · Achat ${formatFCFA(
                                            action.buy_price ?? 0,
                                            'F'
                                          )} · Alerte ${action.alert_threshold ?? 5}`
                                        : partial
                                        ? `${action.customer || 'Client'} · Avance ${formatFCFA(
                                            action.paid_amount ?? 0,
                                            'F'
                                          )} · Reste ${formatFCFA(remaining, 'F')}`
                                        : action.customer
                                        ? `Client : ${action.customer}`
                                        : action.type === 'purchase'
                                        ? 'Ajoute au stock'
                                        : 'Comptant'}
                                    </p>
                                  </div>
                                </div>
                                <span className="bia-num shrink-0 text-sm text-[#141414]">
                                  {action.type === 'product'
                                    ? `${formatFCFA(action.sell_price ?? action.unit_price, 'F')}`
                                    : formatFCFA(action.total, 'F')}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      {(msg.confirmationState === 'pending' ||
                        msg.confirmationState === 'editing') && (
                        <div className="mt-3.5 flex flex-col gap-2">
                          <div className="flex gap-2.5">
                            <button
                              type="button"
                              onClick={() => handleConfirm(msg.id)}
                              disabled={drafts.length === 0}
                              className="flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#3d7a3e] px-4 text-sm font-extrabold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50"
                            >
                              <Check className="h-4 w-4" />
                              <span>Oui, enregistrer</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleEdit(msg.id)}
                              className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-full bg-white px-4 text-sm font-bold text-[#141414] shadow-sm transition active:scale-[0.98]"
                            >
                              <Pencil className="h-4 w-4" />
                              <span>
                                {msg.confirmationState === 'editing'
                                  ? 'Terminer'
                                  : 'Corriger'}
                              </span>
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCancelDraft(msg.id)}
                            className="min-h-[36px] text-center text-xs font-bold text-[#141414]/55 hover:text-[#141414]"
                          >
                            Annuler
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {isLoading && (
              <div className="flex w-fit items-center gap-2.5 rounded-full bg-white px-4 py-3 text-sm font-bold text-[#141414]/75 shadow-sm">
                <Loader2 className="h-4 w-4 animate-spin text-[#3d7a3e]" />
                <span>L&apos;assistant réfléchit...</span>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Mic Error Banner */}
          {micError && (
            <div
              className="mx-4 mb-2 rounded-2xl bg-[#fbe3d8] px-4 py-2.5 text-sm font-bold text-[#b93815]"
              role="alert"
            >
              {micError}
            </div>
          )}

          {/* Input Composer */}
          <div className="pb-safe bia-card-lavender border-t border-white/85 px-3 py-3">
            {isRecording ? (
              <div className="flex min-h-[54px] items-center justify-between gap-3 rounded-full bg-white px-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="relative flex h-4 w-4 items-center justify-center">
                    <span className="bia-mic-ring absolute inset-0 rounded-full bg-[#e11d48]" />
                    <span className="relative h-3 w-3 rounded-full bg-[#e11d48]" />
                  </div>
                  <span className="text-base font-extrabold text-[#141414] tabular-nums">
                    {formatTimer(recordSeconds)}
                  </span>
                  <span className="text-sm font-medium text-[#141414]/65">
                    {isOnline ? 'Écoute en cours...' : 'Dictée hors ligne...'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={stopRecording}
                  aria-label="Arrêter et envoyer l'audio"
                  className="flex h-11 items-center gap-1.5 rounded-full bg-[#e11d48] px-4 text-sm font-extrabold text-white shadow-sm active:scale-95"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmitText}
                className="flex min-h-[54px] items-center gap-1.5 rounded-full bg-white pl-4 pr-1.5 shadow-sm"
              >
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={
                    isOnline
                      ? 'Écrivez votre vente, dette ou dépense...'
                      : 'Hors ligne : sera mis en attente...'
                  }
                  aria-label="Votre message à l'assistant"
                  className="min-h-[48px] min-w-0 flex-1 bg-transparent text-base font-medium text-[#141414] placeholder:text-[#141414]/45 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim() || isLoading}
                  aria-label="Envoyer le message"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#3d7a3e] transition hover:bg-[#e2ebc9]/70 disabled:opacity-35"
                >
                  <Send className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => void startRecording()}
                  disabled={isLoading}
                  aria-label="Enregistrer un message vocal"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#3d7a3e] text-white shadow-sm transition hover:bg-[#326633] active:scale-95 disabled:opacity-50"
                >
                  <Mic className="h-5 w-5" />
                </button>
              </form>
            )}
          </div>

          <ConfirmDialog
            open={confirmClearOpen}
            title="Effacer la conversation ?"
            description="Vos messages de chat seront supprimés. Vos ventes, dettes et stock restent enregistrés."
            confirmLabel="Effacer"
            danger
            onCancel={() => setConfirmClearOpen(false)}
            onConfirm={handleClearChat}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
