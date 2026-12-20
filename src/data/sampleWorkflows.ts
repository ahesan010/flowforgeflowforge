import { Workflow } from '../types';

export const SAMPLE_WORKFLOWS: Workflow[] = [
  {
    id: 'wf-hf-support-agent',
    name: 'AI Support Triage & Auto-Reply Agent (HF)',
    description:
      'Flagship Hugging Face pipeline: classifies incoming tickets with DeepSeek V4.1 Flash, filters priority, generates a direct answer, and alerts Slack + Email.',
    active: true,
    version: 2,
    createdAt: '2026-12-20T09:00:00Z',
    updatedAt: '2026-12-20T09:00:00Z',
    webhookSecret: 'whsec_hf_ai_agent_01',
    nodes: [
      {
        id: 'sup-1',
        type: 'webhook_trigger',
        label: 'Support Ticket Webhook',
        position: { x: 80, y: 180 },
        config: {
          path: '/api/v1/support/tickets',
          httpMethod: 'POST',
          samplePayload: JSON.stringify(
            {
              ticketId: 'TKT-8842',
              customer: {
                name: 'Ananya Verma',
                email: 'ananya.verma@acmecorp.in',
                tier: 'enterprise',
              },
              message:
                'Urgent: Production API checkout endpoint is returning error 500 after our billing upgrade. Need immediate fix!',
            },
            null,
            2
          ),
        },
        status: 'idle',
      },
      {
        id: 'sup-2',
        type: 'hf_classifier',
        label: 'HF Intent & Priority Router',
        position: { x: 400, y: 180 },
        config: {
          model: 'deepseek-ai/DeepSeek-V4.1-Flash',
          labels: 'urgent_bug, billing, sales, general',
          prompt: '{{trigger.message}}',
        },
        status: 'idle',
      },
      {
        id: 'sup-3',
        type: 'hf_llm',
        label: 'HF Direct Answer Agent',
        position: { x: 720, y: 180 },
        config: {
          model: 'deepseek-ai/DeepSeek-V4.1-Flash',
          systemPrompt:
            'You are a senior support engineer. Give a direct, reassuring, technical reply with immediate troubleshooting steps. Under 120 words.',
          prompt:
            'Customer: {{trigger.customer.name}} ({{trigger.customer.tier}})\nClassified Intent: {{trigger.aiLabel}} | Priority: {{trigger.aiPriority}}\nTicket: {{trigger.message}}',
          temperature: 0.2,
          maxTokens: 512,
        },
        status: 'idle',
      },
      {
        id: 'sup-4',
        type: 'slack_notify',
        label: 'Slack #ai-escalations',
        position: { x: 1040, y: 95 },
        config: {
          channel: '#ai-escalations',
          message:
            '🤖 *[{{trigger.aiLabel}} | {{trigger.aiPriority}}]* Ticket {{trigger.ticketId}} drafted:\n{{trigger.aiAnswer}}',
        },
        status: 'idle',
      },
      {
        id: 'sup-5',
        type: 'send_email',
        label: 'Dispatch AI Reply Email',
        position: { x: 1040, y: 265 },
        config: {
          to: '{{trigger.customer.email}}',
          subject: 'Re: [{{trigger.ticketId}}] {{trigger.aiLabel}} — Immediate Update',
        },
        status: 'idle',
      },
    ],
    edges: [
      { id: 'es1-2', source: 'sup-1', target: 'sup-2', animated: true },
      { id: 'es2-3', source: 'sup-2', target: 'sup-3', conditionLabel: 'AI Enriched', animated: true },
      { id: 'es3-4', source: 'sup-3', target: 'sup-4', conditionLabel: 'Alert Ops', animated: true },
      { id: 'es3-5', source: 'sup-3', target: 'sup-5', conditionLabel: 'Auto-Reply', animated: true },
    ],
  },
  {
    id: 'wf-hf-doc-intelligence',
    name: 'AI Document Intelligence & Extractor (HF)',
    description:
      'Extracts structured JSON fields from unstructured invoices/emails with Hugging Face, generates an executive summary, and syncs to Postgres.',
    active: true,
    version: 1,
    createdAt: '2026-12-20T09:05:00Z',
    updatedAt: '2026-12-20T09:05:00Z',
    nodes: [
      {
        id: 'doc-1',
        type: 'webhook_trigger',
        label: 'Document Ingest Webhook',
        position: { x: 80, y: 180 },
        config: {
          path: '/api/v1/documents/ingest',
          httpMethod: 'POST',
          samplePayload: JSON.stringify(
            {
              documentId: 'INV-2026-441',
              documentText:
                'Invoice #INV-2026-441 from Zenith Cloud Pvt Ltd (accounts@zenithcloud.io) for ₹64,900. Urgent settlement requested before 28 Dec 2026 for GPU cluster renewal.',
            },
            null,
            2
          ),
        },
        status: 'idle',
      },
      {
        id: 'doc-2',
        type: 'hf_extractor',
        label: 'HF JSON Field Extractor',
        position: { x: 400, y: 180 },
        config: {
          model: 'deepseek-ai/DeepSeek-V4.1-Flash',
          fields: 'vendor, email, amount, priority, summary',
          prompt: '{{trigger.documentText}}',
          maxTokens: 512,
        },
        status: 'idle',
      },
      {
        id: 'doc-3',
        type: 'hf_llm',
        label: 'HF Executive Summary',
        position: { x: 720, y: 180 },
        config: {
          model: 'deepseek-ai/DeepSeek-V4.1-Flash',
          systemPrompt: 'Write a crisp 2-bullet finance approval summary from the extracted JSON.',
          prompt: 'Extracted JSON: {{trigger.aiExtracted}}',
          temperature: 0.2,
          maxTokens: 320,
        },
        status: 'idle',
      },
      {
        id: 'doc-4',
        type: 'db_upsert',
        label: 'Upsert to Postgres Ledger',
        position: { x: 1040, y: 180 },
        config: {
          table: 'ai_document_ledger',
          conflictTarget: 'document_id',
        },
        status: 'idle',
      },
    ],
    edges: [
      { id: 'ed1-2', source: 'doc-1', target: 'doc-2', animated: true },
      { id: 'ed2-3', source: 'doc-2', target: 'doc-3', animated: true },
      { id: 'ed3-4', source: 'doc-3', target: 'doc-4', animated: true },
    ],
  },
  {
    id: 'wf-stripe-vip',
    name: 'High-Value Payment & Enterprise CRM Dispatcher',
    description: 'Catches incoming Stripe webhooks, evaluates transaction tier, enriches payload, alerts Slack, and fires CRM contacts API.',
    active: true,
    version: 3,
    createdAt: '2026-11-10T10:00:00Z',
    updatedAt: '2026-11-13T18:30:00Z',
    webhookSecret: 'whsec_live_9942a0b1',
    nodes: [
      {
        id: 'node-1',
        type: 'webhook_trigger',
        label: 'Stripe Webhook (payment.success)',
        position: { x: 100, y: 180 },
        config: {
          path: '/api/v1/stripe/events',
          httpMethod: 'POST',
          samplePayload: JSON.stringify(
            {
              event: 'payment.completed',
              amount: 25000,
              currency: 'INR',
              customer: {
                name: 'Vikramaditya Singhania',
                email: 'vikram.singh@corporation.com',
                company: 'Singhania Logistics Ltd',
                tier: 'enterprise',
              },
            },
            null,
            2
          ),
        },
        status: 'idle',
      },
      {
        id: 'node-2',
        type: 'code_transform',
        label: 'Payload Normalizer & VAT Calculator',
        position: { x: 420, y: 180 },
        config: {
          code: `// Normalize fields & compute taxes
return {
  fullName: input.customer?.name || 'Customer',
  company: input.customer?.company || 'Individual',
  formattedAmount: '₹' + (input.amount || 0).toLocaleString('en-IN'),
  gstAmount: '₹' + ((input.amount || 0) * 0.18).toLocaleString('en-IN'),
  isEnterpriseTier: (input.amount || 0) >= 15000,
  processedTimestamp: new Date().toISOString()
};`,
        },
        status: 'idle',
      },
      {
        id: 'node-3',
        type: 'condition_filter',
        label: 'Filter: High-Value Threshold',
        position: { x: 740, y: 180 },
        config: {
          field: 'amount',
          operator: 'greater_than',
          value: '10000',
        },
        status: 'idle',
      },
      {
        id: 'node-4',
        type: 'slack_notify',
        label: 'Slack #enterprise-deals Alert',
        position: { x: 1060, y: 100 },
        config: {
          channel: '#enterprise-deals',
          message: '🚀 *Mega Payment*: {{trigger.fullName}} ({{trigger.company}}) just cleared {{trigger.formattedAmount}}!',
        },
        status: 'idle',
      },
      {
        id: 'node-5',
        type: 'send_email',
        label: 'VIP Tax Invoice & Welcome Kit',
        position: { x: 1060, y: 260 },
        config: {
          to: '{{trigger.customer.email}}',
          subject: 'Official Confirmation: Your {{trigger.formattedAmount}} Payment Processed',
        },
        status: 'idle',
      },
    ],
    edges: [
      { id: 'e1-2', source: 'node-1', target: 'node-2', animated: true },
      { id: 'e2-3', source: 'node-2', target: 'node-3', animated: true },
      { id: 'e3-4', source: 'node-3', target: 'node-4', conditionLabel: 'Amount > 10K', animated: true },
      { id: 'e3-5', source: 'node-3', target: 'node-5', conditionLabel: 'Send VIP Receipt', animated: true },
    ],
  },
  {
    id: 'wf-lead-enrich',
    name: 'Inbound Lead Enrichment & CRM Sync',
    description: 'Captures web contact forms, scores prospective clients, and dispatches CRM webhook and onboarding email.',
    active: true,
    version: 1,
    createdAt: '2026-11-12T14:20:00Z',
    updatedAt: '2026-11-13T12:00:00Z',
    nodes: [
      {
        id: 'lead-1',
        type: 'webhook_trigger',
        label: 'Web Form Submissions',
        position: { x: 100, y: 180 },
        config: {
          path: '/api/v1/forms/lead-capture',
          samplePayload: JSON.stringify(
            {
              leadName: 'Rohan Mehta',
              leadEmail: 'rohan.mehta@fintech-ventures.io',
              teamSize: 45,
              budgetRange: '$5,000 - $15,000',
            },
            null,
            2
          ),
        },
        status: 'idle',
      },
      {
        id: 'lead-2',
        type: 'delay_timer',
        label: 'Clearbit Enrichment Delay',
        position: { x: 420, y: 180 },
        config: { durationSeconds: 2 },
        status: 'idle',
      },
      {
        id: 'lead-3',
        type: 'http_request',
        label: 'HubSpot / Salesforce Sync',
        position: { x: 740, y: 180 },
        config: {
          url: 'https://api.hubspot.com/crm/v3/objects/contacts',
          method: 'POST',
        },
        status: 'idle',
      },
    ],
    edges: [
      { id: 'e-lead-1', source: 'lead-1', target: 'lead-2', animated: true },
      { id: 'e-lead-2', source: 'lead-2', target: 'lead-3', animated: true },
    ],
  },
];
