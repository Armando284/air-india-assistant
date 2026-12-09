# 002 — Chat Interface

- **Status:** Proposed baseline
- **Requirement set:** CHAT-001 through CHAT-012
- **Priority:** Core
- **Related:** 001, 003, 007

## 1. Purpose

Provide a polished, accessible chat interface through which a visitor can ask airline questions, search flights, and continue a multi-turn conversation.

## 2. Scope

### In scope
- Chat transcript.
- Message composer and send action.
- User and assistant message presentation.
- Loading/streaming state where supported.
- Error and retry behavior.
- New-conversation / clear-conversation action.
- Responsive layout and basic accessibility.

### Out of scope
- User accounts.
- Cross-device synchronization.
- Editing previously sent messages.
- Voice input or voice output.
- Ticket checkout or booking.

## 2.1 Mandatory requirements

- **CHAT-001:** Show a welcome state and representative suggested prompts.
- **CHAT-002:** Submit a message with Enter or the send control; Shift+Enter creates a newline.
- **CHAT-003:** Display submitted user messages immediately and prevent duplicate pending submissions.
- **CHAT-004:** Render loading, streaming where supported, success, retry, and provider-unavailable states.
- **CHAT-005:** Render assistant text as safe text/Markdown, never as executable HTML.
- **CHAT-006:** Preserve a failed request's transcript and offer retry or a clear next step.
- **CHAT-007:** Require an explicit user action before clearing a conversation.
- **CHAT-008:** Keep the composer usable at mobile widths and above virtual-keyboard constraints.
- **CHAT-009:** Label every demo flight result and keep booking-language out of the UI.
- **CHAT-010:** Use semantic controls, accessible labels, keyboard navigation, and visible focus.
- **CHAT-011:** Announce meaningful status updates without repeatedly announcing the full transcript.
- **CHAT-012:** Respect reduced-motion preferences and communicate status without relying on color alone.

## 3. User experience

1. On first load, show a concise welcome message describing supported capabilities.
2. Show a small set of suggested prompts, for example:
   - “What is the cabin baggage allowance?”
   - “Find flights from Delhi to Mumbai tomorrow.”
   - “What documents do I need for international travel?”
3. Selecting a suggestion places it into the normal send flow.
4. The user can type and submit a message using the send control or Enter. Shift+Enter inserts a newline.
5. Disable duplicate submission while a request is in progress, unless the implementation explicitly supports concurrent turns.
6. Display the user's message immediately and show a clear assistant loading state.
7. Render assistant responses with readable formatting. Do not render untrusted HTML.
8. If the response fails, preserve the user's message and offer a retry or a clear next step.
9. A new-chat action clears the current transcript after a clear user action. It must not silently erase content.
10. On narrow screens, the composer remains easy to reach and must not be obscured by the on-screen keyboard.

## 4. Message model

The UI should consume a typed message representation compatible with the chat API. At minimum:

- `id`: stable client-generated identifier.
- `role`: `user` or `assistant` (system/tool messages are not directly shown as ordinary chat bubbles).
- `content`: text content.
- `createdAt`: timestamp where available.
- Optional metadata for sources or structured flight results.

Do not infer tool success from assistant prose. Structured tool results must be represented explicitly.

## 5. Interaction and accessibility requirements

- Composer has an accessible label.
- Send and new-chat controls have accessible names.
- All controls are keyboard reachable.
- Focus indicators are visible.
- Message updates are announced appropriately without repeatedly announcing the entire transcript.
- Color is not the only means of communicating message status.
- Respect reduced-motion preferences.
- Use semantic buttons and form elements.

## 6. UI states

| State | Expected behavior |
|---|---|
| Empty | Welcome content and suggested prompts |
| Ready | Composer enabled |
| Submitting | User message visible; progress indicator shown |
| Streaming | Partial assistant output rendered safely |
| Complete | Final response shown; composer enabled |
| Error | Non-technical explanation; retry or recovery action |
| Provider unavailable | Explain temporary unavailability; never fabricate an answer |

## 7. Acceptance criteria

- [ ] Visitor can submit a message and see it in the transcript.
- [ ] Enter sends; Shift+Enter adds a line break.
- [ ] Duplicate sends are prevented while a request is pending.
- [ ] Loading and error states are visible and understandable.
- [ ] New chat clears the current conversation intentionally.
- [ ] Layout works at mobile and desktop widths.
- [ ] Keyboard-only use is possible for core interactions.
- [ ] Assistant content is rendered without unsafe HTML execution.

## 8. Verification

- Component tests for composer behavior, disabled state, errors, and new chat.
- Manual keyboard navigation.
- Manual responsive check at narrow and wide viewport sizes.
- End-to-end smoke test: send a policy question and a flight-search question.
