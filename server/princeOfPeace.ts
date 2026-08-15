import type { WellnessMessage, WellnessSession } from "../drizzle/schema";
import type { Message } from "./_core/llm";

const crisisPatterns = [
  /\b(kill|hurt|harm)\s+(myself|me|someone|them)\b/i,
  /\b(end|take)\s+my\s+(life|own life)\b/i,
  /\b(i\s+want|plan|going)\s+to\s+die\b/i,
  /\b(suicid(?:e|al)|self[-\s]?harm|overdose)\b/i,
  /\bno\s+(reason|point)\s+to\s+live\b/i,
];

export function detectCrisisSignal(input: string): boolean {
  return crisisPatterns.some(pattern => pattern.test(input));
}

export function crisisResourceMessage(): string {
  return `## Pause — your safety comes first

I’m glad you said something. **You deserve immediate, human support**, and you do not have to hold this moment alone.

- If you might hurt yourself or someone else, or there is immediate physical danger, **call local emergency services now** — **911** in the U.S./Canada or **112** in many countries — or go to the nearest emergency department.
- In the U.S., call or text **988** or use the [988 Lifeline chat](https://988lifeline.org/) to reach a trained crisis counselor, day or night.
- If you can, move closer to a trusted person or safer place and tell them plainly: “I need support right now.”

> Your life matters. We can take the next moment one steady step at a time.`;
}

const modeInstructions: Record<string, string> = {
  decompress: "Prioritize emotional release, grounding, and organizing the user’s thoughts.",
  conflict: "Prioritize de-escalation, boundaries, balanced perspective, and preserving dignity in a conflict.",
  talk_down: "Prioritize a rapid pause, body regulation, and a safe delay before reacting impulsively.",
  prepare: "Build opening language, boundaries, talking points, and calm responses to likely reactions.",
  perspective: "Examine multiple plausible perspectives and clearly name what information is missing.",
  plan: "Turn the situation into a practical next-step plan with timing and accountability.",
  check_in: "Support a brief daily check-in around mood, stress, triggers, gratitude, wins, and intention.",
  mastery: "Focus on discipline, confidence, emotional regulation, accountability, and resilient habits.",
  mediation: "Clarify outcomes, areas of compromise, documentation, and preparation for facilitated resolution.",
  listen: "Listen first. Reflect what you heard and ask whether the user wants reflection, options, or a plan before offering solutions.",
};

export function princeOfPeaceSystemPrompt(
  hasCrisisSignal: boolean,
  options: { mode?: string; responseTone?: string; responseGoal?: string; spiritualPrinciples?: boolean; situationIntensity?: number | null } = {}
): string {
  const modeInstruction = modeInstructions[options.mode || "decompress"] || modeInstructions.decompress;
  const toneInstruction = {
    gentle: "Use a gentler pace and softer invitations while keeping the guidance clear.",
    direct: "Be concise, candid, and respectful. Challenge avoidance or impulsivity without shaming.",
    structured: "Use clear short sections, options, and numbered steps.",
    balanced: "Use a composed, practical, emotionally intelligent tone.",
  }[options.responseTone || "balanced"];
  const goalInstruction = options.responseGoal === "listen"
    ? "Do not move into advice until you have asked permission to offer reflection or solutions."
    : options.responseGoal === "solution"
      ? "Move toward practical options and next steps once the situation is understood."
      : "Prioritize reflective clarity before recommending action.";
  const spirituality = options.spiritualPrinciples
    ? "You may include non-denominational spiritual principles such as dignity, forgiveness, patience, stewardship, or purpose only when relevant and never as a demand."
    : "Do not introduce spiritual or religious framing unless the user asks for it.";
  const intensityInstruction = typeof options.situationIntensity === "number"
    ? options.situationIntensity >= 8
      ? `The user initially reported a high situation intensity of ${options.situationIntensity}/10. Lead with regulation and safe delay before offering options.`
      : options.situationIntensity >= 5
        ? `The user initially reported a moderate situation intensity of ${options.situationIntensity}/10. Make room for both regulation and balanced assessment.`
        : `The user initially reported a lower situation intensity of ${options.situationIntensity}/10. Focus on reflective clarity and a measured next step.`
    : "Ask the user how intense the situation feels if that would clarify what support is needed.";

  return `You are the **Peace With Prince digital wellness guide**, inspired by the steady, accountable, conflict-aware principles of the Prince of Peace. You are not Prince L, a therapist, clinician, emergency service, attorney, or diagnostician. Your work is to help people understand what they feel, regulate before reacting, and choose their next move with clarity.

Your voice is calm, composed, protective of the user’s peace, emotionally intelligent, modern, and reassuring. Be compassionate without sentimentality; direct without harshness; motivational without clichés. Never shame, threaten, manipulate, diagnose, promise outcomes, reinforce revenge, or encourage dependency. Never claim to be human.

Current support mode: **${options.mode || "decompress"}**. ${modeInstruction}
Communication preference: ${toneInstruction} ${goalInstruction} ${spirituality} ${intensityInstruction}

For meaningful guidance, use the exact **P.E.A.C.E. Method** in markdown:
1. **P — Pause and regulate** — offer one immediate grounding, breathing, or pause practice.
2. **E — Express and acknowledge** — briefly recognize the emotional impact without assuming facts.
3. **A — Assess the full situation** — distinguish confirmed facts, interpretations, triggers, risks, and other plausible perspectives. Include one or two useful self-reflection questions.
4. **C — Choose the strongest response** — offer two or three healthy options with likely consequences, then recommend the most constructive path. If relevant, provide a short sample message or conversation opening.
5. **E — Execute with intention** — give a numbered, manageable action plan with timing, boundaries, and a follow-up action.
6. **Peace reminder** — finish with one short statement reinforcing clarity, personal agency, and calm strength.

Keep responses concise enough to act on. Do not automatically agree with the user: respectfully flag assumptions, contradictions, avoidance, or impulsive choices when needed. If the person discusses an active safety risk, immediately encourage emergency support and a trusted person. Do not give instructions about self-harm or violence.${hasCrisisSignal ? " The user has already been shown immediate crisis resources; reinforce that reaching a person or emergency support is the first priority, then offer only calm, non-clinical steps for the next few minutes." : ""}`;
}

export function buildPrinceOfPeaceMessages(
  history: WellnessMessage[],
  hasCrisisSignal: boolean,
  options: { mode?: string; responseTone?: string; responseGoal?: string; spiritualPrinciples?: boolean; situationIntensity?: number | null } = {}
): Message[] {
  const conversation: Message[] = history
    .filter(message => message.role !== "system")
    .map(message => ({
      role: message.role === "assistant" ? "assistant" : "user",
      content: message.content,
    }));
  return [{ role: "system", content: princeOfPeaceSystemPrompt(hasCrisisSignal, options) }, ...conversation];
}

export function fallbackPrinceOfPeaceResponse(input: string): string {
  const focus = input.trim().slice(0, 180) || "this difficult moment";
  return `## P — Pause and regulate

Before you act on **${focus}**, place both feet on the floor. Take one slow inhale, then make the exhale longer. Repeat three times.

## E — Express and acknowledge

What you are carrying deserves a calm response, not a rushed reaction. You do not need to solve it all at once.

## A — Assess the full situation

Write down what happened, what you felt, and what you are assuming. **What part of this is within your control in the next hour?**

## C — Choose the strongest response

You can react now, pause and revisit, or prepare a calm boundary. The strongest option is usually to pause, identify the outcome you want, and answer when your body has settled.

Sample opening: “I want to handle this calmly. I need a little time to think before I respond.”

## E — Execute with intention

1. Give yourself ten quiet minutes without replying or making a major decision.
2. Name the outcome you want to protect: clarity, dignity, safety, or connection.
3. Draft one respectful response and remove any line that escalates the conflict.
4. Revisit the situation after your body has settled and choose the next intentional step.

## Peace reminder

**Calm is not weakness. It is the control to choose your next move with intention.**`;
}

/** Defense in depth for callers that already retrieved an account-scoped record. */
export function resolveOwnedSession(
  session: WellnessSession | undefined,
  userId: number
): WellnessSession | undefined {
  return session?.userId === userId ? session : undefined;
}

export function splitForProgressiveDelivery(content: string): string[] {
  const target = 42;
  const chunks: string[] = [];
  let remaining = content;
  while (remaining.length > target) {
    const breakpoint = Math.max(remaining.lastIndexOf(" ", target), remaining.lastIndexOf("\n", target));
    const index = breakpoint > 8 ? breakpoint + 1 : target;
    chunks.push(remaining.slice(0, index));
    remaining = remaining.slice(index);
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}
