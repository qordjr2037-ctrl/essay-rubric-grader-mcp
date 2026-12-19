# essay-rubric-grader-mcp (GradeMate)

Zero-dependency, 100% offline **Model Context Protocol (MCP)** server for teachers, tutors, and writing coaches:

- **`score_essay_rubric`** — Evaluate a student essay draft against a 4-criterion weighted rubric (Thesis & Argument 30%, Evidence & Citations 25%, Organization & Transitions 25%, Mechanics & Style 20%) with letter grade, readability metrics, and priority revision.
- **`generate_rubric_comments`** — Generate ready-to-paste constructive teacher feedback comments (strength, gap, next step) by criterion and band (1–4).
- **`calibrate_class_grades`** — Analyze a batch of student rubric scores for class mean, median, std dev, A–F distribution, and lowest-scoring criterion to reteach next.

## Install

Download the `.mcpb` Desktop Extension bundle from [Releases](https://github.com/qordjr2037-ctrl/essay-rubric-grader-mcp/releases), or run directly via Node.js:

```json
{
  "mcpServers": {
    "essay-rubric-grader": {
      "command": "node",
      "args": ["/path/to/essay-rubric-grader-mcp/bin/essay-rubric-grader-mcp.js"]
    }
  }
}
```

## Full Platform

Need batch grading, custom school rubrics, and a shared department comment library?
Visit [GradeMate](https://4eok.185.8.106.224.sslip.io/h/M114?utm_source=github&utm_medium=readme).
