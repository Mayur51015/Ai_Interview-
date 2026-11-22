/**
 * interviewRubrics.js — Configurable, dimensioned evaluation rubrics for interview questions.
 *
 * Enforces:
 * - Domain-specific rubrics for Technical, DSA, System Design, Behavioral, Situational,
 *   HR, Sales, Finance, Marketing, Operations, and Leadership interview modalities.
 * - Strict fixed criterion weights that sum to exactly 1.0 and cannot be altered by LLM outputs.
 * - Clear scoring definitions (0-10) for each dimension to guide consistent evaluation.
 * - Role-aware and track-aware rubric resolution across all 26 canonical modalities.
 */

const RUBRIC_TYPES = {
  TECHNICAL: 'technical',
  DSA: 'dsa',
  SYSTEM_DESIGN: 'system_design',
  BEHAVIORAL: 'behavioral',
  SITUATIONAL: 'situational',
  HR: 'hr',
  SALES: 'sales',
  FINANCE: 'finance',
  MARKETING: 'marketing',
  OPERATIONS: 'operations',
  LEADERSHIP: 'leadership',
  BUSINESS_ANALYSIS: 'business_analysis',
  PROJECT_MANAGEMENT: 'project_management',
  CUSTOMER_SUCCESS: 'customer_success',
  ACCOUNTING_PRINCIPLES: 'accounting_principles',
  CYBERSECURITY: 'cybersecurity',
  DATA_ANALYTICS: 'data_analytics',
};

const RUBRIC_DEFINITIONS = {
  // ── 1. TECHNICAL COMPETENCE (Core Engineering, Web, Backend, Cloud, ML, Security) ──
  [RUBRIC_TYPES.TECHNICAL]: {
    id: RUBRIC_TYPES.TECHNICAL,
    name: 'Technical Competence Rubric',
    description: 'Evaluates engineering accuracy, conceptual depth, problem-solving, and implementation reality.',
    criteria: [
      {
        id: 'technicalCorrectness',
        label: 'Technical Correctness',
        weight: 0.30,
        description: 'Factual accuracy, precision, correct syntax/APIs, and absence of flawed assertions.',
        scoringGuide: {
          excellent: 'Accurate technical details, correct terminology, zero factual or mechanical errors.',
          adequate: 'Mostly accurate with minor imprecisions that do not invalidate the overall solution.',
          poor: 'Significant factual inaccuracies, incorrect principles, or false claims.',
        },
      },
      {
        id: 'conceptualUnderstanding',
        label: 'Conceptual Understanding',
        weight: 0.25,
        description: 'Grasp of the underlying mechanics, principles, and "why" behind the technology or approach.',
        scoringGuide: {
          excellent: 'Explains internal workings, memory/concurrency models, and foundational design reasons.',
          adequate: 'Explains what it does but shows shallow awareness of how or why it works under the hood.',
          poor: 'Superficial buzzword usage without demonstrating comprehension of the core concept.',
        },
      },
      {
        id: 'practicalApplication',
        label: 'Practical Application',
        weight: 0.15,
        description: 'Contextualization with real-world scenarios, production considerations, edge cases, and best practices.',
        scoringGuide: {
          excellent: 'References practical use cases, error handling, performance implications, and edge cases.',
          adequate: 'Mentions basic use case without addressing edge cases, security, or performance limits.',
          poor: 'Purely theoretical recitation disconnected from actual software development practice.',
        },
      },
      {
        id: 'problemSolving',
        label: 'Problem-Solving & Trade-offs',
        weight: 0.15,
        description: 'Analytical decomposition, comparison of alternative approaches, and justification of decisions.',
        scoringGuide: {
          excellent: 'Identifies trade-offs (e.g. latency vs memory, simplicity vs flexibility) and justifies choices.',
          adequate: 'Reaches a working solution but fails to compare alternatives or discuss trade-offs.',
          poor: 'Rigid, non-analytical approach without reasoned decision-making.',
        },
      },
      {
        id: 'clarityOfExplanation',
        label: 'Clarity of Explanation',
        weight: 0.15,
        description: 'Structured articulation, concise communication, logical progression, and accessible phrasing.',
        scoringGuide: {
          excellent: 'Clear structure, concise points, easy to follow, and appropriate technical depth.',
          adequate: 'Understandable but slightly unstructured, rambling, or occasionally ambiguous.',
          poor: 'Disorganized, confusing, contradictory, or excessively convoluted.',
        },
      },
    ],
  },

  // ── 2. DATA STRUCTURES & ALGORITHMS (DSA, Code Explain) ──
  [RUBRIC_TYPES.DSA]: {
    id: RUBRIC_TYPES.DSA,
    name: 'Data Structures & Algorithms Rubric',
    description: 'Evaluates algorithmic correctness, time/space complexity optimization, edge cases, and problem decomposition.',
    criteria: [
      {
        id: 'algorithmicCorrectness',
        label: 'Algorithmic Correctness & Logic',
        weight: 0.30,
        description: 'Sound algorithmic design, correct pointer/index manipulation, termination, and mathematical correctness.',
        scoringGuide: {
          excellent: 'Flawless logic, optimal algorithm choice, proper invariants, and zero logical bugs.',
          adequate: 'Working algorithm with minor suboptimal steps or slightly convoluted logic.',
          poor: 'Fundamentally flawed approach, infinite loops, or failure to solve the core problem.',
        },
      },
      {
        id: 'complexityAndOptimization',
        label: 'Complexity Analysis & Optimization',
        weight: 0.25,
        description: 'Rigorous Big-O time and space complexity evaluation and trade-off optimization.',
        scoringGuide: {
          excellent: 'Accurately derives worst/average/best case time and space complexity, achieving optimal bounds.',
          adequate: 'Correct asymptotic notation with minor errors in auxiliary space or constant factor analysis.',
          poor: 'Incorrect complexity analysis or oblivious to exponential/polynomial bottlenecks.',
        },
      },
      {
        id: 'edgeCaseHandling',
        label: 'Edge Case & Boundary Handling',
        weight: 0.15,
        description: 'Anticipation and handling of boundary conditions (empty, single-element, duplicates, overflow, negatives).',
        scoringGuide: {
          excellent: 'Proactively identifies and elegantly handles all boundary and extreme edge cases.',
          adequate: 'Handles common cases but overlooks non-obvious boundary conditions.',
          poor: 'Ignores edge cases; algorithm crashes on empty or boundary inputs.',
        },
      },
      {
        id: 'problemDecomposition',
        label: 'Problem Decomposition & Data Structures',
        weight: 0.15,
        description: 'Selection of optimal data structures and modular step-by-step problem breakdown.',
        scoringGuide: {
          excellent: 'Justifies data structure selection (heap, trie, map, graph) and decomposes into clean subproblems.',
          adequate: 'Uses standard data structures adequately without deep justification of alternatives.',
          poor: 'Arbitrary or inefficient data structure selection that impedes problem resolution.',
        },
      },
      {
        id: 'clarityOfExplanation',
        label: 'Explanation & Code Walkthrough',
        weight: 0.15,
        description: 'Clear walkthrough of algorithm state, dry-run tracing with example inputs, and readable expression.',
        scoringGuide: {
          excellent: 'Crystal-clear trace with sample inputs, crisp explanation of invariants, and concise communication.',
          adequate: 'Followable explanation with occasional skips in execution steps.',
          poor: 'Muddled, hard to follow, cannot clearly trace variable state across iterations.',
        },
      },
    ],
  },

  // ── 3. SYSTEM DESIGN & ARCHITECTURE ──
  [RUBRIC_TYPES.SYSTEM_DESIGN]: {
    id: RUBRIC_TYPES.SYSTEM_DESIGN,
    name: 'System Design & Architecture Rubric',
    description: 'Evaluates distributed systems architecture, scalability, reliability, and engineering trade-offs.',
    criteria: [
      {
        id: 'architecturalSoundness',
        label: 'Architectural Soundness',
        weight: 0.30,
        description: 'Appropriate high-level architecture, component separation, data flow, and modern design patterns.',
        scoringGuide: {
          excellent: 'Scalable, decoupled microservices/modular architecture with optimal tech stack choices.',
          adequate: 'Feasible architecture with some monolithic bottlenecks or unaddressed coupling.',
          poor: 'Fundamentally flawed design incapable of fulfilling scale or functional requirements.',
        },
      },
      {
        id: 'requirementsAndTradeoffs',
        label: 'Requirements & Trade-off Analysis',
        weight: 0.25,
        description: 'Clarifying functional/non-functional requirements, applying CAP theorem, and balancing latency vs throughput.',
        scoringGuide: {
          excellent: 'Explicitly calculates scale (QPS, storage, bandwidth) and rigorously evaluates trade-offs.',
          adequate: 'Averages through scale assumptions without deep trade-off analysis.',
          poor: 'Ignores scale constraints, bottlenecks, or trade-offs entirely.',
        },
      },
      {
        id: 'dataModelingAndFlow',
        label: 'Data Modeling & Storage Flow',
        weight: 0.15,
        description: 'Database paradigm selection (SQL vs NoSQL), schema modeling, caching, and query patterns.',
        scoringGuide: {
          excellent: 'Sound schema design, partitioning/sharding strategy, and multi-tier caching (Redis/CDN).',
          adequate: 'Generic database selection with basic tables and queries.',
          poor: 'Inappropriate database choice causing severe bottlenecks or data loss risk.',
        },
      },
      {
        id: 'reliabilityAndFaultTolerance',
        label: 'Reliability & Fault Tolerance',
        weight: 0.15,
        description: 'Resilience against node failures, replication, circuit breaking, idempotency, and disaster recovery.',
        scoringGuide: {
          excellent: 'High availability design with automatic failover, replication, rate limiting, and zero single points of failure.',
          adequate: 'Mentions backups and load balancers without addressing split-brain or network partitions.',
          poor: 'Single point of failure throughout the system with no recovery strategy.',
        },
      },
      {
        id: 'clarityOfExplanation',
        label: 'Clarity of Explanation & Communication',
        weight: 0.15,
        description: 'Systematic presentation, logical flow from requirements to deep dives, and clear mental diagramming.',
        scoringGuide: {
          excellent: 'Clear top-down progression, methodical deep dives, and precise architectural terminology.',
          adequate: 'Reasonable explanation with occasional confusion in data flow progression.',
          poor: 'Chaotic, unstructured jumping between random components.',
        },
      },
    ],
  },

  // ── 4. HR & TALENT MANAGEMENT (HR Recruitment, Employee Relations) ──
  [RUBRIC_TYPES.HR]: {
    id: RUBRIC_TYPES.HR,
    name: 'Human Resources & People Operations Rubric',
    description: 'Evaluates recruitment strategy, employee relations, dispute resolution, compliance, and empathetic communication.',
    criteria: [
      {
        id: 'talentAndSourcingKnowledge',
        label: 'Talent Sourcing & Recruitment Strategy',
        weight: 0.25,
        description: 'Candidate sourcing channels, pipeline building, employer branding, structured interviewing, and talent funnel design.',
        scoringGuide: {
          excellent: 'Multi-channel proactive sourcing, passive talent engagement, competency rubrics, and data-backed funnel metrics.',
          adequate: 'Standard recruitment methods (job boards, basic screening) with generic sourcing plans.',
          poor: 'Unrealistic or passive recruitment approach lacking sourcing awareness or funnel mechanics.',
        },
      },
      {
        id: 'employeeRelationsAndDispute',
        label: 'Employee Relations & Dispute Resolution',
        weight: 0.25,
        description: 'Impartial workplace investigation, conflict de-escalation, mediation, empathy, and fair resolution frameworks.',
        scoringGuide: {
          excellent: 'Structured investigative protocol, neutral documentation, psychological safety, and balanced conflict mediation.',
          adequate: 'Understands basic mediation steps but lacks depth in documentation or root-cause resolution.',
          poor: 'Biased, escalatory, or dismissive approach that creates workplace liability.',
        },
      },
      {
        id: 'complianceAndPolicyJudgment',
        label: 'HR Compliance & Policy Judgment',
        weight: 0.20,
        description: 'Understanding of labor law principles, workplace policies, confidentiality, equity, and organizational standards.',
        scoringGuide: {
          excellent: 'Accurate navigation of compliance standards (labor laws, equal opportunity, harassment policies, privacy).',
          adequate: 'Awareness of standard HR policies with minor vagueness on compliance risk boundaries.',
          poor: 'Suggests illegal, discriminatory, or non-compliant actions that expose the company to legal liability.',
        },
      },
      {
        id: 'empathyAndCommunication',
        label: 'Empathy & Interpersonal Communication',
        weight: 0.15,
        description: 'Diplomatic phrasing, emotional intelligence, active listening, and constructive stakeholder communication.',
        scoringGuide: {
          excellent: 'High emotional intelligence, empathetic framing, articulate and tactful delivery.',
          adequate: 'Professional and courteous communication with standard conversational skills.',
          poor: 'Insensitive, defensive, robotic, or abrasive communication style.',
        },
      },
      {
        id: 'organizationalImpact',
        label: 'Organizational Impact & Retention',
        weight: 0.15,
        description: 'Retention strategies, company culture stewardship, cross-departmental alignment, and performance management.',
        scoringGuide: {
          excellent: 'Connects individual HR initiatives to broader employee retention, engagement, and company growth goals.',
          adequate: 'Executes transactional HR tasks adequately without strong linkage to organizational retention.',
          poor: 'Short-sighted focus that ignores broader team morale or systemic company impact.',
        },
      },
    ],
  },

  // ── 5. SALES & BUSINESS DEVELOPMENT (Sales Pitch, Negotiation, Customer Success) ──
  [RUBRIC_TYPES.SALES]: {
    id: RUBRIC_TYPES.SALES,
    name: 'Sales, Negotiation & Revenue Rubric',
    description: 'Evaluates prospect discovery, value proposition articulation, objection handling, commercial awareness, and closing strategy.',
    criteria: [
      {
        id: 'prospectDiscovery',
        label: 'Prospect Discovery & Pain Point Extraction',
        weight: 0.25,
        description: 'Asking consultative questions, extracting business pain points, understanding budget/decision stakeholders.',
        scoringGuide: {
          excellent: 'Consultative qualification (BANT/MEDDIC), uncovering root business pain and financial impact.',
          adequate: 'Asks standard qualification questions but stays on surface symptoms without uncovering root pain.',
          poor: 'Pitching immediately without diagnosing customer needs or discovering buyer context.',
        },
      },
      {
        id: 'valuePropositionAndPitch',
        label: 'Value Proposition & ROI Articulation',
        weight: 0.25,
        description: 'Translating product features into quantifiable business outcomes, ROI, and competitive differentiation.',
        scoringGuide: {
          excellent: 'Compelling outcome-oriented narrative with quantifiable ROI, tailored customer benefits, and differentiation.',
          adequate: 'Feature-heavy pitch that connects to general benefits but lacks crisp ROI quantification.',
          poor: 'Generic feature recitation with zero relevance to the customer’s business goals.',
        },
      },
      {
        id: 'objectionHandlingAndNegotiation',
        label: 'Objection Handling & Commercial Negotiation',
        weight: 0.20,
        description: 'Addressing pricing, timing, or competitor objections with empathy, reframing, and value-based concession strategies.',
        scoringGuide: {
          excellent: 'Empathetic validation, reframing objections into collaborative solutions, protecting margin without discounting blindly.',
          adequate: 'Addresses objections adequately with standard counter-arguments, but yields easily on price.',
          poor: 'Defensive, argumentative, or caves completely on price and terms at the first pushback.',
        },
      },
      {
        id: 'persuasiveCommunication',
        label: 'Persuasive Communication & Presence',
        weight: 0.15,
        description: 'Confidence, executive presence, active listening, concise delivery, and rapport building.',
        scoringGuide: {
          excellent: 'Command of the conversation, confident active listening, articulate pacing, and natural rapport.',
          adequate: 'Polite and clear communication with standard sales presentation delivery.',
          poor: 'Monopolizing the conversation, nervous rambling, or aggressive tone.',
        },
      },
      {
        id: 'commercialStrategyAndClosing',
        label: 'Commercial Strategy & Closing Execution',
        weight: 0.15,
        description: 'Deal pipeline progression, mutual action plans, champion enablement, and clear closing timelines.',
        scoringGuide: {
          excellent: 'Structured closing framework, mutual action plan, multi-threaded champion enablement, and milestone tracking.',
          adequate: 'Proposes next steps but lacks a rigorous closing timeline or stakeholder alignment plan.',
          poor: 'Vague "hope-based" closing with no clear next steps, timeline, or buyer commitment.',
        },
      },
    ],
  },

  // ── 6. FINANCE & ACCOUNTING (Financial Analysis, Accounting Principles) ──
  [RUBRIC_TYPES.FINANCE]: {
    id: RUBRIC_TYPES.FINANCE,
    name: 'Finance & Accounting Competence Rubric',
    description: 'Evaluates financial knowledge accuracy, quantitative reasoning, risk awareness, valuation, and business interpretation.',
    criteria: [
      {
        id: 'financialKnowledgeAndAccuracy',
        label: 'Financial Knowledge & Accounting Standards',
        weight: 0.30,
        description: 'GAAP/IFRS compliance, financial statement mechanics (P&L, Balance Sheet, Cash Flow), and valuation theory.',
        scoringGuide: {
          excellent: 'Accurate technical mastery of accounting rules (ASC 842, ASC 606), 3-statement links, and valuation models.',
          adequate: 'Sound foundational financial concepts with minor imprecisions in non-standard accounting treatments.',
          poor: 'Incorrect accounting mechanics, misunderstanding debits/credits or cash flow versus accrual.',
        },
      },
      {
        id: 'quantitativeAndAnalyticalReasoning',
        label: 'Quantitative & Analytical Reasoning',
        weight: 0.25,
        description: 'Financial modeling, ratio analysis, variance analysis, sensitivity modeling, and numerical precision.',
        scoringGuide: {
          excellent: 'Methodical financial analysis, sound DCF/WACC calculations, variance isolation, and sensitivity analysis.',
          adequate: 'Performs standard ratio calculations but struggles to connect multiple analytical dimensions.',
          poor: 'Arithmetic errors, flawed formula application, or inability to interpret basic financial ratios.',
        },
      },
      {
        id: 'riskAwarenessAndControls',
        label: 'Risk Awareness & Internal Controls',
        weight: 0.15,
        description: 'Credit/liquidity risk identification, capital structure risks, internal audit controls, and compliance governance.',
        scoringGuide: {
          excellent: 'Proactively identifies financial and operational risks, debt covenant implications, and internal controls.',
          adequate: 'Identifies obvious risks (e.g. liquidity shortage) without addressing mitigations or audit controls.',
          poor: 'Oblivious to risk exposure, fraud potential, or financial downside scenarios.',
        },
      },
      {
        id: 'businessInterpretation',
        label: 'Business Interpretation & Decision Support',
        weight: 0.15,
        description: 'Translating financial metrics and forecasts into actionable executive guidance and commercial strategy.',
        scoringGuide: {
          excellent: 'Translates financial data into strategic business recommendations that guide capital allocation and growth.',
          adequate: 'Reports financial figures accurately but provides minimal strategic operational context.',
          poor: 'Pure data recitation without interpreting business impact or operational meaning.',
        },
      },
      {
        id: 'clarityOfExplanation',
        label: 'Clarity of Financial Communication',
        weight: 0.15,
        description: 'Structured, accessible presentation of financial data to both financial and non-financial stakeholders.',
        scoringGuide: {
          excellent: 'Crystal-clear executive summaries, concise financial commentary, and accessible articulation.',
          adequate: 'Understandable financial narrative with occasional jargon overload or disorganization.',
          poor: 'Confusing, disjointed financial explanation that obscures the underlying business reality.',
        },
      },
    ],
  },

  // ── 7. MARKETING & GROWTH STRATEGY ──
  [RUBRIC_TYPES.MARKETING]: {
    id: RUBRIC_TYPES.MARKETING,
    name: 'Marketing & Growth Strategy Rubric',
    description: 'Evaluates market understanding, audience segmentation, campaign strategy, data-driven decisions, and brand positioning.',
    criteria: [
      {
        id: 'marketAndCustomerInsight',
        label: 'Market & Customer Insight',
        weight: 0.25,
        description: 'ICP definition, demographic/behavioral segmentation, customer journey mapping, and competitor analysis.',
        scoringGuide: {
          excellent: 'Deep ICP empathy, granular segmentation, behavioral insights, and nuanced competitor differentiation.',
          adequate: 'Identifies broad target audience with standard demographic markers.',
          poor: 'Overly generic or inaccurate market assumptions without clear customer segmentation.',
        },
      },
      {
        id: 'strategicThinkingAndCampaign',
        label: 'Strategic Thinking & Campaign Design',
        weight: 0.25,
        description: 'Integrated multi-channel campaign architecture, content strategy, funnel design, and go-to-market execution.',
        scoringGuide: {
          excellent: 'Creative, cohesive multi-channel strategy (paid, organic, lifecycle, PR) with clear conversion funnels.',
          adequate: 'Covers standard channels (e.g. social media ads) without deep funnel integration.',
          poor: 'Disconnected, random marketing tactics lacking unified strategic direction.',
        },
      },
      {
        id: 'dataDrivenDecisionMaking',
        label: 'Data-Driven & Quantitative Analytics',
        weight: 0.20,
        description: 'KPI framework (CAC, LTV, ROAS, churn, conversion rates), A/B testing methodology, and attribution modeling.',
        scoringGuide: {
          excellent: 'Rigorously defines metrics (CAC:LTV ratios, cohort retention), testing frameworks, and attribution models.',
          adequate: 'Mentions common metrics (CTR, impressions) with basic awareness of conversion tracking.',
          poor: 'Vanity metric focus with zero understanding of unit economics or conversion analytics.',
        },
      },
      {
        id: 'brandPositioningAndMessaging',
        label: 'Brand Positioning & Value Messaging',
        weight: 0.15,
        description: 'Value proposition resonance, brand voice consistency, storytelling, and market positioning.',
        scoringGuide: {
          excellent: 'Compelling brand narrative, clear differentiation against market alternatives, and emotional resonance.',
          adequate: 'Clean brand messaging with standard value propositions.',
          poor: 'Bland clichés, inconsistent messaging, or confusing brand identity.',
        },
      },
      {
        id: 'commercialExecution',
        label: 'Commercial Execution & Budget Allocation',
        weight: 0.15,
        description: 'Resource allocation, ROI forecasting, cross-functional sales/product alignment, and timeline stewardship.',
        scoringGuide: {
          excellent: 'Balanced budget allocation across top/mid/bottom funnel with realistic ROI forecasts and sales enablement.',
          adequate: 'Considers budget limits but lacks detailed channel allocation or ROI projection.',
          poor: 'Unrealistic budget expectations or complete disregard for commercial execution feasibility.',
        },
      },
    ],
  },

  // ── 8. OPERATIONS, PROJECT MANAGEMENT & BIZOPS ──
  [RUBRIC_TYPES.OPERATIONS]: {
    id: RUBRIC_TYPES.OPERATIONS,
    name: 'Operations, Project Management & Process Rubric',
    description: 'Evaluates process optimization, operational decision-making, risk identification, resource management, and execution.',
    criteria: [
      {
        id: 'processOptimizationAndEfficiency',
        label: 'Process Optimization & Lean Thinking',
        weight: 0.25,
        description: 'Workflow bottleneck identification, Lean/Six Sigma principles, waste elimination, and throughput improvement.',
        scoringGuide: {
          excellent: 'Systematic workflow mapping, root-cause bottleneck elimination, automation, and Lean waste reduction.',
          adequate: 'Identifies obvious operational delays with basic incremental process adjustments.',
          poor: 'Proposes band-aid solutions that exacerbate process bottlenecks or increase friction.',
        },
      },
      {
        id: 'operationalDecisionMaking',
        label: 'Operational Decision-Making & Prioritization',
        weight: 0.25,
        description: 'Triage under operational constraints, SLA management, pragmatic problem-solving, and decisive execution.',
        scoringGuide: {
          excellent: 'Methodical prioritization (impact vs effort), data-backed triage, SLA compliance, and pragmatic trade-offs.',
          adequate: 'Makes reasonable operational choices but lacks a structured decision framework.',
          poor: 'Paralyzed by constraints, erratic prioritization, or failure to protect core delivery SLAs.',
        },
      },
      {
        id: 'riskAndQualityControl',
        label: 'Risk Identification & Quality Control',
        weight: 0.20,
        description: 'Operational risk assessment, standard operating procedures (SOPs), quality assurance, and contingency planning.',
        scoringGuide: {
          excellent: 'Comprehensive failure-mode analysis, robust SOPs, proactive contingency plans, and audit quality checks.',
          adequate: 'Recognizes operational risks with standard monitoring procedures.',
          poor: 'Ignores operational failure risks, lacks quality checks, or leaves critical single points of failure.',
        },
      },
      {
        id: 'resourceAndCapacityManagement',
        label: 'Resource & Capacity Management',
        weight: 0.15,
        description: 'Capacity forecasting, resource utilization, staffing allocation, vendor management, and budget optimization.',
        scoringGuide: {
          excellent: 'Rigorous capacity modeling, optimal resource utilization, proactive vendor management, and cost control.',
          adequate: 'Allocates resources reasonably for immediate tasks without long-term capacity modeling.',
          poor: 'Mismanages resources, resulting in severe over-allocation, burnout, or budget overruns.',
        },
      },
      {
        id: 'clarityAndStakeholderAlignment',
        label: 'Cross-Functional Alignment & Reporting',
        weight: 0.15,
        description: 'Stakeholder communication, transparent status reporting, change management, and team alignment.',
        scoringGuide: {
          excellent: 'Transparent dashboarding, proactive stakeholder expectation management, and seamless cross-team buy-in.',
          adequate: 'Communicates project status clearly with standard progress updates.',
          poor: 'Siloed operations, poor communication, or surprise delays communicated too late.',
        },
      },
    ],
  },

  // ── 9. EXECUTIVE LEADERSHIP & STRATEGY ──
  [RUBRIC_TYPES.LEADERSHIP]: {
    id: RUBRIC_TYPES.LEADERSHIP,
    name: 'Executive Leadership & Strategic Governance Rubric',
    description: 'Evaluates long-term vision, organizational impact, stakeholder alignment, P&L stewardship, and talent enablement.',
    criteria: [
      {
        id: 'strategicVisionAndJudgment',
        label: 'Strategic Vision & Decision-Making',
        weight: 0.30,
        description: 'Long-term industry positioning, commercial viability, capital allocation, and high-stakes strategic choices.',
        scoringGuide: {
          excellent: 'Visionary strategic framing, macro-market awareness, decisive prioritization, and sound capital stewardship.',
          adequate: 'Solid tactical decision-making with moderate awareness of long-term strategic horizon.',
          poor: 'Myopic tactical focus, indecision, or strategies that jeopardize business sustainability.',
        },
      },
      {
        id: 'stakeholderAndChangeManagement',
        label: 'Stakeholder & Change Management',
        weight: 0.25,
        description: 'Executive consensus building, board/investor alignment, navigating organizational change, and overcoming resistance.',
        scoringGuide: {
          excellent: 'Expert change management frameworks, diplomatic influence, proactive stakeholder alignment, and resilience.',
          adequate: 'Communicates change reasonably well with standard stakeholder updates.',
          poor: 'Dictatorial, uncommunicative, or creates severe organizational friction and resistance.',
        },
      },
      {
        id: 'organizationalImpactAndGovernance',
        label: 'Organizational Impact & Governance',
        weight: 0.20,
        description: 'P&L stewardship, enterprise risk governance, culture leadership, ethical standards, and cross-departmental synergy.',
        scoringGuide: {
          excellent: 'Balances P&L growth with ethical governance, builds sustainable culture, and breaks down department silos.',
          adequate: 'Maintains standard governance and budget controls with average organizational impact.',
          poor: 'Neglects governance, tolerates toxic culture, or ignores fiduciary responsibilities.',
        },
      },
      {
        id: 'talentAndTeamEnablement',
        label: 'Talent Architecture & Leadership Enablement',
        weight: 0.15,
        description: 'Succession planning, executive hiring, coaching, performance accountability, and leadership development.',
        scoringGuide: {
          excellent: 'Attracts top-tier talent, builds resilient succession pipelines, empowers leaders, and holds high standards.',
          adequate: 'Manages team performance adequately with standard delegation.',
          poor: 'Micromanages, fails to develop successors, or allows poor performance to fester.',
        },
      },
      {
        id: 'executiveCommunication',
        label: 'Executive Presence & Articulation',
        weight: 0.10,
        description: 'Inspirational communication, concise executive synthesis, gravitas, and authoritative clarity.',
        scoringGuide: {
          excellent: 'Compelling executive gravitas, inspires confidence, synthesizes complexity with effortless clarity.',
          adequate: 'Professional and articulate executive communication with standard presence.',
          poor: 'Lacks confidence, rambles, or communicates unprofessionally under scrutiny.',
        },
      },
    ],
  },

  // ── 10. BEHAVIORAL & STAR METHODOLOGY ──
  [RUBRIC_TYPES.BEHAVIORAL]: {
    id: RUBRIC_TYPES.BEHAVIORAL,
    name: 'Behavioral & Situational Rubric',
    description: 'Evaluates past experience, soft skills, situational judgment, and the STAR methodology.',
    criteria: [
      {
        id: 'relevance',
        label: 'Relevance to Question',
        weight: 0.25,
        description: 'Direct alignment with the specific behavioral prompt, scenario, or competency being evaluated.',
        scoringGuide: {
          excellent: 'Directly addresses every nuance of the scenario with targeted, relevant examples.',
          adequate: 'Addresses the general theme but veers slightly off-topic or generalizes.',
          poor: 'Evades the question or provides an irrelevant story that does not answer the prompt.',
        },
      },
      {
        id: 'specificityOfExamples',
        label: 'Specificity of Examples (STAR)',
        weight: 0.25,
        description: 'Use of concrete, granular examples following Situation, Task, Action, and measurable Result.',
        scoringGuide: {
          excellent: 'Clear STAR structure with specific actions taken personally and measurable outcomes.',
          adequate: 'Describes a situation and general actions, but lacks detail on individual contribution or measurable results.',
          poor: 'Purely hypothetical ("I would...") with no concrete past experience or evidence.',
        },
      },
      {
        id: 'reflectionAndReasoning',
        label: 'Reflection & Reasoning',
        weight: 0.20,
        description: 'Self-awareness, accountability, lessons learned, and understanding of interpersonal dynamics.',
        scoringGuide: {
          excellent: 'Demonstrates deep self-awareness, takes accountability, and articulates meaningful growth.',
          adequate: 'Acknowledges outcome but provides superficial reflection on what was learned.',
          poor: 'Blames colleagues/external factors, exhibits zero self-awareness or defensive posture.',
        },
      },
      {
        id: 'communication',
        label: 'Communication & Delivery',
        weight: 0.15,
        description: 'Professional narrative flow, coherent structure, active voice, and professional maturity.',
        scoringGuide: {
          excellent: 'Well-paced narrative, professional tone, confident articulation, and concise delivery.',
          adequate: 'Conversational and understandable, with occasional digressions or minor disorganization.',
          poor: 'Incoherent story arc, defensive tone, or unprofessional language.',
        },
      },
      {
        id: 'completeness',
        label: 'Completeness',
        weight: 0.15,
        description: 'Thorough coverage of the entire situation including challenges faced, resolution, and aftermath.',
        scoringGuide: {
          excellent: 'Complete story arc from initial challenge to final resolution and post-project reflection.',
          adequate: 'Leaves minor gaps in how the conflict or challenge was ultimately settled.',
          poor: 'Abruptly cuts off; leaves key aspects of the question completely unanswered.',
        },
      },
    ],
  },

  // ── 11. SITUATIONAL JUDGMENT & CRITICAL THINKING ──
  [RUBRIC_TYPES.SITUATIONAL]: {
    id: RUBRIC_TYPES.SITUATIONAL,
    name: 'Situational Judgment & Critical Thinking Rubric',
    description: 'Evaluates hypothetical problem resolution, critical reasoning, stakeholder balancing, and pragmatic judgment.',
    criteria: [
      {
        id: 'scenarioComprehension',
        label: 'Scenario Comprehension & Judgment',
        weight: 0.30,
        description: 'Accurately diagnoses the core workplace dilemma, unspoken tensions, and competing pressures.',
        scoringGuide: {
          excellent: 'Immediately grasps core tensions, root causes, and systemic implications of the scenario.',
          adequate: 'Understands the surface problem with reasonable grasp of primary stakeholders.',
          poor: 'Misinterprets the scenario or misses the central conflict entirely.',
        },
      },
      {
        id: 'actionPlanAndProblemSolving',
        label: 'Action Plan & Problem Solving',
        weight: 0.25,
        description: 'Logical, step-by-step resolution plan, pragmatic trade-offs, and decisive action under ambiguity.',
        scoringGuide: {
          excellent: 'Methodical, prioritized action steps with contingency plans and practical execution feasibility.',
          adequate: 'Presents reasonable solution steps with minor gaps in operational sequence.',
          poor: 'Impractical, indecisive, or chaotic approach that worsens the situation.',
        },
      },
      {
        id: 'stakeholderBalancing',
        label: 'Stakeholder Balancing & Empathy',
        weight: 0.20,
        description: 'Balancing client, team, and company interests with fairness, diplomacy, and business judgment.',
        scoringGuide: {
          excellent: 'Balances competing stakeholder needs equitably, maintaining trust and company integrity.',
          adequate: 'Favors one stakeholder slightly but reaches an acceptable overall balance.',
          poor: 'One-sided favoritism that antagonizes critical partners or harms company reputation.',
        },
      },
      {
        id: 'riskAndConsequenceAwareness',
        label: 'Risk & Consequence Awareness',
        weight: 0.15,
        description: 'Anticipating secondary downstream impacts, ethical boundaries, policy constraints, and precedents.',
        scoringGuide: {
          excellent: 'Proactively anticipates second-order consequences, policy constraints, and long-term precedents.',
          adequate: 'Aware of immediate risks with minor oversight of downstream ripple effects.',
          poor: 'Oblivious to obvious risks or suggests actions that violate policies or create severe liability.',
        },
      },
      {
        id: 'clarityOfArticulation',
        label: 'Clarity of Articulation',
        weight: 0.10,
        description: 'Structured, coherent, and accessible explanation of decisions and rationale.',
        scoringGuide: {
          excellent: 'Crisp, structured presentation with clear rationale for each decision step.',
          adequate: 'Understandable explanation with standard conversational clarity.',
          poor: 'Disorganized, rambles, or fails to articulate a coherent rationale.',
        },
      },
    ],
  },

  // ── 12. BUSINESS ANALYSIS (Requirements, Process Modeling, Value Realization) ──
  [RUBRIC_TYPES.BUSINESS_ANALYSIS]: {
    id: RUBRIC_TYPES.BUSINESS_ANALYSIS,
    name: 'Business Analysis & Functional Design Rubric',
    description: 'Evaluates requirements elicitation, process gap analysis, functional specifications, and business value realization.',
    criteria: [
      {
        id: 'requirementsElicitation',
        label: 'Requirements Elicitation & Scope Definition',
        weight: 0.25,
        description: 'Interviewing stakeholders, uncovering unstated business needs, boundary definition, and resolving ambiguity.',
        scoringGuide: {
          excellent: 'Deconstructs complex business problems, uncovers hidden edge cases, and sets explicit scope boundaries.',
          adequate: 'Identifies standard stated requirements but misses subtle unstated constraints.',
          poor: 'Superficial grasp of problem requirements, resulting in ambiguous scope and missing criteria.',
        },
      },
      {
        id: 'gapAndProcessModeling',
        label: 'As-Is vs To-Be Process Modeling',
        weight: 0.25,
        description: 'Current state mapping, root-cause bottleneck identification, future state optimization, and workflow modeling.',
        scoringGuide: {
          excellent: 'Accurate process mapping (BPMN/workflows), pinpoints friction points, and designs seamless future states.',
          adequate: 'Understands workflow steps with basic gap identification.',
          poor: 'Confuses process sequence, ignores systemic bottlenecks, or fails to define a coherent future state.',
        },
      },
      {
        id: 'functionalSpecsAndAcceptance',
        label: 'Functional Specifications & Acceptance Criteria',
        weight: 0.20,
        description: 'Writing actionable user stories, Given/When/Then acceptance criteria, non-functional rules, and testability.',
        scoringGuide: {
          excellent: 'Rigorous user stories with testable acceptance criteria, clear validation rules, and error conditions.',
          adequate: 'Creates usable user stories but acceptance criteria are slightly vague or lack edge case criteria.',
          poor: 'Untestable, vague requirements that would cause engineering confusion or rework.',
        },
      },
      {
        id: 'businessValueAndMetrics',
        label: 'Business Value Quantification & Prioritization',
        weight: 0.15,
        description: 'ROI projection, KPI alignment, cost/benefit trade-offs, and prioritization frameworks (MoSCoW, RICE).',
        scoringGuide: {
          excellent: 'Directly ties technical enhancements to revenue, cost reduction, or compliance with clear prioritization.',
          adequate: 'Explains general business value without quantified metric targets or rigorous prioritization.',
          poor: 'Proposes features without justifying business rationale or financial return.',
        },
      },
      {
        id: 'stakeholderBridging',
        label: 'Stakeholder Bridging & Consensus Building',
        weight: 0.15,
        description: 'Translating between commercial and technical terminology, managing scope changes, and executive alignment.',
        scoringGuide: {
          excellent: 'Effortlessly bridges technical developers and business executives, negotiating conflicting priorities.',
          adequate: 'Communicates clearly across teams with standard stakeholder updates.',
          poor: 'Causes communication friction between engineering and business units or struggles to resolve disagreement.',
        },
      },
    ],
  },

  // ── 13. PROJECT MANAGEMENT (Delivery Governance, Agile, Risk, Resource Allocation) ──
  [RUBRIC_TYPES.PROJECT_MANAGEMENT]: {
    id: RUBRIC_TYPES.PROJECT_MANAGEMENT,
    name: 'Project Management & Delivery Governance Rubric',
    description: 'Evaluates project scoping, critical path scheduling, agile execution, risk escalation, and budget governance.',
    criteria: [
      {
        id: 'scopeAndTimelineEstimation',
        label: 'Scope Breakdown & Critical Path Scheduling',
        weight: 0.25,
        description: 'WBS decomposition, milestone dependency mapping, critical path scheduling, and buffer estimation.',
        scoringGuide: {
          excellent: 'Rigorous Work Breakdown Structure (WBS), identifies critical path dependencies, and builds prudent buffers.',
          adequate: 'Builds a realistic linear schedule with minor oversights in complex dependency chains.',
          poor: 'Unrealistic deadlines, ignores critical path dependencies, or omits delivery buffers.',
        },
      },
      {
        id: 'deliveryExecutionAndAgile',
        label: 'Agile & Delivery Execution Frameworks',
        weight: 0.25,
        description: 'Sprint planning, velocity stabilization, backlog grooming, impediment removal, and cross-functional momentum.',
        scoringGuide: {
          excellent: 'Masters Agile/Scrum/Waterfall hybrid delivery, eliminates blockers proactively, and maintains steady velocity.',
          adequate: 'Runs standard agile ceremonies and tracks sprint progress effectively.',
          poor: 'Dogmatic or chaotic project execution, high sprint spillover, and unmanaged blockers.',
        },
      },
      {
        id: 'riskManagementAndEscalation',
        label: 'Risk Mitigation & Proactive Escalation',
        weight: 0.20,
        description: 'Risk register maintenance, probability/impact scoring, early warning signals, and contingency planning.',
        scoringGuide: {
          excellent: 'Identifies systemic project risks weeks in advance, implements contingency plans, and escalates decisively.',
          adequate: 'Tracks known risks but reacts late to emerging operational roadblocks.',
          poor: 'Blindsided by predictable project delays; conceals bad news rather than escalating.',
        },
      },
      {
        id: 'budgetAndResourceGovernance',
        label: 'Resource Capacity & Budget Governance',
        weight: 0.15,
        description: 'Workload capacity modeling, preventing burnout, budget burn tracking, variance analysis, and vendor oversight.',
        scoringGuide: {
          excellent: 'Maintains optimal workload balance, tracks budget burn against milestones, and manages vendor contracts.',
          adequate: 'Allocates resources reasonably for immediate sprints with standard budget monitoring.',
          poor: 'Causes severe team burnout through chronic over-allocation or allows unchecked budget overruns.',
        },
      },
      {
        id: 'stakeholderReportingAndChangeControl',
        label: 'Stakeholder Reporting & Scope Change Control',
        weight: 0.15,
        description: 'Transparent executive reporting, managing scope creep, formal change request governance, and alignment.',
        scoringGuide: {
          excellent: 'Executive dashboards with clear status metrics, disciplined scope change control, and high trust.',
          adequate: 'Provides regular status reports and handles scope changes with standard reviews.',
          poor: 'Allows rampant scope creep without formal change requests; delivers surprise status reports.',
        },
      },
    ],
  },

  // ── 14. CUSTOMER SUCCESS (Onboarding, Health Monitoring, Retention, Expansion) ──
  [RUBRIC_TYPES.CUSTOMER_SUCCESS]: {
    id: RUBRIC_TYPES.CUSTOMER_SUCCESS,
    name: 'Customer Success & Retention Architecture Rubric',
    description: 'Evaluates customer onboarding, health score telemetry, churn prevention, NRR expansion, and executive empathy.',
    criteria: [
      {
        id: 'onboardingAndTimeValue',
        label: 'Onboarding Architecture & Time-to-First-Value',
        weight: 0.25,
        description: 'Structured onboarding, milestone achievement, accelerated adoption, and reducing time-to-first-value (TTFV).',
        scoringGuide: {
          excellent: 'Designs rapid customer time-to-value paths, drives user adoption milestones, and eliminates implementation lag.',
          adequate: 'Conducts standard onboarding walkthroughs with acceptable customer milestone progress.',
          poor: 'Protracted, disorganized onboarding that delays adoption and generates early customer buyer remorse.',
        },
      },
      {
        id: 'churnPreventionAndHealthScoring',
        label: 'Churn Risk Detection & Health Telemetry',
        weight: 0.25,
        description: 'Proactive health score monitoring, identifying leading indicators of churn, and rapid intervention playbooks.',
        scoringGuide: {
          excellent: 'Monitors behavioral usage telemetry, identifies silent churn risks months early, and deploys targeted playbooks.',
          adequate: 'Identifies red accounts when usage drops and initiates standard outreach.',
          poor: 'Oblivious to customer dissatisfaction until cancellation notice is served.',
        },
      },
      {
        id: 'accountRetentionAndExpansion',
        label: 'Account Retention, QBRs & NRR Expansion',
        weight: 0.20,
        description: 'Net Revenue Retention (NRR), strategic Quarterly Business Reviews (QBRs), upselling, and contract renewal.',
        scoringGuide: {
          excellent: 'Leads high-impact QBRs that quantify customer ROI, securing on-time renewals and natural expansion upsells.',
          adequate: 'Conducts routine check-ins and manages renewal paperwork effectively.',
          poor: 'Treats customer check-ins as social calls without business review; experiences high logo and revenue churn.',
        },
      },
      {
        id: 'empathyAndEscalationHandling',
        label: 'Executive De-escalation & Empathetic Advocacy',
        weight: 0.15,
        description: 'Managing dissatisfied stakeholders, restoring executive trust, diplomatic de-escalation, and root cause fixes.',
        scoringGuide: {
          excellent: 'Demonstrates deep empathy, diffuses executive tension, and turns critical detractors into loyal advocates.',
          adequate: 'Handles customer complaints professionally with standard escalation procedures.',
          poor: 'Defensive, dismissive, or escalates customer anger during service disruptions.',
        },
      },
      {
        id: 'voiceOfCustomerAndProductAdvocacy',
        label: 'Voice-of-Customer (VoC) & Product Feedback',
        weight: 0.15,
        description: 'Synthesizing client feedback for engineering/product roadmaps, advisory boards, and customer referenceability.',
        scoringGuide: {
          excellent: 'Translates nuanced client friction into high-priority product roadmap insights; builds strong customer advocates.',
          adequate: 'Logs client feature requests and shares feedback in team meetings.',
          poor: 'Siloed from product and engineering; ignores recurring customer bug patterns and feature requests.',
        },
      },
    ],
  },

  // ── 15. ACCOUNTING PRINCIPLES (GAAP/IFRS, General Ledger, Controls, Audit) ──
  [RUBRIC_TYPES.ACCOUNTING_PRINCIPLES]: {
    id: RUBRIC_TYPES.ACCOUNTING_PRINCIPLES,
    name: 'Accounting Principles & Statutory Compliance Rubric',
    description: 'Evaluates GAAP/IFRS standards compliance, ledger reconciliation, internal controls, audit readiness, and ethics.',
    criteria: [
      {
        id: 'gaapIfrsRegulatoryCompliance',
        label: 'GAAP & IFRS Standards Compliance',
        weight: 0.30,
        description: 'Technical knowledge of GAAP/IFRS standards, revenue recognition (ASC 606), leases (ASC 842), and statutory rules.',
        scoringGuide: {
          excellent: 'Flawless interpretation of accounting codification standards, revenue timing, lease capitalizations, and disclosures.',
          adequate: 'Solid application of standard GAAP principles with minor uncertainty on complex edge cases.',
          poor: 'Fundamental accounting errors, incorrect revenue recognition, or violation of basic GAAP conventions.',
        },
      },
      {
        id: 'financialReportingAndLedgerIntegrity',
        label: 'General Ledger Integrity & Reconciliations',
        weight: 0.25,
        description: 'Double-entry mechanics, accruals, adjusting entries, balance sheet reconciliations, and trial balance accuracy.',
        scoringGuide: {
          excellent: 'Rigorous reconciliation procedures, flawless accrual accounting, and airtight financial statement tie-outs.',
          adequate: 'Executes standard monthly reconciliations with minor supervision required.',
          poor: 'Unbalanced entries, sloppy reconciliations, or inability to trace transactions through trial balances.',
        },
      },
      {
        id: 'internalControlsAndAuditReadiness',
        label: 'Internal Controls & Audit Readiness (SOX)',
        weight: 0.20,
        description: 'Segregation of duties, SOX compliance, audit documentation, fraud prevention, and external auditor coordination.',
        scoringGuide: {
          excellent: 'Designs bulletproof internal control workflows, prevents segregation-of-duties conflicts, and ace audits.',
          adequate: 'Follows established internal controls with standard audit documentation.',
          poor: 'Disregards internal controls, permits risky control circumvention, or fails audit compliance tests.',
        },
      },
      {
        id: 'taxAndFinancialRiskAnalysis',
        label: 'Tax Provisions & Contingency Disclosures',
        weight: 0.15,
        description: 'Tax timing differences, valuation allowances, contingent liability disclosures, and working capital safeguards.',
        scoringGuide: {
          excellent: 'Accurate deferred tax treatment, comprehensive contingent disclosure analysis, and working capital optimization.',
          adequate: 'Understands basic tax provisions and standard balance sheet reserves.',
          poor: 'Overlooks significant tax liabilities or fails to disclose material contingent risks.',
        },
      },
      {
        id: 'ethicalJudgmentAndProfessionalIntegrity',
        label: 'Professional Skepticism & Accounting Ethics',
        weight: 0.10,
        description: 'Fiduciary integrity, conservative accounting judgment, resistance to earnings manipulation, and whistleblowing ethics.',
        scoringGuide: {
          excellent: 'Uncompromising ethical standards, exercises professional skepticism, and upholds conservative reporting.',
          adequate: 'Adheres to company ethical policies and standard reporting guidelines.',
          poor: 'Justifies aggressive or deceptive earnings manipulation that violates accounting ethics.',
        },
      },
    ],
  },

  // ── 16. CYBERSECURITY (Threat Modeling, Defense-in-Depth, Incident Response, IAM) ──
  [RUBRIC_TYPES.CYBERSECURITY]: {
    id: RUBRIC_TYPES.CYBERSECURITY,
    name: 'Cybersecurity & Information Assurance Rubric',
    description: 'Evaluates threat modeling, zero-trust architecture, incident response, vulnerability management, and cryptographic controls.',
    criteria: [
      {
        id: 'threatModelingAndVulnerabilityAnalysis',
        label: 'Threat Modeling & Attack Vector Analysis',
        weight: 0.25,
        description: 'STRIDE modeling, attack surface evaluation, OWASP Top 10 vulnerabilities, CVE severity (CVSS), and exploit mechanics.',
        scoringGuide: {
          excellent: 'Deconstructs multi-stage attack vectors, conducts rigorous threat modeling, and prioritizes vulnerabilities by CVSS/exploitability.',
          adequate: 'Identifies standard common vulnerabilities (SQLi, XSS) with basic risk categorization.',
          poor: 'Superficial understanding of vulnerabilities; unable to explain how common exploits function or are chained.',
        },
      },
      {
        id: 'defenseInDepthAndZeroTrust',
        label: 'Defense-in-Depth & Zero-Trust Architecture',
        weight: 0.25,
        description: 'Least privilege access, micro-segmentation, zero-trust architecture, mutual TLS, and security controls layering.',
        scoringGuide: {
          excellent: 'Architects comprehensive multi-layered defenses, enforces least privilege everywhere, and eliminates perimeter assumptions.',
          adequate: 'Implements standard perimeter firewalls, IAM roles, and basic encryption.',
          poor: 'Relies solely on perimeter defenses; assumes internal networks are inherently trusted.',
        },
      },
      {
        id: 'incidentResponseAndForensics',
        label: 'Incident Detection, Containment & Forensics',
        weight: 0.20,
        description: 'SOC/SIEM telemetry, incident response triage, blast-radius containment, evidence preservation, and post-mortem remediation.',
        scoringGuide: {
          excellent: 'Rapid containment strategy, preserves chain of custody, isolates compromised assets, and drives blameless post-mortems.',
          adequate: 'Understands standard incident response steps (detect, contain, eradicate, recover).',
          poor: 'Panicked or destructive response that corrupts forensic evidence or fails to isolate attacker lateral movement.',
        },
      },
      {
        id: 'secureArchitectureAndCryptography',
        label: 'Cryptographic Protocols & Key Lifecycle',
        weight: 0.15,
        description: 'Symmetric/asymmetric encryption, hashing vs encryption, TLS configurations, KMS key management, and secrets hygiene.',
        scoringGuide: {
          excellent: 'Selects appropriate cryptographic algorithms, enforces secure key rotation, and eliminates hardcoded secrets.',
          adequate: 'Understands differences between hashing and encryption with standard secrets storage.',
          poor: 'Suggests outdated/insecure algorithms (MD5/DES), rolls custom crypto, or stores credentials in plaintext.',
        },
      },
      {
        id: 'complianceAndSecurityGovernance',
        label: 'Security Governance & Compliance Standards',
        weight: 0.15,
        description: 'SOC 2, ISO 27001, NIST CSF, GDPR/HIPAA compliance, security policies, and third-party vendor risk assessment.',
        scoringGuide: {
          excellent: 'Aligns technical controls with compliance frameworks, manages vendor risk, and maintains continuous audit compliance.',
          adequate: 'Familiar with major regulatory requirements and company security policies.',
          poor: 'Treats compliance as an afterthought; unaware of basic privacy regulations or security controls audit requirements.',
        },
      },
    ],
  },

  // ── 17. DATA ANALYTICS & BUSINESS INTELLIGENCE (SQL, Metrics, EDA, Visualization) ──
  [RUBRIC_TYPES.DATA_ANALYTICS]: {
    id: RUBRIC_TYPES.DATA_ANALYTICS,
    name: 'Data Analytics & Business Intelligence Rubric',
    description: 'Evaluates SQL querying, statistical experimental design, EDA, dashboard visualization ergonomics, and actionable insights.',
    criteria: [
      {
        id: 'dataExtractionAndPipelineLogic',
        label: 'Data Extraction, SQL & Schema Transformations',
        weight: 0.25,
        description: 'Advanced SQL (window functions, CTEs), data normalization, joins, handling nulls/duplicates, and pipeline efficiency.',
        scoringGuide: {
          excellent: 'Flawless complex SQL (partitioning, window functions), optimal query plans, robust data hygiene, and edge case handling.',
          adequate: 'Writes functional SQL queries with basic joins and aggregations; minor query performance oversights.',
          poor: 'Flawed query logic (e.g. Cartesian products, bad aggregations) or inability to handle null/dirty data.',
        },
      },
      {
        id: 'statisticalRigorAndMetricsDesign',
        label: 'Statistical Rigor & Experimental Design',
        weight: 0.25,
        description: 'Hypothesis testing, A/B test sample sizing, p-values, confidence intervals, control cohorts, and metric definitions.',
        scoringGuide: {
          excellent: 'Rigorous statistical methodology, controls for confounding variables, prevents p-hacking, and defines crisp north-star KPIs.',
          adequate: 'Understands basic A/B testing principles and standard metrics calculation.',
          poor: 'Confuses correlation with causation, ignores statistical significance, or suggests unscientific metric definitions.',
        },
      },
      {
        id: 'analyticalInsightsAndRootCause',
        label: 'Exploratory Data Analysis & Root-Cause Diagnosis',
        weight: 0.20,
        description: 'Cohort analysis, trend decomposition, anomaly detection, diagnosing drops in performance, and segment drill-downs.',
        scoringGuide: {
          excellent: 'Deconstructs complex metric fluctuations, uncovers hidden behavioral cohorts, and isolates root causes rapidly.',
          adequate: 'Describes surface trends accurately with standard segment breakdowns.',
          poor: 'Merely restates high-level numbers without investigating underlying distribution or drivers.',
        },
      },
      {
        id: 'dataVisualizationAndStorytelling',
        label: 'Data Visualization & Narrative Ergonomics',
        weight: 0.15,
        description: 'Effective chart selection, cognitive dashboard ergonomics, eliminating visual clutter, and accessible data storytelling.',
        scoringGuide: {
          excellent: 'Chooses optimal visual encodings, designs intuitive executive dashboards, and communicates clear narratives.',
          adequate: 'Creates readable charts and dashboards with standard formatting.',
          poor: 'Misleading chart choices (e.g. truncated axes, 3D pie charts) or cluttered dashboards that confuse decision makers.',
        },
      },
      {
        id: 'actionableBusinessImpact',
        label: 'Actionable Insights & Commercial Impact',
        weight: 0.15,
        description: 'Translating analytical conclusions into concrete, high-ROI business recommendations and strategic trade-offs.',
        scoringGuide: {
          excellent: 'Transforms raw numbers into decisive strategic recommendations with projected revenue/efficiency ROI.',
          adequate: 'Draws reasonable conclusions and suggests standard next steps.',
          poor: 'Presents data in a vacuum without connecting findings to practical business decisions.',
        },
      },
    ],
  },
};

/**
 * Validates that all criteria weights in a rubric sum to 1.0 (with floating point tolerance)
 */
// ── MODALITY-SPECIFIC CRITERION OVERRIDES (Phase 5.2) ─────────────────────────
// Specializes shared parent rubrics with domain-calibrated criteria while preserving
// exact 5-criteria constraints and 1.00 weight invariants.
const MODALITY_CRITERION_OVERRIDES = {
  cloud_devops: {
    id: 'cloud_devops',
    rubricType: 'system_design',
    name: 'Cloud & DevOps Engineering Rubric',
    description: 'Evaluates infrastructure as code, CI/CD pipelines, cloud scalability, observability, and cloud security.',
    criteria: [
      {
        id: 'infrastructureAsCode',
        label: 'Infrastructure as Code & Automation',
        weight: 0.25,
        description: 'Terraform, CloudFormation, declarative configuration, modularization, state management, and immutability.',
        scoringGuide: {
          excellent: 'Clean, modular IaC templates with robust remote state management, least privilege, and zero drift.',
          adequate: 'Functional IaC configuration with minor hardcoding or suboptimal modularity.',
          poor: 'Manual, imperative scripting without state management, drift detection, or repeatability.',
        },
      },
      {
        id: 'cicdAndDeployment',
        label: 'CI/CD & Deployment Strategies',
        weight: 0.25,
        description: 'Automated test integration, build pipelines, artifact management, and zero-downtime release strategies.',
        scoringGuide: {
          excellent: 'Automated blue/green or canary pipelines with automated rollback, smoke tests, and signed artifacts.',
          adequate: 'Standard CI/CD pipeline with basic testing and manual deployment triggers.',
          poor: 'Unautomated or brittle deployment processes prone to production outages.',
        },
      },
      {
        id: 'cloudArchitectureAndScale',
        label: 'Cloud Architecture & Scalability',
        weight: 0.20,
        description: 'Multi-AZ/multi-region design, auto-scaling, load balancing, container orchestration, and networking.',
        scoringGuide: {
          excellent: 'High availability, fault-tolerant VPC/Kubernetes topology with intelligent autoscaling and cost optimization.',
          adequate: 'Standard cloud architecture with basic horizontal scaling and managed services.',
          poor: 'Single point of failure topology with inadequate scaling or poor networking isolation.',
        },
      },
      {
        id: 'observabilityAndMonitoring',
        label: 'Observability & Incident Response',
        weight: 0.15,
        description: 'Metrics, distributed tracing, structured logging, SLIs/SLOs, alerting thresholds, and runbooks.',
        scoringGuide: {
          excellent: 'Actionable SLI/SLO dashboards, proactive alerting with low noise, distributed tracing, and clear runbooks.',
          adequate: 'Basic CPU/memory metrics and centralized logs without deep application-level tracing.',
          poor: 'Absence of proactive monitoring; reliant on customer incident reports.',
        },
      },
      {
        id: 'securityAndCompliance',
        label: 'Cloud Security & Compliance',
        weight: 0.15,
        description: 'IAM role minimization, secret management, network security groups, encryption at rest/in transit, and audit logging.',
        scoringGuide: {
          excellent: 'Strict least-privilege IAM, automated secret rotation (Vault/Secret Manager), KMS encryption, and audit trails.',
          adequate: 'Standard security practices with occasional broad IAM policies or static secrets.',
          poor: 'Hardcoded credentials, open security groups, or unencrypted data stores.',
        },
      },
    ],
  },

  data_engineering: {
    id: 'data_engineering',
    rubricType: 'system_design',
    name: 'Data Engineering & Pipeline Rubric',
    description: 'Evaluates data pipeline architecture, data modeling, batch/stream processing, scalability, and data governance.',
    criteria: [
      {
        id: 'pipelineArchitectureAndEtl',
        label: 'Pipeline Architecture & ETL/ELT',
        weight: 0.25,
        description: 'Robust extraction, transformation, and loading pipelines with idempotent scheduling and backfill capability.',
        scoringGuide: {
          excellent: 'Idempotent, DAG-based pipelines (Airflow/Prefect) with automated retries, checkpointing, and schema drift handling.',
          adequate: 'Working ETL scripts with basic scheduling and manual error recovery.',
          poor: 'Non-idempotent batch scripts vulnerable to duplicate rows or catastrophic data loss on restart.',
        },
      },
      {
        id: 'dataModelingAndWarehousing',
        label: 'Data Modeling & Warehousing Design',
        weight: 0.25,
        description: 'Dimensional modeling (Star/Snowflake schema), partitioning, clustering, normalization, and lakehouse storage.',
        scoringGuide: {
          excellent: 'Optimized fact and dimension tables with partition pruning, clustering keys, and Parquet/Delta Lake layout.',
          adequate: 'Standard relational schemas with acceptable query patterns.',
          poor: 'Unoptimized flat tables causing massive full table scans, skew, and exorbitant query costs.',
        },
      },
      {
        id: 'streamAndBatchProcessing',
        label: 'Stream & Batch Processing',
        weight: 0.20,
        description: 'Event-driven streaming (Kafka/Flink/Spark Streaming) vs micro-batch, windowing, watermarks, and stateful processing.',
        scoringGuide: {
          excellent: 'Rigorous event-time windowing with watermark handling, deduplication, and exactly-once processing guarantees.',
          adequate: 'Basic streaming implementation with potential for duplicate events or small processing lag.',
          poor: 'Misunderstands streaming concepts; conflates ingestion rate with processing throughput.',
        },
      },
      {
        id: 'scalabilityAndPerformance',
        label: 'Query Performance & Scalability',
        weight: 0.15,
        description: 'Distributed query optimization, join strategies (broadcast vs shuffle hash), indexing, and compute-storage separation.',
        scoringGuide: {
          excellent: 'Deep understanding of distributed engine mechanics (Spark catalyst, BigQuery slot allocation) and query tuning.',
          adequate: 'Able to diagnose common query bottlenecks and write performant SQL.',
          poor: 'Writes inefficient cross-joins, causes severe shuffle spill, or fails to optimize data skew.',
        },
      },
      {
        id: 'dataQualityAndGovernance',
        label: 'Data Quality, Lineage & Governance',
        weight: 0.15,
        description: 'Data contract enforcement, Great Expectations tests, metadata management, lineage tracking, and PII masking.',
        scoringGuide: {
          excellent: 'Automated data validation gates, end-to-end data lineage, PII tokenization, and strict data quality SLAs.',
          adequate: 'Periodic data checks and basic table documentation.',
          poor: 'Zero automated quality checks; silent data corruption goes undetected.',
        },
      },
    ],
  },

  ai_machine_learning: {
    id: 'ai_machine_learning',
    rubricType: 'technical',
    name: 'AI & Machine Learning Rubric',
    description: 'Evaluates model architecture selection, loss and optimization, validation metrics, feature engineering, and inference.',
    criteria: [
      {
        id: 'modelSelectionAndArchitecture',
        label: 'Model Selection & Architecture',
        weight: 0.25,
        description: 'Choosing appropriate algorithms/architectures (classical ML vs Transformer/Deep Learning) justified by data and problem constraints.',
        scoringGuide: {
          excellent: 'Selects optimal model family with rigorous justification of inductive bias, capacity, latency, and sample complexity.',
          adequate: 'Selects a reasonable standard model without deeply evaluating alternative architectures.',
          poor: 'Arbitrary model choice completely mismatched with data size, dimensionality, or latency constraints.',
        },
      },
      {
        id: 'trainingAndOptimization',
        label: 'Training, Loss Functions & Optimization',
        weight: 0.25,
        description: 'Loss formulation, regularization (L1/L2, dropout), learning rate schedules, optimizer selection (AdamW, SGD), and convergence diagnosis.',
        scoringGuide: {
          excellent: 'Formulates custom/composite loss matching business objectives, diagnoses vanishing/exploding gradients and overfitting.',
          adequate: 'Standard training loop and loss functions with basic hyperparameter tuning.',
          poor: 'Superficial grasp of optimization; cannot troubleshoot model underfitting or divergence.',
        },
      },
      {
        id: 'evaluationAndValidation',
        label: 'Evaluation Metrics & Model Validation',
        weight: 0.20,
        description: 'Appropriate metric selection (PR-AUC vs ROC-AUC, F1, perplexity), cross-validation, data leakage prevention, and baseline comparison.',
        scoringGuide: {
          excellent: 'Evaluates on precision-recall under class imbalance, enforces temporal/stratified splits, and measures calibrated probabilities.',
          adequate: 'Uses accuracy or standard metrics with basic train/validation/test split.',
          poor: 'Relies on accuracy on severely imbalanced datasets or allows training data leakage into validation.',
        },
      },
      {
        id: 'featureEngineeringAndData',
        label: 'Feature Engineering & Data Preprocessing',
        weight: 0.15,
        description: 'Handling missing data, categorical encodings, scaling/normalization, embeddings, text/image pipelines, and feature selection.',
        scoringGuide: {
          excellent: 'Principled feature transformations, robust outlier handling, domain feature synthesis, and dimensionality reduction.',
          adequate: 'Standard standard-scaler/one-hot-encoding without advanced feature representations.',
          poor: 'Neglects data preprocessing or introduces target leakage during feature engineering.',
        },
      },
      {
        id: 'productionInferenceAndScale',
        label: 'Production Inference & Scalability',
        weight: 0.15,
        description: 'Model quantization, ONNX/TensorRT runtime, batching vs streaming inference, model registry, monitoring for drift, and CI/CD for ML.',
        scoringGuide: {
          excellent: 'Designs low-latency serving with model quantization, Triton/vLLM serving, data/concept drift detection, and shadow deployment.',
          adequate: 'Basic Flask/FastAPI model endpoint with standard batch predictions.',
          poor: 'Unaware of inference latency, memory footprint, or model staleness in production.',
        },
      },
    ],
  },

  product_management: {
    id: 'product_management',
    rubricType: 'situational',
    name: 'Product Management Rubric',
    description: 'Evaluates product sense, user empathy, roadmap prioritization, success metrics, and cross-functional leadership.',
    criteria: [
      {
        id: 'productSenseAndUserEmpathy',
        label: 'Product Sense & User Empathy',
        weight: 0.25,
        description: 'Identifying core user pain points, customer personas, market dynamics, and intuitive product solution design.',
        scoringGuide: {
          excellent: 'Deep user empathy, clearly articulates unmet user needs, segments target personas, and designs delightful user experiences.',
          adequate: 'Identifies general user needs with standard feature-centric proposals.',
          poor: 'Fails to understand user perspective; focuses on technology or arbitrary features without customer benefit.',
        },
      },
      {
        id: 'prioritizationAndRoadmap',
        label: 'Prioritization & Roadmap Strategy',
        weight: 0.25,
        description: 'Framework-driven prioritization (RICE, Kano, Value vs Effort), MVP scoping, and strategic milestone planning.',
        scoringGuide: {
          excellent: 'Rigorous strategic trade-offs, ruthless MVP scoping, clear articulation of what NOT to build, and defensible criteria.',
          adequate: 'Uses standard prioritization list without deeply justifying trade-offs.',
          poor: 'Tries to build everything at once without strategic focus or clear trade-off rationale.',
        },
      },
      {
        id: 'metricsAndSuccessDefinition',
        label: 'Metrics & KPI Definition',
        weight: 0.20,
        description: 'North Star metric definition, leading vs lagging indicators, guardrail metrics, and experiment design (A/B testing).',
        scoringGuide: {
          excellent: 'Defines crisp North Star metric, actionable input metrics, counter-metrics/guardrails, and statistically sound test hypotheses.',
          adequate: 'Proposes standard adoption or revenue metrics without counter-metrics or guardrails.',
          poor: 'Vague vanity metrics (e.g. page views) disconnected from business value or user satisfaction.',
        },
      },
      {
        id: 'executionAndGtm',
        label: 'Execution & Go-To-Market Strategy',
        weight: 0.15,
        description: 'Launch strategy, beta cohorts, feedback loops, sales/marketing enablement, and risk mitigation.',
        scoringGuide: {
          excellent: 'Structured staged rollout plan, feedback synthesis loops, sales enablement, and proactive risk mitigation.',
          adequate: 'Basic launch checklist without nuanced rollout staging.',
          poor: 'No rollout strategy; assumes building a feature automatically guarantees adoption.',
        },
      },
      {
        id: 'stakeholderLeadership',
        label: 'Stakeholder Leadership & Communication',
        weight: 0.15,
        description: 'Cross-functional alignment (Engineering, Design, Marketing, Sales, Legal) and conflict resolution without formal authority.',
        scoringGuide: {
          excellent: 'Builds cross-functional consensus, articulates compelling product narrative, and aligns divergent stakeholder interests.',
          adequate: 'Communicates clearly with engineering and design with standard status updates.',
          poor: 'Siloed communication; struggles to resolve stakeholder disagreement or convey product vision.',
        },
      },
    ],
  },
};

function validateRubricWeights(rubric) {
  if (!rubric || !Array.isArray(rubric.criteria) || rubric.criteria.length === 0) {
    throw new Error('Invalid rubric: criteria array is required');
  }
  const sum = rubric.criteria.reduce((acc, c) => acc + (c.weight || 0), 0);
  if (Math.abs(sum - 1.0) > 0.001) {
    throw new Error(`Rubric "${rubric.id}" weights sum to ${sum}, must equal exactly 1.0`);
  }
  return true;
}

// Validate all built-in rubrics and modality overrides on startup
Object.values(RUBRIC_DEFINITIONS).forEach(validateRubricWeights);
Object.values(MODALITY_CRITERION_OVERRIDES).forEach(validateRubricWeights);

/**
 * Selects the appropriate rubric based on canonical interview type, category, track, question text, or override.
 *
 * @param {object} params
 * @param {string} [params.interviewType] - Canonical interview type ID (e.g. 'sales_pitch_negotiation', 'dsa')
 * @param {string} [params.category=''] - Category label or name
 * @param {string} [params.careerTrack] - 'TECHNICAL' | 'NON_TECHNICAL' | 'UNSPECIFIED'
 * @param {string} [params.questionText=''] - Question prompt text
 * @param {string} [params.questionType] - Question format (e.g. 'BEHAVIORAL_STAR', 'CODE_EXPLAIN')
 * @param {string} [params.explicitRubricType] - Explicit override
 * @returns {object} Canonical rubric definition
 */
function getRubricForCategory(categoryOrParams = '', questionText = '', explicitRubricType = null) {
  let category = '';
  let interviewType = null;
  let careerTrack = null;
  let qText = '';
  let qType = null;
  let explicitType = explicitRubricType;

  if (categoryOrParams && typeof categoryOrParams === 'object') {
    category = categoryOrParams.category || '';
    interviewType = categoryOrParams.interviewType || null;
    careerTrack = categoryOrParams.careerTrack || null;
    qText = categoryOrParams.questionText || '';
    qType = categoryOrParams.questionType || null;
    explicitType = categoryOrParams.rubricType || categoryOrParams.explicitRubricType || explicitRubricType;
  } else {
    category = String(categoryOrParams || '');
    qText = String(questionText || '');
  }

  const typeLower = (interviewType || '').toLowerCase().trim();
  const catLower = (category || '').toLowerCase().trim();
  const qLower = (qText || '').toLowerCase().trim();
  const trackUpper = (careerTrack || '').toUpperCase().trim();

  if (explicitType && RUBRIC_DEFINITIONS[explicitType]) {
    return RUBRIC_DEFINITIONS[explicitType];
  }
  if (catLower && RUBRIC_DEFINITIONS[catLower]) {
    return RUBRIC_DEFINITIONS[catLower];
  }
  if (typeLower && RUBRIC_DEFINITIONS[typeLower]) {
    return RUBRIC_DEFINITIONS[typeLower];
  }

  // 0. Modality-Specific Criterion Overrides (Task 4)
  if (typeLower === 'cloud_devops' || typeLower === 'devops_cloud') {
    return MODALITY_CRITERION_OVERRIDES.cloud_devops;
  }
  if (typeLower === 'data_engineering') {
    return MODALITY_CRITERION_OVERRIDES.data_engineering;
  }
  if (typeLower === 'ai_machine_learning' || typeLower === 'machine_learning_ai' || typeLower === 'data_science_ml') {
    return MODALITY_CRITERION_OVERRIDES.ai_machine_learning;
  }
  if (typeLower === 'product_management') {
    return MODALITY_CRITERION_OVERRIDES.product_management;
  }
  if (typeLower === 'customer_support') {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.CUSTOMER_SUCCESS];
  }
  if (typeLower === 'accounting_finance') {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.ACCOUNTING_PRINCIPLES];
  }
  if (typeLower === 'project_agile') {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.PROJECT_MANAGEMENT];
  }
  if (typeLower === 'business_analyst') {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.BUSINESS_ANALYSIS];
  }

  // 1. Direct Canonical Interview Type Mapping (all 26 canonical modalities)
  if (typeLower === 'dsa') return RUBRIC_DEFINITIONS[RUBRIC_TYPES.DSA];
  if (typeLower === 'system_design') return RUBRIC_DEFINITIONS[RUBRIC_TYPES.SYSTEM_DESIGN];
  if (typeLower === 'behavioral_star') return RUBRIC_DEFINITIONS[RUBRIC_TYPES.BEHAVIORAL];
  if (typeLower === 'situational_judgment') return RUBRIC_DEFINITIONS[RUBRIC_TYPES.SITUATIONAL];
  if (typeLower === 'technical_behavioral') return RUBRIC_DEFINITIONS[RUBRIC_TYPES.BEHAVIORAL];
  if (typeLower === 'hr_recruitment' || typeLower === 'employee_relations') return RUBRIC_DEFINITIONS[RUBRIC_TYPES.HR];
  if (typeLower === 'sales_pitch_negotiation' || typeLower === 'business_development') return RUBRIC_DEFINITIONS[RUBRIC_TYPES.SALES];
  if (typeLower === 'customer_success') return RUBRIC_DEFINITIONS[RUBRIC_TYPES.CUSTOMER_SUCCESS];
  if (typeLower === 'financial_analysis') return RUBRIC_DEFINITIONS[RUBRIC_TYPES.FINANCE];
  if (typeLower === 'accounting_principles') return RUBRIC_DEFINITIONS[RUBRIC_TYPES.ACCOUNTING_PRINCIPLES];
  if (typeLower === 'marketing_strategy') return RUBRIC_DEFINITIONS[RUBRIC_TYPES.MARKETING];
  if (typeLower === 'operations_management') return RUBRIC_DEFINITIONS[RUBRIC_TYPES.OPERATIONS];
  if (typeLower === 'project_management') return RUBRIC_DEFINITIONS[RUBRIC_TYPES.PROJECT_MANAGEMENT];
  if (typeLower === 'business_analysis') return RUBRIC_DEFINITIONS[RUBRIC_TYPES.BUSINESS_ANALYSIS];
  if (typeLower === 'cybersecurity') return RUBRIC_DEFINITIONS[RUBRIC_TYPES.CYBERSECURITY];
  if (typeLower === 'data_analytics' || typeLower === 'database_sql') return RUBRIC_DEFINITIONS[RUBRIC_TYPES.DATA_ANALYTICS];
  if (typeLower === 'leadership_executive') return RUBRIC_DEFINITIONS[RUBRIC_TYPES.LEADERSHIP];
  if (
    typeLower === 'technical_fundamentals' ||
    typeLower === 'frontend_development' ||
    typeLower === 'backend_development' ||
    typeLower === 'fullstack_development'
  ) {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.TECHNICAL];
  }

  // 2. Question Format Hinting
  if (qType === 'CODE_EXPLAIN') return RUBRIC_DEFINITIONS[RUBRIC_TYPES.DSA];
  if (qType === 'BEHAVIORAL_STAR') return RUBRIC_DEFINITIONS[RUBRIC_TYPES.BEHAVIORAL];

  // 3. Category / Keywords Detection
  if (catLower.includes('product management') || catLower.includes('product manager')) {
    return MODALITY_CRITERION_OVERRIDES.product_management;
  }

  if (catLower.includes('cloud devops') || catLower.includes('devops') || catLower.includes('cloud infrastructure')) {
    return MODALITY_CRITERION_OVERRIDES.cloud_devops;
  }

  if (catLower.includes('data engineering') || catLower.includes('etl') || catLower.includes('data pipeline')) {
    return MODALITY_CRITERION_OVERRIDES.data_engineering;
  }

  if (catLower.includes('machine learning') || catLower.includes('data science') || catLower.includes('artificial intelligence') || catLower.includes('deep learning')) {
    return MODALITY_CRITERION_OVERRIDES.ai_machine_learning;
  }

  if (catLower.includes('cybersecurity') || catLower.includes('infosec') || catLower.includes('security') || catLower.includes('penetration testing') || catLower.includes('vulnerability')) {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.CYBERSECURITY];
  }

  if (catLower.includes('data analytics') || catLower.includes('business intelligence') || catLower.includes('sql') || catLower.includes('tableau') || catLower.includes('power bi')) {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.DATA_ANALYTICS];
  }

  if (catLower.includes('customer success') || catLower.includes('client success') || catLower.includes('account management') || catLower.includes('customer support')) {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.CUSTOMER_SUCCESS];
  }

  if (catLower.includes('accounting') || catLower.includes('gaap') || catLower.includes('general ledger') || catLower.includes('tax') || catLower.includes('audit')) {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.ACCOUNTING_PRINCIPLES];
  }

  if (catLower.includes('business analysis') || catLower.includes('business analyst') || catLower.includes('requirements elicitation')) {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.BUSINESS_ANALYSIS];
  }

  if (catLower.includes('project management') || catLower.includes('pmp') || catLower.includes('scrum master') || catLower.includes('agile delivery') || catLower.includes('agile')) {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.PROJECT_MANAGEMENT];
  }

  if (catLower.includes('dsa') || catLower.includes('algorithm') || catLower.includes('data structure')) {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.DSA];
  }

  if (
    catLower.includes('system design') ||
    catLower.includes('architecture') ||
    qLower.includes('design a system') ||
    qLower.includes('design an architecture') ||
    qLower.includes('high level design') ||
    qLower.includes('distributed system')
  ) {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.SYSTEM_DESIGN];
  }

  if (catLower.includes('sales') || catLower.includes('negotiation') || catLower.includes('business development')) {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.SALES];
  }

  if (catLower.includes('finance') || catLower.includes('financial')) {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.FINANCE];
  }

  if (catLower.includes('marketing') || catLower.includes('growth') || catLower.includes('seo') || catLower.includes('brand')) {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.MARKETING];
  }

  if (catLower.includes('operation') || catLower.includes('supply chain') || catLower.includes('bizops')) {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.OPERATIONS];
  }

  if (catLower.includes('executive') || catLower.includes('leadership') || catLower.includes('director') || catLower.includes('vice president')) {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.LEADERSHIP];
  }

  if (catLower.includes('hr') || catLower.includes('culture') || catLower.includes('human resources') || catLower.includes('recruitment') || catLower.includes('employee relation')) {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.HR];
  }

  if (catLower.includes('behavior') || catLower.includes('star')) {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.BEHAVIORAL];
  }

  if (catLower.includes('situational') || catLower.includes('judgment')) {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.SITUATIONAL];
  }

  // 4. Track Fallbacks
  if (trackUpper === 'NON_TECHNICAL') {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.SITUATIONAL];
  }

  // Default to Technical Rubric for all programming, engineering, data, and devops
  return RUBRIC_DEFINITIONS[RUBRIC_TYPES.TECHNICAL];
}

module.exports = {
  RUBRIC_TYPES,
  RUBRIC_DEFINITIONS,
  MODALITY_CRITERION_OVERRIDES,
  getRubricForCategory,
  validateRubricWeights,
};
