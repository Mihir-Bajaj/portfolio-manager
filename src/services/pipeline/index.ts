/**
 * Pipeline Orchestration Service
 * 
 * Manages the execution of data processing pipelines with:
 * - State machine for step tracking
 * - Checkpointing for retry safety
 * - Error handling and logging
 */

import prisma from "@/lib/prisma";
import { PIPELINE_STEPS, type PipelineStep, type PipelineStatus } from "@/types";

export interface PipelineConfig {
  symbol: string;
  timeframe: string;
  startDate?: Date;
  endDate?: Date;
  modelType?: string;
  modelParams?: Record<string, unknown>;
}

/**
 * Create a new pipeline run
 */
export async function createPipelineRun(config: PipelineConfig) {
  return prisma.pipelineRun.create({
    data: {
      symbol: config.symbol,
      timeframe: config.timeframe,
      status: "pending",
      currentStep: "fetch_candles",
      config: JSON.stringify(config),
    },
  });
}

/**
 * Update pipeline status and step
 */
export async function updatePipelineStep(
  runId: string,
  step: PipelineStep,
  status: PipelineStatus = "running"
) {
  return prisma.pipelineRun.update({
    where: { id: runId },
    data: {
      currentStep: step,
      status,
      startedAt: status === "running" ? new Date() : undefined,
    },
  });
}

/**
 * Mark pipeline as completed
 */
export async function completePipeline(runId: string) {
  return prisma.pipelineRun.update({
    where: { id: runId },
    data: {
      status: "completed",
      finishedAt: new Date(),
    },
  });
}

/**
 * Mark pipeline as failed
 */
export async function failPipeline(runId: string, error: string) {
  return prisma.pipelineRun.update({
    where: { id: runId },
    data: {
      status: "failed",
      error,
      finishedAt: new Date(),
    },
  });
}

/**
 * Get the next step in the pipeline
 */
export function getNextStep(currentStep: PipelineStep): PipelineStep | null {
  const currentIndex = PIPELINE_STEPS.indexOf(currentStep);
  if (currentIndex === -1 || currentIndex >= PIPELINE_STEPS.length - 1) {
    return null;
  }
  return PIPELINE_STEPS[currentIndex + 1];
}

/**
 * Get pipeline run by ID
 */
export async function getPipelineRun(runId: string) {
  return prisma.pipelineRun.findUnique({
    where: { id: runId },
  });
}

/**
 * Get recent pipeline runs for a symbol
 */
export async function getRecentPipelineRuns(
  symbol: string,
  timeframe: string,
  limit: number = 10
) {
  return prisma.pipelineRun.findMany({
    where: { symbol, timeframe },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}

/**
 * Resume a failed pipeline from the last successful step
 */
export async function resumePipeline(runId: string) {
  const run = await getPipelineRun(runId);
  if (!run) throw new Error(`Pipeline run not found: ${runId}`);
  if (run.status !== "failed") {
    throw new Error(`Cannot resume pipeline in status: ${run.status}`);
  }

  return prisma.pipelineRun.update({
    where: { id: runId },
    data: {
      status: "running",
      error: null,
      startedAt: new Date(),
    },
  });
}

/**
 * Execute a pipeline step with error handling
 */
export async function executeStep<T>(
  runId: string,
  step: PipelineStep,
  executor: () => Promise<T>
): Promise<T> {
  await updatePipelineStep(runId, step, "running");

  try {
    const result = await executor();
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await failPipeline(runId, `Step ${step} failed: ${message}`);
    throw error;
  }
}
