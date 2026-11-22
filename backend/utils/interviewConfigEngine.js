/**
 * interviewConfigEngine.js — Role-Aware Interview Configuration Engine
 *
 * Central authoritative engine for:
 * - Technical & Non-Technical Interview Types
 * - Question Formats & Assessment Modalities
 * - Structured Competency Architecture
 * - Experience-Level Calibration (Fresher to Leadership)
 * - Role & Job-Family Recommendation Matrix
 * - Server-Side Configuration Validation & Guardrails
 */

const { TRACKS, EXPERIENCE_LEVELS, JOB_FAMILIES, ROLES, ROLE_MAP } = require('./taxonomy');
const { INTERVIEW_CATEGORIES } = require('./constants');
const ApiError = require('./apiError');

/**
 * Question Formats supported by MaVi AI Interview
 */
const QUESTION_FORMATS = Object.freeze({
  AUDIO_VIDEO_TEXT: {
    id: 'AUDIO_VIDEO_TEXT',
    label: 'Audio, Video & Text Response',
    description: 'Dynamic conversational assessment with voice, video, or rich text responses evaluated in real-time.',
  },
  SCENARIO_BASED: {
    id: 'SCENARIO_BASED',
    label: 'Scenario-Based Situational Assessment',
    description: 'Context-rich workplace scenarios demanding problem decomposition, prioritization, and judgment.',
  },
  CODE_EXPLAIN: {
    id: 'CODE_EXPLAIN',
    label: 'Code Analysis & Logic Explanation',
    description: 'Conceptual code walkthroughs, algorithmic reasoning, and architectural pattern defenses.',
  },
  CASE_ANALYSIS: {
    id: 'CASE_ANALYSIS',
    label: 'Business Case & Tradeoff Analysis',
    description: 'Quantitative and qualitative business cases evaluating ROI, unit economics, and operational tradeoffs.',
  },
  BEHAVIORAL_STAR: {
    id: 'BEHAVIORAL_STAR',
    label: 'Behavioral STAR Framework',
    description: 'Structured behavioral questions assessing Situation, Task, Action, and measurable Result.',
  },
});

/**
 * Interview Types Catalog (12 Technical + 14 Non-Technical)
 */
const INTERVIEW_TYPES = Object.freeze({
  // ─────────────────────────────────────────────────────────────────────────────
  // TECHNICAL INTERVIEW TYPES
  // ─────────────────────────────────────────────────────────────────────────────
  technical_fundamentals: {
    id: 'technical_fundamentals',
    label: 'Technical Fundamentals',
    track: TRACKS.TECHNICAL,
    description: 'Core computer science principles, programming syntax mechanics, memory models, and OOP/functional concepts.',
    defaultQuestionFormat: QUESTION_FORMATS.AUDIO_VIDEO_TEXT.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Technical Fundamentals',
    competencies: [
      'Core Syntax & Language Mechanics',
      'Memory Management & Garbage Collection',
      'Time & Space Complexity (Big-O)',
      'Object-Oriented & Functional Paradigms',
      'Error Handling & Edge Cases',
    ],
  },
  dsa: {
    id: 'dsa',
    label: 'Data Structures & Algorithms',
    track: TRACKS.TECHNICAL,
    description: 'Algorithmic problem solving, linear and non-linear data structures, recursion, dynamic programming, and optimization.',
    defaultQuestionFormat: QUESTION_FORMATS.CODE_EXPLAIN.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Data Structures & Algorithms',
    competencies: [
      'Algorithm Optimization & Complexity Analysis',
      'Data Structure Selection & Tradeoffs',
      'Recursion & Dynamic Programming',
      'Graph & Tree Traversal',
      'Boundary Conditions & Edge Cases',
    ],
  },
  frontend_development: {
    id: 'frontend_development',
    label: 'Frontend Development',
    track: TRACKS.TECHNICAL,
    description: 'User interface architecture, state management, client performance, CSS layouts, and modern web frameworks.',
    defaultQuestionFormat: QUESTION_FORMATS.AUDIO_VIDEO_TEXT.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Frontend Development',
    competencies: [
      'Component Architecture & Reusability',
      'State Management & Data Flow',
      'Browser Rendering & Web Vitals',
      'CSS Layout & Responsive Design',
      'Accessibility (a11y) & Security',
    ],
  },
  backend_development: {
    id: 'backend_development',
    label: 'Backend Development',
    track: TRACKS.TECHNICAL,
    description: 'Server architecture, REST/gRPC API design, microservices, transactional persistence, and concurrency handling.',
    defaultQuestionFormat: QUESTION_FORMATS.AUDIO_VIDEO_TEXT.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Backend Development',
    competencies: [
      'REST/gRPC API Design & Versioning',
      'Database Query Optimization & Caching',
      'Authentication, Authorization & Security',
      'Concurrency, Asynchrony & Event Loops',
      'Resilience, Circuit Breakers & Observability',
    ],
  },
  fullstack_development: {
    id: 'fullstack_development',
    label: 'Full Stack Development',
    track: TRACKS.TECHNICAL,
    description: 'End-to-end web architectures integrating frontend interfaces, backend APIs, data persistence, and security.',
    defaultQuestionFormat: QUESTION_FORMATS.AUDIO_VIDEO_TEXT.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Full Stack Development',
    competencies: [
      'End-to-End System Integration',
      'Client-Server State Synchronization',
      'Secure API & Session Management',
      'Database Schema & Query Efficiency',
      'Production Deployment & Monorepo Best Practices',
    ],
  },
  database_sql: {
    id: 'database_sql',
    label: 'Database & SQL',
    track: TRACKS.TECHNICAL,
    description: 'Relational & NoSQL database design, indexing strategies, ACID guarantees, query optimization, and migrations.',
    defaultQuestionFormat: QUESTION_FORMATS.AUDIO_VIDEO_TEXT.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Database & SQL',
    competencies: [
      'Relational Schema Normalization (3NF)',
      'Indexing Strategies (B-Tree, Hash, GiST)',
      'ACID Transactions & Isolation Levels',
      'Complex Joins, Aggregations & Window Functions',
      'Query Optimization & EXPLAIN Plan Analysis',
    ],
  },
  system_design: {
    id: 'system_design',
    label: 'System Design & Architecture',
    track: TRACKS.TECHNICAL,
    description: 'High-availability distributed architectures, microservices, horizontal scaling, data partitioning, and fault tolerance.',
    defaultQuestionFormat: QUESTION_FORMATS.CASE_ANALYSIS.id,
    // CRITICAL: Only available for Experienced, Senior, and Leadership. NEVER for Freshers or Entry-Level.
    allowedExperienceLevels: ['EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL'],
    geminiCategory: 'System Design',
    competencies: [
      'High Availability & Fault Tolerance',
      'Horizontal Scaling & Load Balancing',
      'Data Partitioning & Sharding',
      'Caching Strategies & Cache Invalidation',
      'Microservices vs Monolith Tradeoffs',
    ],
  },
  cloud_devops: {
    id: 'cloud_devops',
    label: 'Cloud & DevOps',
    track: TRACKS.TECHNICAL,
    description: 'Cloud infrastructure (AWS/GCP/Azure), container orchestration, CI/CD automation, IaC, and SRE observability.',
    defaultQuestionFormat: QUESTION_FORMATS.AUDIO_VIDEO_TEXT.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Cloud & DevOps',
    competencies: [
      'Containerization & Orchestration (Docker/K8s)',
      'CI/CD Pipeline Automation',
      'Infrastructure as Code (Terraform)',
      'Cloud Security & IAM Governance',
      'Observability, SRE & Incident Triage',
    ],
  },
  cybersecurity: {
    id: 'cybersecurity',
    label: 'Cybersecurity & Application Security',
    track: TRACKS.TECHNICAL,
    description: 'Application security, threat modeling, vulnerability remediation, cryptography, identity, and incident response.',
    defaultQuestionFormat: QUESTION_FORMATS.SCENARIO_BASED.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Cybersecurity',
    competencies: [
      'OWASP Top 10 Vulnerabilities & Mitigation',
      'Threat Modeling & Risk Assessment',
      'Cryptographic Protocols & Key Management',
      'Identity, Zero Trust & Access Controls',
      'Incident Response & Digital Forensics',
    ],
  },
  data_analytics: {
    id: 'data_analytics',
    label: 'Data Analytics & Pipelines',
    track: TRACKS.TECHNICAL,
    description: 'Analytical querying, business intelligence dashboards, ETL/ELT pipelines, data modeling, and statistical validation.',
    defaultQuestionFormat: QUESTION_FORMATS.AUDIO_VIDEO_TEXT.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Data Analytics',
    competencies: [
      'Analytical SQL & Window Functions',
      'ETL/ELT Pipeline Architecture',
      'KPI Definition & Metric Trees',
      'Data Visualization & Executive Dashboards',
      'Statistical Significance & Hypothesis Testing',
    ],
  },
  ai_machine_learning: {
    id: 'ai_machine_learning',
    label: 'AI & Machine Learning',
    track: TRACKS.TECHNICAL,
    description: 'Predictive modeling, deep learning architectures, LLMs, prompt engineering, evaluation metrics, and MLOps deployment.',
    defaultQuestionFormat: QUESTION_FORMATS.AUDIO_VIDEO_TEXT.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Machine Learning',
    competencies: [
      'Model Selection & Architecture Design',
      'Feature Engineering & Data Preprocessing',
      'Training, Regularization & Hyperparameter Tuning',
      'Evaluation Metrics (ROC-AUC, F1, MAE)',
      'MLOps, Model Serving & Drift Monitoring',
    ],
  },
  technical_behavioral: {
    id: 'technical_behavioral',
    label: 'Technical Behavioral Interview',
    track: TRACKS.TECHNICAL,
    description: 'Engineering culture, code review conflict resolution, technical debt tradeoffs, stakeholder communication, and blameless retrospectives.',
    defaultQuestionFormat: QUESTION_FORMATS.BEHAVIORAL_STAR.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Technical Behavioral',
    competencies: [
      'Engineering Collaboration & Code Reviews',
      'Technical Debt vs Feature Velocity Tradeoffs',
      'Cross-Functional Stakeholder Communication',
      'Root Cause Analysis & Blameless Postmortems',
      'Mentorship & Engineering Culture',
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────────
  // NON-TECHNICAL INTERVIEW TYPES
  // ─────────────────────────────────────────────────────────────────────────────
  behavioral_star: {
    id: 'behavioral_star',
    label: 'Behavioral Interview (STAR Method)',
    track: TRACKS.NON_TECHNICAL,
    description: 'Structured assessment using Situation, Task, Action, and Result across teamwork, adaptability, and high-pressure delivery.',
    defaultQuestionFormat: QUESTION_FORMATS.BEHAVIORAL_STAR.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Behavioral (STAR Method)',
    competencies: [
      'Situation Definition & Context Setting',
      'Task Responsibility & Ownership',
      'Action Execution & Overcoming Obstacles',
      'Measurable Results & Business Impact',
      'Self-Awareness & Continuous Learning',
    ],
  },
  situational_judgment: {
    id: 'situational_judgment',
    label: 'Situational & Scenario Judgment',
    track: TRACKS.NON_TECHNICAL,
    description: 'Hypothetical workplace scenarios testing prioritization under ambiguity, crisis response, diplomatic tact, and ethics.',
    defaultQuestionFormat: QUESTION_FORMATS.SCENARIO_BASED.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Situational Interview',
    competencies: [
      'Ambiguity Resolution & Critical Thinking',
      'Conflict De-escalation & Diplomatic Tact',
      'Ethical Decision Making & Integrity',
      'Resource Prioritization Under Pressure',
      'Stakeholder Expectation Management',
    ],
  },
  sales_pitch_negotiation: {
    id: 'sales_pitch_negotiation',
    label: 'Sales Pitch & Commercial Negotiation',
    track: TRACKS.NON_TECHNICAL,
    description: 'Commercial discovery questioning, value proposition articulation, objection reframing, contract pricing, and deal closing.',
    defaultQuestionFormat: QUESTION_FORMATS.SCENARIO_BASED.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Sales Pitch & Negotiation',
    competencies: [
      'Prospect Discovery & Pain Point Extraction',
      'Compelling Value Proposition Framing',
      'Active Listening & Objection Reframing',
      'Commercial Terms & Pricing Negotiation',
      'Deal Closing & Pipeline Velocity',
    ],
  },
  business_development: {
    id: 'business_development',
    label: 'Business Development & Partnerships',
    track: TRACKS.NON_TECHNICAL,
    description: 'Market sizing, channel partnerships, strategic deal structuring, executive prospecting, and enterprise relationship management.',
    defaultQuestionFormat: QUESTION_FORMATS.CASE_ANALYSIS.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Business Development',
    competencies: [
      'Total Addressable Market (TAM) Analysis',
      'Strategic Partner Sourcing & Outreach',
      'Joint Value Proposition Design',
      'Contract Deal Structuring & Term Sheets',
      'Long-Term Relationship Governance',
    ],
  },
  hr_recruitment: {
    id: 'hr_recruitment',
    label: 'Human Resources & Talent Acquisition',
    track: TRACKS.NON_TECHNICAL,
    description: 'Candidate sourcing strategy, competency-based interviewing, compensation structuring, candidate experience, and hiring velocity.',
    defaultQuestionFormat: QUESTION_FORMATS.SCENARIO_BASED.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Human Resources & Recruitment',
    competencies: [
      'Multi-Channel Candidate Sourcing Strategy',
      'Structured Competency-Based Interviewing',
      'Compensation Benchmarking & Equity Offers',
      'Candidate Experience & Employer Brand',
      'ATS Workflow & Pipeline Velocity',
    ],
  },
  employee_relations: {
    id: 'employee_relations',
    label: 'Employee Relations & Conflict Resolution',
    track: TRACKS.NON_TECHNICAL,
    description: 'Workplace dispute mediation, performance improvement plans (PIPs), statutory compliance, labor ethics, and retention strategies.',
    defaultQuestionFormat: QUESTION_FORMATS.SCENARIO_BASED.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Employee Relations',
    competencies: [
      'Workplace Dispute Investigation & Neutrality',
      'Performance Improvement Plan (PIP) Design',
      'Labor Law & Regulatory Compliance',
      'Constructive Feedback & Difficult Conversations',
      'Retention Risk Identification & Mitigation',
    ],
  },
  financial_analysis: {
    id: 'financial_analysis',
    label: 'Financial Analysis & Valuation Modeling',
    track: TRACKS.NON_TECHNICAL,
    description: 'DCF valuation, three-statement modeling, operating budget variance, CapEx ROI analysis, and scenario sensitivity forecasts.',
    defaultQuestionFormat: QUESTION_FORMATS.CASE_ANALYSIS.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Financial Analysis',
    competencies: [
      'Discounted Cash Flow (DCF) Valuation',
      'Three-Statement Financial Modeling',
      'Operating Variance & Budget Reconciliation',
      'CapEx vs OpEx Allocation & ROI Analysis',
      'Scenario Analysis & Sensitivity Modeling',
    ],
  },
  accounting_principles: {
    id: 'accounting_principles',
    label: 'Accounting & Corporate Finance Principles',
    track: TRACKS.NON_TECHNICAL,
    description: 'GAAP compliance, general ledger reconciliation, revenue recognition (ASC 606), balance sheet audits, and internal controls.',
    defaultQuestionFormat: QUESTION_FORMATS.AUDIO_VIDEO_TEXT.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Accounting & Finance',
    competencies: [
      'Generally Accepted Accounting Principles (GAAP)',
      'General Ledger & Month-End Close Verification',
      'Revenue Recognition (ASC 606)',
      'Internal Controls & Audit Readiness (SOX)',
      'Tax Compliance & Statutory Reporting',
    ],
  },
  marketing_strategy: {
    id: 'marketing_strategy',
    label: 'Marketing Strategy & Campaign Planning',
    track: TRACKS.NON_TECHNICAL,
    description: 'Go-to-market execution, multichannel acquisition, CAC vs LTV optimization, brand positioning, and conversion rate optimization (CRO).',
    defaultQuestionFormat: QUESTION_FORMATS.CASE_ANALYSIS.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Marketing Strategy',
    competencies: [
      'Target Audience Segmentation & ICP Definition',
      'Omnichannel Go-to-Market (GTM) Strategy',
      'Customer Acquisition Cost (CAC) vs LTV',
      'Conversion Rate Optimization (CRO) & Funnels',
      'Brand Positioning & Content Differentiation',
    ],
  },
  business_analysis: {
    id: 'business_analysis',
    label: 'Business Analysis & Requirements Gathering',
    track: TRACKS.NON_TECHNICAL,
    description: 'Requirements elicitation, BRD/FRD authoring, business process modeling (BPMN), user story breakdown, and gap analysis.',
    defaultQuestionFormat: QUESTION_FORMATS.CASE_ANALYSIS.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Business Analysis',
    competencies: [
      'Stakeholder Requirements Elicitation',
      'Business Requirements Document (BRD) Formulation',
      'Business Process Modeling (BPMN / Swimlanes)',
      'User Story Splitting & Acceptance Criteria',
      'Gap Analysis & Feasibility Evaluation',
    ],
  },
  project_management: {
    id: 'project_management',
    label: 'Project Management & Agile Delivery',
    track: TRACKS.NON_TECHNICAL,
    description: 'Agile/Scrum delivery, critical path scheduling, risk registers (RAID), scope creep management, and resource leveling.',
    defaultQuestionFormat: QUESTION_FORMATS.SCENARIO_BASED.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Project Management',
    competencies: [
      'Agile / Scrum & Kanban Delivery Frameworks',
      'Critical Path & Milestone Scheduling',
      'Comprehensive Risk & Issue Management (RAID)',
      'Scope Creep Prevention & Change Orders',
      'Resource Leveling & Budget Burn Tracking',
    ],
  },
  operations_management: {
    id: 'operations_management',
    label: 'Operations & Process Optimization',
    track: TRACKS.NON_TECHNICAL,
    description: 'Process bottleneck elimination, Lean Six Sigma, vendor SLA enforcement, supply chain logistics, and cross-functional workflow efficiency.',
    defaultQuestionFormat: QUESTION_FORMATS.CASE_ANALYSIS.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Operations Management',
    competencies: [
      'Process Bottleneck Identification & Lean Six Sigma',
      'Standard Operating Procedure (SOP) Standardization',
      'Vendor Management & Service Level Agreements (SLAs)',
      'Capacity Planning & Resource Utilization',
      'Cross-Functional Workflow Automation',
    ],
  },
  customer_success: {
    id: 'customer_success',
    label: 'Customer Success & Account Management',
    track: TRACKS.NON_TECHNICAL,
    description: 'Client onboarding time-to-value (TTV), proactive account health telemetry, churn mitigation, renewal contract negotiations, and upsell.',
    defaultQuestionFormat: QUESTION_FORMATS.SCENARIO_BASED.id,
    allowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: [],
    geminiCategory: 'Customer Success',
    competencies: [
      'Customer Onboarding & Time-to-Value (TTV)',
      'Proactive Account Health Monitoring & Telemetry',
      'Renewal Risk Identification & Churn Mitigation',
      'Upsell & Cross-Sell Account Expansion',
      'Customer Advisory Board & Voice of Customer (VoC)',
    ],
  },
  leadership_executive: {
    id: 'leadership_executive',
    label: 'Leadership & Executive Decision-Making',
    track: TRACKS.NON_TECHNICAL,
    description: 'Strategic organizational alignment, P&L stewardship, executive stakeholder governance, corporate change management, and culture building.',
    defaultQuestionFormat: QUESTION_FORMATS.CASE_ANALYSIS.id,
    // CRITICAL: Only available for Senior and Leadership. NEVER for Freshers or Entry-Level.
    allowedExperienceLevels: ['SENIOR', 'LEADERSHIP'],
    disallowedExperienceLevels: ['FRESHER', 'ENTRY_LEVEL'],
    geminiCategory: 'Executive Leadership',
    competencies: [
      'Long-Term Vision & Strategic Alignment',
      'P&L Ownership & Financial Stewardship',
      'Organizational Design & Talent Succession',
      'Change Management & Corporate Culture',
      'Boardroom & Executive Stakeholder Influence',
    ],
  },
});

/**
 * Experience Level Calibration Table
 * Dictates difficulties, durations, question counts, and default settings.
 */
const EXPERIENCE_CALIBRATION = Object.freeze({
  FRESHER: {
    id: 'FRESHER',
    label: 'Fresher / College Graduate',
    allowedDifficulties: ['beginner', 'intermediate'],
    defaultDifficulty: 'beginner',
    allowedDurations: [15, 30],
    defaultDuration: 15,
    allowedQuestionCounts: [3, 5],
    defaultQuestionCount: 5,
    maxFollowUps: 2,
    disallowedTypes: ['system_design', 'leadership_executive'],
    rationale: 'Focuses on foundational fundamentals, conceptual comprehension, and structured problem solving.',
  },
  ENTRY_LEVEL: {
    id: 'ENTRY_LEVEL',
    label: 'Entry-Level Professional (1-2 yrs)',
    allowedDifficulties: ['beginner', 'intermediate'],
    defaultDifficulty: 'intermediate',
    allowedDurations: [15, 30, 45],
    defaultDuration: 30,
    allowedQuestionCounts: [3, 5, 8],
    defaultQuestionCount: 5,
    maxFollowUps: 3,
    disallowedTypes: ['system_design', 'leadership_executive'],
    rationale: 'Emphasizes practical execution, real-world bug troubleshooting, and cross-functional team delivery.',
  },
  EXPERIENCED: {
    id: 'EXPERIENCED',
    label: 'Mid-Level Professional (3-4 yrs)',
    allowedDifficulties: ['intermediate', 'advanced'],
    defaultDifficulty: 'intermediate',
    allowedDurations: [30, 45, 60],
    defaultDuration: 45,
    allowedQuestionCounts: [5, 8, 10],
    defaultQuestionCount: 8,
    maxFollowUps: 4,
    disallowedTypes: ['leadership_executive'],
    rationale: 'Tests architectural tradeoffs, edge-case resilience, performance optimization, and autonomous delivery.',
  },
  SENIOR: {
    id: 'SENIOR',
    label: 'Senior Professional (5-7 yrs)',
    allowedDifficulties: ['intermediate', 'advanced'],
    defaultDifficulty: 'advanced',
    allowedDurations: [45, 60],
    defaultDuration: 45,
    allowedQuestionCounts: [5, 8, 10],
    defaultQuestionCount: 8,
    maxFollowUps: 4,
    disallowedTypes: [],
    rationale: 'Deep dive into distributed system scalability, architectural governance, mentorship, and operational resilience.',
  },
  LEADERSHIP: {
    id: 'LEADERSHIP',
    label: 'Lead / Principal / Executive (8+ yrs)',
    allowedDifficulties: ['intermediate', 'advanced'],
    defaultDifficulty: 'advanced',
    allowedDurations: [45, 60],
    defaultDuration: 60,
    allowedQuestionCounts: [5, 8, 10],
    defaultQuestionCount: 8,
    maxFollowUps: 5,
    disallowedTypes: [],
    rationale: 'Executive evaluation spanning enterprise architecture, P&L stewardship, organizational vision, and strategic risk.',
  },
  UNSPECIFIED: {
    id: 'UNSPECIFIED',
    label: 'Unspecified Experience Tier',
    allowedDifficulties: ['beginner', 'intermediate', 'advanced'],
    defaultDifficulty: 'intermediate',
    allowedDurations: [15, 30, 45, 60],
    defaultDuration: 30,
    allowedQuestionCounts: [3, 5, 8],
    defaultQuestionCount: 5,
    maxFollowUps: 3,
    disallowedTypes: [],
    rationale: 'General baseline interview calibration pending complete profile onboarding.',
  },
});

/**
 * Role-to-Interview-Type Recommendation Mapping for all 26 Canonical Roles
 */
const CANONICAL_ROLE_INTERVIEW_MAP = Object.freeze({
  // ── Technical Roles ────────────────────────────────────────────────────────
  role_swe_fullstack: {
    primaryType: 'fullstack_development',
    recommendedTypes: ['fullstack_development', 'frontend_development', 'backend_development', 'database_sql', 'technical_behavioral'],
    seniorTypes: ['system_design', 'cloud_devops'],
  },
  role_swe_general: {
    primaryType: 'dsa',
    recommendedTypes: ['dsa', 'technical_fundamentals', 'backend_development', 'database_sql', 'technical_behavioral'],
    seniorTypes: ['system_design'],
  },
  role_fe_developer: {
    primaryType: 'frontend_development',
    recommendedTypes: ['frontend_development', 'technical_fundamentals', 'fullstack_development', 'technical_behavioral'],
    seniorTypes: ['system_design'],
  },
  role_be_developer: {
    primaryType: 'backend_development',
    recommendedTypes: ['backend_development', 'database_sql', 'technical_fundamentals', 'technical_behavioral'],
    seniorTypes: ['system_design', 'cloud_devops'],
  },
  role_data_analyst: {
    primaryType: 'data_analytics',
    recommendedTypes: ['data_analytics', 'database_sql', 'technical_fundamentals', 'technical_behavioral'],
    seniorTypes: ['system_design'],
  },
  role_data_engineer: {
    primaryType: 'data_analytics',
    recommendedTypes: ['data_analytics', 'backend_development', 'database_sql', 'cloud_devops', 'technical_behavioral'],
    seniorTypes: ['system_design'],
  },
  role_ai_ml_engineer: {
    primaryType: 'ai_machine_learning',
    recommendedTypes: ['ai_machine_learning', 'technical_fundamentals', 'data_analytics', 'backend_development', 'technical_behavioral'],
    seniorTypes: ['system_design'],
  },
  role_devops_engineer: {
    primaryType: 'cloud_devops',
    recommendedTypes: ['cloud_devops', 'cybersecurity', 'backend_development', 'technical_behavioral'],
    seniorTypes: ['system_design'],
  },
  role_cybersecurity_analyst: {
    primaryType: 'cybersecurity',
    recommendedTypes: ['cybersecurity', 'cloud_devops', 'backend_development', 'technical_behavioral'],
    seniorTypes: ['system_design'],
  },
  role_qa_automation_engineer: {
    primaryType: 'technical_fundamentals',
    recommendedTypes: ['technical_fundamentals', 'frontend_development', 'backend_development', 'technical_behavioral'],
    seniorTypes: ['cloud_devops'],
  },
  role_dba: {
    primaryType: 'database_sql',
    recommendedTypes: ['database_sql', 'backend_development', 'cloud_devops', 'technical_behavioral'],
    seniorTypes: ['system_design'],
  },
  role_it_systems_admin: {
    primaryType: 'cloud_devops',
    recommendedTypes: ['cloud_devops', 'cybersecurity', 'technical_fundamentals', 'technical_behavioral'],
    seniorTypes: ['system_design'],
  },

  // ── Non-Technical Roles ─────────────────────────────────────────────────────
  role_hr_specialist: {
    primaryType: 'hr_recruitment',
    recommendedTypes: ['hr_recruitment', 'employee_relations', 'behavioral_star', 'situational_judgment'],
    seniorTypes: ['leadership_executive'],
  },
  role_talent_acquisition_recruiter: {
    primaryType: 'hr_recruitment',
    recommendedTypes: ['hr_recruitment', 'behavioral_star', 'situational_judgment', 'sales_pitch_negotiation'],
    seniorTypes: ['leadership_executive'],
  },
  role_b2b_account_executive: {
    primaryType: 'sales_pitch_negotiation',
    recommendedTypes: ['sales_pitch_negotiation', 'business_development', 'behavioral_star', 'customer_success'],
    seniorTypes: ['leadership_executive'],
  },
  role_business_development_rep: {
    primaryType: 'business_development',
    recommendedTypes: ['business_development', 'sales_pitch_negotiation', 'behavioral_star', 'situational_judgment'],
    seniorTypes: ['leadership_executive'],
  },
  role_digital_marketing_specialist: {
    primaryType: 'marketing_strategy',
    recommendedTypes: ['marketing_strategy', 'behavioral_star', 'situational_judgment', 'business_analysis'],
    seniorTypes: ['leadership_executive'],
  },
  role_growth_marketing_manager: {
    primaryType: 'marketing_strategy',
    recommendedTypes: ['marketing_strategy', 'business_analysis', 'behavioral_star', 'customer_success'],
    seniorTypes: ['leadership_executive'],
  },
  role_financial_analyst: {
    primaryType: 'financial_analysis',
    recommendedTypes: ['financial_analysis', 'accounting_principles', 'business_analysis', 'behavioral_star'],
    seniorTypes: ['leadership_executive'],
  },
  role_corporate_accountant: {
    primaryType: 'accounting_principles',
    recommendedTypes: ['accounting_principles', 'financial_analysis', 'behavioral_star', 'situational_judgment'],
    seniorTypes: ['leadership_executive'],
  },
  role_operations_specialist: {
    primaryType: 'operations_management',
    recommendedTypes: ['operations_management', 'project_management', 'behavioral_star', 'situational_judgment'],
    seniorTypes: ['leadership_executive'],
  },
  role_business_analyst: {
    primaryType: 'business_analysis',
    recommendedTypes: ['business_analysis', 'project_management', 'behavioral_star', 'situational_judgment'],
    seniorTypes: ['leadership_executive'],
  },
  role_project_manager: {
    primaryType: 'project_management',
    recommendedTypes: ['project_management', 'business_analysis', 'operations_management', 'behavioral_star', 'situational_judgment'],
    seniorTypes: ['leadership_executive'],
  },
  role_customer_success_manager: {
    primaryType: 'customer_success',
    recommendedTypes: ['customer_success', 'sales_pitch_negotiation', 'behavioral_star', 'situational_judgment'],
    seniorTypes: ['leadership_executive'],
  },
  role_executive_assistant: {
    primaryType: 'situational_judgment',
    recommendedTypes: ['situational_judgment', 'operations_management', 'behavioral_star', 'customer_success'],
    seniorTypes: ['leadership_executive'],
  },
  role_operations_manager: {
    primaryType: 'operations_management',
    recommendedTypes: ['operations_management', 'leadership_executive', 'project_management', 'behavioral_star'],
    seniorTypes: ['leadership_executive'],
  },
});

/**
 * Fallback mapping for custom roles based on Job Family and Track
 */
const JOB_FAMILY_FALLBACK_MAP = Object.freeze({
  // Technical Job Families
  software_development: {
    primaryType: 'fullstack_development',
    recommendedTypes: ['fullstack_development', 'dsa', 'backend_development', 'technical_fundamentals', 'technical_behavioral'],
    seniorTypes: ['system_design'],
  },
  frontend_development: {
    primaryType: 'frontend_development',
    recommendedTypes: ['frontend_development', 'technical_fundamentals', 'fullstack_development', 'technical_behavioral'],
    seniorTypes: ['system_design'],
  },
  backend_development: {
    primaryType: 'backend_development',
    recommendedTypes: ['backend_development', 'database_sql', 'technical_fundamentals', 'technical_behavioral'],
    seniorTypes: ['system_design', 'cloud_devops'],
  },
  data_and_analytics: {
    primaryType: 'data_analytics',
    recommendedTypes: ['data_analytics', 'database_sql', 'technical_fundamentals', 'technical_behavioral'],
    seniorTypes: ['system_design'],
  },
  ai_and_machine_learning: {
    primaryType: 'ai_machine_learning',
    recommendedTypes: ['ai_machine_learning', 'data_analytics', 'technical_fundamentals', 'technical_behavioral'],
    seniorTypes: ['system_design'],
  },
  cloud_and_devops: {
    primaryType: 'cloud_devops',
    recommendedTypes: ['cloud_devops', 'cybersecurity', 'backend_development', 'technical_behavioral'],
    seniorTypes: ['system_design'],
  },
  cybersecurity: {
    primaryType: 'cybersecurity',
    recommendedTypes: ['cybersecurity', 'cloud_devops', 'technical_fundamentals', 'technical_behavioral'],
    seniorTypes: ['system_design'],
  },
  qa_and_testing: {
    primaryType: 'technical_fundamentals',
    recommendedTypes: ['technical_fundamentals', 'frontend_development', 'backend_development', 'technical_behavioral'],
    seniorTypes: ['cloud_devops'],
  },
  database_administration: {
    primaryType: 'database_sql',
    recommendedTypes: ['database_sql', 'backend_development', 'cloud_devops', 'technical_behavioral'],
    seniorTypes: ['system_design'],
  },
  it_operations: {
    primaryType: 'cloud_devops',
    recommendedTypes: ['cloud_devops', 'cybersecurity', 'technical_fundamentals', 'technical_behavioral'],
    seniorTypes: ['system_design'],
  },

  // Non-Technical Job Families
  human_resources: {
    primaryType: 'hr_recruitment',
    recommendedTypes: ['hr_recruitment', 'employee_relations', 'behavioral_star', 'situational_judgment'],
    seniorTypes: ['leadership_executive'],
  },
  sales_and_business_dev: {
    primaryType: 'sales_pitch_negotiation',
    recommendedTypes: ['sales_pitch_negotiation', 'business_development', 'behavioral_star', 'customer_success'],
    seniorTypes: ['leadership_executive'],
  },
  marketing: {
    primaryType: 'marketing_strategy',
    recommendedTypes: ['marketing_strategy', 'business_analysis', 'behavioral_star', 'situational_judgment'],
    seniorTypes: ['leadership_executive'],
  },
  finance_and_accounting: {
    primaryType: 'financial_analysis',
    recommendedTypes: ['financial_analysis', 'accounting_principles', 'business_analysis', 'behavioral_star'],
    seniorTypes: ['leadership_executive'],
  },
  operations_and_bizops: {
    primaryType: 'operations_management',
    recommendedTypes: ['operations_management', 'project_management', 'behavioral_star', 'situational_judgment'],
    seniorTypes: ['leadership_executive'],
  },
  business_analysis: {
    primaryType: 'business_analysis',
    recommendedTypes: ['business_analysis', 'project_management', 'behavioral_star', 'situational_judgment'],
    seniorTypes: ['leadership_executive'],
  },
  project_management: {
    primaryType: 'project_management',
    recommendedTypes: ['project_management', 'business_analysis', 'operations_management', 'behavioral_star'],
    seniorTypes: ['leadership_executive'],
  },
  customer_support: {
    primaryType: 'customer_success',
    recommendedTypes: ['customer_success', 'sales_pitch_negotiation', 'behavioral_star', 'situational_judgment'],
    seniorTypes: ['leadership_executive'],
  },
  administration: {
    primaryType: 'situational_judgment',
    recommendedTypes: ['situational_judgment', 'operations_management', 'behavioral_star', 'customer_success'],
    seniorTypes: ['leadership_executive'],
  },
  management: {
    primaryType: 'operations_management',
    recommendedTypes: ['operations_management', 'leadership_executive', 'project_management', 'behavioral_star'],
    seniorTypes: ['leadership_executive'],
  },
});

/**
 * Returns all interview types cataloged in the engine
 */
function getAllInterviewTypes() {
  return Object.values(INTERVIEW_TYPES);
}

/**
 * Retrieves a single interview type by ID
 */
function getInterviewTypeById(id) {
  if (!id || typeof id !== 'string') return null;
  const key = id.toLowerCase().trim();
  return INTERVIEW_TYPES[key] || null;
}

/**
 * Retrieves calibration settings for an experience level
 */
function getExperienceCalibration(experienceLevel) {
  if (!experienceLevel || typeof experienceLevel !== 'string') {
    return EXPERIENCE_CALIBRATION.UNSPECIFIED;
  }
  const key = experienceLevel.toUpperCase().trim();
  return EXPERIENCE_CALIBRATION[key] || EXPERIENCE_CALIBRATION.UNSPECIFIED;
}

/**
 * Builds a single calibrated configuration object
 */
function buildConfigurationItem({
  interviewType,
  experienceLevel = 'FRESHER',
  targetRole = 'Software Engineer',
  targetRoleId = null,
  isPrimary = false,
  isRecommended = false,
  reason = '',
}) {
  const typeObj = typeof interviewType === 'string' ? getInterviewTypeById(interviewType) : interviewType;
  if (!typeObj) return null;

  const cal = getExperienceCalibration(experienceLevel);
  const stableId = `cfg_${typeObj.id}_${(experienceLevel || 'fresher').toLowerCase()}`;

  return {
    id: stableId,
    configurationId: stableId,
    interviewTypeId: typeObj.id,
    interviewTypeLabel: typeObj.label,
    careerTrack: typeObj.track,
    description: typeObj.description,
    targetRole,
    targetRoleId,
    experienceLevel: cal.id,
    allowedDifficulties: [...cal.allowedDifficulties],
    defaultDifficulty: cal.defaultDifficulty,
    allowedDurations: [...cal.allowedDurations],
    defaultDuration: cal.defaultDuration,
    allowedQuestionCounts: [...cal.allowedQuestionCounts],
    defaultQuestionCount: cal.defaultQuestionCount,
    maxFollowUps: cal.maxFollowUps,
    competencies: [...typeObj.competencies],
    questionFormat: typeObj.defaultQuestionFormat,
    isPrimary,
    isRecommended,
    reason: reason || (isPrimary ? 'Primary recommended focus for your target role' : 'Complementary competency assessment'),
  };
}

/**
 * Resolves candidate's allowed interview types strictly calibrated by track and experience level
 */
function getAllowedInterviewTypesForProfile({ careerTrack = 'UNSPECIFIED', experienceLevel = 'UNSPECIFIED' } = {}) {
  const normalizedTrack = (careerTrack || 'UNSPECIFIED').toUpperCase().trim();
  const normalizedExp = (experienceLevel || 'UNSPECIFIED').toUpperCase().trim();
  if (normalizedTrack === 'UNSPECIFIED' || normalizedExp === 'UNSPECIFIED') {
    return [];
  }
  const cal = getExperienceCalibration(normalizedExp);

  return Object.values(INTERVIEW_TYPES).filter((t) => {
    // Must match track
    if (t.track !== normalizedTrack) return false;
    // Must not be in disallowed experience levels
    if (t.disallowedExperienceLevels && t.disallowedExperienceLevels.includes(cal.id)) {
      return false;
    }
    // Must be allowed for this experience level
    if (t.allowedExperienceLevels && !t.allowedExperienceLevels.includes(cal.id)) {
      return false;
    }
    return true;
  });
}

/**
 * Returns tailored interview configurations for a candidate profile
 */
function getConfigurationsForProfile(profile = {}) {
  const safeProfile = profile || {};
  const careerTrack = (safeProfile.careerTrack || 'UNSPECIFIED').toUpperCase().trim();
  const experienceLevel = (safeProfile.experienceLevel || 'UNSPECIFIED').toUpperCase().trim();
  if (careerTrack === 'UNSPECIFIED' || experienceLevel === 'UNSPECIFIED') {
    return [];
  }
  const targetRoleId = safeProfile.targetRoleId || null;
  const targetRole = safeProfile.targetRole || safeProfile.customRoleTitle || 'Professional';
  const jobFamily = (safeProfile.jobFamily || safeProfile.functionalDomain || '').toLowerCase().trim();

  const allowedTypes = getAllowedInterviewTypesForProfile({ careerTrack, experienceLevel });
  const allowedTypeIds = new Set(allowedTypes.map((t) => t.id));

  // Determine role mapping or fallback
  let mapping = null;
  if (targetRoleId && CANONICAL_ROLE_INTERVIEW_MAP[targetRoleId]) {
    mapping = CANONICAL_ROLE_INTERVIEW_MAP[targetRoleId];
  } else if (jobFamily && JOB_FAMILY_FALLBACK_MAP[jobFamily]) {
    mapping = JOB_FAMILY_FALLBACK_MAP[jobFamily];
  } else {
    // Default fallback based on track
    mapping =
      careerTrack === TRACKS.NON_TECHNICAL
        ? {
            primaryType: 'behavioral_star',
            recommendedTypes: ['behavioral_star', 'situational_judgment'],
            seniorTypes: ['leadership_executive'],
          }
        : {
            primaryType: 'technical_fundamentals',
            recommendedTypes: ['technical_fundamentals', 'dsa', 'technical_behavioral'],
            seniorTypes: ['system_design'],
          };
  }

  const isSeniorOrLead = experienceLevel === 'SENIOR' || experienceLevel === 'LEADERSHIP';
  let primaryTypeId = mapping.primaryType;
  let recommendedIds = new Set(mapping.recommendedTypes || []);

  if (isSeniorOrLead && mapping.seniorTypes) {
    mapping.seniorTypes.forEach((st) => {
      if (allowedTypeIds.has(st)) {
        recommendedIds.add(st);
      }
    });
  }

  // If primaryTypeId is disallowed for this experience level (e.g., Fresher), pick first allowed recommended
  if (!allowedTypeIds.has(primaryTypeId)) {
    const fallback = Array.from(recommendedIds).find((id) => allowedTypeIds.has(id));
    primaryTypeId = fallback || Array.from(allowedTypeIds)[0] || 'technical_fundamentals';
  }

  const configurations = [];

  // Build items for all allowed interview types
  allowedTypes.forEach((typeObj) => {
    const isPrimary = typeObj.id === primaryTypeId;
    const isRecommended = isPrimary || recommendedIds.has(typeObj.id);

    let reason = '';
    if (isPrimary) {
      reason = `Primary recommended assessment for ${targetRole}.`;
    } else if (isRecommended) {
      reason = `Core competency assessment for ${targetRole}.`;
    } else {
      reason = `Elective ${typeObj.track === TRACKS.TECHNICAL ? 'technical' : 'business'} focus area.`;
    }

    const config = buildConfigurationItem({
      interviewType: typeObj,
      experienceLevel,
      targetRole,
      targetRoleId,
      isPrimary,
      isRecommended,
      reason,
    });

    if (config) {
      configurations.push(config);
    }
  });

  // Sort: Primary first, then Recommended, then alphabetical
  configurations.sort((a, b) => {
    if (a.isPrimary) return -1;
    if (b.isPrimary) return 1;
    if (a.isRecommended && !b.isRecommended) return -1;
    if (!a.isRecommended && b.isRecommended) return 1;
    return a.interviewTypeLabel.localeCompare(b.interviewTypeLabel);
  });

  return configurations;
}

/**
 * Returns structured recommendation package for candidate interview launch
 */
function getRecommendedConfigurations(profile = {}) {
  const safeProfile = profile || {};
  const resolvedTrack = (safeProfile.careerTrack || 'UNSPECIFIED').toUpperCase().trim();
  const resolvedExpLevel = (safeProfile.experienceLevel || 'UNSPECIFIED').toUpperCase().trim();
  const isUnclassified = resolvedTrack === 'UNSPECIFIED' || resolvedExpLevel === 'UNSPECIFIED';

  const configs = isUnclassified ? [] : getConfigurationsForProfile(safeProfile);
  const primaryConfig = configs.find((c) => c.isPrimary) || configs[0] || null;
  const recommendedConfigs = configs.filter((c) => c.isRecommended && !c.isPrimary);
  const electiveConfigs = configs.filter((c) => !c.isRecommended);

  const calibration = isUnclassified
    ? {
        id: 'UNSPECIFIED',
        label: 'Unclassified',
        allowedDifficulties: ['beginner', 'intermediate', 'advanced'],
        defaultDifficulty: 'beginner',
        allowedDurations: [15, 30, 45, 60],
        defaultDuration: 30,
        allowedQuestionCounts: [3, 5, 8, 10],
        defaultQuestionCount: 5,
      }
    : getExperienceCalibration(resolvedExpLevel);

  return {
    onboardingRequired: isUnclassified,
    candidateSummary: {
      careerTrack: resolvedTrack,
      experienceLevel: isUnclassified ? 'UNSPECIFIED' : calibration.id,
      experienceLabel: isUnclassified ? 'Onboarding Incomplete' : calibration.label,
      targetRole: isUnclassified ? null : (safeProfile.targetRole || safeProfile.customRoleTitle || 'Professional'),
      targetRoleId: safeProfile.targetRoleId || null,
      jobFamily: safeProfile.jobFamily || safeProfile.functionalDomain || null,
    },
    primaryConfiguration: primaryConfig,
    recommendedConfigurations: recommendedConfigs,
    electiveConfigurations: electiveConfigs,
    totalAvailableTypes: configs.length,
    calibration,
  };
}

const COMPETENCY_STOPWORDS = new Set([
  'and', 'the', 'for', 'with', 'into', 'from', 'using', 'under', 'over', 'skills', 'skill',
]);

const NON_TECH_FORBIDDEN_COMPETENCY_TERMS = [
  'kubernetes',
  'docker',
  'react',
  'redux',
  'graphql',
  'sql injection',
  'binary search',
  'linked list',
  'big-o',
  'time complexity',
  'microservices',
  'webpack',
  'typescript',
  'node.js',
  'mongodb',
  'pytorch',
  'tensorflow',
];

function extractCompetencyTokens(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 3 && !COMPETENCY_STOPWORDS.has(tok));
}

function validateAndNormalizeCompetencies(rawCompetencies, typeObj) {
  if (rawCompetencies === undefined || rawCompetencies === null) {
    return [...typeObj.competencies];
  }
  if (!Array.isArray(rawCompetencies)) {
    throw ApiError.badRequest('Competencies must be provided as an array of strings.');
  }
  if (rawCompetencies.length === 0) {
    return [...typeObj.competencies];
  }
  if (rawCompetencies.length > 8) {
    throw ApiError.badRequest('A maximum of 8 competencies can be selected for a single interview session.');
  }

  const canonicalLower = new Set(typeObj.competencies.map((c) => c.toLowerCase().trim()));
  const modalityVocab = new Set();
  [...typeObj.competencies, typeObj.label, typeObj.geminiCategory, typeObj.id.replace(/_/g, ' ')].forEach((phrase) => {
    extractCompetencyTokens(phrase).forEach((t) => modalityVocab.add(t));
  });

  const validated = [];
  const seen = new Set();

  for (const item of rawCompetencies) {
    if (typeof item !== 'string') {
      throw ApiError.badRequest('Each selected competency must be a non-empty string.');
    }
    const cleaned = item.trim();
    if (!cleaned) continue;
    if (cleaned.length > 120) {
      throw ApiError.badRequest('Selected competency exceeds the 120-character limit.');
    }
    if (
      /[<>]/.test(cleaned) ||
      /[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(cleaned) ||
      /ignore\s+(all|previous|prior)\s+instructions|\bsystem\s*:|\bjailbreak\b/i.test(cleaned)
    ) {
      throw ApiError.badRequest('Invalid characters or unsafe directives detected in competency selection.');
    }

    const lower = cleaned.toLowerCase();
    if (typeObj.track === TRACKS.NON_TECHNICAL) {
      const forbiddenMatch = NON_TECH_FORBIDDEN_COMPETENCY_TERMS.find((term) => lower.includes(term));
      if (forbiddenMatch) {
        throw ApiError.badRequest(
          `Invalid competency override "${cleaned}": technical topic "${forbiddenMatch}" is incompatible with non-technical modality "${typeObj.label}".`
        );
      }
    }

    if (!canonicalLower.has(lower)) {
      const tokens = extractCompetencyTokens(cleaned);
      const hasDomainOverlap = tokens.some((tok) => modalityVocab.has(tok));
      if (!hasDomainOverlap) {
        throw ApiError.badRequest(
          `Invalid competency override "${cleaned}" for interview modality "${typeObj.label}". Select valid competencies for this modality.`
        );
      }
    }

    if (!seen.has(lower)) {
      seen.add(lower);
      validated.push(cleaned);
    }
  }

  return validated.length > 0 ? validated : [...typeObj.competencies];
}

/**
 * Validates candidate-selected configuration parameters against server-owned profile guardrails
 */
function validateConfiguration(selection = {}, profile = {}) {
  const safeSelection = selection || {};
  const safeProfile = profile || {};

  // Authoritative candidate identity fields derived strictly from persisted server profile
  const careerTrack = (safeProfile.careerTrack || 'UNSPECIFIED').toUpperCase().trim();
  const experienceLevel = (safeProfile.experienceLevel || 'UNSPECIFIED').toUpperCase().trim();
  const customRoleTitle = safeProfile.customRoleTitle || null;
  const targetRoleId = safeProfile.targetRoleId || null;
  const targetRole = safeProfile.targetRole || customRoleTitle || 'Professional';
  const functionalDomain = safeProfile.functionalDomain || safeProfile.jobFamily || null;

  if (careerTrack === 'UNSPECIFIED' || experienceLevel === 'UNSPECIFIED') {
    throw ApiError.badRequest(
      'Candidate profile onboarding is incomplete. Please select your career track and experience level before configuring an interview.'
    );
  }

  // 1. Resolve interview type
  const typeId = (safeSelection.interviewType || safeSelection.interviewTypeId || safeSelection.category || '').toLowerCase().trim();
  const typeObj = getInterviewTypeById(typeId) || Object.values(INTERVIEW_TYPES).find((t) => t.geminiCategory.toLowerCase() === typeId || t.label.toLowerCase() === typeId);

  if (!typeObj) {
    throw ApiError.badRequest(
      `Invalid or unrecognized interview type "${selection.interviewType || selection.category}". Please select a valid interview type.`
    );
  }

  // 2. Strict Invariant: Track compatibility
  if (typeObj.track !== careerTrack) {
    if (careerTrack === TRACKS.NON_TECHNICAL && typeObj.track === TRACKS.TECHNICAL) {
      throw ApiError.badRequest(
        `Non-technical candidates cannot be configured for technical interview type "${typeObj.label}". Please select a non-technical interview type.`
      );
    }
    if (careerTrack === TRACKS.TECHNICAL && typeObj.track === TRACKS.NON_TECHNICAL) {
      // Reject cross-track unless it's general behavioral
      if (typeObj.id !== 'behavioral_star' && typeObj.id !== 'situational_judgment') {
        throw ApiError.badRequest(
          `Technical candidates cannot be configured for commercial interview type "${typeObj.label}". Please select a technical interview type or general behavioral.`
        );
      }
    }
  }

  // 3. Strict Invariant: Experience Level restrictions
  const cal = getExperienceCalibration(experienceLevel);
  if (typeObj.disallowedExperienceLevels && typeObj.disallowedExperienceLevels.includes(cal.id)) {
    if (typeObj.id === 'system_design') {
      throw ApiError.badRequest(
        'System Design interviews are only available for Experienced, Senior, or Leadership professionals. Freshers and Entry-Level candidates should focus on Technical Fundamentals or Data Structures & Algorithms.'
      );
    }
    if (typeObj.id === 'leadership_executive') {
      throw ApiError.badRequest(
        'Executive Leadership interviews are only available for Senior and Leadership professionals.'
      );
    }
    throw ApiError.badRequest(
      `Interview type "${typeObj.label}" is not available for ${cal.label}.`
    );
  }
  if (typeObj.allowedExperienceLevels && !typeObj.allowedExperienceLevels.includes(cal.id)) {
    throw ApiError.badRequest(
      `${typeObj.label} interviews are restricted to ${typeObj.allowedExperienceLevels.join(', ')} experience levels and are not allowed for ${cal.label} candidates.`
    );
  }

  // 4. Validate difficulty against experience calibration
  const difficulty = (selection.difficulty || cal.defaultDifficulty).toLowerCase().trim();
  if (!cal.allowedDifficulties.includes(difficulty)) {
    throw ApiError.badRequest(
      `Difficulty "${difficulty}" is not permitted for ${cal.label}. Allowed difficulties are: ${cal.allowedDifficulties.join(', ')}.`
    );
  }

  // 5. Validate duration
  const duration = Number(selection.durationMinutes || selection.duration || cal.defaultDuration);
  if (!cal.allowedDurations.includes(duration)) {
    throw ApiError.badRequest(
      `Duration ${duration} minutes is not permitted for ${cal.label}. Allowed durations are: ${cal.allowedDurations.join(', ')} minutes.`
    );
  }

  // 6. Validate total questions
  const totalQuestions = Number(selection.totalQuestions || cal.defaultQuestionCount);
  if (!cal.allowedQuestionCounts.includes(totalQuestions)) {
    throw ApiError.badRequest(
      `Question count ${totalQuestions} is not permitted for ${cal.label}. Allowed question counts are: ${cal.allowedQuestionCounts.join(', ')}.`
    );
  }

  // 7. Validate & sanitize competencies against the validated modality
  const selectedCompetencies = validateAndNormalizeCompetencies(selection.competencies, typeObj);

  // 5. Reject client override attempts against server-owned profile or configuration identity
  if (safeSelection.careerTrack !== undefined && safeSelection.careerTrack !== null && String(safeSelection.careerTrack).trim() !== '') {
    const requestedTrack = String(safeSelection.careerTrack).toUpperCase().trim();
    if (requestedTrack !== careerTrack) {
      throw ApiError.badRequest(`Career track override rejected: persisted profile career track is ${careerTrack}`);
    }
  }
  if (safeSelection.experienceLevel !== undefined && safeSelection.experienceLevel !== null && String(safeSelection.experienceLevel).trim() !== '') {
    const requestedExp = String(safeSelection.experienceLevel).toUpperCase().trim();
    if (requestedExp !== cal.id) {
      throw ApiError.badRequest(`Experience level override rejected: persisted profile experience level is ${cal.id}`);
    }
  }
  if (safeSelection.targetRoleId !== undefined && safeSelection.targetRoleId !== null && String(safeSelection.targetRoleId).trim() !== '') {
    if (String(safeSelection.targetRoleId).trim() !== String(targetRoleId || '')) {
      throw ApiError.badRequest('Target role ID override rejected: role identity is derived from persisted profile');
    }
  }
  if (
    safeSelection.targetRole !== undefined &&
    safeSelection.targetRole !== null &&
    String(safeSelection.targetRole).trim() !== '' &&
    String(safeSelection.targetRole).trim().toLowerCase() !== String(targetRole || '').trim().toLowerCase()
  ) {
    throw ApiError.badRequest('Target role override rejected: role title is derived from persisted profile');
  }
  if (
    safeSelection.customRoleTitle !== undefined &&
    safeSelection.customRoleTitle !== null &&
    String(safeSelection.customRoleTitle).trim() !== '' &&
    String(safeSelection.customRoleTitle).trim().toLowerCase() !== String(customRoleTitle || '').trim().toLowerCase()
  ) {
    throw ApiError.badRequest('Custom role title override rejected: role title is derived from persisted profile');
  }
  const requestedDomain = safeSelection.functionalDomain !== undefined ? safeSelection.functionalDomain : safeSelection.jobFamily;
  if (requestedDomain !== undefined && requestedDomain !== null && String(requestedDomain).trim() !== '') {
    if (String(requestedDomain).toLowerCase().trim() !== String(functionalDomain || '').toLowerCase().trim()) {
      throw ApiError.badRequest('Functional domain override rejected: domain is derived from persisted profile');
    }
  }

  const expectedConfigId = `cfg_${typeObj.id}_${cal.id.toLowerCase()}`;
  if (safeSelection.configurationId !== undefined && safeSelection.configurationId !== null && String(safeSelection.configurationId).trim() !== '') {
    if (String(safeSelection.configurationId).trim() !== expectedConfigId) {
      throw ApiError.badRequest(`Configuration ID mismatch: expected ${expectedConfigId}`);
    }
  }

  // Build normalized configuration
  const normalizedConfig = {
    configurationId: expectedConfigId,
    interviewType: typeObj.id,
    interviewTypeLabel: typeObj.label,
    geminiCategory: typeObj.geminiCategory,
    careerTrack,
    experienceLevel: cal.id,
    yearsOfExperience: safeProfile.yearsOfExperience !== undefined ? safeProfile.yearsOfExperience : null,
    targetRole,
    targetRoleId,
    functionalDomain,
    jobFamily: functionalDomain,
    customRoleTitle,
    difficulty,
    durationMinutes: duration,
    totalQuestions,
    competencies: selectedCompetencies,
    canonicalCompetencies: [...typeObj.competencies],
    questionFormat: typeObj.defaultQuestionFormat,
  };

  return {
    isValid: true,
    normalizedConfig,
  };
}

/**
 * Checks whether a category string matches any valid Phase 3 interview type or legacy INTERVIEW_CATEGORIES entry
 */
function isValidCategory(category) {
  if (!category || typeof category !== 'string') return false;
  const trimmed = category.trim().toLowerCase();
  if (!trimmed) return false;

  for (const legacyCategory of INTERVIEW_CATEGORIES) {
    if (legacyCategory.toLowerCase() === trimmed) {
      return true;
    }
  }

  for (const t of Object.values(INTERVIEW_TYPES)) {
    if (
      t.id.toLowerCase() === trimmed ||
      t.label.toLowerCase() === trimmed ||
      t.geminiCategory.toLowerCase() === trimmed
    ) {
      return true;
    }
  }
  return false;
}

module.exports = {
  QUESTION_FORMATS,
  INTERVIEW_TYPES,
  EXPERIENCE_CALIBRATION,
  CANONICAL_ROLE_INTERVIEW_MAP,
  JOB_FAMILY_FALLBACK_MAP,
  getAllInterviewTypes,
  getInterviewTypeById,
  getExperienceCalibration,
  getAllowedInterviewTypesForProfile,
  getConfigurationsForProfile,
  getRecommendedConfigurations,
  validateConfiguration,
  isValidCategory,
};
