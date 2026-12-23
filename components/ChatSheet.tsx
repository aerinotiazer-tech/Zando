'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Clock,
  CloudOff,
  Copy,
  FileDown,
  Keyboard,
  Loader2,
  MessageCircle,
  Mic,
  PackagePlus,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Send,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AIAction,
  AIActionType,
  AIResponse,
  ChatDataCard,
  ChatMessage,
  ChatTurnContext,
  ExpenseCategory,
  QueuedMessage,
  QuotaInfo,
  ShopDataSnapshot,
  SubscriptionStatus,
} from '@/types/shop';
import { getQuotaPromptLevel } from '@/lib/billingLogic';
import {
  aggregateUnpaidDebts,
  computeRestockPlan,
  computeTodayCashIn,
  computeTopProducts,
  computeWeeklyProfitSeries,
  detectRelevantDataCard,
  formatFCFA,
  formatFrenchTime,
  formatUnitPlural,
  getTodaySalesSummary,
  isLowStock,
  sortProductsByLowestStock,
} from '@/lib/shopLogic';
import { dataLayer } from '@/lib/dataLayer';
import { supabaseSync } from '@/lib/supabaseSync';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { ConfirmDialog } from './ConfirmDialog';

interface ChatSheetProps {
  open: boolean;
  startVoiceTrigger: number;
  pendingPrompt?: { id: number; text: string } | null;
  shopData: ShopDataSnapshot;
  subscription?: SubscriptionStatus | null;
  onQuotaUpdate?: (quota: QuotaInfo) => void;
  onClose: () => void;
  onConfirmActions: (actions: AIAction[]) => void;
  onQueueChange: (count: number) => void;
}

const SUGGESTIONS = [
  'Bilan du soir',
  'Liste fournisseur',
  'Top marges',
  'Mes dettes',
  'Stock bas',
  'Relance WhatsApp',
  'Simuler promo',
  'Nouveau produit',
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
        bg: 'bg-[#fdf4f3]',
        text: 'text-[#b42318]',
      };
    case 'sale':
      return {
        label: 'Vente payée',
        icon: ArrowDownLeft,
        bg: 'bg-[#eef4ed]',
        text: 'text-[#3D7A3E]',
      };
    case 'purchase':
      return {
        label: 'Achat stock',
        icon: ArrowUpRight,
        bg: 'bg-[#faf6ee]',
        text: 'text-[#9a5b13]',
      };
    case 'expense':
      return {
        label: 'Dépense',
        icon: Receipt,
        bg: 'bg-[#faf6ee]',
        text: 'text-[#9a5b13]',
      };
    case 'debt_paid':
      return {
        label: 'Remboursement',
        icon: Check,
        bg: 'bg-[#eef4ed]',
        text: 'text-[#3D7A3E]',
      };
    case 'product':
      return {
        label: 'Nouveau produit',
        icon: PackagePlus,
        bg: 'bg-[#eef4ed]',
        text: 'text-[#3D7A3E]',
      };
  }
}

export function ChatSheet({
  open,
  startVoiceTrigger,
  pendingPrompt,
  shopData,
  subscription,
  onQuotaUpdate,
  onClose,
  onConfirmActions,
  onQueueChange,
}: ChatSheetProps) {
  const isOnline = useOnlineStatus();
  const [localQuota, setLocalQuota] = useState<QuotaInfo | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [queuedItems, setQueuedItems] = useState<QueuedMessage[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isFlushingQueue, setIsFlushingQueue] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  // New AI Chat productivity features state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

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
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastVoiceTriggerRef = useRef<number>(0);
  const lastPromptIdRef = useRef<number>(0);
  const confirmedIdsRef = useRef<Set<string>>(new Set());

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
    return () => {
      stopTracks();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [stopTracks]);

  const handleCloseSheet = useCallback(() => {
    if (isRecording && recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else if (isRecording) {
      stopTracks();
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMsgId(null);
    onClose();
  }, [isRecording, onClose, stopTracks]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmClearOpen) {
        e.preventDefault();
        handleCloseSheet();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, confirmClearOpen, handleCloseSheet]);

  const handleCopyText = useCallback(async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // Clipboard unavailable
    }
  }, []);

  const handleSpeakToggle = useCallback(
    (msgId: string, text: string, lang?: 'fr' | 'ha' | 'dje') => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      if (speakingMsgId === msgId) {
        window.speechSynthesis.cancel();
        setSpeakingMsgId(null);
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices?.() ?? [];
      if (lang === 'ha') {
        const haVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ha'));
        if (haVoice) {
          utterance.voice = haVoice;
          utterance.lang = haVoice.lang;
        } else {
          utterance.lang = 'fr-FR';
        }
      } else {
        utterance.lang = 'fr-FR';
      }
      utterance.rate = 1.02;
      utterance.onend = () => setSpeakingMsgId(null);
      utterance.onerror = () => setSpeakingMsgId(null);
      setSpeakingMsgId(msgId);
      window.speechSynthesis.speak(utterance);
    },
    [speakingMsgId]
  );

  const buildWhatsAppShareUrl = useCallback(
    (text: string): string => {
      const lower = text.toLowerCase();
      const matched = shopData.customers.find(
        (c) => c.phone && c.name && lower.includes(c.name.toLowerCase())
      );
      const digits = (matched?.phone || '').replace(/\D/g, '');
      return digits
        ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
        : `https://wa.me/?text=${encodeURIComponent(text)}`;
    },
    [shopData.customers]
  );

  const handleExportChat = useCallback(() => {
    if (messages.length === 0) return;
    const header = `Zando — Journal assistant (${shopData.settings.shopName || 'Boutique'})\nDate : ${new Date().toLocaleDateString('fr-FR')}\n${'─'.repeat(40)}\n\n`;
    const body = messages
      .filter((m) => m.role !== 'error')
      .map((m) => {
        const who = m.role === 'user' ? 'Commerçant' : 'Zando';
        return `[${formatFrenchTime(m.timestamp)}] ${who} : ${m.text}`;
      })
      .join('\n\n');
    const blob = new Blob([header + body], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `zando-assistant-${new Date().toISOString().slice(0, 10)}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }, [messages, shopData.settings.shopName]);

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
      .slice(-4)
      .map((m) => ({
        role: m.role === 'user' ? 'user' : 'assistant',
        text: m.text.trim().slice(0, 260),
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
        const accessToken = await supabaseSync.getAccessToken();
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (accessToken) {
          headers.Authorization = `Bearer ${accessToken}`;
        }

        const res = await fetch('/api/gemini', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            text: displayText || undefined,
            audioBase64: payload.audioBase64,
            audioMimeType: payload.audioMimeType,
            history,
            snapshot,
          }),
        });

        let data: Partial<AIResponse> & { error?: string; code?: string; quota?: QuotaInfo } = {};
        try {
          data = (await res.json()) as Partial<AIResponse> & { error?: string; code?: string; quota?: QuotaInfo };
        } catch {
          data = {};
        }

        if (data.quota) {
          setLocalQuota(data.quota);
          onQuotaUpdate?.(data.quota);
        }

        if (!res.ok) {
          if (res.status === 402 || data.code === 'QUOTA_EXCEEDED') {
            const quotaMsg =
              data.error ||
              'Tu as atteint tes 30 saisies vocales du mois. Passe à Plus pour continuer sans limite. La saisie manuelle reste toujours gratuite et illimitée.';
            if (!payload.fromQueue) {
              setMessages((prev) => [
                ...prev,
                {
                  id: `quota-${Date.now()}`,
                  role: 'assistant',
                  text: quotaMsg,
                  timestamp: new Date().toISOString(),
                },
              ]);
            }
            return false;
          }

          const fallbackMsg =
            res.status === 401
              ? "Connectez-vous à votre compte Zando pour utiliser l'assistant."
              : res.status === 429
              ? "Limite d'appels atteinte. Réessayez plus tard."
              : "Impossible de contacter l'assistant pour le moment. Réessayez.";
          const errMsg = data.error || fallbackMsg;
          const allowRetry = res.status !== 401 && res.status !== 429 && res.status !== 400 && res.status !== 413;
          if (!payload.fromQueue) {
            setMessages((prev) => [
              ...prev,
              {
                id: `err-${Date.now()}`,
                role: 'error',
                text: errMsg,
                timestamp: new Date().toISOString(),
                retryPayload: allowRetry
                  ? {
                      text: payload.text,
                      audioBase64: payload.audioBase64,
                      audioMimeType: payload.audioMimeType,
                    }
                  : undefined,
              },
            ]);
          }
          return false;
        }

        const aiData = data as AIResponse;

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
                  text: isVoice && aiData.transcript ? aiData.transcript : m.text,
                };
              }
              return m;
            });
          });
        } else if (isVoice && aiData.transcript) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === userBubbleId ? { ...m, text: aiData.transcript } : m
            )
          );
        }

        const assistantId = `ast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        if (
          aiData.intent === 'record' &&
          Array.isArray(aiData.actions) &&
          aiData.actions.length > 0
        ) {
          setDraftActionsMap((prev) => ({
            ...prev,
            [assistantId]: aiData.actions.map((a) => ({ ...a })),
          }));
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: 'assistant',
              text:
                aiData.answer ||
                "Voici ce que j'ai compris. Vérifiez avant d'enregistrer :",
              timestamp: new Date().toISOString(),
              aiResponse: aiData,
              confirmationState: 'pending',
            },
          ]);
        } else if (aiData.needs_clarification || aiData.intent === 'unclear') {
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: 'assistant',
              text:
                aiData.needs_clarification ||
                aiData.answer ||
                'Pouvez-vous préciser le produit, la quantité ou le montant ?',
              timestamp: new Date().toISOString(),
              aiResponse: aiData,
            },
          ]);
        } else {
          const cardKind = detectRelevantDataCard(
            aiData.transcript || displayText,
            ''
          );
          const cardTitleMap: Record<ChatDataCard['kind'], string> = {
            debts: 'Dettes en cours',
            stock: 'Produits en alerte',
            profit: 'Bénéfice sur 7 jours',
            top_products: 'Meilleures ventes (7j)',
            daily_summary: 'Bilan du jour',
            restock_plan: 'Liste de commande fournisseur',
          };
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: 'assistant',
              text:
                aiData.answer || "Je n'ai pas de réponse pour cette question.",
              timestamp: new Date().toISOString(),
              aiResponse: aiData,
              dataCard: cardKind
                ? {
                    kind: cardKind,
                    title: cardTitleMap[cardKind],
                  }
                : null,
            },
          ]);
        }
        return true;
      } catch {
        const errMsg =
          'Erreur réseau. Vérifiez votre connexion ou écrivez votre message au clavier.';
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
    [buildRecentHistory, enqueueOffline, isOnline, onQuotaUpdate]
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
      'Bilan du soir': 'Fais-moi un bilan court de ma boutique aujourd’hui.',
      'Liste fournisseur':
        'Que dois-je commander chez mon fournisseur ? Donne les quantités et le coût estimé.',
      'Top marges': 'Quels produits me rapportent le plus cette semaine ?',
      'Mes dettes': 'Qui me doit de l’argent\u00A0?',
      'Stock bas': 'Quels produits sont en stock bas\u00A0?',
      'Relance WhatsApp':
        'Rédige un message WhatsApp poli et court pour rappeler une dette à mon plus gros débiteur.',
      'Simuler promo':
        'Propose une promotion simple ou un lot rentable avec une remise de 5 à 10 % sur mon stock actuel.',
      'Nouveau produit':
        'Ajoute un nouveau produit : Café 250g, 12 boîtes en stock, acheté 1500 F, vendu 2000 F, alerte à 4.',
    };
    void sendToAssistant({ text: prompts[chip] || chip });
  };

  const handleConfirm = (msgId: string) => {
    if (confirmedIdsRef.current.has(msgId)) return;
    const existingMsg = messagesRef.current.find((m) => m.id === msgId);
    if (existingMsg?.confirmationState === 'confirmed') return;
    const actions = draftActionsMap[msgId] ?? [];
    const valid = actions.filter(
      (a) =>
        (a.product.trim().length > 0 || a.type === 'debt_paid') &&
        (a.total > 0 || a.type === 'debt_paid' || a.type === 'product')
    );
    if (valid.length === 0) return;

    confirmedIdsRef.current.add(msgId);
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

  const handleAddDraftAction = (msgId: string) => {
    setDraftActionsMap((prev) => {
      const list = [
        ...(prev[msgId] ?? []),
        {
          type: 'sale' as const,
          product: '',
          quantity: 1,
          unit_price: 0,
          total: 0,
          customer: null,
          paid: true,
        },
      ];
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
    setSearchQuery('');
    setSearchOpen(false);
    setConfirmClearOpen(false);
  };

  const formatDraftReceipt = (actions: AIAction[]): string => {
    const lines = actions.map((a) =>
      a.type === 'expense'
        ? `- Dépense ${a.product} : ${formatFCFA(a.total, 'F')}`
        : a.type === 'product'
        ? `- Produit ${a.product} (${a.quantity} ${a.unit || 'u.'}) : ${formatFCFA(a.sell_price ?? a.unit_price, 'F')}`
        : `- ${a.quantity}× ${a.product}${a.customer ? ` (${a.customer})` : ''} : ${formatFCFA(a.total, 'F')}`
    );
    const total = actions.reduce((s, a) => s + (a.total || 0), 0);
    return `Zando · ${shopData.settings.shopName || 'Boutique'}\n${lines.join('\n')}\nTotal : ${formatFCFA(total, 'FCFA')}`;
  };

  const renderDataCard = (kind: ChatDataCard['kind'], title: string) => {
    if (kind === 'daily_summary') {
      const todaySales = getTodaySalesSummary(shopData.sales);
      const cashIn = computeTodayCashIn(shopData.sales, shopData.debtPayments);
      const unpaid = aggregateUnpaidDebts(shopData.debts);
      const todayExpenses = shopData.expenses
        .filter((e) => e.date.slice(0, 10) === new Date().toISOString().slice(0, 10))
        .reduce((s, e) => s + e.amount, 0);
      const summaryText = `Bilan du jour — ${shopData.settings.shopName || 'Boutique'}\nVentes : ${formatFCFA(todaySales.total, 'FCFA')} (${todaySales.count})\nEncaissé : ${formatFCFA(cashIn, 'FCFA')}\nDépenses : ${formatFCFA(todayExpenses, 'FCFA')}\nCrédits ouverts : ${formatFCFA(unpaid.total, 'FCFA')}`;
      return (
        <div className="mt-2 rounded-xl border border-[#171715]/10 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] font-bold text-[#171715]">{title}</p>
            <button
              type="button"
              onClick={() => void handleCopyText('daily-sum', summaryText)}
              className="inline-flex items-center gap-1 rounded-md border border-[#171715]/10 bg-[#f5f5f2] px-2 py-1 text-[11px] font-semibold text-[#171715] transition hover:bg-[#eaeae4]"
            >
              {copiedId === 'daily-sum' ? (
                <Check className="h-3 w-3 text-[#3D7A3E]" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              <span>{copiedId === 'daily-sum' ? 'Copié' : 'Copier'}</span>
            </button>
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            <div className="rounded-lg bg-[#f5f5f2] p-2.5">
              <p className="text-[11px] text-[#5f5e59]">Ventes</p>
              <p className="font-mono text-[15px] font-bold text-[#171715] tabular-nums">
                {formatFCFA(todaySales.total, 'F')}
              </p>
            </div>
            <div className="rounded-lg bg-[#eff4ee] p-2.5">
              <p className="text-[11px] text-[#3D7A3E]">Encaissé</p>
              <p className="font-mono text-[15px] font-bold text-[#3D7A3E] tabular-nums">
                {formatFCFA(cashIn, 'F')}
              </p>
            </div>
            <div className="rounded-lg bg-[#faf6ee] p-2.5">
              <p className="text-[11px] text-[#9a5b13]">Dépenses</p>
              <p className="font-mono text-[15px] font-bold text-[#9a5b13] tabular-nums">
                {formatFCFA(todayExpenses, 'F')}
              </p>
            </div>
            <div className="rounded-lg bg-[#fdf4f3] p-2.5">
              <p className="text-[11px] text-[#b42318]">Crédits ouverts</p>
              <p className="font-mono text-[15px] font-bold text-[#b42318] tabular-nums">
                {formatFCFA(unpaid.total, 'F')}
              </p>
            </div>
          </div>
        </div>
      );
    }

    if (kind === 'top_products') {
      const tops = computeTopProducts(shopData.sales, shopData.products, 7, 5);
      return (
        <div className="mt-2 rounded-xl border border-[#171715]/10 bg-white p-4">
          <p className="text-[13px] font-bold text-[#171715]">{title}</p>
          {tops.length === 0 ? (
            <p className="mt-1.5 text-[12.5px] text-[#5f5e59]">
              Aucune vente enregistrée cette semaine.
            </p>
          ) : (
            <ul className="mt-2.5 space-y-2.5">
              {tops.map((tp, idx) => (
                <li key={tp.productName} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                    <span className="truncate font-semibold text-[#171715]">
                      <span className="mr-1.5 font-mono text-[11px] text-[#8f8d87]">
                        0{idx + 1}
                      </span>
                      {tp.productName}
                    </span>
                    <span className="shrink-0 font-mono font-bold text-[#171715] tabular-nums">
                      {formatFCFA(tp.revenue, 'F')}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#f0efe9]">
                    <div
                      className={`h-full rounded-full ${
                        idx === 0 ? 'bg-[#3D7A3E]' : 'bg-[#73a374]'
                      }`}
                      style={{ width: `${Math.max(10, tp.sharePercent)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-[#8f8d87] tabular-nums">
                    <span>{tp.quantity} vendus</span>
                    <span>Marge {formatFCFA(tp.margin, 'F')}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    }

    if (kind === 'restock_plan') {
      const plan = computeRestockPlan(shopData.products);
      const orderText =
        plan.items.length > 0
          ? `Commande fournisseur — ${shopData.settings.shopName || 'Boutique'}\n${plan.items
              .map((it) => `- ${it.name} : +${it.suggestedQty} ${formatUnitPlural(it.unit, it.suggestedQty)}`)
              .join('\n')}\nBudget estimé : ${formatFCFA(plan.totalEstimatedCost, 'FCFA')}`
          : '';
      return (
        <div className="mt-2 rounded-xl border border-[#3D7A3E]/20 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] font-bold text-[#171715]">{title}</p>
            {plan.items.length > 0 && (
              <span className="font-mono text-[11.5px] font-bold text-[#3D7A3E] tabular-nums">
                ~{formatFCFA(plan.totalEstimatedCost, 'F')}
              </span>
            )}
          </div>
          {plan.items.length === 0 ? (
            <p className="mt-1.5 text-[12.5px] font-medium text-[#3D7A3E]">
              Tout votre stock est au-dessus des seuils d&apos;alerte.
            </p>
          ) : (
            <>
              <ul className="mt-2 divide-y divide-[#171715]/[0.07] text-[12.5px]">
                {plan.items.map((it) => (
                  <li key={it.id} className="flex items-center justify-between py-1.5">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#171715]">
                        {it.name}
                      </p>
                      <p className="text-[11px] text-[#8f8d87]">
                        Reste {it.currentStock} · Commander +{it.suggestedQty}{' '}
                        {formatUnitPlural(it.unit, it.suggestedQty)}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono font-bold text-[#171715] tabular-nums">
                      {formatFCFA(it.estimatedCost, 'F')}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyText('restock', orderText)}
                  className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#171715]/12 bg-[#f5f5f2] px-3 text-[12px] font-semibold text-[#171715] transition hover:bg-[#eaeae4]"
                >
                  {copiedId === 'restock' ? (
                    <Check className="h-3.5 w-3.5 text-[#3D7A3E]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedId === 'restock' ? 'Copié !' : 'Copier'}</span>
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(orderText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#3D7A3E] px-3 text-[12px] font-semibold text-white transition hover:bg-[#2f6030]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </>
          )}
        </div>
      );
    }
    if (kind === 'debts') {
      const unpaid = aggregateUnpaidDebts(shopData.debts);
      return (
        <div className="mt-2 rounded-xl border border-[#23221f]/10 bg-white p-4">
          <p className="text-[13px] font-bold text-[#23221f]">{title}</p>
          <p className="mt-0.5 text-xl font-extrabold text-[#23221f] tabular-nums">
            {formatFCFA(unpaid.total, 'FCFA')}
          </p>
          {unpaid.groups.length > 0 && (
            <ul className="mt-2 divide-y divide-[#23221f]/[0.07] text-[13px]">
              {unpaid.groups.slice(0, 4).map((g) => (
                <li
                  key={g.customerName}
                  className="flex items-center justify-between py-1.5"
                >
                  <span className="font-semibold text-[#23221f]">
                    {g.customerName}
                  </span>
                  <span className="font-bold text-[#23221f] tabular-nums">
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
        <div className="mt-2 rounded-xl border border-[#3D7A3E]/20 bg-[#eef4ed] p-4">
          <p className="text-[13px] font-bold text-[#23221f]">{title}</p>
          <p className="mt-0.5 text-2xl font-extrabold text-[#3D7A3E] tabular-nums">
            {formatFCFA(weekly.weekProfit, 'FCFA')}
          </p>
          <div className="mt-1.5 flex justify-between text-xs font-semibold text-[#23221f]/70 tabular-nums">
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
      <div className="mt-2 rounded-xl border border-[#23221f]/10 bg-white p-4">
        <p className="text-[13px] font-bold text-[#23221f]">{title}</p>
        {lowItems.length === 0 ? (
          <p className="mt-1 text-[13px] font-medium text-[#3D7A3E]">
            Aucun produit en stock bas.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-[#23221f]/[0.07] text-[13px]">
            {lowItems.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between py-1.5"
              >
                <span className="font-semibold text-[#23221f]">{p.name}</span>
                <span className="inline-flex items-center gap-1 font-bold text-[#b42318] tabular-nums">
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
        <>
          <motion.div
            key="chat-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={handleCloseSheet}
            aria-hidden="true"
            className="fixed inset-0 z-40 hidden bg-[#171715]/15 backdrop-blur-[1px] lg:block"
          />
          <motion.div
            key="chat-panel"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-x-0 bottom-0 top-0 z-50 mx-auto flex w-full max-w-[480px] flex-col bg-[#f7f6f3] shadow-2xl lg:inset-y-5 lg:left-auto lg:right-5 lg:w-[440px] lg:overflow-hidden lg:rounded-xl lg:border lg:border-[#23221f]/12"
            role="dialog"
            aria-modal="true"
            aria-label="Assistant Zando"
          >
          {/* Sheet Header */}
          <header className="flex items-center justify-between gap-2 border-b border-[#171715]/[0.08] bg-white px-4 py-3">
            <div className="min-w-0">
              <h2 className="truncate text-[16px] font-bold tracking-[-0.015em] text-[#171715]">
                Assistant Zando
              </h2>
              <p className="truncate text-[11.5px] font-medium text-[#5f5e59]">
                Voix, bilans, commandes &amp; WhatsApp
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {messages.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setSearchOpen((v) => !v)}
                    aria-label="Rechercher dans le chat"
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${
                      searchOpen
                        ? 'border-[#3D7A3E]/30 bg-[#eff4ee] text-[#3D7A3E]'
                        : 'border-[#171715]/10 bg-[#f5f5f2] text-[#5f5e59] hover:text-[#171715]'
                    }`}
                  >
                    <Search className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleExportChat}
                    aria-label="Exporter la conversation"
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#171715]/10 bg-[#f5f5f2] text-[#5f5e59] transition hover:text-[#171715]"
                  >
                    <FileDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearOpen(true)}
                    aria-label="Effacer la conversation"
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#171715]/10 bg-[#f5f5f2] text-[#5f5e59] transition hover:bg-[#fdf4f3] hover:text-[#b42318]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleCloseSheet}
                aria-label="Fermer l'assistant"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#171715]/10 bg-white text-[#171715] transition hover:bg-[#efefeb]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
          </header>

          {/* In-chat Search Filter Bar */}
          {searchOpen && (
            <div className="flex items-center gap-2 border-b border-[#171715]/[0.07] bg-[#fafaf8] px-4 py-2">
              <Search className="h-3.5 w-3.5 shrink-0 text-[#8f8d87]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrer par produit, client ou bilan..."
                aria-label="Filtrer les messages"
                className="min-w-0 flex-1 bg-transparent text-base text-[#171715] placeholder:text-[#8f8d87] focus:outline-none sm:text-[13px]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-[11px] font-semibold text-[#5f5e59] hover:text-[#171715]"
                >
                  Effacer
                </button>
              )}
            </div>
          )}

          {/* Offline Notice */}
          {!isOnline && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#b42318]/15 bg-[#fdf4f3] px-4 py-2.5 text-xs font-semibold text-[#b42318]">
              <span className="inline-flex min-w-0 items-center gap-2">
                <WifiOff className="h-4 w-4 shrink-0" />
                <span>
                  Hors ligne — vos messages vocaux ou textes sont mis en attente.
                </span>
              </span>
              <button
                type="button"
                onClick={() => inputRef.current?.focus()}
                className="inline-flex min-h-[30px] shrink-0 items-center gap-1.5 rounded-md border border-[#b42318]/25 bg-white px-2.5 text-[11px] font-semibold text-[#b42318] transition hover:bg-[#f7f6f3]"
              >
                <Keyboard className="h-3.5 w-3.5" />
                <span>Écrire au clavier</span>
              </button>
            </div>
          )}

          {/* Pending Offline Queue Banner */}
          {queuedItems.length > 0 && isOnline && (
            <div className="flex items-center justify-between gap-2 border-b border-[#3D7A3E]/15 bg-[#eef4ed] px-4 py-2.5 text-xs font-semibold text-[#23221f]">
              <span className="inline-flex items-center gap-1.5">
                <CloudOff className="h-4 w-4 shrink-0 text-[#3D7A3E]" />
                {queuedItems.length} message
                {queuedItems.length > 1 ? 's' : ''} en attente
              </span>
              <button
                type="button"
                onClick={() => void flushQueue()}
                disabled={isFlushingQueue || isLoading}
                className="min-h-[32px] rounded-md bg-[#3D7A3E] px-3 text-xs font-semibold text-white disabled:opacity-60"
              >
                {isFlushingQueue ? 'Envoi...' : 'Envoyer'}
              </button>
            </div>
          )}

          {/* Monthly AI Quota Banner (25/30 warning & 30/30 limit) */}
          {(() => {
            const activeQuota = localQuota || subscription?.quota || null;
            const effectivePlan = subscription?.plan ?? 'free';
            if (!activeQuota) return null;
            const level = getQuotaPromptLevel(effectivePlan, activeQuota);
            if (level === 'none') return null;
            const isLimit = level === 'limit_30';
            return (
              <div
                className={`flex items-center justify-between gap-3 border-b px-4 py-2.5 text-[12px] ${
                  isLimit
                    ? 'border-[#b42318]/20 bg-[#fdf4f3] text-[#912018]'
                    : 'border-[#9a5b13]/20 bg-[#faf6ee] text-[#7a4a10]'
                }`}
              >
                <p className="min-w-0 flex-1 font-medium leading-snug">
                  {isLimit
                    ? `Tu as utilisé ${activeQuota.used} / ${activeQuota.limit} saisies vocales ce mois. La saisie manuelle reste possible.`
                    : `Il te reste ${Math.max(0, activeQuota.limit - activeQuota.used)} saisies vocales ce mois (${activeQuota.used} / ${activeQuota.limit}).`}
                </p>
                <Link
                  to="/tarifs"
                  onClick={handleCloseSheet}
                  className="shrink-0 whitespace-nowrap rounded-lg bg-[#3D7A3E] px-3 py-1.5 text-[11.5px] font-semibold text-white transition hover:bg-[#2f6030]"
                >
                  Voir les offres
                </Link>
              </div>
            );
          })()}

          {/* Quick Suggestion Chips */}
          <div className="relative border-b border-[#171715]/[0.07] bg-white">
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-4 py-2.5 pr-10">
              {SUGGESTIONS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleSuggestion(chip)}
                  className="min-h-[34px] shrink-0 whitespace-nowrap rounded-lg border border-[#171715]/10 bg-[#f5f5f2] px-3 text-[12px] font-semibold text-[#171715] transition hover:border-[#3D7A3E]/30 hover:bg-[#eff4ee] hover:text-[#2f6030]"
                >
                  {chip}
                </button>
              ))}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-white to-transparent"
            />
          </div>

          {/* Messages Feed */}
          <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4 pt-3">
            {messages.length === 0 && (
              <div className="space-y-3 pt-1">
                <div className="rounded-xl border border-[#3D7A3E]/18 bg-[#eff4ee] p-4">
                  <p className="text-[14.5px] font-bold text-[#171715]">
                    Dites-moi votre journée&nbsp;!
                  </p>
                  <p className="mt-1 text-[13px] font-medium leading-relaxed text-[#5f5e59]">
                    Par exemple : « Aujourd&apos;hui j&apos;ai vendu 3 sacs de riz
                    à Moussa, il a payé 20 000 et le reste en dette, et j&apos;ai
                    payé 2 500 de transport. »
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {[
                    { title: 'Bilan du soir', desc: 'CA, caisse et dettes en 1 carte' },
                    { title: 'Liste fournisseur', desc: 'Quantités & budget estimé' },
                    { title: 'Top marges', desc: 'Produits les plus rentables' },
                    { title: 'Relance WhatsApp', desc: 'Message prêt à envoyer' },
                    { title: 'Lecture vocale', desc: 'Écouter chaque réponse' },
                    { title: 'Reçu & Export', desc: 'Copier le reçu ou export .txt' },
                  ].map((cap) => (
                    <div
                      key={cap.title}
                      className="rounded-lg border border-[#171715]/[0.08] bg-white px-3 py-2.5"
                    >
                      <p className="text-[12px] font-semibold text-[#171715]">
                        {cap.title}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-[#8f8d87]">
                        {cap.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {searchQuery.trim() &&
              messages.filter((m) =>
                m.text.toLowerCase().includes(searchQuery.trim().toLowerCase())
              ).length === 0 && (
                <p className="py-8 text-center text-[13px] text-[#5f5e59]">
                  Aucun message ne correspond à « {searchQuery.trim()} ».
                </p>
              )}

            {messages
              .filter(
                (m) =>
                  !searchQuery.trim() ||
                  m.text.toLowerCase().includes(searchQuery.trim().toLowerCase())
              )
              .map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex flex-col items-end">
                    <div
                      className={`max-w-[85%] rounded-xl rounded-br-sm px-4 py-2.5 text-[14.5px] font-medium ${
                        msg.isQueued
                          ? 'bg-[#6c757d] text-white'
                          : 'bg-[#171614] text-[#f7f6f3]'
                      }`}
                    >
                      {msg.isVoice && (
                        <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-white/80">
                          <Mic className="h-3.5 w-3.5" />
                          {msg.isQueued
                            ? 'Audio en attente'
                            : 'Audio transcrit'}
                        </span>
                      )}
                      <p className="leading-snug">{msg.text}</p>
                    </div>
                    {msg.isQueued && (
                      <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#9a5b13]">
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
                    <div className="max-w-[90%] rounded-xl border border-[#b42318]/20 bg-[#fdf4f3] p-4 text-[#8c2a10]">
                      <p className="text-sm font-semibold leading-snug">
                        {msg.text}
                      </p>
                      <p className="mt-1.5 text-xs text-[#8c2a10]/80">
                        Vous pouvez aussi fermer cette fenêtre et utiliser les
                        boutons manuels (Vente, Achat, Dépense).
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
                          className="mt-3 inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#b42318]/20 bg-white px-3.5 text-xs font-semibold text-[#b42318] transition hover:bg-[#f7f6f3]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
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
                  <div className="max-w-[94%] rounded-xl rounded-bl-sm border border-[#171715]/10 bg-white px-4 py-2.5 text-[14px] font-medium text-[#171715]">
                    <p className="leading-relaxed whitespace-pre-line">{msg.text}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#171715]/[0.06] pt-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleSpeakToggle(msg.id, msg.text, msg.aiResponse?.language)
                        }
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                          speakingMsgId === msg.id
                            ? 'bg-[#3D7A3E] text-white'
                            : 'bg-[#f5f5f2] text-[#5f5e59] hover:text-[#171715]'
                        }`}
                        aria-label={
                          speakingMsgId === msg.id
                            ? 'Arrêter la lecture vocale'
                            : 'Écouter la réponse'
                        }
                      >
                        {speakingMsgId === msg.id ? (
                          <VolumeX className="h-3 w-3" />
                        ) : (
                          <Volume2 className="h-3 w-3" />
                        )}
                        <span>{speakingMsgId === msg.id ? 'Stop' : 'Écouter'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyText(msg.id, msg.text)}
                        className="inline-flex items-center gap-1 rounded-md bg-[#f5f5f2] px-2 py-1 text-[11px] font-semibold text-[#5f5e59] transition hover:text-[#171715]"
                      >
                        {copiedId === msg.id ? (
                          <Check className="h-3 w-3 text-[#3D7A3E]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedId === msg.id ? 'Copié' : 'Copier'}</span>
                      </button>
                      {!isConfirmCard && (
                        <a
                          href={buildWhatsAppShareUrl(msg.text)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md bg-[#eff4ee] px-2 py-1 text-[11px] font-semibold text-[#3D7A3E] transition hover:bg-[#e1ede0]"
                        >
                          <MessageCircle className="h-3 w-3" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                    </div>
                  </div>

                  {msg.dataCard && (
                    <div className="w-full max-w-[94%]">
                      {renderDataCard(msg.dataCard.kind, msg.dataCard.title)}
                    </div>
                  )}

                  {isConfirmCard && (
                    <div className="mt-2 w-full rounded-xl border border-[#3D7A3E]/20 bg-[#eff4ee] p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[13.5px] font-bold text-[#171715]">
                          {msg.confirmationState === 'confirmed'
                            ? 'Enregistré dans la boutique'
                            : msg.confirmationState === 'cancelled'
                            ? 'Opération annulée'
                            : 'Vérifiez avant d’enregistrer'}
                        </p>
                        {msg.confirmationState === 'confirmed' && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyText(
                                  `rcpt-${msg.id}`,
                                  formatDraftReceipt(drafts)
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-[#3D7A3E]/25 bg-white px-2 py-0.5 text-[11px] font-semibold text-[#3D7A3E]"
                            >
                              {copiedId === `rcpt-${msg.id}` ? (
                                <Check className="h-3 w-3" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              <span>
                                {copiedId === `rcpt-${msg.id}` ? 'Copié' : 'Reçu'}
                              </span>
                            </button>
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#3D7A3E] px-2 py-0.5 text-[11px] font-semibold text-white">
                              <Check className="h-3 w-3" />
                              Fait
                            </span>
                          </div>
                        )}
                      </div>

                      {drafts.length === 0 ? (
                        <p className="mt-2 text-sm font-medium text-[#23221f]/70">
                          Aucune opération restante.
                        </p>
                      ) : msg.confirmationState === 'editing' ? (
                        <div className="mt-3 space-y-3">
                          {drafts.map((action, idx) => (
                            <div
                              key={idx}
                              className="space-y-2 rounded-xl border border-[#23221f]/10 bg-white p-3"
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
                                  className="min-h-[38px] rounded-lg border border-[#23221f]/15 bg-[#f7f6f3] px-3 text-xs font-semibold text-[#23221f]"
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
                                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#fdf4f3] text-[#b42318]"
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
                                    className="min-h-[40px] w-full rounded-lg border border-[#23221f]/15 px-3 text-base sm:text-sm font-medium"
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
                                      className="min-h-[40px] rounded-lg border border-[#23221f]/15 bg-white px-3 text-base sm:text-sm font-medium"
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
                                      className="min-h-[40px] rounded-lg border border-[#23221f]/15 px-3 text-base sm:text-sm font-bold tabular-nums"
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
                                      className="col-span-2 min-h-[40px] rounded-lg border border-[#23221f]/15 px-3 text-base sm:text-sm font-medium"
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
                                      className="min-h-[40px] rounded-lg border border-[#23221f]/15 px-3 text-base sm:text-sm font-medium"
                                    />
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <div>
                                      <label className="mb-0.5 block text-[11px] font-semibold text-[#5c5953]">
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
                                        className="min-h-[38px] w-full rounded-lg border border-[#23221f]/15 px-3 text-base sm:text-sm font-semibold tabular-nums"
                                      />
                                    </div>
                                    <div>
                                      <label className="mb-0.5 block text-[11px] font-semibold text-[#5c5953]">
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
                                        className="min-h-[38px] w-full rounded-lg border border-[#23221f]/15 px-3 text-base sm:text-sm font-bold tabular-nums"
                                      />
                                    </div>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <div>
                                      <label className="mb-0.5 block text-[11px] font-semibold text-[#5c5953]">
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
                                        className="min-h-[38px] w-full rounded-lg border border-[#23221f]/15 px-3 text-base sm:text-sm font-semibold tabular-nums"
                                      />
                                    </div>
                                    <div>
                                      <label className="mb-0.5 block text-[11px] font-semibold text-[#5c5953]">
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
                                        className="min-h-[38px] w-full rounded-lg border border-[#23221f]/15 px-3 text-base sm:text-sm font-semibold tabular-nums"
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
                                      className="col-span-2 min-h-[40px] rounded-lg border border-[#23221f]/15 px-3 text-base sm:text-sm font-medium"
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
                                      className="min-h-[40px] rounded-lg border border-[#23221f]/15 px-3 text-base sm:text-sm font-semibold tabular-nums"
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
                                      className="min-h-[40px] rounded-lg border border-[#23221f]/15 px-3 text-base sm:text-sm font-medium"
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
                                      className="min-h-[40px] rounded-lg border border-[#23221f]/15 px-3 text-base sm:text-sm font-bold tabular-nums"
                                    />
                                  </div>

                                  {action.type === 'debt' && (
                                    <div>
                                      <label className="mb-1 block text-[11px] font-semibold text-[#5c5953]">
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
                                        className="min-h-[38px] w-full rounded-lg border border-[#23221f]/15 px-3 text-base sm:text-sm font-semibold tabular-nums"
                                      />
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          ))}
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => handleAddDraftAction(msg.id)}
                              className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#3D7A3E]/25 bg-white text-xs font-semibold text-[#3D7A3E] transition hover:bg-[#eff4ee]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Ajouter une ligne</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void startRecording()}
                              className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#171715]/10 bg-white text-xs font-semibold text-[#171715] transition hover:bg-[#f5f5f2]"
                            >
                              <Mic className="h-3.5 w-3.5 text-[#3D7A3E]" />
                              <span>Re-dicter</span>
                            </button>
                          </div>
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
                                className="flex items-center justify-between gap-2.5 rounded-lg border border-[#23221f]/[0.08] bg-white px-3 py-2.5"
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <div
                                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${meta.bg} ${meta.text}`}
                                  >
                                    <Icon className="h-4 w-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="truncate text-[13.5px] font-bold text-[#23221f]">
                                      {action.type === 'expense'
                                        ? `Dépense · ${action.product}`
                                        : action.type === 'product'
                                        ? `Produit · ${action.product}`
                                        : `${meta.label} · ${action.quantity} ${action.product}`}
                                    </p>
                                    <p className="truncate text-[12px] text-[#23221f]/60">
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
                                <span className="shrink-0 text-[13.5px] font-bold text-[#23221f] tabular-nums">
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
                        <div className="mt-3 flex flex-col gap-2">
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleConfirm(msg.id)}
                              disabled={drafts.length === 0}
                              className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#3D7A3E] px-4 text-[13px] font-semibold text-[#f6f5f1] transition hover:bg-[#316432] disabled:opacity-50"
                            >
                              <Check className="h-4 w-4" />
                              <span>Oui, enregistrer</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleEdit(msg.id)}
                              className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-[#23221f]/12 bg-white px-3.5 text-[13px] font-semibold text-[#23221f] transition hover:bg-[#f7f6f3]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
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
                            className="min-h-[32px] text-center text-xs font-semibold text-[#23221f]/55 hover:text-[#23221f]"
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
              <div className="flex w-fit items-center gap-2 rounded-lg border border-[#23221f]/10 bg-white px-3.5 py-2.5 text-[13px] font-semibold text-[#23221f]/75">
                <Loader2 className="h-4 w-4 animate-spin text-[#3D7A3E]" />
                <span>L&apos;assistant réfléchit...</span>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Mic Error Banner */}
          {micError && (
            <div
              className="mx-4 mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#b42318]/20 bg-[#fdf4f3] px-3.5 py-2.5 text-xs font-semibold text-[#b42318]"
              role="alert"
            >
              <span className="min-w-0 flex-1">{micError}</span>
              <button
                type="button"
                onClick={() => {
                  setMicError('');
                  inputRef.current?.focus();
                }}
                className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-md border border-[#b42318]/25 bg-white px-2.5 text-[11px] font-semibold text-[#b42318] transition hover:bg-[#f7f6f3]"
              >
                <Keyboard className="h-3.5 w-3.5" />
                <span>Écrire au clavier</span>
              </button>
            </div>
          )}

          {/* Input Composer */}
          <div className="pb-safe border-t border-[#23221f]/[0.09] bg-white px-3 py-3">
            {isRecording ? (
              <div className="flex min-h-[48px] items-center justify-between gap-3 rounded-lg border border-[#b42318]/20 bg-[#fdf4f3] px-3.5">
                <div className="flex items-center gap-3">
                  <div className="relative flex h-4 w-4 items-center justify-center">
                    <span className="bia-mic-ring absolute inset-0 rounded-full bg-[#e11d48]" />
                    <span className="relative h-3 w-3 rounded-full bg-[#e11d48]" />
                  </div>
                  <span className="text-sm font-bold text-[#23221f] tabular-nums">
                    {formatTimer(recordSeconds)}
                  </span>
                  <span className="text-xs font-medium text-[#23221f]/65">
                    {isOnline ? 'Écoute en cours...' : 'Dictée hors ligne...'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={stopRecording}
                  aria-label="Arrêter et envoyer l'audio"
                  className="flex h-9 items-center gap-1.5 rounded-md bg-[#b42318] px-3.5 text-xs font-semibold text-white"
                >
                  <Square className="h-3 w-3 fill-current" />
                  <span>Stop</span>
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmitText}
                className="flex min-h-[48px] items-center gap-1.5 rounded-lg border border-[#23221f]/12 bg-[#f7f6f3] pl-3 pr-1.5 focus-within:border-[#3D7A3E] focus-within:bg-white"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={
                    isOnline
                      ? 'Écrivez votre vente, dette ou dépense...'
                      : 'Hors ligne : sera mis en attente...'
                  }
                  aria-label="Votre message à l'assistant"
                  className="min-h-[44px] min-w-0 flex-1 bg-transparent text-base font-medium text-[#23221f] placeholder:text-[#23221f]/45 focus:outline-none sm:text-sm"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim() || isLoading}
                  aria-label="Envoyer le message"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[#3D7A3E] transition hover:bg-[#eef4ed] disabled:opacity-35"
                >
                  <Send className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void startRecording()}
                  disabled={isLoading}
                  aria-label="Enregistrer un message vocal"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#3D7A3E] text-[#f6f5f1] transition hover:bg-[#316432] disabled:opacity-50"
                >
                  <Mic className="h-4 w-4" />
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
        </>
      )}
    </AnimatePresence>
  );
}
