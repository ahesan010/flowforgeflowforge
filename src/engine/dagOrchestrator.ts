import {
  Workflow,
  WorkflowNode,
  WorkflowEdge,
  ExecutionRun,
  ExecutionStep,
  HFSettings,
} from '../types';
import {
  DEFAULT_HF_SETTINGS,
  runAIWorkflowNode,
} from '../services/huggingFaceService';

/**
 * Resolves nested dot-path values like `customer.tier` against an object.
 */
function getNestedValue(obj: Record<string, any>, path: string): any {
  const parts = path.split('.');
  let current: any = obj;
  for (const part of parts) {
    if (current === undefined || current === null) return undefined;
    current = current[part];
  }
  return current;
}

/**
 * Resolves template expressions like `{{trigger.customer.name}}` or `{{trigger.aiAnswer}}` against execution context.
 */
export function resolveTemplateVariables(templateStr: string, context: Record<string, any>): string {
  if (typeof templateStr !== 'string') return templateStr;

  return templateStr.replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (_, path) => {
    const val = getNestedValue(context, path);
    if (val === undefined || val === null) return '';
    return typeof val === 'object' ? JSON.stringify(val) : String(val);
  });
}

/**
 * Validates DAG and performs topological sorting (Kahn's Algorithm)
 */
export function getTopologicalOrder(nodes: WorkflowNode[], edges: WorkflowEdge[]): { order: WorkflowNode[]; hasCycle: boolean } {
  const inDegree: Record<string, number> = {};
  const adjList: Record<string, string[]> = {};

  nodes.forEach((n) => {
    inDegree[n.id] = 0;
    adjList[n.id] = [];
  });

  edges.forEach((e) => {
    if (adjList[e.source]) adjList[e.source].push(e.target);
    inDegree[e.target] = (inDegree[e.target] || 0) + 1;
  });

  const queue: string[] = [];
  nodes.forEach((n) => {
    if (inDegree[n.id] === 0) {
      queue.push(n.id);
    }
  });

  const sortedNodeIds: string[] = [];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    sortedNodeIds.push(curr);

    for (const neighbor of adjList[curr] || []) {
      inDegree[neighbor]--;
      if (inDegree[neighbor] === 0) {
        queue.push(neighbor);
      }
    }
  }

  const hasCycle = sortedNodeIds.length !== nodes.length;
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const order = sortedNodeIds.map((id) => nodeMap.get(id)!).filter(Boolean);

  return { order, hasCycle };
}

/**
 * Executes a workflow DAG with live Hugging Face AI nodes, variable interpolation, and step telemetry.
 */
export async function executeWorkflow(
  workflow: Workflow,
  initialTriggerPayload: any,
  onStepProgress?: (step: ExecutionStep, activeNodeId: string) => void,
  hfSettings: HFSettings = DEFAULT_HF_SETTINGS
): Promise<ExecutionRun> {
  const runId = `RUN-${Date.now().toString().slice(-6)}`;
  const startedAt = new Date().toISOString();
  const startTime = performance.now();

  const { order, hasCycle } = getTopologicalOrder(workflow.nodes, workflow.edges);

  if (hasCycle) {
    throw new Error('Cyclic dependency detected! Workflows must be a valid Directed Acyclic Graph (DAG).');
  }

  // Deep clone trigger payload so mutations during run don't leak back to caller state
  const safeTrigger =
    initialTriggerPayload && typeof initialTriggerPayload === 'object'
      ? JSON.parse(JSON.stringify(initialTriggerPayload))
      : initialTriggerPayload;

  const executionContext: Record<string, any> = {
    trigger: safeTrigger,
  };

  const steps: ExecutionStep[] = [];
  let isFailed = false;

  for (const node of order) {
    const stepStart = performance.now();
    const stepStartedAt = new Date().toISOString();

    const incomingEdges = workflow.edges.filter((e) => e.target === node.id);
    let shouldSkip = false;

    if (incomingEdges.length > 0) {
      for (const edge of incomingEdges) {
        const parentStep = steps.find((s) => s.nodeId === edge.source);
        if (!parentStep || parentStep.status === 'failed' || parentStep.status === 'skipped') {
          shouldSkip = true;
          break;
        }
        if (edge.sourceHandle === 'false' || parentStep.outputPayload?.__conditionMet === false) {
          shouldSkip = true;
          break;
        }
      }
    }

    if (shouldSkip) {
      const skippedStep: ExecutionStep = {
        nodeId: node.id,
        nodeName: node.label,
        nodeType: node.type,
        status: 'skipped',
        startedAt: stepStartedAt,
        completedAt: new Date().toISOString(),
        durationMs: 0,
        inputPayload: null,
        outputPayload: null,
        logs: ['Condition branch evaluated false — step bypassed.'],
      };
      steps.push(skippedStep);
      onStepProgress?.(skippedStep, node.id);
      continue;
    }

    const step: ExecutionStep = {
      nodeId: node.id,
      nodeName: node.label,
      nodeType: node.type,
      status: 'running',
      startedAt: stepStartedAt,
      completedAt: '',
      durationMs: 0,
      inputPayload: executionContext.trigger,
      outputPayload: null,
      logs: [`Initiating execution of [${node.label}]...`],
    };

    onStepProgress?.(step, node.id);

    try {
      let output: any = null;

      switch (node.type) {
        case 'webhook_trigger':
        case 'schedule_trigger':
        case 'user_event_trigger':
          await new Promise((r) => setTimeout(r, 220));
          output = executionContext.trigger;
          step.logs.push(`Payload received: ${JSON.stringify(output).slice(0, 120)}...`);
          break;

        case 'hf_llm':
        case 'hf_classifier':
        case 'hf_extractor': {
          const resolvedPrompt = resolveTemplateVariables(
            node.config.prompt || '{{trigger.message}}',
            executionContext
          );
          const resolvedSystemPrompt = resolveTemplateVariables(
            node.config.systemPrompt || '',
            executionContext
          );
          const aiRes = await runAIWorkflowNode({
            nodeType: node.type,
            config: node.config,
            resolvedPrompt,
            resolvedSystemPrompt,
            settings: hfSettings,
          });
          output = aiRes.output;
          step.aiMeta = aiRes.aiMeta;
          step.logs.push(...aiRes.logs);
          if (executionContext.trigger && typeof executionContext.trigger === 'object') {
            Object.assign(executionContext.trigger, aiRes.contextMutations);
          }
          break;
        }

        case 'condition_filter': {
          await new Promise((r) => setTimeout(r, 180));
          const field = node.config.field || 'amount';
          const op = node.config.operator || 'greater_than';
          const targetVal = node.config.value;

          const currentVal =
            getNestedValue(executionContext.trigger || {}, field) ??
            getNestedValue(executionContext, field);
          let met = false;

          if (op === 'greater_than') met = Number(currentVal) > Number(targetVal);
          else if (op === 'less_than') met = Number(currentVal) < Number(targetVal);
          else if (op === 'equals') met = String(currentVal).toLowerCase() === String(targetVal).toLowerCase();
          else if (op === 'contains') met = String(currentVal || '').toLowerCase().includes(String(targetVal || '').toLowerCase());
          else met = Boolean(currentVal);

          output = {
            __conditionMet: met,
            field,
            evaluatedValue: currentVal,
            operator: op,
            threshold: targetVal,
          };
          step.logs.push(`Evaluated condition [${field} ${op} ${targetVal}]: Result = ${met}`);
          break;
        }

        case 'code_transform': {
          await new Promise((r) => setTimeout(r, 180));
          const userCode = node.config.code || 'return input;';
          const transformFn = new Function('input', 'context', userCode);
          output = transformFn(executionContext.trigger, executionContext);
          if (output && typeof output === 'object') {
            Object.assign(executionContext.trigger, output);
          }
          step.logs.push('JavaScript transform executed successfully with mutated payload.');
          break;
        }

        case 'delay_timer': {
          const secs = Math.min(Number(node.config.durationSeconds) || 2, 5);
          step.logs.push(`Holding execution thread for ${secs}s...`);
          await new Promise((r) => setTimeout(r, secs * 600));
          output = { pausedForSeconds: secs, resumedAt: new Date().toISOString() };
          break;
        }

        case 'http_request': {
          await new Promise((r) => setTimeout(r, 250));
          const resolvedUrl = resolveTemplateVariables(node.config.url || '', executionContext);
          step.logs.push(`Dispatched HTTP ${node.config.method || 'POST'} to ${resolvedUrl}`);
          output = {
            statusCode: 200,
            statusText: 'OK',
            responseBody: {
              success: true,
              recordId: `REC-${Date.now().toString().slice(-4)}`,
              message: 'Endpoint processed payload successfully',
            },
          };
          break;
        }

        case 'send_email': {
          await new Promise((r) => setTimeout(r, 220));
          const recipient = resolveTemplateVariables(node.config.to || '', executionContext);
          const subject = resolveTemplateVariables(node.config.subject || '', executionContext);
          step.logs.push(`Email queued for delivery to <${recipient}>: "${subject}"`);
          output = { messageId: `msg_${Date.now()}`, recipient, subject, status: 'QUEUED_DELIVERED' };
          break;
        }

        case 'slack_notify': {
          await new Promise((r) => setTimeout(r, 220));
          const msg = resolveTemplateVariables(node.config.message || '', executionContext);
          step.logs.push(`Webhook pushed to Slack ${node.config.channel || '#alerts'}: "${msg.slice(0, 100)}"`);
          output = { channel: node.config.channel, messagePreview: msg.slice(0, 280), delivered: true, timestamp: Date.now() };
          break;
        }

        case 'db_upsert': {
          await new Promise((r) => setTimeout(r, 220));
          step.logs.push(`Executing UPSERT statement on table '${node.config.table || 'records'}'...`);
          output = { affectedRows: 1, state: 'COMMITTED', txId: `TX-${Date.now().toString().slice(-6)}` };
          break;
        }

        default:
          await new Promise((r) => setTimeout(r, 200));
          output = { status: 'executed', timestamp: new Date().toISOString() };
      }

      step.status = 'success';
      step.completedAt = new Date().toISOString();
      step.durationMs = Math.round(performance.now() - stepStart);
      step.outputPayload = output;

      executionContext[node.id] = output;
      steps.push(step);
      onStepProgress?.(step, node.id);
    } catch (err: any) {
      isFailed = true;
      step.status = 'failed';
      step.errorMessage = err.message || 'Execution error in step';
      step.completedAt = new Date().toISOString();
      step.durationMs = Math.round(performance.now() - stepStart);
      step.logs.push(`FATAL ERROR: ${step.errorMessage}`);
      steps.push(step);
      onStepProgress?.(step, node.id);
      break;
    }
  }

  const durationMs = Math.round(performance.now() - startTime);

  return {
    id: runId,
    workflowId: workflow.id,
    workflowName: workflow.name,
    triggerType: workflow.nodes[0]?.type || 'webhook_trigger',
    status: isFailed ? 'failed' : 'success',
    startedAt,
    completedAt: new Date().toISOString(),
    durationMs,
    triggerPayload: initialTriggerPayload,
    steps,
  };
}
