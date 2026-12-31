import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import MaViLogo from '../components/common/MaViLogo';
import HeroSection from '../components/landing/HeroSection';
import PlatformOverviewSection from '../components/landing/PlatformOverviewSection';
import CapabilitiesSection from '../components/landing/CapabilitiesSection';
import CareerTracksSection from '../components/landing/CareerTracksSection';
import HowItWorksSection from '../components/landing/HowItWorksSection';
import ProductShowcaseSection from '../components/landing/ProductShowcaseSection';
import WhyMaViSection from '../components/landing/WhyMaViSection';
import FaqSection from '../components/landing/FaqSection';
import FinalCtaSection from '../components/landing/FinalCtaSection';
import LandingFooter from '../components/landing/LandingFooter';

/**
 * Official Public Landing Page for MaVi AI Interview
 * Aligned with the application's clean enterprise visual language and real backend workflows.
 */
export default function LandingPage() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  useEffect(() => {
    document.title = 'MaVi AI Interview — Prepare Smarter. Interview Better. Build Your Career.';
  }, []);

  // Support deep hash navigation (e.g. from /login clicking "Features" -> /#features)
  useEffect(() => {
    if (!location.hash) return undefined;
    const targetId = location.hash.replace('#', '');
    const timer = window.setTimeout(() => {
      const target = document.getElementById(targetId);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);

    return () => window.clearTimeout(timer);
  }, [location.hash]);

  return (
    <div className="min-h-screen bg-transparent text-[var(--text-primary)]">
      {/* Section 2: Hero + Workspace Preview */}
      <HeroSection
        isAuthenticated={isAuthenticated}
        brandMark={<MaViLogo size="xl" showWordmark={false} imgClassName="!w-5 !h-5 object-contain" />}
      />

      {/* Section 3: Platform Overview */}
      <PlatformOverviewSection />

      {/* Section 4: Core Features */}
      <CapabilitiesSection isAuthenticated={isAuthenticated} />

      {/* Dual-Track Role & Evaluation Adaptation */}
      <CareerTracksSection />

      {/* Section 5: How It Works */}
      <HowItWorksSection />

      {/* Section 6: Why Mavi-AI */}
      <WhyMaViSection />

      {/* Section 7: Platform Preview */}
      <ProductShowcaseSection />

      {/* Section 8: Frequently Asked Questions */}
      <FaqSection />

      {/* Section 9: Final Call to Action */}
      <FinalCtaSection isAuthenticated={isAuthenticated} />

      {/* Section 10: Footer & Contact */}
      <LandingFooter
        isAuthenticated={isAuthenticated}
        logo={<MaViLogo size="xs" showWordmark={false} />}
      />
    </div>
  );
}
