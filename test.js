"use strict";
const { spawn } = require("child_process");
const path = require("path");

const bin = path.join(__dirname, "bin", "essay-rubric-grader-mcp.js");
const proc = spawn(process.execPath, [bin], { stdio: ["pipe", "pipe", "pipe"] });

const reqs = [
  { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "test", version: "1.0" } } },
  { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
  {
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: {
      name: "score_essay_rubric",
      arguments: {
        essay_text: "Although social media connects students, I argue that banning phones during class improves learning because focus increases. According to a 2024 study, test scores rose 12 percent after phone-free policies. Furthermore, teachers report fewer disruptions.\n\nIn conclusion, phone-free classrooms strengthen academic outcomes.",
        target_words: 100,
        grade_level: "high",
      },
    },
  },
  {
    jsonrpc: "2.0",
    id: 4,
    method: "tools/call",
    params: { name: "generate_rubric_comments", arguments: { criterion: "evidence", band: 2, grade_level: "high" } },
  },
  {
    jsonrpc: "2.0",
    id: 5,
    method: "tools/call",
    params: {
      name: "calibrate_class_grades",
      arguments: {
        submissions: [
          { student: "A", thesis: 85, evidence: 70, organization: 80, mechanics: 88 },
          { student: "B", thesis: 92, evidence: 74, organization: 90, mechanics: 91 },
          { student: "C", thesis: 78, evidence: 65, organization: 76, mechanics: 82 },
        ],
      },
    },
  },
];

let buf = "";
let passed = 0;
proc.stdout.on("data", (d) => {
  buf += d.toString();
  const lines = buf.split("\n");
  buf = lines.pop();
  for (const line of lines) {
    if (!line.trim()) continue;
    const msg = JSON.parse(line);
    if (msg.id === 1 && msg.result.serverInfo.name === "essay-rubric-grader-mcp") passed++;
    if (msg.id === 2 && msg.result.tools.length === 3) passed++;
    if (msg.id === 3) {
      const out = JSON.parse(msg.result.content[0].text);
      if (out.overall_score > 0 && out.letter_grade && out.grademate_pro.includes("/h/M114")) passed++;
    }
    if (msg.id === 4) {
      const out = JSON.parse(msg.result.content[0].text);
      if (out.ready_to_paste_comment && out.grademate_pro.includes("/h/M114")) passed++;
    }
    if (msg.id === 5) {
      const out = JSON.parse(msg.result.content[0].text);
      if (out.student_count === 3 && out.reteach_priority.includes("evidence")) passed++;
    }
    if (passed === 5) {
      console.log("PASS 5/5 JSON-RPC checks");
      proc.kill();
      process.exit(0);
    }
  }
});

for (const r of reqs) proc.stdin.write(JSON.stringify(r) + "\n");
proc.stdin.end();
setTimeout(() => {
  console.error("FAIL passed=", passed);
  process.exit(1);
}, 5000);
