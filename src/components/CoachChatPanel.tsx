import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Loader2, Send, Trash2 } from 'lucide-react';
import type { ChatMessage } from '../types/fit';
import { askFitCoach } from '../lib/api';

interface CoachChatPanelProps {
  channel: 'coach' | 'nutrition';
  title: string;
  subtitle: string;
  messages: ChatMessage[];
  suggestions: string[];
  contextSummary: string;
  theme?: 'neutral' | 'green';
  aiConfigured?: boolean | null;
  onAppendMessage: (msg: ChatMessage) => void;
  onClearChannel: () => void;
}

export function CoachChatPanel({
  channel,
  title,
  subtitle,
  messages,
  suggestions,
  contextSummary,
  theme = 'neutral',
  aiConfigured = null,
  onAppendMessage,
  onClearChannel,
}: CoachChatPanelProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const isGreen = theme === 'green';
  const aiUnavailable = aiConfigured === false;
  const filtered = messages.filter((m) => m.channel === channel);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [filtered.length, sending]);

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || sending) return;
    if (aiUnavailable) {
      setError('Gemini AI is not configured on the server yet. Add GEMINI_API_KEY in Settings > Secrets to enable chat.');
      return;
    }
    setError('');
    setInput('');

    const userMsg: ChatMessage = {
      id: `chat-u-${Date.now()}`,
      role: 'user',
      text: content,
      createdAt: new Date().toISOString(),
      channel,
    };
    onAppendMessage(userMsg);
    setSending(true);

    try {
      const historyPayload = [...filtered, userMsg]
        .slice(-10)
        .map((m) => ({ role: m.role, text: m.text }));
      const reply = await askFitCoach({
        message: content,
        mode: channel,
        history: historyPayload,
        contextSummary,
      });
      onAppendMessage({
        id: `chat-a-${Date.now()}`,
        role: 'assistant',
        text: reply,
        createdAt: new Date().toISOString(),
        channel,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not reach FIT AI Coach right now.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendMessage();
  };

  return (
    <div
      className={`flex flex-col overflow-hidden ${
        isGreen ? 'fit-card-food' : 'fit-card'
      } ${channel === 'coach' ? 'h-[calc(100vh-200px)] min-h-[520px]' : 'h-[580px]'}`}
    >
      {/* Header */}
      <div
        className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${
          isGreen
            ? 'bg-[#F0FDF4] border-green-200'
            : 'bg-slate-50 border-slate-200'
        }`}
      >
        <div>
          <h2
            className={`font-display text-lg font-bold ${
              isGreen ? 'text-green-950' : 'text-slate-900'
            }`}
          >
            {title}
          </h2>
          <p
            className={`text-xs ${
              isGreen ? 'text-green-800/80' : 'text-slate-600'
            }`}
          >
            {subtitle}
          </p>
        </div>
        {filtered.length > 0 && (
          <button
            type="button"
            onClick={onClearChannel}
            aria-label="Clear chat history"
            className={`min-h-[38px] min-w-[38px] rounded-xl border flex items-center justify-center transition ${
              isGreen
                ? 'border-green-200 bg-white text-green-700 hover:bg-green-100'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
        {filtered.length === 0 ? (
          <div className="py-6 text-center space-y-4">
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Ask anything about meals, protein targets, Indian food swaps, workouts, or weekly progress. No medical diagnoses or extreme diets.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {suggestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={aiUnavailable || sending}
                  onClick={() => sendMessage(q)}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-medium text-left disabled:opacity-50 disabled:cursor-not-allowed transition ${
                    isGreen
                      ? 'border-green-200 bg-[#F0FDF4] text-green-900 hover:bg-green-100'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          filtered.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? isGreen
                      ? 'bg-[#16A34A] text-white'
                      : 'bg-slate-900 text-white'
                    : isGreen
                      ? 'bg-[#F0FDF4] text-green-950 border border-green-100'
                      : 'bg-slate-100 text-slate-900'
                }`}
              >
                {m.text}
              </div>
            </div>
          ))
        )}

        {sending && (
          <div className="flex justify-start">
            <div
              className={`rounded-2xl px-4 py-3 text-xs font-medium inline-flex items-center gap-2 ${
                isGreen
                  ? 'bg-[#F0FDF4] text-green-800'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Thinking based on your FIT profile...
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Quick Suggestions Row when chatting */}
      {filtered.length > 0 && (
        <div className="px-4 py-2 border-t border-slate-100 flex gap-2 overflow-x-auto no-scrollbar">
          {suggestions.slice(0, 4).map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => sendMessage(q)}
              disabled={sending || aiUnavailable}
              className={`whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium disabled:opacity-50 disabled:cursor-not-allowed transition ${
                isGreen
                  ? 'border-green-200 bg-white text-green-800 hover:bg-green-50'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-3 sm:p-4 border-t border-slate-200 bg-white flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          disabled={aiUnavailable}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            aiUnavailable
              ? 'Add GEMINI_API_KEY in Settings > Secrets to chat...'
              : 'Ask about food, macros, substitutions, or workouts...'
          }
          className={`flex-1 min-h-[46px] rounded-xl border px-4 text-sm text-slate-900 placeholder:text-slate-400 disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none ${
            isGreen
              ? 'border-green-200 focus:border-[#16A34A]'
              : 'border-slate-300 focus:border-slate-900'
          }`}
        />
        <button
          type="submit"
          disabled={sending || aiUnavailable || !input.trim()}
          aria-label="Send message"
          className={`min-h-[46px] min-w-[46px] rounded-xl text-white flex items-center justify-center disabled:opacity-45 disabled:cursor-not-allowed transition ${
            isGreen
              ? 'bg-[#16A34A] hover:bg-[#15803D]'
              : 'bg-slate-900 hover:bg-slate-800'
          }`}
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
