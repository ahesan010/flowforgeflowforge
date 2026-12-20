import {
  AIStepTelemetry,
  HFSettings,
  NodeType,
  Workflow,
  WorkflowEdge,
  WorkflowNode,
} from '../types';

export const HF_STORAGE_KEY = 'flowforge_hf_settings';
export const DEFAULT_HF_BASE_URL = 'https://router.huggingface.co/v1';

export interface HFModelOption {
  id: string;
  label: string;
  badge: string;
  description: string;
}

export const HF_MODEL_CATALOG: HFModelOption[] = [
  {
    id: 'deepseek-ai/DeepSeek-V4.1-Flash',
    label: 'DeepSeek V4.1 Flash',
    badge: 'Recommended',
    description: 'Fast frontier reasoning, coding, and structured JSON output.',
  },
  {
    id: 'deepseek-ai/DeepSeek-V4-Pro-0813',
    label: 'DeepSeek V4 Pro',
    badge: 'Frontier',
    description: 'Highest accuracy with 1M context for complex agent pipelines.',
  },
  {
    id: 'deepseek-ai/DeepSeek-R1',
    label: 'DeepSeek R1',
    badge: 'Reasoning',
    description: 'Deep chain-of-thought reasoning with <think> traces.',
  },
  {
    id: 'openai/gpt-oss-120b',
    label: 'GPT-OSS 120B',
    badge: 'Ultra-Fast',
    description: 'High-throughput 120B open-weight model for low-latency routing.',
  },
];

export const DEFAULT_HF_SETTINGS: HFSettings = {
  token: '',
  defaultModel: HF_MODEL_CATALOG[0].id,
  routingPolicy: 'default',
  baseUrl: DEFAULT_HF_BASE_URL,
};

export function loadHFSettings(): HFSettings {
  try {
    const raw = localStorage.getItem(HF_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_HF_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      token: typeof parsed.token === 'string' ? parsed.token : '',
      defaultModel: typeof parsed.defaultModel === 'string' && parsed.defaultModel.trim()
        ? parsed.defaultModel.trim()
        : DEFAULT_HF_SETTINGS.defaultModel,
      routingPolicy:
        parsed.routingPolicy === 'fastest' || parsed.routingPolicy === 'cheapest'
          ? parsed.routingPolicy
          : 'default',
      baseUrl:
        typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim()
          ? parsed.baseUrl.trim().replace(/\/+$/, '')
          : DEFAULT_HF_BASE_URL,
    };
  } catch {
    return { ...DEFAULT_HF_SETTINGS };
  }
}

export function saveHFSettings(settings: HFSettings): void {
  localStorage.setItem(
    HF_STORAGE_KEY,
    JSON.stringify({
      ...settings,
      baseUrl: (settings.baseUrl || DEFAULT_HF_BASE_URL).trim().replace(/\/+$/, ''),
    })
  );
}

export function resolveModelWithPolicy(modelId: string, policy: HFSettings['routingPolicy']): string {
  const clean = modelId.trim();
  if (!clean) return DEFAULT_HF_SETTINGS.defaultModel;
  // Preserve explicit provider/policy suffix if the user wrote one (e.g. model:groq or model:cheapest)
  if (clean.includes(':')) return clean;
  if (policy === 'fastest' || policy === 'cheapest') return `${clean}:${policy}`;
  return clean;
}

export interface HFChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface HFChatResult {
  content: string;
  reasoning?: string;
  model: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  latencyMs: number;
}

function splitThinkingTrace(raw: string): { content: string; reasoning?: string } {
  const match = raw.match(/<think>([\s\S]*?)<\/think>/i);
  if (!match) return { content: raw.trim() };
  const reasoning = match[1].trim();
  const content = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  return { content: content || raw.trim(), reasoning };
}

function parseJsonSafe(raw: string): any | null {
  const cleaned = raw.replace(/^```(?:json)?\s*|\s*```$/gi, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

export async function callHuggingFaceChat(
  messages: HFChatMessage[],
  options: {
    settings: HFSettings;
    model?: string;
    temperature?: number;
    maxTokens?: number;
  }
): Promise<HFChatResult> {
  const { settings, temperature = 0.25, maxTokens = 768 } = options;
  const token = settings.token.trim();
  if (!token) {
    throw new Error('Hugging Face token is not configured. Open HF AI Settings to add it.');
  }

  const resolvedModel = resolveModelWithPolicy(
    options.model || settings.defaultModel,
    settings.routingPolicy
  );
  const endpoint = `${(settings.baseUrl || DEFAULT_HF_BASE_URL).replace(/\/+$/, '')}/chat/completions`;
  const started = performance.now();

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 45000);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: resolvedModel,
        messages,
        temperature,
        max_tokens: maxTokens,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`HF Router HTTP ${res.status}: ${errText.slice(0, 220) || res.statusText}`);
    }

    const data = await res.json();
    const rawContent: string = data?.choices?.[0]?.message?.content ?? '';
    const apiReasoning: string | undefined = data?.choices?.[0]?.message?.reasoning_content;
    const { content, reasoning } = splitThinkingTrace(rawContent);

    if (!content) {
      throw new Error('Empty response received from Hugging Face model.');
    }

    return {
      content,
      reasoning: apiReasoning || reasoning,
      model: data?.model || resolvedModel,
      promptTokens: data?.usage?.prompt_tokens,
      completionTokens: data?.usage?.completion_tokens,
      totalTokens: data?.usage?.total_tokens,
      latencyMs: Math.round(performance.now() - started),
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function testHuggingFaceConnection(
  settings: HFSettings
): Promise<{ ok: boolean; message: string; latencyMs?: number; model?: string }> {
  try {
    const result = await callHuggingFaceChat(
      [
        { role: 'system', content: 'Reply with OK only.' },
        { role: 'user', content: 'Ping' },
      ],
      { settings, maxTokens: 16, temperature: 0 }
    );
    return {
      ok: true,
      message: `Connected to ${result.model} in ${result.latencyMs}ms.`,
      latencyMs: result.latencyMs,
      model: result.model,
    };
  } catch (err: any) {
    return {
      ok: false,
      message: err?.message || 'Failed to connect to Hugging Face Router API.',
    };
  }
}

export interface AINodeExecutionResult {
  output: Record<string, any>;
  contextMutations: Record<string, any>;
  aiMeta: AIStepTelemetry;
  logs: string[];
}

function buildDemoClassifierOutput(text: string, labels: string[]) {
  const lower = text.toLowerCase();
  const hasUrgent = /(urgent|down|outage|crash|failed|blocked|emergency|asap|refund|hack|error 500)/.test(lower);
  const hasBilling = /(bill|invoice|payment|refund|charge|upi|subscription|price)/.test(lower);
  const hasBug = /(bug|error|crash|broken|fail|exception|api|login|500|404)/.test(lower);
  const hasSales = /(demo|enterprise|pricing|quote|seats|plan|upgrade|team)/.test(lower);

  let chosen = labels[0] || 'general';
  if (hasBilling && labels.some((l) => l.toLowerCase().includes('billing'))) {
    chosen = labels.find((l) => l.toLowerCase().includes('billing'))!;
  } else if (hasBug && labels.some((l) => /tech|bug|support|urgent/.test(l.toLowerCase()))) {
    chosen = labels.find((l) => /urgent|bug|tech|support/.test(l.toLowerCase()))!;
  } else if (hasSales && labels.some((l) => l.toLowerCase().includes('sales'))) {
    chosen = labels.find((l) => l.toLowerCase().includes('sales'))!;
  } else if (hasUrgent && labels.some((l) => l.toLowerCase().includes('urgent'))) {
    chosen = labels.find((l) => l.toLowerCase().includes('urgent'))!;
  }

  return {
    label: chosen,
    confidence: hasUrgent || hasBilling || hasBug || hasSales ? 0.91 : 0.74,
    priority: hasUrgent ? 'high' : hasBilling || hasBug ? 'medium' : 'low',
    sentiment: hasUrgent || hasBug ? 'frustrated' : 'neutral',
    reasoning: 'Demo classifier heuristic matched intent keywords (add HF_TOKEN for live Hugging Face inference).',
  };
}

function buildDemoExtractorOutput(text: string, fields: string[]) {
  const emailMatch = text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/);
  const amountMatch = text.match(/(?:₹|rs\.?|\$|usd|inr)?\s?(\d[\d,]*(?:\.\d{1,2})?)/i);
  const out: Record<string, any> = {};
  for (const field of fields) {
    const f = field.trim();
    if (!f) continue;
    if (/email/i.test(f)) out[f] = emailMatch?.[0] || 'not_found';
    else if (/amount|price|budget|total/i.test(f)) out[f] = amountMatch?.[1] || '0';
    else if (/priority|urgency/i.test(f)) out[f] = /(urgent|asap|critical|down)/i.test(text) ? 'high' : 'normal';
    else if (/summary/i.test(f)) out[f] = text.slice(0, 120).trim();
    else out[f] = `extracted_${f}`;
  }
  return out;
}

export async function runAIWorkflowNode(params: {
  nodeType: Extract<NodeType, 'hf_llm' | 'hf_classifier' | 'hf_extractor'>;
  config: Record<string, any>;
  resolvedPrompt: string;
  resolvedSystemPrompt: string;
  settings: HFSettings;
}): Promise<AINodeExecutionResult> {
  const { nodeType, config, resolvedPrompt, resolvedSystemPrompt, settings } = params;
  const requestedModel = (config.model && String(config.model).trim()) || settings.defaultModel;
  const temperature = typeof config.temperature === 'number' ? config.temperature : 0.25;
  const maxTokens = typeof config.maxTokens === 'number' ? config.maxTokens : 768;
  const policyLabel = resolveModelWithPolicy(requestedModel, settings.routingPolicy);
  const hasToken = Boolean(settings.token.trim());

  const logs: string[] = [];

  if (!hasToken) {
    await new Promise((r) => setTimeout(r, 380));
    logs.push(`[DEMO MODE] No HF_TOKEN configured — returning simulated ${policyLabel} response.`);
    logs.push('Add your Hugging Face token in TopBar → HF AI Settings for live inference.');

    if (nodeType === 'hf_classifier') {
      const labels = String(config.labels || 'urgent_bug, billing, sales, general')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const demo = buildDemoClassifierOutput(resolvedPrompt, labels);
      return {
        output: { ...demo, mode: 'demo', model: policyLabel },
        contextMutations: {
          aiLabel: demo.label,
          aiPriority: demo.priority,
          aiConfidence: demo.confidence,
        },
        aiMeta: {
          model: policyLabel,
          mode: 'demo',
          providerPolicy: settings.routingPolicy,
          reasoning: demo.reasoning,
        },
        logs,
      };
    }

    if (nodeType === 'hf_extractor') {
      const fields = String(config.fields || 'email, amount, priority, summary')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const extracted = buildDemoExtractorOutput(resolvedPrompt, fields);
      return {
        output: { extracted, mode: 'demo', model: policyLabel },
        contextMutations: {
          aiExtracted: JSON.stringify(extracted),
          ...extracted,
        },
        aiMeta: {
          model: policyLabel,
          mode: 'demo',
          providerPolicy: settings.routingPolicy,
        },
        logs,
      };
    }

    const demoAnswer =
      `[Demo Output — ${requestedModel}]\n\n` +
      `Direct response prepared for: "${resolvedPrompt.slice(0, 140)}"\n\n` +
      `• Recommended Action: Acknowledge immediately, summarize the issue, and attach an ETA.\n` +
      `• Next Step: Connect your Hugging Face token in HF AI Settings to switch this node to live inference.`;
    return {
      output: { answer: demoAnswer, mode: 'demo', model: policyLabel },
      contextMutations: { aiAnswer: demoAnswer },
      aiMeta: {
        model: policyLabel,
        mode: 'demo',
        providerPolicy: settings.routingPolicy,
        reasoning: 'Demo synthesis — live reasoning trace appears automatically with DeepSeek R1/V4 when HF_TOKEN is set.',
      },
      logs,
    };
  }

  // LIVE Hugging Face Inference Providers call
  logs.push(`Calling Hugging Face Router (${settings.baseUrl}) with model ${policyLabel}...`);

  if (nodeType === 'hf_classifier') {
    const labels = String(config.labels || 'urgent_bug, billing, sales, general')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const result = await callHuggingFaceChat(
      [
        {
          role: 'system',
          content:
            `You are a high-precision text classifier. Classify the input into ONE label from: [${labels.join(', ')}]. ` +
            `Return ONLY valid JSON: {"label": string, "confidence": number (0..1), "priority": "high"|"medium"|"low", "sentiment": string, "reasoning": string}.`,
        },
        { role: 'user', content: resolvedPrompt },
      ],
      { settings, model: requestedModel, temperature: 0.1, maxTokens: 320 }
    );

    const parsed = parseJsonSafe(result.content) || {};
    const label = String(parsed.label || labels[0] || 'general');
    const priority = String(parsed.priority || 'medium').toLowerCase();
    const confidence = Number.isFinite(Number(parsed.confidence)) ? Number(parsed.confidence) : 0.85;

    logs.push(`Live HF classification complete: label="${label}", priority="${priority}" (${result.latencyMs}ms).`);
    return {
      output: {
        label,
        confidence,
        priority,
        sentiment: parsed.sentiment || 'neutral',
        reasoning: parsed.reasoning || result.reasoning || '',
        rawOutput: result.content,
        mode: 'live',
        model: result.model,
      },
      contextMutations: {
        aiLabel: label,
        aiPriority: priority,
        aiConfidence: confidence,
      },
      aiMeta: {
        model: result.model,
        mode: 'live',
        providerPolicy: settings.routingPolicy,
        promptTokens: result.promptTokens,
        completionTokens: result.completionTokens,
        totalTokens: result.totalTokens,
        reasoning: result.reasoning || parsed.reasoning,
      },
      logs,
    };
  }

  if (nodeType === 'hf_extractor') {
    const fields = String(config.fields || 'email, amount, priority, summary')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const result = await callHuggingFaceChat(
      [
        {
          role: 'system',
          content:
            `You are a structured JSON extraction engine. Extract ONLY these keys from the text: [${fields.join(', ')}]. ` +
            `Respond with a single valid JSON object and nothing else.`,
        },
        { role: 'user', content: resolvedPrompt },
      ],
      { settings, model: requestedModel, temperature: 0.1, maxTokens }
    );

    const extracted = parseJsonSafe(result.content) || { raw: result.content };
    logs.push(`Live HF extraction complete: ${Object.keys(extracted).length} fields extracted (${result.latencyMs}ms).`);
    return {
      output: {
        extracted,
        rawOutput: result.content,
        mode: 'live',
        model: result.model,
      },
      contextMutations: {
        aiExtracted: JSON.stringify(extracted),
        ...extracted,
      },
      aiMeta: {
        model: result.model,
        mode: 'live',
        providerPolicy: settings.routingPolicy,
        promptTokens: result.promptTokens,
        completionTokens: result.completionTokens,
        totalTokens: result.totalTokens,
        reasoning: result.reasoning,
      },
      logs,
    };
  }

  // Default: hf_llm (Direct answer / reasoning / drafting)
  const result = await callHuggingFaceChat(
    [
      {
        role: 'system',
        content:
          resolvedSystemPrompt ||
          'You are an expert AI workflow engine agent. Give direct, concise, accurate answers with zero filler.',
      },
      { role: 'user', content: resolvedPrompt },
    ],
    { settings, model: requestedModel, temperature, maxTokens }
  );

  logs.push(`Live HF generation complete via ${result.model} (${result.latencyMs}ms).`);
  return {
    output: {
      answer: result.content,
      mode: 'live',
      model: result.model,
      tokensUsed: result.totalTokens,
    },
    contextMutations: {
      aiAnswer: result.content,
    },
    aiMeta: {
      model: result.model,
      mode: 'live',
      providerPolicy: settings.routingPolicy,
      promptTokens: result.promptTokens,
      completionTokens: result.completionTokens,
      totalTokens: result.totalTokens,
      reasoning: result.reasoning,
    },
    logs,
  };
}

const VALID_NODE_TYPES: NodeType[] = [
  'webhook_trigger',
  'schedule_trigger',
  'user_event_trigger',
  'hf_llm',
  'hf_classifier',
  'hf_extractor',
  'condition_filter',
  'code_transform',
  'delay_timer',
  'branch_switch',
  'http_request',
  'send_email',
  'slack_notify',
  'db_upsert',
  'generate_pdf',
];

function buildFallbackCopilotWorkflow(prompt: string, model: string): Workflow {
  const lower = prompt.toLowerCase();
  const wantsSupport = /(support|ticket|customer|reply|complaint|refund|chat)/.test(lower);
  const wantsExtract = /(extract|invoice|document|pdf|resume|contract|email|parse|summari)/.test(lower);

  const now = new Date().toISOString();
  const idBase = Date.now().toString().slice(-5);

  if (wantsExtract) {
    return {
      id: `wf-ai-${idBase}`,
      name: 'AI Document Extraction & Summary Pipeline',
      description: `Generated by FlowForge Copilot for: "${prompt.slice(0, 120)}"`,
      active: true,
      version: 1,
      createdAt: now,
      updatedAt: now,
      nodes: [
        {
          id: 't1',
          type: 'webhook_trigger',
          label: 'Document Ingest Webhook',
          position: { x: 80, y: 180 },
          config: {
            path: '/api/v1/documents/ingest',
            httpMethod: 'POST',
            samplePayload: JSON.stringify(
              {
                source: 'email_attachment',
                documentText:
                  'Invoice #INV-9021 from Acme Cloud Systems (billing@acmecloud.io) for ₹48,500 due urgently by 25 Dec 2026.',
              },
              null,
              2
            ),
          },
          status: 'idle',
        },
        {
          id: 'ai1',
          type: 'hf_extractor',
          label: 'HF Structured Extractor',
          position: { x: 400, y: 180 },
          config: {
            model,
            fields: 'vendor, email, amount, priority, summary',
            prompt: '{{trigger.documentText}}',
            maxTokens: 512,
          },
          status: 'idle',
        },
        {
          id: 'ai2',
          type: 'hf_llm',
          label: 'HF Executive Summary',
          position: { x: 720, y: 180 },
          config: {
            model,
            systemPrompt: 'Summarize extracted document data in 3 concise bullet points for operations.',
            prompt: 'Extracted JSON: {{trigger.aiExtracted}}',
            temperature: 0.2,
            maxTokens: 512,
          },
          status: 'idle',
        },
        {
          id: 'a1',
          type: 'db_upsert',
          label: 'Save to Postgres Ledger',
          position: { x: 1040, y: 100 },
          config: { table: 'ai_documents', conflictTarget: 'document_id' },
          status: 'idle',
        },
        {
          id: 'a2',
          type: 'slack_notify',
          label: 'Slack #ops-ai Summary',
          position: { x: 1040, y: 260 },
          config: {
            channel: '#ops-ai',
            message: '📄 *AI Doc Processed*: {{trigger.aiAnswer}}',
          },
          status: 'idle',
        },
      ],
      edges: [
        { id: 'e1', source: 't1', target: 'ai1', animated: true },
        { id: 'e2', source: 'ai1', target: 'ai2', animated: true },
        { id: 'e3', source: 'ai2', target: 'a1', animated: true },
        { id: 'e4', source: 'ai2', target: 'a2', animated: true },
      ],
    };
  }

  return {
    id: `wf-ai-${idBase}`,
    name: wantsSupport ? 'AI Support Triage & Auto-Reply Agent' : 'Custom Hugging Face AI Pipeline',
    description: `Generated by FlowForge Copilot for: "${prompt.slice(0, 120)}"`,
    active: true,
    version: 1,
    createdAt: now,
    updatedAt: now,
    nodes: [
      {
        id: 't1',
        type: 'webhook_trigger',
        label: wantsSupport ? 'Support Ticket Webhook' : 'Event Webhook Trigger',
        position: { x: 80, y: 180 },
        config: {
          path: wantsSupport ? '/api/v1/support/ticket' : '/api/v1/ai/event',
          httpMethod: 'POST',
          samplePayload: JSON.stringify(
            {
              customerName: 'Ananya Verma',
              customerEmail: 'ananya@startup.in',
              message: wantsSupport
                ? 'Urgent: our production API returned error 500 after upgrading billing plan!'
                : prompt,
            },
            null,
            2
          ),
        },
        status: 'idle',
      },
      {
        id: 'ai1',
        type: 'hf_classifier',
        label: 'HF Intent & Priority Router',
        position: { x: 400, y: 180 },
        config: {
          model,
          labels: 'urgent_bug, billing, sales, general',
          prompt: '{{trigger.message}}',
        },
        status: 'idle',
      },
      {
        id: 'ai2',
        type: 'hf_llm',
        label: 'HF Direct Answer Agent',
        position: { x: 720, y: 180 },
        config: {
          model,
          systemPrompt: 'Give a direct, empathetic, actionable answer in concise English.',
          prompt: 'Category: {{trigger.aiLabel}} ({{trigger.aiPriority}})\nMessage: {{trigger.message}}',
          temperature: 0.3,
          maxTokens: 768,
        },
        status: 'idle',
      },
      {
        id: 'a1',
        type: 'slack_notify',
        label: 'Slack #ai-alerts',
        position: { x: 1040, y: 100 },
        config: {
          channel: '#ai-alerts',
          message: '🤖 *[{{trigger.aiLabel}} | {{trigger.aiPriority}}]* {{trigger.aiAnswer}}',
        },
        status: 'idle',
      },
      {
        id: 'a2',
        type: 'send_email',
        label: 'Send AI Reply Email',
        position: { x: 1040, y: 260 },
        config: {
          to: '{{trigger.customerEmail}}',
          subject: 'Re: Your {{trigger.aiLabel}} request',
        },
        status: 'idle',
      },
    ],
    edges: [
      { id: 'e1', source: 't1', target: 'ai1', animated: true },
      { id: 'e2', source: 'ai1', target: 'ai2', animated: true },
      { id: 'e3', source: 'ai2', target: 'a1', animated: true },
      { id: 'e4', source: 'ai2', target: 'a2', animated: true },
    ],
  };
}

export async function generateWorkflowWithAI(
  prompt: string,
  settings: HFSettings
): Promise<{ workflow: Workflow; mode: 'live' | 'demo'; model: string }> {
  const model = settings.defaultModel || DEFAULT_HF_SETTINGS.defaultModel;
  if (!settings.token.trim()) {
    await new Promise((r) => setTimeout(r, 450));
    return {
      workflow: buildFallbackCopilotWorkflow(prompt, model),
      mode: 'demo',
      model,
    };
  }

  const systemPrompt =
    'You are the FlowForge AI Workflow Architect. Convert the user request into a valid DAG workflow JSON object. ' +
    `Allowed node "type" values ONLY: ${VALID_NODE_TYPES.join(', ')}. ` +
    'Return ONLY valid JSON with keys: ' +
    '{"name": string, "description": string, "nodes": [{"id": string, "type": NodeType, "label": string, "position": {"x": number, "y": number}, "config": object}], "edges": [{"id": string, "source": string, "target": string, "conditionLabel"?: string}]}. ' +
    'Space nodes horizontally by ~320px (starting x=80, y=180) and branch vertically by ~160px. Include at least one Hugging Face AI node (hf_llm, hf_classifier, or hf_extractor).';

  const result = await callHuggingFaceChat(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: prompt },
    ],
    { settings, model, temperature: 0.2, maxTokens: 1400 }
  );

  const parsed = parseJsonSafe(result.content);
  if (!parsed || !Array.isArray(parsed.nodes) || parsed.nodes.length === 0) {
    throw new Error('AI returned an invalid workflow schema. Try rephrasing your prompt.');
  }

  const safeNodes: WorkflowNode[] = parsed.nodes
    .filter((n: any) => n && VALID_NODE_TYPES.includes(n.type))
    .map((n: any, idx: number) => ({
      id: String(n.id || `n-${idx + 1}`),
      type: n.type as NodeType,
      label: String(n.label || n.type),
      position: {
        x: Number(n.position?.x) || 80 + (idx % 4) * 320,
        y: Number(n.position?.y) || 180 + Math.floor(idx / 4) * 180,
      },
      config: typeof n.config === 'object' && n.config !== null ? n.config : {},
      status: 'idle',
    }));

  if (safeNodes.length === 0) {
    throw new Error('AI workflow did not contain supported node types.');
  }

  const validIds = new Set(safeNodes.map((n) => n.id));
  const safeEdges: WorkflowEdge[] = (Array.isArray(parsed.edges) ? parsed.edges : [])
    .filter((e: any) => e && validIds.has(String(e.source)) && validIds.has(String(e.target)))
    .map((e: any, idx: number) => ({
      id: String(e.id || `e-${idx + 1}`),
      source: String(e.source),
      target: String(e.target),
      conditionLabel: e.conditionLabel ? String(e.conditionLabel) : undefined,
      animated: true,
    }));

  const now = new Date().toISOString();
  return {
    workflow: {
      id: `wf-ai-${Date.now().toString().slice(-6)}`,
      name: String(parsed.name || 'AI Generated Workflow'),
      description: String(parsed.description || prompt),
      active: true,
      version: 1,
      nodes: safeNodes,
      edges: safeEdges,
      createdAt: now,
      updatedAt: now,
    },
    mode: 'live',
    model: result.model,
  };
}
