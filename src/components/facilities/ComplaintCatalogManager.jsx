import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  Wrench,
  Plus,
  Edit2,
  Trash2,
  Search,
  RefreshCw,
  X,
  Tag,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import ConfirmDialog from '../common/ConfirmDialog';
import {
  syncComplaintCategoryToSupabase,
  syncComplaintProblemToSupabase,
  deleteComplaintCategoryFromSupabase,
  deleteComplaintProblemFromSupabase,
} from '../../services/facilitiesService';

export default function ComplaintCatalogManager({
  categories = [],
  onUpdateCategories,
  onRefreshFromSupabase,
  onShowToast,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCategoryIds, setExpandedCategoryIds] = useState({});
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Category modal state (includes inline subcategory table)
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [catForm, setCatForm] = useState({
    name: '',
    problems: [],
  });
  const [newSubcategoryInput, setNewSubcategoryInput] = useState('');
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const categoryFormRef = useRef(null);

  // Standalone Subcategory / Problem modal state
  const [showProblemModal, setShowProblemModal] = useState(false);
  const [problemParentCategory, setProblemParentCategory] = useState(null);
  const [editingProblem, setEditingProblem] = useState(null);
  const [probName, setProbName] = useState('');
  const [isSavingProblem, setIsSavingProblem] = useState(false);

  // Delete confirmation state
  const [pendingDelete, setPendingDelete] = useState(null); // { type: 'category' | 'problem', category, problem? }
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const onVoiceCommand = (e) => {
      const intent = e?.detail;
      if (!intent) return;
      if (intent.action === 'open_create_category') {
        handleOpenAddCategory();
      } else if (intent.action === 'fill_form' && intent.fields && showCategoryModal) {
        const f = intent.fields;
        const catName = f.categoryName || f.name;
        if (catName) setCatForm((prev) => ({ ...prev, name: catName }));
        if (f.problemName) setNewSubcategoryInput(f.problemName);
      } else if (intent.action === 'submit_form' && showCategoryModal) {
        categoryFormRef.current?.requestSubmit();
      }
    };
    window.addEventListener('abc_voice_command', onVoiceCommand);
    return () => window.removeEventListener('abc_voice_command', onVoiceCommand);
  }, [showCategoryModal]);

  const totalProblems = useMemo(
    () => categories.reduce((sum, cat) => sum + (cat.problems?.length || 0), 0),
    [categories]
  );

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return categories;
    return categories
      .map((cat) => {
        const catMatches = (cat.name || '').toLowerCase().includes(q);
        const matchingProblems = (cat.problems || []).filter((p) =>
          (p.name || '').toLowerCase().includes(q)
        );
        if (catMatches) return cat;
        if (matchingProblems.length > 0) {
          return { ...cat, problems: matchingProblems };
        }
        return null;
      })
      .filter(Boolean);
  }, [categories, searchQuery]);

  const toggleExpand = (catId) => {
    setExpandedCategoryIds((prev) => ({
      ...prev,
      [catId]: prev[catId] === false,
    }));
  };

  const isExpanded = (catId) => expandedCategoryIds[catId] !== false;

  const handleFetchFromSupabase = async () => {
    if (!onRefreshFromSupabase) return;
    setIsRefreshing(true);
    try {
      await onRefreshFromSupabase();
    } finally {
      setIsRefreshing(false);
    }
  };

  // Category CRUD (with inline subcategories table)
  const handleOpenAddCategory = () => {
    setEditingCategory(null);
    setCatForm({
      name: '',
      problems: [],
    });
    setNewSubcategoryInput('');
    setShowCategoryModal(true);
  };

  const handleOpenEditCategory = (cat) => {
    setEditingCategory(cat);
    setCatForm({
      name: cat.name || '',
      problems: (cat.problems || []).map((p) => ({
        id: p.id,
        name: p.name || '',
      })),
    });
    setNewSubcategoryInput('');
    setShowCategoryModal(true);
  };

  const handleAddInlineSubcategory = () => {
    const trimmed = newSubcategoryInput.trim();
    if (!trimmed) return;
    setCatForm((prev) => ({
      ...prev,
      problems: [
        ...prev.problems,
        {
          id: `prob_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: trimmed,
        },
      ],
    }));
    setNewSubcategoryInput('');
  };

  const handleUpdateInlineSubcategory = (probId, value) => {
    setCatForm((prev) => ({
      ...prev,
      problems: prev.problems.map((p) =>
        p.id === probId ? { ...p, name: value } : p
      ),
    }));
  };

  const handleRemoveInlineSubcategory = (probId) => {
    setCatForm((prev) => ({
      ...prev,
      problems: prev.problems.filter((p) => p.id !== probId),
    }));
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    const trimmedName = catForm.name.trim();
    if (!trimmedName) return;

    // Include any pending text typed in the subcategory input
    const pendingSub = newSubcategoryInput.trim();
    const rawProblems = pendingSub
      ? [
          ...catForm.problems,
          {
            id: `prob_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: pendingSub,
          },
        ]
      : catForm.problems;

    const cleanedProblems = rawProblems
      .map((p) => ({
        id: String(p.id),
        name: String(p.name || '').trim(),
      }))
      .filter((p) => p.name.length > 0);

    const removedProblemIds = editingCategory
      ? (editingCategory.problems || [])
          .filter((oldP) => !cleanedProblems.some((newP) => String(newP.id) === String(oldP.id)))
          .map((oldP) => String(oldP.id))
      : [];

    setIsSavingCategory(true);
    try {
      const record = {
        id: editingCategory ? editingCategory.id : `cat_${Date.now()}`,
        name: trimmedName,
        problems: cleanedProblems,
      };

      const syncResult = await syncComplaintCategoryToSupabase(record, removedProblemIds);
      if (!syncResult.success && !syncResult.localOnly) {
        onShowToast?.(
          `Category was not saved: ${syncResult.error || 'Supabase sync failed.'}`,
          'error'
        );
        return;
      }

      const next = editingCategory
        ? categories.map((c) => (c.id === editingCategory.id ? record : c))
        : [...categories, record];

      onUpdateCategories(next);
      setNewSubcategoryInput('');
      setShowCategoryModal(false);

      if (syncResult.localOnly) {
        onShowToast?.(
          editingCategory
            ? 'Category updated locally (Supabase not configured).'
            : 'Category added locally (Supabase not configured).',
          'warning'
        );
      } else {
        onShowToast?.(
          editingCategory
            ? `Category "${record.name}" & ${record.problems.length} subcategories updated.`
            : `Category "${record.name}" & ${record.problems.length} subcategories saved.`,
          'success'
        );
      }
    } finally {
      setIsSavingCategory(false);
    }
  };

  // Standalone Subcategory / Problem CRUD
  const handleOpenAddProblem = (cat) => {
    setProblemParentCategory(cat);
    setEditingProblem(null);
    setProbName('');
    setShowProblemModal(true);
  };

  const handleOpenEditProblem = (cat, prob) => {
    setProblemParentCategory(cat);
    setEditingProblem(prob);
    setProbName(prob.name || '');
    setShowProblemModal(true);
  };

  const handleSaveProblem = async (e) => {
    e.preventDefault();
    const trimmedName = probName.trim();
    if (!trimmedName || !problemParentCategory) return;

    setIsSavingProblem(true);
    try {
      const record = {
        id: editingProblem ? editingProblem.id : `prob_${Date.now()}`,
        name: trimmedName,
      };

      const syncResult = await syncComplaintProblemToSupabase(
        record,
        problemParentCategory.id
      );
      if (!syncResult.success && !syncResult.localOnly) {
        onShowToast?.(
          `Subcategory was not saved: ${syncResult.error || 'Supabase sync failed.'}`,
          'error'
        );
        return;
      }

      const next = categories.map((c) => {
        if (c.id !== problemParentCategory.id) return c;
        const existingProblems = c.problems || [];
        const updatedProblems = editingProblem
          ? existingProblems.map((p) => (p.id === editingProblem.id ? record : p))
          : [...existingProblems, record];
        return { ...c, problems: updatedProblems };
      });

      onUpdateCategories(next);
      setShowProblemModal(false);

      if (syncResult.localOnly) {
        onShowToast?.(
          editingProblem
            ? 'Subcategory updated locally (Supabase not configured).'
            : 'Subcategory added locally (Supabase not configured).' ,
          'warning'
        );
      } else {
        onShowToast?.(
          editingProblem
            ? `Subcategory "${record.name}" updated.`
            : `Subcategory "${record.name}" added to ${problemParentCategory.name}.`,
          'success'
        );
      }
    } finally {
      setIsSavingProblem(false);
    }
  };

  // Delete Category or Problem
  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      if (pendingDelete.type === 'category') {
        const cat = pendingDelete.category;
        const syncResult = await deleteComplaintCategoryFromSupabase(cat.id);
        if (!syncResult.success && !syncResult.localOnly) {
          onShowToast?.(
            `Delete failed: ${syncResult.error || 'Supabase delete failed.'}`,
            'error'
          );
          return;
        }
        const next = categories.filter((c) => c.id !== cat.id);
        onUpdateCategories(next);
        onShowToast?.(`Deleted category "${cat.name}".`, 'info');
      } else if (pendingDelete.type === 'problem') {
        const { category, problem } = pendingDelete;
        const syncResult = await deleteComplaintProblemFromSupabase(problem.id);
        if (!syncResult.success && !syncResult.localOnly) {
          onShowToast?.(
            `Delete failed: ${syncResult.error || 'Supabase delete failed.'}`,
            'error'
          );
          return;
        }
        const next = categories.map((c) =>
          c.id === category.id
            ? {
                ...c,
                problems: (c.problems || []).filter((p) => p.id !== problem.id),
              }
            : c
        );
        onUpdateCategories(next);
        onShowToast?.(`Deleted subcategory "${problem.name}".`, 'info');
      }
      setPendingDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-neutral-900 dark:text-white flex items-center gap-2">
            <Wrench className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Complaint Categories & Subcategories</span>
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            {categories.length} categories • {totalProblems} subcategories / problems
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search category or problem..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs text-neutral-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <button
            type="button"
            onClick={handleFetchFromSupabase}
            disabled={isRefreshing}
            className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 text-xs font-bold text-neutral-700 dark:text-neutral-200 flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Fetching...' : 'Fetch'}</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAddCategory}
            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Category</span>
          </button>
        </div>
      </div>

      {/* Categories List */}
      {filteredCategories.length === 0 ? (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-8 text-center space-y-2">
          <Wrench className="w-8 h-8 text-neutral-300 dark:text-neutral-700 mx-auto" />
          <p className="text-sm font-bold text-neutral-700 dark:text-neutral-300">
            {searchQuery
              ? 'No matching complaint categories or subcategories'
              : 'No complaint categories found'}
          </p>
          <p className="text-xs text-neutral-500">
            {searchQuery
              ? 'Try another search term or clear the filter.'
              : 'Add a complaint category or click Fetch to load from Supabase.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredCategories.map((cat) => {
            const expanded = isExpanded(cat.id);
            const problems = cat.problems || [];
            return (
              <div
                key={cat.id}
                className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden shadow-xs"
              >
                {/* Category Header Row */}
                <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-neutral-50/70 dark:bg-neutral-950/40 border-b border-neutral-200 dark:border-neutral-800">
                  <button
                    type="button"
                    onClick={() => toggleExpand(cat.id)}
                    className="flex items-center gap-2.5 text-left min-w-0"
                  >
                    {expanded ? (
                      <ChevronDown className="w-4 h-4 text-neutral-500 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-neutral-500 shrink-0" />
                    )}
                    <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                      <Tag className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex items-center gap-2">
                      <h3 className="text-xs sm:text-sm font-bold text-neutral-900 dark:text-white truncate">
                        {cat.name}
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-neutral-200/70 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 shrink-0">
                        {problems.length} {problems.length === 1 ? 'problem' : 'problems'}
                      </span>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenAddProblem(cat)}
                      className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 text-[11px] font-bold flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Subcategory</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEditCategory(cat)}
                      title="Edit Category & Subcategories"
                      className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete({ type: 'category', category: cat })}
                      title="Delete Category"
                      className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Subcategories / Problems List */}
                {expanded && (
                  <div className="p-3 sm:p-4">
                    {problems.length === 0 ? (
                      <div className="text-center py-4 text-xs text-neutral-500">
                        No subcategories yet. Click{' '}
                        <button
                          type="button"
                          onClick={() => handleOpenAddProblem(cat)}
                          className="text-indigo-600 dark:text-indigo-400 font-bold hover:underline"
                        >
                          + Add Subcategory
                        </button>{' '}
                        to add one.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {problems.map((prob) => (
                          <div
                            key={prob.id}
                            className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/30 flex items-center justify-between gap-2"
                          >
                            <p className="text-xs font-semibold text-neutral-900 dark:text-white truncate">
                              {prob.name}
                            </p>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleOpenEditProblem(cat, prob)}
                                title="Edit Subcategory"
                                className="p-1 rounded-md text-neutral-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingDelete({
                                    type: 'problem',
                                    category: cat,
                                    problem: prob,
                                  })
                                }
                                title="Delete Subcategory"
                                className="p-1 rounded-md text-neutral-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Category Modal (with Subcategories Table) */}
      {showCategoryModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 w-full max-w-lg shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm text-neutral-900 dark:text-white flex items-center gap-2">
                <Tag className="w-4 h-4 text-blue-600" />
                <span>{editingCategory ? 'Edit Complaint Category' : 'Add Complaint Category'}</span>
              </h4>
              <button
                type="button"
                onClick={() => setShowCategoryModal(false)}
                className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form ref={categoryFormRef} onSubmit={handleSaveCategory} className="space-y-4 text-xs">
              <div>
                <label className="block text-neutral-500 font-mono mb-1">Category Name *</label>
                <input
                  type="text"
                  value={catForm.name}
                  onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                  placeholder="e.g. HVAC, Plumbing, Electrical"
                  required
                  autoFocus
                  className="w-full px-3 py-2 rounded-lg bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white"
                />
              </div>

              {/* Subcategories / Problems Table inside Category Form */}
              <div className="space-y-2 border-t border-neutral-200 dark:border-neutral-800 pt-3">
                <div className="flex items-center justify-between">
                  <label className="text-neutral-700 dark:text-neutral-300 font-bold">
                    Subcategories / Problems ({catForm.problems.length})
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newSubcategoryInput}
                    onChange={(e) => setNewSubcategoryInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddInlineSubcategory();
                      }
                    }}
                    placeholder="Type subcategory / problem name..."
                    className="flex-1 px-3 py-2 rounded-lg bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddInlineSubcategory}
                    className="px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                {catForm.problems.length > 0 && (
                  <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-neutral-100 dark:bg-neutral-800/80 text-[10px] font-mono uppercase text-neutral-500">
                          <th className="py-2 px-3 w-10">#</th>
                          <th className="py-2 px-3">Subcategory / Problem Name</th>
                          <th className="py-2 px-3 w-14 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                        {catForm.problems.map((prob, idx) => (
                          <tr key={prob.id} className="bg-white dark:bg-neutral-900">
                            <td className="py-1.5 px-3 font-mono text-neutral-400">{idx + 1}</td>
                            <td className="py-1.5 px-3">
                              <input
                                type="text"
                                value={prob.name}
                                onChange={(e) =>
                                  handleUpdateInlineSubcategory(prob.id, e.target.value)
                                }
                                className="w-full px-2 py-1 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs text-neutral-900 dark:text-white"
                              />
                            </td>
                            <td className="py-1.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleRemoveInlineSubcategory(prob.id)}
                                title="Remove Subcategory"
                                className="p-1 rounded text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCategoryModal(false)}
                  className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingCategory}
                  className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold disabled:opacity-50"
                >
                  {isSavingCategory
                    ? 'Saving...'
                    : editingCategory
                      ? 'Update Category'
                      : 'Add Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Subcategory / Problem Modal */}
      {showProblemModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 w-full max-w-md shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm text-neutral-900 dark:text-white flex items-center gap-2">
                <Wrench className="w-4 h-4 text-indigo-600" />
                <span>
                  {editingProblem
                    ? 'Edit Subcategory / Problem'
                    : `Add Subcategory to ${problemParentCategory?.name || ''}`}
                </span>
              </h4>
              <button
                type="button"
                onClick={() => setShowProblemModal(false)}
                className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProblem} className="space-y-3 text-xs">
              <div>
                <label className="block text-neutral-500 font-mono mb-1">
                  Subcategory / Problem Name *
                </label>
                <input
                  type="text"
                  value={probName}
                  onChange={(e) => setProbName(e.target.value)}
                  placeholder="e.g. Thermostat sensor replacement"
                  required
                  autoFocus
                  className="w-full px-3 py-2 rounded-lg bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowProblemModal(false)}
                  className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProblem}
                  className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold disabled:opacity-50"
                >
                  {isSavingProblem
                    ? 'Saving...'
                    : editingProblem
                      ? 'Update Subcategory'
                      : 'Add Subcategory'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        isOpen={Boolean(pendingDelete)}
        title={
          pendingDelete?.type === 'category'
            ? 'Delete Complaint Category?'
            : 'Delete Subcategory / Problem?'
        }
        message={
          pendingDelete?.type === 'category'
            ? `Delete "${pendingDelete.category.name}" and all its subcategories? This cannot be undone.`
            : `Delete subcategory "${pendingDelete?.problem?.name}" from "${pendingDelete?.category?.name}"?`
        }
        confirmLabel={isDeleting ? 'Deleting...' : 'Delete'}
        variant="danger"
        onConfirm={confirmDelete}
        onCancel={() => !isDeleting && setPendingDelete(null)}
      />
    </div>
  );
}
