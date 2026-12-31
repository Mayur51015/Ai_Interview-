/**
 * Structured data and configuration for the MaVi AI Interview landing page.
 * Grounded strictly in verified platform modules, routes, and workflows.
 */

export const NAV_ITEMS = [
  { label: 'Home', targetId: 'home', href: '/#home' },
  { label: 'Features', targetId: 'features', href: '/#features' },
  { label: 'How It Works', targetId: 'how-it-works', href: '/#how-it-works' },
  { label: 'About', targetId: 'about', href: '/#about' },
  { label: 'Contact', targetId: 'contact', href: '/#contact' },
];

export const PLATFORM_OVERVIEW_PILLARS = [
  {
    code: '01',
    title: 'Practice Workspace',
    description:
      'Run technical mock interviews and STAR-structured HR simulations configured for your career track.',
  },
  {
    code: '02',
    title: 'Resume Screening',
    description:
      'Upload PDF or DOCX resumes to review extracted competencies, ATS structure, and job description alignment.',
  },
  {
    code: '03',
    title: 'Skill Diagnostics',
    description:
      'Compare existing capabilities against target role expectations to identify met skills and priority gaps.',
  },
  {
    code: '04',
    title: 'Feedback & Reports',
    description:
      'Review rubric-scored evaluation reports, historical score trends, and live interviewer scorecards.',
  },
];

export const CAPABILITIES = [
  {
    number: '01',
    id: 'ai-mock-interviews',
    title: 'AI Mock Interviews',
    badge: 'Mock Practice',
    route: '/interview',
    description:
      'Practice interview scenarios and improve your ability to communicate technical knowledge and professional experience.',
    highlights: [
      'Supports technical coding, design, and non-technical domains',
      'Adaptive follow-ups tuned to role and experience tier',
      'Timed question-by-question practice workspace',
    ],
  },
  {
    number: '02',
    id: 'resume-intelligence',
    title: 'Resume Analysis',
    badge: 'ATS & JD Match',
    route: '/resume',
    description:
      'Evaluate your resume and identify opportunities to improve its structure, content and relevance to your career goals.',
    highlights: [
      'PDF and DOCX resume parsing with version tracking',
      'Job description keyword matching and missing-term checks',
      'Reviewed profile synchronization preserving personal fields',
    ],
  },
  {
    number: '03',
    id: 'skill-gap-analysis',
    title: 'Skill Gap Analysis',
    badge: 'Competency Matrix',
    route: '/dashboard',
    description:
      'Understand the difference between your current skills and the competencies expected for your target roles.',
    highlights: [
      'Classifies skills into met, partial, and critical gaps',
      'Combines resume evidence and interview evaluations',
      'Highlights focused topics for upcoming practice',
    ],
  },
  {
    number: '04',
    id: 'performance-reports',
    title: 'Interview Performance Reports',
    badge: 'Detailed Rubrics',
    route: '/reports',
    description:
      'Review your interview performance, identify improvement areas and understand where further preparation is required.',
    highlights: [
      'Structured criterion scores on a 0–10 evaluation scale',
      'Clear breakdown of strengths, gaps, and reference answers',
      'Combined view of AI evaluations and expert feedback',
    ],
  },
  {
    number: '05',
    id: 'career-practice',
    title: 'HR Simulator & Expert Sessions',
    badge: 'Behavioral & Live',
    route: '/candidate/interviewers',
    description:
      'Practice behavioral interviews using the STAR method or schedule free 1-on-1 video mock interviews with verified interviewers.',
    highlights: [
      'Interactive HR simulator for workplace and teamwork scenarios',
      'Directory of verified interviewers filtered by track and skill',
      'Built-in live interview room with structured scorecards',
    ],
  },
  {
    number: '06',
    id: 'progress-tracking',
    title: 'Progress Tracking',
    badge: 'Readiness Log',
    route: '/profile',
    description:
      'Monitor your preparation activities and review your progress over time across completed sessions and resume updates.',
    highlights: [
      'Tracks completed interview counts, streaks, and score trends',
      'Centralizes onboarding preferences, target role, and experience level',
      'Maintains accessible history of scorecards and resume versions',
    ],
  },
];

export const EXPERIENCE_LEVELS = [
  { id: 'FRESHER', label: 'Fresher (0–1 yr)' },
  { id: 'EXPERIENCED', label: 'Mid-Level (3–5 yrs)' },
  { id: 'SENIOR', label: 'Senior & Lead (5+ yrs)' },
];

export const CAREER_TRACK_CONFIGS = {
  TECHNICAL: {
    id: 'TECHNICAL',
    title: 'Technical Interview Preparation',
    subtitle: 'Software Engineering, Full Stack, Data, Cloud & Security',
    summary:
      'Questions and rubric criteria focus on algorithmic reasoning, architectural soundness, runtime trade-offs, security, and practical debugging clarity.',
    roles: [
      'Full Stack Developer',
      'Backend Systems Engineer',
      'Frontend React Engineer',
      'DevOps / Cloud Engineer',
      'Data & ML Engineer',
    ],
    modalities: [
      'Technical Fundamentals',
      'Data Structures & Algorithms',
      'System Architecture & Design',
      'Live Coding Concepts',
    ],
    tiers: {
      FRESHER: {
        difficultyLabel: 'Foundations & Applied Logic',
        focusLabel: 'Core Language Mechanics & Problem Solving',
        targetRoleExample: 'Software Development Engineer I',
        sampleQuestion:
          'How does asynchronous execution work in Node.js or browser runtimes, and why do microtasks run ahead of timer callbacks?',
        rubricName: 'Technical Competence Rubric',
        followUpStrategy: 'Clarifies conceptual gaps with scaffolded runtime examples',
        criteria: [
          { name: 'Technical Correctness', weight: '30%' },
          { name: 'Conceptual Understanding', weight: '25%' },
          { name: 'Practical Application', weight: '15%' },
          { name: 'Problem-Solving & Trade-offs', weight: '15%' },
          { name: 'Clarity of Explanation', weight: '15%' },
        ],
      },
      EXPERIENCED: {
        difficultyLabel: 'Production Patterns & Debugging',
        focusLabel: 'API Reliability, Data Consistency & Scaling',
        targetRoleExample: 'Full Stack / Backend Engineer',
        sampleQuestion:
          'When two backend workers process concurrent interview answer submissions, how would you prevent duplicate state transitions without blocking healthy traffic?',
        rubricName: 'System Design & Technical Rubric',
        followUpStrategy: 'Probes failure modes, lock leases, and index constraints',
        criteria: [
          { name: 'Technical Correctness', weight: '30%' },
          { name: 'Conceptual Understanding', weight: '25%' },
          { name: 'Practical Application', weight: '15%' },
          { name: 'Problem-Solving & Trade-offs', weight: '15%' },
          { name: 'Clarity of Explanation', weight: '15%' },
        ],
      },
      SENIOR: {
        difficultyLabel: 'Architecture Trade-offs & Ownership',
        focusLabel: 'Distributed Systems, Latency & Resiliency',
        targetRoleExample: 'Senior / Staff Backend Architect',
        sampleQuestion:
          'Design a multi-region evaluation pipeline that guarantees idempotent report generation under network partitions and provider timeouts.',
        rubricName: 'System Design & Architecture Rubric',
        followUpStrategy: 'Challenges consistency trade-offs, fencing tokens, and cost bounds',
        criteria: [
          { name: 'Architecture & Component Design', weight: '30%' },
          { name: 'Scalability & Performance', weight: '25%' },
          { name: 'Reliability & Fault Tolerance', weight: '15%' },
          { name: 'Trade-offs & Cost Justification', weight: '15%' },
          { name: 'Structured Technical Communication', weight: '15%' },
        ],
      },
    },
  },
  NON_TECHNICAL: {
    id: 'NON_TECHNICAL',
    title: 'Non-Technical Interview Preparation',
    subtitle: 'Product, Sales, HR, Finance, Operations & Business Analysis',
    summary:
      'Questions and rubric criteria focus on structured STAR storytelling, stakeholder alignment, commercial judgment, operational rigor, and executive clarity.',
    roles: [
      'Product Manager',
      'Business Analyst',
      'Account Executive / Sales',
      'HR & Talent Partner',
      'Operations & Project Lead',
    ],
    modalities: [
      'Behavioral (STAR Framework)',
      'Situational Judgment',
      'Business Case & Strategy',
      'Stakeholder & HR Alignment',
    ],
    tiers: {
      FRESHER: {
        difficultyLabel: 'Structured Communication & Ownership',
        focusLabel: 'STAR Narrative Clarity & Collaboration',
        targetRoleExample: 'Associate Business Analyst / Management Trainee',
        sampleQuestion:
          'Describe a project where priorities shifted close to a deadline. What actions did you personally take to align teammates and deliver an outcome?',
        rubricName: 'Behavioral STAR Rubric',
        followUpStrategy: 'Prompts for clearer personal ownership vs. group actions',
        criteria: [
          { name: 'Situation & Task Context', weight: '20%' },
          { name: 'Action Ownership & Rigor', weight: '30%' },
          { name: 'Measurable Result & Impact', weight: '25%' },
          { name: 'Reflection & Communication Clarity', weight: '25%' },
        ],
      },
      EXPERIENCED: {
        difficultyLabel: 'Functional Execution & Stakeholder Alignment',
        focusLabel: 'Prioritization, Negotiation & Cross-Team Delivery',
        targetRoleExample: 'Product Manager / Operations Lead',
        sampleQuestion:
          'Walk through a scenario where sales and engineering disagreed on roadmap scope. How did you evaluate trade-offs and drive consensus?',
        rubricName: 'Situational & Functional Rubric',
        followUpStrategy: 'Probes quantitative decision criteria and risk mitigation',
        criteria: [
          { name: 'Problem Framing & Trade-offs', weight: '25%' },
          { name: 'Execution & Action Ownership', weight: '30%' },
          { name: 'Commercial / User Impact', weight: '25%' },
          { name: 'Executive Communication Clarity', weight: '20%' },
        ],
      },
      SENIOR: {
        difficultyLabel: 'Executive Strategy & Organizational Governance',
        focusLabel: 'Cross-Org Leadership, Risk & Portfolio Metrics',
        targetRoleExample: 'Director of Operations / Senior Product Lead',
        sampleQuestion:
          'How would you diagnose and restructure an onboarding funnel experiencing high mid-stage drop-off while protecting quarterly commitments?',
        rubricName: 'Executive Leadership Rubric',
        followUpStrategy: 'Evaluates second-order organizational effects and KPI governance',
        criteria: [
          { name: 'Strategic Diagnosis & Vision', weight: '25%' },
          { name: 'Cross-Functional Leadership', weight: '30%' },
          { name: 'Measurable Business Outcomes', weight: '25%' },
          { name: 'Board-Level Synthesis & Clarity', weight: '20%' },
        ],
      },
    },
  },
};

export const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Create your profile',
    description:
      'Set up your profile and provide relevant academic and professional information.',
  },
  {
    step: '02',
    title: 'Analyse your resume',
    description:
      'Upload your resume to understand your existing skills and identify improvement opportunities.',
  },
  {
    step: '03',
    title: 'Practice interviews',
    description:
      'Participate in mock interviews and practise answering role-relevant questions.',
  },
  {
    step: '04',
    title: 'Review your performance',
    description:
      'Understand your results and use the feedback to improve your interview readiness.',
  },
];

export const WHY_MAVI_PILLARS = [
  {
    id: 'structured-prep',
    title: 'Structured interview preparation',
    description:
      'Follow an organized sequence from role setup and resume diagnostics to timed practice and report review.',
  },
  {
    id: 'resume-evaluation',
    title: 'AI-assisted resume evaluation',
    description:
      'Review ATS compatibility signals, extracted skill lists, and alignment gaps against target job descriptions.',
  },
  {
    id: 'personalized-insights',
    title: 'Personalized improvement insights',
    description:
      'Surface specific technical or communication topics where your answers or resume need stronger detail.',
  },
  {
    id: 'practical-experience',
    title: 'Practical interview experience',
    description:
      'Practise in focused mock rooms supporting technical interviews, HR STAR rounds, and live sessions.',
  },
  {
    id: 'performance-feedback',
    title: 'Performance-based feedback',
    description:
      'See weighted rubric scores across correctness, clarity, depth, and problem-solving rather than generic comments.',
  },
  {
    id: 'centralized-workspace',
    title: 'Centralized preparation workspace',
    description:
      'Keep your profile, uploaded resumes, skill gaps, interview history, and reports organized in one portal.',
  },
];

export const FAQ_ITEMS = [
  {
    question: 'What is Mavi-AI?',
    answer:
      'Mavi-AI Interview is an educational interview preparation platform combining AI-assisted mock interviews, HR behavioral practice, resume analysis, skill-gap diagnostics, live expert sessions, and structured evaluation reports in one portal.',
  },
  {
    question: 'Who can use Mavi-AI?',
    answer:
      'Students, fresh graduates preparing for campus or entry-level placements, and working professionals targeting technical or non-technical roles can register as candidates. Experienced industry practitioners can also apply as verified interviewers.',
  },
  {
    question: 'How does the AI mock interview work?',
    answer:
      'After selecting your career track, target role, difficulty level, and category, Mavi-AI generates role-relevant questions one at a time, lets you submit text or voice-transcribed answers, evaluates each response, and provides reference guidance.',
  },
  {
    question: 'Can I analyse my resume?',
    answer:
      'Yes. You can upload a PDF or DOCX resume to receive an ATS structure assessment, extract skills and work history, compare keywords against a pasted job description, and review proposed updates to sync into your profile.',
  },
  {
    question: 'How does interview feedback work?',
    answer:
      'Completed interviews generate rubric-based reports scoring dimensions on a 0–10 scale alongside strengths, improvement areas, missed concepts, and benchmark reference answers. Live expert sessions also provide mentor rubric evaluations.',
  },
  {
    question: 'Can I track my preparation progress?',
    answer:
      'Yes. Your student dashboard and evaluation reports archive track completed sessions, average scores, practice streaks, resume version history, and evolving skill-gap readiness across interviews.',
  },
  {
    question: 'How can I access my account?',
    answer:
      'Use the Login or Get Started links in the header to sign in with email and password or Google authentication, manage profile details, or update preferences inside Settings once authenticated.',
  },
];

export const LEGAL_AND_CONTACT_CONTENT = {
  contact: {
    title: 'Contact & Support',
    subtitle: 'Platform guidance, feedback, and repository resources',
    body: [
      'Signed-in users can manage account details, preferences, and data controls directly inside Account Settings or their workspace navigation.',
      'Recruiters and industry practitioners applying to conduct live mock sessions can submit and track verification status from the Recruiter Verification workflow.',
      'For source code reference or deployment-specific inquiries, use the linked project repository.',
    ],
  },
  privacy: {
    title: 'Privacy Policy Overview',
    subtitle: 'How candidate sessions, resumes, and evaluation records are handled',
    body: [
      'Uploaded resumes, interview responses, and performance reports remain scoped to your authenticated account and any explicit live sessions you participate in.',
      'Personal contact fields such as name, email, phone number, and location remain strictly controlled through account settings and are never overwritten automatically during resume synchronization.',
      'Role-based access controls restrict administrative and interviewer workspaces to authorized sessions only.',
    ],
  },
  terms: {
    title: 'Terms & Conditions Overview',
    subtitle: 'Intended platform scope and responsible usage',
    body: [
      'Mavi-AI provides structured interview practice, resume evaluation, and educational feedback tools to assist career preparation.',
      'Automated evaluation scores and skill-gap diagnostics are educational practice indicators and do not constitute hiring decisions or formal certifications.',
      'Participants agree to engage constructively during live mock sessions and submit authentic responses and documents.',
    ],
  },
};
