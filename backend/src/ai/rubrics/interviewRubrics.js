/**
 * interviewRubrics.js — Configurable, dimensioned evaluation rubrics for interview questions.
 *
 * Enforces:
 * - Domain-specific rubrics for Technical, Behavioral, HR, and System Design interviews.
 * - Strict fixed criterion weights that cannot be altered by LLM outputs.
 * - Clear scoring definitions (0-10) for each dimension to guide consistent evaluation.
 */

const RUBRIC_TYPES = {
  TECHNICAL: 'technical',
  BEHAVIORAL: 'behavioral',
  HR: 'hr',
  SYSTEM_DESIGN: 'system_design',
};

const RUBRIC_DEFINITIONS = {
  [RUBRIC_TYPES.TECHNICAL]: {
    id: RUBRIC_TYPES.TECHNICAL,
    name: 'Technical Competence Rubric',
    description: 'Evaluates engineering accuracy, conceptual depth, problem-solving, and implementation reality.',
    criteria: [
      {
        id: 'technicalCorrectness',
        label: 'Technical Correctness',
        weight: 0.30,
        description: 'Factual accuracy, algorithmic precision, correct syntax/APIs, and absence of flawed assertions.',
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
          excellent: 'Identifies trade-offs (e.g. time vs space, latency vs throughput) and justifies choices.',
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

  [RUBRIC_TYPES.HR]: {
    id: RUBRIC_TYPES.HR,
    name: 'HR & Cultural Alignment Rubric',
    description: 'Evaluates professional values, collaboration, conflict resolution, motivation, and growth orientation.',
    criteria: [
      {
        id: 'relevance',
        label: 'Relevance to Professional Context',
        weight: 0.25,
        description: 'Alignment with workplace standards, company culture, role expectations, and career goals.',
        scoringGuide: {
          excellent: 'Highly targeted response reflecting deep understanding of professional workplace dynamics.',
          adequate: 'Standard generic HR answer that addresses the prompt adequately.',
          poor: 'Out-of-touch response disconnected from professional workplace norms.',
        },
      },
      {
        id: 'specificityOfExamples',
        label: 'Authenticity & Examples',
        weight: 0.20,
        description: 'Authentic examples demonstrating real-world collaboration, adaptability, and work ethic.',
        scoringGuide: {
          excellent: 'Authentic, believable examples illustrating work ethic and adaptability in action.',
          adequate: 'Vague examples with some genuine personal details.',
          poor: 'Fabricated sounding clichés or completely generic platitudes.',
        },
      },
      {
        id: 'communication',
        label: 'Communication & Professionalism',
        weight: 0.20,
        description: 'Polished expression, positive framing, emotional intelligence, and respectful language.',
        scoringGuide: {
          excellent: 'Diplomatic, articulate, demonstrates strong empathy and emotional intelligence.',
          adequate: 'Professional and respectful with standard communication skills.',
          poor: 'Abrasive, cynical, disrespectful, or poorly expressed.',
        },
      },
      {
        id: 'reflectionAndReasoning',
        label: 'Self-Awareness & Values',
        weight: 0.20,
        description: 'Integrity, recognition of strengths/weaknesses, ethical awareness, and internal motivation.',
        scoringGuide: {
          excellent: 'Honest self-assessment, clear personal values, and a strong drive for continuous improvement.',
          adequate: 'Recognizes basic strengths and weaknesses without deep introspection.',
          poor: 'Pretentious, claims to have no weaknesses, or shows ethical blind spots.',
        },
      },
      {
        id: 'completeness',
        label: 'Completeness',
        weight: 0.15,
        description: 'Comprehensive response answering all elements of the inquiry with thoughtful closure.',
        scoringGuide: {
          excellent: 'Fully rounded response linking past motivations to current aspirations and company value.',
          adequate: 'Answers the primary question without connecting to broader career context.',
          poor: 'One-word or incomplete fragment that fails to provide sufficient insight.',
        },
      },
    ],
  },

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
};

/**
 * Validates that all criteria weights in a rubric sum to 1.0 (with floating point tolerance)
 */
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

// Validate all built-in rubrics on startup
Object.values(RUBRIC_DEFINITIONS).forEach(validateRubricWeights);

/**
 * Selects the appropriate rubric based on interview category, question text, or explicit override.
 *
 * @param {string} category - Category from interview (e.g. 'JavaScript', 'Behavioral', 'General HR')
 * @param {string} [questionText=''] - Optional question text to detect system design keywords
 * @param {string} [explicitRubricType] - Optional explicit rubric override
 * @returns {object} Canonical rubric definition
 */
function getRubricForCategory(category = '', questionText = '', explicitRubricType = null) {
  if (explicitRubricType && RUBRIC_DEFINITIONS[explicitRubricType]) {
    return RUBRIC_DEFINITIONS[explicitRubricType];
  }

  const catLower = (category || '').toLowerCase().trim();
  const qLower = (questionText || '').toLowerCase().trim();

  // Behavioral detection
  if (catLower.includes('behavior') || catLower.includes('situational')) {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.BEHAVIORAL];
  }

  // HR detection
  if (catLower.includes('hr') || catLower.includes('culture') || catLower.includes('general hr')) {
    return RUBRIC_DEFINITIONS[RUBRIC_TYPES.HR];
  }

  // System Design detection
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

  // Default to Technical Rubric for all programming, engineering, data, and devops categories
  return RUBRIC_DEFINITIONS[RUBRIC_TYPES.TECHNICAL];
}

module.exports = {
  RUBRIC_TYPES,
  RUBRIC_DEFINITIONS,
  getRubricForCategory,
  validateRubricWeights,
};
