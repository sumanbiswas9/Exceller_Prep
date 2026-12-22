import type {
  BusinessWritingTask,
  GeneratableSectionId,
  ListeningItem,
  McqItem,
  ReadingPassageItem,
  SituationalItem,
  SpeakingEvaluation,
  SpokenTopicItem,
  WritingEvaluation,
} from "../schemas";

export const FALLBACK_GRAMMAR: McqItem[] = [
  {
    id: "fb-gram-1",
    topic: "Subject-Verb Agreement",
    question:
      "Select the grammatically correct sentence for a project status email.",
    options: [
      "The migration checklist, along with the rollback scripts, are ready for QA.",
      "The migration checklist, along with the rollback scripts, is ready for QA.",
      "The migration checklist, along with the rollback scripts, were ready for QA.",
      "The migration checklist, along with the rollback scripts, have been ready for QA.",
    ],
    correctIndex: 1,
    explanation:
      "The singular subject 'checklist' governs the verb; 'along with the rollback scripts' is a parenthetical phrase that does not make the subject plural.",
  },
  {
    id: "fb-gram-2",
    topic: "Parallelism",
    question: "Choose the sentence with proper parallel structure.",
    options: [
      "The analyst was tasked with auditing logs, verifying permissions, and to draft the incident note.",
      "The analyst was tasked with auditing logs, verifying permissions, and drafting the incident note.",
      "The analyst was tasked to audit logs, verifying permissions, and draft the incident note.",
      "The analyst was tasked with log auditing, to verify permissions, and drafting the incident note.",
    ],
    correctIndex: 1,
    explanation:
      "All three list items should share the same gerund form: 'auditing', 'verifying', and 'drafting'.",
  },
  {
    id: "fb-gram-3",
    topic: "Modifiers",
    question: "Identify the sentence free of a dangling modifier.",
    options: [
      "After reviewing the SLA breach, the escalation policy was updated by the lead.",
      "After reviewing the SLA breach, the lead updated the escalation policy.",
      "Reviewing the SLA breach, the escalation policy needed an immediate update.",
      "Upon reviewing the SLA breach, changes were approved in the escalation policy.",
    ],
    correctIndex: 1,
    explanation:
      "The opening participial phrase must modify the actor immediately following the comma, which is 'the lead'.",
  },
  {
    id: "fb-gram-4",
    topic: "Tenses",
    question:
      "By the time the client joins tomorrow's review, engineering ____ the hotfix.",
    options: [
      "will deploy",
      "has deployed",
      "will have deployed",
      "is deploying",
    ],
    correctIndex: 2,
    explanation:
      "The future perfect tense ('will have deployed') expresses an action completed prior to a specified future moment.",
  },
  {
    id: "fb-gram-5",
    topic: "Conciseness",
    question: "Choose the most concise and professional revision.",
    options: [
      "Due to the fact that the API timed out, we delayed the release.",
      "Because the API timed out, we delayed the release.",
      "Owing to the reason that the API timed out, we delayed the release.",
      "On account of the fact that the API timed out, we delayed the release.",
    ],
    correctIndex: 1,
    explanation:
      "'Because' replaces wordy phrases like 'due to the fact that' without losing meaning.",
  },
  {
    id: "fb-gram-6",
    topic: "Pronoun Clarity",
    question: "Select the sentence with unambiguous pronoun reference.",
    options: [
      "When Maya briefed Priya on the audit, she noted three missing controls.",
      "During the audit briefing, Maya informed Priya about three missing controls.",
      "When Maya briefed Priya, her report showed three missing controls.",
      "Maya briefed Priya and she sent the audit update afterward.",
    ],
    correctIndex: 1,
    explanation:
      "Rewriting removes the ambiguous pronoun 'she' so the reader immediately knows who communicated the findings.",
  },
];

export const FALLBACK_SITUATIONAL: SituationalItem[] = [
  {
    id: "fb-sit-1",
    topic: "Escalation",
    taskType: "best-reply",
    scenario:
      "A client director emails at 6 PM flagging a minor dashboard formatting defect and demanding an emergency release tonight, even though no data accuracy is impacted.",
    question: "Which reply best balances empathy, clarity, and scope control?",
    options: [
      "We cannot do emergency releases for minor CSS bugs. Please wait until next sprint.",
      "Thank you for flagging this. I confirmed data accuracy is unaffected. We can include the fix in Friday's scheduled release—or arrange an expedited patch tomorrow morning if this impacts an executive review. Please confirm your priority.",
      "Sure, I will pull the entire team online tonight to fix it immediately.",
      "That issue was probably introduced during your team's last data upload.",
    ],
    correctIndex: 1,
    explanation:
      "This acknowledges the concern, reassures on data integrity, offers a pragmatic schedule option, and keeps ownership professional.",
    modelAnswer:
      "Thank you for flagging this. I confirmed the underlying figures are accurate and unaffected. Our next scheduled release is Friday, and we can prioritize this visual fix there—or schedule an expedited morning patch if needed for an executive briefing.",
  },
  {
    id: "fb-sit-2",
    topic: "Tone Identification",
    taskType: "tone-id",
    scenario: "Review the short internal message sent after a missed handoff.",
    emailDraft:
      "As previously stated twice, the spec was due yesterday. I cannot move forward until someone actually completes their part.",
    question: "How is this message most likely perceived by a colleague?",
    options: [
      "Collaborative and solution-oriented",
      "Neutral and purely factual",
      "Condescending and defensive",
      "Encouraging and assertive",
    ],
    correctIndex: 2,
    explanation:
      "Phrases like 'as previously stated twice' and 'actually completes' signal frustration and assign blame rather than solving the blocker.",
    modelAnswer:
      "Could we align on an updated ETA for the spec? I need the final section to start QA and want to flag any dependencies early.",
  },
  {
    id: "fb-sit-3",
    topic: "Email Revision",
    taskType: "fix-email",
    scenario: "A junior engineer drafted this update for a stakeholder.",
    emailDraft:
      "Hey, server broke today so stuff is slow. Working on it, will ping maybe later.",
    question: "Which revision meets enterprise communication standards?",
    options: [
      "Hi team, the server is broken and we are looking at it. Sorry.",
      "Hi all, we observed elevated API latency starting at 10:15 UTC due to a database connection spike. Engineers are scaling pool capacity, and the next status update will be sent by 11:00 UTC.",
      "FYI server issues today. Do not submit tickets.",
      "We apologize profusely for the catastrophic failure of our platform.",
    ],
    correctIndex: 1,
    explanation:
      "Effective incident updates specify impact, start time, active remediation, and a concrete next update commitment.",
    modelAnswer:
      "Hi all, we observed elevated API latency starting at 10:15 UTC due to a database connection spike. Engineering is actively mitigating the issue, and I will share the next update by 11:00 UTC.",
  },
  {
    id: "fb-sit-4",
    topic: "Ownership",
    taskType: "best-reply",
    scenario:
      "You realize you attached an outdated cost sheet to a proposal sent 20 minutes ago to a prospective client.",
    question: "What is the most appropriate immediate action?",
    options: [
      "Wait to see if the client notices during the meeting next week.",
      "Blame the finance team for saving files with confusing names.",
      "Send a brief follow-up email with the corrected sheet clearly labeled, apologize concisely for the oversight, and summarize the key updated figure.",
      "Recall the email silently without sending a corrected document.",
    ],
    correctIndex: 2,
    explanation:
      "Prompt, transparent correction protects credibility and prevents downstream decision errors.",
    modelAnswer:
      "Please find the corrected cost sheet attached (v2), replacing the earlier version sent 20 minutes ago. Apologies for the oversight—the updated total is highlighted on Tab 1.",
  },
  {
    id: "fb-sit-5",
    topic: "Cross-Team Alignment",
    taskType: "best-reply",
    scenario:
      "Product and Security disagree on whether a new feature can launch before a penetration test finishes.",
    question: "Which communication moves the decision forward responsibly?",
    options: [
      "Ignore Security's feedback so the launch date stays green.",
      "Summarize the launch value, list the open security risk clearly, and propose a short risk-acceptance meeting with both leads and documented sign-off criteria.",
      "Tell Product that Security always blocks delivery.",
      "Delay the launch indefinitely without sharing a recovery plan.",
    ],
    correctIndex: 1,
    explanation:
      "Framing trade-offs objectively with explicit sign-off criteria accelerates aligned governance decisions.",
    modelAnswer:
      "Let us hold a 20-minute review today covering open medium/high findings, customer impact, and temporary mitigations so Product and Security can agree on either a scoped launch or revised date.",
  },
  {
    id: "fb-sit-6",
    topic: "Stakeholder Management",
    taskType: "tone-id",
    scenario: "Read this reply to an executive asking for an earlier milestone.",
    emailDraft:
      "We can deliver Phase 1 by June 10 if reporting exports move to Phase 2. If full scope is required, June 24 remains the earliest reliable date.",
    question: "Which tone best describes this message?",
    options: [
      "Rigid and uncooperative",
      "Transparent, analytical, and constructive",
      "Overpromising and vague",
      "Passive-aggressive",
    ],
    correctIndex: 1,
    explanation:
      "It presents clear scope-schedule trade-offs without blame, enabling informed executive prioritization.",
    modelAnswer:
      "We can meet June 10 with scoped reporting deferred to Phase 2, or retain full scope with reliable delivery on June 24.",
  },
];

export const FALLBACK_READING: ReadingPassageItem[] = [
  {
    id: "fb-read-1",
    topic: "Inference",
    passage:
      "Enterprise teams adopting generative AI frequently mistake pilot accuracy for production readiness. In controlled proofs of concept, prompts are curated and edge cases are filtered out manually. Once deployed to live workflows, however, input ambiguity, stale retrieval indexes, and compliance boundaries surface quickly. Organizations that sustain measurable ROI invest early in automated regression evaluations and clear human-escalation thresholds rather than solely upgrading to larger foundation models.",
    question: "What is the author's primary recommendation for sustaining AI ROI?",
    options: [
      "Always replace smaller models with the largest available foundation model.",
      "Prioritize automated evaluations and human-escalation policies before scaling.",
      "Avoid production deployments until prompts can be manually curated forever.",
      "Restrict generative AI exclusively to isolated proof-of-concept teams.",
    ],
    correctIndex: 1,
    explanation:
      "The final sentence explicitly emphasizes automated regression evaluations and human-escalation thresholds over simply using larger models.",
  },
  {
    id: "fb-read-2",
    topic: "Main Idea",
    passage:
      "Asynchronous documentation is not a replacement for live engineering discussion; rather, it acts as a decision ledger that preserves context across time zones. When architectural trade-offs live only inside ephemeral chat threads, newly onboarded engineers either repeat failed experiments or hesitate to refactor legacy modules. Writing a concise decision record takes minutes yet prevents weeks of misaligned assumptions later in the delivery cycle.",
    question: "Which statement best captures the passage's central claim?",
    options: [
      "Live meetings should be eliminated completely in distributed teams.",
      "Long formal specifications eliminate all legacy software defects.",
      "Concise written decision records preserve reasoning and prevent costly misalignment.",
      "Chat tools are unsuitable for technical onboarding discussions.",
    ],
    correctIndex: 2,
    explanation:
      "The passage frames asynchronous docs as a complementary ledger that protects long-term context and reduces duplicated mistakes.",
  },
  {
    id: "fb-read-3",
    topic: "Analytical Reasoning",
    passage:
      "During a quarter-long cloud optimization initiative, Team Alpha reduced compute bills by 28% by right-sizing over-provisioned instances and scheduling non-production shutdowns. Over the same period, average P95 latency rose marginally from 140 ms to 152 ms, remaining comfortably beneath the 220 ms SLA ceiling. Leadership concluded the initiative met operational targets without degrading customer commitments.",
    question: "Which conclusion is directly supported by the passage?",
    options: [
      "P95 latency breached the SLA after right-sizing.",
      "The cost savings achieved came with a minor latency trade-off still inside SLA.",
      "Non-production shutdowns caused 100% of the P95 latency increase.",
      "Leadership rejected the optimization because latency increased.",
    ],
    correctIndex: 1,
    explanation:
      "Latency moved from 140 ms to 152 ms while staying well below the 220 ms SLA limit, satisfying operational commitments.",
  },
  {
    id: "fb-read-4",
    topic: "Tone & Purpose",
    passage:
      "Automated test suites provide high confidence only when assertions reflect genuine business invariants. Teams that chase headline coverage percentages often author brittle tests tied to private implementation details. Every internal refactor then triggers dozens of false failures, eroding developer trust until engineers begin bypassing the suite entirely.",
    question: "Why does the author caution against chasing headline coverage metrics?",
    options: [
      "High coverage guarantees zero production incidents.",
      "Coverage-driven brittle tests can create false failures and reduce trust in the suite.",
      "Refactoring should be banned once unit tests exist.",
      "Business invariants cannot be tested automatically.",
    ],
    correctIndex: 1,
    explanation:
      "Tests coupled to internal details break on harmless refactors, producing false alarms that undermine developer confidence.",
  },
];

export const FALLBACK_LISTENING: ListeningItem[] = [
  {
    id: "fb-lis-1",
    topic: "Project Update",
    title: "Release Readiness Briefing",
    transcript:
      "Good morning everyone. Quick update on the Payments 2.4 release scheduled for Thursday. Load testing completed yesterday with zero errors at peak traffic, and database migrations passed in staging. The only open item is updating the retry policy documentation for the partner bank webhook, which Arjun will finalize by 4 PM today. Provided security signs off on the automated dependency scan before noon tomorrow, we will proceed with the canary rollout at 10 percent traffic.",
    question: "What gate must clear before tomorrow's canary rollout proceeds?",
    options: [
      "Completing initial load testing",
      "Security sign-off on the automated dependency scan",
      "Re-running failed staging database migrations",
      "Scaling canary traffic directly to 100 percent",
    ],
    correctIndex: 1,
    explanation:
      "The speaker states the rollout proceeds provided security signs off on the dependency scan before noon tomorrow.",
  },
  {
    id: "fb-lis-2",
    topic: "Incident Review",
    title: "Customer Support Queue Delay",
    transcript:
      "During Tuesday's morning window, ticket assignment latency jumped from thirty seconds to fourteen minutes. Investigation traced the slowdown to a cache invalidation job that ran synchronously inside the request thread instead of a background worker. Moving that job to an asynchronous queue restored normal latency within twenty minutes. Going forward, the team will add queue-depth alerts and enforce timeouts on all cache housekeeping tasks.",
    question: "What caused the fourteen-minute ticket assignment delay?",
    options: [
      "A regional network outage affecting email routing",
      "Insufficient support agents logged into the portal",
      "A synchronous cache invalidation job blocking the request thread",
      "An expired SSL certificate on the customer dashboard",
    ],
    correctIndex: 2,
    explanation:
      "The transcript identifies a synchronous cache invalidation job inside the request thread as the root cause.",
  },
  {
    id: "fb-lis-3",
    topic: "Client Alignment",
    title: "Quarterly Analytics Scope",
    transcript:
      "Thank you for joining the scope call. To meet the end-of-quarter executive presentation, our recommendation is to deliver the revenue trend view and churn cohort export in sprint one. The custom forecasting simulator depends on historical ERP fields that are still being cleaned, so we propose moving that capability into the following month. This keeps the board deck on schedule while avoiding unreliable forecast outputs.",
    question: "Why is the custom forecasting simulator proposed for next month?",
    options: [
      "It was permanently canceled by the board.",
      "It depends on historical ERP fields that are still being cleaned.",
      "The team lacks frontend engineers to draw charts.",
      "The revenue trend view uses the same forecasting API.",
    ],
    correctIndex: 1,
    explanation:
      "Historical ERP fields required by the simulator are still undergoing data cleaning, making forecasts unreliable if rushed.",
  },
  {
    id: "fb-lis-4",
    topic: "Process Policy",
    title: "API Key Rotation Notice",
    transcript:
      "Reminder to all platform squads: starting next Monday, service API keys must rotate every sixty days instead of ninety. Automated warnings will appear fourteen days before expiry inside the deployment console. Please migrate any legacy keys stored in flat configuration files into the managed secret vault before the end of the sprint to prevent unexpected service interruptions.",
    question: "How many days before expiry will automated rotation warnings appear?",
    options: ["7 days", "14 days", "30 days", "60 days"],
    correctIndex: 1,
    explanation:
      "The announcement explicitly specifies automated warnings appear 14 days prior to key expiration.",
  },
];

export const FALLBACK_SPOKEN: SpokenTopicItem[] = [
  {
    id: "fb-spk-1",
    title: "Managing Competing Deadlines",
    prompt:
      "Describe a situation where you had to manage two urgent deliverables simultaneously. Explain how you prioritized, communicated trade-offs, and ensured quality.",
    evaluationTips: [
      "Open with brief context using the STAR framework",
      "State the explicit prioritization criteria you applied",
      "Quantify the outcome and reflect on one takeaway",
    ],
  },
  {
    id: "fb-spk-2",
    title: "Responsible AI in Enterprise Teams",
    prompt:
      "How should software engineering teams balance rapid adoption of generative AI tools with accuracy, data privacy, and human accountability?",
    evaluationTips: [
      "Present a balanced view covering productivity and risk",
      "Use two concrete examples such as code review or data redaction",
      "Conclude with a concise, actionable recommendation",
    ],
  },
];

export const FALLBACK_WRITING: BusinessWritingTask[] = [
  {
    id: "fb-wrt-1",
    title: "Delayed Milestone Stakeholder Email",
    format: "email",
    scenario:
      "You are the project coordinator for a client analytics portal. Integration testing uncovered a data-mapping inconsistency requiring 4 additional business days. Write a professional email to the client sponsor explaining the delay, current impact, mitigation plan, and updated delivery date.",
    requirements: [
      "State the revised timeline clearly in the opening paragraph",
      "Summarize the root cause without technical jargon or blame",
      "Outline concrete mitigation steps and next check-in time",
      "Maintain an accountable, reassuring executive tone",
    ],
    recommendedWordMin: 130,
    recommendedWordMax: 220,
    modelSample:
      "Subject: Revised Delivery Timeline – Client Analytics Portal UAT\n\nDear Ms. Rao,\n\nI am writing to inform you that our User Acceptance Testing milestone will move from May 12 to May 16 (four business days). During integration testing yesterday, we identified a data-mapping inconsistency affecting two historical revenue fields. Because data accuracy is critical for your executive reporting, we chose to resolve this fully before handoff rather than deliver compromised metrics.\n\nOur data engineering team has isolated the mapping rule and is updating the transformation pipeline today. Full regression checks will run on May 14 and May 15, followed by a clean staging deployment on the morning of May 16. All other dashboard modules remain unaffected.\n\nI will share a mid-week validation summary by Wednesday at 3:00 PM and remain available for a brief call if you would like to review the mitigation plan together.\n\nBest regards,\nProject Coordination Lead",
  },
  {
    id: "fb-wrt-2",
    title: "Executive Incident Summary Report",
    format: "report",
    scenario:
      "Your internal onboarding API experienced 22 minutes of elevated 502 errors after a configuration deployment introduced a malformed connection string. Draft a concise post-incident summary for engineering leadership covering timeline, impact, resolution, and preventive actions.",
    requirements: [
      "Use structured headings (Impact, Root Cause, Resolution, Preventive Actions)",
      "Keep tone objective and blameless",
      "Include measurable owners or target safeguards",
    ],
    recommendedWordMin: 140,
    recommendedWordMax: 240,
    modelSample:
      "Subject: Post-Incident Summary – Onboarding API 502 Errors\n\nImpact: From 14:10 to 14:32 UTC, the internal onboarding API returned HTTP 502 errors on approximately 38% of requests, delaying new-user provisioning during that 22-minute window. No data loss occurred.\n\nRoot Cause: A scheduled configuration deployment introduced a malformed database connection string that lacked automated schema validation prior to rollout.\n\nResolution: On-call engineers triggered an automated rollback at 14:26 UTC and verified error rates returned to baseline (<0.1%) by 14:32 UTC.\n\nPreventive Actions:\n1. Add strict CI schema validation for all environment configuration templates.\n2. Gate production deployments behind a 5% canary health check with automatic rollback.\n3. Schedule a follow-up readiness check during Friday's reliability review.",
  },
];

export const FALLBACK_DEDUCTIVE: McqItem[] = [
  {
    id: "fb-ded-1",
    topic: "Syllogism",
    question:
      "Statements: All cloud engineers are developers. Some developers are architects. Conclusions: (I) Some cloud engineers are architects. (II) Some architects are developers.",
    options: [
      "Only Conclusion I follows",
      "Only Conclusion II follows",
      "Both Conclusions I and II follow",
      "Neither conclusion follows",
    ],
    correctIndex: 1,
    explanation:
      "Converting 'Some developers are architects' strictly yields 'Some architects are developers'. No direct link forces cloud engineers to be architects.",
  },
  {
    id: "fb-ded-2",
    topic: "Ordering",
    question:
      "Five analysts (P, Q, R, S, T) sit in a row facing north. P is immediately left of Q. R is at the far right end (5th). T sits directly between Q and S. Who sits in the middle (3rd position)?",
    options: ["P", "Q", "S", "T"],
    correctIndex: 3,
    explanation:
      "The unique valid seating from left to right is P, Q, T, S, R. Therefore T occupies the 3rd (middle) position.",
  },
  {
    id: "fb-ded-3",
    topic: "Statement & Conclusion",
    question:
      "Statement: 'Only certified vendors may access the production staging vault.' Which statement must be true?",
    options: [
      "Every certified vendor accesses the staging vault daily.",
      "If a vendor accesses the staging vault, that vendor is certified.",
      "Uncertified vendors have read-only access to the vault.",
      "No internal employee may access the staging vault.",
    ],
    correctIndex: 1,
    explanation:
      "'Only A may B' logically means 'If B, then A'. Accessing the vault therefore implies the vendor holds certification.",
  },
  {
    id: "fb-ded-4",
    topic: "Syllogism",
    question:
      "Statements: No unencrypted backup is compliant. All archival snapshots are compliant. Which conclusion strictly follows?",
    options: [
      "Some archival snapshots are unencrypted backups.",
      "No archival snapshot is an unencrypted backup.",
      "All compliant files are archival snapshots.",
      "Some compliant files are unencrypted.",
    ],
    correctIndex: 1,
    explanation:
      "Archival snapshots lie entirely inside the compliant set, which is disjoint from unencrypted backups.",
  },
  {
    id: "fb-ded-5",
    topic: "Conditional Logic",
    question:
      "Rule: If a pull request modifies authentication code, two senior approvals are required. PR #412 has only one senior approval and was merged. Assuming the rule was followed, what must be true?",
    options: [
      "PR #412 modified authentication code.",
      "PR #412 did not modify authentication code.",
      "Two approvals are never enforced.",
      "One senior engineer approved twice.",
    ],
    correctIndex: 1,
    explanation:
      "By contrapositive (modus tollens), lacking two senior approvals proves the PR did not modify authentication code.",
  },
  {
    id: "fb-ded-6",
    topic: "Ordering",
    question:
      "Four deployments (A, B, C, D) occur sequentially on Monday. B occurs immediately after A. D occurs before C. A occurs after C. Which deployment is second?",
    options: ["A", "B", "C", "D"],
    correctIndex: 2,
    explanation:
      "The constraints yield the unique order D -> C -> A -> B, placing C in the second slot.",
  },
];

export const FALLBACK_AI_LITERACY: McqItem[] = [
  {
    id: "fb-ai-1",
    topic: "AI Foundations & Generative AI",
    question: "What primarily characterizes a foundation model in modern AI?",
    options: [
      "A rule-based script hard-coded for one narrow spreadsheet formula",
      "A large model pre-trained on broad data that can be adapted to many downstream tasks",
      "A deterministic SQL index used exclusively for exact keyword matching",
      "A model trained only on labeled binary classification tables",
    ],
    correctIndex: 1,
    explanation:
      "Foundation models learn general representations from vast pre-training corpora and adapt via prompting or fine-tuning to diverse tasks.",
  },
  {
    id: "fb-ai-2",
    topic: "AI Foundations & Generative AI",
    question: "Why do Large Language Models sometimes hallucinate plausible yet false facts?",
    options: [
      "They run out of system RAM during punctuation checks",
      "They predict statistically likely next tokens rather than verifying truth against a factual database",
      "They refuse to read prompts longer than ten words",
      "They only generate output from encrypted local logs",
    ],
    correctIndex: 1,
    explanation:
      "Autoregressive LLMs optimize token probability distributions rather than logical truth, so unsupported claims can read fluently.",
  },
  {
    id: "fb-ai-3",
    topic: "Prompt Engineering & AI Productivity",
    question: "Which prompt design technique most reliably improves structured JSON extraction?",
    options: [
      "Asking the model to 'be super creative and improvise'",
      "Providing an explicit schema, constraints, and one or two few-shot examples",
      "Repeating the question in all capital letters",
      "Omitting field names so the model chooses them dynamically",
    ],
    correctIndex: 1,
    explanation:
      "Explicit output schemas paired with concrete examples tightly constrain formatting and cut downstream parse errors.",
  },
  {
    id: "fb-ai-4",
    topic: "Prompt Engineering & AI Productivity",
    question: "When using GitHub Copilot on proprietary code, what is the best engineering habit?",
    options: [
      "Merge generated suggestions directly to production without review",
      "Paste production API secrets into comments to improve accuracy",
      "Review suggestions for correctness, security vulnerabilities, licensing, and add unit tests",
      "Disable static analysis because AI output is guaranteed safe",
    ],
    correctIndex: 2,
    explanation:
      "AI coding assistants accelerate drafting, but engineers remain accountable for security, accuracy, and test verification.",
  },
  {
    id: "fb-ai-5",
    topic: "Advanced AI Systems",
    question: "What problem does Retrieval-Augmented Generation (RAG) primarily solve?",
    options: [
      "Increasing CPU clock speed on mobile browsers",
      "Grounding model responses in fresh, domain-specific external documents without retraining",
      "Compressing PNG images inside web applications",
      "Replacing all unit tests with random text generation",
    ],
    correctIndex: 1,
    explanation:
      "RAG retrieves relevant external passages at query time and injects them as context to reduce hallucinations and keep knowledge current.",
  },
  {
    id: "fb-ai-6",
    topic: "Advanced AI Systems",
    question: "How does an agentic AI workflow differ from a single-turn LLM prompt?",
    options: [
      "It can only output plain text shorter than 50 tokens",
      "It plans multi-step actions, invokes external tools, observes results, and iterates toward a goal",
      "It requires zero guardrails or human oversight",
      "It never sends inputs to a language model",
    ],
    correctIndex: 1,
    explanation:
      "Agentic systems combine reasoning loops with tool calls and feedback checks to execute multi-step workflows.",
  },
  {
    id: "fb-ai-7",
    topic: "Responsible AI & Evaluation",
    question: "Why should teams build a curated evaluation dataset (golden set) before changing prompts?",
    options: [
      "To objectively measure regressions in accuracy, formatting, and latency across changes",
      "To guarantee the LLM always runs with zero token cost",
      "To bypass organizational privacy reviews",
      "To eliminate the need for human domain experts",
    ],
    correctIndex: 0,
    explanation:
      "A golden evaluation set enables repeatable benchmarking so prompt or model edits do not silently degrade quality.",
  },
  {
    id: "fb-ai-8",
    topic: "Responsible AI & Evaluation",
    question: "Which practice best mitigates bias and risk in AI-assisted hiring screening?",
    options: [
      "Letting an unvalidated model auto-reject candidates with no appeal path",
      "Keeping model criteria secret from compliance reviewers",
      "Auditing outputs across demographic slices, enforcing human-in-the-loop review, and documenting criteria",
      "Training solely on historical hiring decisions without fairness testing",
    ],
    correctIndex: 2,
    explanation:
      "Fairness audits, transparent criteria, and accountable human review prevent historical bias from becoming automated discrimination.",
  },
];

export const FALLBACK_TECHNICAL: McqItem[] = [
  {
    id: "fb-tech-1",
    topic: "Programming Logic & Problem Solving",
    question: "What is the printed output of the following Python snippet?",
    codeSnippet: "nums = [1, 2, 3, 4]\nres = [x * 2 for x in nums if x % 2 == 0]\nprint(res)",
    codeLanguage: "python",
    options: ["[2, 4, 6, 8]", "[4, 8]", "[2, 4]", "[1, 3]"],
    correctIndex: 1,
    explanation:
      "The comprehension filters even values (2 and 4) and doubles each, producing [4, 8].",
  },
  {
    id: "fb-tech-2",
    topic: "DSA & Complexity",
    question: "What is the average-case time complexity of looking up a key in a hash table vs binary search in a sorted array?",
    options: [
      "O(n) vs O(log n)",
      "O(1) vs O(log n)",
      "O(log n) vs O(1)",
      "O(1) vs O(n)",
    ],
    correctIndex: 1,
    explanation:
      "Hash tables offer O(1) expected lookup via hashing, while binary search halves the search interval in O(log n) steps.",
  },
  {
    id: "fb-tech-3",
    topic: "DSA & Complexity",
    question: "Which algorithm is best suited to find the first pair in an unsorted array that sums to a target in O(n) time?",
    options: [
      "Nested loops checking every pair",
      "Single pass storing seen values in a hash set",
      "Bubble sort followed by linear scan",
      "Recursive Fibonacci traversal",
    ],
    correctIndex: 1,
    explanation:
      "Checking whether (target - current) exists in a hash set finds the pair in linear O(n) time and O(n) space.",
  },
  {
    id: "fb-tech-4",
    topic: "Software Engineering Fundamentals",
    question: "Which SQL query counts employees per department with more than 5 employees?",
    codeSnippet: "SELECT dept_id, COUNT(*) AS cnt\nFROM employees\nGROUP BY dept_id\n___ COUNT(*) > 5;",
    codeLanguage: "sql",
    options: ["WHERE", "HAVING", "FILTER", "ORDER BY"],
    correctIndex: 1,
    explanation:
      "HAVING filters grouped aggregate results, whereas WHERE filters individual rows prior to grouping.",
  },
  {
    id: "fb-tech-5",
    topic: "Software Engineering Fundamentals",
    question: "Which HTTP method is defined as idempotent for replacing a resource representation at a known URI?",
    options: ["POST", "PUT", "CONNECT", "PATCH (always non-idempotent)"],
    correctIndex: 1,
    explanation:
      "Repeating the same PUT request produces the same resulting resource state, satisfying idempotency.",
  },
  {
    id: "fb-tech-6",
    topic: "Software Engineering Fundamentals",
    question: "Which Git command creates a new commit that safely undoes an already-pushed commit without rewriting history?",
    options: ["git reset --hard", "git revert <commit>", "git push --force", "git clean -fd"],
    correctIndex: 1,
    explanation:
      "`git revert` records an inverse commit, preserving shared branch history for collaborators.",
  },
  {
    id: "fb-tech-7",
    topic: "Modern Engineering Awareness",
    question: "What is the key security difference between a static API key and a short-lived OAuth/JWT access token?",
    options: [
      "API keys automatically expire every 60 seconds by default",
      "Short-lived tokens carry scoped permissions and expiration, limiting blast radius if leaked",
      "API keys cannot be transmitted over HTTPS",
      "JWTs should always be stored inside public Git repositories",
    ],
    correctIndex: 1,
    explanation:
      "Short-lived scoped tokens minimize exposure window and support fine-grained authorization compared to long-lived API keys.",
  },
  {
    id: "fb-tech-8",
    topic: "Modern Engineering Awareness",
    question: "What is the primary operational benefit of containerizing a service with Docker?",
    options: [
      "It automatically rewrites legacy code in TypeScript",
      "It packages code, runtime, and dependencies for consistent execution across environments",
      "It removes all need for monitoring or logging",
      "It encrypts client Wi-Fi networks automatically",
    ],
    correctIndex: 1,
    explanation:
      "Containers isolate dependencies and runtime configuration so builds behave consistently from development to production.",
  },
];

export function getFallbackSectionData(sectionId: GeneratableSectionId): {
  items: unknown[];
} {
  switch (sectionId) {
    case "english-grammar":
      return { items: FALLBACK_GRAMMAR };
    case "english-situational":
      return { items: FALLBACK_SITUATIONAL };
    case "english-reading":
      return { items: FALLBACK_READING };
    case "english-listening":
      return { items: FALLBACK_LISTENING };
    case "english-spoken":
      return { items: FALLBACK_SPOKEN };
    case "english-writing":
      return { items: FALLBACK_WRITING };
    case "cognitive-deductive":
      return { items: FALLBACK_DEDUCTIVE };
    case "ai-literacy-mcq":
      return { items: FALLBACK_AI_LITERACY };
    case "technical-mcq":
      return { items: FALLBACK_TECHNICAL };
  }
}

export function buildFallbackSpeakingEvaluation(
  transcript: string
): SpeakingEvaluation {
  const words = transcript.trim().split(/\s+/).filter(Boolean).length;
  const fluency = words >= 100 ? 78 : words >= 60 ? 68 : 54;
  const relevance = words >= 50 ? 74 : 60;
  const grammar = 72;
  const vocabulary = words >= 80 ? 74 : 64;
  const structure = words >= 90 ? 75 : 62;
  const overallScore = Math.round(
    (fluency + relevance + grammar + vocabulary + structure) / 5
  );

  return {
    overallScore,
    dimensions: { fluency, grammar, vocabulary, relevance, structure },
    strengths: [
      "Clear attempt to address the assigned workplace prompt",
      `Delivered ${words} words within the assessment window`,
    ],
    improvements: [
      "Configure GEMINI_API_KEY for full AI linguistic and rubric grading",
      "Include one quantified outcome and a concise closing takeaway",
    ],
    summaryFeedback:
      "Offline heuristic evaluation completed based on response length and completion. Add a Gemini API key in .env.local for detailed discourse, grammar, and vocabulary scoring.",
    refinedSample:
      "In a recent sprint, two critical deliverables overlapped before a client milestone. I mapped business impact first, aligned stakeholders on sequencing, and delivered both items without sacrificing QA standards. Clear early escalation eliminated last-minute surprises.",
  };
}

export function buildFallbackWritingEvaluation(
  responseText: string
): WritingEvaluation {
  const words = responseText.trim().split(/\s+/).filter(Boolean).length;
  const hasStructure = responseText.includes("\n");
  const clarity = words >= 110 ? 76 : 62;
  const tone = 75;
  const grammar = 73;
  const structure = hasStructure ? 78 : 60;
  const professionalism = words >= 100 ? 76 : 64;
  const overallScore = Math.round(
    (clarity + tone + grammar + structure + professionalism) / 5
  );

  return {
    overallScore,
    dimensions: { clarity, tone, grammar, structure, professionalism },
    strengths: [
      `Response length (${words} words) evaluated cleanly`,
      hasStructure
        ? "Used paragraphing to improve executive scanability"
        : "Directly addressed the core task",
    ],
    improvements: [
      "Configure GEMINI_API_KEY for granular tone, grammar, and phrasing critique",
      "Verify your opening line states the decision, impact, or revised date immediately",
    ],
    summaryFeedback:
      "Offline heuristic review completed. Configure GEMINI_API_KEY in .env.local for personalized rubric grading and an AI-rewritten executive sample.",
    improvedSample:
      FALLBACK_WRITING[0]?.modelSample ??
      "Thank you for your patience. We have identified the root cause, implemented a verified mitigation plan, and confirmed the updated delivery date.",
  };
}
