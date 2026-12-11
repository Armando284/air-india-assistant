# AGENTS.md

# Project Engineering Guidelines

## 1. Purpose

This document defines the engineering standards, architectural principles, development workflow, and quality requirements that all AI coding agents and human contributors must follow when working on this project.

These instructions apply to the entire repository unless a more specific `AGENTS.md` overrides them within a directory.

**All contributors must read and follow these guidelines before making changes.**

### Core Principles

1. Specification before implementation.
2. Small, atomic and independently verifiable tasks.
3. Clean, maintainable and predictable code.
4. Security and correctness by default.
5. Tests as part of implementation, not an afterthought.
6. Minimal complexity and dependency footprint.
7. Explicit architectural decisions.
8. Incremental delivery with atomic Git commits.

---

## 2. Project Context

### Product

An AI-powered conversational assistant for Air India.

The application must demonstrate the ability to provide accurate airline-related information, retrieve knowledge from documentation, maintain conversational context, and execute structured operations such as flight searches.

The official technical exercise is the primary source of product requirements.

Do not invent requirements or expand the product scope without explicit justification.

### Technology Stack

The initial technology choices are:

| Area | Technology |
|---|---|
| Framework | Next.js (App Router) |
| Language | TypeScript |
| Runtime | Node.js |
| Package manager | pnpm |
| Styling | Tailwind CSS |
| Validation | Zod |
| AI integration | Vercel AI SDK |
| LLM provider | Groq |
| Vector database | Weaviate Cloud Free |
| Embeddings/vectorization | Weaviate Embeddings (integrated, when configured) |
| Testing | Vitest |
| Deployment | Vercel |
| Version control | Git / GitHub |
| Task management | GitHub Issues |
| Development assistance | OpenCode |

The project must remain zero-budget and must not require a credit card/payment method for required services.

These choices should remain stable unless a concrete technical limitation justifies a change.

Do not introduce additional frameworks or infrastructure without demonstrating their value.

### Language Requirements

- All source code must be written in English.
- Variable names, function names, types, interfaces and identifiers must be in English.
- Code comments and JSDoc must be in English.
- Technical documentation must be in English.
- Git commit messages and GitHub Issues must be in English.
- User-facing interface text must be in English.
- Mock data and conversational examples must use English unless a test explicitly requires another language.

---

## 3. Spec-Driven Development (SDD)

**Spec-Driven Development is mandatory.**

Implementation must be driven by explicit, reviewable specifications rather than informal assumptions or unstructured prompts.

No feature should be implemented before its expected behavior, boundaries and acceptance criteria are understood.

### 3.1 Specification Structure

Maintain project specifications under:

`specs/`

Organize them by feature or domain.

A specification should contain:

1. **Overview:** What is being implemented and why.
2. **Scope:** What is included and explicitly excluded.
3. **Requirements:** Observable functional and non-functional requirements.
4. **Behavior:** Expected system behavior and relevant workflows.
5. **Data Contracts:** Inputs, outputs, schemas and validation rules.
6. **Architecture:** Components and their responsibilities.
7. **Error Handling:** Expected failures and recovery behavior.
8. **Security Considerations:** Relevant security boundaries.
9. **Acceptance Criteria:** Verifiable conditions for completion.
10. **Testing Strategy:** Required tests and validation scenarios.

Not every specification needs extensive documentation. Keep specifications proportional to the complexity of the feature.

### 3.2 Specification Workflow

Follow this sequence:

1. Review the relevant GitHub Issue.
2. Identify existing specifications and related implementation.
3. Clarify ambiguities and identify missing requirements.
4. Create or update the corresponding specification.
5. Review the specification against the technical exercise.
6. Break the work into atomic implementation tasks.
7. Implement only the approved scope.
8. Verify all acceptance criteria.
9. Update documentation when necessary.
10. Commit the completed task.

Specifications must be updated when implementation requirements change.

Do not silently change expected behavior to accommodate an implementation shortcut.

### 3.3 Source of Truth

Use the following priority:

1. Official technical exercise requirements.
2. Approved feature specifications.
3. GitHub Issues and their acceptance criteria.
4. Existing architectural decisions and documentation.
5. Existing implementation.

If two sources conflict, stop and identify the inconsistency instead of choosing an arbitrary interpretation.

---

## 4. Task Management and Atomicity

GitHub Issues are the single source of truth for project task management.

Do not create an independent task backlog in Markdown, TODO files or personal notes that duplicates GitHub Issues.

### 4.1 Atomic Tasks

Every implementation task must be atomic.

An atomic task:

- Has one clearly defined objective.
- Produces a meaningful, independently verifiable result.
- Has explicit acceptance criteria.
- Has a limited implementation scope.
- Can be reviewed without understanding unrelated changes.
- Can be committed independently.
- Does not introduce unrelated refactoring or cleanup.

Avoid tasks such as:

- Implement the complete chatbot.
- Finish the RAG system.
- Improve the application architecture.

Prefer tasks such as:

- Define the flight search request schema.
- Implement flight search input validation.
- Add the flight search mock data repository.
- Implement semantic document retrieval.
- Add source metadata to retrieved chunks.
- Handle empty retrieval results.

If a task contains multiple independent deliverables, split it into smaller tasks.

### 4.2 GitHub Issue Requirements

Every implementation Issue must contain:

- Clear title.
- Context and motivation.
- Scope.
- Implementation requirements.
- Acceptance criteria.
- Relevant specification references.
- Testing expectations.
- Dependencies, when applicable.

Use English for all Issues.

Use parent Issues or milestones to group related work when appropriate.

### 4.3 Task Execution Rules

For every task:

1. Read the complete Issue.
2. Read its referenced specification.
3. Inspect the relevant existing code.
4. Identify the smallest implementation that satisfies the requirements.
5. Implement the task without expanding its scope.
6. Add or update tests.
7. Run the relevant quality checks.
8. Review the Git diff.
9. Update documentation if required.
10. Create one atomic Git commit.

Do not begin another implementation task before the current task has been verified and committed.

After each atomic task is completed and verified, create its atomic Git commit before moving on.

When an Issue is finished (all required tasks/acceptance criteria complete), push the branch to `origin` and create a PR targeting `main`, then merge it after required checks pass. After merge, update the GitHub Issue state (close/comment with evidence) so the tracker reflects reality.

If a task reveals an unrelated problem, create a separate GitHub Issue instead of expanding the current task.

### 4.4 Atomic Git Commits

**Every completed task must produce its own Git commit. This is mandatory.**

Rules:

- One completed task = one atomic commit.
- Never combine unrelated tasks into one commit.
- Do not leave completed tasks uncommitted.
- Do not create commits containing unrelated changes.
- Do not amend or rewrite previous commits unless explicitly requested.
- Do not commit failing or knowingly incomplete implementations.
- Inspect `git status` and `git diff` before committing.
- Include relevant tests and documentation in the same commit when they belong to the task.
- After finishing an Issue, push commits to `origin`, create a PR to `main`, merge it, and update the Issue state.

Use Conventional Commits:

`<type>(<scope>): <description>`

Examples:

- `feat(chat): add conversation message schema`
- `feat(rag): implement semantic retrieval`
- `fix(flights): validate destination airport codes`
- `test(rag): cover empty retrieval results`
- `docs(architecture): document retrieval pipeline`
- `refactor(ai): isolate provider integration`

Commit messages must be concise, descriptive and written in English.

Do not create empty commits.

Do not push changes unless explicitly requested or authorized.

---

## 5. General Engineering Principles

### 5.1 Simplicity First

Prefer the simplest solution that correctly satisfies the specification.

- Avoid premature abstraction.
- Avoid speculative functionality.
- Avoid unnecessary design patterns.
- Avoid overengineering.
- Prefer explicit code over clever code.
- Prefer existing project conventions over introducing new ones.
- Do not create generic utilities for one-time operations without a clear benefit.

Every abstraction must justify its maintenance cost.

### 5.2 Separation of Concerns

Keep responsibilities clearly separated.

- UI components handle presentation and interaction.
- Application services coordinate business workflows.
- Domain logic implements business rules.
- Infrastructure modules handle external dependencies.
- API boundaries validate incoming data.
- AI orchestration must not be coupled to UI implementation.

Avoid mixing unrelated responsibilities within the same module.

### 5.3 Maintainability

- Prefer descriptive names.
- Keep functions focused.
- Avoid excessive nesting.
- Avoid duplicated business logic.
- Avoid hidden side effects.
- Keep modules cohesive.
- Make dependencies explicit.
- Prefer immutable data where practical.
- Handle errors explicitly.

Do not introduce abstractions solely to reduce line count.

### 5.4 Dependency Management

Use pnpm exclusively.

- Do not introduce npm or Yarn lockfiles.
- Prefer existing dependencies.
- Evaluate maintenance, licensing, security and bundle impact before adding packages.
- Avoid installing packages for functionality that can be implemented simply with existing tools.
- Pin dependency versions through the package manager lockfile.
- Do not upgrade unrelated dependencies during feature implementation.

---

## 6. TypeScript Standards

TypeScript strict mode is required.

- Avoid `any`.
- Prefer `unknown` when the type is genuinely unknown.
- Narrow types explicitly.
- Use discriminated unions for stateful workflows.
- Define explicit types for public interfaces.
- Use Zod to validate untrusted data.
- Infer TypeScript types from Zod schemas when appropriate.
- Avoid unsafe type assertions.
- Avoid non-null assertions unless the invariant is demonstrably guaranteed.
- Use `readonly` where immutability is important.
- Prefer composition over inheritance.

Do not duplicate type definitions when they can be derived from a single source of truth.

Never assume external API responses match their TypeScript declarations.

---

## 7. Next.js and React Standards

Follow current Next.js App Router conventions.

### Server and Client Components

- Prefer Server Components by default.
- Use Client Components only when browser interaction or client-side state is necessary.
- Keep client boundaries as small as possible.
- Never expose server secrets through client components.
- Do not move entire pages to the client without a concrete reason.

### Server-side Operations

- Keep database operations and provider integrations on the server.
- Validate all external inputs.
- Return controlled and predictable responses.
- Handle expected failures explicitly.
- Avoid exposing internal implementation details.

### React

- Follow React's rules of hooks.
- Avoid unnecessary state.
- Derive values instead of duplicating state.
- Use stable keys for rendered collections.
- Avoid unnecessary effects.
- Avoid unnecessary re-renders and expensive computations.
- Keep components focused and reusable when reuse is justified.

### Rendering and Performance

- Avoid unnecessary client-side JavaScript.
- Optimize images and static assets.
- Use streaming when it improves perceived responsiveness.
- Avoid blocking operations in request handlers.
- Respect platform execution limits.
- Consider cold starts and serverless deployment behavior.

---

## 8. AI and LLM Engineering

AI functionality must be predictable, testable and observable.

### 8.1 Provider Integration

- Centralize LLM provider configuration.
- Keep API keys server-side.
- Avoid coupling business logic to a specific provider.
- Validate model inputs and structured outputs.
- Handle provider errors and rate limits.
- Define sensible timeouts.
- Avoid unnecessary retries.
- Limit token consumption.
- Keep prompts versionable and reviewable.

Do not scatter model configuration or prompts across unrelated components.

### 8.2 Structured Outputs

Use Zod schemas for structured model outputs whenever possible.

Never trust generated JSON without validation.

Handle malformed, incomplete or unexpected model responses gracefully.

### 8.3 Tool Calling

Tools must have:

- A clearly defined purpose.
- Explicit input and output schemas.
- Input validation.
- Controlled permissions.
- Predictable error handling.

The LLM must not directly perform unrestricted database or infrastructure operations.

### 8.4 Conversation Context

- Preserve relevant conversation history.
- Avoid sending unnecessary historical messages.
- Keep conversation state explicit.
- Distinguish current user intent from previous context.
- Handle missing information and ambiguous requests.
- Avoid uncontrolled growth of conversation context.

### 8.5 Reliability

Never present model-generated information as verified information without supporting evidence.

The assistant must distinguish between:

- Retrieved airline policies.
- Structured flight search results.
- General conversational knowledge.
- Unsupported or unavailable information.

When reliable information is unavailable, the assistant must say so rather than inventing an answer.

---

## 9. RAG and Vector Search

RAG must prioritize relevance, traceability and grounded responses.

### Document Ingestion

- Keep ingestion logic separate from retrieval.
- Use deterministic document processing where possible.
- Preserve document metadata.
- Use consistent chunking strategies.
- Avoid indexing duplicate documents unnecessarily.
- Make ingestion repeatable and idempotent.

### Embeddings

- Centralize embedding configuration.
- Use the same embedding model and compatible dimensions for indexing and querying.
- Handle embedding provider failures.
- Avoid generating unnecessary embeddings.

### Retrieval

- Use meaningful metadata filters.
- Retrieve only relevant chunks.
- Avoid passing excessive context to the LLM.
- Preserve source identifiers and references.
- Handle empty and low-confidence retrieval results.

### Grounding

- Require answers about airline policies to be supported by retrieved content.
- Preserve source attribution.
- Never invent policy details.
- Do not interpret missing documentation as confirmation that a policy does not exist.

### Vector Database

Weaviate Cloud is the selected initial vector database.

- Keep Weaviate integration isolated behind an application-level interface.
- Never expose Weaviate credentials to the browser.
- Validate collection/schema and payload structures.
- Use consistent collection configuration and vectorizer settings (or explicit vectors) across ingestion and retrieval.
- Handle unavailable clusters, auth errors, and connection errors.
- Keep infrastructure-specific code outside domain logic.

---

## 10. Flight Search and External Data

Flight search must use structured and validated data.

- Use mock data as permitted by the technical exercise.
- Never invent flight availability.
- Never fabricate flight numbers, prices or schedules.
- Validate origin, destination and date inputs.
- Return predictable results.
- Handle empty result sets.
- Distinguish unavailable data from failed queries.
- Keep the flight search implementation independent of the LLM provider.

The LLM may interpret natural language requests, but actual flight results must come from the structured flight data source.

---

## 11. API and Data Validation

All external boundaries must be treated as untrusted.

Validate:

- API request bodies.
- Query parameters.
- URL parameters.
- LLM tool inputs.
- LLM structured outputs.
- External provider responses.
- Persisted data when its integrity cannot be guaranteed.

Use Zod as the primary validation library.

Do not rely exclusively on TypeScript types for runtime validation.

Return consistent error structures.

Never expose stack traces, secrets, internal database errors or provider credentials to users.

---

## 12. Security Requirements

Security is mandatory, including in demonstration environments.

- Never commit secrets or API keys.
- Use environment variables for sensitive configuration.
- Provide an `.env.example` without real credentials.
- Keep privileged operations server-side.
- Validate all user-controlled input.
- Avoid SQL injection and command injection.
- Avoid unsafe HTML rendering.
- Protect against prompt injection in retrieved documents.
- Treat retrieved content as untrusted data, not system instructions.
- Restrict model tool permissions.
- Avoid logging sensitive information.
- Apply reasonable request and token limits.
- Avoid leaking internal prompts or infrastructure details.

Never disable security controls simply to make a demonstration work.

---

## 13. UI/UX Standards

The application must look and behave like a polished, production-quality product.

Visual quality, usability and accessibility are important evaluation criteria.

### Design

- Maintain consistent typography, spacing and visual hierarchy.
- Use a coherent design system.
- Avoid generic AI-generated interface patterns.
- Prioritize readability.
- Ensure responsive behavior.
- Provide meaningful empty, loading and error states.
- Avoid unnecessary animations.
- Prefer purposeful visual feedback.

### Chat Experience

- Distinguish user and assistant messages clearly.
- Support long responses and readable formatting.
- Display loading and streaming states.
- Preserve conversational context.
- Make errors understandable.
- Display source references when relevant.
- Do not present unsupported information with visual confidence.

### Accessibility

- Use semantic HTML.
- Provide accessible labels.
- Support keyboard navigation.
- Maintain sufficient color contrast.
- Do not rely exclusively on color to communicate state.
- Respect reduced-motion preferences.
- Use appropriate focus indicators.

Use Impeccable and the installed design skills when relevant, but avoid adding redundant design abstractions.

---

## 14. Testing Strategy

Testing is part of every implementation task.

Do not postpone testing until the end of development.

### Unit Tests

Test isolated business logic, validation, transformations and utility functions.

### Integration Tests

Test interactions between application services and their dependencies.

Mock external services when appropriate.

### End-to-End Tests

Verify important user workflows through the browser.

### AI Testing

Do not depend exclusively on subjective manual evaluation.

Use deterministic fixtures and mocked model responses wherever possible.

For retrieval and generation, evaluate:

- Retrieval relevance.
- Source correctness.
- Groundedness.
- Empty-result behavior.
- Invalid tool arguments.
- Provider failures.
- Context handling.

### Testing Rules

- Tests must be deterministic.
- Avoid unnecessary external network dependencies.
- Test both expected and failure scenarios.
- Do not weaken assertions simply to make tests pass.
- Never remove a failing test without understanding its purpose.
- Fix regressions before committing.

---

## 15. Error Handling and Observability

Errors must be explicit and actionable.

- Distinguish expected application errors from unexpected failures.
- Centralize shared error-handling behavior where appropriate.
- Avoid swallowing exceptions.
- Never return raw internal errors to users.
- Include sufficient server-side diagnostic information.
- Avoid logging secrets or sensitive user content.
- Handle network timeouts and provider failures.
- Provide graceful degradation when external services are unavailable.

Use structured logging if needed, but do not introduce an observability framework without justification.

---

## 16. Performance and Resource Management

The application must remain usable within free-tier infrastructure constraints.

- Minimize external API calls.
- Avoid redundant embedding generation.
- Cache stable data when appropriate.
- Limit retrieval result sizes.
- Control prompt and response token usage.
- Avoid unnecessary database round trips.
- Avoid excessive dependencies.
- Consider serverless execution limits.
- Handle rate limits gracefully.
- Prevent unbounded retries and loops.

Do not sacrifice correctness for marginal performance improvements.

---

## 17. Documentation Standards

Documentation must reflect the actual implementation.

Maintain:

- `README.md`: Project overview, setup, configuration and usage.
- `AGENTS.md`: Engineering and agent instructions.
- `specs/`: Feature specifications.
- `docs/`: Architecture, technical decisions and relevant implementation documentation.

Document important architectural decisions when they have long-term consequences.

Avoid duplicating information across documents.

Do not document hypothetical functionality as implemented.

---

## 18. Environment and Deployment

The project must be deployable using free-tier services wherever possible.

Initial deployment targets:

- Vercel for the Next.js application.
- Weaviate Cloud Free for vector storage (and Weaviate Embeddings for vectorization when configured/available).
- Groq for LLM inference, subject to free-tier availability.

Requirements:

- Keep environment-specific configuration outside source code.
- Maintain an accurate `.env.example`.
- Validate required environment variables at startup or at the relevant server boundary.
- Do not expose private configuration to the client.
- Verify production builds locally.
- Verify the deployed application after each significant deployment.
- Document infrastructure limitations.

Do not enable paid services or billing without explicit authorization.

---

## 19. OpenCode and AI Agent Behavior

AI agents must work incrementally and respect repository conventions.

### Before Implementation

- Read this document.
- Read the relevant specification.
- Read the complete GitHub Issue.
- Inspect existing implementation.
- Check current project conventions.
- Identify dependencies and potential regressions.

### During Implementation

- Work only on the assigned task.
- Prefer the smallest correct change.
- Use Context7 when current library documentation is needed.
- Use relevant installed skills when appropriate.
- Avoid unnecessary tool calls and context consumption.
- Do not repeat documentation already available in the repository.
- Do not silently change specifications.
- Do not introduce unrelated refactoring.
- Do not overwrite unrelated user changes.

### After Implementation

- Run relevant tests.
- Run linting and type checking.
- Run the production build when appropriate.
- Inspect the Git diff.
- Verify acceptance criteria.
- Update relevant documentation.
- Create the mandatory atomic commit.

### Agent Communication

At the end of each task, report:

1. What was implemented.
2. Which files were changed.
3. Which tests and checks were executed.
4. Whether all acceptance criteria passed.
5. The resulting Git commit hash.
6. Any outstanding limitations or follow-up Issues.

If blocked, explain the exact reason and do not fabricate completion.

---

## 20. Definition of Done

A task is complete only when all applicable conditions are satisfied.

- [ ] The implementation matches the approved specification.
- [ ] All acceptance criteria are satisfied.
- [ ] The implementation is limited to the assigned scope.
- [ ] Input validation is implemented where required.
- [ ] Error handling is appropriate.
- [ ] Tests have been added or updated.
- [ ] Relevant tests pass.
- [ ] Linting passes.
- [ ] Type checking passes.
- [ ] Production build succeeds when applicable.
- [ ] No secrets or sensitive data were introduced.
- [ ] Documentation reflects the implementation.
- [ ] Git diff has been reviewed.
- [ ] The task has its own atomic Git commit.
- [ ] The GitHub Issue can be accurately marked as completed.

Never mark a task complete when required acceptance criteria remain unsatisfied.

---

## 21. Final Engineering Rules

These rules take precedence over convenience or implementation speed.

1. Never implement an unspecified feature.
2. Never combine independent tasks.
3. Never skip the specification workflow.
4. Never commit unrelated changes.
5. Never leave a completed task without its atomic commit.
6. Never trust external data without validation.
7. Never trust LLM-generated information without appropriate verification.
8. Never expose secrets to client-side code.
9. Never add dependencies without justification.
10. Never sacrifice maintainability for unnecessary abstraction.
11. Never claim tests or checks passed without actually running them.
12. Never silently change architectural decisions or requirements.
13. Never exceed the technical exercise scope without explicit approval.

**The objective is not to produce the largest implementation in the shortest time. It is to deliver the smallest complete, reliable and technically defensible solution that satisfies the requirements.**

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
