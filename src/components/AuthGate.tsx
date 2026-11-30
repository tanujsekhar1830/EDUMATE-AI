import React, { useState } from 'react';
import {
  BookOpen,
  GitBranch,
  GraduationCap,
  Lock,
  MessageSquare,
  Mic,
  Sparkles,
} from 'lucide-react';
import { signInWithGoogle } from '../firebase';

export const AuthGate: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      setError(msg.includes('popup-closed') ? 'Sign-in popup was closed. Please try again.' : msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#06050A] text-slate-100 aurora-canvas flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-[#241E3A] bg-[#0E0C17]/95 overflow-hidden shadow-2xl">
        {/* Left Feature Overview */}
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6 border-b lg:border-b-0 lg:border-r border-[#241E3A]">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#7C3AED] via-[#8B5CF6] to-[#C084FC] flex items-center justify-center text-white">
                <GraduationCap className="w-5 h-5" />
              </div>
              <span className="font-display text-lg font-bold tracking-tight text-white">
                EduMate AI
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white text-balance">
              Your intelligent conversational study partner.
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Chat naturally, upload lecture notes (PDF, DOCX, PPTX, TXT, or handwritten images with OCR), build your personal Knowledge Graph, and revise faster with quizzes, flashcards, and voice mode.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl border border-[#241E3A] bg-[#141122]/80 space-y-1">
              <div className="flex items-center gap-2 text-[#A78BFA] font-medium">
                <MessageSquare className="w-4 h-4" />
                Natural Streaming AI
              </div>
              <p className="text-slate-400 leading-relaxed">
                Real-time responses for casual conversation, coding, math, and multilingual study.
              </p>
            </div>
            <div className="p-3.5 rounded-xl border border-[#241E3A] bg-[#141122]/80 space-y-1">
              <div className="flex items-center gap-2 text-[#A78BFA] font-medium">
                <BookOpen className="w-4 h-4" />
                Smart Notes & OCR
              </div>
              <p className="text-slate-400 leading-relaxed">
                Summarize PDFs, slides, and handwritten images with page-level citations.
              </p>
            </div>
            <div className="p-3.5 rounded-xl border border-[#241E3A] bg-[#141122]/80 space-y-1">
              <div className="flex items-center gap-2 text-[#A78BFA] font-medium">
                <GitBranch className="w-4 h-4" />
                Knowledge Graph & Memory
              </div>
              <p className="text-slate-400 leading-relaxed">
                Track concept mastery and persistent study context isolated to your account.
              </p>
            </div>
            <div className="p-3.5 rounded-xl border border-[#241E3A] bg-[#141122]/80 space-y-1">
              <div className="flex items-center gap-2 text-[#A78BFA] font-medium">
                <Mic className="w-4 h-4" />
                Voice & Exam Studio
              </div>
              <p className="text-slate-400 leading-relaxed">
                Continuous voice Q&A, MCQs, flashcards, viva prep, and personalized plans.
              </p>
            </div>
          </div>
        </div>

        {/* Right Sign-In Panel */}
        <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-center bg-[#09070F] space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A78BFA]">
              <Lock className="w-3.5 h-3.5" />
              Private Student Workspace
            </div>
            <h2 className="text-xl font-semibold text-white">Sign in to continue</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Your chats, uploaded notes, memories, and knowledge graph are strictly isolated to your account.
            </p>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-lg border border-red-900/60 bg-red-950/30 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={handleSignIn}
            className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" />
            {loading ? 'Signing in...' : 'Continue with Google'}
          </button>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Authenticated via Firebase Auth. Each user has independent document storage, vector index, and chat history.
          </p>
        </div>
      </div>
    </div>
  );
};
