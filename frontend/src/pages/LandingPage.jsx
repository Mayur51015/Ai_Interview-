import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { RiRobot2Fill, RiBarChartBoxLine, RiTeamLine, RiFileTextLine } from 'react-icons/ri';
import { HiOutlineArrowRight, HiOutlineSparkles } from 'react-icons/hi';
import MaViLogo from '../components/common/MaViLogo';

const features = [
  {
    icon: RiRobot2Fill,
    title: 'AI-Powered Interviews',
    desc: 'Practice with an intelligent AI interviewer that adapts to your skill level and provides real-time evaluation.',
    gradient: 'from-primary-500 to-blue-500',
  },
  {
    icon: RiBarChartBoxLine,
    title: 'Progress Tracking',
    desc: 'Visualize your growth with detailed analytics, score trends, and personalized improvement insights.',
    gradient: 'from-emerald-500 to-teal-500',
  },
  {
    icon: RiTeamLine,
    title: 'Community Hub',
    desc: 'Connect with fellow freshers, share experiences, ask questions, and learn from each other.',
    gradient: 'from-amber-500 to-orange-500',
  },
  {
    icon: RiFileTextLine,
    title: 'Resume Analyzer',
    desc: 'Upload your resume for instant skill extraction and gap analysis tailored to your interview goals.',
    gradient: 'from-accent-500 to-pink-500',
  },
];

const stats = [
  { value: '10K+', label: 'Interviews Conducted' },
  { value: '95%', label: 'User Satisfaction' },
  { value: '19', label: 'Tech Categories' },
  { value: '24/7', label: 'AI Available' },
];

export default function LandingPage() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="relative overflow-hidden">
      {/* Background effects */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-primary-600/20 rounded-full blur-[128px] animate-float" />
        <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-accent-600/15 rounded-full blur-[100px] animate-float" style={{ animationDelay: '3s' }} />
      </div>

      {/* Hero */}
      <section className="relative pt-16 pb-32 px-4">
        <div className="max-w-5xl mx-auto text-center">
          <div className="flex justify-center mb-6 animate-scale-in">
            <MaViLogo size="xl" showWordmark={false} imgClassName="w-24 h-24 drop-shadow-lg" />
          </div>

          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary-500/10 border border-primary-500/20 mb-8 animate-fade-in">
            <HiOutlineSparkles className="text-primary-400" />
            <span className="text-sm text-primary-300 font-medium">AI-Powered Interview Prep for Freshers</span>
          </div>

          <h1 className="text-5xl sm:text-6xl lg:text-7xl font-display font-extrabold leading-tight mb-6 animate-slide-up">
            Ace Your Next
            <br />
            <span className="gradient-text">Technical Interview</span>
          </h1>

          <p className="text-lg sm:text-xl text-surface-400 max-w-2xl mx-auto mb-10 animate-slide-up animate-delay-100">
            Practice with AI that evaluates your answers in real-time, tracks your progress,
            and helps you become interview-ready — completely free.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center animate-slide-up animate-delay-200">
            <Link
              to={isAuthenticated ? '/interview' : '/register'}
              className="btn-primary text-base px-8 py-3.5 flex items-center justify-center gap-2 group"
            >
              Start Practicing
              <HiOutlineArrowRight className="group-hover:translate-x-1 transition-transform" />
            </Link>
            {!isAuthenticated && (
              <Link to="/login" className="btn-secondary text-base px-8 py-3.5">
                Sign In
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Stats bar */}
      <section className="relative py-10 border-y border-surface-800/50 bg-surface-900/30 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {stats.map(({ value, label }) => (
              <div key={label} className="text-center">
                <p className="text-3xl font-display font-bold gradient-text">{value}</p>
                <p className="text-sm text-surface-400 mt-1">{label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="relative py-24 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-display font-bold text-white mb-4">
              Everything You Need to Succeed
            </h2>
            <p className="text-surface-400 max-w-xl mx-auto">
              A complete platform built for freshers who want to crush their technical interviews.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {features.map(({ icon: Icon, title, desc, gradient }, i) => (
              <div
                key={title}
                className="glass-card-hover p-8 group animate-slide-up"
                style={{ animationDelay: `${i * 100}ms` }}
              >
                <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center mb-5 group-hover:scale-110 transition-transform`}>
                  <Icon className="text-white text-xl" />
                </div>
                <h3 className="text-xl font-display font-semibold text-white mb-3">{title}</h3>
                <p className="text-surface-400 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative py-24 px-4">
        <div className="max-w-3xl mx-auto">
          <div className="glass-card p-12 text-center relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-primary-600/10 to-accent-600/10" />
            <div className="relative">
              <h2 className="text-3xl font-display font-bold text-white mb-4">
                Ready to Start Your Journey?
              </h2>
              <p className="text-surface-400 mb-8 max-w-md mx-auto">
                Join thousands of freshers who are preparing smarter with AI-powered interview practice.
              </p>
              <Link
                to={isAuthenticated ? '/dashboard' : '/register'}
                className="btn-primary text-base px-10 py-3.5 inline-flex items-center gap-2 group"
              >
                {isAuthenticated ? 'Go to Dashboard' : 'Create Free Account'}
                <HiOutlineArrowRight className="group-hover:translate-x-1 transition-transform" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-surface-800/50 py-8 px-4">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <MaViLogo size="xs" showWordmark={false} />
            <p className="text-surface-500 text-sm">
              © {new Date().getFullYear()} MaVi AI. Built for freshers, powered by AI.
            </p>
          </div>
          <div className="flex items-center gap-6 text-sm text-surface-500">
            <a href="#" className="hover:text-primary-400 transition-colors">About</a>
            <a href="#" className="hover:text-primary-400 transition-colors">Privacy</a>
            <a href="#" className="hover:text-primary-400 transition-colors">Terms</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
