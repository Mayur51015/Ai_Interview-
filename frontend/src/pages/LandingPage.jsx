import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import MaViLogo from '../components/common/MaViLogo';
import HeroSection from '../components/landing/HeroSection';
import CapabilitiesSection from '../components/landing/CapabilitiesSection';
import CareerTracksSection from '../components/landing/CareerTracksSection';
import HowItWorksSection from '../components/landing/HowItWorksSection';
import ProductShowcaseSection from '../components/landing/ProductShowcaseSection';
import WhyMaViSection from '../components/landing/WhyMaViSection';
import FaqSection from '../components/landing/FaqSection';
import FinalCtaSection from '../components/landing/FinalCtaSection';
import LandingFooter from '../components/landing/LandingFooter';

/**
 * Official Landing Page for MaVi AI Interview
 * Organized into clean modular sections ready for direct use inside the
 * React + Vite router and integrated with existing application routes.
 */
export default function LandingPage() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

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
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      {/* 2. Hero Section + Workspace Preview */}
      <HeroSection
        isAuthenticated={isAuthenticated}
        brandMark={<MaViLogo size="xl" showWordmark={false} imgClassName="!w-5 !h-5 object-contain" />}
      />

      {/* 3. Platform Capabilities */}
      <CapabilitiesSection isAuthenticated={isAuthenticated} />

      {/* 4. Career Tracks & Interactive Adaptation */}
      <CareerTracksSection />

      {/* 5. How It Works */}
      <HowItWorksSection />

      {/* 6. Product Showcase */}
      <ProductShowcaseSection />

      {/* 7. Why MaVi */}
      <WhyMaViSection />

      {/* 8. Frequently Asked Questions */}
      <FaqSection />

      {/* 9. Final CTA */}
      <FinalCtaSection isAuthenticated={isAuthenticated} />

      {/* 10. Footer */}
      <LandingFooter
        isAuthenticated={isAuthenticated}
        logo={<MaViLogo size="xs" showWordmark={false} />}
      />
    </div>
  );
}
