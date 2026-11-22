/**
 * taxonomy.js — Canonical Enterprise Professional Taxonomy
 *
 * Single authoritative source of truth for:
 * - Professional Tracks (TECHNICAL, NON_TECHNICAL)
 * - Experience Levels (FRESHER, ENTRY_LEVEL, EXPERIENCED, SENIOR, LEADERSHIP)
 * - Technical & Non-Technical Job Families
 * - Role Definitions with stable IDs, titles, skill profiles, and tracks
 * - Taxonomy Validation Helpers
 */

const TRACKS = Object.freeze({
  TECHNICAL: 'TECHNICAL',
  NON_TECHNICAL: 'NON_TECHNICAL',
  UNSPECIFIED: 'UNSPECIFIED',
});

const CURRENT_PROFESSIONAL_STATUSES = Object.freeze({
  STUDENT_GRADUATE: {
    id: 'STUDENT_GRADUATE',
    label: 'Student / College Graduate',
    description: 'Enrolled student or recent college graduate preparing for initial career placement.',
  },
  ACTIVELY_INTERVIEWING: {
    id: 'ACTIVELY_INTERVIEWING',
    label: 'Actively Interviewing / Job Seeker',
    description: 'Actively searching and interviewing for immediate job opportunities.',
  },
  EMPLOYED_SEEKING_GROWTH: {
    id: 'EMPLOYED_SEEKING_GROWTH',
    label: 'Employed / Seeking Career Growth',
    description: 'Currently employed and preparing for promotion or lateral career elevation.',
  },
  CAREER_TRANSITION: {
    id: 'CAREER_TRANSITION',
    label: 'Career Transition / Changing Specialization',
    description: 'Pivoting from another industry or shifting core professional disciplines.',
  },
  FREELANCE_CONSULTANT: {
    id: 'FREELANCE_CONSULTANT',
    label: 'Freelance / Independent Consultant',
    description: 'Contractor or consultant seeking enterprise full-time or advisory roles.',
  },
  OTHER: {
    id: 'OTHER',
    label: 'Other',
    description: 'Other non-standard employment or professional status.',
  },
});

/**
 * Resolves a current professional status by stable identifier or display label
 * @param {string} input
 * @returns {object|null}
 */
function resolveCurrentStatus(input) {
  if (!input || typeof input !== 'string') return null;
  const str = input.trim();
  if (!str) return null;
  const upper = str.toUpperCase();
  const lower = str.toLowerCase();
  for (const status of Object.values(CURRENT_PROFESSIONAL_STATUSES)) {
    if (status.id === upper || status.label.toLowerCase() === lower) {
      return status;
    }
  }
  return null;
}

const EXPERIENCE_LEVELS = Object.freeze({
  FRESHER: {
    id: 'FRESHER',
    label: 'Fresher / College Graduate',
    minYears: 0,
    maxExclusiveYears: 1,
    description: 'Students, recent graduates, or entry aspirants with 0 to less than 1 year of professional experience.',
  },
  ENTRY_LEVEL: {
    id: 'ENTRY_LEVEL',
    label: 'Entry-Level Professional',
    minYears: 1,
    maxExclusiveYears: 3,
    description: 'Early-career professionals with 1 to less than 3 years of hands-on workplace or industry experience.',
  },
  EXPERIENCED: {
    id: 'EXPERIENCED',
    label: 'Mid-Level Professional',
    minYears: 3,
    maxExclusiveYears: 5,
    description: 'Competent individual contributors with 3 to less than 5 years of verified professional experience.',
  },
  SENIOR: {
    id: 'SENIOR',
    label: 'Senior Professional',
    minYears: 5,
    maxExclusiveYears: 8,
    description: 'Senior professionals with 5 to less than 8 years of deep domain expertise and mentoring track record.',
  },
  LEADERSHIP: {
    id: 'LEADERSHIP',
    label: 'Lead / Principal / Executive',
    minYears: 8,
    maxExclusiveYears: null,
    description: 'Staff, Principal, Directors, VPs, or C-level leaders with 8 years and above guiding strategy and teams.',
  },
  UNSPECIFIED: {
    id: 'UNSPECIFIED',
    label: 'Unspecified / Pending Onboarding',
    minYears: null,
    maxExclusiveYears: null,
    description: 'Legacy or unclassified candidate profile awaiting track and experience level selection.',
  },
});

/**
 * Resolves canonical experience tier from years of experience without overwriting explicit candidate choices.
 * Non-overlapping boundaries:
 * - FRESHER: 0 to less than 1 year [0, 1)
 * - ENTRY_LEVEL: 1 to less than 3 years [1, 3)
 * - EXPERIENCED: 3 to less than 5 years [3, 5)
 * - SENIOR: 5 to less than 8 years [5, 8)
 * - LEADERSHIP: 8 years and above [8, +inf)
 * - UNSPECIFIED: null, undefined, negative, or unclassified
 *
 * @param {number|null} years
 * @returns {string} One of EXPERIENCE_LEVELS ids
 */
function resolveExperienceTierFromYears(years) {
  if (years === null || years === undefined || years === '' || isNaN(Number(years))) {
    return EXPERIENCE_LEVELS.UNSPECIFIED.id;
  }
  const y = Number(years);
  if (y < 0) return EXPERIENCE_LEVELS.UNSPECIFIED.id;
  if (y < 1) return EXPERIENCE_LEVELS.FRESHER.id;
  if (y < 3) return EXPERIENCE_LEVELS.ENTRY_LEVEL.id;
  if (y < 5) return EXPERIENCE_LEVELS.EXPERIENCED.id;
  if (y < 8) return EXPERIENCE_LEVELS.SENIOR.id;
  return EXPERIENCE_LEVELS.LEADERSHIP.id;
}

const JOB_FAMILIES = Object.freeze({
  // Technical Job Families
  SOFTWARE_DEVELOPMENT: {
    id: 'software_development',
    name: 'Software Development',
    track: TRACKS.TECHNICAL,
    description: 'Generalist, full-stack, systems, and application software engineering.',
  },
  FRONTEND_DEVELOPMENT: {
    id: 'frontend_development',
    name: 'Frontend Development',
    track: TRACKS.TECHNICAL,
    description: 'User interfaces, client-side web architectures, component libraries, and web accessibility.',
  },
  BACKEND_DEVELOPMENT: {
    id: 'backend_development',
    name: 'Backend Development',
    track: TRACKS.TECHNICAL,
    description: 'Distributed servers, REST/gRPC APIs, microservices, business logic, and transactional persistence.',
  },
  DATA_AND_ANALYTICS: {
    id: 'data_and_analytics',
    name: 'Data and Analytics',
    track: TRACKS.TECHNICAL,
    description: 'Data warehousing, ETL/ELT pipelines, business intelligence, data modeling, and reporting.',
  },
  AI_AND_MACHINE_LEARNING: {
    id: 'ai_and_machine_learning',
    name: 'Artificial Intelligence and Machine Learning',
    track: TRACKS.TECHNICAL,
    description: 'Machine learning algorithms, deep learning models, LLMs, NLP, and MLOps deployment.',
  },
  CLOUD_AND_DEVOPS: {
    id: 'cloud_and_devops',
    name: 'Cloud and DevOps',
    track: TRACKS.TECHNICAL,
    description: 'Cloud infrastructure (AWS/GCP/Azure), container orchestration, CI/CD, and site reliability.',
  },
  CYBERSECURITY: {
    id: 'cybersecurity',
    name: 'Cybersecurity',
    track: TRACKS.TECHNICAL,
    description: 'Application security, penetration testing, security operations, threat modeling, and compliance.',
  },
  QA_AND_TESTING: {
    id: 'qa_and_testing',
    name: 'QA and Testing',
    track: TRACKS.TECHNICAL,
    description: 'Quality assurance, test automation, performance/load testing, and SDLC verification.',
  },
  DATABASE_ADMINISTRATION: {
    id: 'database_administration',
    name: 'Database Administration',
    track: TRACKS.TECHNICAL,
    description: 'Database performance tuning, replication, backup/recovery, and schema governance.',
  },
  IT_OPERATIONS: {
    id: 'it_operations',
    name: 'IT Operations',
    track: TRACKS.TECHNICAL,
    description: 'Enterprise systems administration, IT infrastructure support, networking, and hardware/cloud ops.',
  },

  // Non-Technical Job Families
  HUMAN_RESOURCES: {
    id: 'human_resources',
    name: 'Human Resources',
    track: TRACKS.NON_TECHNICAL,
    description: 'Talent acquisition, employee relations, HR business partnering, compensation & benefits, and culture.',
  },
  SALES_AND_BUSINESS_DEV: {
    id: 'sales_and_business_dev',
    name: 'Sales and Business Development',
    track: TRACKS.NON_TECHNICAL,
    description: 'B2B/B2C sales, enterprise pipeline, account executive deals, prospecting, and revenue generation.',
  },
  MARKETING: {
    id: 'marketing',
    name: 'Marketing',
    track: TRACKS.NON_TECHNICAL,
    description: 'Digital marketing, SEO/SEM, growth hacking, brand marketing, content strategy, and public relations.',
  },
  FINANCE_AND_ACCOUNTING: {
    id: 'finance_and_accounting',
    name: 'Finance and Accounting',
    track: TRACKS.NON_TECHNICAL,
    description: 'Financial analysis, corporate accounting, GAAP, tax compliance, budget variance, and FP&A.',
  },
  OPERATIONS: {
    id: 'operations_and_bizops',
    name: 'Operations & Business Operations',
    aliases: ['operations', 'operations_and_bizops', 'bizops'],
    track: TRACKS.NON_TECHNICAL,
    description: 'Business process optimization, business operations, supply chain, logistics, vendor management, and workflow automation.',
  },
  OPERATIONS_AND_BIZOPS: {
    id: 'operations_and_bizops',
    name: 'Operations & Business Operations',
    aliases: ['operations', 'operations_and_bizops', 'bizops'],
    track: TRACKS.NON_TECHNICAL,
    description: 'Business process optimization, business operations, supply chain, logistics, vendor management, and workflow automation.',
  },
  BUSINESS_ANALYSIS: {
    id: 'business_analysis',
    name: 'Business Analysis',
    track: TRACKS.NON_TECHNICAL,
    description: 'Requirements elicitation, business process modeling, user story decomposition, and stakeholder bridging.',
  },
  PROJECT_MANAGEMENT: {
    id: 'project_management',
    name: 'Project Management',
    track: TRACKS.NON_TECHNICAL,
    description: 'Agile/Scrum delivery, project roadmaps, resource scheduling, risk management, and milestone tracking.',
  },
  CUSTOMER_SUPPORT: {
    id: 'customer_support',
    name: 'Customer Support',
    track: TRACKS.NON_TECHNICAL,
    description: 'Customer success, helpdesk support, tier-2 escalation, CSAT improvement, and client retention.',
  },
  ADMINISTRATION: {
    id: 'administration',
    name: 'Administration',
    track: TRACKS.NON_TECHNICAL,
    description: 'Office operations, executive support, records management, scheduling, and organizational facilities.',
  },
  MANAGEMENT: {
    id: 'management',
    name: 'Management',
    track: TRACKS.NON_TECHNICAL,
    description: 'General management, cross-functional leadership, operational strategy, team building, and P&L governance.',
  },
});

const ROLES = Object.freeze([
  // ─── Technical Roles ────────────────────────────────────────────────────────
  {
    role_id: 'role_swe_fullstack',
    title: 'Full Stack Developer',
    track: TRACKS.TECHNICAL,
    jobFamily: JOB_FAMILIES.SOFTWARE_DEVELOPMENT.id,
    jobFamilyName: JOB_FAMILIES.SOFTWARE_DEVELOPMENT.name,
    skills: ['JavaScript', 'TypeScript', 'React', 'Node.js', 'SQL', 'MongoDB', 'REST APIs', 'Git'],
    description: 'Designs and builds complete web applications across frontend user interfaces and scalable backend services.',
    isActive: true,
  },
  {
    role_id: 'role_swe_general',
    title: 'Software Engineer',
    track: TRACKS.TECHNICAL,
    jobFamily: JOB_FAMILIES.SOFTWARE_DEVELOPMENT.id,
    jobFamilyName: JOB_FAMILIES.SOFTWARE_DEVELOPMENT.name,
    skills: ['Data Structures', 'Algorithms', 'System Design', 'Git', 'Problem Solving', 'OOP'],
    description: 'Develops robust software architectures, solves computational problems, and writes clean maintainable code.',
    isActive: true,
  },
  {
    role_id: 'role_fe_developer',
    title: 'Frontend Developer',
    track: TRACKS.TECHNICAL,
    jobFamily: JOB_FAMILIES.FRONTEND_DEVELOPMENT.id,
    jobFamilyName: JOB_FAMILIES.FRONTEND_DEVELOPMENT.name,
    skills: ['JavaScript', 'TypeScript', 'React', 'HTML5', 'CSS3', 'Tailwind CSS', 'Next.js', 'Web Vitals'],
    description: 'Specializes in crafting responsive, accessible, high-performance web interfaces and stateful client applications.',
    isActive: true,
  },
  {
    role_id: 'role_be_developer',
    title: 'Backend Developer',
    track: TRACKS.TECHNICAL,
    jobFamily: JOB_FAMILIES.BACKEND_DEVELOPMENT.id,
    jobFamilyName: JOB_FAMILIES.BACKEND_DEVELOPMENT.name,
    skills: ['Node.js', 'Python', 'Java', 'SQL', 'PostgreSQL', 'Redis', 'Microservices', 'REST APIs'],
    description: 'Architects robust server backends, database layers, API systems, caching strategies, and business logic.',
    isActive: true,
  },
  {
    role_id: 'role_data_analyst',
    title: 'Data Analyst',
    track: TRACKS.TECHNICAL,
    jobFamily: JOB_FAMILIES.DATA_AND_ANALYTICS.id,
    jobFamilyName: JOB_FAMILIES.DATA_AND_ANALYTICS.name,
    skills: ['SQL', 'Python', 'Pandas', 'Tableau', 'Power BI', 'Excel', 'Data Visualization', 'Statistics'],
    description: 'Transforms raw business data into actionable dashboards, insights, trends, and analytical reports.',
    isActive: true,
  },
  {
    role_id: 'role_data_engineer',
    title: 'Data Engineer',
    track: TRACKS.TECHNICAL,
    jobFamily: JOB_FAMILIES.DATA_AND_ANALYTICS.id,
    jobFamilyName: JOB_FAMILIES.DATA_AND_ANALYTICS.name,
    skills: ['Python', 'SQL', 'Apache Spark', 'Kafka', 'Airflow', 'Data Warehousing', 'BigQuery', 'Snowflake'],
    description: 'Builds robust batch and streaming data pipelines, lakehouses, ETL systems, and scalable storage layers.',
    isActive: true,
  },
  {
    role_id: 'role_ai_ml_engineer',
    title: 'AI / Machine Learning Engineer',
    track: TRACKS.TECHNICAL,
    jobFamily: JOB_FAMILIES.AI_AND_MACHINE_LEARNING.id,
    jobFamilyName: JOB_FAMILIES.AI_AND_MACHINE_LEARNING.name,
    skills: ['Python', 'PyTorch', 'TensorFlow', 'Scikit-Learn', 'LLMs', 'Prompt Engineering', 'MLOps', 'Vector DBs'],
    description: 'Trains, fine-tunes, and deploys predictive machine learning and generative artificial intelligence systems.',
    isActive: true,
  },
  {
    role_id: 'role_devops_engineer',
    title: 'Cloud & DevOps Engineer',
    track: TRACKS.TECHNICAL,
    jobFamily: JOB_FAMILIES.CLOUD_AND_DEVOPS.id,
    jobFamilyName: JOB_FAMILIES.CLOUD_AND_DEVOPS.name,
    skills: ['Docker', 'Kubernetes', 'AWS', 'CI/CD', 'Terraform', 'Linux', 'Monitoring', 'GitOps'],
    description: 'Automates deployment pipelines, cloud infrastructure provisioning, container platforms, and site reliability.',
    isActive: true,
  },
  {
    role_id: 'role_cybersecurity_analyst',
    title: 'Cybersecurity Analyst',
    track: TRACKS.TECHNICAL,
    jobFamily: JOB_FAMILIES.CYBERSECURITY.id,
    jobFamilyName: JOB_FAMILIES.CYBERSECURITY.name,
    skills: ['Network Security', 'Vulnerability Assessment', 'Incident Response', 'SIEM', 'OWASP Top 10', 'Compliance'],
    description: 'Protects enterprise digital assets, identifies vulnerabilities, mitigates security incidents, and enforces policies.',
    isActive: true,
  },
  {
    role_id: 'role_qa_automation_engineer',
    title: 'QA & Automation Engineer',
    track: TRACKS.TECHNICAL,
    jobFamily: JOB_FAMILIES.QA_AND_TESTING.id,
    jobFamilyName: JOB_FAMILIES.QA_AND_TESTING.name,
    skills: ['Selenium', 'Cypress', 'Playwright', 'Jest', 'API Testing', 'Test Automation', 'Jira', 'CI/CD'],
    description: 'Automates end-to-end regression test suites, designs verification frameworks, and validates software releases.',
    isActive: true,
  },
  {
    role_id: 'role_dba',
    title: 'Database Administrator (DBA)',
    track: TRACKS.TECHNICAL,
    jobFamily: JOB_FAMILIES.DATABASE_ADMINISTRATION.id,
    jobFamilyName: JOB_FAMILIES.DATABASE_ADMINISTRATION.name,
    skills: ['PostgreSQL', 'MySQL', 'Query Optimization', 'Replication', 'Backup & Disaster Recovery', 'Database Security'],
    description: 'Ensures optimal database availability, query performance, schema integrity, and zero-loss disaster recovery.',
    isActive: true,
  },
  {
    role_id: 'role_it_systems_admin',
    title: 'IT Systems Administrator',
    track: TRACKS.TECHNICAL,
    jobFamily: JOB_FAMILIES.IT_OPERATIONS.id,
    jobFamilyName: JOB_FAMILIES.IT_OPERATIONS.name,
    skills: ['Linux Admin', 'Active Directory', 'Networking', 'Cloud Administration', 'Troubleshooting', 'ITIL'],
    description: 'Maintains internal corporate networks, user directory permissions, identity providers, and server fleet health.',
    isActive: true,
  },

  // ─── Non-Technical Roles ─────────────────────────────────────────────────────
  {
    role_id: 'role_hr_specialist',
    title: 'HR Specialist',
    track: TRACKS.NON_TECHNICAL,
    jobFamily: JOB_FAMILIES.HUMAN_RESOURCES.id,
    jobFamilyName: JOB_FAMILIES.HUMAN_RESOURCES.name,
    skills: ['Employee Relations', 'Onboarding', 'Labor Law', 'HR Policies', 'Workday', 'Performance Management'],
    description: 'Coordinates employee lifecycle processes, organizational onboarding, workplace compliance, and staff development.',
    isActive: true,
  },
  {
    role_id: 'role_talent_acquisition_recruiter',
    title: 'Talent Acquisition Specialist / Recruiter',
    track: TRACKS.NON_TECHNICAL,
    jobFamily: JOB_FAMILIES.HUMAN_RESOURCES.id,
    jobFamilyName: JOB_FAMILIES.HUMAN_RESOURCES.name,
    skills: ['Sourcing', 'Interviewing', 'Candidate Experience', 'Applicant Tracking Systems', 'Salary Negotiation', 'LinkedIn Recruiter'],
    description: 'Identifies, interviews, and hires top talent while managing end-to-end recruitment pipelines and stakeholder alignment.',
    isActive: true,
  },
  {
    role_id: 'role_b2b_account_executive',
    title: 'B2B Account Executive (Sales)',
    track: TRACKS.NON_TECHNICAL,
    jobFamily: JOB_FAMILIES.SALES_AND_BUSINESS_DEV.id,
    jobFamilyName: JOB_FAMILIES.SALES_AND_BUSINESS_DEV.name,
    skills: ['Enterprise Prospecting', 'Solution Selling', 'Pipeline Management', 'Objection Handling', 'Contract Closing', 'Salesforce CRM'],
    description: 'Drives commercial revenue growth through qualified B2B client acquisition, product demos, negotiations, and contract closes.',
    isActive: true,
  },
  {
    role_id: 'role_business_development_rep',
    title: 'Business Development Representative (BDR/SDR)',
    track: TRACKS.NON_TECHNICAL,
    jobFamily: JOB_FAMILIES.SALES_AND_BUSINESS_DEV.id,
    jobFamilyName: JOB_FAMILIES.SALES_AND_BUSINESS_DEV.name,
    skills: ['Cold Outreach', 'Lead Qualification', 'Email Sequences', 'CRM Management', 'Discovery Calls', 'HubSpot'],
    description: 'Identifies prospective client accounts, initiates cold outreach, qualifies buyer interest, and books sales opportunities.',
    isActive: true,
  },
  {
    role_id: 'role_digital_marketing_specialist',
    title: 'Digital Marketing Specialist',
    track: TRACKS.NON_TECHNICAL,
    jobFamily: JOB_FAMILIES.MARKETING.id,
    jobFamilyName: JOB_FAMILIES.MARKETING.name,
    skills: ['SEO', 'SEM / Google Ads', 'Content Strategy', 'Social Media Marketing', 'Google Analytics', 'A/B Testing'],
    description: 'Executes multichannel digital marketing campaigns, optimizes organic search rankings, and drives user acquisition.',
    isActive: true,
  },
  {
    role_id: 'role_growth_marketing_manager',
    title: 'Growth Marketing Manager',
    track: TRACKS.NON_TECHNICAL,
    jobFamily: JOB_FAMILIES.MARKETING.id,
    jobFamilyName: JOB_FAMILIES.MARKETING.name,
    skills: ['CAC / LTV Optimization', 'Funnel Conversion', 'Paid Acquisition', 'Email Automation', 'Marketing Analytics', 'Retention Strategy'],
    description: 'Analyzes user conversion funnels, runs growth experiments, optimizes acquisition costs, and scales product adoption.',
    isActive: true,
  },
  {
    role_id: 'role_financial_analyst',
    title: 'Financial Analyst',
    track: TRACKS.NON_TECHNICAL,
    jobFamily: JOB_FAMILIES.FINANCE_AND_ACCOUNTING.id,
    jobFamilyName: JOB_FAMILIES.FINANCE_AND_ACCOUNTING.name,
    skills: ['Financial Modeling', 'Budgeting & Forecasting', 'Variance Analysis', 'Advanced Excel', 'P&L Reporting', 'Valuation'],
    description: 'Builds financial models, analyzes operating variance against corporate budgets, and forecasts cash flow projections.',
    isActive: true,
  },
  {
    role_id: 'role_corporate_accountant',
    title: 'Corporate Accountant',
    track: TRACKS.NON_TECHNICAL,
    jobFamily: JOB_FAMILIES.FINANCE_AND_ACCOUNTING.id,
    jobFamilyName: JOB_FAMILIES.FINANCE_AND_ACCOUNTING.name,
    skills: ['General Ledger', 'Month-End Close', 'GAAP', 'Accounts Payable & Receivable', 'Tax Compliance', 'QuickBooks / NetSuite'],
    description: 'Manages ledger reconciliations, prepares balance sheet audits, executes month-end closes, and verifies statutory compliance.',
    isActive: true,
  },
  {
    role_id: 'role_operations_specialist',
    title: 'Operations Specialist',
    track: TRACKS.NON_TECHNICAL,
    jobFamily: JOB_FAMILIES.OPERATIONS.id,
    jobFamilyName: JOB_FAMILIES.OPERATIONS.name,
    skills: ['Process Optimization', 'Vendor Management', 'Logistics', 'SLA Tracking', 'Cross-Functional Coordination', 'Workflow Automation'],
    description: 'Streams operational bottlenecks, oversees vendor contracts, audits SLA adherence, and optimizes corporate workflows.',
    isActive: true,
  },
  {
    role_id: 'role_business_analyst',
    title: 'Business Analyst',
    track: TRACKS.NON_TECHNICAL,
    jobFamily: JOB_FAMILIES.BUSINESS_ANALYSIS.id,
    jobFamilyName: JOB_FAMILIES.BUSINESS_ANALYSIS.name,
    skills: ['Requirements Elicitation', 'BRD & FRD Documentation', 'BPMN / Flowcharts', 'Stakeholder Management', 'User Stories', 'Agile/Scrum'],
    description: 'Translates executive business needs into functional engineering requirements, process diagrams, and acceptance criteria.',
    isActive: true,
  },
  {
    role_id: 'role_project_manager',
    title: 'Project Manager (PMO)',
    track: TRACKS.NON_TECHNICAL,
    jobFamily: JOB_FAMILIES.PROJECT_MANAGEMENT.id,
    jobFamilyName: JOB_FAMILIES.PROJECT_MANAGEMENT.name,
    skills: ['Agile / Scrum', 'Project Scheduling', 'Risk Mitigation', 'Resource Allocation', 'Jira / Asana', 'Budget Management'],
    description: 'Leads cross-functional project teams, monitors scope and timelines, removes delivery blockers, and communicates status.',
    isActive: true,
  },
  {
    role_id: 'role_customer_success_manager',
    title: 'Customer Success Manager (CSM)',
    track: TRACKS.NON_TECHNICAL,
    jobFamily: JOB_FAMILIES.CUSTOMER_SUPPORT.id,
    jobFamilyName: JOB_FAMILIES.CUSTOMER_SUPPORT.name,
    skills: ['Client Onboarding', 'Churn Reduction', 'Account Renewals', 'CSAT / NPS', 'Zendesk', 'Relationship Management'],
    description: 'Partners with key accounts to drive product adoption, secure renewal contracts, mitigate churn risks, and maximize client ROI.',
    isActive: true,
  },
  {
    role_id: 'role_executive_assistant',
    title: 'Executive Assistant / Office Admin',
    track: TRACKS.NON_TECHNICAL,
    jobFamily: JOB_FAMILIES.ADMINISTRATION.id,
    jobFamilyName: JOB_FAMILIES.ADMINISTRATION.name,
    skills: ['Calendar Management', 'Executive Communication', 'Travel Logistics', 'Confidential Records', 'Meeting Minutes', 'Expense Reports'],
    description: 'Provides high-level operational support to executive leadership, coordinates complex schedules, and facilitates company events.',
    isActive: true,
  },
  {
    role_id: 'role_operations_manager',
    title: 'Operations Manager',
    track: TRACKS.NON_TECHNICAL,
    jobFamily: JOB_FAMILIES.MANAGEMENT.id,
    jobFamilyName: JOB_FAMILIES.MANAGEMENT.name,
    skills: ['Team Leadership', 'KPI Management', 'Operational Strategy', 'Budget Governance', 'Change Management', 'Continuous Improvement'],
    description: 'Directs day-to-day department operations, mentors team supervisors, aligns departmental goals with business strategy, and manages P&L.',
    isActive: true,
  },
]);

/**
 * Fast lookup dictionaries
 */
const ROLE_MAP = Object.freeze(
  new Map(ROLES.map((r) => [r.role_id, r]))
);

const ROLE_BY_TITLE_MAP = Object.freeze(
  new Map(ROLES.map((r) => [r.title.toLowerCase().trim(), r]))
);

/**
 * Helper: Find role by ID or Title (case-insensitive)
 */
function findRole(roleIdOrTitle) {
  if (!roleIdOrTitle || typeof roleIdOrTitle !== 'string') return null;
  const trimmed = roleIdOrTitle.trim();
  if (ROLE_MAP.has(trimmed)) {
    return ROLE_MAP.get(trimmed);
  }
  const lower = trimmed.toLowerCase();
  if (ROLE_BY_TITLE_MAP.has(lower)) {
    return ROLE_BY_TITLE_MAP.get(lower);
  }
  return null;
}

/**
 * Helper: Validate candidate track, role, and experience selection
 *
 * @param {object} params
 * @param {string} [params.track] - 'TECHNICAL' | 'NON_TECHNICAL' | 'UNSPECIFIED'
 * @param {string} [params.roleId] - e.g. 'role_swe_fullstack'
 * @param {string} [params.roleTitle] - e.g. 'Full Stack Developer'
 * @param {string} [params.customRoleTitle] - e.g. 'Solutions Architect Lead'
 * @param {string} [params.jobFamily] - e.g. 'software_development' or 'Software Development'
 * @param {string} [params.experienceLevel] - 'FRESHER' | 'ENTRY_LEVEL' | 'EXPERIENCED' | 'SENIOR' | 'LEADERSHIP' | 'UNSPECIFIED'
 * @param {number} [params.yearsOfExperience]
 * @param {string} [params.currentStatus]
 * @returns {{ isValid: boolean, error?: string, normalizedRole?: object, isCustomRole?: boolean, targetRoleId?: string|null, targetRole?: string, customRoleTitle?: string }}
 */
function validateTaxonomySelection({
  track,
  roleId,
  roleTitle,
  customRoleTitle,
  jobFamily,
  experienceLevel,
  yearsOfExperience,
  currentStatus,
}) {
  // 1. Validate Track if provided
  const validTracks = [TRACKS.TECHNICAL, TRACKS.NON_TECHNICAL, TRACKS.UNSPECIFIED];
  if (track && !validTracks.includes(track)) {
    return {
      isValid: false,
      error: `Invalid professional track "${track}". Must be one of: ${validTracks.join(', ')}`,
    };
  }

  // 2. Validate Experience Level if provided
  if (experienceLevel) {
    const validLevels = Object.keys(EXPERIENCE_LEVELS);
    if (!validLevels.includes(experienceLevel)) {
      return {
        isValid: false,
        error: `Invalid experience level "${experienceLevel}". Must be one of: ${validLevels.join(', ')}`,
      };
    }
  }

  // 3. Validate Job Family if provided
  let normalizedJobFamily = null;
  if (jobFamily !== undefined && jobFamily !== null && String(jobFamily).trim().length > 0) {
    const trimmedFamily = String(jobFamily).trim().toLowerCase();
    const familyObj = Object.values(JOB_FAMILIES).find(
      (f) =>
        f.id.toLowerCase() === trimmedFamily ||
        f.name.toLowerCase() === trimmedFamily ||
        (Array.isArray(f.aliases) && f.aliases.some((a) => a.toLowerCase() === trimmedFamily))
    );

    if (!familyObj) {
      return {
        isValid: false,
        error: `Unrecognized job family "${jobFamily}". Please select a valid job family from the taxonomy.`,
      };
    }

    if (track && track !== TRACKS.UNSPECIFIED && familyObj.track !== track) {
      return {
        isValid: false,
        error: `Job family "${familyObj.name}" belongs to the ${familyObj.track} track, which is incompatible with selected track "${track}".`,
      };
    }

    normalizedJobFamily = familyObj.id;
  }

  // 4. Validate Canonical vs Custom Role
  let isCustomRole = false;
  let targetRoleId = null;
  let targetRole = '';
  let finalCustomRoleTitle = '';
  let matchedRole = null;

  const rawRoleId = roleId ? String(roleId).trim() : '';
  const rawRoleTitle = (roleTitle || customRoleTitle || '').trim();

  if (rawRoleId) {
    // Explicit canonical role ID supplied
    matchedRole = findRole(rawRoleId);
    if (!matchedRole) {
      return {
        isValid: false,
        error: `Unrecognized canonical role ID "${rawRoleId}". Please select a valid role from the taxonomy.`,
      };
    }

    // Verify track compatibility
    if (track && track !== TRACKS.UNSPECIFIED && matchedRole.track !== track) {
      return {
        isValid: false,
        error: `Role "${matchedRole.title}" belongs to the ${matchedRole.track} track, which is incompatible with selected track "${track}".`,
      };
    }

    targetRoleId = matchedRole.role_id;
    targetRole = matchedRole.title;
    finalCustomRoleTitle = '';
    isCustomRole = false;
  } else if (rawRoleTitle) {
    // No canonical role ID provided — evaluate title
    if (rawRoleTitle.length < 2 || rawRoleTitle.length > 100) {
      return {
        isValid: false,
        error: 'Role title must be between 2 and 100 characters in length.',
      };
    }

    if (
      /[<>{}\\]/.test(rawRoleTitle) ||
      /<[^>]*>/i.test(rawRoleTitle) ||
      /\bon\w+\s*=/i.test(rawRoleTitle) ||
      /(javascript|data|vbscript):/i.test(rawRoleTitle)
    ) {
      return {
        isValid: false,
        error: 'Role title contains prohibited characters or potentially malicious script markup.',
      };
    }

    // Check if the title matches a known canonical role
    const canonicalMatch = findRole(rawRoleTitle);
    if (canonicalMatch) {
      if (track && track !== TRACKS.UNSPECIFIED && canonicalMatch.track !== track) {
        return {
          isValid: false,
          error: `Role "${canonicalMatch.title}" belongs to the ${canonicalMatch.track} track, which is incompatible with selected track "${track}".`,
        };
      }
      matchedRole = canonicalMatch;
      targetRoleId = canonicalMatch.role_id;
      targetRole = canonicalMatch.title;
      finalCustomRoleTitle = '';
      isCustomRole = false;
    } else {
      // True Custom Role: Canonical ID MUST be null, title stored separately
      isCustomRole = true;
      targetRoleId = null;
      targetRole = rawRoleTitle;
      finalCustomRoleTitle = rawRoleTitle;
      matchedRole = null;
    }
  }

  // 5. Validate Current Professional Status if provided
  let normalizedCurrentStatus = null;
  if (currentStatus !== undefined && currentStatus !== null && String(currentStatus).trim().length > 0) {
    const trimmedStatus = String(currentStatus).trim();
    if (trimmedStatus.length > 100) {
      return {
        isValid: false,
        error: 'Current professional status cannot exceed 100 characters.',
      };
    }
    const resolved = resolveCurrentStatus(trimmedStatus);
    if (!resolved) {
      return {
        isValid: false,
        error: `Invalid current professional status "${trimmedStatus}". Please select a recognized status.`,
      };
    }
    normalizedCurrentStatus = resolved.id;
  }

  // 6. Validate Years of Experience
  if (yearsOfExperience !== undefined && yearsOfExperience !== null && yearsOfExperience !== '') {
    const yoe = Number(yearsOfExperience);
    if (isNaN(yoe) || yoe < 0 || yoe > 60) {
      return {
        isValid: false,
        error: 'yearsOfExperience must be a valid number between 0 and 60.',
      };
    }
  }

  return {
    isValid: true,
    normalizedRole: matchedRole,
    isCustomRole,
    targetRoleId,
    targetRole,
    customRoleTitle: finalCustomRoleTitle,
    jobFamily: normalizedJobFamily,
    currentStatus: normalizedCurrentStatus,
  };
}

/**
 * Returns full taxonomy hierarchy for frontend consumption
 */
function getTaxonomyData() {
  const uniqueFamilies = Array.from(
    new Map(Object.values(JOB_FAMILIES).map((f) => [f.id, f])).values()
  );

  return {
    tracks: [
      { id: TRACKS.TECHNICAL, name: 'Technical', description: 'Engineering, software, data, security, and cloud technologies' },
      { id: TRACKS.NON_TECHNICAL, name: 'Non-Technical', description: 'Sales, marketing, HR, finance, business analysis, and operations' },
    ],
    experienceLevels: Object.values(EXPERIENCE_LEVELS),
    currentStatuses: Object.values(CURRENT_PROFESSIONAL_STATUSES),
    jobFamilies: uniqueFamilies,
    roles: ROLES.filter((r) => r.isActive),
  };
}

/**
 * Resolves role-aware and experience-aware domain recommendations.
 * Ensures:
 * - Software Engineer -> Coding, data structures, and system design preparation.
 * - Sales -> Pitching, objection handling, B2B negotiation, and stakeholder management.
 * - HR -> Talent acquisition, employee relations, STAR scenarios, and policy compliance.
 * - Finance -> Financial analysis, DCF valuation, variance analysis, and business cases.
 * - Senior / Leadership Non-Tech -> Organizational strategy, people leadership, and budget governance (never technical system architecture).
 */
function getDomainFocusRecommendations(profile = {}) {
  const track = profile?.careerTrack || 'TECHNICAL';
  const level = profile?.experienceLevel || 'ENTRY_LEVEL';
  const roleStr = `${profile?.targetRoleId || ''} ${profile?.targetRole || ''} ${profile?.customRoleTitle || ''} ${profile?.functionalDomain || ''}`.toLowerCase();
  const isSenior = level === 'SENIOR';
  const isLeadership = level === 'LEADERSHIP';
  const isSeniorOrLead = isSenior || isLeadership;

  if (track === 'NON_TECHNICAL') {
    // 1. Sales & Business Development
    if (
      roleStr.includes('sales') ||
      roleStr.includes('bdr') ||
      roleStr.includes('sdr') ||
      roleStr.includes('account executive') ||
      roleStr.includes('business development')
    ) {
      return {
        domainTitle: 'Sales & Revenue Intelligence',
        primaryRecommendation: isLeadership
          ? 'Enterprise Revenue Strategy, Go-To-Market Alignment & Executive Forecasting'
          : isSenior
          ? 'Complex Enterprise Deal Closing, Multi-Stakeholder Influence & High-Stakes Contract Negotiation'
          : 'High-Impact Cold Outreach, Value Pitching & Discovery Objection Handling',
        focusTopics: [
          'Value Proposition Pitching',
          'Objection Handling & Discovery',
          'B2B Stakeholder Negotiation',
          isSeniorOrLead ? 'Pipeline & Revenue Governance' : 'Sales Cadence & CRM Rigor',
        ],
        badge: 'Recommended for Sales',
      };
    }

    // 2. HR & Talent Management
    if (
      roleStr.includes('hr') ||
      roleStr.includes('human resources') ||
      roleStr.includes('talent') ||
      roleStr.includes('people') ||
      roleStr.includes('recruiter')
    ) {
      return {
        domainTitle: 'People & HR Intelligence',
        primaryRecommendation: isLeadership
          ? 'Organizational Culture Strategy, Workforce Planning & Executive Compensation'
          : isSenior
          ? 'Employee Relations Dispute Mediation, Compliance Governance & Retention Architecture'
          : 'Competency-Based Interviewing, Active Sourcing & Candidate Onboarding Experience',
        focusTopics: [
          'Behavioral STAR Evaluation',
          'Talent Sourcing & Interviewing',
          'Employee Relations Mediation',
          isSeniorOrLead ? 'Organizational Design & Policies' : 'HR Documentation & Onboarding',
        ],
        badge: 'Recommended for HR',
      };
    }

    // 3. Finance & Accounting
    if (
      roleStr.includes('finance') ||
      roleStr.includes('financial') ||
      roleStr.includes('account') ||
      roleStr.includes('audit') ||
      roleStr.includes('fp&a')
    ) {
      return {
        domainTitle: 'Corporate Finance & Valuation',
        primaryRecommendation: isLeadership
          ? 'Capital Allocation, Risk Governance, Board-Level M&A & Fiscal Stewardship'
          : isSenior
          ? 'Financial Modeling, DCF Valuation, Variance Analysis & Business Case Defense'
          : 'P&L Variance Analysis, Budget Tracking, Ledger Reconciliation & Financial Statement Basics',
        focusTopics: [
          'Financial Modeling & Forecasting',
          'Business Case Defense',
          'P&L & Cash Flow Analysis',
          isSeniorOrLead ? 'Capital Allocation Strategy' : 'Financial Statement Analysis',
        ],
        badge: 'Recommended for Finance',
      };
    }

    // 4. Marketing & Growth
    if (roleStr.includes('market') || roleStr.includes('growth') || roleStr.includes('seo') || roleStr.includes('brand')) {
      return {
        domainTitle: 'Growth & Brand Marketing',
        primaryRecommendation: isLeadership
          ? 'Omnichannel Brand Governance, Global CAC/LTV Strategy & Attribution Strategy'
          : isSenior
          ? 'Performance Marketing Optimization, Campaign ROI Attribution & Multi-Channel Scaling'
          : 'Content Funnel Building, Social Growth Mechanics & SEO Analytics',
        focusTopics: [
          'Campaign Strategy & Positioning',
          'CAC, LTV & Funnel Analytics',
          'Audience Persona Segmentation',
          isSeniorOrLead ? 'Brand Governance & Attribution' : 'Content & SEO Performance',
        ],
        badge: 'Recommended for Marketing',
      };
    }

    // 5. General Non-Technical (Operations / Business Strategy / Leadership)
    return {
      domainTitle: 'Business & Operations Leadership',
      primaryRecommendation: isLeadership
        ? 'Organizational Strategy, People Management & Executive Cross-Departmental Governance'
        : isSenior
        ? 'Domain-Specific Strategic Decision-Making, Stakeholder Alignment & Operational Efficiency'
        : 'Structured Problem Solving, Cross-Functional Communication & Project Execution',
      focusTopics: [
        'Stakeholder Negotiation & Alignment',
        'Situational Judgment (STAR)',
        'Operational Efficiency & SLAs',
        isSeniorOrLead ? 'Executive Organizational Strategy' : 'Team Collaboration & Agility',
      ],
      badge: isSeniorOrLead ? 'Executive Leadership' : 'Commercial Operations',
    };
  }

  // TECHNICAL TRACK
  // 1. Software Engineering (Full Stack, Frontend, Backend)
  if (
    roleStr.includes('develop') ||
    roleStr.includes('software') ||
    roleStr.includes('engineer') ||
    roleStr.includes('fullstack') ||
    roleStr.includes('frontend') ||
    roleStr.includes('backend')
  ) {
    return {
      domainTitle: 'Software Engineering & Architecture',
      primaryRecommendation: isLeadership
        ? 'Engineering Organization Architecture, Tech Debt Governance & Platform Roadmapping'
        : isSenior
        ? 'Distributed Systems Architecture, High Scalability, Concurrency Tradeoffs & Resiliency'
        : 'Algorithms, Data Structures, Framework Architecture & Clean Modular Code',
      focusTopics: [
        'Coding & Algorithmic Problem Solving',
        isSeniorOrLead ? 'Distributed System Design' : 'REST/GraphQL API Architecture',
        'Database Schema & Caching Tradeoffs',
        isSeniorOrLead ? 'Technical Mentorship & Resilience' : 'Object-Oriented & Clean Code',
      ],
      badge: 'Software Engineering',
    };
  }

  // 2. Data & AI / Machine Learning
  if (
    roleStr.includes('data') ||
    roleStr.includes('machine learning') ||
    roleStr.includes('ai') ||
    roleStr.includes('ml') ||
    roleStr.includes('analytics')
  ) {
    return {
      domainTitle: 'Data Engineering & Applied AI',
      primaryRecommendation: isLeadership
        ? 'Enterprise Data Architecture, AI Governance & MLOps Infrastructure Strategy'
        : isSenior
        ? 'Distributed ETL Pipelines, Big Data Partitioning, Model Productionization & LLMOps'
        : 'SQL Modeling, Exploratory Data Analysis, Feature Engineering & Core ML Algorithms',
      focusTopics: [
        'SQL & Pipeline Data Modeling',
        'Machine Learning & Feature Engineering',
        isSeniorOrLead ? 'Large-Scale Distributed Systems' : 'Data Transformation & Analytics',
        'Model Validation & Metrics Defense',
      ],
      badge: 'Data & AI',
    };
  }

  // 3. Cloud / DevOps / Infrastructure
  if (
    roleStr.includes('cloud') ||
    roleStr.includes('devops') ||
    roleStr.includes('security') ||
    roleStr.includes('sre') ||
    roleStr.includes('infrastructure')
  ) {
    return {
      domainTitle: 'Cloud, Infrastructure & SRE',
      primaryRecommendation: isLeadership
        ? 'Zero-Trust Cloud Architecture, Enterprise Security Posture & Disaster Recovery Strategy'
        : isSenior
        ? 'Kubernetes Orchestration, Multi-Cloud Reliability, IaC (Terraform) & Incident Command'
        : 'CI/CD Pipelines, Containerization (Docker), Linux Systems & Observability',
      focusTopics: [
        'Infrastructure as Code & CI/CD',
        'Cloud Security & Access Policies',
        isSeniorOrLead ? 'Kubernetes & Service Mesh' : 'Containerization & Networking',
        'High-Availability & SRE Incident Posture',
      ],
      badge: 'Cloud & Infrastructure',
    };
  }

  // 4. General Technical
  return {
    domainTitle: 'Technical Engineering Mastery',
    primaryRecommendation: isSeniorOrLead
      ? 'Systems Scalability, Architectural Tradeoffs & Engineering Leadership'
      : 'Technical Problem Solving, Data Structures & Practical Coding Exercises',
    focusTopics: [
      'Technical Mock Interview',
      'Architecture & Design Patterns',
      'Algorithmic Problem Solving',
      'Cross-Team Technical Communication',
    ],
    badge: 'Technical Practice',
  };
}

module.exports = {
  TRACKS,
  CURRENT_PROFESSIONAL_STATUSES,
  resolveCurrentStatus,
  EXPERIENCE_LEVELS,
  resolveExperienceTierFromYears,
  JOB_FAMILIES,
  ROLES,
  findRole,
  validateTaxonomySelection,
  getTaxonomyData,
  getDomainFocusRecommendations,
};
