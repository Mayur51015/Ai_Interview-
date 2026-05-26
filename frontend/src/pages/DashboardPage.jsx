import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { progressAPI, interviewAPI } from '../api';
import { getScoreColor, getScoreLabel, formatDate } from '../utils/constants';
import LoadingSpinner from '../components/common/LoadingSpinner';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { HiOutlineArrowRight, HiOutlineLightningBolt, HiOutlineFire, HiOutlineClock, HiOutlineChartBar, HiOutlineTrendingUp } from 'react-icons/hi';

function MetricCard({ icon: Icon, label, value, sub, gradient }) {
  return (
    <div className="glass-card p-5 flex items-start gap-4">
      <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center shrink-0`}>
        <Icon className="text-white text-lg" />
      </div>
      <div>
        <p className="text-2xl font-display font-bold text-white">{value}</p>
        <p className="text-sm text-surface-400">{label}</p>
        {sub && <p className="text-xs text-surface-500 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [recentInterviews, setRecentInterviews] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [dashRes, intRes] = await Promise.all([
          progressAPI.getDashboard(),
          interviewAPI.list({ limit: 5 }),
        ]);
        setDashboard(dashRes.data.data);
        setRecentInterviews(intRes.data.data);
      } catch (err) { console.error(err); }
      finally { setLoading(false); }
    }
    load();
  }, []);

  if (loading) return <LoadingSpinner size="lg" text="Loading dashboard..." />;

  const o = dashboard?.overview || {};
  const trendData = (dashboard?.recentScores || []).map((s, i) => ({ idx: i + 1, score: s.score, category: s.category }));

  return (
    <div className="page-container animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-display font-bold text-white">
            Welcome, <span className="gradient-text">{user?.name?.split(' ')[0]}</span>
          </h1>
          <p className="text-surface-400 mt-1">Your interview preparation progress</p>
        </div>
        <Link to="/interview" className="btn-primary flex items-center gap-2 w-fit">
          Start Interview <HiOutlineArrowRight />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <MetricCard icon={HiOutlineChartBar} label="Total Interviews" value={o.totalInterviews||0} gradient="from-primary-500 to-blue-500" />
        <MetricCard icon={HiOutlineTrendingUp} label="Avg Score" value={`${o.averageScore||0}/10`} sub={getScoreLabel(o.averageScore||0)} gradient="from-emerald-500 to-teal-500" />
        <MetricCard icon={HiOutlineFire} label="Streak" value={`${o.currentStreak||0}d`} sub={`Best: ${o.longestStreak||0}d`} gradient="from-amber-500 to-orange-500" />
        <MetricCard icon={HiOutlineClock} label="Practice Time" value={o.totalDurationFormatted||'0m'} gradient="from-accent-500 to-pink-500" />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-card p-6">
          <h2 className="text-lg font-display font-semibold text-white mb-4">Score Trend</h2>
          {trendData.length > 1 ? (
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={trendData}>
                <defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#6366f1" stopOpacity={0.3}/><stop offset="95%" stopColor="#6366f1" stopOpacity={0}/></linearGradient></defs>
                <XAxis dataKey="idx" tick={{fill:'#64748b',fontSize:12}} axisLine={false} tickLine={false}/>
                <YAxis domain={[0,10]} tick={{fill:'#64748b',fontSize:12}} axisLine={false} tickLine={false}/>
                <Tooltip contentStyle={{background:'#1e293b',border:'1px solid #334155',borderRadius:'12px',color:'#fff'}}/>
                <Area type="monotone" dataKey="score" stroke="#6366f1" strokeWidth={2.5} fill="url(#sg)" dot={{fill:'#6366f1',r:4}} activeDot={{r:6,fill:'#818cf8'}}/>
              </AreaChart>
            </ResponsiveContainer>
          ) : <div className="h-[240px] flex items-center justify-center text-surface-500">Complete 2+ interviews to see trends</div>}
        </div>

        <div className="glass-card p-6">
          <h2 className="text-lg font-display font-semibold text-white mb-4">Categories</h2>
          {(dashboard?.categoryPerformance||[]).length > 0 ? (
            <div className="space-y-3">
              {dashboard.categoryPerformance.slice(0,6).map(c=>(
                <div key={c.category}>
                  <div className="flex justify-between text-sm mb-1"><span className="text-surface-300">{c.category}</span><span className={getScoreColor(c.averageScore)}>{c.averageScore}/10</span></div>
                  <div className="h-2 bg-surface-700 rounded-full overflow-hidden"><div className="h-full rounded-full bg-gradient-to-r from-primary-500 to-primary-400 transition-all" style={{width:`${(c.averageScore/10)*100}%`}}/></div>
                </div>
              ))}
            </div>
          ) : <p className="text-surface-500 text-sm">No data yet</p>}
        </div>
      </div>

      <div className="glass-card p-6 mt-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-display font-semibold text-white">Recent Interviews</h2>
        </div>
        {recentInterviews.length > 0 ? (
          <div className="space-y-3">
            {recentInterviews.map(iv=>(
              <Link key={iv._id} to={iv.status==='completed'?`/interview/${iv._id}/report`:`/interview`} className="flex items-center justify-between p-4 rounded-xl bg-surface-800/40 hover:bg-surface-800/70 transition-colors">
                <div><p className="font-medium text-white">{iv.category}</p><p className="text-sm text-surface-400">{iv.role} · {formatDate(iv.createdAt)}</p></div>
                <div>{iv.status==='completed'?<p className={`font-bold ${getScoreColor(iv.overallScore)}`}>{iv.overallScore}/10</p>:<span className="badge-warning">{iv.status}</span>}</div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="text-center py-8">
            <HiOutlineLightningBolt className="text-3xl text-surface-600 mx-auto mb-3"/>
            <p className="text-surface-400">No interviews yet</p>
          </div>
        )}
      </div>
    </div>
  );
}
