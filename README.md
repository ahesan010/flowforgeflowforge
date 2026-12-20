# ⚡ FlowForge AI — Hugging Face Powered Agent & DAG Workflow Orchestration Engine

[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Hugging Face](https://img.shields.io/badge/Hugging_Face-Router_API-FFD21E?style=for-the-badge&logo=huggingface&logoColor=black)](https://huggingface.co/docs/inference-providers/index)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)

> **An open-source visual AI Agent & DAG Workflow Orchestration platform — inspired by n8n, Dify, and Zapier — powered natively by frontier open-weight models from Hugging Face.**

---

## 🚀 What's New in FlowForge AI

- **🤖 Native Hugging Face AI Nodes** (via `https://router.huggingface.co/v1/chat/completions`):
  - **HF Reasoning & Chat LLM (`hf_llm`)** — Direct answers, code generation, drafting, and summaries using frontier open-weight models (`DeepSeek-V4.1-Flash`, `DeepSeek-V4-Pro-0813`, `DeepSeek-R1`, `gpt-oss-120b`, or any custom Hugging Face model ID).
  - **HF Intent Classifier (`hf_classifier`)** — Classifies incoming events into custom labels, priority (`high` / `medium` / `low`), and sentiment for smart DAG branching.
  - **HF Structured Extractor (`hf_extractor`)** — Converts raw tickets, emails, and invoices into clean structured JSON fields.
- **🪄 AI Workflow Copilot** — Describe any workflow in **English or Hinglish** and Hugging Face generates the complete multi-node DAG graph and loads it directly onto the canvas.
- **🧠 Reasoning Trace & Live Token Telemetry** — Automatically captures `<think>...</think>` reasoning traces, model ID, latency (ms), prompt/completion/total tokens, and `LIVE HF` vs `DEMO MODE` status inside the Execution Drawer.
- **⚡ Router Policy Switching** — Switch between balanced, `:fastest`, and `:cheapest` Hugging Face Inference Provider routing policies right from the UI.
- **🛡️ Safe Demo Mode Out-of-the-Box** — Runs every AI workflow immediately even without a token (clearly badged `DEMO MODE`). Add your `HF_TOKEN` in **TopBar → HF AI** (stored locally in browser `localStorage` only) for live inference.
- **📦 Pre-built Flagship AI Blueprints**:
  1. **AI Support Triage & Auto-Reply Agent (HF)** — Webhook → HF Classifier → HF Direct Answer LLM → Slack + Email.
  2. **AI Document Intelligence & Extractor (HF)** — Webhook → HF JSON Extractor → HF Executive Summary → Postgres Upsert.
  3. Existing Stripe VIP & Lead Enrichment pipelines preserved.

---

## ✨ Core Engine Features

- **Visual DAG Node Canvas** with drag-and-drop nodes, animated Bézier curves, and zoom controls.
- **Kahn's Topological Sort & Cycle Detection** preventing infinite loops before execution starts.
- **Nested Dynamic Variable Interpolation** (`{{trigger.customer.email}}`, `{{trigger.aiAnswer}}`, `{{trigger.aiLabel}}`, `{{trigger.aiPriority}}`, `{{trigger.aiExtracted}}`).
- **JS Transform Sandbox, Conditional Filters & Offline-First JSON Import/Export**.

---

## 🏗️ Architecture

```text
flowforge/
├── src/
│   ├── components/
│   │   ├── ai/
│   │   │   ├── AICopilotModal.tsx      # Natural language -> full DAG generator
│   │   │   └── AISettingsModal.tsx     # HF token, frontier model catalog & connection test
│   │   ├── canvas/
│   │   │   ├── CanvasNode.tsx
│   │   │   └── WorkflowCanvas.tsx
│   │   ├── execution/
│   │   │   └── ExecutionDrawer.tsx     # Live telemetry, token counts & <think> traces
│   │   ├── inspector/
│   │   │   └── NodeInspector.tsx       # Config panels for AI & integration nodes
│   │   ├── navigation/
│   │   │   └── TopBar.tsx              # AI Copilot CTA + HF AI LIVE/DEMO pill
│   │   └── sidebar/
│   │       └── NodeLibraryModal.tsx    # Filterable catalog with HF AI tab
│   ├── services/
│   │   └── huggingFaceService.ts       # HF Router client, parsers, Copilot & demo mode
│   ├── engine/
│   │   └── dagOrchestrator.ts          # Kahn's topological sort + AI step execution
│   ├── constants/nodeDefinitions.ts
│   ├── data/sampleWorkflows.ts
│   └── types/index.ts
```

---

## 🚦 Quickstart

```bash
npm install
npm run dev
```

Open `http://localhost:5173`:
1. Click **Test Run Pipeline** immediately to test the flagship **AI Support Triage Agent** in Demo Mode.
2. For **Live Hugging Face inference**:
   - Create a fine-grained token at https://huggingface.co/settings/tokens with *Make calls to Inference Providers* permission (requires Hugging Face credits or PRO).
   - Click **HF AI DEMO** in the top bar, paste your token, pick a model (default `deepseek-ai/DeepSeek-V4.1-Flash`), click **Test Connection**, and **Save AI Settings**.
   - Click **AI Copilot** to generate custom DAG workflows from English or Hinglish prompts!

> **Production Security Note:** In production deployments, proxy Hugging Face API calls through a backend server / serverless function so your `HF_TOKEN` stays in server environment variables rather than browser storage.

---

## 💼 Resume Highlights

- **AI Agent Orchestration:** *"Engineered FlowForge AI, a visual DAG workflow engine integrating frontier open-weight LLMs (DeepSeek V4.1 Flash, DeepSeek R1, GPT-OSS 120B) via Hugging Face Inference Providers with structured JSON extraction, intent routing, and `<think>` reasoning trace telemetry."*
- **NL-to-Workflow Copilot:** *"Built an AI Workflow Copilot that compiles natural-language prompts into validated multi-node directed acyclic graphs with automatic layout and edge wiring."*
- **Systems Architecture:** *"Implemented Kahn's topological sort with cycle detection, nested variable interpolation, and token/latency execution profiling in React 19 + TypeScript."*

## 📜 License
MIT License
