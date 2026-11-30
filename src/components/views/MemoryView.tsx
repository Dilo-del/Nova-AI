import React, { useState } from 'react';
import { Brain, Plus, Search, Trash2 } from 'lucide-react';
import { formatRelativeTime } from '../../data/defaults';
import type { MemoryItem, PerformanceMode } from '../../types';

interface MemoryViewProps {
  memories: MemoryItem[];
  performanceMode: PerformanceMode;
  onAddMemory: (item: Omit<MemoryItem, 'id' | 'createdAt'>) => void;
  onDeleteMemory: (id: string) => void;
}

const CATEGORIES: Array<MemoryItem['category']> = [
  'Personal',
  'Work',
  'Preference',
  'Goal',
];

export const MemoryView: React.FC<MemoryViewProps> = ({
  memories,
  performanceMode,
  onAddMemory,
  onDeleteMemory,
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

  return (
    <div
      className={`nova-panel ${
        performanceMode !== 'eco' ? 'nova-panel-blur' : ''
      } rounded-2xl flex-1 h-full flex flex-col overflow-hidden`}
    >
      <div className="px-5 py-3.5 border-b border-sky-400/15 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-lg font-bold text-white">
            Personal Memory Vault
          </h1>
          <p className="text-xs text-slate-300/80">
            Save facts, preferences, and goals NOVA AI uses automatically during conversations
          </p>
        </div>
        <div className="text-xs font-mono-tabular text-sky-300 shrink-0">
          {memories.length} {memories.length === 1 ? 'memory' : 'memories'}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto nova-scroll p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Add New Memory Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-5 bg-[#07102a]/85 border border-sky-400/20 rounded-2xl p-4 flex flex-col gap-3.5 h-fit"
        >
          <div className="flex items-center gap-2">
            <Brain className="w-4 h-4 text-sky-300" />
            <h2 className="font-display text-sm font-semibold text-white">
              Add Personal Memory
            </h2>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Favorite coding language"
              className="w-full h-9 px-3 rounded-lg bg-[#091536] border border-sky-400/25 focus:border-sky-400/70 text-sm text-white placeholder:text-slate-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Category</label>
            <div className="grid grid-cols-2 gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`py-1.5 px-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    category === cat
                      ? 'bg-sky-500/25 border-sky-400/60 text-white'
                      : 'bg-[#091536] border-sky-400/15 text-slate-300 hover:border-sky-400/35'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Memory Details
            </label>
            <textarea
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="What should NOVA remember about you?"
              className="w-full p-3 rounded-lg bg-[#091536] border border-sky-400/25 focus:border-sky-400/70 text-sm text-white placeholder:text-slate-500 focus:outline-none resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={!title.trim() || !content.trim()}
            className="h-10 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 disabled:opacity-40 text-white text-sm font-medium flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Save Memory</span>
          </button>
        </form>

        {/* Right: Saved Memories List */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search saved memories..."
                className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#091536] border border-sky-400/20 focus:border-sky-400/60 text-xs text-white placeholder:text-slate-400 focus:outline-none"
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
                      ? 'bg-sky-500/25 text-sky-200 border border-sky-400/45'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-sky-400/15 bg-[#07102a]/55 p-8 text-center">
              <p className="text-sm text-slate-300">
                No matching memories found. Save a personal note on the left to help NOVA tailor every response.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filtered.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-[#07102a]/85 border border-sky-400/20 p-3.5 flex items-start justify-between gap-3 hover:border-sky-400/40 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
                      <span className="text-sky-300 font-medium">{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                    <h3 className="font-display text-sm font-semibold text-white">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-300/90 mt-1 leading-relaxed">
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
