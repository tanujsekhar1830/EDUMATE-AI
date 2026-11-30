import 'dotenv/config';
import crypto from 'crypto';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { requireAuth } from './server/auth.js';
import {
  clearChatMessages,
  createChatSession,
  deleteChatSession,
  deleteConversationMemory,
  deleteKnowledgeEdge,
  deleteKnowledgeNode,
  deleteLastAssistantAndUserPair,
  deleteLearningRecord,
  editUserMessageAndTruncateAfter,
  getChatSession,
  getChunksByDocument,
  getDb,
  getDocumentById,
  getKnowledgeGraph,
  getLearningRecordSummary,
  getRecentMessages,
  getRecentMessagesWithSessions,
  getSessionMessages,
  getSettings,
  getWebhookConfig,
  insertConversationMemory,
  listChatSessions,
  listConversationMemories,
  listDocuments,
  saveWebhookConfig,
  updateChatSessionPreferences,
  updateChatSessionTitle,
  updateKnowledgeNode,
  updateMessageFeedback,
  updateSettings,
  upsertKnowledgeEdge,
  upsertKnowledgeNode,
} from './server/db/database.js';
import {
  createStudyNote,
  deleteStudyNote,
  getProgressDashboard,
  getVarkProfile,
  getXpConfig,
  listStudyNotes,
  recordQuizCompletion,
  recordStudyActivity,
  saveVarkQuestionnaire,
  searchWorkspaceContent,
  updateStudyNote,
  updateXpConfig,
} from './server/db/progress.js';
import { SAMPLE_COURSE_DOCUMENTS } from './server/data/sampleCourses.js';
import {
  getLatestEvaluationSummary,
  runChunkingAndQualityExperiments,
} from './server/rag/evaluation.js';
import { MAX_FILE_SIZE_BYTES } from './server/rag/documentParser.js';
import {
  evaluatePracticalSubmission,
  generateAiPerformanceAnalysis,
  generateFlashcards,
  generatePracticalExercise,
  generateQuizQuestions,
  generateStructuredSummary,
  generateStudyPlan,
  isGeminiConfigured,
  runOllamaLocalPrompt,
  runPromptEngineeringComparison,
  warmGeminiClient,
} from './server/rag/geminiClient.js';
import {
  compareAllSearchAlgorithms,
  computeTopicHeuristic,
  DEFAULT_CSE276_SEARCH_GRAPH,
  optimizeStudyScheduleHillClimbing,
  runSearchAlgorithm,
} from './server/ai/searchAlgorithms.js';
import {
  buildTopicFramesWithMastery,
  computeBayesianMastery,
  evaluateExpertSystem,
  evaluatePropositionalFormula,
  runFolInference,
} from './server/ai/knowledgeReasoning.js';
import {
  runAgentCoordinator,
  simulateAgentArchitecture,
} from './server/ai/intelligentAgents.js';
import {
  runKMeansClustering,
  runQLearningDemo,
  trainAndPredictNeuralNet,
  trainAndPredictSupervised,
} from './server/ai/mlEngine.js';
import {
  answerCourseDoubt,
  assertSafePublicHttpUrl,
  getContextTextForTopic,
  getDocumentPreviewText,
  getPipelineStats,
  getSuggestedQuestions,
  ingestDocumentBuffer,
  ingestWebPageUrl,
  reindexDocumentById,
  removeDocumentAndVectors,
  streamCourseDoubt,
  StreamDoubtEvent,
  syncKnowledgeGraphWithAi,
} from './server/rag/pipeline.js';
import {
  AgentArchitectureType,
  ChatMode,
  MasteryStatus,
  MessageFeedback,
  ProgressRange,
  PromptTechniqueId,
  ResponseSpeed,
  SearchAlgorithmId,
  SearchGraphDefinition,
  StudyActivityType,
  StudyMode,
  VarkScores,
  VarkStyle,
  XpConfig,
} from './server/types.js';

function parseResponseSpeed(raw: unknown): ResponseSpeed {
  return raw === 'balanced' || raw === 'deep' ? raw : 'fast';
}

const PORT = 3000;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 10,
  },
});

function writeSseEvent(res: Response, event: StreamDoubtEvent | { type: 'error'; error: string }) {
  if (!res.writableEnded) {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  }
}

async function startServer() {
  await getDb();
  warmGeminiClient();

  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // Public Health Check (no PII or user data exposed)
  app.get('/api/health', async (_req: Request, res: Response) => {
    try {
      res.json({
        status: 'ok',
        database: 'sqlite_connected',
        geminiConfigured: isGeminiConfigured(),
        documentsIndexed: 0,
        vectorsCached: 0,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(500).json({
        status: 'error',
        error: err instanceof Error ? err.message : 'Health check failed',
      });
    }
  });

  // Require verified Firebase ID token for all protected API routes
  app.use('/api', requireAuth);

  // Authenticated Health Summary
  app.get('/api/health/user', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.uid;
      const stats = await getPipelineStats(userId);
      res.json({
        status: 'ok',
        database: 'sqlite_connected',
        geminiConfigured: isGeminiConfigured(),
        documentsIndexed: stats.totalDocuments,
        vectorsCached: stats.totalEmbeddings,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  // Dashboard summary
  app.get('/api/dashboard', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.uid;
      const [stats, documents, recentActivity, settings, progress] = await Promise.all([
        getPipelineStats(userId),
        listDocuments(userId),
        getRecentMessages(userId, 6),
        getSettings(userId),
        getProgressDashboard(userId, 'weekly'),
      ]);
      res.json({
        stats,
        recentDocuments: documents.slice(0, 6),
        recentActivity,
        settings,
        geminiConfigured: isGeminiConfigured(),
        progressSummary: {
          cumulativeXp: progress.cumulativeXp,
          level: progress.level,
          dailyStreak: progress.metrics.dailyStreak,
          dailyGoal: progress.dailyGoal,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // Document Library routes
  app.get('/api/documents', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const docs = await listDocuments(req.user!.uid);
      res.json({ documents: docs });
    } catch (err) {
      next(err);
    }
  });

  app.post(
    '/api/documents/upload',
    upload.array('files', 10),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const userId = req.user!.uid;
        const files = req.files as Express.Multer.File[] | undefined;
        const sessionId =
          typeof req.body?.sessionId === 'string' && req.body.sessionId.trim()
            ? req.body.sessionId.trim()
            : undefined;

        if (!files || files.length === 0) {
          res.status(400).json({ error: 'No files were uploaded.' });
          return;
        }

        const results: Array<{
          filename: string;
          status: 'indexed' | 'duplicate' | 'error';
          message: string;
          document?: unknown;
          emptyPagesSkipped?: number;
        }> = [];

        for (const file of files) {
          try {
            const ingested = await ingestDocumentBuffer({
              userId,
              originalFilename: file.originalname,
              mimeType: file.mimetype,
              buffer: file.buffer,
              sessionId,
            });
            results.push({
              filename: file.originalname,
              status: 'indexed',
              message: `Indexed ${ingested.document.total_pages} page(s)/slide(s) into ${ingested.document.total_chunks} chunk(s).`,
              document: ingested.document,
              emptyPagesSkipped: ingested.emptyPagesSkipped,
            });
          } catch (err) {
            const statusCode = (err as Error & { statusCode?: number }).statusCode;
            results.push({
              filename: file.originalname,
              status: statusCode === 409 ? 'duplicate' : 'error',
              message: err instanceof Error ? err.message : 'Failed to process document.',
            });
          }
        }

        const anyIndexed = results.some((r) => r.status === 'indexed' || r.status === 'duplicate');
        res.status(anyIndexed ? 201 : 400).json({ results });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/documents/load-sample',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const userId = req.user!.uid;
        const results = [];
        for (const sample of SAMPLE_COURSE_DOCUMENTS) {
          try {
            const ingested = await ingestDocumentBuffer({
              userId,
              originalFilename: sample.filename,
              mimeType: sample.mimeType,
              buffer: Buffer.from(sample.content, 'utf8'),
            });
            results.push({
              filename: sample.filename,
              status: 'indexed',
              document: ingested.document,
            });
          } catch (err) {
            const statusCode = (err as Error & { statusCode?: number }).statusCode;
            results.push({
              filename: sample.filename,
              status: statusCode === 409 ? 'duplicate' : 'error',
              message: err instanceof Error ? err.message : 'Failed to load sample.',
            });
          }
        }
        res.json({ results });
      } catch (err) {
        next(err);
      }
    }
  );

  app.get(
    '/api/documents/:id/preview',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const userId = req.user!.uid;
        const id = String(req.params.id);
        const [previewText, chunks] = await Promise.all([
          getDocumentPreviewText(userId, id),
          getChunksByDocument(userId, id),
        ]);
        res.json({ previewText, chunks });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/documents/:id/reindex',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const updated = await reindexDocumentById(req.user!.uid, String(req.params.id));
        res.json({ document: updated });
      } catch (err) {
        next(err);
      }
    }
  );

  app.delete(
    '/api/documents/:id',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const id = String(req.params.id);
        await removeDocumentAndVectors(req.user!.uid, id);
        res.json({ deleted: true, id });
      } catch (err) {
        next(err);
      }
    }
  );

  // Chat Sessions & Study Assistant routes
  app.get('/api/sessions', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const sessions = await listChatSessions(req.user!.uid);
      res.json({ sessions });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/sessions', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const title =
        typeof req.body?.title === 'string' && req.body.title.trim()
          ? req.body.title.trim().slice(0, 80)
          : 'New Chat';
      const studyMode = (req.body?.studyMode as StudyMode) ?? 'standard';
      const chatMode = (req.body?.chatMode as ChatMode) ?? 'open_ai';
      const varkStyle = (req.body?.varkStyle as VarkStyle) ?? 'balanced';
      const language =
        typeof req.body?.language === 'string' && req.body.language.trim()
          ? req.body.language.trim()
          : 'Auto-detect';
      const session = await createChatSession(
        req.user!.uid,
        crypto.randomUUID(),
        title,
        studyMode,
        chatMode,
        varkStyle,
        language
      );
      res.status(201).json({ session });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/sessions/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id);
      const updated = await updateChatSessionPreferences(req.user!.uid, id, {
        ...(typeof req.body?.sessionTitle === 'string'
          ? { sessionTitle: req.body.sessionTitle }
          : {}),
        ...(req.body?.studyMode ? { studyMode: req.body.studyMode as StudyMode } : {}),
        ...(req.body?.chatMode ? { chatMode: req.body.chatMode as ChatMode } : {}),
        ...(req.body?.varkStyle ? { varkStyle: req.body.varkStyle as VarkStyle } : {}),
        ...(typeof req.body?.language === 'string'
          ? { language: req.body.language }
          : {}),
      });
      if (!updated) {
        res.status(404).json({ error: 'Chat session not found.' });
        return;
      }
      res.json({ session: updated });
    } catch (err) {
      next(err);
    }
  });

  app.get(
    '/api/sessions/:id/messages',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const userId = req.user!.uid;
        const id = String(req.params.id);
        const session = await getChatSession(userId, id);
        if (!session) {
          res.status(404).json({ error: 'Chat session not found.' });
          return;
        }
        const messages = await getSessionMessages(userId, id);
        res.json({ session, messages });
      } catch (err) {
        next(err);
      }
    }
  );

  // Non-streaming fallback / compatibility endpoint
  app.post(
    '/api/sessions/:id/ask',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const userId = req.user!.uid;
        const id = String(req.params.id);
        const session = await getChatSession(userId, id);
        if (!session) {
          res.status(404).json({ error: 'Chat session not found.' });
          return;
        }
        const question = String(req.body?.question ?? '');
        const studyMode = (req.body?.studyMode as StudyMode) ?? session.study_mode;
        const chatMode = (req.body?.chatMode as ChatMode) ?? session.chat_mode ?? 'open_ai';
        const varkStyle = (req.body?.varkStyle as VarkStyle) ?? session.vark_style ?? 'balanced';
        const language =
          typeof req.body?.language === 'string' && req.body.language.trim()
            ? req.body.language.trim()
            : session.language ?? 'Auto-detect';
        const includeVideos = req.body?.includeVideos !== false;
        const attachmentNames = Array.isArray(req.body?.attachmentNames)
          ? req.body.attachmentNames.map(String)
          : [];

        const result = await answerCourseDoubt({
          userId,
          sessionId: id,
          question,
          studyMode,
          chatMode,
          varkStyle,
          responseSpeed: parseResponseSpeed(req.body?.responseSpeed),
          language,
          includeVideos,
          attachmentNames,
        });
        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  // SSE Streaming Ask Endpoint
  app.post(
    '/api/sessions/:id/ask/stream',
    async (req: Request, res: Response) => {
      const userId = req.user!.uid;
      const id = String(req.params.id);
      const session = await getChatSession(userId, id);
      if (!session) {
        res.status(404).json({ error: 'Chat session not found.' });
        return;
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const abortController = new AbortController();
      req.on('close', () => {
        if (!res.writableEnded) {
          abortController.abort();
        }
      });

      try {
        const question = String(req.body?.question ?? '');
        const studyMode = (req.body?.studyMode as StudyMode) ?? session.study_mode;
        const chatMode = (req.body?.chatMode as ChatMode) ?? session.chat_mode ?? 'open_ai';
        const varkStyle = (req.body?.varkStyle as VarkStyle) ?? session.vark_style ?? 'balanced';
        const language =
          typeof req.body?.language === 'string' && req.body.language.trim()
            ? req.body.language.trim()
            : session.language ?? 'Auto-detect';
        const includeVideos = req.body?.includeVideos !== false;
        const attachmentNames = Array.isArray(req.body?.attachmentNames)
          ? req.body.attachmentNames.map(String)
          : [];

        await streamCourseDoubt({
          userId,
          sessionId: id,
          question,
          studyMode,
          chatMode,
          varkStyle,
          responseSpeed: parseResponseSpeed(req.body?.responseSpeed),
          language,
          includeVideos,
          attachmentNames,
          signal: abortController.signal,
          onEvent: (event) => writeSseEvent(res, event),
        });
      } catch (err) {
        writeSseEvent(res, {
          type: 'error',
          error: err instanceof Error ? err.message : 'Streaming failed.',
        });
      } finally {
        if (!res.writableEnded) res.end();
      }
    }
  );

  app.post(
    '/api/sessions/:id/regenerate',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const userId = req.user!.uid;
        const id = String(req.params.id);
        const session = await getChatSession(userId, id);
        if (!session) {
          res.status(404).json({ error: 'Chat session not found.' });
          return;
        }
        const messageId = String(req.body?.messageId ?? '');
        const studyMode = (req.body?.studyMode as StudyMode) ?? session.study_mode ?? 'standard';
        const chatMode = (req.body?.chatMode as ChatMode) ?? session.chat_mode ?? 'open_ai';
        const varkStyle = (req.body?.varkStyle as VarkStyle) ?? session.vark_style ?? 'balanced';
        const language =
          typeof req.body?.language === 'string' && req.body.language.trim()
            ? req.body.language.trim()
            : session.language ?? 'Auto-detect';
        const includeVideos = req.body?.includeVideos !== false;
        const promptText = await deleteLastAssistantAndUserPair(userId, id, messageId);
        if (!promptText) {
          res.status(404).json({ error: 'Could not locate original question to regenerate.' });
          return;
        }
        const result = await answerCourseDoubt({
          userId,
          sessionId: id,
          question: promptText,
          studyMode,
          chatMode,
          varkStyle,
          responseSpeed: parseResponseSpeed(req.body?.responseSpeed),
          language,
          includeVideos,
          skipUserMessageInsert: true,
        });
        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  // SSE Streaming Regenerate Endpoint
  app.post(
    '/api/sessions/:id/regenerate/stream',
    async (req: Request, res: Response) => {
      const userId = req.user!.uid;
      const id = String(req.params.id);
      const session = await getChatSession(userId, id);
      if (!session) {
        res.status(404).json({ error: 'Chat session not found.' });
        return;
      }

      const messageId = String(req.body?.messageId ?? '');
      const promptText = await deleteLastAssistantAndUserPair(userId, id, messageId);
      if (!promptText) {
        res.status(404).json({ error: 'Could not locate original question to regenerate.' });
        return;
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const abortController = new AbortController();
      req.on('close', () => {
        if (!res.writableEnded) abortController.abort();
      });

      try {
        const studyMode = (req.body?.studyMode as StudyMode) ?? session.study_mode ?? 'standard';
        const chatMode = (req.body?.chatMode as ChatMode) ?? session.chat_mode ?? 'open_ai';
        const varkStyle = (req.body?.varkStyle as VarkStyle) ?? session.vark_style ?? 'balanced';
        const language =
          typeof req.body?.language === 'string' && req.body.language.trim()
            ? req.body.language.trim()
            : session.language ?? 'Auto-detect';
        const includeVideos = req.body?.includeVideos !== false;

        await streamCourseDoubt({
          userId,
          sessionId: id,
          question: promptText,
          studyMode,
          chatMode,
          varkStyle,
          responseSpeed: parseResponseSpeed(req.body?.responseSpeed),
          language,
          includeVideos,
          skipUserMessageInsert: true,
          signal: abortController.signal,
          onEvent: (event) => writeSseEvent(res, event),
        });
      } catch (err) {
        writeSseEvent(res, {
          type: 'error',
          error: err instanceof Error ? err.message : 'Regeneration failed.',
        });
      } finally {
        if (!res.writableEnded) res.end();
      }
    }
  );

  // SSE Streaming Edit Previous User Message & Re-Ask
  app.post(
    '/api/sessions/:id/messages/:messageId/edit/stream',
    async (req: Request, res: Response) => {
      const userId = req.user!.uid;
      const sessionId = String(req.params.id);
      const messageId = String(req.params.messageId);
      const newText = String(req.body?.question ?? '').trim();

      const session = await getChatSession(userId, sessionId);
      if (!session) {
        res.status(404).json({ error: 'Chat session not found.' });
        return;
      }
      if (!newText) {
        res.status(400).json({ error: 'Edited message cannot be empty.' });
        return;
      }

      const editedMsg = await editUserMessageAndTruncateAfter(
        userId,
        sessionId,
        messageId,
        newText
      );
      if (!editedMsg) {
        res.status(404).json({ error: 'Original user message not found.' });
        return;
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const abortController = new AbortController();
      req.on('close', () => {
        if (!res.writableEnded) abortController.abort();
      });

      try {
        const studyMode = (req.body?.studyMode as StudyMode) ?? session.study_mode ?? 'standard';
        const chatMode = (req.body?.chatMode as ChatMode) ?? session.chat_mode ?? 'open_ai';
        const varkStyle = (req.body?.varkStyle as VarkStyle) ?? session.vark_style ?? 'balanced';
        const language =
          typeof req.body?.language === 'string' && req.body.language.trim()
            ? req.body.language.trim()
            : session.language ?? 'Auto-detect';
        const includeVideos = req.body?.includeVideos !== false;

        await streamCourseDoubt({
          userId,
          sessionId,
          question: newText,
          studyMode,
          chatMode,
          varkStyle,
          responseSpeed: parseResponseSpeed(req.body?.responseSpeed),
          language,
          includeVideos,
          skipUserMessageInsert: true,
          signal: abortController.signal,
          onEvent: (event) => writeSseEvent(res, event),
        });
      } catch (err) {
        writeSseEvent(res, {
          type: 'error',
          error: err instanceof Error ? err.message : 'Failed to regenerate edited prompt.',
        });
      } finally {
        if (!res.writableEnded) res.end();
      }
    }
  );

  // Like / Dislike Feedback on Messages
  app.patch(
    '/api/messages/:id/feedback',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const raw = req.body?.feedback;
        const feedback: MessageFeedback =
          raw === 'like' || raw === 'dislike' ? raw : null;
        const ok = await updateMessageFeedback(req.user!.uid, String(req.params.id), feedback);
        if (!ok) {
          res.status(404).json({ error: 'Message not found.' });
          return;
        }
        res.json({ updated: true, feedback });
      } catch (err) {
        next(err);
      }
    }
  );

  app.delete(
    '/api/sessions/:id/messages',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        await clearChatMessages(req.user!.uid, String(req.params.id));
        res.json({ cleared: true });
      } catch (err) {
        next(err);
      }
    }
  );

  app.delete(
    '/api/sessions/:id',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        await deleteChatSession(req.user!.uid, String(req.params.id));
        res.json({ deleted: true });
      } catch (err) {
        next(err);
      }
    }
  );

  // Learning Record & VARK Analytics
  app.get(
    '/api/learning-records',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const summary = await getLearningRecordSummary(req.user!.uid);
        res.json({ summary });
      } catch (err) {
        next(err);
      }
    }
  );

  app.delete(
    '/api/learning-records/:id',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        await deleteLearningRecord(req.user!.uid, String(req.params.id));
        res.json({ deleted: true });
      } catch (err) {
        next(err);
      }
    }
  );

  app.get(
    '/api/suggested-questions',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const questions = await getSuggestedQuestions(req.user!.uid);
        res.json({ questions });
      } catch (err) {
        next(err);
      }
    }
  );

  // RAG Pipeline Monitor
  app.get(
    '/api/pipeline/stats',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const stats = await getPipelineStats(req.user!.uid);
        res.json({ stats, geminiConfigured: isGeminiConfigured() });
      } catch (err) {
        next(err);
      }
    }
  );

  // Chunk Size Experiments & Quality Evaluation
  app.get(
    '/api/experiments/latest',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const summary = await getLatestEvaluationSummary(req.user!.uid);
        res.json({ summary });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/experiments/run',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const customQuestions = Array.isArray(req.body?.questions)
          ? req.body.questions
          : undefined;
        const summary = await runChunkingAndQualityExperiments(
          req.user!.uid,
          customQuestions
        );
        res.json({ summary });
      } catch (err) {
        next(err);
      }
    }
  );

  // Settings
  app.get('/api/settings', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const settings = await getSettings(req.user!.uid);
      res.json({ settings });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/settings', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = req.body ?? {};
      const updated = await updateSettings(req.user!.uid, {
        ...(typeof body.topK === 'number'
          ? { topK: Math.max(1, Math.min(12, Math.round(body.topK))) }
          : {}),
        ...(typeof body.similarityThreshold === 'number'
          ? {
              similarityThreshold: Math.max(
                0.2,
                Math.min(0.9, Number(body.similarityThreshold))
              ),
            }
          : {}),
        ...(typeof body.chunkSize === 'number'
          ? { chunkSize: Math.max(200, Math.min(2000, Math.round(body.chunkSize))) }
          : {}),
        ...(typeof body.chunkOverlap === 'number'
          ? { chunkOverlap: Math.max(0, Math.min(500, Math.round(body.chunkOverlap))) }
          : {}),
        ...(body.chunkingStrategy === 'section_aware' ||
        body.chunkingStrategy === 'recursive' ||
        body.chunkingStrategy === 'fixed'
          ? { chunkingStrategy: body.chunkingStrategy }
          : {}),
        ...(body.llmModel === 'gemini-4-hydrogen' ||
        body.llmModel === 'gemini-3.1-flash-lite'
          ? { llmModel: body.llmModel }
          : {}),
        ...(body.theme === 'light' || body.theme === 'dark'
          ? { theme: body.theme }
          : {}),
        ...(typeof body.memoryEnabled === 'boolean'
          ? { memoryEnabled: body.memoryEnabled }
          : {}),
      });
      res.json({ settings: updated });
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // Conversation Memory Bank routes
  // =========================================================================
  app.get('/api/memories', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const memories = await listConversationMemories(req.user!.uid, 80);
      res.json({ memories });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/memories', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const memoryText = String(req.body?.memoryText ?? '').trim();
      const keyTopic = String(req.body?.keyTopic ?? 'Study Note').trim();
      const factType = req.body?.factType;
      if (!memoryText) {
        res.status(400).json({ error: 'Memory text is required.' });
        return;
      }
      const memory = await insertConversationMemory(req.user!.uid, {
        sessionId: String(req.body?.sessionId ?? 'manual'),
        factType:
          factType === 'profile' ||
          factType === 'goal' ||
          factType === 'preference' ||
          factType === 'study_fact'
            ? factType
            : 'study_fact',
        keyTopic,
        memoryText,
      });
      res.status(201).json({ memory });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/memories/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      await deleteConversationMemory(req.user!.uid, String(req.params.id));
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // Knowledge Graph & Mastery Tracking routes
  // =========================================================================
  app.get('/api/knowledge-graph', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const graph = await getKnowledgeGraph(req.user!.uid);
      res.json(graph);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/knowledge-graph/sync', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const graph = await syncKnowledgeGraphWithAi(req.user!.uid);
      res.json(graph);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/knowledge-graph/nodes', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const label = String(req.body?.label ?? '').trim();
      const domain = String(req.body?.domain ?? 'General').trim();
      const initialScore = Number(req.body?.mastery_score ?? 25);
      if (!label) {
        res.status(400).json({ error: 'Concept label is required.' });
        return;
      }
      const node = await upsertKnowledgeNode(req.user!.uid, {
        label,
        domain,
        initialScore,
        scoreDelta: 0,
        sourceType: 'manual',
      });
      res.status(201).json({ node });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/knowledge-graph/nodes/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id);
      const updated = await updateKnowledgeNode(req.user!.uid, id, {
        ...(typeof req.body?.label === 'string' ? { label: req.body.label } : {}),
        ...(typeof req.body?.domain === 'string' ? { domain: req.body.domain } : {}),
        ...(typeof req.body?.mastery_score === 'number'
          ? { mastery_score: req.body.mastery_score }
          : {}),
        ...(req.body?.status ? { status: req.body.status as MasteryStatus } : {}),
      });
      if (!updated) {
        res.status(404).json({ error: 'Knowledge concept not found.' });
        return;
      }
      res.json({ node: updated });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/knowledge-graph/nodes/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      await deleteKnowledgeNode(req.user!.uid, String(req.params.id));
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/knowledge-graph/edges', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const sourceId = String(req.body?.sourceId ?? '');
      const targetId = String(req.body?.targetId ?? '');
      const relation = String(req.body?.relation ?? 'relates_to');
      if (!sourceId || !targetId || sourceId === targetId) {
        res.status(400).json({ error: 'Two distinct concepts are required.' });
        return;
      }
      const edge = await upsertKnowledgeEdge(req.user!.uid, {
        sourceId,
        targetId,
        relation,
      });
      res.status(201).json({ edge });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/knowledge-graph/edges/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      await deleteKnowledgeEdge(req.user!.uid, String(req.params.id));
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // AI Capabilities routes (Quiz, Flashcards, Study Plan)
  // =========================================================================
  app.post('/api/ai-tools/quiz', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.uid;
      const topic = String(req.body?.topic ?? '').trim();
      if (!topic) {
        res.status(400).json({ error: 'Please specify a study topic.' });
        return;
      }
      const difficulty = String(req.body?.difficulty ?? 'intermediate');
      const count = Math.max(2, Math.min(10, Number(req.body?.count ?? 5)));
      const language = String(req.body?.language ?? 'Auto-detect');
      const [settings, contextText] = await Promise.all([
        getSettings(userId),
        getContextTextForTopic(userId, topic),
      ]);
      const questions = await generateQuizQuestions({
        topic,
        difficulty,
        count,
        language,
        contextText,
        model: settings.llmModel,
      });
      res.json({ questions, grounded: Boolean(contextText) });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ai-tools/quiz/complete', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const topic = String(req.body?.topic ?? '').trim() || 'Practice Quiz';
      const subject = String(req.body?.subject ?? req.body?.domain ?? 'General').trim() || 'General';
      const scorePercent = Math.max(0, Math.min(100, Number(req.body?.scorePercent ?? 0)));
      const correctCount =
        typeof req.body?.correctCount === 'number' ? req.body.correctCount : undefined;
      const totalCount =
        typeof req.body?.totalCount === 'number' ? req.body.totalCount : undefined;
      const minutesSpent =
        typeof req.body?.minutesSpent === 'number' ? req.body.minutesSpent : undefined;

      const result = await recordQuizCompletion(req.user!.uid, {
        topic,
        subject,
        scorePercent,
        correctCount,
        totalCount,
        minutesSpent,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ai-tools/flashcards', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.uid;
      const topic = String(req.body?.topic ?? '').trim();
      if (!topic) {
        res.status(400).json({ error: 'Please specify a topic for flashcards.' });
        return;
      }
      const count = Math.max(3, Math.min(12, Number(req.body?.count ?? 6)));
      const language = String(req.body?.language ?? 'Auto-detect');
      const [settings, contextText] = await Promise.all([
        getSettings(userId),
        getContextTextForTopic(userId, topic),
      ]);
      const cards = await generateFlashcards({
        topic,
        count,
        language,
        contextText,
        model: settings.llmModel,
      });
      res.json({ cards, grounded: Boolean(contextText) });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ai-tools/study-plan', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.uid;
      const goal = String(req.body?.goal ?? '').trim();
      if (!goal) {
        res.status(400).json({ error: 'Please enter a study goal or upcoming exam.' });
        return;
      }
      const days = Math.max(2, Math.min(14, Number(req.body?.days ?? 5)));
      const [settings, graph, learning] = await Promise.all([
        getSettings(userId),
        getKnowledgeGraph(userId),
        getLearningRecordSummary(userId),
      ]);
      const weakTopics = graph.nodes
        .filter((n) => n.mastery_score < 70)
        .map((n) => `${n.label} (${n.mastery_score}%)`);
      const recentTopics = Array.from(new Set(learning.records.map((r) => r.topic))).slice(0, 10);

      const plan = await generateStudyPlan({
        goal,
        days,
        weakTopics,
        recentTopics,
        model: settings.llmModel,
      });
      res.json({ plan });
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // External Integrations routes (Web URL Ingestion, Obsidian MD, Webhook)
  // =========================================================================
  app.post('/api/integrations/import-url', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const url = String(req.body?.url ?? '').trim();
      if (!url) {
        res.status(400).json({ error: 'Please provide a public article or documentation URL.' });
        return;
      }
      const imported = await ingestWebPageUrl(req.user!.uid, url);
      res.status(201).json(imported);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/integrations/export/markdown', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.uid;
      const [graph, memories, learning, recentTurns] = await Promise.all([
        getKnowledgeGraph(userId),
        listConversationMemories(userId, 50),
        getLearningRecordSummary(userId),
        getRecentMessagesWithSessions(userId, 24),
      ]);

      const lines: string[] = [
        `# EduMate AI — Obsidian & Markdown Study Pack`,
        `Exported: ${new Date().toISOString()}`,
        '',
        `## Knowledge Graph Concepts (${graph.nodes.length})`,
      ];

      for (const n of graph.nodes) {
        lines.push(
          `- **[[${n.label}]]** · Domain: \`${n.domain}\` · Mastery: **${n.mastery_score}%** (${n.status})`
        );
      }

      if (graph.edges.length > 0) {
        const nodeMap = new Map(graph.nodes.map((n) => [n.id, n.label]));
        lines.push('', `### Concept Relationships`);
        for (const e of graph.edges) {
          const src = nodeMap.get(e.source_id);
          const tgt = nodeMap.get(e.target_id);
          if (src && tgt) {
            lines.push(`- [[${src}]] — *${e.relation}* → [[${tgt}]]`);
          }
        }
      }

      lines.push('', `## Remembered Study Facts (${memories.length})`);
      for (const m of memories) {
        lines.push(`- **${m.key_topic}** (${m.fact_type}): ${m.memory_text}`);
      }

      lines.push('', `## Recent Learning Records (${learning.records.length})`);
      for (const r of learning.records.slice(0, 20)) {
        lines.push(
          `- [[${r.topic}]] (${r.vark_style.toUpperCase()} · ${r.language}) — ${new Date(r.created_at).toLocaleDateString()}`
        );
      }

      if (recentTurns.length > 0) {
        lines.push('', `## Recent Study Q&A Highlights`);
        for (const t of recentTurns.slice(0, 12).reverse()) {
          lines.push(
            `### ${t.session_title} (${t.role === 'user' ? 'Student' : 'EduMate AI'})`,
            t.message.slice(0, 900),
            ''
          );
        }
      }

      const markdown = lines.join('\n');
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="edumate-study-pack-${new Date().toISOString().slice(0, 10)}.md"`
      );
      res.send(markdown);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/integrations/webhook', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const config = await getWebhookConfig(req.user!.uid);
      res.json({ config });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/integrations/webhook', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const webhookUrl = String(req.body?.webhookUrl ?? '').trim();
      if (webhookUrl) {
        assertSafePublicHttpUrl(webhookUrl);
      }
      const config = await saveWebhookConfig(req.user!.uid, {
        webhookUrl,
        autoSyncOnStudy: Boolean(req.body?.autoSyncOnStudy),
      });
      res.json({ config });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/integrations/webhook/send', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.uid;
      const config = await getWebhookConfig(userId);
      if (!config.webhookUrl) {
        res.status(400).json({ error: 'Configure and save a webhook URL first.' });
        return;
      }
      const url = assertSafePublicHttpUrl(config.webhookUrl);
      const [stats, graph, learning] = await Promise.all([
        getPipelineStats(userId),
        getKnowledgeGraph(userId),
        getLearningRecordSummary(userId),
      ]);

      const payload = {
        source: 'EduMate AI',
        syncedAt: new Date().toISOString(),
        summary: {
          documentsIndexed: stats.totalDocuments,
          topicsStudied: learning.totalTopicsStudied,
          conceptsTracked: graph.nodes.length,
          masteredConcepts: graph.nodes.filter((n) => n.status === 'mastered').length,
        },
        knowledgeGraph: graph.nodes.slice(0, 30),
        recentTopics: learning.records.slice(0, 10),
      };

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      let statusLabel = 'failed';
      try {
        const resp = await fetch(url.toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        statusLabel = `HTTP ${resp.status} ${resp.ok ? 'OK' : 'Error'}`;
        const updated = await saveWebhookConfig(userId, {
          lastSyncedAt: new Date().toISOString(),
          lastStatus: statusLabel,
        });
        if (!resp.ok) {
          res.status(502).json({
            error: `Webhook endpoint responded with ${statusLabel}.`,
            config: updated,
          });
          return;
        }
        res.json({ ok: true, status: statusLabel, config: updated });
      } finally {
        clearTimeout(timeout);
      }
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // VARK Learning Profile, Progress & Analytics, Notes, Practical Lab & Search
  // =========================================================================
  app.get('/api/progress', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawRange = String(req.query?.range ?? 'weekly');
      const range: ProgressRange =
        rawRange === 'daily' ||
        rawRange === 'weekly' ||
        rawRange === 'monthly' ||
        rawRange === 'all'
          ? rawRange
          : 'weekly';
      const dashboard = await getProgressDashboard(req.user!.uid, range);
      res.json({ dashboard });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/progress/activity', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.uid;
      const rawType = String(req.body?.activityType ?? '');
      const allowedTypes: StudyActivityType[] = [
        'topic_complete',
        'note_studied',
        'quiz_complete',
        'quiz_bonus_80',
        'practical_exercise',
        'revision_session',
        'daily_goal',
      ];
      if (!allowedTypes.includes(rawType as StudyActivityType)) {
        res.status(400).json({ error: 'Invalid study activity type.' });
        return;
      }
      const topic = String(req.body?.topic ?? '').trim();
      if (!topic) {
        res.status(400).json({ error: 'Topic is required to record study progress.' });
        return;
      }
      const subject = String(req.body?.subject ?? 'General').trim() || 'General';
      const minutesSpent = Number(req.body?.minutesSpent ?? 5);
      const varkMode = (req.body?.varkMode as VarkStyle) ?? 'balanced';
      const entityId =
        typeof req.body?.entityId === 'string' && req.body.entityId.trim()
          ? req.body.entityId.trim()
          : undefined;

      const result = await recordStudyActivity(userId, {
        activityType: rawType as StudyActivityType,
        topic,
        subject,
        minutesSpent,
        varkMode,
        entityId,
        metadata:
          req.body?.metadata && typeof req.body.metadata === 'object'
            ? (req.body.metadata as Record<string, unknown>)
            : undefined,
      });

      if (rawType === 'topic_complete' && !result.duplicatePrevented) {
        await upsertKnowledgeNode(userId, {
          label: topic.slice(0, 60),
          domain: subject,
          scoreDelta: 15,
          initialScore: 45,
          sourceType: 'chat',
        }).catch(() => {});
      }

      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/progress/xp-config', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const config = await getXpConfig(req.user!.uid);
      res.json({ config });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/progress/xp-config', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as Partial<XpConfig>;
      const config = await updateXpConfig(req.user!.uid, body);
      res.json({ config });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/progress/ai-analysis', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.uid;
      const [dashboard, graph, learning, settings] = await Promise.all([
        getProgressDashboard(userId, 'all'),
        getKnowledgeGraph(userId),
        getLearningRecordSummary(userId),
        getSettings(userId),
      ]);

      const weakNodes = graph.nodes
        .filter((n) => n.mastery_score < 70)
        .sort((a, b) => a.mastery_score - b.mastery_score)
        .slice(0, 6)
        .map((n) => ({ label: n.label, domain: n.domain, mastery: n.mastery_score }));

      const recentTopics = Array.from(new Set(learning.records.map((r) => r.topic))).slice(0, 10);

      const analysis = await generateAiPerformanceAnalysis({
        snapshot: {
          cumulativeXp: dashboard.cumulativeXp,
          levelTitle: dashboard.level.title,
          metrics: dashboard.metrics,
          subjectPerformance: dashboard.subjectPerformance.map((s) => ({
            subject: s.subject,
            mastery: s.mastery,
            quizAccuracy: s.quizAccuracy,
            studyMinutes: s.studyMinutes,
          })),
          varkActivityCounts: dashboard.varkActivityCounts,
          recentTopics,
          weakNodes,
        },
        model: settings.llmModel,
      });

      res.json({ analysis });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/vark/profile', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const profile = await getVarkProfile(req.user!.uid);
      res.json({ profile });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/vark/questionnaire', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawScores = (req.body?.scores ?? {}) as Partial<VarkScores>;
      const scores: VarkScores = {
        visual: Number(rawScores.visual ?? 25),
        auditory: Number(rawScores.auditory ?? 25),
        reading: Number(rawScores.reading ?? 25),
        kinesthetic: Number(rawScores.kinesthetic ?? 25),
      };
      const answers =
        req.body?.answers && typeof req.body.answers === 'object'
          ? (req.body.answers as Record<string, string>)
          : {};
      const profile = await saveVarkQuestionnaire(req.user!.uid, scores, answers);
      res.json({ profile });
    } catch (err) {
      next(err);
    }
  });

  // Study Notes Workspace (Reading / Writing)
  app.get('/api/notes', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const q = typeof req.query?.q === 'string' ? req.query.q : undefined;
      const notes = await listStudyNotes(req.user!.uid, q);
      res.json({ notes });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/notes', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.uid;
      const title = String(req.body?.title ?? '').trim();
      const content = String(req.body?.content ?? '').trim();
      if (!title || !content) {
        res.status(400).json({ error: 'Note title and content are required.' });
        return;
      }
      const sourceType =
        req.body?.sourceType === 'chat' ||
        req.body?.sourceType === 'document' ||
        req.body?.sourceType === 'summary'
          ? req.body.sourceType
          : 'manual';

      const note = await createStudyNote(userId, {
        title,
        subject: String(req.body?.subject ?? 'General'),
        content,
        sourceType,
        sourceId: typeof req.body?.sourceId === 'string' ? req.body.sourceId : null,
        tags: Array.isArray(req.body?.tags) ? req.body.tags.map(String) : [],
      });

      let xpResult = null;
      if (req.body?.markStudied === true) {
        xpResult = await recordStudyActivity(userId, {
          activityType: 'note_studied',
          topic: note.title,
          subject: note.subject,
          minutesSpent: Math.max(2, Number(req.body?.minutesSpent ?? 5)),
          varkMode: 'reading',
          entityId: note.id,
        });
      }

      res.status(201).json({ note, xpResult });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/notes/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.uid;
      const id = String(req.params.id);
      const markStudied = Boolean(req.body?.markStudied);
      const updated = await updateStudyNote(userId, id, {
        ...(typeof req.body?.title === 'string' ? { title: req.body.title } : {}),
        ...(typeof req.body?.subject === 'string' ? { subject: req.body.subject } : {}),
        ...(typeof req.body?.content === 'string' ? { content: req.body.content } : {}),
        ...(Array.isArray(req.body?.tags) ? { tags: req.body.tags.map(String) } : {}),
        incrementStudied: markStudied,
      });
      if (!updated) {
        res.status(404).json({ error: 'Study note not found.' });
        return;
      }

      let xpResult = null;
      if (markStudied) {
        xpResult = await recordStudyActivity(userId, {
          activityType: 'note_studied',
          topic: updated.title,
          subject: updated.subject,
          minutesSpent: Math.max(2, Number(req.body?.minutesSpent ?? 5)),
          varkMode: 'reading',
          entityId: updated.id,
        });
      }

      res.json({ note: updated, xpResult });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/notes/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      await deleteStudyNote(req.user!.uid, String(req.params.id));
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  // Document & Session Summarization + Export
  app.post('/api/documents/:id/summarize', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.uid;
      const docId = String(req.params.id);
      const doc = await getDocumentById(userId, docId);
      if (!doc) {
        res.status(404).json({ error: 'Document not found.' });
        return;
      }
      const [settings, chunks] = await Promise.all([
        getSettings(userId),
        getChunksByDocument(userId, docId),
      ]);
      let sourceContent = chunks
        .map((c) => `[Page ${c.page_number} · ${c.section_name}]\n${c.chunk_text}`)
        .join('\n\n');
      if (!sourceContent.trim()) {
        sourceContent = await getDocumentPreviewText(userId, docId);
      }
      const language =
        typeof req.body?.language === 'string' && req.body.language.trim()
          ? req.body.language.trim()
          : 'Auto-detect';

      const summary = await generateStructuredSummary({
        title: doc.filename,
        sourceContent,
        language,
        model: settings.llmModel,
      });

      const xpResult = await recordStudyActivity(userId, {
        activityType: 'note_studied',
        topic: doc.filename.replace(/\.[^.]+$/, ''),
        subject: 'Course Notes',
        minutesSpent: 5,
        varkMode: 'reading',
        entityId: doc.id,
      });

      res.json({ summary, xpResult });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/sessions/:id/summarize', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.uid;
      const sessionId = String(req.params.id);
      const session = await getChatSession(userId, sessionId);
      if (!session) {
        res.status(404).json({ error: 'Chat session not found.' });
        return;
      }
      const [settings, messages] = await Promise.all([
        getSettings(userId),
        getSessionMessages(userId, sessionId),
      ]);
      if (messages.length === 0) {
        res.status(400).json({ error: 'Start a conversation before generating a summary.' });
        return;
      }
      const sourceContent = messages
        .map((m) => `${m.role === 'user' ? 'Student' : 'EduMate AI'}: ${m.message}`)
        .join('\n\n');
      const language =
        typeof req.body?.language === 'string' && req.body.language.trim()
          ? req.body.language.trim()
          : session.language ?? 'Auto-detect';

      const summary = await generateStructuredSummary({
        title: session.session_title,
        sourceContent,
        language,
        model: settings.llmModel,
      });

      const xpResult = await recordStudyActivity(userId, {
        activityType: 'note_studied',
        topic: session.session_title,
        subject: 'Study Session',
        minutesSpent: 4,
        varkMode: 'reading',
        entityId: session.id,
      });

      res.json({ summary, xpResult });
    } catch (err) {
      next(err);
    }
  });

  // Unified Search across Messages, Indexed Documents & Notes
  app.get('/api/search', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const q = typeof req.query?.q === 'string' ? req.query.q : '';
      const results = await searchWorkspaceContent(req.user!.uid, q);
      res.json({ results });
    } catch (err) {
      next(err);
    }
  });

  // Kinesthetic Practical Exercise & Code Evaluation
  app.post('/api/ai-tools/exercise', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.uid;
      const topic = String(req.body?.topic ?? '').trim();
      if (!topic) {
        res.status(400).json({ error: 'Please provide a topic for the practical lab.' });
        return;
      }
      const rawLang = String(req.body?.language ?? 'python');
      const language: 'javascript' | 'python' | 'cpp' | 'java' | 'c' | 'scenario' =
        rawLang === 'javascript' ||
        rawLang === 'python' ||
        rawLang === 'cpp' ||
        rawLang === 'java' ||
        rawLang === 'c' ||
        rawLang === 'scenario'
          ? rawLang
          : 'python';

      const [settings, contextText] = await Promise.all([
        getSettings(userId),
        getContextTextForTopic(userId, topic),
      ]);
      const exercise = await generatePracticalExercise({
        topic,
        language,
        contextText,
        model: settings.llmModel,
      });
      res.json({ exercise, grounded: Boolean(contextText) });
    } catch (err) {
      next(err);
    }
  });

  app.post(
    '/api/ai-tools/exercise/evaluate',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const userId = req.user!.uid;
        const title = String(req.body?.title ?? 'Practical Exercise').trim();
        const topic = String(req.body?.topic ?? title).trim();
        const subject = String(req.body?.subject ?? 'Practical Lab').trim() || 'Practical Lab';
        const language = String(req.body?.language ?? 'python').trim();
        const expectedBehavior = String(req.body?.expectedBehavior ?? '').trim();
        const submission = String(req.body?.submission ?? '').trim();
        const executionOutput =
          typeof req.body?.executionOutput === 'string' ? req.body.executionOutput : undefined;
        const entityId =
          typeof req.body?.entityId === 'string' && req.body.entityId.trim()
            ? req.body.entityId.trim()
            : undefined;

        if (!submission) {
          res.status(400).json({ error: 'Please write or enter your solution before evaluating.' });
          return;
        }

        const settings = await getSettings(userId);
        const evaluation = await evaluatePracticalSubmission({
          title,
          language,
          expectedBehavior,
          submission,
          executionOutput,
          model: settings.llmModel,
        });

        let xpResult = null;
        if (evaluation.passed) {
          xpResult = await recordStudyActivity(userId, {
            activityType: 'practical_exercise',
            topic,
            subject,
            minutesSpent: Math.max(5, Number(req.body?.minutesSpent ?? 8)),
            varkMode: 'kinesthetic',
            entityId,
            metadata: { scorePercent: evaluation.scorePercent, language },
          });
          if (!xpResult.duplicatePrevented) {
            await upsertKnowledgeNode(userId, {
              label: topic.slice(0, 60),
              domain: subject,
              scoreDelta: 18,
              initialScore: Math.max(45, Math.round(evaluation.scorePercent * 0.8)),
              sourceType: 'chat',
            }).catch(() => {});
          }
        }

        res.json({ evaluation, xpResult });
      } catch (err) {
        next(err);
      }
    }
  );

  // =========================================================================
  // CSE276 AI Engines (Search Lab, Reasoning, Multi-Agent, ML/DL/SHAP, GenAI)
  // =========================================================================

  const tryPythonFastApi = async <T>(
    endpointPath: string,
    payload: unknown
  ): Promise<T | null> => {
    const rawBase = process.env.PYTHON_AI_BACKEND_URL?.trim();
    if (!rawBase) return null;
    try {
      const parsed = new URL(rawBase);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return null;
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      try {
        const resp = await fetch(new URL(endpointPath, parsed).toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        if (!resp.ok) return null;
        return (await resp.json()) as T;
      } finally {
        clearTimeout(timer);
      }
    } catch {
      return null;
    }
  };

  app.get('/api/ai-lab/default-graph', (_req: Request, res: Response) => {
    res.json({ graph: DEFAULT_CSE276_SEARCH_GRAPH });
  });

  app.post('/api/ai-lab/search', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawAlgo = String(req.body?.algorithm ?? 'astar');
      const algorithm: SearchAlgorithmId =
        rawAlgo === 'bfs' ||
        rawAlgo === 'dfs' ||
        rawAlgo === 'best_first' ||
        rawAlgo === 'astar' ||
        rawAlgo === 'hill_climbing'
          ? rawAlgo
          : 'astar';
      const graph: SearchGraphDefinition =
        req.body?.graph && Array.isArray(req.body.graph.nodes) && Array.isArray(req.body.graph.edges)
          ? req.body.graph
          : DEFAULT_CSE276_SEARCH_GRAPH;
      const startId = String(req.body?.startId ?? graph.nodes[0]?.id ?? 'ai_intro').trim();
      const goalId = String(req.body?.goalId ?? graph.nodes[graph.nodes.length - 1]?.id ?? 'genai_rag').trim();
      const compareAll = req.body?.compareAll !== false;
      const preferPython = Boolean(req.body?.preferPython);

      if (preferPython) {
        const pyRes = await tryPythonFastApi<{ result: unknown; comparison?: unknown }>(
          '/api/python/search',
          { algorithm, graph, start_id: startId, goal_id: goalId, compare_all: compareAll }
        );
        if (pyRes) {
          res.json(pyRes);
          return;
        }
      }

      const result = runSearchAlgorithm(algorithm, graph, startId, goalId);
      const comparison = compareAll ? compareAllSearchAlgorithms(graph, startId, goalId) : [];
      res.json({ result, comparison });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ai-lab/schedule-optimize', (req: Request, res: Response, next: NextFunction) => {
    try {
      const topics = Array.isArray(req.body?.topics) ? req.body.topics : [];
      const dailyHours = Number(req.body?.dailyHours ?? 3);
      const totalDays = Number(req.body?.totalDays ?? 5);
      const scheduleResult = optimizeStudyScheduleHillClimbing({
        topics,
        dailyHours,
        totalDays,
      });
      res.json({ scheduleResult });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ai-lab/heuristic', (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = computeTopicHeuristic({
        mastery: Number(req.body?.mastery ?? 50),
        difficulty: Number(req.body?.difficulty ?? 3),
        examDaysLeft: Number(req.body?.examDaysLeft ?? 7),
        prerequisiteWeight: Number(req.body?.prerequisiteWeight ?? 2),
        quizAccuracy: Number(req.body?.quizAccuracy ?? 60),
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/reasoning/frames', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const graph = await getKnowledgeGraph(req.user!.uid);
      const frames = buildTopicFramesWithMastery(graph.nodes);
      res.json({ frames });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/reasoning/expert-rules', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.uid;
      const [dashboard, graph] = await Promise.all([
        getProgressDashboard(userId, 'weekly'),
        getKnowledgeGraph(userId),
      ]);
      const quizAccuracy =
        req.body?.quizAccuracy !== undefined
          ? Number(req.body.quizAccuracy)
          : dashboard.metrics.quizAccuracy;
      const avgMastery =
        req.body?.masteryScore !== undefined
          ? Number(req.body.masteryScore)
          : graph.nodes.length > 0
            ? Math.round(graph.nodes.reduce((s, n) => s + n.mastery_score, 0) / graph.nodes.length)
            : 50;
      const examDaysLeft = Number(req.body?.examDaysLeft ?? 7);
      const daysSinceLastRevision = Number(req.body?.daysSinceLastRevision ?? 4);
      const weakTopics = Array.isArray(req.body?.weakTopics)
        ? req.body.weakTopics.map(String)
        : graph.nodes.filter((n) => n.mastery_score < 65).map((n) => n.label);
      const strongTopics = Array.isArray(req.body?.strongTopics)
        ? req.body.strongTopics.map(String)
        : graph.nodes.filter((n) => n.mastery_score >= 75).map((n) => n.label);
      const frames = buildTopicFramesWithMastery(graph.nodes);
      const incompletePrerequisites = Array.isArray(req.body?.incompletePrerequisites)
        ? req.body.incompletePrerequisites.map(String)
        : frames.filter((f) => f.prerequisites.length === 0 && f.masteryLevel < 60).map((f) => f.topic);

      const evaluation = evaluateExpertSystem({
        quizAccuracy,
        masteryScore: avgMastery,
        examDaysLeft,
        incompletePrerequisites,
        weakTopics,
        strongTopics,
        daysSinceLastRevision,
      });
      const heuristic = computeTopicHeuristic({
        mastery: avgMastery,
        difficulty: 4,
        examDaysLeft,
        prerequisiteWeight: Math.max(1, incompletePrerequisites.length),
        quizAccuracy: quizAccuracy || 60,
      });

      res.json({ evaluation, heuristic });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/reasoning/propositional', (req: Request, res: Response, next: NextFunction) => {
    try {
      const formula = String(req.body?.formula ?? '(P -> Q) AND (NOT Q -> NOT P)');
      const result = evaluatePropositionalFormula(formula);
      res.json({ result });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid formula.' });
    }
  });

  app.post('/api/reasoning/fol', (req: Request, res: Response, next: NextFunction) => {
    try {
      const facts = Array.isArray(req.body?.facts) ? req.body.facts.map(String) : undefined;
      const rules = Array.isArray(req.body?.rules) ? req.body.rules.map(String) : undefined;
      const query = typeof req.body?.query === 'string' ? req.body.query : undefined;
      const result = runFolInference({ facts, rules, query });
      res.json({ result });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/reasoning/bayes', (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = computeBayesianMastery({
        topic: String(req.body?.topic ?? 'A* Heuristic Search'),
        priorMastery: Number(req.body?.priorMastery ?? 0.5),
        quizPassed: req.body?.quizPassed !== false,
        likelihoodCorrectGivenMastery:
          req.body?.likelihoodCorrectGivenMastery !== undefined
            ? Number(req.body.likelihoodCorrectGivenMastery)
            : undefined,
        likelihoodCorrectGivenNonMastery:
          req.body?.likelihoodCorrectGivenNonMastery !== undefined
            ? Number(req.body.likelihoodCorrectGivenNonMastery)
            : undefined,
      });
      res.json({ result });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/agents/coordinate', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await runAgentCoordinator(req.user!.uid, {
        request: String(req.body?.request ?? 'Analyze my progress and plan next study steps'),
        examDaysLeft: req.body?.examDaysLeft !== undefined ? Number(req.body.examDaysLeft) : undefined,
        dailyHours: req.body?.dailyHours !== undefined ? Number(req.body.dailyHours) : undefined,
      });
      res.json({ result });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/agents/simulate', (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawArch = String(req.body?.architecture ?? 'utility_based');
      const architecture: AgentArchitectureType =
        rawArch === 'simple_reflex' ||
        rawArch === 'model_based_reflex' ||
        rawArch === 'goal_based' ||
        rawArch === 'utility_based' ||
        rawArch === 'learning_agent'
          ? rawArch
          : 'utility_based';
      const result = simulateAgentArchitecture({
        architecture,
        quizScore: Number(req.body?.quizScore ?? 55),
        mastery: Number(req.body?.mastery ?? 58),
        examDaysLeft: Number(req.body?.examDaysLeft ?? 6),
        hoursAvailable: Number(req.body?.hoursAvailable ?? 2.5),
        consecutiveFailures:
          req.body?.consecutiveFailures !== undefined
            ? Number(req.body.consecutiveFailures)
            : undefined,
      });
      res.json({ result });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ml/supervised', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const payload = {
        studyHours: Number(req.body?.studyHours ?? 6),
        prevQuizScore: Number(req.body?.prevQuizScore ?? 68),
        topicsCompleted: Number(req.body?.topicsCompleted ?? 4),
        revisionFrequency: Number(req.body?.revisionFrequency ?? 3),
        quizAccuracy: Number(req.body?.quizAccuracy ?? 70),
      };
      if (req.body?.preferPython) {
        const pyRes = await tryPythonFastApi<{ result: unknown }>('/api/python/ml/supervised', payload);
        if (pyRes) {
          res.json(pyRes);
          return;
        }
      }
      const result = await trainAndPredictSupervised(req.user!.uid, payload);
      res.json({ result });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ml/kmeans', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const k = Number(req.body?.k ?? 3);
      const result = await runKMeansClustering(req.user!.uid, k);
      res.json({ result });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ml/qlearning', (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = runQLearningDemo({
        episodes: req.body?.episodes !== undefined ? Number(req.body.episodes) : undefined,
        alpha: req.body?.alpha !== undefined ? Number(req.body.alpha) : undefined,
        gamma: req.body?.gamma !== undefined ? Number(req.body.gamma) : undefined,
        epsilon: req.body?.epsilon !== undefined ? Number(req.body.epsilon) : undefined,
      });
      res.json({ result });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ml/neural-net', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawAct = String(req.body?.activation ?? 'tanh');
      const activation: 'relu' | 'tanh' | 'sigmoid' =
        rawAct === 'relu' || rawAct === 'sigmoid' || rawAct === 'tanh' ? rawAct : 'tanh';
      const payload = {
        studyHours: Number(req.body?.studyHours ?? 6),
        prevQuizScore: Number(req.body?.prevQuizScore ?? 68),
        topicsCompleted: Number(req.body?.topicsCompleted ?? 4),
        revisionFrequency: Number(req.body?.revisionFrequency ?? 3),
        quizAccuracy: Number(req.body?.quizAccuracy ?? 70),
        epochs: req.body?.epochs !== undefined ? Number(req.body.epochs) : undefined,
        learningRate: req.body?.learningRate !== undefined ? Number(req.body.learningRate) : undefined,
        activation,
      };
      if (req.body?.preferPython) {
        const pyRes = await tryPythonFastApi<{ result: unknown }>('/api/python/ml/neural-net', payload);
        if (pyRes) {
          res.json(pyRes);
          return;
        }
      }
      const result = trainAndPredictNeuralNet(payload);
      res.json({ result });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/prompts/compare', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.uid;
      const topic = String(req.body?.topic ?? 'Explain A* Search Algorithm').trim();
      const allowed: PromptTechniqueId[] = [
        'zero_shot',
        'few_shot',
        'role_based',
        'context_rag',
        'structured_json',
        'task_decomposition',
      ];
      const rawTechs = Array.isArray(req.body?.techniques) ? req.body.techniques : ['zero_shot', 'few_shot', 'role_based', 'context_rag'];
      const techniques = rawTechs
        .map(String)
        .filter((t: string): t is PromptTechniqueId => allowed.includes(t as PromptTechniqueId));
      const finalTechs = techniques.length > 0 ? techniques : (['zero_shot', 'few_shot', 'role_based', 'context_rag'] as PromptTechniqueId[]);
      const contextText = finalTechs.includes('context_rag')
        ? await getContextTextForTopic(userId, topic)
        : undefined;
      const results = await runPromptEngineeringComparison({
        topic,
        techniques: finalTechs,
        contextText,
      });
      res.json({ results });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/integrations/ollama', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const prompt = String(req.body?.prompt ?? '').trim();
      if (!prompt) {
        res.status(400).json({ error: 'Please provide a prompt to test Ollama.' });
        return;
      }
      const model = typeof req.body?.model === 'string' ? req.body.model : undefined;
      const result = await runOllamaLocalPrompt({ prompt, model });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/system/backends', async (_req: Request, res: Response) => {
    const pyUrlRaw = process.env.PYTHON_AI_BACKEND_URL?.trim() || null;
    const ollamaUrlRaw = process.env.OLLAMA_BASE_URL?.trim() || null;
    let pythonReachable = false;
    if (pyUrlRaw) {
      try {
        const u = new URL(pyUrlRaw);
        if (u.protocol === 'http:' || u.protocol === 'https:') {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 1500);
          try {
            const r = await fetch(new URL('/health', u).toString(), { signal: ctrl.signal });
            pythonReachable = r.ok;
          } finally {
            clearTimeout(t);
          }
        }
      } catch {
        pythonReachable = false;
      }
    }
    res.json({
      typescriptAiEngine: true,
      sqlitePersistence: true,
      geminiConfigured: isGeminiConfigured(),
      pythonFastApiConfigured: Boolean(pyUrlRaw),
      pythonFastApiReachable: pythonReachable,
      ollamaConfigured: Boolean(ollamaUrlRaw),
      ollamaModel: process.env.OLLAMA_MODEL?.trim() || 'llama3.2',
    });
  });

  // Friendly JSON error handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    const status = (err as Error & { statusCode?: number }).statusCode ?? 500;
    const message = err.message || 'An unexpected server error occurred.';
    res.status(status).json({ error: message });
  });

  // Vite dev middleware or production static assets
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EduMate AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EduMate AI server:', err);
  process.exit(1);
});
