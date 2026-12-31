import { Link } from 'react-router-dom';
import { HiOutlineMailOpen, HiOutlineArrowRight } from 'react-icons/hi';
import MaViLogo from '../components/common/MaViLogo';

export default function EmailVerificationPage() {
  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 animate-fade-in">
      <div className="w-full max-w-md">
        <div className="erp-card p-8 text-center shadow-erp-elevated">
          <div className="flex justify-center mb-6">
            <MaViLogo size="sm" to="/" />
          </div>

          <div className="w-14 h-14 rounded-lg bg-[var(--accent-subtle)] border border-[var(--accent-border)] flex items-center justify-center mx-auto mb-5">
            <HiOutlineMailOpen className="text-2xl text-[var(--accent-primary)]" />
          </div>

          <h2 className="erp-page-title mb-2">Check Your Email</h2>
          <p className="text-[13px] text-[var(--text-secondary)] mb-6 leading-relaxed">
            We have sent a verification confirmation link to your registered email address.
            Please click the link in your email to activate your account.
          </p>

          <Link to="/login" className="btn-primary w-full justify-center">
            Continue to Login <HiOutlineArrowRight className="ml-1.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
