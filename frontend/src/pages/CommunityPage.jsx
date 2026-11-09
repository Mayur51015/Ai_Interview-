import { useState, useEffect, useRef } from 'react';
import { communityAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import { POST_TYPES, timeAgo } from '../utils/constants';
import LoadingSpinner from '../components/common/LoadingSpinner';
import toast from 'react-hot-toast';
import {
  Heart,
  MessageSquare,
  Plus,
  X,
  MoreVertical,
  Trash2,
  Clock,
  User,
  Tag,
  AlertCircle,
  ShieldAlert,
  Send,
  Sparkles,
} from 'lucide-react';

const FILTER_TYPES = [
  { value: 'all', label: 'All Posts' },
  { value: 'discussion', label: 'Discussions' },
  { value: 'question', label: 'Questions' },
  { value: 'experience', label: 'Experiences' },
  { value: 'tip', label: 'Tips' },
];

export default function CommunityPage() {
  const { user, isAuthenticated } = useAuth();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedFilter, setSelectedFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: '', content: '', type: 'discussion', tags: '' });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // Comments State
  const [expandedPost, setExpandedPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentSubmitting, setCommentSubmitting] = useState(false);

  // Action Menu Dropdown State
  const [activeMenuPostId, setActiveMenuPostId] = useState(null);
  const menuRef = useRef(null);

  // Delete Confirmation Modal State
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [postToDelete, setPostToDelete] = useState(null);
  const [deletingPost, setDeletingPost] = useState(false);

  // Close three-dot menu on click outside or Escape
  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setActiveMenuPostId(null);
      }
    }
    function handleEscape(event) {
      if (event.key === 'Escape') {
        setActiveMenuPostId(null);
        setDeleteModalOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const currentUserId = user?._id || user?.mongoId || user?.id;

  const isPostOwner = (post) => {
    if (!currentUserId || !post?.author) return false;
    const authorId = post.author._id || post.author.id || (typeof post.author === 'string' ? post.author : '');
    return String(authorId).toLowerCase() === String(currentUserId).toLowerCase();
  };

  const isStaff = Boolean(
    user?.role === 'ADMIN' ||
    user?.role === 'admin' ||
    user?.role === 'MODERATOR' ||
    user?.role === 'moderator' ||
    (user?.roles && (user.roles.includes('Admin') || user.roles.includes('Super Admin') || user.roles.includes('ADMIN'))) ||
    (user?.permissions && user.permissions.includes('community.moderate'))
  );

  const canDeletePost = (post) => isPostOwner(post) || isStaff;

  const loadPosts = async () => {
    try {
      const params = { limit: 30 };
      if (selectedFilter !== 'all') {
        params.type = selectedFilter;
      }
      const res = await communityAPI.listPosts(params);
      setPosts(res.data.data || []);
    } catch (e) {
      console.error('Failed to load posts:', e);
      toast.error('Failed to refresh community feed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    const params = { limit: 30 };
    if (selectedFilter !== 'all') {
      params.type = selectedFilter;
    }
    communityAPI
      .listPosts(params)
      .then((res) => {
        if (isMounted) setPosts(res.data.data || []);
      })
      .catch((e) => console.error('Initial load error:', e))
      .finally(() => {
        if (isMounted) setLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, [selectedFilter]);

  // ---------------------------------------------------------------------------
  // Post Creation Handler
  // ---------------------------------------------------------------------------
  const handleCreate = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const trimmedTitle = form.title.trim();
    const trimmedContent = form.content.trim();
    const newErrors = {};

    // Validate title
    if (!trimmedTitle) {
      newErrors.title = 'Post title is required';
    } else if (trimmedTitle.length < 5) {
      newErrors.title = `Title must be at least 5 characters (currently ${trimmedTitle.length})`;
    } else if (trimmedTitle.length > 200) {
      newErrors.title = 'Title cannot exceed 200 characters';
    }

    // Validate content
    if (!trimmedContent) {
      newErrors.content = 'Post content is required';
    } else if (trimmedContent.length < 10) {
      newErrors.content = `Content must be at least 10 characters (currently ${trimmedContent.length})`;
    } else if (trimmedContent.length > 5000) {
      newErrors.content = 'Content cannot exceed 5000 characters';
    }

    // Parse and validate tags
    const rawTags = form.tags
      ? form.tags
          .split(',')
          .map((t) => t.trim().replace(/^#+/, ''))
          .filter(Boolean)
      : [];

    if (rawTags.length > 5) {
      newErrors.tags = `Maximum 5 tags allowed (currently ${rawTags.length})`;
    } else {
      const longTag = rawTags.find((t) => t.length > 30);
      if (longTag) {
        newErrors.tags = `Tag "${longTag}" exceeds maximum length of 30 characters`;
      }
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      const firstError = Object.values(newErrors)[0];
      toast.error(firstError);
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      await communityAPI.createPost({
        title: trimmedTitle,
        content: trimmedContent,
        type: form.type || 'discussion',
        tags: rawTags,
      });

      toast.success('Post published to community!');
      setShowForm(false);
      setForm({ title: '', content: '', type: 'discussion', tags: '' });
      setErrors({});
      loadPosts();
    } catch (err) {
      const backendErrors = err.response?.data?.errors;
      if (Array.isArray(backendErrors) && backendErrors.length > 0) {
        const fieldErrorMap = {};
        backendErrors.forEach((be) => {
          if (be.field) fieldErrorMap[be.field] = be.message;
        });
        setErrors(fieldErrorMap);
        const combinedMessage = backendErrors.map((be) => be.message).join('. ');
        toast.error(combinedMessage);
      } else {
        const msg = err.response?.data?.message || 'Failed to create post. Please try again.';
        toast.error(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Post Deletion Handlers
  // ---------------------------------------------------------------------------
  const handleOpenDeleteModal = (post) => {
    setActiveMenuPostId(null);
    setPostToDelete(post);
    setDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!postToDelete || deletingPost) return;

    setDeletingPost(true);
    try {
      await communityAPI.deletePost(postToDelete._id);
      // Remove post from UI feed without full page reload
      setPosts((prev) => prev.filter((p) => p._id !== postToDelete._id));
      toast.success('Post deleted successfully');
      setDeleteModalOpen(false);
      setPostToDelete(null);
    } catch (err) {
      // Preserve post on error and show safe message
      const errMsg = err.response?.data?.message || 'Failed to delete post. Please try again.';
      toast.error(errMsg);
    } finally {
      setDeletingPost(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Like Handler
  // ---------------------------------------------------------------------------
  const handleLike = async (postId) => {
    if (!isAuthenticated) return toast.error('Please sign in to like community posts');
    try {
      const res = await communityAPI.toggleLike(postId);
      const { likeCount, liked } = res.data.data;
      setPosts((prev) =>
        prev.map((p) => (p._id === postId ? { ...p, likeCount, _liked: liked } : p))
      );
    } catch (e) {
      console.error('Like error:', e);
      toast.error('Could not toggle like');
    }
  };

  // ---------------------------------------------------------------------------
  // Comments Handlers
  // ---------------------------------------------------------------------------
  const toggleComments = async (postId) => {
    if (expandedPost === postId) {
      setExpandedPost(null);
      setComments([]);
      return;
    }

    setExpandedPost(postId);
    setLoadingComments(true);
    try {
      const res = await communityAPI.getComments(postId);
      setComments(res.data.data || []);
    } catch (e) {
      console.error('Comments load error:', e);
      toast.error('Failed to load comments');
    } finally {
      setLoadingComments(false);
    }
  };

  const handleAddComment = async (postId) => {
    const trimmed = commentText.trim();
    if (!trimmed || commentSubmitting) return;

    setCommentSubmitting(true);
    try {
      const res = await communityAPI.addComment(postId, { content: trimmed });
      const newComment = res.data.data?.comment;
      if (newComment) {
        setComments((prev) => [...prev, newComment]);
        setPosts((prev) =>
          prev.map((p) => (p._id === postId ? { ...p, commentCount: (p.commentCount || 0) + 1 } : p))
        );
      }
      setCommentText('');
      toast.success('Comment posted');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to post comment');
    } finally {
      setCommentSubmitting(false);
    }
  };

  const getTypeBadge = (type) => {
    switch (type) {
      case 'question':
        return 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200/60';
      case 'experience':
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200/60';
      case 'tip':
        return 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200/60';
      case 'discussion':
      default:
        return 'bg-blue-50 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-300 border-blue-200/60';
    }
  };

  if (loading) {
    return <LoadingSpinner size="lg" text="Loading community discussions..." />;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12 animate-in fade-in duration-150">
      {/* Header Section with Strong Contrast */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-surface-200 dark:border-surface-800 pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#172033] dark:text-white tracking-tight">
            Community Discussions
          </h1>
          <p className="text-sm text-surface-600 dark:text-surface-400 mt-1">
            Discuss interview questions, share preparation strategies, and exchange insights with candidates.
          </p>
        </div>

        {isAuthenticated && (
          <button
            type="button"
            onClick={() => setShowForm(!showForm)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all shadow-2xs shrink-0 ${
              showForm
                ? 'bg-surface-100 text-surface-700 dark:bg-surface-800 dark:text-surface-300 border border-surface-200 dark:border-surface-700 hover:bg-surface-200'
                : 'bg-[#2563EB] text-white hover:bg-blue-700'
            }`}
          >
            {showForm ? (
              <>
                <X className="w-4 h-4" />
                <span>Cancel</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>New Discussion</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1" role="tablist">
        {FILTER_TYPES.map((f) => (
          <button
            key={f.value}
            type="button"
            role="tab"
            aria-selected={selectedFilter === f.value}
            onClick={() => setSelectedFilter(f.value)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all border ${
              selectedFilter === f.value
                ? 'bg-[#1E3A5F] text-white border-[#1E3A5F] dark:bg-blue-600 dark:border-blue-600 shadow-2xs'
                : 'bg-white dark:bg-surface-900 text-surface-600 dark:text-surface-400 border-surface-200 dark:border-surface-800 hover:bg-surface-50 dark:hover:bg-surface-800'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* New Post Form Modal/Card */}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 shadow-xs animate-in slide-down-2 duration-150 space-y-4"
        >
          <div className="border-b border-surface-100 dark:border-surface-800 pb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#172033] dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#2563EB]" />
              Create a Community Post
            </h2>
            <span className="text-[11px] text-surface-400">Visible to all candidates</span>
          </div>

          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label className="block text-xs font-semibold text-[#172033] dark:text-surface-200 uppercase tracking-wider">
                Post Title <span className="text-rose-500">*</span>
              </label>
              <span
                className={`text-[11px] font-mono ${
                  form.title.trim().length < 5 || form.title.trim().length > 200
                    ? 'text-amber-500'
                    : 'text-surface-400'
                }`}
              >
                {form.title.trim().length}/200 (min 5)
              </span>
            </div>
            <input
              type="text"
              className={`w-full px-3.5 py-2.5 rounded-xl border bg-white dark:bg-surface-800 text-sm text-[#172033] dark:text-white focus:outline-none focus:ring-1 ${
                errors.title
                  ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500'
                  : 'border-surface-200 dark:border-surface-700 focus:border-[#2563EB] focus:ring-[#2563EB]'
              }`}
              placeholder="e.g. Key patterns for distributed system design interviews"
              value={form.title}
              minLength={5}
              maxLength={200}
              disabled={submitting}
              onChange={(e) => {
                setForm({ ...form, title: e.target.value });
                if (errors.title) setErrors((prev) => ({ ...prev, title: '' }));
              }}
              required
            />
            {errors.title && (
              <p className="text-xs text-rose-500 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{errors.title}</span>
              </p>
            )}
          </div>

          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label className="block text-xs font-semibold text-[#172033] dark:text-surface-200 uppercase tracking-wider">
                Post Content <span className="text-rose-500">*</span>
              </label>
              <span
                className={`text-[11px] font-mono ${
                  form.content.trim().length < 10 || form.content.trim().length > 5000
                    ? 'text-amber-500'
                    : 'text-surface-400'
                }`}
              >
                {form.content.trim().length}/5000 (min 10)
              </span>
            </div>
            <textarea
              className={`w-full px-3.5 py-2.5 rounded-xl border bg-white dark:bg-surface-800 text-sm text-[#172033] dark:text-white focus:outline-none focus:ring-1 min-h-[120px] ${
                errors.content
                  ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500'
                  : 'border-surface-200 dark:border-surface-700 focus:border-[#2563EB] focus:ring-[#2563EB]'
              }`}
              placeholder="Share interview questions, technical approaches, problem-solving strategies..."
              value={form.content}
              minLength={10}
              maxLength={5000}
              disabled={submitting}
              onChange={(e) => {
                setForm({ ...form, content: e.target.value });
                if (errors.content) setErrors((prev) => ({ ...prev, content: '' }));
              }}
              required
            />
            {errors.content && (
              <p className="text-xs text-rose-500 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{errors.content}</span>
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172033] dark:text-surface-200 mb-1.5 uppercase tracking-wider">
              Post Type
            </label>
            <div className="flex gap-2 flex-wrap" role="radiogroup" aria-label="Post Type">
              {POST_TYPES.map((t) => {
                const isSelected = form.type === t.value;
                return (
                  <button
                    key={t.value}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={submitting}
                    onClick={() => setForm({ ...form, type: t.value })}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                      isSelected
                        ? 'bg-blue-50 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-300 border-[#2563EB] shadow-2xs'
                        : 'bg-surface-50 dark:bg-surface-800 text-surface-600 dark:text-surface-400 border-surface-200 dark:border-surface-700 hover:bg-surface-100'
                    }`}
                  >
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172033] dark:text-surface-200 mb-1.5 uppercase tracking-wider">
              Tags <span className="text-[11px] font-normal text-surface-400">(comma-separated, max 5)</span>
            </label>
            <input
              type="text"
              className={`w-full px-3.5 py-2.5 rounded-xl border bg-white dark:bg-surface-800 text-sm text-[#172033] dark:text-white focus:outline-none focus:ring-1 ${
                errors.tags
                  ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500'
                  : 'border-surface-200 dark:border-surface-700 focus:border-[#2563EB] focus:ring-[#2563EB]'
              }`}
              placeholder="e.g. system-design, caching, scalability"
              value={form.tags}
              disabled={submitting}
              onChange={(e) => {
                setForm({ ...form, tags: e.target.value });
                if (errors.tags) setErrors((prev) => ({ ...prev, tags: '' }));
              }}
            />
            {errors.tags && (
              <p className="text-xs text-rose-500 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{errors.tags}</span>
              </p>
            )}
          </div>

          <div className="pt-2 flex items-center justify-between border-t border-surface-100 dark:border-surface-800">
            <span className="text-[11px] text-surface-400">
              Be constructive and respect candidate guidelines.
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#2563EB] text-white hover:bg-blue-700 transition-colors shadow-2xs disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Publishing...</span>
                </>
              ) : (
                <span>Publish Post</span>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Posts Feed */}
      <div className="space-y-4">
        {posts.length === 0 ? (
          <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-12 text-center shadow-xs">
            <MessageSquare className="w-10 h-10 text-surface-300 dark:text-surface-600 mx-auto mb-2" />
            <p className="text-sm font-bold text-[#172033] dark:text-white">No discussions found</p>
            <p className="text-xs text-surface-500 mt-0.5">
              {selectedFilter === 'all'
                ? 'Be the first candidate to start a community discussion!'
                : `No posts matching "${selectedFilter}". Try switching categories.`}
            </p>
          </div>
        ) : (
          posts.map((post) => {
            const authorName = post.author?.name || 'Candidate';
            const initial = authorName.charAt(0).toUpperCase();
            const canDelete = canDeletePost(post);
            const isMenuOpen = activeMenuPostId === post._id;

            return (
              <article
                key={post._id}
                className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 sm:p-6 shadow-xs hover:border-surface-300 dark:hover:border-surface-700 transition-all relative"
              >
                {/* Header Row: Author Info, Badge, Three-dot Menu */}
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-[#1E3A5F] text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs">
                      {initial}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#172033] dark:text-white truncate">
                        {authorName}
                      </p>
                      <div className="flex items-center gap-1.5 text-[11px] text-surface-500 dark:text-surface-400 mt-0.5">
                        <Clock className="w-3 h-3 text-surface-400" />
                        <span>{timeAgo(post.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {/* Category Type Badge */}
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${getTypeBadge(
                        post.type
                      )}`}
                    >
                      {post.type}
                    </span>

                    {/* Three-Dot Action Menu for Post Owner / Admin */}
                    {canDelete && (
                      <div className="relative" ref={isMenuOpen ? menuRef : null}>
                        <button
                          type="button"
                          onClick={() => setActiveMenuPostId(isMenuOpen ? null : post._id)}
                          className="p-1.5 rounded-lg text-surface-400 hover:text-surface-700 dark:hover:text-surface-200 hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors focus:outline-none"
                          aria-label="Post actions"
                          aria-expanded={isMenuOpen}
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>

                        {isMenuOpen && (
                          <div
                            className="absolute right-0 mt-1 w-40 bg-white dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl shadow-lg z-20 py-1 animate-in fade-in zoom-in-95 duration-100 text-xs"
                            role="menu"
                          >
                            <button
                              type="button"
                              onClick={() => handleOpenDeleteModal(post)}
                              className="w-full flex items-center gap-2 px-3.5 py-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors font-semibold text-left"
                              role="menuitem"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete Post</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Post Title with Strong Contrast */}
                <h3 className="text-base sm:text-lg font-bold text-[#172033] dark:text-white leading-snug mb-2">
                  {post.title}
                </h3>

                {/* Post Content with High Readability Contrast */}
                <p className="text-sm text-surface-700 dark:text-surface-200 leading-relaxed whitespace-pre-wrap mb-4 font-normal">
                  {post.content}
                </p>

                {/* Hashtag Chips */}
                {Array.isArray(post.tags) && post.tags.length > 0 && (
                  <div className="flex gap-1.5 mb-4 flex-wrap">
                    {post.tags.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300 border border-surface-200 dark:border-surface-700 px-2 py-0.5 rounded-lg"
                      >
                        <Tag className="w-2.5 h-2.5 text-surface-400" />
                        <span>#{t}</span>
                      </span>
                    ))}
                  </div>
                )}

                {/* Action Bar: Like & Comment Counters */}
                <div className="flex items-center gap-3 pt-3 border-t border-surface-100 dark:border-surface-800">
                  <button
                    type="button"
                    onClick={() => handleLike(post._id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                      post._liked
                        ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 border-rose-200/80 dark:border-rose-900/60 font-bold'
                        : 'bg-surface-50 dark:bg-surface-800/60 text-surface-600 dark:text-surface-400 border-surface-200 dark:border-surface-700 hover:text-rose-600 hover:border-rose-200'
                    }`}
                    title={post._liked ? 'Unlike post' : 'Like post'}
                  >
                    <Heart className={`w-3.5 h-3.5 ${post._liked ? 'fill-rose-500 text-rose-500' : ''}`} />
                    <span>{post.likeCount || 0}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleComments(post._id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                      expandedPost === post._id
                        ? 'bg-blue-50 text-[#2563EB] dark:bg-blue-950/40 dark:text-blue-300 border-blue-200/80 dark:border-blue-900/60 font-bold'
                        : 'bg-surface-50 dark:bg-surface-800/60 text-surface-600 dark:text-surface-400 border-surface-200 dark:border-surface-700 hover:text-[#2563EB] hover:border-blue-200'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{post.commentCount || 0} Comments</span>
                  </button>
                </div>

                {/* Expanded Comments Section */}
                {expandedPost === post._id && (
                  <div className="mt-4 pt-4 border-t border-surface-100 dark:border-surface-800 space-y-3 animate-in fade-in duration-150">
                    <div className="space-y-2.5">
                      {loadingComments ? (
                        <div className="py-4 text-center text-xs text-surface-400">
                          <div className="w-4 h-4 border-2 border-primary-500 border-t-transparent rounded-full animate-spin mx-auto mb-1.5" />
                          Loading comments...
                        </div>
                      ) : comments.length === 0 ? (
                        <p className="text-xs text-surface-400 italic py-2">
                          No comments yet. Share your thoughts or answer questions below.
                        </p>
                      ) : (
                        comments.map((c) => {
                          const cAuthor = c.author?.name || 'Candidate';
                          return (
                            <div
                              key={c._id}
                              className="p-3 rounded-xl bg-surface-50 dark:bg-surface-800/40 border border-surface-100 dark:border-surface-800 text-xs"
                            >
                              <div className="flex items-center justify-between mb-1">
                                <span className="font-bold text-[#172033] dark:text-white">
                                  {cAuthor}
                                </span>
                                <span className="text-[10px] text-surface-400">
                                  {timeAgo(c.createdAt)}
                                </span>
                              </div>
                              <p className="text-surface-700 dark:text-surface-300 leading-relaxed">
                                {c.content}
                              </p>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Add Comment Input */}
                    {isAuthenticated && (
                      <div className="flex gap-2 pt-2">
                        <input
                          type="text"
                          placeholder="Write a helpful reply..."
                          value={commentText}
                          disabled={commentSubmitting}
                          onChange={(e) => setCommentText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddComment(post._id);
                            }
                          }}
                          className="flex-1 px-3.5 py-2 rounded-xl border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-xs text-[#172033] dark:text-white focus:outline-none focus:border-[#2563EB]"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddComment(post._id)}
                          disabled={commentSubmitting || !commentText.trim()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#2563EB] text-white hover:bg-blue-700 transition-colors disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Reply</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteModalOpen && postToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#172033] dark:text-white">
                  Delete Community Post
                </h3>
                <p className="text-xs text-surface-500">
                  This action removes the post from the community.
                </p>
              </div>
            </div>

            <p className="text-xs text-surface-600 dark:text-surface-300 leading-relaxed">
              Are you sure you want to delete this discussion post? Associated comments will also be hidden from the feed. This action cannot be undone.
            </p>

            <div className="p-3 rounded-xl bg-surface-50 dark:bg-surface-800/60 border border-surface-100 dark:border-surface-800">
              <span className="text-[11px] font-medium text-surface-400 uppercase tracking-wider block mb-0.5">
                Target Post
              </span>
              <p className="text-xs font-bold text-[#172033] dark:text-white line-clamp-2">
                "{postToDelete.title}"
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-surface-100 dark:border-surface-800">
              <button
                type="button"
                onClick={() => {
                  setDeleteModalOpen(false);
                  setPostToDelete(null);
                }}
                disabled={deletingPost}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-surface-600 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deletingPost}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 transition-colors disabled:opacity-50"
              >
                {deletingPost ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Post</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
