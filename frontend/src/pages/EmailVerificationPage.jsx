import { Link } from 'react-router-dom';
import { HiOutlineMailOpen, HiOutlineArrowRight } from 'react-icons/hi';
import MaViLogo from '../components/common/MaViLogo';

export default function EmailVerificationPage() {
  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 animate-fade-in">
      <div className="w-full max-w-md">
        <div className="glass-card p-8 text-center">
          <div className="flex justify-center mb-6">
            <MaViLogo size="sm" to="/" />
          </div>

          <div className="w-16 h-16 rounded-2xl bg-[var(--glass-surface-strong)] border border-[var(--glass-border-strong)] flex items-center justify-center mx-auto mb-6">
            <HiOutlineMailOpen className="text-3xl text-[var(--text-primary)]" />
          </div>

          <h2 className="text-2xl font-display font-bold text-[var(--text-primary)] mb-2">Check Your Email</h2>
          <p className="text-sm text-[var(--text-secondary)] mb-6 leading-relaxed">
            We have sent a verification confirmation link to your registered email address.
            Please click the link in your email to activate your account.
          </p>

          <div className="space-y-3">
            <Link to="/login" className="btn-primary w-full justify-center">
              Continue to Login <HiOutlineArrowRight className="ml-1.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

