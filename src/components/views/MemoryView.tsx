import React, { useState } from 'react';
import { Brain, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { formatRelativeTime } from '../../data/defaults';
import type { LearningProfile, MemoryItem, PerformanceMode } from '../../types';

interface MemoryViewProps {
  memories: MemoryItem[];
  learningProfile: LearningProfile;
  performanceMode: PerformanceMode;
  onAddMemory: (item: Omit<MemoryItem, 'id' | 'createdAt'>) => void;
  onDeleteMemory: (id: string) => void;
  onToggleLearning: () => void;
  onDeleteRule: (index: number) => void;
}

const CATEGORIES: Array<MemoryItem['category']> = [
  'Personal',
  'Work',
  'Preference',
  'Goal',
];

export const MemoryView: React.FC<MemoryViewProps> = ({
  memories,
  learningProfile,
  onAddMemory,
  onDeleteMemory,
  onToggleLearning,
  onDeleteRule,
}) => {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<MemoryItem['category']>('Personal');
  const [query, setQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('All');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    onAddMemory({
      title: title.trim(),
      content: content.trim(),
      category,
      source: 'manual',
    });
    setTitle('');
    setContent('');
  };

  const filtered = memories.filter((m) => {
    const matchesCat = filterCategory === 'All' || m.category === filterCategory;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      m.title.toLowerCase().includes(q) ||
      m.content.toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

  const level = Math.max(1, Math.floor(learningProfile.knowledgePoints / 25) + 1);
  const topTopics = Object.entries(learningProfile.topicCounts || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  return (
    <div className="nova-panel rounded-xl flex-1 h-full flex flex-col overflow-hidden">
      <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-base font-semibold text-white">
            Personal Memory &amp; Self-Learning
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            NOVA automatically learns from your questions and feedback over time, or you can save entries directly
          </p>
        </div>
        <div className="text-xs font-mono-tabular text-slate-400 shrink-0">
          Lv.{level} · {memories.length} {memories.length === 1 ? 'entry' : 'entries'}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto nova-scroll p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* Self-Learning & Evolution Card */}
          <div className="nova-surface-elevated rounded-xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-sky-400" />
                <h2 className="font-display text-sm font-semibold text-white">
                  Adaptive Learning Engine
                </h2>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={learningProfile.enabled}
                onClick={onToggleLearning}
                className={`w-10 h-5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                  learningProfile.enabled ? 'bg-sky-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                    learningProfile.enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-[#0C0F16] border border-white/[0.06] py-2 px-2">
                <div className="text-xs font-semibold font-mono-tabular text-sky-300">
                  Lv.{level}
                </div>
                <div className="text-[10px] text-slate-400">Growth</div>
              </div>
              <div className="rounded-lg bg-[#0C0F16] border border-white/[0.06] py-2 px-2">
                <div className="text-xs font-semibold font-mono-tabular text-white">
                  {learningProfile.totalInteractions}
                </div>
                <div className="text-[10px] text-slate-400">Exchanges</div>
              </div>
              <div className="rounded-lg bg-[#0C0F16] border border-white/[0.06] py-2 px-2">
                <div className="text-xs font-semibold font-mono-tabular text-emerald-300">
                  {learningProfile.adaptationRules.length}
                </div>
                <div className="text-[10px] text-slate-400">Rules Built</div>
              </div>
            </div>

            <div className="rounded-lg bg-[#0C0F16] border border-white/[0.06] p-2.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-0.5">
                Latest Insight
              </div>
              <p className="text-xs text-slate-200 leading-snug">
                {learningProfile.lastLearnedSummary}
              </p>
            </div>

            {topTopics.length > 0 && (
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1.5">
                  Top Learned Topics
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {topTopics.map(([topic, count]) => (
                    <span
                      key={topic}
                      className="px-2 py-0.5 rounded-md bg-[#0C0F16] border border-white/[0.08] text-[11px] text-slate-300"
                    >
                      {topic} <span className="text-slate-500">· {count}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {learningProfile.adaptationRules.length > 0 && (
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1.5">
                  Self-Built Response Rules
                </div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto nova-scroll pr-1">
                  {learningProfile.adaptationRules.map((rule, idx) => (
                    <div
                      key={`${idx}-${rule.slice(0, 12)}`}
                      className="flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0C0F16] border border-white/[0.06] text-[11px] text-slate-300"
                    >
                      <span className="leading-snug">{rule}</span>
                      <button
                        type="button"
                        onClick={() => onDeleteRule(idx)}
                        aria-label="Remove learned rule"
                        className="text-slate-500 hover:text-rose-300 cursor-pointer shrink-0"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Manual Memory Entry Form */}
          <form
            onSubmit={handleSave}
            className="nova-surface-elevated rounded-xl p-4 flex flex-col gap-3 h-fit"
          >
            <div className="flex items-center gap-2">
              <Brain className="w-4 h-4 text-sky-400" />
              <h2 className="font-display text-sm font-semibold text-white">
                Add Memory Manually
              </h2>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Preferred coding language"
                className="w-full h-9 px-3 rounded-lg bg-[#0C0F16] border border-white/[0.1] focus:border-sky-400/60 text-sm text-white placeholder:text-slate-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Category</label>
              <div className="grid grid-cols-2 gap-1.5">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`py-1.5 px-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      category === cat
                        ? 'bg-sky-500/15 border-sky-400/50 text-white'
                        : 'bg-[#0C0F16] border-white/[0.08] text-slate-300 hover:border-white/20'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Details
              </label>
              <textarea
                rows={3}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="What should NOVA remember about you?"
                className="w-full p-3 rounded-lg bg-[#0C0F16] border border-white/[0.1] focus:border-sky-400/60 text-sm text-white placeholder:text-slate-500 focus:outline-none resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={!title.trim() || !content.trim()}
              className="h-9 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-35 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Save Memory</span>
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search memories..."
                className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#151A26] border border-white/[0.08] focus:border-sky-400/60 text-xs text-white placeholder:text-slate-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1">
              {['All', ...CATEGORIES].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCategory(cat)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    filterCategory === cat
                      ? 'bg-sky-500/15 text-sky-300 border border-sky-400/40'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#151A26]/60 p-8 text-center">
              <p className="text-sm text-slate-400">
                No matching memories found. Add an entry on the left or chat with NOVA to let it learn automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filtered.map((item) => (
                <div
                  key={item.id}
                  className="nova-surface-elevated rounded-xl p-3.5 flex items-start justify-between gap-3 hover:border-white/20 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
                      <span className="text-sky-400 font-medium">{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                      {item.source === 'learned' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-400 font-medium">
                            Auto-learned
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="font-display text-sm font-semibold text-white">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      {item.content}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteMemory(item.id)}
                    aria-label={`Delete ${item.title}`}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
