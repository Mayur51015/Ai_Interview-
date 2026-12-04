import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { profileAPI, taxonomyAPI, resumeAPI } from '../api';
import LoadingSpinner from '../components/common/LoadingSpinner';
import toast from 'react-hot-toast';
import {
  Code,
  Briefcase,
  Sparkles,
  Check,
  ChevronRight,
  ChevronLeft,
  User,
  GraduationCap,
  Upload,
  Shield,
  ArrowRight,
  FileText,
  Layers,
  Compass,
  Award,
  Terminal,
  Cpu,
  Database,
  TrendingUp,
  X,
  Plus,
  Trash2,
  ExternalLink,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { PRESENTATION_TIERS } from '../utils/taxonomy';

const STEPS = [
  { id: 1, title: 'Professional Track', subtitle: 'Career Direction' },
  { id: 2, title: 'Experience Level', subtitle: 'Career Stage' },
  { id: 3, title: 'Job Family', subtitle: 'Specialization' },
  { id: 4, title: 'Target Role', subtitle: 'Primary Focus' },
  { id: 5, title: 'Professional Profile', subtitle: 'Skills & Work' },
  { id: 6, title: 'Education & Resume', subtitle: 'Credentials' },
  { id: 7, title: 'Review & Complete', subtitle: 'Launch Workspace' },
];

const CURRENT_STATUS_OPTIONS = [
  'Student / College Graduate',
  'Actively Interviewing / Job Seeker',
  'Employed / Seeking Career Growth',
  'Career Transition / Changing Specialization',
  'Freelance / Independent Consultant',
];

export default function CandidateOnboardingPage() {
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();

  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Authoritative Taxonomy loaded dynamically from backend
  const [taxonomyData, setTaxonomyData] = useState({
    tracks: [],
    experienceLevels: [],
    jobFamilies: [],
    roles: [],
  });

  // Candidate Onboarding State
  const [formData, setFormData] = useState({
    // Step 1
    careerTrack: '',
    // Step 2
    experienceLevel: '',
    yearsOfExperience: '',
    currentStatus: 'Actively Interviewing / Job Seeker',
    // Step 3
    jobFamily: '',
    functionalDomain: '',
    // Step 4
    targetRoleId: '',
    targetRole: '',
    // Step 5
    headline: '',
    bio: '',
    skillsInput: '',
    skills: [],
    professionalSkills: [],
    toolsInput: '',
    tools: [],
    projects: [],
    workExperience: [],
    socialLinks: {
      github: '',
      linkedin: '',
      portfolio: '',
    },
    // Step 6
    education: {
      degree: '',
      institution: '',
      graduationYear: '',
    },
    certifications: [],
    resumeFile: null,
    resumeName: '',
    resumeAtsScore: null,
  });

  // Local helper states for dynamic sub-items
  const [resumeUploading, setResumeUploading] = useState(false);
  const fileInputRef = useRef(null);

  // New Project Form Modal / Inline State
  const [newProject, setNewProject] = useState({
    title: '',
    description: '',
    role: '',
    techStackInput: '',
    toolsUsedInput: '',
    deliverables: '',
    link: '',
  });

  // New Work Experience State
  const [newWork, setNewWork] = useState({
    company: '',
    title: '',
    duration: '',
    isCurrent: false,
    achievements: '',
    leadershipScope: '',
    teamSize: '',
  });

  // New Certification State
  const [newCert, setNewCert] = useState({
    name: '',
    issuer: '',
    year: '',
    credentialUrl: '',
  });

  // Load canonical taxonomy and existing profile on mount
  useEffect(() => {
    async function initData() {
      try {
        const [taxRes, profRes] = await Promise.allSettled([
          taxonomyAPI.getTaxonomy(),
          profileAPI.getMyProfile(),
        ]);

        if (taxRes.status === 'fulfilled' && taxRes.value.data?.data) {
          setTaxonomyData(taxRes.value.data.data);
        }

        if (profRes.status === 'fulfilled' && profRes.value.data?.data?.profile) {
          const p = profRes.value.data.data.profile;
          setFormData((prev) => ({
            ...prev,
            careerTrack: p.careerTrack && p.careerTrack !== 'UNSPECIFIED' ? p.careerTrack : prev.careerTrack,
            experienceLevel: p.experienceLevel && p.experienceLevel !== 'UNSPECIFIED' ? p.experienceLevel : prev.experienceLevel,
            yearsOfExperience: p.yearsOfExperience !== null && p.yearsOfExperience !== undefined ? p.yearsOfExperience : '',
            targetRole: p.targetRole || prev.targetRole,
            targetRoleId: p.targetRoleId || prev.targetRoleId,
            functionalDomain: p.functionalDomain || prev.functionalDomain,
            headline: p.headline || prev.headline,
            bio: p.bio || prev.bio,
            skills: Array.isArray(p.skills) && p.skills.length > 0 ? p.skills : prev.skills,
            professionalSkills: Array.isArray(p.professionalSkills) && p.professionalSkills.length > 0 ? p.professionalSkills : prev.professionalSkills,
            skillsInput: (p.skills || p.professionalSkills || []).join(', '),
            projects: Array.isArray(p.projects) && p.projects.length > 0 ? p.projects : prev.projects,
            workExperience: Array.isArray(p.workExperience) && p.workExperience.length > 0 ? p.workExperience : prev.workExperience,
            certifications: Array.isArray(p.certifications) && p.certifications.length > 0 ? p.certifications : prev.certifications,
            socialLinks: { ...prev.socialLinks, ...(p.socialLinks || {}) },
            education: {
              degree: p.education?.degree || prev.education.degree,
              institution: p.education?.institution || prev.education.institution,
              graduationYear: p.education?.graduationYear ? String(p.education.graduationYear) : prev.education.graduationYear,
            },
          }));
        }
      } catch (err) {
        console.warn('Onboarding initialization warning:', err.message);
      } finally {
        setLoading(false);
      }
    }

    initData();
  }, []);

  // Filtered Job Families based strictly on selected Track
  const availableFamilies = (taxonomyData.jobFamilies || []).filter(
    (f) => f.track === formData.careerTrack
  );

  // Filtered Roles based strictly on selected Track & Job Family
  const availableRoles = (taxonomyData.roles || []).filter((r) => {
    if (r.track !== formData.careerTrack) return false;
    if (formData.jobFamily && r.jobFamily !== formData.jobFamily) return false;
    return true;
  });

  // Fallback track roles if none match specific family
  const trackWideRoles = (taxonomyData.roles || []).filter(
    (r) => r.track === formData.careerTrack
  );

  // Resume upload handler via existing resumeAPI infrastructure
  const handleResumeUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowed = ['.pdf', '.docx', '.txt'];
    const ext = '.' + file.name.split('.').pop().toLowerCase();
    if (!allowed.includes(ext)) {
      toast.error('Please upload a PDF, DOCX, or TXT file.');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size cannot exceed 10MB.');
      return;
    }

    setResumeUploading(true);
    const toastId = toast.loading('Uploading & parsing resume...');

    try {
      const uploadData = new FormData();
      uploadData.append('resume', file);

      const res = await resumeAPI.upload(uploadData);
      const data = res.data?.data;
      const analysis = data?.analysis || {};

      setFormData((prev) => ({
        ...prev,
        resumeFile: file,
        resumeName: file.name,
        resumeAtsScore: analysis?.atsScore ?? data?.atsScore ?? analysis?.overallScore ?? 75,
      }));

      // Enrich skills from resume across structured categories (never altering name/email/phone/location)
      const extractedSkills = Array.isArray(analysis?.skillsIdentified)
        ? analysis.skillsIdentified
        : [
            ...(analysis?.skills?.technical || []),
            ...(analysis?.skills?.languages || []),
            ...(analysis?.skills?.frameworks || []),
            ...(analysis?.skills?.tools || []),
            ...(analysis?.skills?.soft || []),
          ];

      if (extractedSkills.length > 0) {
        setFormData((prev) => {
          const merged = Array.from(new Set([...prev.skills, ...extractedSkills]));
          return {
            ...prev,
            skills: merged,
            professionalSkills: merged,
            skillsInput: merged.join(', '),
          };
        });
      }

      toast.success('Resume parsed and attached! You can review & sync full profile sections anytime in Resume Analyzer.', { id: toastId });
    } catch (err) {
      if (err?.response?.status === 400) {
        toast.error(err.response?.data?.message || 'Could not parse resume file. Please upload a valid PDF, DOCX, or TXT.', { id: toastId });
        return;
      }
      // Graceful fallback only for transient service outage during onboarding
      setFormData((prev) => ({
        ...prev,
        resumeFile: file,
        resumeName: file.name,
        resumeAtsScore: 70,
      }));
      toast.success(`Resume "${file.name}" attached for onboarding.`, { id: toastId });
    } finally {
      setResumeUploading(false);
    }
  };

  // Add Project
  const handleAddProject = () => {
    if (!newProject.title.trim()) {
      toast.error('Project title is required');
      return;
    }
    const stack = newProject.techStackInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const tools = newProject.toolsUsedInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setFormData((prev) => ({
      ...prev,
      projects: [
        ...prev.projects,
        {
          title: newProject.title.trim(),
          description: newProject.description.trim(),
          role: newProject.role.trim() || 'Contributor',
          techStack: stack,
          toolsUsed: tools,
          deliverables: newProject.deliverables ? [newProject.deliverables.trim()] : [],
          link: newProject.link.trim(),
        },
      ],
    }));

    setNewProject({
      title: '',
      description: '',
      role: '',
      techStackInput: '',
      toolsUsedInput: '',
      deliverables: '',
      link: '',
    });
    toast.success('Project added');
  };

  // Remove Project
  const handleRemoveProject = (index) => {
    setFormData((prev) => ({
      ...prev,
      projects: prev.projects.filter((_, idx) => idx !== index),
    }));
  };

  // Add Work Experience
  const handleAddWork = () => {
    if (!newWork.company.trim() || !newWork.title.trim()) {
      toast.error('Company and Job Title are required');
      return;
    }
    setFormData((prev) => ({
      ...prev,
      workExperience: [
        ...prev.workExperience,
        {
          company: newWork.company.trim(),
          title: newWork.title.trim(),
          duration: newWork.duration.trim() || 'Current',
          isCurrent: newWork.isCurrent,
          achievements: newWork.achievements ? [newWork.achievements.trim()] : [],
          leadershipScope: newWork.leadershipScope.trim(),
          teamSize: newWork.teamSize ? parseInt(newWork.teamSize, 10) : null,
        },
      ],
    }));

    setNewWork({
      company: '',
      title: '',
      duration: '',
      isCurrent: false,
      achievements: '',
      leadershipScope: '',
      teamSize: '',
    });
    toast.success('Work history added');
  };

  // Remove Work Experience
  const handleRemoveWork = (index) => {
    setFormData((prev) => ({
      ...prev,
      workExperience: prev.workExperience.filter((_, idx) => idx !== index),
    }));
  };

  // Add Certification
  const handleAddCert = () => {
    if (!newCert.name.trim() || !newCert.issuer.trim()) {
      toast.error('Certification name and issuer are required');
      return;
    }
    setFormData((prev) => ({
      ...prev,
      certifications: [
        ...prev.certifications,
        {
          name: newCert.name.trim(),
          issuer: newCert.issuer.trim(),
          year: newCert.year.trim() || new Date().getFullYear().toString(),
          credentialUrl: newCert.credentialUrl.trim(),
        },
      ],
    }));

    setNewCert({
      name: '',
      issuer: '',
      year: '',
      credentialUrl: '',
    });
    toast.success('Certification added');
  };

  // Remove Certification
  const handleRemoveCert = (index) => {
    setFormData((prev) => ({
      ...prev,
      certifications: prev.certifications.filter((_, idx) => idx !== index),
    }));
  };

  // Step Validation
  const validateStep = (step) => {
    switch (step) {
      case 1:
        if (!formData.careerTrack) {
          toast.error('Please select your professional career track.');
          return false;
        }
        return true;
      case 2:
        if (!formData.experienceLevel) {
          toast.error('Please select your professional experience level.');
          return false;
        }
        return true;
      case 3:
        if (!formData.jobFamily) {
          toast.error('Please select your primary job family / functional domain.');
          return false;
        }
        return true;
      case 4:
        if (!formData.targetRole) {
          toast.error('Please select or specify your primary target role.');
          return false;
        }
        return true;
      case 5:
        // Validate skills
        if (formData.skills.length === 0 && !formData.skillsInput.trim()) {
          toast.error('Please add at least 1 core skill or competency.');
          return false;
        }
        return true;
      case 6:
        // Education degree check
        if (!formData.education.degree.trim()) {
          toast.error('Please enter your educational degree or area of study.');
          return false;
        }
        return true;
      default:
        return true;
    }
  };

  const handleNext = () => {
    // Process skills input if moving from step 5
    if (currentStep === 5 && formData.skillsInput.trim()) {
      const parsed = formData.skillsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const merged = Array.from(new Set([...formData.skills, ...parsed]));
      setFormData((prev) => ({
        ...prev,
        skills: merged,
        professionalSkills: merged,
      }));
    }

    if (validateStep(currentStep)) {
      setCurrentStep((prev) => Math.min(prev + 1, 7));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleBack = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Final Submission to Server
  const handleSubmitOnboarding = async () => {
    setSubmitting(true);
    const toastId = toast.loading('Finalizing your candidate onboarding...');

    try {
      const skillsArray =
        formData.skills.length > 0
          ? formData.skills
          : formData.skillsInput
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);

      const parsedYoe =
        formData.yearsOfExperience === '' || formData.yearsOfExperience === null
          ? null
          : parseInt(formData.yearsOfExperience, 10);

      const isCustom = !formData.targetRoleId;
      const payload = {
        careerTrack: formData.careerTrack,
        experienceLevel: formData.experienceLevel,
        yearsOfExperience: Number.isFinite(parsedYoe) ? parsedYoe : null,
        targetRole: formData.targetRole,
        targetRoleId: isCustom ? null : formData.targetRoleId,
        customRoleTitle: isCustom ? formData.targetRole : '',
        currentStatus: formData.currentStatus || '',
        jobFamily: formData.jobFamily,
        functionalDomain: formData.functionalDomain || formData.jobFamily,
        skills: skillsArray,
        professionalSkills: skillsArray,
        headline:
          formData.headline.trim() ||
          `${formData.targetRole} | ${formData.careerTrack === 'TECHNICAL' ? 'Engineering' : 'Commercial'} Specialist`,
        bio: formData.bio.trim() || '',
        projects: formData.projects,
        workExperience: formData.workExperience,
        education: {
          degree: formData.education.degree.trim(),
          institution: formData.education.institution.trim(),
          graduationYear: formData.education.graduationYear
            ? parseInt(formData.education.graduationYear, 10)
            : undefined,
        },
        certifications: formData.certifications,
        socialLinks: {
          github: formData.socialLinks.github.trim(),
          linkedin: formData.socialLinks.linkedin.trim(),
          portfolio: formData.socialLinks.portfolio.trim(),
        },
        onboardingStatus: 'completed',
      };

      // Call authoritative onboarding completion API
      const res = await profileAPI.completeOnboarding(payload);
      const updatedProfile = res.data?.data?.profile;

      // Update Auth context
      if (updateUser) {
        updateUser({
          onboardingStatus: 'completed',
          careerTrack: formData.careerTrack,
          experienceLevel: formData.experienceLevel,
          targetRole: updatedProfile?.targetRole || formData.targetRole,
          targetRoleId: updatedProfile?.targetRoleId ?? (isCustom ? null : formData.targetRoleId),
          customRoleTitle: updatedProfile?.customRoleTitle || '',
          currentStatus: formData.currentStatus,
        });
      }

      toast.success(
        `Welcome to your personalized ${formData.careerTrack === 'TECHNICAL' ? 'Technical' : 'Professional'} Workspace!`,
        { id: toastId }
      );

      // Navigate to candidate dashboard
      navigate('/candidate/dashboard', { replace: true });
    } catch (err) {
      console.error('Onboarding submission error:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to submit onboarding profile';
      toast.error(msg, { id: toastId });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingSpinner size="lg" text="Loading canonical career taxonomy..." />;
  }

  return (
    <div className="max-w-4xl mx-auto py-6 px-4 sm:px-6 space-y-8 animate-fade-in font-sans">
      {/* 1. Header Banner */}
      <div className="glass-card p-6 sm:p-8 relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-[var(--glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border-strong)] inline-flex items-center gap-1">
                <Shield className="w-3.5 h-3.5" />
                MaVi Career Intelligence
              </span>
              <span className="text-xs text-[var(--text-muted)]">Step {currentStep} of 7</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
              Candidate Onboarding & Career Personalization
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Configure your career track, experience level, and competencies to unlock customized AI mock interviews and analytics.
            </p>
          </div>

          <div className="shrink-0 text-right">
            <span className="text-xs font-semibold text-[var(--text-muted)] block">Completion</span>
            <span className="text-2xl font-bold font-mono text-[var(--text-primary)]">
              {Math.round(((currentStep - 1) / 6) * 100)}%
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-[var(--glass-hover)] border border-[var(--glass-border)] h-2 rounded-full overflow-hidden mt-6">
          <div
            className="h-full bg-[var(--btn-primary-bg)] rounded-full transition-all duration-300 ease-out"
            style={{ width: `${Math.round(((currentStep - 1) / 6) * 100)}%` }}
          />
        </div>

        {/* Step Indicator Badges (Horizontal scroll on mobile) */}
        <div className="flex items-center justify-between gap-2 mt-4 overflow-x-auto pb-1 text-xs">
          {STEPS.map((step) => {
            const isCompleted = step.id < currentStep;
            const isCurrent = step.id === currentStep;
            return (
              <div
                key={step.id}
                onClick={() => isCompleted && setCurrentStep(step.id)}
                className={`flex items-center gap-1.5 shrink-0 px-2.5 py-1 rounded-lg transition-colors ${
                  isCurrent
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-bold'
                    : isCompleted
                    ? 'bg-[var(--glass-hover)] text-[var(--text-primary)] font-semibold cursor-pointer hover:border-[var(--glass-border-strong)]'
                    : 'text-[var(--text-muted)] font-medium'
                }`}
              >
                <span className="w-4 h-4 rounded-full flex items-center justify-center text-[10px] border border-current">
                  {isCompleted ? <Check className="w-2.5 h-2.5" /> : step.id}
                </span>
                <span className="hidden sm:inline">{step.title}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Wizard Body */}
      <div className="glass-card p-6 sm:p-8 space-y-6">
        {/* ================================================================= */}
        {/* STEP 1: Professional Track */}
        {/* ================================================================= */}
        {currentStep === 1 && (
          <div className="space-y-6 animate-fade-in">
            <div>
              <h2 className="text-xl font-bold text-[var(--text-primary)]">
                What type of professional career are you preparing for?
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                MaVi AI provides deep, specialized interview simulations and analytics tailored to your field.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
              {/* Technical Option */}
              <div
                onClick={() => setFormData({ ...formData, careerTrack: 'TECHNICAL', jobFamily: '', targetRole: '', targetRoleId: '' })}
                className={`p-6 rounded-2xl border-2 cursor-pointer transition-all flex flex-col justify-between hover:shadow-md ${
                  formData.careerTrack === 'TECHNICAL'
                    ? 'glass-surface-strong border-[var(--glass-border-strong)] ring-1 ring-[var(--glass-border-strong)]'
                    : 'glass-surface border-[var(--glass-border)] hover:border-[var(--glass-border-strong)]'
                }`}
              >
                <div className="space-y-3">
                  <div className="w-12 h-12 rounded-xl bg-[var(--glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)] flex items-center justify-center">
                    <Code className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Engineering & Technology</span>
                    <h3 className="text-lg font-bold text-[var(--text-primary)] mt-0.5">Technical Track</h3>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Designed for Software Engineers, Frontend, Backend, Full Stack, Data Analysts, AI/ML Scientists, DevOps, and Cybersecurity professionals.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {['Coding & Algos', 'System Design', 'APIs', 'Cloud Infra', 'Database Queries'].map((tag) => (
                      <span key={tag} className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[var(--glass-surface-strong)] text-[var(--text-secondary)] border border-[var(--glass-border)]">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-5 flex items-center justify-between border-t border-[var(--glass-border)] mt-4">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">Select Technical</span>
                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${formData.careerTrack === 'TECHNICAL' ? 'border-[var(--btn-primary-bg)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]' : 'border-[var(--glass-border-strong)]'}`}>
                    {formData.careerTrack === 'TECHNICAL' && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                </div>
              </div>

              {/* Non-Technical Option */}
              <div
                onClick={() => setFormData({ ...formData, careerTrack: 'NON_TECHNICAL', jobFamily: '', targetRole: '', targetRoleId: '' })}
                className={`p-6 rounded-2xl border-2 cursor-pointer transition-all flex flex-col justify-between hover:shadow-md ${
                  formData.careerTrack === 'NON_TECHNICAL'
                    ? 'glass-surface-strong border-[var(--glass-border-strong)] ring-1 ring-[var(--glass-border-strong)]'
                    : 'glass-surface border-[var(--glass-border)] hover:border-[var(--glass-border-strong)]'
                }`}
              >
                <div className="space-y-3">
                  <div className="w-12 h-12 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center justify-center">
                    <Briefcase className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Commercial & Operations</span>
                    <h3 className="text-lg font-bold text-[var(--text-primary)] mt-0.5">Non-Technical Track</h3>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Designed for Sales, Business Development, Digital Marketing, Human Resources, Finance, Operations, Business Analysis, and Project Management.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {['STAR Scenarios', 'Negotiation', 'Financial Cases', 'Leadership', 'HR Policy'].map((tag) => (
                      <span key={tag} className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200/50">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-5 flex items-center justify-between border-t border-[var(--glass-border)] mt-4">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">Select Non-Technical</span>
                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${formData.careerTrack === 'NON_TECHNICAL' ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--btn-primary-bg)]' : 'border-[var(--glass-border-strong)]'}`}>
                    {formData.careerTrack === 'NON_TECHNICAL' && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* STEP 2: Professional Experience */}
        {/* ================================================================= */}
        {currentStep === 2 && (
          <div className="space-y-6 animate-fade-in">
            <div>
              <h2 className="text-xl font-bold text-[var(--text-primary)]">
                Tell us about your professional background and experience level
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                We calibrate question difficulty, evaluation depth, and interview rubrics to your tier.
              </p>
            </div>

            {/* Experience Level Selector Cards */}
            <div className="space-y-3">
              <label className="block text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
                Select Experience Tier <span className="text-rose-500">*</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {[
                  { id: 'FRESHER', label: 'Fresher / College Graduate', badge: '0-1 yr', desc: 'College students, recent graduates, or entry aspirants with 0 to less than 1 year experience.' },
                  { id: 'ENTRY_LEVEL', label: 'Entry-Level Professional', badge: '1-3 yrs', desc: 'Early-career professionals with 1 to less than 3 years of hands-on industry experience.' },
                  { id: 'EXPERIENCED', label: 'Mid-Level Professional', badge: '3-5 yrs', desc: 'Competent individual contributors with 3 to less than 5 years of verified domain experience.' },
                  { id: 'SENIOR', label: 'Senior Professional', badge: '5-8 yrs', desc: 'Senior contributors with 5 to less than 8 years of deep technical or business leadership.' },
                  { id: 'LEADERSHIP', label: 'Lead / Principal / Executive', badge: '8+ yrs', desc: 'Staff, Principals, Directors, VPs, or C-level executives guiding strategy, teams, and vision.' },
                ].map((tier) => {
                  const isSelected = formData.experienceLevel === tier.id;
                  return (
                    <div
                      key={tier.id}
                      onClick={() => {
                        let yoe = formData.yearsOfExperience;
                        if (tier.id === 'FRESHER') yoe = 0;
                        else if (tier.id === 'ENTRY_LEVEL' && (!yoe || yoe < 1)) yoe = 1;
                        else if (tier.id === 'EXPERIENCED' && (!yoe || yoe < 3)) yoe = 3;
                        else if (tier.id === 'SENIOR' && (!yoe || yoe < 5)) yoe = 5;
                        else if (tier.id === 'LEADERSHIP' && (!yoe || yoe < 8)) yoe = 8;
                        setFormData({ ...formData, experienceLevel: tier.id, yearsOfExperience: yoe });
                      }}
                      className={`p-4 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between ${
                        isSelected
                          ? 'glass-surface-strong border-[var(--glass-border-strong)] shadow-xs'
                          : 'glass-surface border-[var(--glass-border)] hover:border-[var(--glass-border-strong)]'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[var(--text-primary)]">{tier.label}</span>
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[var(--glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)]">
                            {tier.badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                          {tier.desc}
                        </p>
                      </div>

                      <div className="pt-3 flex items-center justify-end">
                        <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${isSelected ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--btn-primary-bg)]' : 'border-[var(--glass-border-strong)]'}`}>
                          {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Exact Years & Current Status Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider mb-1.5">
                  Exact Years of Professional Experience
                </label>
                <input
                  type="number"
                  min="0"
                  max="60"
                  className="input-field"
                  value={formData.yearsOfExperience}
                  onChange={(e) => setFormData({ ...formData, yearsOfExperience: e.target.value })}
                  placeholder="e.g. 0 for freshers, 3 for experienced"
                />
                <span className="text-[11px] text-[var(--text-secondary)] mt-1 block">
                  * Note: 0 years is explicitly supported for college freshers & entry aspirants.
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider mb-1.5">
                  Current Professional Status
                </label>
                <select
                  className="input-field"
                  value={formData.currentStatus}
                  onChange={(e) => setFormData({ ...formData, currentStatus: e.target.value })}
                >
                  {CURRENT_STATUS_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* STEP 3: Job Family */}
        {/* ================================================================= */}
        {currentStep === 3 && (
          <div className="space-y-6 animate-fade-in">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-semibold text-[var(--text-primary)] bg-[var(--glass-surface-strong)] px-2 py-0.5 rounded border border-[var(--glass-border)]">
                  {formData.careerTrack === 'TECHNICAL' ? 'Technical Track' : 'Non-Technical Track'}
                </span>
              </div>
              <h2 className="text-xl font-bold text-[var(--text-primary)]">
                Select your Primary Job Family
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                Choose the functional discipline that best fits your specialization.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
              {availableFamilies.map((fam) => {
                const isSelected = formData.jobFamily === fam.id;
                return (
                  <div
                    key={fam.id}
                    onClick={() => setFormData({ ...formData, jobFamily: fam.id, functionalDomain: fam.name, targetRole: '', targetRoleId: '' })}
                    className={`p-4 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between ${
                        isSelected
                          ? 'glass-surface-strong border-[var(--glass-border-strong)] shadow-xs'
                          : 'glass-surface border-[var(--glass-border)] hover:border-[var(--glass-border-strong)]'
                      }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-bold text-[var(--text-primary)]">{fam.name}</h4>
                        <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${isSelected ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--btn-primary-bg)]' : 'border-[var(--glass-border-strong)]'}`}>
                          {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </div>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                        {fam.description || `Core opportunities across ${fam.name}.`}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* STEP 4: Target Role */}
        {/* ================================================================= */}
        {currentStep === 4 && (
          <div className="space-y-6 animate-fade-in">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-semibold text-[var(--text-primary)] bg-[var(--glass-surface-strong)] px-2 py-0.5 rounded border border-[var(--glass-border)]">
                  {formData.functionalDomain || formData.careerTrack}
                </span>
              </div>
              <h2 className="text-xl font-bold text-[var(--text-primary)]">
                Select your Target Professional Role
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                Pick from our verified canonical catalog or type your exact desired job title.
              </p>
            </div>

            {/* Canonical Role Cards */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
                Recommended Roles in {formData.functionalDomain || 'Your Track'}
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-80 overflow-y-auto p-1">
                {(availableRoles.length > 0 ? availableRoles : trackWideRoles).map((role) => {
                  const isSelected = formData.targetRole.toLowerCase() === role.title.toLowerCase();
                  return (
                    <div
                      key={role.role_id || role.title}
                      onClick={() =>
                        setFormData({
                          ...formData,
                          targetRole: role.title,
                          targetRoleId: role.role_id,
                          functionalDomain: role.jobFamilyName || formData.functionalDomain,
                          headline: formData.headline || `${role.title} | ${formData.careerTrack === 'TECHNICAL' ? 'Engineering' : 'Business'} Professional`,
                        })
                      }
                      className={`p-3.5 rounded-xl border-2 cursor-pointer transition-all flex items-center justify-between ${
                        isSelected
                          ? 'glass-surface-strong border-[var(--glass-border-strong)] shadow-xs'
                          : 'glass-surface border-[var(--glass-border)] hover:border-[var(--glass-border-strong)]'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <span className="text-xs font-bold text-[var(--text-primary)] block truncate">{role.title}</span>
                        <span className="text-[10px] text-[var(--text-secondary)] uppercase tracking-wider">
                          {role.jobFamilyName || role.track}
                        </span>
                      </div>
                      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${isSelected ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--btn-primary-bg)]' : 'border-[var(--glass-border-strong)]'}`}>
                        {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Custom Role Input */}
            <div className="pt-2">
              <label className="block text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider mb-1.5">
                Or Type a Specific Custom Job Title
              </label>
              <input
                type="text"
                className="input-field"
                value={formData.targetRole}
                onChange={(e) => setFormData({ ...formData, targetRole: e.target.value, targetRoleId: '' })}
                placeholder="e.g. Senior Distributed Systems Engineer, Enterprise Account Executive"
              />
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* STEP 5: Professional Profile */}
        {/* ================================================================= */}
        {currentStep === 5 && (
          <div className="space-y-6 animate-fade-in">
            <div>
              <h2 className="text-xl font-bold text-[var(--text-primary)]">
                {formData.careerTrack === 'TECHNICAL' ? 'Technical Competencies & Projects' : 'Professional Skills & Experience'}
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                Showcase your skills, portfolio projects, and achievements to personalize your interview scenarios.
              </p>
            </div>

            {/* Professional Headline */}
            <div>
              <label className="block text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider mb-1.5">
                Professional Headline
              </label>
              <input
                type="text"
                className="input-field"
                value={formData.headline}
                onChange={(e) => setFormData({ ...formData, headline: e.target.value })}
                placeholder={
                  formData.careerTrack === 'TECHNICAL'
                    ? 'e.g. Full Stack Engineer | React, Node.js & Distributed Systems'
                    : 'e.g. Strategic B2B Account Executive | SaaS & Enterprise Expansion'
                }
              />
            </div>

            {/* Skills & Competencies Input */}
            <div>
              <label className="block text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider mb-1.5">
                {formData.careerTrack === 'TECHNICAL' ? 'Core Skills, Languages & Frameworks' : 'Core Competencies & Business Tools'}{' '}
                <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                className="input-field"
                value={formData.skillsInput}
                onChange={(e) => setFormData({ ...formData, skillsInput: e.target.value })}
                placeholder={
                  formData.careerTrack === 'TECHNICAL'
                    ? 'e.g. React, Node.js, Python, PostgreSQL, Docker, AWS (comma separated)'
                    : 'e.g. B2B Sales, Salesforce, Talent Sourcing, Financial Modeling, Jira (comma separated)'
                }
              />
              <span className="text-[11px] text-[var(--text-secondary)] mt-1 block">
                Type comma-separated keywords or tools to add them as verified competency chips.
              </span>

              {formData.skills.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {formData.skills.map((skill, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-[var(--glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)]"
                    >
                      {skill}
                      <button
                        type="button"
                        onClick={() =>
                          setFormData({
                            ...formData,
                            skills: formData.skills.filter((_, i) => i !== idx),
                            professionalSkills: formData.skills.filter((_, i) => i !== idx),
                          })
                        }
                        className="hover:text-rose-600"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Technical Projects (Technical Track) */}
            {formData.careerTrack === 'TECHNICAL' && (
              <div className="space-y-4 pt-2 border-t border-[var(--glass-border)]">
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">Technical Projects & Implementations</h3>
                  <p className="text-xs text-[var(--text-secondary)]">Add applications, repositories, or system projects you built.</p>
                </div>

                {formData.projects.length > 0 && (
                  <div className="space-y-2">
                    {formData.projects.map((proj, idx) => (
                      <div key={idx} className="p-3 rounded-xl glass-surface-subtle flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-xs font-bold text-[var(--text-primary)]">{proj.title}</h4>
                            {proj.link && (
                              <a href={proj.link} target="_blank" rel="noreferrer" className="text-[var(--text-primary)] hover:underline inline-flex items-center gap-0.5 text-[11px] font-medium">
                                Link <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            )}
                          </div>
                          <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{proj.description}</p>
                          {proj.techStack?.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {proj.techStack.map((t, i) => (
                                <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--glass-surface-strong)] border border-[var(--glass-border)] text-[var(--text-secondary)]">
                                  {t}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        <button type="button" onClick={() => handleRemoveProject(idx)} className="text-rose-500 hover:text-rose-700 p-1">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="p-4 rounded-xl border border-dashed border-[var(--glass-border-strong)] space-y-3 glass-surface">
                  <span className="text-xs font-bold text-[var(--text-primary)] block">Add a Project</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      className="input-field !w-auto !px-3 !py-1.5 !text-xs"
                      placeholder="Project Title (e.g. Distributed Task Queue)"
                      value={newProject.title}
                      onChange={(e) => setNewProject({ ...newProject, title: e.target.value })}
                    />
                    <input
                      type="text"
                      className="input-field !w-auto !px-3 !py-1.5 !text-xs"
                      placeholder="Tech Stack (comma separated: Go, Redis, Docker)"
                      value={newProject.techStackInput}
                      onChange={(e) => setNewProject({ ...newProject, techStackInput: e.target.value })}
                    />
                  </div>
                  <input
                    type="text"
                    className="input-field !px-3 !py-1.5 !text-xs"
                    placeholder="Brief description or architecture highlights"
                    value={newProject.description}
                    onChange={(e) => setNewProject({ ...newProject, description: e.target.value })}
                  />
                  <div className="flex items-center justify-between">
                    <input
                      type="url"
                      className="w-2/3 input-field !px-3 !py-1.5 !text-xs"
                      placeholder="Repository or Live Demo URL (optional)"
                      value={newProject.link}
                      onChange={(e) => setNewProject({ ...newProject, link: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={handleAddProject}
                      className="btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Project
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Work History (Non-Technical & Experienced Track) */}
            <div className="space-y-4 pt-2 border-t border-[var(--glass-border)]">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    Work Experience & Past Positions
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {formData.experienceLevel === 'FRESHER'
                      ? 'Optional for freshers. You may skip this step or include academic internships.'
                      : 'Highlight your roles, quantifiable achievements, and leadership scale.'}
                  </p>
                </div>
                {formData.experienceLevel === 'FRESHER' && (
                  <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    Optional for Freshers
                  </span>
                )}
              </div>

              {formData.workExperience.length > 0 && (
                <div className="space-y-2">
                  {formData.workExperience.map((w, idx) => (
                    <div key={idx} className="p-3 rounded-xl glass-surface-subtle flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-bold text-[var(--text-primary)]">{w.title} at {w.company}</h4>
                          <span className="text-[10px] text-[var(--text-secondary)] font-mono">{w.duration}</span>
                        </div>
                        {w.achievements?.length > 0 && (
                          <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{w.achievements.join(' · ')}</p>
                        )}
                        {w.leadershipScope && (
                          <span className="text-[10px] font-medium text-[var(--text-primary)] bg-[var(--glass-surface-strong)] px-1.5 py-0.5 rounded border border-[var(--glass-border)] mt-1 inline-block">
                            Scope: {w.leadershipScope}
                          </span>
                        )}
                      </div>
                      <button type="button" onClick={() => handleRemoveWork(idx)} className="text-rose-500 hover:text-rose-700 p-1">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="p-4 rounded-xl border border-dashed border-[var(--glass-border-strong)] space-y-3 glass-surface">
                <span className="text-xs font-bold text-[var(--text-primary)] block">Add a Role</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    className="input-field !w-auto !px-3 !py-1.5 !text-xs"
                    placeholder="Company (e.g. Acme Corp)"
                    value={newWork.company}
                    onChange={(e) => setNewWork({ ...newWork, company: e.target.value })}
                  />
                  <input
                    type="text"
                    className="input-field !w-auto !px-3 !py-1.5 !text-xs"
                    placeholder="Job Title (e.g. Senior Product Specialist)"
                    value={newWork.title}
                    onChange={(e) => setNewWork({ ...newWork, title: e.target.value })}
                  />
                  <input
                    type="text"
                    className="input-field !w-auto !px-3 !py-1.5 !text-xs"
                    placeholder="Duration (e.g. 2022 - Present)"
                    value={newWork.duration}
                    onChange={(e) => setNewWork({ ...newWork, duration: e.target.value })}
                  />
                </div>
                <input
                  type="text"
                  className="input-field !px-3 !py-1.5 !text-xs"
                  placeholder="Key achievement (e.g. Grew annual recurring revenue by 45%)"
                  value={newWork.achievements}
                  onChange={(e) => setNewWork({ ...newWork, achievements: e.target.value })}
                />
                {(formData.experienceLevel === 'SENIOR' || formData.experienceLevel === 'LEADERSHIP') && (
                  <input
                    type="text"
                    className="input-field !px-3 !py-1.5 !text-xs"
                    placeholder="Leadership Scope / Team Scale (e.g. Managed 12 account execs & $4M quota)"
                    value={newWork.leadershipScope}
                    onChange={(e) => setNewWork({ ...newWork, leadershipScope: e.target.value })}
                  />
                )}
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleAddWork}
                    className="btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Position
                  </button>
                </div>
              </div>
            </div>

            {/* Social / Portfolio Links */}
            <div className="space-y-3 pt-2 border-t border-[var(--glass-border)]">
              <h3 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
                Online Profiles & Links
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="url"
                  className="input-field !w-auto !px-3 !py-2 !text-xs"
                  placeholder="GitHub URL (https://github.com/...)"
                  value={formData.socialLinks.github}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      socialLinks: { ...formData.socialLinks, github: e.target.value },
                    })
                  }
                />
                <input
                  type="url"
                  className="input-field !w-auto !px-3 !py-2 !text-xs"
                  placeholder="LinkedIn URL (https://linkedin.com/in/...)"
                  value={formData.socialLinks.linkedin}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      socialLinks: { ...formData.socialLinks, linkedin: e.target.value },
                    })
                  }
                />
                <input
                  type="url"
                  className="input-field !w-auto !px-3 !py-2 !text-xs"
                  placeholder="Portfolio / Personal Website"
                  value={formData.socialLinks.portfolio}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      socialLinks: { ...formData.socialLinks, portfolio: e.target.value },
                    })
                  }
                />
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* STEP 6: Education and Resume */}
        {/* ================================================================= */}
        {currentStep === 6 && (
          <div className="space-y-6 animate-fade-in">
            <div>
              <h2 className="text-xl font-bold text-[var(--text-primary)]">
                Education, Resume & Credentials
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                Attach your verified credentials and optionally upload your resume for automated ATS benchmarking.
              </p>
            </div>

            {/* Education Fields */}
            <div className="space-y-3">
              <label className="block text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
                Formal Education <span className="text-rose-500">*</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  className="input-field !w-auto !px-3.5 !py-2.5"
                  placeholder="Degree (e.g. B.S. in Computer Science)"
                  value={formData.education.degree}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      education: { ...formData.education, degree: e.target.value },
                    })
                  }
                />
                <input
                  type="text"
                  className="input-field !w-auto !px-3.5 !py-2.5"
                  placeholder="Institution / College (e.g. Stanford University)"
                  value={formData.education.institution}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      education: { ...formData.education, institution: e.target.value },
                    })
                  }
                />
                <input
                  type="number"
                  min="1970"
                  max="2035"
                  className="input-field !w-auto !px-3.5 !py-2.5"
                  placeholder="Graduation Year (e.g. 2024)"
                  value={formData.education.graduationYear}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      education: { ...formData.education, graduationYear: e.target.value },
                    })
                  }
                />
              </div>
            </div>

            {/* Resume Upload Card */}
            <div className="space-y-3 pt-2 border-t border-[var(--glass-border)]">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
                    Resume Upload (ATS Intelligence)
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">Optional. Upload PDF or DOCX up to 10MB to calculate ATS compatibility score.</p>
                </div>
                <span className="text-[11px] font-semibold text-[var(--text-secondary)] bg-[var(--glass-surface-strong)] px-2 py-0.5 rounded border border-[var(--glass-border)]">
                  Optional
                </span>
              </div>

              <div className="border-2 border-dashed border-[var(--glass-border-strong)] rounded-2xl p-6 text-center space-y-3 glass-surface-subtle">
                {formData.resumeName ? (
                  <div className="flex items-center justify-center gap-3 glass-surface-strong p-3 rounded-xl border border-emerald-500/30 shadow-2xs max-w-md mx-auto">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <div className="text-left min-w-0 flex-1">
                      <span className="text-xs font-bold text-[var(--text-primary)] block truncate">{formData.resumeName}</span>
                      <span className="text-[10px] text-emerald-700 font-semibold">
                        Ready for ATS Assessment {formData.resumeAtsScore ? `(Score: ${formData.resumeAtsScore}/100)` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, resumeFile: null, resumeName: '', resumeAtsScore: null })}
                      className="text-[var(--text-secondary)] hover:text-rose-600 p-1"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="w-12 h-12 rounded-full bg-[var(--glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)] mx-auto flex items-center justify-center">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={resumeUploading}
                        className="text-xs font-bold text-[var(--text-primary)] hover:underline cursor-pointer"
                      >
                        Click to upload resume
                      </button>
                      <span className="text-xs text-[var(--text-secondary)]"> or drag and drop</span>
                      <p className="text-[11px] text-[var(--text-muted)] mt-0.5">Supports PDF, DOCX, TXT up to 10MB</p>
                    </div>
                  </>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.txt"
                  className="hidden"
                  onChange={handleResumeUpload}
                />
              </div>
            </div>

            {/* Certifications Card */}
            <div className="space-y-4 pt-2 border-t border-[var(--glass-border)]">
              <div>
                <h3 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
                  Certifications & Licensures
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">Add AWS, Scrum, PMP, CPA, or other verified industry badges.</p>
              </div>

              {formData.certifications.length > 0 && (
                <div className="space-y-2">
                  {formData.certifications.map((c, idx) => (
                    <div key={idx} className="p-3 rounded-xl glass-surface-subtle flex items-center justify-between gap-3">
                      <div>
                        <span className="text-xs font-bold text-[var(--text-primary)]">{c.name}</span>
                        <span className="text-[11px] text-[var(--text-secondary)] ml-2">Issued by {c.issuer} ({c.year})</span>
                      </div>
                      <button type="button" onClick={() => handleRemoveCert(idx)} className="text-rose-500 hover:text-rose-700 p-1">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="p-4 rounded-xl border border-dashed border-[var(--glass-border-strong)] space-y-3 glass-surface">
                <span className="text-xs font-bold text-[var(--text-primary)] block">Add a Certification</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    className="input-field !w-auto !px-3 !py-1.5 !text-xs"
                    placeholder="Certification (e.g. AWS Solutions Architect)"
                    value={newCert.name}
                    onChange={(e) => setNewCert({ ...newCert, name: e.target.value })}
                  />
                  <input
                    type="text"
                    className="input-field !w-auto !px-3 !py-1.5 !text-xs"
                    placeholder="Issuing Authority (e.g. Amazon Web Services)"
                    value={newCert.issuer}
                    onChange={(e) => setNewCert({ ...newCert, issuer: e.target.value })}
                  />
                  <input
                    type="text"
                    className="input-field !w-auto !px-3 !py-1.5 !text-xs"
                    placeholder="Year (e.g. 2024)"
                    value={newCert.year}
                    onChange={(e) => setNewCert({ ...newCert, year: e.target.value })}
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleAddCert}
                    className="btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Certification
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* STEP 7: Review and Completion */}
        {/* ================================================================= */}
        {currentStep === 7 && (
          <div className="space-y-6 animate-fade-in">
            <div>
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Final Step
              </span>
              <h2 className="text-xl font-bold text-[var(--text-primary)] mt-1">
                Review Profile & Complete Onboarding
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mt-0.5">
                Verify your submitted configuration before launching your personalized AI workspace.
              </p>
            </div>

            {/* Summary Review Grid */}
            <div className="border border-[var(--glass-border)] rounded-2xl overflow-hidden divide-y divide-[var(--glass-border)] glass-surface-strong">
              {/* Row 1: Track & Stage */}
              <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">1. Career Track</span>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-sm font-bold text-[var(--text-primary)]">
                      {formData.careerTrack === 'TECHNICAL' ? 'Technical Engineering Track' : 'Non-Technical Track'}
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[var(--glass-surface-strong)] border border-[var(--glass-border)] text-[var(--text-primary)]">
                      {formData.careerTrack}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCurrentStep(1)}
                  className="text-xs font-semibold text-[var(--text-primary)] hover:underline self-start sm:self-auto"
                >
                  Edit Track
                </button>
              </div>

              {/* Row 2: Experience */}
              <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">2. Experience Level</span>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-sm font-bold text-[var(--text-primary)]">
                      {PRESENTATION_TIERS[formData.experienceLevel]?.label || formData.experienceLevel}
                    </span>
                    <span className="text-xs text-[var(--text-secondary)]">
                      ({formData.yearsOfExperience !== '' ? `${formData.yearsOfExperience} yrs` : '0 yrs'} · {formData.currentStatus})
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCurrentStep(2)}
                  className="text-xs font-semibold text-[var(--text-primary)] hover:underline self-start sm:self-auto"
                >
                  Edit Experience
                </button>
              </div>

              {/* Row 3: Role & Family */}
              <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">3. Role & Specialization</span>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-sm font-bold text-[var(--text-primary)]">{formData.targetRole}</span>
                    <span className="text-xs text-[var(--text-secondary)]">· {formData.functionalDomain || formData.jobFamily}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCurrentStep(4)}
                  className="text-xs font-semibold text-[var(--text-primary)] hover:underline self-start sm:self-auto"
                >
                  Edit Role
                </button>
              </div>

              {/* Row 4: Skills & Work */}
              <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1.5 flex-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">4. Verified Competencies</span>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(formData.skills.length > 0 ? formData.skills : formData.skillsInput.split(',')).map((s, idx) => (
                      <span key={idx} className="text-xs font-medium px-2 py-0.5 rounded bg-[var(--glass-surface-strong)] text-[var(--text-secondary)] border border-[var(--glass-border)]">
                        {s.trim()}
                      </span>
                    ))}
                  </div>

                  {formData.projects.length > 0 && (
                    <p className="text-xs text-[var(--text-secondary)] pt-1">
                      Projects included: <strong>{formData.projects.length}</strong>
                    </p>
                  )}
                  {formData.workExperience.length > 0 && (
                    <p className="text-xs text-[var(--text-secondary)]">
                      Work positions logged: <strong>{formData.workExperience.length}</strong>
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setCurrentStep(5)}
                  className="text-xs font-semibold text-[var(--text-primary)] hover:underline self-start sm:self-auto shrink-0"
                >
                  Edit Profile
                </button>
              </div>

              {/* Row 5: Credentials & Resume */}
              <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">5. Education & Resume</span>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-sm font-bold text-[var(--text-primary)]">
                      {formData.education.degree} ({formData.education.institution})
                    </span>
                    {formData.resumeName && (
                      <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        Resume attached
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCurrentStep(6)}
                  className="text-xs font-semibold text-[var(--text-primary)] hover:underline self-start sm:self-auto"
                >
                  Edit Credentials
                </button>
              </div>
            </div>

            {/* Launch Call to Action Banner */}
            <div className="glass-card-strong border border-[var(--glass-border-strong)] rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">Ready to Launch Your Personalized Workspace?</h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Submitting sets your onboarding to completed and provisions tailored AI mock questions, ATS analytics, and skill gaps.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSubmitOnboarding}
                disabled={submitting}
                className="btn-primary w-full sm:w-auto px-6 py-3 rounded-xl font-bold text-xs shadow-md shrink-0 active:scale-95"
              >
                {submitting ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Complete Onboarding</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* 3. Wizard Footer Navigation */}
        <div className="pt-6 border-t border-[var(--glass-border)] flex items-center justify-between">
          {currentStep > 1 ? (
            <button
              type="button"
              onClick={handleBack}
              disabled={submitting}
              className="glass-button px-4 py-2 rounded-xl text-xs font-semibold"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          ) : (
            <div />
          )}

          {currentStep < 7 && (
            <button
              type="button"
              onClick={handleNext}
              className="btn-primary px-6 py-2.5 rounded-xl text-xs font-bold ml-auto"
            >
              <span>Continue</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
