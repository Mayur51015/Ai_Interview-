import { useState, useEffect } from 'react';
import { communityAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import { POST_TYPES, timeAgo } from '../utils/constants';
import LoadingSpinner from '../components/common/LoadingSpinner';
import toast from 'react-hot-toast';
import { HiOutlineHeart, HiHeart, HiOutlineChatAlt2, HiOutlinePlus, HiOutlineX } from 'react-icons/hi';

export default function CommunityPage() {
  const { isAuthenticated } = useAuth();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: '', content: '', type: 'discussion', tags: '' });
  const [submitting, setSubmitting] = useState(false);
  const [expandedPost, setExpandedPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');

  const loadPosts = async () => {
    try {
      const res = await communityAPI.listPosts({ limit: 20 });
      setPosts(res.data.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    communityAPI.listPosts({ limit: 20 })
      .then((res) => {
        if (isMounted) setPosts(res.data.data);
      })
      .catch((e) => console.error(e))
      .finally(() => {
        if (isMounted) setLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await communityAPI.createPost({
        ...form,
        tags: form.tags.split(',').map(t => t.trim()).filter(Boolean),
      });
      toast.success('Post created!');
      setShowForm(false);
      setForm({ title: '', content: '', type: 'discussion', tags: '' });
      loadPosts();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLike = async (postId) => {
    if (!isAuthenticated) return toast.error('Please login');
    try {
      const res = await communityAPI.toggleLike(postId);
      setPosts(posts.map(p => p._id === postId ? { ...p, likeCount: res.data.data.likeCount, _liked: res.data.data.liked } : p));
    } catch (e) {
      console.error(e);
    }
  };

  const loadComments = async (postId) => {
    if (expandedPost === postId) {
      setExpandedPost(null);
      return;
    }
    try {
      const res = await communityAPI.getComments(postId);
      setComments(res.data.data);
      setExpandedPost(postId);
    } catch (e) {
      console.error(e);
    }
  };

  const handleComment = async (postId) => {
    if (!commentText.trim()) return;
    try {
      await communityAPI.addComment(postId, { content: commentText });
      setCommentText('');
      loadComments(postId);
      toast.success('Comment added');
    } catch {
      toast.error('Failed to comment');
    }
  };

  if (loading) return <LoadingSpinner size="lg" text="Loading community..." />;

  return (
    <div className="page-container animate-fade-in">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-display font-bold text-white">Community</h1>
            <p className="text-surface-400 mt-1">Discuss, ask, and share experiences</p>
          </div>
          {isAuthenticated && (
            <button onClick={() => setShowForm(!showForm)} className={showForm ? 'btn-secondary' : 'btn-primary'}>
              {showForm ? <><HiOutlineX className="mr-1" /> Cancel</> : <><HiOutlinePlus className="mr-1" /> New Post</>}
            </button>
          )}
        </div>

        {showForm && (
          <form onSubmit={handleCreate} className="glass-card p-6 mb-6 animate-slide-down space-y-4">
            <input className="input-field" placeholder="Post title" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} required />
            <textarea className="input-field min-h-[120px]" placeholder="What's on your mind?" value={form.content} onChange={e => setForm({ ...form, content: e.target.value })} required />
            <div className="flex gap-3 flex-wrap">
              {POST_TYPES.map(t => (
                <button key={t.value} type="button" onClick={() => setForm({ ...form, type: t.value })} className={`px-3 py-1.5 rounded-lg text-sm ${form.type === t.value ? 'bg-primary-600/20 text-primary-300' : 'bg-surface-800 text-surface-400'}`}>{t.icon} {t.label}</button>
              ))}
            </div>
            <input className="input-field" placeholder="Tags (comma separated)" value={form.tags} onChange={e => setForm({ ...form, tags: e.target.value })} />
            <button type="submit" disabled={submitting} className="btn-primary">{submitting ? 'Posting...' : 'Post'}</button>
          </form>
        )}

        <div className="space-y-4">
          {posts.length === 0 ? (
            <div className="glass-card p-12 text-center">
              <p className="text-surface-400">No posts yet. Be the first to share!</p>
            </div>
          ) : posts.map(post => (
            <div key={post._id} className="glass-card p-6">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="text-lg font-semibold text-white">{post.title}</h3>
                  <p className="text-xs text-surface-500">{post.author?.name || 'User'} · {timeAgo(post.createdAt)}</p>
                </div>
                <span className="badge-primary text-xs">{post.type}</span>
              </div>
              <p className="text-surface-300 text-sm mb-4 whitespace-pre-wrap">{post.content?.substring(0, 300)}{post.content?.length > 300 && '...'}</p>
              {post.tags?.length > 0 && <div className="flex gap-2 mb-4 flex-wrap">{post.tags.map(t => <span key={t} className="text-xs bg-surface-800 text-surface-400 px-2 py-1 rounded-md">#{t}</span>)}</div>}
              <div className="flex items-center gap-4 pt-3 border-t border-surface-700/50">
                <button onClick={() => handleLike(post._id)} className="flex items-center gap-1.5 text-sm text-surface-400 hover:text-red-400 transition-colors">
                  {post._liked ? <HiHeart className="text-red-400" /> : <HiOutlineHeart />} {post.likeCount || 0}
                </button>
                <button onClick={() => loadComments(post._id)} className="flex items-center gap-1.5 text-sm text-surface-400 hover:text-primary-400 transition-colors">
                  <HiOutlineChatAlt2 /> {post.commentCount || 0}
                </button>
              </div>

              {expandedPost === post._id && (
                <div className="mt-4 pt-4 border-t border-surface-700/50 animate-slide-down">
                  <div className="space-y-3 mb-4">
                    {comments.map(c => (
                      <div key={c._id} className="bg-surface-800/40 rounded-lg p-3">
                        <p className="text-xs text-surface-500 mb-1">{c.author?.name} · {timeAgo(c.createdAt)}</p>
                        <p className="text-sm text-surface-300">{c.content}</p>
                      </div>
                    ))}
                    {comments.length === 0 && <p className="text-sm text-surface-500">No comments yet</p>}
                  </div>
                  {isAuthenticated && (
                    <div className="flex gap-2">
                      <input className="input-field flex-1 !py-2" placeholder="Add a comment..." value={commentText} onChange={e => setCommentText(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleComment(post._id)} />
                      <button onClick={() => handleComment(post._id)} className="btn-primary !py-2 !px-4 text-sm">Send</button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
