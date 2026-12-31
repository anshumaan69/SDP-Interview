# Software Engineering Methodology, Design, Quality & Testing Report

**Project:** InterviewAI — AI-Assisted Mock Interview & Coding Practice Platform  
**Course Reference:** B.Tech. III Year – IT (Software Engineering, Units 1–5)  
**Document Type:** Comprehensive Academic & Engineering Justification Report  

---

## Unit 1: Introduction to Software Engineering & SDLC Methodology

### 1.1 Addressing the Software Crisis & Characteristics of Good Software
Modern web-based AI platforms face the classic symptoms of the **Software Crisis**: schedule overruns, escalating complexity across distributed services, and brittle coupling between UI, API, and external AI/sandbox providers. To ensure systematic development, InterviewAI is engineered around the core characteristics of good software:
- **Maintainability:** Modular monorepo (`apps/web`, `apps/api`, `packages/shared`) with strict TypeScript contracts.
- **Dependability & Security:** Bcrypt hashing, Redis-backed rate limiting, account lockouts, and isolated code execution.
- **Efficiency:** Redis caching (`meta/options`), indexed PostgreSQL queries, and asynchronous evaluation queues.
- **Usability:** Responsive Next.js 14 interface with real-time feedback, skeleton states, and keyboard-driven IDE ergonomics.

### 1.2 Chosen Process Model: Agile (Scrum) with Iterative Incremental Delivery
For InterviewAI, we adopt **Agile (Scrum) combined with an Iterative & Incremental model** across 2-week sprints:
- **Increment 1:** Authentication, RBAC, and User Profile Management.
- **Increment 2:** Admin Question Bank, CSV Bulk Import, and Audit Logging.
- **Increment 3:** Adaptive Mock Interview Engine & Rubric Evaluation.
- **Increment 4:** Sandboxed Coding Practice IDE (Python, Java, C++) & PDF Readiness Reports.

### 1.3 Why Agile-Incremental? Why NOT Waterfall, Spiral, or Traditional Models?

| Process Model | Why Chosen / Rejected | Engineering Justification |
| --- | --- | --- |
| **Agile (Scrum) + Incremental** | **CHOSEN (Best Fit)** | Requirements for AI prompts, rubric weights, and IDE UX evolve rapidly with user feedback. Sprints deliver working, testable increments every 2 weeks. |
| **Waterfall Model** | **Rejected** | Assumes frozen requirements upfront. In an AI & UX-heavy platform, discovering a rubric flaw or IDE usability issue at the end of a 4-month cycle is prohibitively expensive. |
| **Spiral Model** | **Partially Used / Rejected as Primary** | Excellent for massive, high-budget defense/aerospace systems with formal risk-analysis phases per loop, but adds excessive management overhead for a medium-scale web SaaS team. |
| **Traditional Ad-Hoc ("Code & Fix")** | **Rejected** | Lacks SRS traceability, architectural boundaries, and automated regression testing, leading directly to unmaintainable spaghetti code. |

### 1.4 Documentation, CASE Tools & Professional Ethics
- **Documentation & Standards:** Conforms to **IEEE 830 (SRS)**, **C4 Architecture Model (HLD/LLD)**, and **OpenAPI 3.0 (Swagger)**.
- **CASE Tools Used:**
  - *Upper CASE (Planning/Design):* Draw.io / Mermaid.js (UML), Figma (UI/UX wireframes).
  - *Lower CASE (Implementation/Testing):* VS Code, TypeScript Compiler, Prisma ORM/Studio, Jest, Supertest, Playwright, k6, GitHub Actions CI/CD, Docker.
- **Ethics & Responsibility (ACM/IEEE Code):** Transparent AI disclaimers (advising candidates that scores are practice aids, not hiring decisions), GDPR-compliant 30-day account deletion, and strict confidentiality of hidden test cases.

---

## Unit 2: Software Requirements Engineering

### 2.1 Functional vs. Non-Functional Requirements
- **Functional Requirements (FR):** User registration with OTP verification, adaptive interview loop (difficulty promotion at $\ge 7.5$ and demotion at $\le 4.0$), multi-criteria rubric scoring, sandboxed code execution, PDF report generation, and admin moderation.
- **Non-Functional Requirements (NFR):** API p95 latency $< 200\text{ ms}$ for cached/standard reads, 5-second CPU timeout & 64 KB output cap on code execution, 99.5% availability, and OWASP-compliant authentication.

### 2.2 Elicitation Techniques: Why Chosen vs. Rejected

| Technique | Decision | Justification |
| --- | --- | --- |
| **Prototyping (Interactive UI)** | **CHOSEN** | Essential for validating the Interview Room timer flow and LeetCode-style IDE layout with student candidates before backend integration. |
| **Structured Interviews** | **CHOSEN** | Conducted with placement coordinators, technical interviewers, and final-year students to capture real rubric criteria (Relevance, Correctness, Clarity, Completeness). |
| **FAST (Facilitated Application Specification Technique)** | **CHOSEN** | Joint workshops between developers and stakeholders to resolve scope conflicts (e.g., deferring live video/audio streaming to keep MVP reliable). |
| **QFD (Quality Function Deployment)** | **CHOSEN (for Prioritization)** | Ranked Normal vs. Expected vs. Exciting requirements (e.g., "Normal": login/interview; "Exciting": adaptive difficulty & PDF reports). |
| **Mass Questionnaires** | **Rejected as Primary** | Yields shallow, ambiguous answers for complex technical workflows like code sandboxing or adaptive scoring. |
| **Passive Observation** | **Rejected** | Impractical for observing candidates across distributed remote environments; interviews + prototyping yielded richer insights. |

### 2.3 SRS, Use Cases, User Stories & Requirement Modeling
- Requirements are documented in an **IEEE 830 SRS** (Introduction, Overall Description, Specific Requirements, Traceability Matrix).
- **Use Cases & User Stories** follow the `As a <role>, I want <feature>, so that <benefit>` format, modeled visually via **UML Use Case Diagrams** (Actors: *Candidate*, *Admin*, *LLM Engine*, *Judge0 Sandbox*) with `<<include>>` (e.g., *Submit Answer* `<<include>>` *Evaluate Rubric*) and `<<extend>>` (e.g., *Skip Question*) relationships.

---

## Unit 3: Software Design Concepts & UML Modeling

### 3.1 Architectural & Design Strategy: Object-Oriented + Hybrid Modular Design
- **Chosen Strategy:** **Object-Oriented Design (OOD)** organized into a **3-Tier Layered Architecture** (Presentation Layer $\rightarrow$ REST API & Service Layer $\rightarrow$ Data Access / Infrastructure Layer).
- **Top-Down vs. Bottom-Up Design:** We use a **Hybrid (Sandwich) Strategy**:
  - **Top-Down** for decomposing high-level business domains (*Auth*, *Interview*, *Coding*, *Admin*, *Reports*) into Express routers and service classes.
  - **Bottom-Up** for building reusable foundational primitives first (`@sdp/shared` Zod schemas, `AppError` hierarchy, Prisma database models, Redis client).
- **Why OOD over Pure Function-Oriented Design (FOD)?**
  - FOD focuses on global data structures passed between procedures, which degrades as state machines (like `SessionStatus`: `IN_PROGRESS` $\rightarrow$ `PAUSED` $\rightarrow$ `COMPLETED`) grow. OOD encapsulates domain logic and dependencies inside cohesive service classes (`InterviewService`, `CodingService`, `AuthService`).

### 3.2 Modularization, Coupling & Cohesion
Good software design maximizes **Cohesion** and minimizes **Coupling**:
- **Cohesion Achieved (High):**
  - *Functional Cohesion:* Each service has a single, well-defined responsibility (`PdfReportService` only generates/streams PDFs; `CodeRunnerService` only executes sandboxed code).
- **Coupling Achieved (Low):**
  - *Data & Stamp Coupling:* Layers communicate strictly through typed DTOs and `@sdp/shared` Zod schemas.
  - *Avoided:* **Content Coupling** (no module mutates another's internal state) and **Common Coupling** (no mutable global variables).

### 3.3 UML Modeling Suite
- **Class Diagram:** Models service classes, DTOs, and Prisma entities (`User`, `Session`, `Answer`, `CodingProblem`, `TestCase`).
- **Sequence Diagram:** Captures time-ordered interactions for asynchronous answer evaluation, polling, and adaptive difficulty updates.
- **Activity Diagram:** Models conditional branching in OTP verification (lockout/cooldowns) and code submission verdicts (`PASSED`, `TLE`, `COMPILE_ERROR`).
- **State Diagram:** Defines valid lifecycle transitions for `Session` (`IN_PROGRESS` $\leftrightarrow$ `PAUSED` $\rightarrow$ `COMPLETED` / `ENDED_EARLY`) and `Report` (`QUEUED` $\rightarrow$ `READY` / `FAILED`).

---

## Unit 4: Software Metrics, Quality Assurance & Complexity Measures

### 4.1 Software Metrics Selection
1. **Function Point (FP) Metrics (CHOSEN over raw LOC):**
   - *Why FP and NOT Size-Oriented (LOC) alone?* Lines of Code (LOC) penalizes concise, expressive TypeScript/SQL and varies wildly between JSX templates and backend logic. **Function Points** measure delivered business functionality objectively using *External Inputs (EI), External Outputs (EO), External Inquiries (EQ), Internal Logical Files (ILF),* and *External Interface Files (EIF)* weighted by complexity and Value Adjustment Factors (VAF).
2. **Halstead's Software Science:**
   - Tracks unique operators ($\eta_1$), unique operands ($\eta_2$), total operators ($N_1$), and total operands ($N_2$) to estimate **Program Volume** ($V = N \log_2 \eta$), **Difficulty**, and **Effort**, guiding refactoring of overly dense service methods.
3. **McCabe's Cyclomatic Complexity & Control Flow Graphs (CFG):**
   - Computed from the CFG as $V(G) = E - N + 2P$ (or $P_{\text{decisions}} + 1$).
   - **Quality Gate:** All core business functions (e.g., `computeNextDifficulty`, `verifyOtp`) are kept at **$V(G) \le 10$** to guarantee every independent execution path is unit-testable.

### 4.2 SQA, Verification vs. Validation & Quality Frameworks
- **Verification ("Are we building the product right?"):** Static checks — TypeScript strict compilation (`tsc --noEmit`), ESLint, Zod schema validation, and PR code reviews.
- **Validation ("Are we building the right product?"):** Dynamic checks — Jest/Supertest integration tests, Playwright E2E flows, and candidate UAT.
- **Quality Frameworks Comparison:**
  - **ISO 9001:** Ensures repeatable, documented engineering processes (SRS, Test Reports, Audit Logs).
  - **CMMI (Level 3 – Defined):** Chosen as the target maturity benchmark because standardized, organization-wide SDLC and CI/CD gates are documented and enforced across every sprint.
  - **Six Sigma (DMAIC):** Applied specifically to production reliability and defect-escape reduction (targeting $<3.4$ Defects Per Million Opportunities in critical auth/payment/evaluation paths).

---

## Unit 5: Software Testing & Maintenance

### 5.1 Fundamentals: Error, Fault & Failure
- **Error (Mistake):** A human misconception (e.g., forgetting that `window.open()` strips `Authorization` headers).
- **Fault (Defect/Bug):** The resulting flaw in code (e.g., calling `window.open('/reports/:id/download')`).
- **Failure:** Observable incorrect behavior at runtime (candidate receives `401 Unauthorized` when downloading a PDF).

### 5.2 Testing Levels & Industry-Best Stack

| Testing Level | Tooling Used | Purpose in InterviewAI |
| --- | --- | --- |
| **Unit Testing** | **Jest + ts-jest** | Tests isolated pure logic (`computeNextDifficulty`, `normalizeQuestionText`, `mockEvaluateAnswer`, Zod schemas) in milliseconds with mocks. |
| **Integration Testing** | **Jest + Supertest + Docker (Postgres/Redis)** | Verifies API contracts, Prisma transactions, Redis OTP/lockout keys, and PDF binary streaming. |
| **System / E2E Testing** | **Playwright** | Simulates real browser journeys: Signup $\rightarrow$ OTP $\rightarrow$ Mock Interview $\rightarrow$ Coding IDE Run/Submit $\rightarrow$ PDF Download. |
| **Acceptance Testing (UAT)** | **Structured Candidate Beta** | Validates usability, timer clarity, and feedback readability against SRS acceptance criteria. |
| **Regression Testing** | **GitHub Actions CI** | Automatically runs `typecheck`, `build`, and all 76+ unit/integration tests on every pull request. |

### 5.3 Testing Techniques: Why This & Why Not The Other?

1. **Black-Box (Functional) vs. White-Box (Structural) Testing:**
   - **Chosen: Gray-Box (Combination of Both).**
   - *Black-Box Techniques Used:* **Equivalence Partitioning** (valid vs. invalid passwords), **Boundary Value Analysis** (question count bounds `5` and `20`, answer length `1` and `2000`, adaptive thresholds `7.5` and `4.0`), and **State Transition Testing** (`IN_PROGRESS` $\rightarrow$ `PAUSED` $\rightarrow$ `COMPLETED`).
   - *White-Box Techniques Used:* **Statement Coverage**, **Branch/Decision Coverage** (every `if/else` in `computeNextDifficulty` and `authService`), and **Basis Path Testing** guided by Cyclomatic Complexity.
   - *Why not Black-Box alone?* Black-box misses dead code, unhandled `catch` branches, and security edge cases (e.g., hidden test case leakage). *Why not White-Box alone?* White-box cannot verify whether the product actually satisfies user requirements or UX expectations.

2. **Performance vs. Load vs. Stress Testing:**
   - **Tools:** **k6** (preferred modern JS/TS-scriptable load tool) / **Apache JMeter** / custom concurrent Node runner.
   - *Why k6 over JMeter?* k6 scripts live in Git alongside code, run cleanly in CI/CD pipelines with minimal RAM, and support threshold assertions (`p(95) < 200ms`).
   - **Performance Testing:** Measures baseline single-user response times.
   - **Load Testing:** Simulates expected concurrent traffic (e.g., 25–100 concurrent users hitting `/dashboard`, `/coding/problems`, `/meta/options`) to verify throughput (RPS) and p95/p99 latency.
   - **Stress Testing:** Pushes concurrency beyond breaking point (e.g., 500+ concurrent code-runner submissions) to verify graceful degradation (`429 Too Many Requests` rate limiting, 5s sandbox timeouts) without crashing PostgreSQL or Node.

3. **Integration Strategy: Top-Down vs. Bottom-Up vs. Hybrid (Sandwich):**
   - **Chosen: Hybrid (Sandwich) Integration.**
   - *Why NOT pure Top-Down?* Delays testing critical PostgreSQL/Redis persistence and code-runner isolation until late in the project, requiring heavy mock stubs for every service.
   - *Why NOT pure Bottom-Up?* Delays UI/UX validation with stakeholders until all backend services are finished, requiring throwaway **Test Drivers** for every endpoint.
   - *Why Hybrid?* Backend DB/services are verified bottom-up with Supertest **Drivers**, while the Next.js UI is developed and verified top-down using API **Stubs**/mocks, converging cleanly at the REST API contract.

### 5.4 Software Maintenance Roadmap
- **Corrective Maintenance (20%):** Fixing runtime bugs discovered post-release (e.g., `evalStatus` stuck in `PENDING`, authenticated `Blob` PDF download).
- **Adaptive Maintenance (25%):** Updating dependencies, Next.js/Node LTS versions, Gemini API model endpoints, and Judge0/Docker runtime images.
- **Perfective Maintenance (40%):** Enhancing UX and performance based on user feedback (upgrading the coding sandbox to a resizable LeetCode-style IDE, adding Web Speech API voice dictation, adding Dashboard SVG charts).
- **Preventive Maintenance (15%):** Refactoring high-complexity functions, expanding unit/load test coverage, and automating the 30-day GDPR account purge job to prevent database bloat.
