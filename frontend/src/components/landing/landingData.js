/**
 * Structured data and configuration for the MaVi AI Interview landing page.
 * Keeps copy factual, grounded in real platform workflows, and free of
 * fabricated traction numbers, testimonials, or unverified claims.
 */

export const NAV_ITEMS = [
  { label: 'Product', targetId: 'product', href: '/#product' },
  { label: 'Features', targetId: 'features', href: '/#features' },
  { label: 'How It Works', targetId: 'how-it-works', href: '/#how-it-works' },
  { label: 'About', targetId: 'about', href: '/#about' },
];

export const CAPABILITIES = [
  {
    id: 'ai-mock-interviews',
    title: 'AI Mock Interviews',
    badge: 'Adaptive Engine',
    route: '/interview',
    description:
      'Structured technical, coding, system design, and domain interviews tailored to your role and career track with responsive follow-up questions.',
    highlights: [
      'Role-calibrated question difficulty across tiers',
      'Adaptive follow-ups based on answer depth',
      'Deterministic 0–10 evaluation rubric scoring',
    ],
  },
  {
    id: 'resume-intelligence',
    title: 'Resume Intelligence',
    badge: 'ATS & JD Match',
    route: '/resume',
    description:
      'Upload your resume to evaluate ATS compatibility, surface extracted skills, compare against job descriptions, and launch resume-grounded questions.',
    highlights: [
      'PDF & DOCX extraction with version history',
      'Job description alignment & keyword coverage',
      'Direct one-click custom interview generation',
    ],
  },
  {
    id: 'skill-gap-analysis',
    title: 'Skill Gap Analysis',
    badge: 'Readiness Matrix',
    route: '/dashboard',
    description:
      'Diagnose competency readiness across target roles by combining resume evidence and past interview performance into clear priority focus areas.',
    highlights: [
      'Met, Partially Met, and Critical Gap mapping',
      'Role requirement taxonomy benchmarks',
      'Guided next-step practice routing',
    ],
  },
  {
    id: 'hr-simulator',
    title: 'HR Interview Simulator',
    badge: 'STAR Framework',
    route: '/hr-coach',
    description:
      'Rehearse behavioral, situational, teamwork, and leadership scenarios with voice or text input and real-time coaching on narrative structure.',
    highlights: [
      'Situation, Task, Action, Result coaching',
      'Voice playback & transcript review workflow',
      'Leadership, conflict, and adaptability modes',
    ],
  },
  {
    id: 'live-expert-interviews',
    title: 'Live Expert Interviews',
    badge: '1-on-1 Sessions',
    route: '/candidate/interviewers',
    description:
      'Schedule real-time video sessions with verified industry interviewers who match your target track and review combined human and AI feedback.',
    highlights: [
      'Timezone-aware availability & conflict protection',
      'Secure WebRTC room with structured notes',
      'Dual synthesis combining AI and expert scores',
    ],
  },
  {
    id: 'performance-reports',
    title: 'Interview Performance Reports',
    badge: 'Evidence-Backed',
    route: '/reports',
    description:
      'Review transparent scorecards showing criterion weights, quoted answer excerpts, missed topics, and concrete drills to sharpen weak dimensions.',
    highlights: [
      'Quoted answer evidence validation badges',
      'Criterion-level strengths & growth areas',
      'Historical score progression across sessions',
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
          'Design a multi-region evaluation pipeline that guarantees idempotent report generation under network partitions and LLM provider timeouts.',
        rubricName: 'System Design & Architecture Rubric',
        followUpStrategy: 'Challenges CAP trade-offs, fencing tokens, and cost bounds',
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
          'How would you diagnose and restructure an onboarding funnel experiencing high mid-stage drop-off while protecting quarter-end revenue commitments?',
        rubricName: 'Executive Leadership Rubric',
        followUpStrategy: 'Evaluates second-order org effects and KPI governance',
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
    title: 'Select your career track',
    description:
      'Choose between Technical Engineering or Non-Technical Business & Operations tracks so MaVi loads domain-appropriate prompts and rubrics.',
  },
  {
    step: '02',
    title: 'Set your target role and experience',
    description:
      'Configure your target job role, experience tier from fresher to leadership, and optional resume context for relevant screening focus.',
  },
  {
    step: '03',
    title: 'Practice personalized interviews',
    description:
      'Run AI mock interviews, STAR HR simulations, or live 1-on-1 expert sessions with adaptive follow-up questions tailored to your answers.',
  },
  {
    step: '04',
    title: 'Review feedback and improve',
    description:
      'Inspect evidence-grounded evaluation scorecards, spot critical skill gaps, and focus your next practice cycle on high-leverage dimensions.',
  },
];

export const WHY_MAVI_PILLARS = [
  {
    id: 'personalized',
    title: 'Personalized preparation',
    description:
      'Every workspace configuration adapts automatically to your career track, experience tier, target role, and analyzed resume history.',
  },
  {
    id: 'structured-feedback',
    title: 'Structured feedback',
    description:
      'Answers are graded against transparent, fixed-weight criterion rubrics with quoted response excerpts instead of vague generic summaries.',
  },
  {
    id: 'role-specific',
    title: 'Role-specific interview practice',
    description:
      'Move beyond generic question banks with dedicated sessions for backend engineering, frontend systems, data roles, product, HR, sales, and operations.',
  },
  {
    id: 'progress-insights',
    title: 'Progress and performance insights',
    description:
      'Track score trajectories, surface missing competencies against target job descriptions, and see readiness evolve before real interviews.',
  },
];

export const FAQ_ITEMS = [
  {
    question: 'Who is MaVi AI Interview designed for?',
    answer:
      'MaVi AI Interview supports both freshers preparing for campus or entry-level placements and experienced professionals targeting mid-level, senior, or leadership interviews across technical and non-technical roles.',
  },
  {
    question: 'How do Technical and Non-Technical career tracks differ?',
    answer:
      'Selecting your track changes both question generation and evaluation rubrics. Technical interviews assess conceptual depth, algorithmic correctness, system design trade-offs, and practical edge cases. Non-technical sessions focus on STAR behavioral structure, situational judgment, stakeholder alignment, and functional case clarity.',
  },
  {
    question: 'What happens when I upload my resume?',
    answer:
      'MaVi extracts structured skills and experience from your PDF or DOCX resume, computes an ATS compatibility assessment, highlights missing keywords against a target job description, and lets you generate tailored interview questions directly from your resume.',
  },
  {
    question: 'How is answer scoring kept structured and reliable?',
    answer:
      'Evaluations use dimensioned rubrics with predefined criterion weights on a 0–10 scale rather than arbitrary single numbers. Where applicable, feedback cites excerpts from your submitted answer and highlights specific missed topics.',
  },
  {
    question: 'Can I practice with human interviewers as well as AI?',
    answer:
      'Yes. Beyond autonomous AI mock interviews and the HR Behavioral Simulator, you can browse verified expert interviewers by career track and skill specialization, book scheduled time slots, and meet in MaVi’s integrated live interview room.',
  },
  {
    question: 'Do I need to configure anything complex to begin?',
    answer:
      'No. Creating an account guides you through selecting your career track, target role, and experience level so your candidate workspace recommends the most relevant starting modules immediately.',
  },
];

export const LEGAL_AND_CONTACT_CONTENT = {
  contact: {
    title: 'Contact MaVi AI Interview',
    subtitle: 'Product support, institutional inquiries, and platform feedback',
    body: [
      'MaVi AI Interview is built to give candidates, freshers, and experienced professionals structured, transparent interview preparation.',
      'Once signed in, existing users can reach account and verification tools directly from Settings or the Candidate & Interviewer workspaces.',
      'For partnership, campus deployment, or technical support inquiries, connect through our repository or support channels listed alongside your deployment.',
    ],
  },
  privacy: {
    title: 'Privacy Policy Overview',
    subtitle: 'How candidate sessions, resumes, and evaluation records are handled',
    body: [
      'Uploaded resumes, interview responses, and performance reports remain scoped to your authenticated account and any explicit live sessions or recruiter workflows you choose to participate in.',
      'Evaluation logs and audit trails maintain strict access controls so sensitive documents and personal review notes remain protected by role-based permissions.',
      'Account credentials, password reset flows, and session tokens follow standard security controls across authenticated routes.',
    ],
  },
  terms: {
    title: 'Terms of Service Overview',
    subtitle: 'Intended use and evaluation guidance',
    body: [
      'MaVi AI Interview provides structured interview simulation, resume diagnostics, and rubric-based practice feedback to support career preparation.',
      'AI-generated assessments and scores are designed as educational preparation benchmarks and structured coaching signals rather than automated hiring guarantees.',
      'Users agree to submit authentic practice work and interact respectfully during scheduled live sessions with verified expert interviewers.',
    ],
  },
};
