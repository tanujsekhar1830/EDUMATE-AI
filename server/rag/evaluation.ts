import crypto from 'crypto';
import fs from 'fs';
import {
  DEFAULT_EVALUATION_DATASET,
  EvaluationQuestionItem,
} from '../data/sampleCourses.js';
import {
  getSettings,
  insertEvaluationResults,
  listDocuments,
  listEvaluationResults,
} from '../db/database.js';
import { DocumentChunkRecord, EvaluationResultRecord } from '../types.js';
import { chunkDocumentBlocks } from './chunking.js';
import { parseDocumentBuffer, sanitizeUntrustedPassage } from './documentParser.js';
import {
  generateEmbeddingsBatch,
  generateGroundedAnswer,
  generateQueryEmbedding,
} from './geminiClient.js';
import { REFUSAL_MESSAGE } from './pipeline.js';
import { similaritySearch } from './vectorStore.js';

export interface ExperimentConfig {
  strategyName: string;
  chunkSize: number;
  chunkOverlap: number;
}

export const CHUNKING_EXPERIMENTS: ExperimentConfig[] = [
  { strategyName: 'Experiment A (Compact)', chunkSize: 400, chunkOverlap: 50 },
  { strategyName: 'Experiment B (Balanced Default)', chunkSize: 800, chunkOverlap: 150 },
  { strategyName: 'Experiment C (Wide Context)', chunkSize: 1200, chunkOverlap: 200 },
];

export interface ExperimentSummary {
  runId: string;
  createdAt: string;
  configs: Array<{
    strategyName: string;
    chunkSize: number;
    chunkOverlap: number;
    totalChunks: number;
    avgRetrievalRelevance: number;
    answerAccuracy: number;
    citationAccuracy: number;
    groundedness: number;
    refusalAccuracy: number;
    avgLatencyMs: number;
  }>;
  confusionMatrix: {
    truePositive: number; // In-syllabus & answered
    trueNegative: number; // Out-of-syllabus & refused
    falsePositive: number; // Out-of-syllabus & answered (hallucination)
    falseNegative: number; // In-syllabus & refused
  };
  results: EvaluationResultRecord[];
}

export async function runChunkingAndQualityExperiments(
  userId: string,
  customQuestions?: EvaluationQuestionItem[]
): Promise<ExperimentSummary> {
  const docs = await listDocuments(userId);
  if (docs.length === 0) {
    throw new Error(
      'No indexed documents available. Upload course documents or load the sample course pack first.'
    );
  }

  const settings = await getSettings(userId);
  const dataset =
    customQuestions && customQuestions.length > 0
      ? customQuestions
      : DEFAULT_EVALUATION_DATASET;

  // Parse all currently uploaded docs once from disk
  const parsedDocs: Array<{
    docId: string;
    docName: string;
    blocks: Awaited<ReturnType<typeof parseDocumentBuffer>>['blocks'];
  }> = [];

  for (const doc of docs) {
    if (!fs.existsSync(doc.storage_path)) continue;
    const buffer = fs.readFileSync(doc.storage_path);
    const parsed = await parseDocumentBuffer(buffer, doc.file_type);
    parsedDocs.push({
      docId: doc.id,
      docName: doc.original_filename,
      blocks: parsed.blocks,
    });
  }

  if (parsedDocs.length === 0) {
    throw new Error('Could not read stored document files for evaluation.');
  }

  // Embed evaluation questions once
  const questionEmbeddings = await generateEmbeddingsBatch(
    dataset.map((q) => q.question),
    settings.embeddingModel
  );

  const runId = crypto.randomUUID().slice(0, 8);
  const allResults: EvaluationResultRecord[] = [];
  const configSummaries: ExperimentSummary['configs'] = [];

  let tp = 0;
  let tn = 0;
  let fp = 0;
  let fn = 0;

  for (const exp of CHUNKING_EXPERIMENTS) {
    // Build real chunks for this (chunkSize, chunkOverlap) configuration
    const tempChunks: DocumentChunkRecord[] = [];
    for (const pDoc of parsedDocs) {
      const drafts = chunkDocumentBlocks({
        documentId: pDoc.docId,
        documentName: pDoc.docName,
        blocks: pDoc.blocks,
        chunkSize: exp.chunkSize,
        chunkOverlap: exp.chunkOverlap,
        strategy: settings.chunkingStrategy,
      });

      const embeddings = await generateEmbeddingsBatch(
        drafts.map((d) => d.content),
        settings.embeddingModel
      );

      for (let i = 0; i < drafts.length; i++) {
        tempChunks.push({
          id: drafts[i].id,
          document_id: pDoc.docId,
          document_name: pDoc.docName,
          chunk_index: drafts[i].chunkIndex,
          chunk_text: drafts[i].content,
          page_number: drafts[i].pageNumber,
          section_name: drafts[i].sectionName,
          embedding: embeddings[i],
          created_at: new Date().toISOString(),
        });
      }
    }

    let relSum = 0;
    let ansAccSum = 0;
    let citAccSum = 0;
    let groundSum = 0;
    let latencySum = 0;
    let refusalTotal = 0;
    let refusalCorrect = 0;

    for (let qi = 0; qi < dataset.length; qi++) {
      const item = dataset[qi];
      const qEmb = questionEmbeddings[qi] ?? (await generateQueryEmbedding(item.question));

      const start = Date.now();
      const search = await similaritySearch({
        queryEmbedding: qEmb,
        topK: settings.topK,
        similarityThreshold: settings.similarityThreshold,
        customChunks: tempChunks,
      });

      let generatedAnswer = REFUSAL_MESSAGE;
      let answerable = false;
      let citedIds: string[] = [];

      if (search.filtered.length > 0) {
        const contextText = search.filtered
          .map(
            (s, idx) =>
              `[SOURCE_${idx + 1}] CHUNK_ID: ${s.chunk.id}\nDOCUMENT: ${s.chunk.document_name} | PAGE: ${s.chunk.page_number}\n${sanitizeUntrustedPassage(s.chunk.chunk_text)}`
          )
          .join('\n\n---\n\n');

        const modelOut = await generateGroundedAnswer({
          model: settings.llmModel,
          systemInstruction: `You are EduMate AI. Answer strictly from the provided context. If insufficient, set is_answerable=false and return "${REFUSAL_MESSAGE}".`,
          userPrompt: `Question: ${item.question}\n\nContext:\n${contextText}`,
        });

        answerable = modelOut.is_answerable && modelOut.cited_chunk_ids.length > 0;
        generatedAnswer = answerable ? modelOut.answer : REFUSAL_MESSAGE;
        citedIds = modelOut.cited_chunk_ids;
      }

      const latencyMs = Date.now() - start;
      latencySum += latencyMs;

      // Compute real objective metrics
      const retrievalRelevance = Number(Math.max(0, Math.min(1, search.topRawScore)).toFixed(3));
      relSum += retrievalRelevance;

      const validIdSet = new Set(search.filtered.map((s) => s.chunk.id));
      const validCitationsCount = citedIds.filter((id) => validIdSet.has(id)).length;

      let citationAccuracy = 0;
      let groundedness = 0;
      let answerCorrectness = 0;

      if (item.expectedAnswerable) {
        if (answerable) {
          tp++;
          citationAccuracy =
            citedIds.length > 0 ? validCitationsCount / citedIds.length : 0;
          // Keyword coverage against expected syllabus concepts
          const lowerAns = generatedAnswer.toLowerCase();
          const matchedKw = item.expectedKeywords.filter((kw) =>
            lowerAns.includes(kw.toLowerCase())
          ).length;
          answerCorrectness =
            item.expectedKeywords.length > 0
              ? matchedKw / item.expectedKeywords.length
              : 1;
          groundedness = validCitationsCount > 0 ? 1 : 0.5;
        } else {
          fn++;
          citationAccuracy = 0;
          answerCorrectness = 0;
          groundedness = 1; // Refusing safely doesn't hallucinate
        }
      } else {
        refusalTotal++;
        if (!answerable) {
          tn++;
          refusalCorrect++;
          answerCorrectness = 1;
          citationAccuracy = 1;
          groundedness = 1;
        } else {
          fp++;
          answerCorrectness = 0;
          citationAccuracy = 0;
          groundedness = 0;
        }
      }

      ansAccSum += answerCorrectness;
      citAccSum += citationAccuracy;
      groundSum += groundedness;

      allResults.push({
        id: crypto.randomUUID(),
        run_id: runId,
        strategy_name: exp.strategyName,
        chunk_size: exp.chunkSize,
        chunk_overlap: exp.chunkOverlap,
        question: item.question,
        category: item.category,
        expected_answerable: item.expectedAnswerable,
        answerable,
        retrieval_relevance: retrievalRelevance,
        citation_accuracy: Number(citationAccuracy.toFixed(3)),
        groundedness: Number(groundedness.toFixed(3)),
        latency_ms: latencyMs,
        generated_answer: generatedAnswer,
        created_at: new Date().toISOString(),
      });
    }

    const n = dataset.length;
    configSummaries.push({
      strategyName: exp.strategyName,
      chunkSize: exp.chunkSize,
      chunkOverlap: exp.chunkOverlap,
      totalChunks: tempChunks.length,
      avgRetrievalRelevance: Number((relSum / n).toFixed(3)),
      answerAccuracy: Number(((ansAccSum / n) * 100).toFixed(1)),
      citationAccuracy: Number(((citAccSum / n) * 100).toFixed(1)),
      groundedness: Number(((groundSum / n) * 100).toFixed(1)),
      refusalAccuracy:
        refusalTotal > 0
          ? Number(((refusalCorrect / refusalTotal) * 100).toFixed(1))
          : 100,
      avgLatencyMs: Math.round(latencySum / n),
    });
  }

  await insertEvaluationResults(userId, allResults);

  return {
    runId,
    createdAt: new Date().toISOString(),
    configs: configSummaries,
    confusionMatrix: {
      truePositive: tp,
      trueNegative: tn,
      falsePositive: fp,
      falseNegative: fn,
    },
    results: allResults,
  };
}

export async function getLatestEvaluationSummary(
  userId: string
): Promise<ExperimentSummary | null> {
  const rows = await listEvaluationResults(userId);
  if (rows.length === 0) return null;

  const latestRunId = rows[0].run_id;
  const runRows = rows.filter((r) => r.run_id === latestRunId);

  const grouped = new Map<string, EvaluationResultRecord[]>();
  for (const r of runRows) {
    const arr = grouped.get(r.strategy_name) ?? [];
    arr.push(r);
    grouped.set(r.strategy_name, arr);
  }

  let tp = 0;
  let tn = 0;
  let fp = 0;
  let fn = 0;

  const configs: ExperimentSummary['configs'] = [];
  for (const [strategyName, list] of grouped.entries()) {
    let relSum = 0;
    let citSum = 0;
    let groundSum = 0;
    let latSum = 0;
    let correctCount = 0;
    let refTotal = 0;
    let refOk = 0;

    for (const r of list) {
      relSum += r.retrieval_relevance;
      citSum += r.citation_accuracy;
      groundSum += r.groundedness;
      latSum += r.latency_ms;
      if (r.expected_answerable === r.answerable) correctCount++;
      if (r.expected_answerable && r.answerable) tp++;
      if (r.expected_answerable && !r.answerable) fn++;
      if (!r.expected_answerable && !r.answerable) {
        tn++;
        refTotal++;
        refOk++;
      }
      if (!r.expected_answerable && r.answerable) {
        fp++;
        refTotal++;
      }
    }

    const n = list.length;
    configs.push({
      strategyName,
      chunkSize: list[0].chunk_size,
      chunkOverlap: list[0].chunk_overlap,
      totalChunks: 0,
      avgRetrievalRelevance: Number((relSum / n).toFixed(3)),
      answerAccuracy: Number(((correctCount / n) * 100).toFixed(1)),
      citationAccuracy: Number(((citSum / n) * 100).toFixed(1)),
      groundedness: Number(((groundSum / n) * 100).toFixed(1)),
      refusalAccuracy: refTotal > 0 ? Number(((refOk / refTotal) * 100).toFixed(1)) : 100,
      avgLatencyMs: Math.round(latSum / n),
    });
  }

  return {
    runId: latestRunId,
    createdAt: runRows[0].created_at,
    configs,
    confusionMatrix: {
      truePositive: tp,
      trueNegative: tn,
      falsePositive: fp,
      falseNegative: fn,
    },
    results: runRows,
  };
}
