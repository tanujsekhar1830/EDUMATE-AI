import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import initSqlJs, { Database } from 'sql.js';
import {
  AppSettings,
  ChatMessageRecord,
  ChatMode,
  ChatSessionRecord,
  CitationRecord,
  ConversationMemoryRecord,
  DocumentChunkRecord,
  DocumentRecord,
  EvaluationResultRecord,
  IntegrationWebhookConfig,
  KnowledgeEdgeRecord,
  KnowledgeGraphPayload,
  KnowledgeNodeRecord,
  LearningRecordEntry,
  LearningRecordSummary,
  MasteryStatus,
  MessageFeedback,
  StudyMode,
  VarkStyle,
  VideoLectureRecord,
} from '../types.js';

const STORAGE_DIR = path.resolve(process.cwd(), 'storage');
const UPLOADS_DIR = path.join(STORAGE_DIR, 'uploads');
const DB_PATH = path.join(STORAGE_DIR, 'edumate.db');

export const DEFAULT_SETTINGS: AppSettings = {
  llmModel: 'gemini-4-hydrogen',
  embeddingModel: 'gemini-embedding-2',
  topK: 5,
  similarityThreshold: 0.62,
  chunkSize: 800,
  chunkOverlap: 150,
  chunkingStrategy: 'section_aware',
  theme: 'dark',
  memoryEnabled: true,
};

let dbInstance: Database | null = null;
let persistTimer: NodeJS.Timeout | null = null;
let persistInFlight: Promise<void> | null = null;
let persistDirty = false;
let exitHooksRegistered = false;

function ensureDirectories() {
  if (!fs.existsSync(STORAGE_DIR)) {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

export function getUploadsDir(): string {
  ensureDirectories();
  return UPLOADS_DIR;
}

export function queryAll<T = Record<string, unknown>>(
  db: Database,
  sql: string,
  params: (string | number | null)[] = []
): T[] {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows: T[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as T);
  }
  stmt.free();
  return rows;
}

export function queryOne<T = Record<string, unknown>>(
  db: Database,
  sql: string,
  params: (string | number | null)[] = []
): T | null {
  const rows = queryAll<T>(db, sql, params);
  return rows[0] ?? null;
}

function hasColumn(db: Database, table: string, col: string): boolean {
  const info = queryAll<{ name: string }>(db, `PRAGMA table_info(${table})`);
  return info.some((r) => r.name === col);
}

export function flushDbSync() {
  if (!dbInstance || !persistDirty) return;
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  ensureDirectories();
  const data = dbInstance.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
  persistDirty = false;
}

async function flushDbAsync() {
  if (!dbInstance || !persistDirty) return;
  if (persistInFlight) return persistInFlight;
  persistInFlight = (async () => {
    try {
      while (persistDirty && dbInstance) {
        persistDirty = false;
        ensureDirectories();
        const data = dbInstance.export();
        await fs.promises.writeFile(DB_PATH, Buffer.from(data));
      }
    } finally {
      persistInFlight = null;
    }
  })();
  return persistInFlight;
}

function registerExitHooks() {
  if (exitHooksRegistered) return;
  exitHooksRegistered = true;
  process.once('beforeExit', () => flushDbSync());
  process.once('SIGINT', () => {
    flushDbSync();
    process.exit(0);
  });
  process.once('SIGTERM', () => {
    flushDbSync();
    process.exit(0);
  });
}

export async function getDb(): Promise<Database> {
  if (dbInstance) return dbInstance;

  ensureDirectories();
  const SQL = await initSqlJs({
    locateFile: (file: string) =>
      path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', file),
    useOldExtensionFunctions: false,
  });

  if (fs.existsSync(DB_PATH)) {
    const buffer = fs.readFileSync(DB_PATH);
    dbInstance = new SQL.Database(buffer);
  } else {
    dbInstance = new SQL.Database();
  }

  dbInstance.run('PRAGMA foreign_keys = ON;');
  createSchema(dbInstance);
  registerExitHooks();
  persistDirty = true;
  flushDbSync();
  return dbInstance;
}

export function persistDb() {
  if (!dbInstance) return;
  persistDirty = true;
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void flushDbAsync();
  }, 120);
}

function createSchema(db: Database) {
  db.run(`
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT 'legacy',
      filename TEXT NOT NULL,
      original_filename TEXT NOT NULL,
      file_hash TEXT NOT NULL,
      file_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      upload_timestamp TEXT NOT NULL,
      processing_status TEXT NOT NULL,
      total_pages INTEGER NOT NULL DEFAULT 0,
      total_chunks INTEGER NOT NULL DEFAULT 0,
      storage_path TEXT NOT NULL,
      UNIQUE(user_id, file_hash)
    );

    CREATE TABLE IF NOT EXISTS document_chunks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT 'legacy',
      document_id TEXT NOT NULL,
      document_name TEXT NOT NULL,
      chunk_index INTEGER NOT NULL,
      chunk_text TEXT NOT NULL,
      page_number INTEGER NOT NULL DEFAULT 1,
      section_name TEXT NOT NULL DEFAULT 'General',
      embedding_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chat_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT 'legacy',
      session_title TEXT NOT NULL,
      study_mode TEXT NOT NULL DEFAULT 'standard',
      chat_mode TEXT NOT NULL DEFAULT 'open_ai',
      vark_style TEXT NOT NULL DEFAULT 'balanced',
      language TEXT NOT NULL DEFAULT 'Auto-detect',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      role TEXT NOT NULL,
      message TEXT NOT NULL,
      answerable INTEGER NOT NULL DEFAULT 1,
      confidence TEXT NOT NULL DEFAULT 'high',
      study_mode TEXT NOT NULL DEFAULT 'standard',
      chat_mode TEXT NOT NULL DEFAULT 'open_ai',
      vark_style TEXT NOT NULL DEFAULT 'balanced',
      language TEXT NOT NULL DEFAULT 'Auto-detect',
      retrieval_latency_ms INTEGER NOT NULL DEFAULT 0,
      generation_latency_ms INTEGER NOT NULL DEFAULT 0,
      feedback TEXT DEFAULT NULL,
      attachment_names_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS session_documents (
      session_id TEXT NOT NULL,
      document_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      attached_at TEXT NOT NULL,
      PRIMARY KEY (session_id, document_id),
      FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS citations (
      id TEXT PRIMARY KEY,
      message_id TEXT NOT NULL,
      document_id TEXT NOT NULL,
      document_name TEXT NOT NULL,
      chunk_id TEXT NOT NULL,
      page_number INTEGER NOT NULL,
      section_name TEXT NOT NULL,
      similarity_score REAL NOT NULL,
      supporting_text TEXT NOT NULL,
      FOREIGN KEY (message_id) REFERENCES chat_messages(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS video_lectures (
      id TEXT PRIMARY KEY,
      message_id TEXT NOT NULL,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      source TEXT NOT NULL,
      vark_tip TEXT NOT NULL,
      vark_style TEXT NOT NULL DEFAULT 'balanced',
      created_at TEXT NOT NULL,
      FOREIGN KEY (message_id) REFERENCES chat_messages(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS learning_records (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT 'legacy',
      session_id TEXT NOT NULL,
      session_title TEXT NOT NULL,
      message_id TEXT NOT NULL,
      topic TEXT NOT NULL,
      chat_mode TEXT NOT NULL,
      vark_style TEXT NOT NULL,
      study_mode TEXT NOT NULL,
      language TEXT NOT NULL,
      answerable INTEGER NOT NULL DEFAULT 1,
      citation_count INTEGER NOT NULL DEFAULT 0,
      video_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS evaluation_results (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT 'legacy',
      run_id TEXT NOT NULL,
      strategy_name TEXT NOT NULL,
      chunk_size INTEGER NOT NULL,
      chunk_overlap INTEGER NOT NULL,
      question TEXT NOT NULL,
      category TEXT NOT NULL,
      expected_answerable INTEGER NOT NULL,
      answerable INTEGER NOT NULL,
      retrieval_relevance REAL NOT NULL,
      citation_accuracy REAL NOT NULL,
      groundedness REAL NOT NULL,
      latency_ms INTEGER NOT NULL,
      generated_answer TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_settings (
      user_id TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      PRIMARY KEY (user_id, key)
    );

    CREATE TABLE IF NOT EXISTS conversation_memories (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT 'legacy',
      session_id TEXT NOT NULL,
      fact_type TEXT NOT NULL DEFAULT 'study_fact',
      key_topic TEXT NOT NULL,
      memory_text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS knowledge_nodes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT 'legacy',
      label TEXT NOT NULL COLLATE NOCASE,
      domain TEXT NOT NULL DEFAULT 'General',
      mastery_score INTEGER NOT NULL DEFAULT 25,
      status TEXT NOT NULL DEFAULT 'learning',
      interactions_count INTEGER NOT NULL DEFAULT 1,
      source_type TEXT NOT NULL DEFAULT 'chat',
      last_studied_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, label)
    );

    CREATE TABLE IF NOT EXISTS knowledge_edges (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT 'legacy',
      source_id TEXT NOT NULL,
      target_id TEXT NOT NULL,
      relation TEXT NOT NULL DEFAULT 'relates_to',
      created_at TEXT NOT NULL,
      FOREIGN KEY (source_id) REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
      FOREIGN KEY (target_id) REFERENCES knowledge_nodes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_integrations (
      user_id TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      PRIMARY KEY (user_id, key)
    );

    CREATE TABLE IF NOT EXISTS study_activities (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      activity_type TEXT NOT NULL,
      dedupe_key TEXT DEFAULT NULL,
      topic TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT 'General',
      xp_awarded INTEGER NOT NULL DEFAULT 0,
      minutes_spent INTEGER NOT NULL DEFAULT 0,
      vark_mode TEXT NOT NULL DEFAULT 'balanced',
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quiz_attempts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      topic TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT 'General',
      score_percent INTEGER NOT NULL,
      correct_count INTEGER NOT NULL,
      total_count INTEGER NOT NULL,
      xp_awarded INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS study_notes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT 'General',
      content TEXT NOT NULL,
      source_type TEXT NOT NULL DEFAULT 'manual',
      source_id TEXT DEFAULT NULL,
      tags_json TEXT NOT NULL DEFAULT '[]',
      studied_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vark_profiles (
      user_id TEXT PRIMARY KEY,
      visual_score INTEGER NOT NULL DEFAULT 25,
      auditory_score INTEGER NOT NULL DEFAULT 25,
      reading_score INTEGER NOT NULL DEFAULT 25,
      kinesthetic_score INTEGER NOT NULL DEFAULT 25,
      questionnaire_completed INTEGER NOT NULL DEFAULT 0,
      answers_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS xp_configs (
      user_id TEXT PRIMARY KEY,
      config_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Safe incremental column migrations for pre-existing databases
  const safeAlter = (sql: string) => {
    try {
      db.run(sql);
    } catch {
      // already exists
    }
  };

  if (!hasColumn(db, 'documents', 'user_id')) {
    // Rebuild documents table to replace old global UNIQUE(file_hash) with UNIQUE(user_id, file_hash)
    db.run('PRAGMA foreign_keys = OFF;');
    db.run(`
      CREATE TABLE documents_new (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL DEFAULT 'legacy',
        filename TEXT NOT NULL,
        original_filename TEXT NOT NULL,
        file_hash TEXT NOT NULL,
        file_type TEXT NOT NULL,
        file_size INTEGER NOT NULL,
        upload_timestamp TEXT NOT NULL,
        processing_status TEXT NOT NULL,
        total_pages INTEGER NOT NULL DEFAULT 0,
        total_chunks INTEGER NOT NULL DEFAULT 0,
        storage_path TEXT NOT NULL,
        UNIQUE(user_id, file_hash)
      );
      INSERT INTO documents_new (id, user_id, filename, original_filename, file_hash, file_type, file_size, upload_timestamp, processing_status, total_pages, total_chunks, storage_path)
      SELECT id, 'legacy', filename, original_filename, file_hash, file_type, file_size, upload_timestamp, processing_status, total_pages, total_chunks, storage_path FROM documents;
      DROP TABLE documents;
      ALTER TABLE documents_new RENAME TO documents;
    `);
    db.run('PRAGMA foreign_keys = ON;');
  }

  if (!hasColumn(db, 'knowledge_nodes', 'user_id')) {
    db.run('PRAGMA foreign_keys = OFF;');
    db.run(`
      CREATE TABLE knowledge_nodes_new (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL DEFAULT 'legacy',
        label TEXT NOT NULL COLLATE NOCASE,
        domain TEXT NOT NULL DEFAULT 'General',
        mastery_score INTEGER NOT NULL DEFAULT 25,
        status TEXT NOT NULL DEFAULT 'learning',
        interactions_count INTEGER NOT NULL DEFAULT 1,
        source_type TEXT NOT NULL DEFAULT 'chat',
        last_studied_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(user_id, label)
      );
      INSERT INTO knowledge_nodes_new (id, user_id, label, domain, mastery_score, status, interactions_count, source_type, last_studied_at, created_at)
      SELECT id, 'legacy', label, domain, mastery_score, status, interactions_count, source_type, last_studied_at, created_at FROM knowledge_nodes;
      DROP TABLE knowledge_nodes;
      ALTER TABLE knowledge_nodes_new RENAME TO knowledge_nodes;
    `);
    db.run('PRAGMA foreign_keys = ON;');
  }

  safeAlter("ALTER TABLE document_chunks ADD COLUMN user_id TEXT NOT NULL DEFAULT 'legacy';");
  safeAlter("ALTER TABLE chat_sessions ADD COLUMN user_id TEXT NOT NULL DEFAULT 'legacy';");
  safeAlter("ALTER TABLE chat_sessions ADD COLUMN chat_mode TEXT NOT NULL DEFAULT 'open_ai';");
  safeAlter("ALTER TABLE chat_sessions ADD COLUMN vark_style TEXT NOT NULL DEFAULT 'balanced';");
  safeAlter("ALTER TABLE chat_sessions ADD COLUMN language TEXT NOT NULL DEFAULT 'Auto-detect';");
  safeAlter("ALTER TABLE chat_messages ADD COLUMN chat_mode TEXT NOT NULL DEFAULT 'open_ai';");
  safeAlter("ALTER TABLE chat_messages ADD COLUMN vark_style TEXT NOT NULL DEFAULT 'balanced';");
  safeAlter("ALTER TABLE chat_messages ADD COLUMN language TEXT NOT NULL DEFAULT 'Auto-detect';");
  safeAlter('ALTER TABLE chat_messages ADD COLUMN feedback TEXT DEFAULT NULL;');
  safeAlter("ALTER TABLE chat_messages ADD COLUMN attachment_names_json TEXT NOT NULL DEFAULT '[]';");
  safeAlter("ALTER TABLE learning_records ADD COLUMN user_id TEXT NOT NULL DEFAULT 'legacy';");
  safeAlter("ALTER TABLE evaluation_results ADD COLUMN user_id TEXT NOT NULL DEFAULT 'legacy';");
  safeAlter("ALTER TABLE conversation_memories ADD COLUMN user_id TEXT NOT NULL DEFAULT 'legacy';");
  safeAlter("ALTER TABLE knowledge_edges ADD COLUMN user_id TEXT NOT NULL DEFAULT 'legacy';");

  // Create indexes AFTER column migrations so pre-existing databases never error
  db.run(`
    CREATE INDEX IF NOT EXISTS idx_docs_user ON documents(user_id);
    CREATE INDEX IF NOT EXISTS idx_chunks_document ON document_chunks(document_id);
    CREATE INDEX IF NOT EXISTS idx_chunks_user ON document_chunks(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON chat_sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_messages_session ON chat_messages(session_id);
    CREATE INDEX IF NOT EXISTS idx_citations_message ON citations(message_id);
    CREATE INDEX IF NOT EXISTS idx_videos_message ON video_lectures(message_id);
    CREATE INDEX IF NOT EXISTS idx_learning_records_user ON learning_records(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_memories_user ON conversation_memories(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_knodes_user ON knowledge_nodes(user_id);
    CREATE INDEX IF NOT EXISTS idx_kedges_user ON knowledge_edges(user_id);
    CREATE INDEX IF NOT EXISTS idx_eval_user ON evaluation_results(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_study_activities_user ON study_activities(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_study_activities_dedupe ON study_activities(user_id, dedupe_key);
    CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user ON quiz_attempts(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_study_notes_user ON study_notes(user_id, updated_at);
  `);
}

// =========================================================================
// Per-User Settings
// =========================================================================

export async function getSettings(userId: string): Promise<AppSettings> {
  const db = await getDb();
  const rows = queryAll<{ key: string; value: string }>(
    db,
    'SELECT key, value FROM user_settings WHERE user_id = ?',
    [userId]
  );
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    llmModel: map.get('llmModel') ?? DEFAULT_SETTINGS.llmModel,
    embeddingModel: map.get('embeddingModel') ?? DEFAULT_SETTINGS.embeddingModel,
    topK: Number(map.get('topK') ?? DEFAULT_SETTINGS.topK),
    similarityThreshold: Number(
      map.get('similarityThreshold') ?? DEFAULT_SETTINGS.similarityThreshold
    ),
    chunkSize: Number(map.get('chunkSize') ?? DEFAULT_SETTINGS.chunkSize),
    chunkOverlap: Number(map.get('chunkOverlap') ?? DEFAULT_SETTINGS.chunkOverlap),
    chunkingStrategy:
      (map.get('chunkingStrategy') as AppSettings['chunkingStrategy']) ??
      DEFAULT_SETTINGS.chunkingStrategy,
    theme: (map.get('theme') as AppSettings['theme']) ?? DEFAULT_SETTINGS.theme,
    memoryEnabled:
      map.has('memoryEnabled')
        ? map.get('memoryEnabled') === 'true'
        : DEFAULT_SETTINGS.memoryEnabled,
  };
}

export async function updateSettings(
  userId: string,
  partial: Partial<AppSettings>
): Promise<AppSettings> {
  const db = await getDb();
  const current = await getSettings(userId);
  const merged: AppSettings = { ...current, ...partial };
  const entries = Object.entries(merged) as [keyof AppSettings, string | number | boolean][];
  for (const [k, v] of entries) {
    db.run(
      `INSERT INTO user_settings (user_id, key, value) VALUES (?, ?, ?)
       ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value`,
      [userId, k, String(v)]
    );
  }
  persistDb();
  return merged;
}

// =========================================================================
// Documents & Chunks (User-Scoped)
// =========================================================================

export async function findDocumentByHash(
  userId: string,
  fileHash: string
): Promise<DocumentRecord | null> {
  const db = await getDb();
  return queryOne<DocumentRecord>(
    db,
    'SELECT * FROM documents WHERE user_id = ? AND file_hash = ?',
    [userId, fileHash]
  );
}

export async function getDocumentById(
  userId: string,
  id: string
): Promise<DocumentRecord | null> {
  const db = await getDb();
  return queryOne<DocumentRecord>(
    db,
    'SELECT * FROM documents WHERE user_id = ? AND id = ?',
    [userId, id]
  );
}

export async function listDocuments(userId: string): Promise<DocumentRecord[]> {
  const db = await getDb();
  return queryAll<DocumentRecord>(
    db,
    'SELECT * FROM documents WHERE user_id = ? ORDER BY upload_timestamp DESC',
    [userId]
  );
}

export async function insertDocument(userId: string, doc: DocumentRecord): Promise<void> {
  const db = await getDb();
  db.run(
    `INSERT INTO documents (
      id, user_id, filename, original_filename, file_hash, file_type, file_size,
      upload_timestamp, processing_status, total_pages, total_chunks, storage_path
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      doc.id,
      userId,
      doc.filename,
      doc.original_filename,
      doc.file_hash,
      doc.file_type,
      doc.file_size,
      doc.upload_timestamp,
      doc.processing_status,
      doc.total_pages,
      doc.total_chunks,
      doc.storage_path,
    ]
  );
  persistDb();
}

export async function updateDocumentCounts(
  userId: string,
  documentId: string,
  totalPages: number,
  totalChunks: number,
  status: DocumentRecord['processing_status']
): Promise<void> {
  const db = await getDb();
  db.run(
    'UPDATE documents SET total_pages = ?, total_chunks = ?, processing_status = ? WHERE id = ? AND user_id = ?',
    [totalPages, totalChunks, status, documentId, userId]
  );
  persistDb();
}

export async function deleteDocument(
  userId: string,
  documentId: string
): Promise<DocumentRecord | null> {
  const db = await getDb();
  const doc = await getDocumentById(userId, documentId);
  if (!doc) return null;
  db.run('DELETE FROM session_documents WHERE document_id = ? AND user_id = ?', [
    documentId,
    userId,
  ]);
  db.run('DELETE FROM document_chunks WHERE document_id = ? AND user_id = ?', [
    documentId,
    userId,
  ]);
  db.run('DELETE FROM documents WHERE id = ? AND user_id = ?', [documentId, userId]);
  persistDb();
  return doc;
}

export async function insertChunks(
  userId: string,
  chunks: DocumentChunkRecord[]
): Promise<void> {
  const db = await getDb();
  db.run('BEGIN TRANSACTION;');
  try {
    for (const c of chunks) {
      db.run(
        `INSERT INTO document_chunks (
          id, user_id, document_id, document_name, chunk_index, chunk_text,
          page_number, section_name, embedding_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          c.id,
          userId,
          c.document_id,
          c.document_name,
          c.chunk_index,
          c.chunk_text,
          c.page_number,
          c.section_name,
          JSON.stringify(c.embedding),
          c.created_at,
        ]
      );
    }
    db.run('COMMIT;');
  } catch (err) {
    db.run('ROLLBACK;');
    throw err;
  }
  persistDb();
}

export async function deleteChunksByDocument(
  userId: string,
  documentId: string
): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM document_chunks WHERE document_id = ? AND user_id = ?', [
    documentId,
    userId,
  ]);
  persistDb();
}

export async function getAllChunks(userId: string): Promise<DocumentChunkRecord[]> {
  const db = await getDb();
  const rows = queryAll<{
    id: string;
    user_id: string;
    document_id: string;
    document_name: string;
    chunk_index: number;
    chunk_text: string;
    page_number: number;
    section_name: string;
    embedding_json: string;
    created_at: string;
  }>(
    db,
    'SELECT * FROM document_chunks WHERE user_id = ? ORDER BY document_id, chunk_index ASC',
    [userId]
  );

  return rows.map((r) => ({
    id: r.id,
    user_id: r.user_id,
    document_id: r.document_id,
    document_name: r.document_name,
    chunk_index: r.chunk_index,
    chunk_text: r.chunk_text,
    page_number: r.page_number,
    section_name: r.section_name,
    embedding: JSON.parse(r.embedding_json) as number[],
    created_at: r.created_at,
  }));
}

export async function getChunksByDocument(
  userId: string,
  documentId: string
): Promise<Omit<DocumentChunkRecord, 'embedding'>[]> {
  const db = await getDb();
  return queryAll(
    db,
    `SELECT id, document_id, document_name, chunk_index, chunk_text, page_number, section_name, created_at
     FROM document_chunks WHERE user_id = ? AND document_id = ? ORDER BY chunk_index ASC`,
    [userId, documentId]
  );
}

export async function attachDocumentToSession(
  userId: string,
  sessionId: string,
  documentId: string
): Promise<void> {
  const db = await getDb();
  const sess = await getChatSession(userId, sessionId);
  const doc = await getDocumentById(userId, documentId);
  if (!sess || !doc) return;
  db.run(
    `INSERT OR IGNORE INTO session_documents (session_id, document_id, user_id, attached_at)
     VALUES (?, ?, ?, ?)`,
    [sessionId, documentId, userId, new Date().toISOString()]
  );
  persistDb();
}

export async function getSessionDocumentIds(
  userId: string,
  sessionId: string
): Promise<string[]> {
  const db = await getDb();
  const rows = queryAll<{ document_id: string }>(
    db,
    'SELECT document_id FROM session_documents WHERE user_id = ? AND session_id = ? ORDER BY attached_at DESC',
    [userId, sessionId]
  );
  return rows.map((r) => r.document_id);
}

// =========================================================================
// Chat Sessions & Messages (User-Scoped)
// =========================================================================

export async function listChatSessions(userId: string): Promise<ChatSessionRecord[]> {
  const db = await getDb();
  return queryAll<ChatSessionRecord>(
    db,
    `SELECT s.*,
      (SELECT COUNT(*) FROM chat_messages m WHERE m.session_id = s.id) as message_count,
      (SELECT m.message FROM chat_messages m WHERE m.session_id = s.id ORDER BY m.created_at DESC LIMIT 1) as last_message
     FROM chat_sessions s
     WHERE s.user_id = ?
     ORDER BY s.updated_at DESC`,
    [userId]
  );
}

export async function getChatSession(
  userId: string,
  sessionId: string
): Promise<ChatSessionRecord | null> {
  const db = await getDb();
  return queryOne<ChatSessionRecord>(
    db,
    'SELECT * FROM chat_sessions WHERE id = ? AND user_id = ?',
    [sessionId, userId]
  );
}

export async function createChatSession(
  userId: string,
  id: string,
  title: string,
  studyMode: StudyMode = 'standard',
  chatMode: ChatMode = 'open_ai',
  varkStyle: VarkStyle = 'balanced',
  language = 'Auto-detect'
): Promise<ChatSessionRecord> {
  const db = await getDb();
  const now = new Date().toISOString();
  db.run(
    'INSERT INTO chat_sessions (id, user_id, session_title, study_mode, chat_mode, vark_style, language, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [id, userId, title, studyMode, chatMode, varkStyle, language, now, now]
  );
  persistDb();
  return {
    id,
    user_id: userId,
    session_title: title,
    study_mode: studyMode,
    chat_mode: chatMode,
    vark_style: varkStyle,
    language,
    created_at: now,
    updated_at: now,
    message_count: 0,
    last_message: '',
  };
}

export async function updateChatSessionTitle(
  userId: string,
  sessionId: string,
  title: string
): Promise<void> {
  const db = await getDb();
  db.run(
    'UPDATE chat_sessions SET session_title = ?, updated_at = ? WHERE id = ? AND user_id = ?',
    [title.slice(0, 80), new Date().toISOString(), sessionId, userId]
  );
  persistDb();
}

export async function updateChatSessionPreferences(
  userId: string,
  sessionId: string,
  updates: {
    sessionTitle?: string;
    studyMode?: StudyMode;
    chatMode?: ChatMode;
    varkStyle?: VarkStyle;
    language?: string;
  }
): Promise<ChatSessionRecord | null> {
  const db = await getDb();
  const current = await getChatSession(userId, sessionId);
  if (!current) return null;
  const now = new Date().toISOString();
  const nextTitle = updates.sessionTitle?.trim()
    ? updates.sessionTitle.trim().slice(0, 80)
    : current.session_title;
  const nextStudy = updates.studyMode ?? current.study_mode;
  const nextChat = updates.chatMode ?? current.chat_mode ?? 'open_ai';
  const nextVark = updates.varkStyle ?? current.vark_style ?? 'balanced';
  const nextLang = updates.language?.trim()
    ? updates.language.trim()
    : current.language ?? 'Auto-detect';

  db.run(
    'UPDATE chat_sessions SET session_title = ?, study_mode = ?, chat_mode = ?, vark_style = ?, language = ?, updated_at = ? WHERE id = ? AND user_id = ?',
    [nextTitle, nextStudy, nextChat, nextVark, nextLang, now, sessionId, userId]
  );
  persistDb();
  return getChatSession(userId, sessionId);
}

export async function touchChatSession(
  userId: string,
  sessionId: string,
  studyMode?: StudyMode,
  chatMode?: ChatMode,
  varkStyle?: VarkStyle,
  language?: string
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  const current = await getChatSession(userId, sessionId);
  if (!current) return;
  db.run(
    'UPDATE chat_sessions SET updated_at = ?, study_mode = ?, chat_mode = ?, vark_style = ?, language = ? WHERE id = ? AND user_id = ?',
    [
      now,
      studyMode ?? current.study_mode,
      chatMode ?? current.chat_mode ?? 'open_ai',
      varkStyle ?? current.vark_style ?? 'balanced',
      language ?? current.language ?? 'Auto-detect',
      sessionId,
      userId,
    ]
  );
  persistDb();
}

export async function deleteChatSession(userId: string, sessionId: string): Promise<void> {
  const db = await getDb();
  const sess = await getChatSession(userId, sessionId);
  if (!sess) return;
  db.run('DELETE FROM session_documents WHERE session_id = ? AND user_id = ?', [
    sessionId,
    userId,
  ]);
  db.run(
    'DELETE FROM video_lectures WHERE message_id IN (SELECT id FROM chat_messages WHERE session_id = ?)',
    [sessionId]
  );
  db.run(
    'DELETE FROM citations WHERE message_id IN (SELECT id FROM chat_messages WHERE session_id = ?)',
    [sessionId]
  );
  db.run('DELETE FROM learning_records WHERE session_id = ? AND user_id = ?', [
    sessionId,
    userId,
  ]);
  db.run('DELETE FROM chat_messages WHERE session_id = ?', [sessionId]);
  db.run('DELETE FROM chat_sessions WHERE id = ? AND user_id = ?', [sessionId, userId]);
  persistDb();
}

export async function clearChatMessages(userId: string, sessionId: string): Promise<void> {
  const db = await getDb();
  const sess = await getChatSession(userId, sessionId);
  if (!sess) return;
  db.run(
    'DELETE FROM video_lectures WHERE message_id IN (SELECT id FROM chat_messages WHERE session_id = ?)',
    [sessionId]
  );
  db.run(
    'DELETE FROM citations WHERE message_id IN (SELECT id FROM chat_messages WHERE session_id = ?)',
    [sessionId]
  );
  db.run('DELETE FROM chat_messages WHERE session_id = ?', [sessionId]);
  persistDb();
}

export async function insertChatMessage(
  userId: string,
  msg: ChatMessageRecord
): Promise<void> {
  const db = await getDb();
  db.run(
    `INSERT INTO chat_messages (
      id, session_id, role, message, answerable, confidence,
      study_mode, chat_mode, vark_style, language,
      retrieval_latency_ms, generation_latency_ms, feedback, attachment_names_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      msg.id,
      msg.session_id,
      msg.role,
      msg.message,
      msg.answerable ? 1 : 0,
      msg.confidence,
      msg.study_mode,
      msg.chat_mode ?? 'open_ai',
      msg.vark_style ?? 'balanced',
      msg.language ?? 'Auto-detect',
      msg.retrieval_latency_ms,
      msg.generation_latency_ms,
      msg.feedback ?? null,
      JSON.stringify(msg.attachment_names ?? []),
      msg.created_at,
    ]
  );

  for (const cit of msg.citations) {
    db.run(
      `INSERT INTO citations (
        id, message_id, document_id, document_name, chunk_id,
        page_number, section_name, similarity_score, supporting_text
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        cit.id,
        msg.id,
        cit.document_id,
        cit.document_name,
        cit.chunk_id,
        cit.page_number,
        cit.section_name,
        cit.similarity_score,
        cit.supporting_text,
      ]
    );
  }

  for (const vid of msg.video_lectures ?? []) {
    db.run(
      `INSERT INTO video_lectures (
        id, message_id, title, url, source, vark_tip, vark_style, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        vid.id,
        msg.id,
        vid.title,
        vid.url,
        vid.source,
        vid.vark_tip,
        vid.vark_style,
        vid.created_at,
      ]
    );
  }

  db.run(
    'UPDATE chat_sessions SET updated_at = ?, study_mode = ?, chat_mode = ?, vark_style = ?, language = ? WHERE id = ? AND user_id = ?',
    [
      msg.created_at,
      msg.study_mode,
      msg.chat_mode ?? 'open_ai',
      msg.vark_style ?? 'balanced',
      msg.language ?? 'Auto-detect',
      msg.session_id,
      userId,
    ]
  );
  persistDb();
}

export async function attachVideoLecturesToMessage(
  userId: string,
  messageId: string,
  videos: VideoLectureRecord[],
  resolvedLanguage?: string
): Promise<void> {
  const db = await getDb();
  const owned = queryOne<{ id: string }>(
    db,
    `SELECT m.id FROM chat_messages m
     INNER JOIN chat_sessions s ON m.session_id = s.id
     WHERE m.id = ? AND s.user_id = ?`,
    [messageId, userId]
  );
  if (!owned) return;

  for (const vid of videos) {
    db.run(
      `INSERT INTO video_lectures (
        id, message_id, title, url, source, vark_tip, vark_style, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        vid.id,
        messageId,
        vid.title,
        vid.url,
        vid.source,
        vid.vark_tip,
        vid.vark_style,
        vid.created_at,
      ]
    );
  }

  if (resolvedLanguage && resolvedLanguage !== 'Auto-detect') {
    db.run('UPDATE chat_messages SET language = ? WHERE id = ?', [
      resolvedLanguage,
      messageId,
    ]);
  }
  persistDb();
}

export async function getSessionMessages(
  userId: string,
  sessionId: string
): Promise<ChatMessageRecord[]> {
  const db = await getDb();
  const sess = await getChatSession(userId, sessionId);
  if (!sess) return [];

  const rows = queryAll<{
    id: string;
    session_id: string;
    role: 'user' | 'assistant';
    message: string;
    answerable: number;
    confidence: 'high' | 'medium' | 'low' | 'refused';
    study_mode: StudyMode;
    chat_mode: ChatMode;
    vark_style: VarkStyle;
    language: string;
    retrieval_latency_ms: number;
    generation_latency_ms: number;
    feedback: MessageFeedback;
    attachment_names_json: string;
    created_at: string;
  }>(
    db,
    'SELECT * FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC',
    [sessionId]
  );

  const citations = queryAll<CitationRecord>(
    db,
    `SELECT c.* FROM citations c
     INNER JOIN chat_messages m ON c.message_id = m.id
     WHERE m.session_id = ?`,
    [sessionId]
  );

  const videos = queryAll<VideoLectureRecord>(
    db,
    `SELECT v.* FROM video_lectures v
     INNER JOIN chat_messages m ON v.message_id = m.id
     WHERE m.session_id = ?`,
    [sessionId]
  );

  const citMap = new Map<string, CitationRecord[]>();
  for (const c of citations) {
    const arr = citMap.get(c.message_id) ?? [];
    arr.push(c);
    citMap.set(c.message_id, arr);
  }

  const vidMap = new Map<string, VideoLectureRecord[]>();
  for (const v of videos) {
    const arr = vidMap.get(v.message_id) ?? [];
    arr.push(v);
    vidMap.set(v.message_id, arr);
  }

  return rows.map((r) => {
    let attachmentNames: string[] = [];
    try {
      const parsed = JSON.parse(r.attachment_names_json || '[]');
      if (Array.isArray(parsed)) attachmentNames = parsed.map(String);
    } catch {
      attachmentNames = [];
    }
    return {
      id: r.id,
      session_id: r.session_id,
      role: r.role,
      message: r.message,
      answerable: r.answerable === 1,
      confidence: r.confidence,
      study_mode: r.study_mode,
      chat_mode: r.chat_mode ?? 'open_ai',
      vark_style: r.vark_style ?? 'balanced',
      language: r.language ?? 'Auto-detect',
      retrieval_latency_ms: r.retrieval_latency_ms,
      generation_latency_ms: r.generation_latency_ms,
      feedback: r.feedback ?? null,
      attachment_names: attachmentNames,
      created_at: r.created_at,
      citations: citMap.get(r.id) ?? [],
      video_lectures: vidMap.get(r.id) ?? [],
    };
  });
}

export async function updateMessageFeedback(
  userId: string,
  messageId: string,
  feedback: MessageFeedback
): Promise<boolean> {
  const db = await getDb();
  const existing = queryOne<{ id: string }>(
    db,
    `SELECT m.id FROM chat_messages m
     INNER JOIN chat_sessions s ON s.id = m.session_id
     WHERE m.id = ? AND s.user_id = ?`,
    [messageId, userId]
  );
  if (!existing) return false;
  db.run('UPDATE chat_messages SET feedback = ? WHERE id = ?', [feedback, messageId]);
  persistDb();
  return true;
}

export async function deleteLastAssistantAndUserPair(
  userId: string,
  sessionId: string,
  assistantMessageId: string
): Promise<string | null> {
  const db = await getDb();
  const msgs = await getSessionMessages(userId, sessionId);
  const idx = msgs.findIndex((m) => m.id === assistantMessageId);
  if (idx === -1) return null;

  let userPrompt = '';
  for (let i = idx - 1; i >= 0; i--) {
    if (msgs[i].role === 'user') {
      userPrompt = msgs[i].message;
      break;
    }
  }
  if (!userPrompt) return null;

  db.run('DELETE FROM video_lectures WHERE message_id = ?', [assistantMessageId]);
  db.run('DELETE FROM citations WHERE message_id = ?', [assistantMessageId]);
  db.run('DELETE FROM chat_messages WHERE id = ?', [assistantMessageId]);
  persistDb();
  return userPrompt;
}

export async function editUserMessageAndTruncateAfter(
  userId: string,
  sessionId: string,
  messageId: string,
  newText: string
): Promise<ChatMessageRecord | null> {
  const db = await getDb();
  const msgs = await getSessionMessages(userId, sessionId);
  const idx = msgs.findIndex((m) => m.id === messageId && m.role === 'user');
  if (idx === -1) return null;

  const trimmed = newText.trim();
  if (!trimmed) return null;

  // Delete all messages strictly after this user message
  const toDelete = msgs.slice(idx + 1).map((m) => m.id);
  for (const id of toDelete) {
    db.run('DELETE FROM video_lectures WHERE message_id = ?', [id]);
    db.run('DELETE FROM citations WHERE message_id = ?', [id]);
    db.run('DELETE FROM chat_messages WHERE id = ?', [id]);
  }

  db.run('UPDATE chat_messages SET message = ? WHERE id = ?', [trimmed, messageId]);
  persistDb();

  const updatedMsgs = await getSessionMessages(userId, sessionId);
  return updatedMsgs.find((m) => m.id === messageId) ?? null;
}

// =========================================================================
// Learning Records & Activity (User-Scoped)
// =========================================================================

export async function insertLearningRecord(
  userId: string,
  entry: LearningRecordEntry
): Promise<void> {
  const db = await getDb();
  db.run(
    `INSERT INTO learning_records (
      id, user_id, session_id, session_title, message_id, topic,
      chat_mode, vark_style, study_mode, language,
      answerable, citation_count, video_count, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.id,
      userId,
      entry.session_id,
      entry.session_title,
      entry.message_id,
      entry.topic,
      entry.chat_mode,
      entry.vark_style,
      entry.study_mode,
      entry.language,
      entry.answerable ? 1 : 0,
      entry.citation_count,
      entry.video_count,
      entry.created_at,
    ]
  );
  persistDb();
}

export async function getLearningRecordSummary(
  userId: string
): Promise<LearningRecordSummary> {
  const db = await getDb();
  const rows = queryAll<
    Omit<LearningRecordEntry, 'answerable'> & { answerable: number }
  >(
    db,
    'SELECT * FROM learning_records WHERE user_id = ? ORDER BY created_at DESC LIMIT 200',
    [userId]
  );

  const records: LearningRecordEntry[] = rows.map((r) => ({
    ...r,
    answerable: r.answerable === 1,
  }));

  const varkBreakdown: Record<VarkStyle, number> = {
    balanced: 0,
    visual: 0,
    auditory: 0,
    reading: 0,
    kinesthetic: 0,
    all: 0,
    adaptive: 0,
  };
  const langMap = new Map<string, number>();
  let openAiSessionsCount = 0;
  let courseRagCount = 0;
  let totalVideosRecommended = 0;

  for (const r of records) {
    if (r.vark_style in varkBreakdown) {
      varkBreakdown[r.vark_style]++;
    }
    if (r.chat_mode === 'open_ai') openAiSessionsCount++;
    else courseRagCount++;
    totalVideosRecommended += r.video_count;
    langMap.set(r.language, (langMap.get(r.language) ?? 0) + 1);
  }

  const languagesUsed = Array.from(langMap.entries())
    .map(([language, count]) => ({ language, count }))
    .sort((a, b) => b.count - a.count);

  return {
    totalTopicsStudied: records.length,
    openAiSessionsCount,
    courseRagCount,
    totalVideosRecommended,
    varkBreakdown,
    languagesUsed,
    records,
  };
}

export async function deleteLearningRecord(userId: string, id: string): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM learning_records WHERE id = ? AND user_id = ?', [id, userId]);
  persistDb();
}

export async function getRecentMessages(
  userId: string,
  limit = 8
): Promise<
  Array<{
    id: string;
    session_id: string;
    session_title: string;
    role: string;
    message: string;
    answerable: boolean;
    created_at: string;
  }>
> {
  const db = await getDb();
  const rows = queryAll<{
    id: string;
    session_id: string;
    session_title: string;
    role: string;
    message: string;
    answerable: number;
    created_at: string;
  }>(
    db,
    `SELECT m.id, m.session_id, s.session_title, m.role, m.message, m.answerable, m.created_at
     FROM chat_messages m
     INNER JOIN chat_sessions s ON s.id = m.session_id
     WHERE s.user_id = ? AND m.role = 'user'
     ORDER BY m.created_at DESC
     LIMIT ?`,
    [userId, limit]
  );
  return rows.map((r) => ({ ...r, answerable: r.answerable === 1 }));
}

export async function insertEvaluationResults(
  userId: string,
  results: EvaluationResultRecord[]
): Promise<void> {
  const db = await getDb();
  db.run('BEGIN TRANSACTION;');
  try {
    for (const r of results) {
      db.run(
        `INSERT INTO evaluation_results (
          id, user_id, run_id, strategy_name, chunk_size, chunk_overlap, question,
          category, expected_answerable, answerable, retrieval_relevance,
          citation_accuracy, groundedness, latency_ms, generated_answer, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          r.id,
          userId,
          r.run_id,
          r.strategy_name,
          r.chunk_size,
          r.chunk_overlap,
          r.question,
          r.category,
          r.expected_answerable ? 1 : 0,
          r.answerable ? 1 : 0,
          r.retrieval_relevance,
          r.citation_accuracy,
          r.groundedness,
          r.latency_ms,
          r.generated_answer,
          r.created_at,
        ]
      );
    }
    db.run('COMMIT;');
  } catch (err) {
    db.run('ROLLBACK;');
    throw err;
  }
  persistDb();
}

export async function listEvaluationResults(
  userId: string
): Promise<EvaluationResultRecord[]> {
  const db = await getDb();
  const rows = queryAll<
    Omit<EvaluationResultRecord, 'expected_answerable' | 'answerable'> & {
      expected_answerable: number;
      answerable: number;
    }
  >(
    db,
    'SELECT * FROM evaluation_results WHERE user_id = ? ORDER BY created_at DESC LIMIT 200',
    [userId]
  );
  return rows.map((r) => ({
    ...r,
    expected_answerable: r.expected_answerable === 1,
    answerable: r.answerable === 1,
  }));
}

export async function getAggregateStats(userId: string) {
  const db = await getDb();
  const docRow = queryOne<{
    totalDocuments: number;
    totalPages: number;
    totalChunks: number;
  }>(
    db,
    'SELECT COUNT(*) as totalDocuments, COALESCE(SUM(total_pages), 0) as totalPages, COALESCE(SUM(total_chunks), 0) as totalChunks FROM documents WHERE user_id = ?',
    [userId]
  );
  const sessRow = queryOne<{ totalSessions: number }>(
    db,
    'SELECT COUNT(*) as totalSessions FROM chat_sessions WHERE user_id = ?',
    [userId]
  );
  const msgRow = queryOne<{
    totalQuestions: number;
    answeredQuestions: number;
    refusedQuestions: number;
    avgRetrievalLatencyMs: number;
    avgGenerationLatencyMs: number;
  }>(
    db,
    `SELECT
      COUNT(*) as totalQuestions,
      COALESCE(SUM(CASE WHEN m.answerable = 1 THEN 1 ELSE 0 END), 0) as answeredQuestions,
      COALESCE(SUM(CASE WHEN m.answerable = 0 THEN 1 ELSE 0 END), 0) as refusedQuestions,
      COALESCE(AVG(m.retrieval_latency_ms), 0) as avgRetrievalLatencyMs,
      COALESCE(AVG(m.generation_latency_ms), 0) as avgGenerationLatencyMs
     FROM chat_messages m
     INNER JOIN chat_sessions s ON s.id = m.session_id
     WHERE s.user_id = ? AND m.role = 'assistant'`,
    [userId]
  );
  const lastMsg = queryOne<{
    retrieval_latency_ms: number;
    generation_latency_ms: number;
  }>(
    db,
    `SELECT m.retrieval_latency_ms, m.generation_latency_ms
     FROM chat_messages m
     INNER JOIN chat_sessions s ON s.id = m.session_id
     WHERE s.user_id = ? AND m.role = 'assistant'
     ORDER BY m.created_at DESC LIMIT 1`,
    [userId]
  );
  const recentDoc = queryOne<DocumentRecord>(
    db,
    'SELECT * FROM documents WHERE user_id = ? ORDER BY upload_timestamp DESC LIMIT 1',
    [userId]
  );

  return {
    totalDocuments: docRow?.totalDocuments ?? 0,
    totalPages: docRow?.totalPages ?? 0,
    totalChunks: docRow?.totalChunks ?? 0,
    totalEmbeddings: docRow?.totalChunks ?? 0,
    totalSessions: sessRow?.totalSessions ?? 0,
    totalQuestions: msgRow?.totalQuestions ?? 0,
    answeredQuestions: msgRow?.answeredQuestions ?? 0,
    refusedQuestions: msgRow?.refusedQuestions ?? 0,
    avgRetrievalLatencyMs: Math.round(msgRow?.avgRetrievalLatencyMs ?? 0),
    avgGenerationLatencyMs: Math.round(msgRow?.avgGenerationLatencyMs ?? 0),
    lastRetrievalLatencyMs: lastMsg?.retrieval_latency_ms ?? 0,
    lastGenerationLatencyMs: lastMsg?.generation_latency_ms ?? 0,
    mostRecentDocument: recentDoc ?? null,
    dbSizeBytes: fs.existsSync(DB_PATH) ? fs.statSync(DB_PATH).size : 0,
  };
}

// =========================================================================
// Conversation Memory & Cross-Session Recall (User-Scoped)
// =========================================================================

export async function insertConversationMemory(
  userId: string,
  params: {
    sessionId: string;
    factType?: ConversationMemoryRecord['fact_type'];
    keyTopic: string;
    memoryText: string;
  }
): Promise<ConversationMemoryRecord> {
  const db = await getDb();
  const cleanText = params.memoryText.trim();
  const cleanTopic = (params.keyTopic || 'General Memory').trim().slice(0, 60);
  if (!cleanText) {
    throw new Error('Memory text cannot be empty.');
  }

  const existing = queryOne<ConversationMemoryRecord>(
    db,
    'SELECT * FROM conversation_memories WHERE user_id = ? AND LOWER(memory_text) = LOWER(?)',
    [userId, cleanText]
  );
  if (existing) {
    return existing;
  }

  const record: ConversationMemoryRecord = {
    id: crypto.randomUUID(),
    user_id: userId,
    session_id: params.sessionId,
    fact_type: params.factType ?? 'study_fact',
    key_topic: cleanTopic,
    memory_text: cleanText.slice(0, 500),
    created_at: new Date().toISOString(),
  };

  db.run(
    `INSERT INTO conversation_memories (id, user_id, session_id, fact_type, key_topic, memory_text, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      record.id,
      userId,
      record.session_id,
      record.fact_type,
      record.key_topic,
      record.memory_text,
      record.created_at,
    ]
  );
  persistDb();
  return record;
}

export async function listConversationMemories(
  userId: string,
  limit = 50
): Promise<ConversationMemoryRecord[]> {
  const db = await getDb();
  return queryAll<ConversationMemoryRecord>(
    db,
    'SELECT * FROM conversation_memories WHERE user_id = ? ORDER BY created_at DESC LIMIT ?',
    [userId, limit]
  );
}

export async function deleteConversationMemory(userId: string, id: string): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM conversation_memories WHERE id = ? AND user_id = ?', [id, userId]);
  persistDb();
}

export async function searchConversationMemoryAndHistory(
  userId: string,
  query: string,
  currentSessionId: string
): Promise<{
  memories: ConversationMemoryRecord[];
  crossSessionTurns: Array<{
    session_title: string;
    role: string;
    message: string;
    created_at: string;
  }>;
}> {
  const db = await getDb();
  const allMemories = await listConversationMemories(userId, 40);
  const stopWords = new Set([
    'what', 'when', 'where', 'which', 'who', 'whom', 'whose', 'why', 'how',
    'that', 'this', 'with', 'from', 'about', 'into', 'your', 'have', 'does',
    'did', 'told', 'tell', 'said', 'remember', 'earlier', 'before', 'previous',
    'chat', 'conversation', 'sessions', 'please', 'could', 'would', 'should',
  ]);
  const tokens = Array.from(
    new Set(
      query
        .toLowerCase()
        .replace(/[^a-z0-9\u00C0-\u024F\u0900-\u097F\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !stopWords.has(w))
    )
  ).slice(0, 8);

  const otherTurns = queryAll<{
    session_title: string;
    role: string;
    message: string;
    created_at: string;
  }>(
    db,
    `SELECT s.session_title, m.role, m.message, m.created_at
     FROM chat_messages m
     INNER JOIN chat_sessions s ON s.id = m.session_id
     WHERE s.user_id = ? AND m.session_id != ?
     ORDER BY m.created_at DESC
     LIMIT 80`,
    [userId, currentSessionId]
  );

  let matchedCrossTurns = otherTurns;
  if (tokens.length > 0) {
    const scored = otherTurns
      .map((t) => {
        const lower = `${t.session_title} ${t.message}`.toLowerCase();
        const hits = tokens.reduce((acc, tok) => acc + (lower.includes(tok) ? 1 : 0), 0);
        return { t, hits };
      })
      .filter((x) => x.hits > 0)
      .sort((a, b) => b.hits - a.hits);

    matchedCrossTurns =
      scored.length > 0 ? scored.slice(0, 10).map((x) => x.t) : otherTurns.slice(0, 8);
  } else {
    matchedCrossTurns = otherTurns.slice(0, 8);
  }

  return {
    memories: allMemories.slice(0, 25),
    crossSessionTurns: matchedCrossTurns,
  };
}

// =========================================================================
// Knowledge Graph & Mastery Progress Tracking (User-Scoped)
// =========================================================================

export function deriveMasteryStatus(score: number): MasteryStatus {
  if (score <= 0) return 'not_started';
  if (score < 35) return 'learning';
  if (score < 75) return 'practicing';
  return 'mastered';
}

export async function getKnowledgeGraph(userId: string): Promise<KnowledgeGraphPayload> {
  const db = await getDb();
  const nodes = queryAll<KnowledgeNodeRecord>(
    db,
    'SELECT * FROM knowledge_nodes WHERE user_id = ? ORDER BY last_studied_at DESC, mastery_score DESC',
    [userId]
  );
  const edges = queryAll<KnowledgeEdgeRecord>(
    db,
    'SELECT * FROM knowledge_edges WHERE user_id = ? ORDER BY created_at DESC',
    [userId]
  );
  return { nodes, edges };
}

export async function upsertKnowledgeNode(
  userId: string,
  params: {
    label: string;
    domain?: string;
    scoreDelta?: number;
    initialScore?: number;
    status?: MasteryStatus;
    sourceType?: string;
  }
): Promise<KnowledgeNodeRecord | null> {
  const db = await getDb();
  const cleanLabel = params.label.trim().slice(0, 80);
  if (
    !cleanLabel ||
    cleanLabel.length < 2 ||
    /^(general chat|hi|hello|hey|thanks|ok|okay)$/i.test(cleanLabel)
  ) {
    return null;
  }

  const now = new Date().toISOString();
  const existing = queryOne<KnowledgeNodeRecord>(
    db,
    'SELECT * FROM knowledge_nodes WHERE user_id = ? AND LOWER(label) = LOWER(?)',
    [userId, cleanLabel]
  );

  if (existing) {
    const delta = params.scoreDelta ?? 8;
    const nextScore = Math.max(0, Math.min(100, existing.mastery_score + delta));
    const nextStatus = params.status ?? deriveMasteryStatus(nextScore);
    const nextCount = existing.interactions_count + 1;
    const nextDomain =
      params.domain && params.domain !== 'General' ? params.domain : existing.domain;

    db.run(
      `UPDATE knowledge_nodes
       SET domain = ?, mastery_score = ?, status = ?, interactions_count = ?, last_studied_at = ?
       WHERE id = ? AND user_id = ?`,
      [nextDomain, nextScore, nextStatus, nextCount, now, existing.id, userId]
    );
    persistDb();
    return queryOne<KnowledgeNodeRecord>(
      db,
      'SELECT * FROM knowledge_nodes WHERE id = ? AND user_id = ?',
      [existing.id, userId]
    );
  }

  const initialScore = Math.max(0, Math.min(100, params.initialScore ?? 25));
  const node: KnowledgeNodeRecord = {
    id: crypto.randomUUID(),
    user_id: userId,
    label: cleanLabel,
    domain: (params.domain || 'General').trim().slice(0, 48),
    mastery_score: initialScore,
    status: params.status ?? deriveMasteryStatus(initialScore),
    interactions_count: 1,
    source_type: params.sourceType ?? 'chat',
    last_studied_at: now,
    created_at: now,
  };

  db.run(
    `INSERT INTO knowledge_nodes (
      id, user_id, label, domain, mastery_score, status, interactions_count, source_type, last_studied_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      node.id,
      userId,
      node.label,
      node.domain,
      node.mastery_score,
      node.status,
      node.interactions_count,
      node.source_type,
      node.last_studied_at,
      node.created_at,
    ]
  );
  persistDb();
  return node;
}

export async function updateKnowledgeNode(
  userId: string,
  id: string,
  updates: {
    label?: string;
    domain?: string;
    mastery_score?: number;
    status?: MasteryStatus;
  }
): Promise<KnowledgeNodeRecord | null> {
  const db = await getDb();
  const current = queryOne<KnowledgeNodeRecord>(
    db,
    'SELECT * FROM knowledge_nodes WHERE id = ? AND user_id = ?',
    [id, userId]
  );
  if (!current) return null;

  const nextScore =
    typeof updates.mastery_score === 'number'
      ? Math.max(0, Math.min(100, Math.round(updates.mastery_score)))
      : current.mastery_score;
  const nextStatus =
    updates.status ??
    (typeof updates.mastery_score === 'number'
      ? deriveMasteryStatus(nextScore)
      : current.status);
  const nextLabel = updates.label?.trim() ? updates.label.trim().slice(0, 80) : current.label;
  const nextDomain = updates.domain?.trim() ? updates.domain.trim().slice(0, 48) : current.domain;

  db.run(
    `UPDATE knowledge_nodes
     SET label = ?, domain = ?, mastery_score = ?, status = ?, last_studied_at = ?
     WHERE id = ? AND user_id = ?`,
    [nextLabel, nextDomain, nextScore, nextStatus, new Date().toISOString(), id, userId]
  );
  persistDb();
  return queryOne<KnowledgeNodeRecord>(
    db,
    'SELECT * FROM knowledge_nodes WHERE id = ? AND user_id = ?',
    [id, userId]
  );
}

export async function deleteKnowledgeNode(userId: string, id: string): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM knowledge_edges WHERE (source_id = ? OR target_id = ?) AND user_id = ?', [
    id,
    id,
    userId,
  ]);
  db.run('DELETE FROM knowledge_nodes WHERE id = ? AND user_id = ?', [id, userId]);
  persistDb();
}

export async function upsertKnowledgeEdge(
  userId: string,
  params: {
    sourceId: string;
    targetId: string;
    relation?: string;
  }
): Promise<KnowledgeEdgeRecord | null> {
  const db = await getDb();
  if (!params.sourceId || !params.targetId || params.sourceId === params.targetId) {
    return null;
  }
  const existing = queryOne<KnowledgeEdgeRecord>(
    db,
    'SELECT * FROM knowledge_edges WHERE user_id = ? AND source_id = ? AND target_id = ?',
    [userId, params.sourceId, params.targetId]
  );
  if (existing) return existing;

  const edge: KnowledgeEdgeRecord = {
    id: crypto.randomUUID(),
    user_id: userId,
    source_id: params.sourceId,
    target_id: params.targetId,
    relation: (params.relation || 'relates_to').trim().slice(0, 40),
    created_at: new Date().toISOString(),
  };

  db.run(
    `INSERT INTO knowledge_edges (id, user_id, source_id, target_id, relation, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [edge.id, userId, edge.source_id, edge.target_id, edge.relation, edge.created_at]
  );
  persistDb();
  return edge;
}

export async function deleteKnowledgeEdge(userId: string, id: string): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM knowledge_edges WHERE id = ? AND user_id = ?', [id, userId]);
  persistDb();
}

// =========================================================================
// Integrations (User-Scoped Webhook Config & Export Helpers)
// =========================================================================

export async function getWebhookConfig(userId: string): Promise<IntegrationWebhookConfig> {
  const db = await getDb();
  const rows = queryAll<{ key: string; value: string }>(
    db,
    'SELECT key, value FROM user_integrations WHERE user_id = ?',
    [userId]
  );
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    webhookUrl: map.get('webhookUrl') ?? '',
    autoSyncOnStudy: map.get('autoSyncOnStudy') === 'true',
    lastSyncedAt: map.get('lastSyncedAt') || null,
    lastStatus: map.get('lastStatus') || null,
  };
}

export async function saveWebhookConfig(
  userId: string,
  updates: Partial<IntegrationWebhookConfig>
): Promise<IntegrationWebhookConfig> {
  const db = await getDb();
  const current = await getWebhookConfig(userId);
  const merged: IntegrationWebhookConfig = { ...current, ...updates };
  const entries: Array<[string, string]> = [
    ['webhookUrl', merged.webhookUrl ?? ''],
    ['autoSyncOnStudy', String(Boolean(merged.autoSyncOnStudy))],
    ['lastSyncedAt', merged.lastSyncedAt ?? ''],
    ['lastStatus', merged.lastStatus ?? ''],
  ];
  for (const [k, v] of entries) {
    db.run(
      `INSERT INTO user_integrations (user_id, key, value) VALUES (?, ?, ?)
       ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value`,
      [userId, k, v]
    );
  }
  persistDb();
  return merged;
}

export async function getRecentMessagesWithSessions(
  userId: string,
  limit = 30
): Promise<
  Array<{
    session_title: string;
    role: string;
    message: string;
    created_at: string;
  }>
> {
  const db = await getDb();
  return queryAll(
    db,
    `SELECT s.session_title, m.role, m.message, m.created_at
     FROM chat_messages m
     INNER JOIN chat_sessions s ON s.id = m.session_id
     WHERE s.user_id = ?
     ORDER BY m.created_at DESC
     LIMIT ?`,
    [userId, limit]
  );
}
