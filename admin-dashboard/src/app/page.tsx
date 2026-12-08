'use client';

import React, { useState, useEffect } from 'react';
import Navbar from '../components/Navbar';
import TemplateCard from '../components/TemplateCard';
import CreateTemplateModal from '../components/CreateTemplateModal';
import VisualTimelineEditor from '../components/VisualTimelineEditor';
import AdminLogin from '../components/AdminLogin';
import CustomersPanel from '../components/CustomersPanel';
import { InvitationTemplate } from '../types/template';
import { Film, Sparkles, Filter, RefreshCw, AlertCircle, Layers, CheckCircle, FolderInput, X } from 'lucide-react';

export default function AdminDashboardPage() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [adminUser, setAdminUser] = useState<string>('admin');
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);

  const [templates, setTemplates] = useState<InvitationTemplate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Check Admin session on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem('my_invitation_admin_session');
      if (stored) {
        const session = JSON.parse(stored);
        if (session && session.user) {
          setAdminUser(session.user);
          setIsAuthenticated(true);
        }
      }
    } catch (_) {}
    setIsCheckingAuth(false);
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('my_invitation_admin_session');
    setIsAuthenticated(false);
  };

  // Filters
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedOrientation, setSelectedOrientation] = useState('All');

  // Modal / Editor State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<InvitationTemplate | null>(null);
  const [activeTab, setActiveTab] = useState('templates');

  // Rename & Relocate Modal State
  const [relocatingTemplate, setRelocatingTemplate] = useState<InvitationTemplate | null>(null);
  const [relocTitle, setRelocTitle] = useState('');
  const [relocCategory, setRelocCategory] = useState('Wedding');
  const [relocReligion, setRelocReligion] = useState('Hindu');
  const [relocOrientation, setRelocOrientation] = useState<'16:9' | '9:16'>('16:9');
  const [relocBadgeText, setRelocBadgeText] = useState('');
  const [relocDescription, setRelocDescription] = useState('');
  const [isRelocatingSaving, setIsRelocatingSaving] = useState(false);

  // Categories state with local persistence
  const DEFAULT_CATEGORIES = ['All', 'Wedding', 'English Invitation', 'Reception', 'Half Saree', 'Engagement', 'First Birthday', 'Birthday', 'Anniversary', 'Festivals', 'House Warming'];
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [isAddingCategory, setIsAddingCategory] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('my_invitation_admin_categories');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          let merged = parsed.includes('All') ? [...parsed] : ['All', ...parsed];
          if (!merged.includes('English Invitation')) {
            const wedIdx = merged.indexOf('Wedding');
            if (wedIdx >= 0) {
              merged.splice(wedIdx + 1, 0, 'English Invitation');
            } else {
              merged.push('English Invitation');
            }
          }
          setCategories(merged);
        }
      }
    } catch (_) {}
  }, []);

  const handleAddCategory = () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    if (categories.some(c => c.toLowerCase() === trimmed.toLowerCase())) {
      alert('Category already exists');
      return;
    }
    const updated = [...categories, trimmed];
    setCategories(updated);
    localStorage.setItem('my_invitation_admin_categories', JSON.stringify(updated));
    setNewCategoryName('');
    setIsAddingCategory(false);
  };

  const handleRemoveCategory = (catToRemove: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (catToRemove === 'All' || catToRemove === 'Wedding') {
      alert('Cannot delete standard system category');
      return;
    }
    if (confirm(`Delete category "${catToRemove}"?`)) {
      const updated = categories.filter(c => c !== catToRemove);
      setCategories(updated);
      localStorage.setItem('my_invitation_admin_categories', JSON.stringify(updated));
      if (selectedCategory === catToRemove) setSelectedCategory('All');
    }
  };

  const orientations = ['All', '16:9', '9:16'];

  const fetchTemplates = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/templates');
      if (!res.ok) throw new Error(`Server returned ${res.status}`);
      const data = await res.json();
      setTemplates(data.templates || []);
    } catch (err: any) {
      console.error('Failed to load templates:', err);
      setError(err.message || 'Could not connect to backend server');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTemplates();
  }, []);

  const handleDeleteTemplate = async (id: string) => {
    try {
      const res = await fetch(`/api/templates/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setTemplates((prev) => prev.filter((t) => t.id !== id));
      } else {
        alert('Failed to delete template');
      }
    } catch (err: any) {
      alert(`Delete error: ${err.message}`);
    }
  };

  const handleTemplateSaved = (updated: InvitationTemplate) => {
    setTemplates((prev) =>
      prev.map((t) => (t.id === updated.id ? updated : t))
    );
  };

  const handleOpenRenameRelocate = (tmpl: InvitationTemplate) => {
    setRelocatingTemplate(tmpl);
    setRelocTitle(tmpl.title || '');
    setRelocCategory(tmpl.category || 'Wedding');
    setRelocReligion(tmpl.religion || 'Hindu');
    setRelocOrientation(tmpl.orientation || '16:9');
    setRelocBadgeText(tmpl.badgeText || '');
    setRelocDescription(tmpl.description || '');
  };

  const handleSaveRenameRelocate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!relocatingTemplate || !relocTitle.trim()) return;
    setIsRelocatingSaving(true);
    try {
      // Fetch full template first so textElements and imageElements are preserved safely
      let fullBase: InvitationTemplate = relocatingTemplate;
      try {
        const fullRes = await fetch(`/api/templates/${relocatingTemplate.id}`);
        if (fullRes.ok) {
          const fullJson = await fullRes.json();
          if (fullJson && fullJson.id) fullBase = fullJson;
        }
      } catch (_) {}

      const updatedPayload: InvitationTemplate = {
        ...fullBase,
        title: relocTitle.trim(),
        category: relocCategory,
        religion: relocReligion,
        orientation: relocOrientation,
        badgeText: relocBadgeText,
        description: relocDescription,
        isPublished: true,
      };

      const res = await fetch(`/api/templates/${relocatingTemplate.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedPayload),
      });
      const data = await res.json();
      if (res.ok) {
        handleTemplateSaved(updatedPayload);
        setRelocatingTemplate(null);
      } else {
        alert(data.error || 'Failed to rename/relocate template');
      }
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    } finally {
      setIsRelocatingSaving(false);
    }
  };

  const handleEditTemplate = async (tmpl: InvitationTemplate) => {
    // Immediate safe fallback so editor opens instantly without throwing
    const safeTmpl: InvitationTemplate = {
      ...tmpl,
      textElements: tmpl.textElements || [],
      imageElements: tmpl.imageElements || [],
    };
    setEditingTemplate(safeTmpl);

    // Fetch the full rich config (with all text & photo placeholders from template_versions)
    try {
      const res = await fetch(`/api/templates/${tmpl.id}`);
      if (res.ok) {
        const fullTmpl = await res.json();
        if (fullTmpl && fullTmpl.id) {
          setEditingTemplate({
            ...fullTmpl,
            textElements: fullTmpl.textElements || [],
            imageElements: fullTmpl.imageElements || [],
          });
        }
      }
    } catch (err) {
      console.warn('Could not fetch full template configuration:', err);
    }
  };

  // Render loading state while reading localStorage session
  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[#0A0A10] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-amber-400 border-t-transparent animate-spin" />
      </div>
    );
  }

  // Require Admin Login if not authenticated
  if (!isAuthenticated) {
    return (
      <AdminLogin
        onLoginSuccess={(user) => {
          setAdminUser(user);
          setIsAuthenticated(true);
        }}
      />
    );
  }

  // If in Visual Timeline Editor mode, render editor full-screen
  if (editingTemplate) {
    return (
      <VisualTimelineEditor
        template={editingTemplate}
        categories={categories}
        onBack={() => setEditingTemplate(null)}
        onSave={handleTemplateSaved}
      />
    );
  }

  // Filter templates
  const filteredTemplates = templates.filter((t) => {
    if (selectedCategory !== 'All' && t.category.toLowerCase() !== selectedCategory.toLowerCase()) {
      return false;
    }
    if (selectedOrientation !== 'All' && t.orientation !== selectedOrientation) {
      return false;
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-[#0A0A10] flex flex-col">
      <Navbar
        onNewTemplateClick={() => setIsCreateModalOpen(true)}
        activeTab={activeTab}
        onTabChange={(tab) => setActiveTab(tab)}
        adminUser={adminUser}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Hero Banner */}
        <div className="relative rounded-3xl bg-gradient-to-r from-[#1E1711] via-[#14121F] to-[#12121D] p-8 border border-[#2D232A] overflow-hidden shadow-2xl">
          <div className="absolute top-0 right-0 -mr-16 -mt-16 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="relative z-10 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-semibold mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              Dynamic Video Invitation Configuration Engine
            </div>
            <h1 className="font-playfair text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Admin Template Studio & Visual Timeline Editor
            </h1>
            <p className="text-sm text-slate-300 mt-2.5 leading-relaxed">
              Design video invitations once by positioning dynamic text overlays and multiple photo placeholders (up to 5 photos) with animated ink reveals, brush strokes, and exact timestamps. Customers automatically generate personalized 1080p videos.
            </p>
          </div>
        </div>

        {activeTab === 'customers' ? (
          <CustomersPanel />
        ) : (
        <div className="space-y-6">
            {/* Filter Bar */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-2xl bg-[#13131D] border border-[#232334]">
              {/* Category pills with Add & Delete capability */}
              <div className="flex items-center gap-2 overflow-x-auto max-w-full pb-1 sm:pb-0">
                {categories.map((cat) => (
                  <div
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`group relative flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-all ${
                      selectedCategory === cat
                        ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-black shadow-md shadow-amber-500/20'
                        : 'bg-[#181824] hover:bg-white/5 text-slate-400 hover:text-white border border-[#26263A]'
                    }`}
                  >
                    <span>{cat}</span>
                    {cat !== 'All' && cat !== 'Wedding' && (
                      <span
                        onClick={(e) => handleRemoveCategory(cat, e)}
                        className="opacity-0 group-hover:opacity-100 hover:text-rose-400 text-[10px] ml-0.5 p-0.5 rounded-full transition-opacity"
                        title={`Delete ${cat} category`}
                      >
                        ✕
                      </span>
                    )}
                  </div>
                ))}

                {isAddingCategory ? (
                  <div className="flex items-center gap-1.5 bg-[#181824] px-2.5 py-1 rounded-xl border border-amber-500/40">
                    <input
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="Category name..."
                      className="bg-transparent text-xs text-white outline-none w-28 placeholder:text-slate-500"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleAddCategory();
                        if (e.key === 'Escape') setIsAddingCategory(false);
                      }}
                    />
                    <button
                      onClick={handleAddCategory}
                      className="text-xs text-amber-400 font-bold hover:text-amber-300"
                    >
                      ✓
                    </button>
                    <button
                      onClick={() => setIsAddingCategory(false)}
                      className="text-xs text-slate-400 hover:text-white"
                    >
                      ✕
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setIsAddingCategory(true)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#181824] hover:bg-amber-500/10 text-amber-400 border border-amber-500/30 transition-all"
                    title="Add new category"
                  >
                    <span>+ Add</span>
                  </button>
                )}
              </div>

              {/* Orientation & Actions */}
              <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                <div className="flex items-center gap-1.5 bg-[#181824] p-1 rounded-xl border border-[#26263A]">
                  {orientations.map((ori) => (
                    <button
                      key={ori}
                      onClick={() => setSelectedOrientation(ori)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                        selectedOrientation === ori
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {ori}
                    </button>
                  ))}
                </div>

                <button
                  onClick={fetchTemplates}
                  className="p-2 rounded-xl bg-[#181824] border border-[#26263A] text-slate-400 hover:text-white hover:border-slate-500 transition-colors"
                  title="Refresh templates catalog"
                >
                  <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Error Message */}
            {error && (
              <div className="flex items-center gap-3 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <span>{error}. Please verify the backend service on port 5000 is active.</span>
              </div>
            )}

            {/* Templates Grid */}
            {isLoading ? (
              <div className="py-24 text-center text-slate-400 space-y-3">
                <div className="w-10 h-10 mx-auto rounded-full border-2 border-amber-500 border-t-transparent animate-spin" />
                <p className="text-sm font-medium">Loading templates catalog from backend...</p>
              </div>
            ) : filteredTemplates.length === 0 ? (
              <div className="py-24 text-center bg-[#111119] rounded-3xl border border-[#222232] space-y-4">
                <Layers className="w-12 h-12 mx-auto text-slate-600" />
                <h3 className="text-base font-bold text-white">No Templates Found</h3>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  No templates match the selected filter criteria. Create your first dynamic invitation template now.
                </p>
                <button
                  onClick={() => setIsCreateModalOpen(true)}
                  className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs tracking-wide shadow-lg shadow-amber-500/20 transition-all"
                >
                  Create Invitation Template
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredTemplates.map((template) => (
                  <TemplateCard
                    key={template.id}
                    template={template}
                    onSelect={(tmpl) => handleEditTemplate(tmpl)}
                    onDelete={handleDeleteTemplate}
                    onRenameRelocate={handleOpenRenameRelocate}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Rename & Relocate Template Modal */}
      {relocatingTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-md bg-[#13131D] rounded-2xl border border-[#2B2B3E] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#242436] flex items-center justify-between bg-[#161622]">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/30">
                  <FolderInput className="w-4 h-4 text-amber-400" />
                </div>
                <div>
                  <h3 className="font-playfair text-base font-bold text-white">Rename & Relocate Template</h3>
                  <p className="text-[11px] text-slate-400">Move to another occasion without losing timeline work</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRelocatingTemplate(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveRenameRelocate} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Template Name / Title *</label>
                <input
                  type="text"
                  value={relocTitle}
                  onChange={(e) => setRelocTitle(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#1A1A26] border border-[#2C2C40] focus:border-amber-500 text-xs text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Move to Category *</label>
                  <select
                    value={relocCategory}
                    onChange={(e) => setRelocCategory(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#1A1A26] border border-[#2C2C40] focus:border-amber-500 text-xs text-white outline-none"
                  >
                    {categories.filter((c) => c !== 'All').map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Religion / Style</label>
                  <select
                    value={relocReligion}
                    onChange={(e) => setRelocReligion(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#1A1A26] border border-[#2C2C40] focus:border-amber-500 text-xs text-white outline-none"
                  >
                    <option value="Hindu">Hindu</option>
                    <option value="Muslim">Muslim</option>
                    <option value="Christian">Christian</option>
                    <option value="Secular">Secular</option>
                    <option value="Modern">Modern</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Orientation</label>
                  <select
                    value={relocOrientation}
                    onChange={(e) => setRelocOrientation(e.target.value as '16:9' | '9:16')}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#1A1A26] border border-[#2C2C40] focus:border-amber-500 text-xs text-white outline-none"
                  >
                    <option value="16:9">16:9 Horizontal</option>
                    <option value="9:16">9:16 Vertical</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Badge Text</label>
                  <input
                    type="text"
                    value={relocBadgeText}
                    onChange={(e) => setRelocBadgeText(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#1A1A26] border border-[#2C2C40] text-xs text-white outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Description</label>
                <textarea
                  value={relocDescription}
                  onChange={(e) => setRelocDescription(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl bg-[#1A1A26] border border-[#2C2C40] text-xs text-white outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#242436]">
                <button
                  type="button"
                  onClick={() => setRelocatingTemplate(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRelocatingSaving}
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs disabled:opacity-50"
                >
                  {isRelocatingSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Template Modal */}
      <CreateTemplateModal
        isOpen={isCreateModalOpen}
        categories={categories.filter(c => c !== 'All')}
        onClose={() => setIsCreateModalOpen(false)}
        onCreated={(newTemplate) => {
          setTemplates((prev) => [newTemplate, ...prev]);
          setEditingTemplate(newTemplate);
        }}
      />
    </div>
  );
}

