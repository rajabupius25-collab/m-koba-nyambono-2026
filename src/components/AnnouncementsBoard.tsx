import { useState, type FormEvent } from 'react';
import { Bell, Check, Pencil, Pin, Trash2, X } from 'lucide-react';
import type { Announcement, AnnouncementCategory } from '../types';

export interface AnnouncementUpdatePayload {
  title: string;
  body: string;
  category: AnnouncementCategory;
  pinned: boolean;
}

interface AnnouncementsBoardProps {
  announcements: Announcement[];
  canManage?: boolean;
  onEdit?: (announcement: Announcement, updates: AnnouncementUpdatePayload) => Promise<void> | void;
  onTogglePin?: (announcement: Announcement) => void;
  onDelete?: (announcement: Announcement) => void;
  emptyText?: string;
}

const CATEGORIES: ('Zote' | AnnouncementCategory)[] = [
  'Zote',
  'Dharura',
  'Kikao',
  'Malipo',
  'Taarifa',
];

function getCategoryAccent(category: AnnouncementCategory): string {
  switch (category) {
    case 'Dharura':
      return 'text-rose-700 font-bold';
    case 'Kikao':
      return 'text-navy-900 font-semibold';
    case 'Malipo':
      return 'text-emerald-700 font-semibold';
    default:
      return 'text-gold-700 font-semibold';
  }
}

export function AnnouncementsBoard({
  announcements,
  canManage = false,
  onEdit,
  onTogglePin,
  onDelete,
  emptyText = 'Hakuna taarifa au matangazo mapya kutoka kwa viongozi kwa sasa.',
}: AnnouncementsBoardProps) {
  const [selectedCategory, setSelectedCategory] = useState<'Zote' | AnnouncementCategory>('Zote');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<AnnouncementCategory>('Taarifa');
  const [editBody, setEditBody] = useState('');
  const [editPinned, setEditPinned] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const visible =
    selectedCategory === 'Zote'
      ? announcements
      : announcements.filter((a) => a.category === selectedCategory);

  const startEdit = (item: Announcement) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditCategory(item.category);
    setEditBody(item.body);
    setEditPinned(item.pinned);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setSaving(false);
  };

  const submitEdit = async (e: FormEvent, item: Announcement) => {
    e.preventDefault();
    if (!onEdit || !editTitle.trim() || !editBody.trim() || saving) return;
    setSaving(true);
    try {
      await onEdit(item, {
        title: editTitle.trim(),
        body: editBody.trim(),
        category: editCategory,
        pinned: editPinned,
      });
      setEditingId(null);
    } catch {
      // Error feedback is handled by the parent action
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Bell className="w-4 h-4 text-navy-900 shrink-0" />
          <div>
            <h2 className="font-display text-base font-bold text-navy-900">
              Taarifa kutoka kwa Viongozi
            </h2>
            <p className="text-xs text-slate-500">
              Matangazo na maagizo muhimu yanayowafikia wanachama wote moja kwa moja.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 self-start">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-navy-900 shadow-xs'
                    : 'text-slate-600 hover:text-navy-900'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      <div className="divide-y divide-slate-100">
        {visible.length > 0 ? (
          visible.map((item) => {
            const isEditing = editingId === item.id;
            const wasEdited =
              Boolean(item.updatedAtMs) &&
              Boolean(item.createdAtMs) &&
              (item.updatedAtMs || 0) > (item.createdAtMs || 0) + 5000;

            return (
              <article
                key={item.id}
                className={`p-5 space-y-2 transition-colors ${
                  item.pinned ? 'bg-gold-50/55' : 'hover:bg-slate-50/60'
                }`}
              >
                {isEditing ? (
                  <form onSubmit={(e) => void submitEdit(e, item)} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Kichwa cha Taarifa
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={160}
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-navy-900/20"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Aina
                        </label>
                        <select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value as AnnouncementCategory)}
                          className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium"
                        >
                          <option value="Taarifa">Taarifa</option>
                          <option value="Kikao">Kikao</option>
                          <option value="Malipo">Malipo</option>
                          <option value="Dharura">Dharura</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Ujumbe Kamili
                      </label>
                      <textarea
                        rows={4}
                        required
                        maxLength={2000}
                        value={editBody}
                        onChange={(e) => setEditBody(e.target.value)}
                        className="w-full p-3 rounded-lg border border-slate-300 bg-white text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-navy-900/20"
                      />
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editPinned}
                          onChange={(e) => setEditPinned(e.target.checked)}
                          className="rounded border-slate-300 text-navy-900 focus:ring-navy-900"
                        />
                        Bandika juu kabisa
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={cancelEdit}
                          disabled={saving}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                          Ghairi
                        </button>
                        <button
                          type="submit"
                          disabled={saving}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                        >
                          <Check className="w-3.5 h-3.5" />
                          {saving ? 'Inahifadhi...' : 'Hifadhi Mabadiliko'}
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                          <span className={getCategoryAccent(item.category)}>{item.category}</span>
                          {item.pinned && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-navy-900 font-semibold">
                                <Pin className="w-3 h-3" />
                                Imebandikwa Juu
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{item.dateText}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.authorName}</span>
                          {wasEdited && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="italic text-slate-400">Imehaririwa</span>
                            </>
                          )}
                        </div>
                        <h3 className="font-display text-sm sm:text-base font-bold text-navy-900">
                          {item.title}
                        </h3>
                      </div>

                      {canManage && (
                        <div className="flex items-center gap-1 shrink-0">
                          {onEdit && (
                            <button
                              type="button"
                              onClick={() => startEdit(item)}
                              title="Hariri tangazo"
                              aria-label="Hariri tangazo"
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-slate-500 hover:text-navy-900 hover:bg-slate-100 text-[11px] font-semibold transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Hariri</span>
                            </button>
                          )}
                          {onTogglePin && (
                            <button
                              type="button"
                              onClick={() => onTogglePin(item)}
                              title={item.pinned ? 'Bandua kutoka juu' : 'Bandika juu'}
                              aria-label={item.pinned ? 'Bandua tangazo' : 'Bandika tangazo juu'}
                              className={`p-1.5 rounded-lg transition-colors ${
                                item.pinned
                                  ? 'text-gold-700 bg-gold-100 hover:bg-gold-100/70'
                                  : 'text-slate-400 hover:text-navy-900 hover:bg-slate-100'
                              }`}
                            >
                              <Pin className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onDelete && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              title="Futa tangazo"
                              aria-label="Futa tangazo"
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-rose-600 hover:text-rose-800 hover:bg-rose-50 text-[11px] font-semibold transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Futa</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    {confirmDeleteId === item.id && onDelete && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
                        <span className="font-medium">
                          Una uhakika unataka kufuta taarifa hii kwa wanachama wote?
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-3 py-1 rounded-md bg-white border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition-colors"
                          >
                            Ghairi
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDelete(item);
                            }}
                            className="px-3 py-1 rounded-md bg-rose-700 hover:bg-rose-800 text-white font-semibold transition-colors"
                          >
                            Ndiyo, Futa
                          </button>
                        </div>
                      </div>
                    )}
                    <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-line leading-relaxed max-w-3xl">
                      {item.body}
                    </p>
                  </>
                )}
              </article>
            );
          })
        ) : (
          <p className="py-10 px-5 text-center text-xs text-slate-400">{emptyText}</p>
        )}
      </div>
    </div>
  );
}
