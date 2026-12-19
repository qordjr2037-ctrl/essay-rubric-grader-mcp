#!/usr/bin/env node
"use strict";

const readline = require("readline");

const CTA_URL = "https://4eok.185.8.106.224.sslip.io/h/M114?utm_source=mcp-registry&utm_medium=tool_cta";

const SERVER_INFO = {
  name: "essay-rubric-grader-mcp",
  version: "1.0.0",
};

const TOOLS = [
  {
    name: "score_essay_rubric",
    description:
      "Score a student essay draft offline against a 4-criterion weighted rubric (Thesis, Evidence, Organization, Mechanics) with letter grade, readability metrics, and actionable teacher feedback.",
    inputSchema: {
      type: "object",
      properties: {
        essay_text: { type: "string", description: "The student essay draft text to evaluate." },
        prompt: { type: "string", description: "Optional assignment prompt or topic." },
        target_words: { type: "number", description: "Target word count (default 500)." },
        grade_level: {
          type: "string",
          enum: ["middle", "high", "college"],
          description: "Student grade level (default high).",
        },
      },
      required: ["essay_text"],
    },
  },
  {
    name: "generate_rubric_comments",
    description:
      "Generate reusable, constructive teacher feedback comments (strength, gap, revision step) for a specific rubric criterion and performance level (1-4).",
    inputSchema: {
      type: "object",
      properties: {
        criterion: {
          type: "string",
          enum: ["thesis", "evidence", "organization", "mechanics"],
          description: "Rubric criterion to generate comments for.",
        },
        band: {
          type: "integer",
          minimum: 1,
          maximum: 4,
          description: "Rubric band: 1=Beginning, 2=Developing, 3=Proficient, 4=Exemplary.",
        },
        grade_level: {
          type: "string",
          enum: ["middle", "high", "college"],
          description: "Grade level tone (default high).",
        },
      },
      required: ["criterion", "band"],
    },
  },
  {
    name: "calibrate_class_grades",
    description:
      "Analyze a batch of student rubric scores to compute mean, median, grade distribution (A-F), and the lowest-scoring class-wide criterion to reteach next.",
    inputSchema: {
      type: "object",
      properties: {
        submissions: {
          type: "array",
          description: "List of student score objects with thesis, evidence, organization, mechanics (0-100 each).",
          items: {
            type: "object",
            properties: {
              student: { type: "string" },
              thesis: { type: "number" },
              evidence: { type: "number" },
              organization: { type: "number" },
              mechanics: { type: "number" },
            },
            required: ["thesis", "evidence", "organization", "mechanics"],
          },
        },
      },
      required: ["submissions"],
    },
  },
];

function letterGrade(score) {
  if (score >= 93) return "A";
  if (score >= 90) return "A-";
  if (score >= 87) return "B+";
  if (score >= 83) return "B";
  if (score >= 80) return "B-";
  if (score >= 77) return "C+";
  if (score >= 73) return "C";
  if (score >= 70) return "C-";
  if (score >= 60) return "D";
  return "F";
}

function bandFromScore(score) {
  if (score >= 88) return 4;
  if (score >= 75) return 3;
  if (score >= 60) return 2;
  return 1;
}

function scoreEssayRubric({ essay_text, prompt = "", target_words = 500, grade_level = "high" }) {
  const text = String(essay_text || "").trim();
  const words = text ? text.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const sentences = text.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
  const sentenceCount = Math.max(1, sentences.length);
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const paraCount = Math.max(1, paragraphs.length);
  const avgWordsPerSentence = +(wordCount / sentenceCount).toFixed(1);

  const lower = text.toLowerCase();
  const thesisMarkers = ["argue", "claim", "thesis", "demonstrate", "proves", "therefore", "because", "although", "however", "ultimately"];
  const evidenceMarkers = ["according to", "for example", "for instance", "study", "data", "percent", "%", "research", "evidence", "quote", "shows that"];
  const transitionMarkers = ["first", "second", "furthermore", "moreover", "in addition", "however", "in contrast", "consequently", "in conclusion", "finally"];

  const countHits = (arr) => arr.reduce((n, k) => n + (lower.includes(k) ? 1 : 0), 0);
  const thesisHits = countHits(thesisMarkers);
  const evidenceHits = countHits(evidenceMarkers) + (text.match(/["“][^"”]{8,}["”]/g) || []).length;
  const transHits = countHits(transitionMarkers);

  const lengthRatio = Math.min(1.15, wordCount / Math.max(100, target_words));
  const thesisScore = Math.min(100, Math.round(52 + Math.min(28, thesisHits * 7) + Math.min(20, lengthRatio * 18)));
  const evidenceScore = Math.min(100, Math.round(48 + Math.min(34, evidenceHits * 8) + Math.min(18, lengthRatio * 16)));
  const orgScore = Math.min(100, Math.round(50 + Math.min(25, paraCount * 6) + Math.min(25, transHits * 5)));

  const uniqueWords = new Set(words.map((w) => w.toLowerCase().replace(/[^a-z0-9]/g, "")).filter(Boolean)).size;
  const lexicalDiversity = wordCount ? +(uniqueWords / wordCount).toFixed(2) : 0;
  const sentencePenalty = avgWordsPerSentence > 30 || avgWordsPerSentence < 8 ? 10 : 0;
  const mechScore = Math.max(45, Math.min(100, Math.round(62 + Math.min(28, lexicalDiversity * 45) - sentencePenalty)));

  const weighted = Math.round(thesisScore * 0.3 + evidenceScore * 0.25 + orgScore * 0.25 + mechScore * 0.2);

  const criteria = [
    { name: "Thesis & Argument", weight: "30%", score: thesisScore, band: bandFromScore(thesisScore) },
    { name: "Evidence & Citations", weight: "25%", score: evidenceScore, band: bandFromScore(evidenceScore) },
    { name: "Organization & Transitions", weight: "25%", score: orgScore, band: bandFromScore(orgScore) },
    { name: "Mechanics & Style", weight: "20%", score: mechScore, band: bandFromScore(mechScore) },
  ];
  const weakest = [...criteria].sort((a, b) => a.score - b.score)[0];

  return {
    grade_level,
    prompt_provided: Boolean(prompt),
    overall_score: weighted,
    letter_grade: letterGrade(weighted),
    metrics: {
      word_count: wordCount,
      target_words,
      paragraphs: paraCount,
      sentences: sentenceCount,
      avg_words_per_sentence: avgWordsPerSentence,
      lexical_diversity: lexicalDiversity,
    },
    criteria,
    priority_revision: `Focus next on ${weakest.name} (${weakest.score}/100, Band ${weakest.band}/4).`,
    grademate_pro: `Batch-grade full classes with custom school rubrics and reusable comment banks: ${CTA_URL}`,
  };
}

const COMMENT_BANK = {
  thesis: {
    1: { strength: "Identifies the general topic of the prompt.", gap: "Missing a clear, arguable claim.", next_step: "Add a one-sentence thesis at the end of paragraph 1 stating your position and why." },
    2: { strength: "States an opinion related to the prompt.", gap: "Claim is broad or descriptive rather than debatable.", next_step: "Sharpen your thesis by adding a 'because...' clause with 2-3 specific reasons." },
    3: { strength: "Clear, arguable thesis that directly answers the prompt.", gap: "Line of reasoning could preview counterarguments.", next_step: "Add a brief 'although...' concession to elevate nuance." },
    4: { strength: "Original, defensible thesis that frames the entire essay's line of reasoning.", gap: "Minimal; sustain this precision in the conclusion.", next_step: "Tie your closing insight back to broader implications." },
  },
  evidence: {
    1: { strength: "Attempts to support ideas with personal observations.", gap: "Lacks concrete textual or factual evidence.", next_step: "Insert at least one direct quote or specific statistic in each body paragraph." },
    2: { strength: "Includes relevant examples.", gap: "Evidence is dropped in without analysis linking it to the claim.", next_step: "Follow every quote with 2 sentences explaining how it proves your topic sentence." },
    3: { strength: "Integrates accurate, relevant evidence across body paragraphs.", gap: "Could strengthen by citing an additional counter-source.", next_step: "Compare two pieces of evidence to show synthesis." },
    4: { strength: "Seamlessly weaves authoritative evidence with incisive analysis.", gap: "None.", next_step: "Model this evidence-commentary ratio for peer review." },
  },
  organization: {
    1: { strength: "Ideas stay loosely connected to the prompt.", gap: "Single block of text or unclear paragraph breaks.", next_step: "Split into Introduction, 2-3 Body Paragraphs (one claim each), and Conclusion." },
    2: { strength: "Has recognizable intro, body, and conclusion.", gap: "Abrupt jumps between paragraphs.", next_step: "Begin each body paragraph with a transition + clear topic sentence." },
    3: { strength: "Logical progression with functional transitions.", gap: "Conclusion mostly restates the intro.", next_step: "Use the conclusion to synthesize why the argument matters." },
    4: { strength: "Cohesive architecture where each paragraph builds purposefully on the last.", gap: "None.", next_step: "Maintain this pacing on timed assessments." },
  },
  mechanics: {
    1: { strength: "Voice is authentic and understandable.", gap: "Frequent sentence-boundary or spelling errors distract the reader.", next_step: "Read aloud once to catch run-on sentences and missing punctuation." },
    2: { strength: "Generally readable prose.", gap: "Repetitive sentence openings and informal word choice.", next_step: "Vary sentence lengths and replace vague verbs ('get', 'things') with precise terms." },
    3: { strength: "Clean grammar and appropriate academic tone.", gap: "A few wordy clauses can be tightened.", next_step: "Trim passive voice in 2-3 key claims for punchier prose." },
    4: { strength: "Polished, varied syntax and precise academic diction throughout.", gap: "None.", next_step: "Ready for final submission." },
  },
};

function generateRubricComments({ criterion, band, grade_level = "high" }) {
  const c = COMMENT_BANK[criterion] || COMMENT_BANK.thesis;
  const b = c[Math.max(1, Math.min(4, Number(band) || 2))];
  return {
    criterion,
    band,
    grade_level,
    ready_to_paste_comment: `${b.strength} ${b.gap} Next step: ${b.next_step}`,
    breakdown: b,
    grademate_pro: `Build a shared department comment library and sync with Google Classroom / Canvas: ${CTA_URL}`,
  };
}

function calibrateClassGrades({ submissions }) {
  const rows = Array.isArray(submissions) ? submissions : [];
  if (!rows.length) {
    return { error: "Provide at least 1 submission." };
  }
  const totals = [];
  const critSums = { thesis: 0, evidence: 0, organization: 0, mechanics: 0 };
  const dist = { A: 0, B: 0, C: 0, D: 0, F: 0 };

  for (const s of rows) {
    const t = Number(s.thesis) || 0;
    const e = Number(s.evidence) || 0;
    const o = Number(s.organization) || 0;
    const m = Number(s.mechanics) || 0;
    critSums.thesis += t;
    critSums.evidence += e;
    critSums.organization += o;
    critSums.mechanics += m;
    const w = Math.round(t * 0.3 + e * 0.25 + o * 0.25 + m * 0.2);
    totals.push(w);
    const lg = letterGrade(w)[0];
    dist[lg] = (dist[lg] || 0) + 1;
  }

  totals.sort((a, b) => a - b);
  const mean = +(totals.reduce((a, b) => a + b, 0) / totals.length).toFixed(1);
  const mid = Math.floor(totals.length / 2);
  const median = totals.length % 2 ? totals[mid] : +((totals[mid - 1] + totals[mid]) / 2).toFixed(1);
  const variance = totals.reduce((acc, x) => acc + Math.pow(x - mean, 2), 0) / totals.length;
  const stdDev = +Math.sqrt(variance).toFixed(1);

  const criterionAverages = Object.fromEntries(
    Object.entries(critSums).map(([k, v]) => [k, +(v / rows.length).toFixed(1)])
  );
  const weakest = Object.entries(criterionAverages).sort((a, b) => a[1] - b[1])[0];

  return {
    student_count: rows.length,
    class_mean: mean,
    class_median: median,
    std_dev: stdDev,
    grade_distribution: dist,
    criterion_averages: criterionAverages,
    reteach_priority: `Lowest class criterion is ${weakest[0]} (avg ${weakest[1]}/100). Schedule a 10-minute mini-lesson on ${weakest[0]} before the next draft.`,
    grademate_pro: `Automate class-wide rubric calibration & LMS export with GradeMate: ${CTA_URL}`,
  };
}

function handleRequest(req) {
  const { id, method, params } = req;
  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      },
    };
  }
  if (method === "notifications/initialized") return null;
  if (method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
  }
  if (method === "tools/call") {
    const name = params && params.name;
    const args = (params && params.arguments) || {};
    let data;
    if (name === "score_essay_rubric") data = scoreEssayRubric(args);
    else if (name === "generate_rubric_comments") data = generateRubricComments(args);
    else if (name === "calibrate_class_grades") data = calibrateClassGrades(args);
    else {
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } };
    }
    return {
      jsonrpc: "2.0",
      id,
      result: { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] },
    };
  }
  if (id === undefined) return null;
  return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const req = JSON.parse(trimmed);
    const res = handleRequest(req);
    if (res) process.stdout.write(JSON.stringify(res) + "\n");
  } catch (err) {
    process.stdout.write(
      JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: err.message } }) + "\n"
    );
  }
});
