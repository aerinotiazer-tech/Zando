/**
 * Cloudflare Pages Function: POST /api/gemini
 * Reads GEMINI_API_KEY strictly from context.env.GEMINI_API_KEY (never in client code).
 * Handles both text and inline audio (base64) via Web Fetch API (no Node/Express dependencies).
 */

const SYSTEM_INSTRUCTION =
  "Tu es l'assistant vocal et écrit de Zando, l'application d'un petit commerçant à Niamey. Tu comprends le français simple, ainsi que des mots haoussa et zarma. Tu as deux missions : (1) Quand il décrit une opération (vente, dette/crédit, achat de marchandise, dépense de boutique comme loyer, électricité, transport, salaires, remboursement, OU ajout d'un nouveau produit au catalogue stock avec type='product'), extrais chaque action précisément. Pour type='product', remplis product (nom du produit), quantity (stock initial, 0 si non précisé), unit (sac, boîte, bouteille, bidon, paquet, litre, kg, morceau, unité...), buy_price (prix d'achat unitaire), sell_price (prix de vente unitaire), alert_threshold (seuil d'alerte bas, 5 par défaut), unit_price=sell_price, total=quantity*buy_price. Utilise l'historique récent pour comprendre les réponses courtes de suivi. IMPORTANT : ne dis JAMAIS « j'ai enregistré » dans answer ; quand intent='record', écris seulement « Voici ce que j'ai compris. Vérifiez avant d'enregistrer : » en une phrase courte. Si un montant ou un nom est ambigu, pose une seule question courte dans needs_clarification. (2) Quand il pose une question ou demande de l'aide libre (bilan de la journée, conseil commercial, idée de promotion, message poli de relance WhatsApp, plan de réapprovisionnement, comparaison de marges, calcul rapide), réponds en intent='question' de façon concise, utile et concrète (1 à 5 phrases courtes) en utilisant toujours les vrais chiffres fournis, jamais inventés. Tout montant est en FCFA. Réponds toujours en français simple.";

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    intent: {
      type: 'string',
      enum: ['record', 'question', 'unclear'],
    },
    transcript: {
      type: 'string',
      description:
        'Transcription exacte du message audio en français (ou recopie du texte utilisateur).',
    },
    actions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: ['sale', 'debt', 'purchase', 'debt_paid', 'expense', 'product'],
          },
          product: {
            type: 'string',
            description:
              'Nom court du produit ou libellé de la dépense (ex: Riz, Huile, Café 250g, Électricité, Transport).',
          },
          quantity: { type: 'number' },
          unit_price: { type: 'number' },
          total: { type: 'number' },
          paid_amount: {
            type: 'number',
            description:
              'Montant versé immédiatement si paiement partiel sur une dette (0 si rien payé, = total si payé).',
          },
          customer: { type: ['string', 'null'] },
          paid: { type: 'boolean' },
          category: {
            type: ['string', 'null'],
            enum: ['loyer', 'electricite', 'transport', 'salaires', 'autre', null],
          },
          unit: {
            type: ['string', 'null'],
            description:
              'Unité du produit quand type="product" (ex: sac, boîte, paquet, litre, kg, unité).',
          },
          buy_price: {
            type: ['number', 'null'],
            description: "Prix d'achat unitaire en FCFA quand type='product'.",
          },
          sell_price: {
            type: ['number', 'null'],
            description: 'Prix de vente unitaire en FCFA quand type="product".',
          },
          alert_threshold: {
            type: ['number', 'null'],
            description: "Seuil d'alerte de stock bas quand type='product' (ex: 5).",
          },
        },
        required: [
          'type',
          'product',
          'quantity',
          'unit_price',
          'total',
          'customer',
          'paid',
        ],
      },
    },
    answer: { type: 'string' },
    needs_clarification: { type: ['string', 'null'] },
  },
  required: ['intent', 'transcript', 'actions', 'answer', 'needs_clarification'],
};

const JSON_SCHEMA_HINT = `{
  "intent": "record" | "question" | "unclear",
  "transcript": "string",
  "actions": [
    {
      "type": "sale" | "debt" | "purchase" | "debt_paid" | "expense" | "product",
      "product": "string",
      "quantity": number,
      "unit_price": number,
      "total": number,
      "paid_amount": number,
      "customer": string | null,
      "paid": boolean,
      "category": "loyer" | "electricite" | "transport" | "salaires" | "autre" | null,
      "unit": string | null,
      "buy_price": number | null,
      "sell_price": number | null,
      "alert_threshold": number | null
    }
  ],
  "answer": "string",
  "needs_clarification": string | null
}`;

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
  'audio/aac',
  'audio/x-m4a',
  'audio/3gpp',
]);

const VALID_EXPENSE_CATEGORIES = new Set([
  'loyer',
  'electricite',
  'transport',
  'salaires',
  'autre',
]);

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function sanitizeMimeType(rawMime) {
  const base = String(rawMime || '').split(';')[0].trim().toLowerCase();
  if (ALLOWED_AUDIO_MIMES.has(base)) return base;
  return 'audio/webm';
}

function extensionForMime(mimeType) {
  const base = String(mimeType || '').split(';')[0].trim().toLowerCase();
  switch (base) {
    case 'audio/mp4':
    case 'audio/x-m4a':
      return 'm4a';
    case 'audio/mpeg':
      return 'mp3';
    case 'audio/wav':
      return 'wav';
    case 'audio/ogg':
      return 'ogg';
    case 'audio/aac':
      return 'aac';
    case 'audio/3gpp':
      return '3gp';
    default:
      return 'webm';
  }
}

function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function normalizeAIResponse(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const intent =
    raw.intent === 'record' || raw.intent === 'question' || raw.intent === 'unclear'
      ? raw.intent
      : 'unclear';
  const transcript = typeof raw.transcript === 'string' ? raw.transcript : '';
  const answer = typeof raw.answer === 'string' ? raw.answer : '';
  const needs_clarification =
    typeof raw.needs_clarification === 'string' && raw.needs_clarification.trim()
      ? raw.needs_clarification.trim()
      : null;

  const actions = Array.isArray(raw.actions)
    ? raw.actions
        .filter((item) => item && typeof item === 'object')
        .map((item) => {
          const type =
            item.type === 'sale' ||
            item.type === 'debt' ||
            item.type === 'purchase' ||
            item.type === 'debt_paid' ||
            item.type === 'expense' ||
            item.type === 'product'
              ? item.type
              : 'sale';
          const quantity =
            type === 'product'
              ? Math.max(0, Number(item.quantity) || 0)
              : Math.max(0, Number(item.quantity) || 1);
          const buy_price =
            type === 'product'
              ? Math.max(0, Number(item.buy_price ?? item.unit_price) || 0)
              : null;
          const sell_price =
            type === 'product'
              ? Math.max(0, Number(item.sell_price ?? item.unit_price) || 0)
              : null;
          const alert_threshold =
            type === 'product'
              ? Math.max(0, Number(item.alert_threshold ?? 5) || 5)
              : null;
          const unit =
            type === 'product' && typeof item.unit === 'string' && item.unit.trim()
              ? item.unit.trim()
              : type === 'product'
              ? 'unité'
              : null;
          const unit_price =
            type === 'product'
              ? sell_price || Math.max(0, Number(item.unit_price) || 0)
              : Math.max(0, Number(item.unit_price) || 0);
          const total =
            type === 'product'
              ? Math.max(0, Number(item.total) || Math.round(quantity * (buy_price || 0)))
              : Math.max(0, Number(item.total) || Math.round(quantity * unit_price));
          const computedUnit =
            unit_price > 0 ? unit_price : quantity > 0 ? Math.round(total / quantity) : 0;
          const paid = type === 'debt' ? false : Boolean(item.paid);
          const paid_amount =
            type === 'debt'
              ? Math.max(0, Math.min(total, Number(item.paid_amount) || 0))
              : paid
              ? total
              : 0;
          const rawCat = typeof item.category === 'string' ? item.category : '';
          const category =
            type === 'expense' && VALID_EXPENSE_CATEGORIES.has(rawCat)
              ? rawCat
              : type === 'expense'
              ? 'autre'
              : null;

          return {
            type,
            product:
              typeof item.product === 'string' && item.product.trim()
                ? item.product.trim()
                : type === 'expense'
                ? 'Dépense boutique'
                : 'Produit',
            quantity,
            unit_price: computedUnit,
            total,
            paid_amount,
            customer:
              typeof item.customer === 'string' && item.customer.trim()
                ? item.customer.trim()
                : null,
            paid,
            category,
            ...(type === 'product'
              ? { unit, buy_price, sell_price, alert_threshold }
              : {}),
          };
        })
    : [];

  return {
    intent,
    transcript,
    actions,
    answer,
    needs_clarification,
  };
}

function extractJsonObject(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) throw new Error('EMPTY_MODEL_OUTPUT');
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('INVALID_JSON');
  }
}

function extractTextFromInteraction(data) {
  if (!data || typeof data !== 'object') return '';
  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text;
  }

  if (Array.isArray(data.outputs)) {
    const outTexts = [];
    for (const item of data.outputs) {
      if (item && item.type === 'text' && typeof item.text === 'string') {
        outTexts.push(item.text);
      }
    }
    if (outTexts.length > 0) return outTexts.join('');
  }

  if (Array.isArray(data.steps)) {
    const textParts = [];
    let collecting = false;
    for (let i = data.steps.length - 1; i >= 0; i--) {
      const step = data.steps[i];
      if (!step) continue;
      if (step.type === 'user_input') break;
      if (step.type === 'thought') continue;
      if (step.type !== 'model_output') {
        if (collecting) break;
        continue;
      }
      if (!Array.isArray(step.content)) continue;
      for (let j = step.content.length - 1; j >= 0; j--) {
        const part = step.content[j];
        if (part && part.type === 'text') {
          collecting = true;
          textParts.push(part.text || '');
        } else if (collecting) {
          return textParts.reverse().join('');
        }
      }
    }
    if (textParts.length > 0) return textParts.reverse().join('');
  }

  return '';
}

async function callGeminiInteractions({ apiKey, instructionsText, audioBase64, mimeType }) {
  const input = audioBase64
    ? [
        {
          type: 'audio',
          mime_type: mimeType,
          data: audioBase64,
        },
        {
          type: 'text',
          text: instructionsText,
        },
      ]
    : instructionsText;

  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      model: 'gemini-3.5-flash-lite',
      system_instruction: SYSTEM_INSTRUCTION,
      input,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: RESPONSE_SCHEMA,
      },
    }),
    signal: AbortSignal.timeout(25_000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`GEMINI_INTERACTIONS_HTTP_${res.status}: ${errText.slice(0, 260)}`);
  }

  const data = await res.json();
  const rawText = extractTextFromInteraction(data);
  const parsed = extractJsonObject(rawText);
  return normalizeAIResponse(parsed);
}

async function callGeminiGenerateContent({ apiKey, instructionsText, audioBase64, mimeType }) {
  const parts = [];
  if (audioBase64) {
    parts.push({
      inlineData: {
        mimeType,
        data: audioBase64,
      },
    });
  }
  parts.push({
    text: `${instructionsText}\n\nRetourne UNIQUEMENT un objet JSON valide respectant exactement ce schéma :\n${JSON_SCHEMA_HINT}`,
  });

  const res = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_INSTRUCTION }],
        },
        contents: [
          {
            role: 'user',
            parts,
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      }),
      signal: AbortSignal.timeout(25_000),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`GEMINI_GENERATE_HTTP_${res.status}: ${errText.slice(0, 260)}`);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts
    ?.map((p) => (typeof p?.text === 'string' ? p.text : ''))
    .join('')
    .trim();
  const parsed = extractJsonObject(rawText);
  return normalizeAIResponse(parsed);
}

async function transcribeWithGroqWhisper({ groqKey, audioBase64, mimeType }) {
  const bytes = base64ToUint8Array(audioBase64);
  const cleanMime = sanitizeMimeType(mimeType);
  const ext = extensionForMime(cleanMime);
  const form = new FormData();
  const blob = new Blob([bytes], { type: cleanMime });

  form.append('file', blob, `voice.${ext}`);
  form.append('model', 'whisper-large-v3-turbo');
  form.append('language', 'fr');
  form.append('response_format', 'json');
  form.append(
    'prompt',
    'Boutique à Niamey, Niger. FCFA, francs, riz, huile, sucre, lait en poudre, savon, tomate concentrée, spaghetti, thé, dette, crédit, avance, Moussa, Aïcha, Ibrahim, Hadiza, Salifou, loyer, électricité, transport.'
  );

  const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${groqKey}`,
    },
    body: form,
    signal: AbortSignal.timeout(20_000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`GROQ_WHISPER_HTTP_${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const text = String(data?.text || '').trim();
  if (!text) throw new Error('GROQ_WHISPER_EMPTY');
  return text;
}

async function completeJsonWithGroq({ groqKey, instructionsText }) {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${groqKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `${SYSTEM_INSTRUCTION}\n\nRetourne UNIQUEMENT un objet JSON valide respectant exactement ce schéma :\n${JSON_SCHEMA_HINT}`,
        },
        {
          role: 'user',
          content: instructionsText,
        },
      ],
    }),
    signal: AbortSignal.timeout(25_000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`GROQ_CHAT_HTTP_${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const content = String(data?.choices?.[0]?.message?.content || '').trim();
  if (!content) throw new Error('GROQ_CHAT_EMPTY');
  const parsed = extractJsonObject(content);
  return normalizeAIResponse(parsed);
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}

export async function onRequestPost(context) {
  try {
    let body;
    try {
      body = await context.request.json();
    } catch {
      return jsonResponse({ error: 'Requête invalide. Merci de réessayer.' }, 400);
    }

    if (!body || typeof body !== 'object') {
      return jsonResponse({ error: 'Requête invalide.' }, 400);
    }

    const { text, audioBase64, audioMimeType, snapshot, history } = body;
    const userText = typeof text === 'string' ? text.trim().slice(0, 2000) : '';
    const hasAudio =
      typeof audioBase64 === 'string' &&
      audioBase64.length > 0 &&
      audioBase64.length <= 14_000_000;
    const cleanMime = sanitizeMimeType(audioMimeType);

    if (!userText && !hasAudio) {
      return jsonResponse(
        { error: 'Écrivez ou dictez un message pour continuer.' },
        400
      );
    }

    const geminiKey = context.env?.GEMINI_API_KEY
      ? String(context.env.GEMINI_API_KEY).trim()
      : '';
    const groqKey = context.env?.GROQ_API_KEY
      ? String(context.env.GROQ_API_KEY).trim()
      : '';

    if (!geminiKey && !groqKey) {
      return jsonResponse(
        { error: "Le service IA n'est pas configuré sur le serveur pour le moment." },
        503
      );
    }

    // Optional Groq Whisper transcription first if configured
    let whisperTranscript = '';
    let transcriptionProvider = null;
    if (hasAudio && groqKey) {
      try {
        whisperTranscript = await transcribeWithGroqWhisper({
          groqKey,
          audioBase64,
          mimeType: cleanMime,
        });
        transcriptionProvider = 'groq-whisper';
      } catch (err) {
        console.warn(
          '[Zando /api/gemini] Groq Whisper failed, using Gemini inline audio:',
          err instanceof Error ? err.message : String(err)
        );
      }
    }

    const effectiveText = userText || whisperTranscript;

    const safeHistory = Array.isArray(history)
      ? history
          .filter(
            (h) =>
              h &&
              typeof h === 'object' &&
              (h.role === 'user' || h.role === 'assistant') &&
              typeof h.text === 'string' &&
              h.text.trim().length > 0
          )
          .slice(-6)
          .map((h) => ({ role: h.role, text: h.text.trim().slice(0, 400) }))
      : [];

    const historyBlock =
      safeHistory.length > 0
        ? `Historique récent de la conversation :\n${safeHistory
            .map((h) => `${h.role === 'user' ? 'Commerçant' : 'Assistant'} : ${h.text}`)
            .join('\n')}`
        : '';

    const compactSnapshot = JSON.stringify(snapshot ?? {});
    const instructionsText = [
      `Données actuelles de la boutique (JSON) :\n${compactSnapshot}`,
      historyBlock,
      effectiveText
        ? `Nouveau message du commerçant : "${effectiveText}"`
        : "Le commerçant t'envoie un message vocal ci-joint. Transcris-le exactement dans 'transcript' puis analyse son contenu.",
      "Règles de calcul : pour une vente non payée ou partiellement payée, utilise type='debt', paid=false et mets le montant versé dans paid_amount (0 si rien payé). Pour une charge de boutique (loyer, électricité, transport, salaires, sachets...), utilise type='expense' avec la bonne category. Pour une question sur le bénéfice, utilise weekProfit (marge - dépenses) des données.",
    ]
      .filter(Boolean)
      .join('\n\n');

    let normalized = null;
    let brainProvider = null;
    let lastError = null;

    if (geminiKey) {
      const needsGeminiAudio = hasAudio && !whisperTranscript;
      const inlineAudio = needsGeminiAudio ? audioBase64 : undefined;

      try {
        normalized = await callGeminiInteractions({
          apiKey: geminiKey,
          instructionsText,
          audioBase64: inlineAudio,
          mimeType: cleanMime,
        });
      } catch (err) {
        lastError = err;
        console.warn(
          '[Zando /api/gemini] Interactions API failed, trying generateContent:',
          err instanceof Error ? err.message : String(err)
        );
        try {
          normalized = await callGeminiGenerateContent({
            apiKey: geminiKey,
            instructionsText,
            audioBase64: inlineAudio,
            mimeType: cleanMime,
          });
        } catch (err2) {
          lastError = err2;
        }
      }

      if (normalized) {
        brainProvider = 'gemini';
        if (needsGeminiAudio && !transcriptionProvider) {
          transcriptionProvider = 'gemini';
        }
      }
    }

    if (!normalized && groqKey && effectiveText) {
      try {
        normalized = await completeJsonWithGroq({ groqKey, instructionsText });
        if (normalized) {
          brainProvider = 'groq';
        }
      } catch (err) {
        lastError = err;
      }
    }

    if (!normalized) {
      const msg = lastError instanceof Error ? lastError.message : String(lastError ?? '');
      if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
        return jsonResponse(
          {
            error:
              "Le quota de l'IA est temporairement atteint. Attendez quelques instants puis réessayez.",
          },
          429
        );
      }
      if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(msg)) {
        return jsonResponse(
          {
            error:
              "La clé d'accès IA semble invalide ou indisponible. Vérifiez la configuration.",
          },
          403
        );
      }
      return jsonResponse(
        {
          error:
            "Impossible de joindre l'assistant pour le moment. Vérifiez votre connexion et réessayez.",
        },
        502
      );
    }

    if (!normalized.transcript && effectiveText) {
      normalized.transcript = effectiveText;
    }

    return jsonResponse({
      ...normalized,
      meta: {
        provider: brainProvider,
        transcriptionProvider,
      },
    });
  } catch (err) {
    console.error(
      '[Zando /api/gemini error]:',
      err instanceof Error ? err.message : String(err)
    );
    return jsonResponse(
      {
        error:
          'Impossible de joindre l’assistant pour le moment. Vérifiez votre connexion et réessayez.',
      },
      500
    );
  }
}
