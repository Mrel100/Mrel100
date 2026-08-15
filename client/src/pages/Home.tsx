import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";
import { getPreviewSessionToken } from "@/lib/previewSession";
import { cn } from "@/lib/utils";
import { COOKIE_NAME } from "@shared/const";
import {
  ArrowRight,
  BarChart3,
  BookHeart,
  Bot,
  BrainCircuit,
  CalendarDays,
  Check,
  ChevronRight,
  CircleAlert,
  Compass,
  FileText,
  HeartHandshake,
  Headphones,
  Leaf,
  Loader2,
  LockKeyhole,
  LogOut,
  Menu,
  Mic,
  MoreHorizontal,
  PanelsTopLeft,
  Pause,
  PenLine,
  Play,
  Plus,
  Radio,
  Save,
  Send,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Volume2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Streamdown } from "streamdown";

const STEADY_GROUND_LOGO = "/manus-storage/steady-ground-foundation-mark_173dc7de.png";

const MODES = [
  { id: "decompress", title: "I need to decompress", description: "Slow down and organize what you are carrying.", icon: Pause },
  { id: "conflict", title: "Resolve a conflict", description: "Protect your peace without avoiding the problem.", icon: HeartHandshake },
  { id: "talk_down", title: "Talk me down", description: "Create space between a trigger and your reaction.", icon: ShieldCheck },
  { id: "prepare", title: "Prepare a conversation", description: "Build clear language, boundaries, and composure.", icon: MessageIcon },
  { id: "perspective", title: "Balanced perspective", description: "Look beyond assumptions and identify what is missing.", icon: Compass },
  { id: "plan", title: "Build my next-step plan", description: "Turn complexity into a practical path forward.", icon: Target },
  { id: "check_in", title: "Daily peace check-in", description: "Track mood, stress, gratitude, wins, and intention.", icon: CalendarDays },
  { id: "mastery", title: "Self-mastery coaching", description: "Strengthen discipline, confidence, and self-command.", icon: BrainCircuit },
  { id: "mediation", title: "Mediation preparation", description: "Clarify outcomes, compromise, and the next conversation.", icon: PanelsTopLeft },
  { id: "listen", title: "Just listen", description: "Express yourself first; solutions only with your permission.", icon: Headphones },
] as const;

type Panel = "today" | "chat" | "checkin" | "journal" | "plans" | "resources" | "progress" | "privacy" | "admin";
type ChatMessage = { id: string; role: "user" | "assistant"; content: string; isStreaming?: boolean };
type StreamEvent = { event: string; data: Record<string, unknown> };

function MessageIcon(props: React.ComponentProps<typeof HeartHandshake>) {
  return <HeartHandshake {...props} />;
}

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function parseEvents(source: string): { events: StreamEvent[]; rest: string } {
  const blocks = source.split("\n\n");
  const rest = blocks.pop() || "";
  const events = blocks.flatMap(block => {
    const event = block.split("\n").find(line => line.startsWith("event:"))?.slice(6).trim();
    const raw = block.split("\n").filter(line => line.startsWith("data:")).map(line => line.slice(5).trim()).join("\n");
    if (!event || !raw) return [];
    try { return [{ event, data: JSON.parse(raw) as Record<string, unknown> }]; } catch { return []; }
  });
  return { events, rest };
}

function formatDate(value: Date | string) {
  return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function GuideComposingIndicator() {
  const reducedMotionPreview = import.meta.env.DEV && new URLSearchParams(window.location.search).get("motion") === "reduced";
  return <div role="status" aria-live="polite" className={`guide-composing-indicator${reducedMotionPreview ? " guide-composing-static" : ""}`}>
    <span className="guide-composing-orb" aria-hidden="true"><Sparkles className="size-4" /></span>
    <div><p className="text-sm font-semibold text-[#25473b]">Prince of Peace is holding space</p><p className="mt-0.5 text-xs leading-5 text-[#587061]">Gathering a calm, practical response for you.</p>{reducedMotionPreview && <span className="mt-1 inline-block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#587061]">Reduced-motion preview</span>}</div>
    <span className="guide-composing-dots" aria-hidden="true"><i /><i /><i /></span>
  </div>;
}

export default function Home() {
  const { user, isAuthenticated, loading: authLoading, logout } = useAuth();
  const utils = trpc.useUtils();
  const workspaceQuery = new URLSearchParams(window.location.search);
  const qaMode = workspaceQuery.get("qa");
  const forceOnboardingPreview = workspaceQuery.get("onboarding") === "preview";
  const authenticatedQaPreview = import.meta.env.DEV && (qaMode === "auth-preview" || qaMode === "protected-preview");
  const qaPreviewWithoutAccount = import.meta.env.DEV && qaMode === "protected-preview";
  const qaMessageState = qaPreviewWithoutAccount ? workspaceQuery.get("message") : null;
  const qaVoiceState = qaPreviewWithoutAccount ? workspaceQuery.get("voice") : null;
  const qaSuccessState = qaPreviewWithoutAccount ? workspaceQuery.get("success") : null;
  const qaLoadingState = qaPreviewWithoutAccount ? workspaceQuery.get("loading") : null;
  const qaMotionState = qaPreviewWithoutAccount ? workspaceQuery.get("motion") : null;
  const workspaceVisible = isAuthenticated || authenticatedQaPreview;
  const protectedDataQueriesEnabled = isAuthenticated && !qaPreviewWithoutAccount;
  const [panel, setPanel] = useState<Panel>(() => {
    const requestedPanel = new URLSearchParams(window.location.search).get("view") as Panel | null;
    return ["today", "chat", "checkin", "journal", "plans", "resources", "progress", "privacy", "admin"].includes(requestedPanel || "") ? requestedPanel as Panel : "today";
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const [mode, setMode] = useState<(typeof MODES)[number]["id"]>("decompress");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<number | undefined>();
  const [isStreaming, setIsStreaming] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [checkin, setCheckin] = useState({ mood: 6, stress: 5, trigger: "", gratitude: "", win: "", intention: "" });
  const [journal, setJournal] = useState({ title: "", content: "" });
  const [planDraft, setPlanDraft] = useState({ title: "", situation: "", plan: "" });
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [adminResource, setAdminResource] = useState({ kind: "exercise" as "exercise" | "article" | "program" | "support", title: "", description: "", actionLabel: "Explore", actionUrl: "", published: true });
  const endRef = useRef<HTMLDivElement>(null);

  const profileQuery = trpc.wellness.profile.useQuery(undefined, { enabled: protectedDataQueriesEnabled });
  const checkinsQuery = trpc.wellness.checkins.useQuery(undefined, { enabled: protectedDataQueriesEnabled });
  const journalQuery = trpc.wellness.journalEntries.useQuery(undefined, { enabled: protectedDataQueriesEnabled });
  const plansQuery = trpc.wellness.peacePlans.useQuery(undefined, { enabled: protectedDataQueriesEnabled });
  const sessionsQuery = trpc.wellness.sessions.useQuery(undefined, { enabled: protectedDataQueriesEnabled });
  const resourcesQuery = trpc.resources.published.useQuery();
  const adminOverview = trpc.admin.overview.useQuery(undefined, { enabled: user?.role === "admin" && !qaPreviewWithoutAccount });
  const adminResources = trpc.admin.resources.useQuery(undefined, { enabled: user?.role === "admin" && !qaPreviewWithoutAccount });
  const saveProfile = trpc.wellness.saveProfile.useMutation({ onSuccess: () => void profileQuery.refetch() });
  const saveCheckin = trpc.wellness.saveCheckin.useMutation({ onSuccess: () => void checkinsQuery.refetch() });
  const createJournal = trpc.wellness.createJournalEntry.useMutation({ onSuccess: () => { setJournal({ title: "", content: "" }); void journalQuery.refetch(); } });
  const createPlan = trpc.wellness.createPeacePlan.useMutation({ onSuccess: () => { setPlanDraft({ title: "", situation: "", plan: "" }); void plansQuery.refetch(); } });
  const deleteData = trpc.wellness.deleteMyData.useMutation({ onSuccess: async () => { await Promise.all([profileQuery.refetch(), checkinsQuery.refetch(), journalQuery.refetch(), plansQuery.refetch(), sessionsQuery.refetch()]); setPanel("today"); } });
  const createResource = trpc.admin.createResource.useMutation({ onSuccess: () => { setAdminResource({ kind: "exercise", title: "", description: "", actionLabel: "Explore", actionUrl: "", published: true }); void adminResources.refetch(); void adminOverview.refetch(); } });

  const isOnboarding = workspaceVisible && !profileQuery.isLoading && (forceOnboardingPreview || (!authenticatedQaPreview && !profileQuery.data?.onboardingComplete));
  const selectedMode = MODES.find(item => item.id === mode) ?? MODES[0];
  const visualStreaming = isStreaming || qaLoadingState === "response" || messages.some(message => message.role === "assistant" && message.isStreaming);
  const awaitingFirstGuideResponse = visualStreaming;
  const todayCheckin = checkinsQuery.data?.[0];
  const weeklyAverage = useMemo(() => {
    const records = checkinsQuery.data?.slice(0, 7) ?? [];
    if (!records.length) return null;
    return Math.round(records.reduce((sum, item) => sum + item.mood, 0) / records.length);
  }, [checkinsQuery.data]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, isStreaming]);

  useEffect(() => {
    if (!qaPreviewWithoutAccount) return;
    if (qaMessageState === "crisis") {
      setMessages([
        { id: "qa-user", role: "user", content: "I am scared I might hurt myself.", isStreaming: false },
        { id: "qa-safety", role: "assistant", content: "## Your safety comes first\n\nIf you might hurt yourself or someone else, call **911/112** now. In the U.S., call or text **988** for immediate, trained crisis support. If possible, move near a trusted person and tell them you need support right now.", isStreaming: false },
      ]);
      return;
    }
    if (qaMessageState === "sent") {
      setMessages([
        { id: "qa-user", role: "user", content: "I had a long day at work and want to shake off the dread.", isStreaming: false },
        { id: "qa-guide", role: "assistant", content: "## I hear you\n\nA hard day can stay in the body after the work is over. Take one slow breath before you decide what this feeling means.\n\n## Your action plan\n\n1. Step away from work signals for ten minutes.\n2. Name one thing that felt heavy and one thing you handled well.\n3. Choose a small transition into the rest of your evening.\n\n**Prince of Peace reminder:** You can close the day without carrying every part of it forward.", isStreaming: false },
      ]);
      return;
    }
    if (qaMessageState === "streaming") {
      setMessages([
        { id: "qa-user", role: "user", content: "I am trying to find my next calm step.", isStreaming: false },
        { id: "qa-stream", role: "assistant", content: "## I hear you\n\nTaking a pause before you act is already a meaningful choice.", isStreaming: true },
      ]);
      return;
    }
    setMessages([]);
  }, [qaMessageState, qaPreviewWithoutAccount]);

  useEffect(() => {
    if (!qaPreviewWithoutAccount) return;
    if (qaVoiceState === "unsupported") setVoiceNotice("Voice input is not available in this browser. You can continue by typing your reflection.");
    else if (qaVoiceState === "denied") setVoiceNotice("Microphone access is off. Allow it in your browser settings, or continue by typing.");
    else if (qaVoiceState === "no-speech") setVoiceNotice("No voice was captured. You can try again or continue by typing.");
    else setVoiceNotice(null);
  }, [qaPreviewWithoutAccount, qaVoiceState]);

  const startNewConversation = (newMode = mode) => {
    if (isStreaming) return;
    setMode(newMode);
    setPanel("chat");
    setMessages([]);
    setActiveSessionId(undefined);
    setInput("");
    setChatError(null);
    setMenuOpen(false);
  };

  const speak = (text: string) => {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.replace(/[#*_`]/g, " "));
    utterance.rate = 0.92;
    window.speechSynthesis.speak(utterance);
  };

  const useVoiceInput = (target: "chat" | "journal" = "chat") => {
    const Recognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Recognition) {
      setVoiceNotice("Voice input is not available in this browser. You can continue by typing your reflection.");
      return;
    }
    if (isListening) return;
    setChatError(null);
    setVoiceNotice("Listening… speak naturally, then pause when you are finished.");
    setIsListening(true);
    const recognition = new Recognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (!transcript) return;
      if (target === "journal") {
        setJournal(current => ({ ...current, content: `${current.content}${current.content ? " " : ""}${transcript}` }));
      } else {
        setInput(current => `${current}${current ? " " : ""}${transcript}`);
      }
      setVoiceNotice("Voice captured. Review the text before you save or send it.");
    };
    recognition.onerror = (event: any) => {
      const message = event.error === "not-allowed" || event.error === "service-not-allowed"
        ? "Microphone access is off. Allow it in your browser settings, or continue by typing."
        : event.error === "no-speech" || event.error === "aborted"
          ? "No voice was captured. You can try again or continue by typing."
          : "Voice input is not available right now. You can continue by typing your reflection.";
      setVoiceNotice(message);
    };
    recognition.onend = () => setIsListening(false);
    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceNotice("Voice input could not start. You can continue by typing your reflection.");
    }
  };

  const appendText = (content: string) => {
    setMessages(current => {
      const last = current[current.length - 1];
      if (last?.role === "assistant" && last.isStreaming) return [...current.slice(0, -1), { ...last, content: last.content + content }];
      return [...current, { id: makeId("guide"), role: "assistant", content, isStreaming: true }];
    });
  };

  const sendMessage = async () => {
    const message = input.trim();
    if (!message || isStreaming) return;
    if (!isAuthenticated) { startLogin(); return; }
    setChatError(null); setVoiceNotice(null); setInput(""); setIsStreaming(true);
    setMessages(current => [...current, { id: makeId("user"), role: "user", content: message }]);
    try {
      const previewToken = getPreviewSessionToken(window.sessionStorage.getItem("manus-cookie"), COOKIE_NAME);
      const response = await fetch("/api/prince-of-peace/stream", {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json", ...(previewToken ? { Authorization: `Bearer ${previewToken}` } : {}) },
        body: JSON.stringify({ message, sessionId: activeSessionId, mode }),
      });
      if (!response.ok || !response.body) {
        const detail = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(detail?.error || "The Peace With Prince guide could not open right now.");
      }
      const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = ""; let received = false;
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        buffer += decoder.decode(value, { stream: true }); const parsed = parseEvents(buffer); buffer = parsed.rest;
        for (const event of parsed.events) {
          if (event.event === "session" && typeof event.data.id === "number") { setActiveSessionId(event.data.id); void sessionsQuery.refetch(); }
          const content = event.data.content;
          if (event.event === "safety" && typeof content === "string") setMessages(current => [...current, { id: makeId("safety"), role: "assistant", content }]);
          if (event.event === "delta" && typeof content === "string") { received = true; appendText(content); }
          if (event.event === "error") throw new Error(typeof event.data.error === "string" ? event.data.error : "The guide was interrupted.");
        }
      }
      if (!received) throw new Error("The guide did not return a response. Please try again.");
      void sessionsQuery.refetch();
    } catch (error) { setChatError(error instanceof Error ? error.message : "The guide was interrupted. Please try again."); }
    finally { setMessages(current => current.map(item => ({ ...item, isStreaming: false }))); setIsStreaming(false); }
  };

  const navItems: Array<{ id: Panel; label: string; icon: React.ElementType }> = [
    { id: "today", label: "Today", icon: Leaf }, { id: "chat", label: "Talk with the guide", icon: Sparkles },
    { id: "checkin", label: "Daily check-in", icon: CalendarDays }, { id: "journal", label: "Reflection journal", icon: PenLine },
    { id: "plans", label: "Peace plans", icon: Target }, { id: "resources", label: "Programs & support", icon: BookHeart },
    { id: "progress", label: "Progress", icon: BarChart3 }, { id: "privacy", label: "Privacy & settings", icon: Settings2 },
  ];

  const sidebar = (
    <aside className="peace-sidebar flex h-full w-[282px] shrink-0 flex-col border-r border-[#d9c6a5]/20 bg-[#102622] px-5 py-6 text-[#f8f0df]">
      <div className="mb-8 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3"><img src={STEADY_GROUND_LOGO} alt="Steady Ground Foundation" className="size-10 rounded-full border border-[#d7b980]/60 object-cover" /><div><p className="font-serif text-base font-semibold tracking-tight">Peace With Prince</p><p className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.16em] text-[#d9c6a5]/75">by Steady Ground</p></div></div>
        <button onClick={() => setMenuOpen(false)} className="rounded-full p-2 text-[#f8f0df]/70 hover:bg-white/10 lg:hidden" aria-label="Close navigation"><X className="size-4" /></button>
      </div>
      <Button onClick={() => startNewConversation()} className="mb-6 h-11 rounded-xl bg-[#d3b273] text-[#19231e] hover:bg-[#ead6a6]"><Sparkles className="mr-2 size-4" />Begin a guided moment</Button>
      <nav className="space-y-1" aria-label="Wellness navigation">
        {navItems.map(item => { const Icon = item.icon; return <button key={item.id} onClick={() => { setPanel(item.id); setMenuOpen(false); }} className={cn("peace-nav-item", panel === item.id && "peace-nav-item-active")}><Icon className="size-4" />{item.label}</button>; })}
        {user?.role === "admin" && <button onClick={() => { setPanel("admin"); setMenuOpen(false); }} className={cn("peace-nav-item", panel === "admin" && "peace-nav-item-active")}><PanelsTopLeft className="size-4" />Steady Ground admin</button>}
      </nav>
      <div className="mt-auto rounded-2xl border border-[#d9c6a5]/20 bg-[#17342d] p-4"><div className="flex items-center gap-2 text-[#d3b273]"><ShieldCheck className="size-4" /><span className="text-[10px] font-semibold uppercase tracking-[0.14em]">Your space, your pace</span></div><p className="mt-2 text-xs leading-5 text-[#f8f0df]/72">Private reflections are tied to your account. The guide never replaces crisis or clinical care.</p></div>
      <div className="mt-4 flex items-center justify-between px-1 text-xs text-[#f8f0df]/75"><span className="truncate">{user?.name || "Private account"}</span><button onClick={logout} className="ml-3 flex items-center gap-1 text-[#d3b273] hover:text-[#f8f0df]"><LogOut className="size-3" />Exit</button></div>
    </aside>
  );

  const landing = (
    <main className="min-h-screen bg-[#f7f0e3] text-[#1c2d26]">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8"><div className="flex items-center gap-3"><img src={STEADY_GROUND_LOGO} alt="Steady Ground Foundation" className="size-11 rounded-full object-cover" /><div><p className="font-serif text-xl font-semibold">Peace With Prince</p><p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#466558]">A Steady Ground wellness experience</p></div></div><Button onClick={startLogin} variant="outline" className="rounded-full border-[#466558] px-5 text-[#25473b] hover:bg-[#e8deca]">Sign in</Button></header>
      <section className="relative overflow-hidden px-5 pb-14 pt-14 sm:px-8 sm:pb-24 sm:pt-20"><div className="absolute inset-x-0 top-0 -z-0 h-full bg-[radial-gradient(circle_at_84%_8%,rgba(114,142,107,.24),transparent_27%),radial-gradient(circle_at_6%_75%,rgba(193,152,87,.18),transparent_33%)]" /><div className="relative z-10 mx-auto grid max-w-6xl gap-12 lg:grid-cols-[1.05fr_.95fr] lg:items-center"><div><p className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#b7955d]/35 bg-[#fffaf0]/70 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#6d5430]"><Leaf className="size-3" />A private place to choose your next move</p><h1 className="max-w-3xl font-serif text-5xl font-semibold leading-[1.02] tracking-[-0.04em] sm:text-6xl">You do not have to ignore what you feel.</h1><p className="mt-6 max-w-xl text-lg leading-8 text-[#466558]">Understand it, regulate it, and respond with clarity. Peace With Prince is a digital wellness guide inspired by the grounded, accountable principles of the Prince of Peace.</p><div className="mt-8 flex flex-wrap gap-3"><Button onClick={startLogin} className="h-12 rounded-full bg-[#1f4d3d] px-6 text-white hover:bg-[#173e31]">Begin privately <ArrowRight className="ml-2 size-4" /></Button><a href="#method" className="inline-flex h-12 items-center rounded-full border border-[#466558]/40 px-6 text-sm font-semibold text-[#25473b] hover:bg-white/50">Explore the P.E.A.C.E. Method</a></div><p className="mt-5 flex items-center gap-2 text-xs text-[#466558]"><LockKeyhole className="size-3.5" />Private account access. Wellness guidance—not therapy or emergency care.</p></div><div className="rounded-[2rem] border border-[#d7c49d] bg-[#183a30] p-6 text-[#f8f0df] shadow-[0_24px_60px_rgba(45,60,43,.18)] sm:p-9"><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#d3b273]">The promise</p><blockquote className="mt-5 font-serif text-3xl leading-tight">“Protect your peace without avoiding the problem.”</blockquote><div className="mt-8 grid grid-cols-2 gap-3 text-sm"><div className="rounded-2xl bg-white/8 p-4"><Pause className="mb-3 size-5 text-[#d3b273]" /><strong className="block">Process first</strong><span className="mt-1 block text-[#f8f0df]/65">Create a pause before a reaction.</span></div><div className="rounded-2xl bg-white/8 p-4"><Target className="mb-3 size-5 text-[#d3b273]" /><strong className="block">Respond with intention</strong><span className="mt-1 block text-[#f8f0df]/65">Leave with a practical next move.</span></div></div></div></div></section>
      <section id="method" className="border-y border-[#d7c49d]/80 bg-[#fffcf5] px-5 py-16 sm:px-8"><div className="mx-auto max-w-6xl"><div className="max-w-2xl"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#79613a]">The P.E.A.C.E. Method</p><h2 className="mt-3 font-serif text-4xl font-semibold tracking-tight">A grounded process for difficult moments.</h2></div><div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">{["Pause and regulate", "Express and acknowledge", "Assess the full situation", "Choose the strongest response", "Execute with intention"].map((label, index) => <div key={label} className="rounded-2xl border border-[#d7c49d]/70 bg-[#f7f0e3] p-5"><span className="font-serif text-3xl text-[#8e7041]">{["P", "E", "A", "C", "E"][index]}</span><p className="mt-5 text-sm font-semibold leading-5">{label}</p></div>)}</div></div></section>
    </main>
  );

  if (authLoading) return <div className="flex min-h-screen items-center justify-center bg-[#f7f0e3] text-[#25473b]"><Loader2 className="size-6 animate-spin" /></div>;
  if (!workspaceVisible) return landing;

  const renderToday = () => { const intensity = profileQuery.data?.situationIntensity; const intensityNote = intensity ? intensity >= 8 ? `You told us this feels like a ${intensity}/10 right now. Start by slowing the body down before you decide what to do.` : intensity >= 5 ? `You told us this feels like a ${intensity}/10 right now. Let’s make space for both a pause and a clearer view.` : `You told us this feels like a ${intensity}/10 right now. You have room to reflect and choose a measured next step.` : "Choose a little space between what happened and what you do next."; const recommendedMode = intensity && intensity >= 8 ? "talk_down" : intensity && intensity >= 5 ? "decompress" : "plan"; return <div className="space-y-7"><section className="rounded-[2rem] bg-[#193d32] p-6 text-[#fff9ed] sm:p-9"><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#d3b273]">Welcome back, {user?.name?.split(" ")[0] || "friend"}</p><h1 className="mt-3 max-w-2xl font-serif text-4xl leading-tight sm:text-5xl">Your emotions provide information. They do not have to control the decision.</h1><p className="mt-5 max-w-xl text-sm leading-6 text-[#fff9ed]/72">{intensityNote}</p><div className="mt-7 flex flex-wrap gap-3"><Button onClick={() => startNewConversation(recommendedMode)} className="rounded-full bg-[#d3b273] text-[#183a30] hover:bg-[#edd9a8]">{intensity && intensity >= 8 ? "Take a steady pause" : "Talk with the guide"} <ArrowRight className="ml-2 size-4" /></Button><Button onClick={() => setPanel("checkin")} variant="outline" className="rounded-full border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white">Daily peace check-in</Button></div></section><div className="grid gap-4 md:grid-cols-3"><MetricCard label="Today’s check-in" value={todayCheckin ? `${todayCheckin.mood}/10 mood` : "Not yet"} detail={todayCheckin ? `${todayCheckin.stress}/10 stress` : "Take two minutes to notice where you are."} action="Check in" onClick={() => setPanel("checkin")} icon={CalendarDays} /><MetricCard label="Guided reflections" value={`${sessionsQuery.data?.length ?? 0}`} detail="Private sessions saved to your account." action="Continue" onClick={() => setPanel("chat")} icon={Sparkles} /><MetricCard label="Peace plans" value={`${plansQuery.data?.length ?? 0}`} detail="Small, practical commitments you can return to." action="View plans" onClick={() => setPanel("plans")} icon={Target} /></div><section className="rounded-3xl border border-[#d7c49d]/70 bg-[#fffaf0] p-6"><div className="flex items-center justify-between gap-4"><div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8e7041]">Start where you are</p><h2 className="mt-2 font-serif text-2xl font-semibold">What kind of support would serve you best?</h2></div><button onClick={() => setPanel("chat")} className="hidden text-sm font-semibold text-[#2f6751] hover:underline sm:block">See all modes</button></div><div className="mt-5 grid gap-3 md:grid-cols-3">{MODES.slice(0, 3).map(item => { const Icon = item.icon; return <button key={item.id} onClick={() => startNewConversation(item.id)} className="rounded-2xl border border-[#d7c49d]/70 p-4 text-left transition hover:border-[#5e876e] hover:bg-[#eff3e8]"><Icon className="size-5 text-[#47795e]" /><p className="mt-4 text-sm font-semibold">{item.title}</p><p className="mt-1 text-xs leading-5 text-[#5b6d62]">{item.description}</p></button>; })}</div></section></div>; };

  const renderChat = () => <div className="flex min-h-[calc(100vh-180px)] flex-col"><div className="mb-6"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8e7041]">Guided conversation</p><h1 className="mt-2 font-serif text-4xl font-semibold">Let’s find the strongest response.</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#5b6d62]">Choose the support mode that fits this moment. The guide is inspired by Prince of Peace principles; it is not Prince L or a substitute for professional care.</p></div><div className="mb-5 flex gap-2 overflow-x-auto pb-1">{MODES.map(item => <button key={item.id} onClick={() => { setMode(item.id); if (!activeSessionId) setMessages([]); }} className={cn("shrink-0 rounded-full border px-3 py-2 text-xs font-semibold", mode === item.id ? "border-[#2f6751] bg-[#2f6751] text-white" : "border-[#cdbb96] bg-[#fffaf0] text-[#476353] hover:bg-[#edf1e9]")}>{item.title}</button>)}</div><div className="flex min-h-[550px] flex-1 flex-col overflow-hidden rounded-[2rem] border border-[#d7c49d]/70 bg-[#fffaf0]"><div className="flex items-center justify-between border-b border-[#e2d5bb] px-5 py-4"><div className="flex items-center gap-2"><span className="flex size-8 items-center justify-center rounded-full bg-[#e7f0e3] text-[#2f6751]"><Sparkles className="size-4" /></span><div><p className="text-sm font-semibold">Peace With Prince Guide</p><p className="text-[10px] font-medium uppercase tracking-[0.13em] text-[#6e806f]">{selectedMode.title}</p></div></div><Button onClick={() => startNewConversation(mode)} variant="ghost" className="rounded-full text-xs text-[#456652] hover:bg-[#edf1e9]"><Plus className="mr-1 size-3.5" />New</Button></div><div className="peace-scroll flex-1 space-y-6 overflow-y-auto p-5 sm:p-7">{messages.length === 0 ? <div className="mx-auto flex max-w-lg min-h-[330px] flex-col items-center justify-center text-center"><span className="flex size-16 items-center justify-center rounded-full bg-[#e7f0e3] text-[#47795e]"><selectedMode.icon className="size-7" /></span><h2 className="mt-5 font-serif text-3xl font-semibold">{selectedMode.title}</h2><p className="mt-3 text-sm leading-6 text-[#5b6d62]">{selectedMode.description}</p><p className="mt-6 text-xs leading-5 text-[#6e806f]">Begin in your own words. You can share a feeling, a situation, or the decision in front of you.</p></div> : messages.map(message => <article key={message.id} className={cn("max-w-3xl", message.role === "user" ? "ml-auto" : "mr-auto")}><div className={cn("mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em]", message.role === "user" ? "justify-end text-[#8e7041]" : "text-[#47795e]")}>{message.role === "assistant" ? <><Leaf className="size-3" />Peace With Prince</> : "You"}</div><div className={cn("rounded-2xl px-5 py-4 text-sm leading-7", message.role === "user" ? "bg-[#e9dfc7] text-[#294033]" : "border border-[#dce6d6] bg-[#f8fcf6] text-[#32483a]")} >{message.role === "assistant" ? <div className="prose prose-sm max-w-none prose-headings:font-serif prose-headings:text-[#1f4939] prose-p:text-[#32483a] prose-strong:text-[#1f4939]"><Streamdown>{message.content}</Streamdown></div> : <p className="whitespace-pre-wrap">{message.content}</p>}{message.isStreaming && <span className="ml-1 inline-block h-4 w-1 animate-pulse bg-[#47795e] align-middle" />}{message.role === "assistant" && !message.isStreaming && <button onClick={() => speak(message.content)} className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-[#47795e] hover:text-[#1f4939]"><Volume2 className="size-3.5" />Read aloud</button>}</div></article>)}{awaitingFirstGuideResponse && <GuideComposingIndicator />}<div ref={endRef} /></div>{chatError && <div className="mx-5 mb-3 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800"><CircleAlert className="mt-0.5 size-4 shrink-0" />{chatError}</div>}<div className="border-t border-[#e2d5bb] p-4 sm:p-5"><div className="rounded-2xl border border-[#cdbb96] bg-white p-3 focus-within:border-[#47795e]"><Textarea value={input} onChange={event => { setInput(event.target.value); setVoiceNotice(null); }} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendMessage(); } }} placeholder="What happened, what are you feeling, or what do you need to decide?" className="min-h-20 resize-none border-0 p-2 text-sm focus-visible:ring-0" disabled={isStreaming} /><div className="mt-2 flex items-center justify-between gap-3"><button onClick={() => useVoiceInput("chat")} type="button" disabled={isListening || isStreaming} className="inline-flex items-center gap-1.5 px-2 text-xs font-semibold text-[#47795e] hover:text-[#1f4939] disabled:cursor-not-allowed disabled:opacity-60"><Mic className="size-4" />{isListening ? "Listening…" : "Use voice"}</button><Button onClick={() => void sendMessage()} disabled={!input.trim() || isStreaming} className="rounded-full bg-[#2f6751] px-4 text-white hover:bg-[#1f4939]">{isStreaming ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Send className="mr-2 size-4" />}{isStreaming ? "Responding" : "Send"}</Button></div></div>{voiceNotice && <p className="mt-3 flex gap-1.5 text-xs leading-5 text-[#587061]"><Mic className="mt-0.5 size-3.5 shrink-0 text-[#47795e]" />{voiceNotice}</p>}<p className="mt-3 flex gap-1.5 text-[10px] leading-4 text-[#6e806f]"><ShieldCheck className="size-3 shrink-0 text-[#47795e]" />If you are in immediate danger, call 911/112. In the U.S., call or text 988 for crisis support.</p></div></div></div>;

  const renderCheckin = () => <div className="max-w-3xl"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8e7041]">Daily peace check-in</p><h1 className="mt-2 font-serif text-4xl font-semibold">Notice what is true today.</h1><p className="mt-3 text-sm leading-6 text-[#5b6d62]">A private two-minute check-in helps you recognize patterns without judging yourself for them.</p><div className="mt-7 rounded-[2rem] border border-[#d7c49d]/70 bg-[#fffaf0] p-6 sm:p-8"><div className="grid gap-7 sm:grid-cols-2"><SliderField label="How is your mood?" value={checkin.mood} onChange={value => setCheckin(current => ({ ...current, mood: value }))} low="Drained" high="Steady" /><SliderField label="How much stress are you carrying?" value={checkin.stress} onChange={value => setCheckin(current => ({ ...current, stress: value }))} low="Light" high="Heavy" /></div><div className="mt-7 grid gap-5"><Field label="What has been weighing on you?" value={checkin.trigger} onChange={value => setCheckin(current => ({ ...current, trigger: value }))} placeholder="A person, situation, thought, or trigger…" /><Field label="What are you grateful for right now?" value={checkin.gratitude} onChange={value => setCheckin(current => ({ ...current, gratitude: value }))} placeholder="Even something small counts." /><div className="grid gap-5 sm:grid-cols-2"><Field label="One win I want to recognize" value={checkin.win} onChange={value => setCheckin(current => ({ ...current, win: value }))} placeholder="A choice, effort, or moment." /><Field label="My intention for the next 24 hours" value={checkin.intention} onChange={value => setCheckin(current => ({ ...current, intention: value }))} placeholder="One way I will protect my peace." /></div></div><Button onClick={() => saveCheckin.mutate(checkin)} disabled={saveCheckin.isPending} className="mt-7 rounded-full bg-[#2f6751] px-6 text-white hover:bg-[#1f4939]">{saveCheckin.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}Save today’s check-in</Button></div></div>;

  const renderJournal = () => <div className="grid gap-7 lg:grid-cols-[.95fr_1.05fr]"><section><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8e7041]">Private reflection journal</p><h1 className="mt-2 font-serif text-4xl font-semibold">Make room for the whole thought.</h1><p className="mt-3 text-sm leading-6 text-[#5b6d62]">No performance. No perfect wording. Put the experience into language before it turns into pressure.</p><div className="mt-6 rounded-[2rem] border border-[#d7c49d]/70 bg-[#fffaf0] p-5"><Input value={journal.title} onChange={event => setJournal(current => ({ ...current, title: event.target.value }))} placeholder="Give this reflection a private title" className="border-[#d7c49d] bg-white" /><Textarea value={journal.content} onChange={event => { setJournal(current => ({ ...current, content: event.target.value })); setVoiceNotice(null); }} placeholder="What needs to be said, understood, or released?" className="mt-3 min-h-56 resize-none border-[#d7c49d] bg-white" /><div className="mt-4 flex justify-between"><button onClick={() => useVoiceInput("journal")} disabled={isListening} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#47795e] disabled:cursor-not-allowed disabled:opacity-60"><Mic className="size-4" />{isListening ? "Listening…" : "Voice note into journal"}</button><Button onClick={() => createJournal.mutate(journal)} disabled={!journal.title.trim() || !journal.content.trim() || createJournal.isPending} className="rounded-full bg-[#2f6751] text-white hover:bg-[#1f4939]">Save reflection</Button></div>{voiceNotice && <p className="mt-3 flex gap-1.5 text-xs leading-5 text-[#587061]"><Mic className="mt-0.5 size-3.5 shrink-0 text-[#47795e]" />{voiceNotice}</p>}</div></section><section className="rounded-[2rem] border border-[#d7c49d]/70 bg-white/70 p-5"><div className="flex items-center justify-between"><h2 className="font-serif text-2xl font-semibold">Your recent reflections</h2><span className="rounded-full bg-[#e7f0e3] px-3 py-1 text-xs font-semibold text-[#47795e]">Private</span></div><div className="mt-5 space-y-3">{journalQuery.data?.length ? journalQuery.data.map(entry => <article key={entry.id} className="rounded-2xl border border-[#e5dac2] bg-[#fffaf0] p-4"><p className="text-sm font-semibold">{entry.title}</p><p className="mt-1 text-xs text-[#758277]">{formatDate(entry.updatedAt)}</p><p className="mt-3 line-clamp-3 text-sm leading-6 text-[#5b6d62]">{entry.content}</p></article>) : <EmptyState icon={PenLine} title="Your reflection space is ready." detail="Saved reflections will remain visible only in your private account." />}</div></section></div>;

  const renderPlans = () => <div className="grid gap-7 lg:grid-cols-[.95fr_1.05fr]"><section><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8e7041]">Peace plans</p><h1 className="mt-2 font-serif text-4xl font-semibold">Turn clarity into a next move.</h1><p className="mt-3 text-sm leading-6 text-[#5b6d62]">A peace plan does not solve every detail. It gives you one principled way to move forward.</p><div className="mt-6 rounded-[2rem] border border-[#d7c49d]/70 bg-[#fffaf0] p-5"><Input value={planDraft.title} onChange={event => setPlanDraft(current => ({ ...current, title: event.target.value }))} placeholder="Name this plan" className="border-[#d7c49d] bg-white" /><Textarea value={planDraft.situation} onChange={event => setPlanDraft(current => ({ ...current, situation: event.target.value }))} placeholder="What is the situation?" className="mt-3 min-h-24 resize-none border-[#d7c49d] bg-white" /><Textarea value={planDraft.plan} onChange={event => setPlanDraft(current => ({ ...current, plan: event.target.value }))} placeholder="List the response, boundary, timing, and follow-up you want to keep." className="mt-3 min-h-40 resize-none border-[#d7c49d] bg-white" /><Button onClick={() => createPlan.mutate(planDraft)} disabled={!planDraft.title.trim() || !planDraft.plan.trim() || createPlan.isPending} className="mt-4 rounded-full bg-[#2f6751] text-white hover:bg-[#1f4939]">Save peace plan</Button></div></section><section className="rounded-[2rem] border border-[#d7c49d]/70 bg-white/70 p-5"><h2 className="font-serif text-2xl font-semibold">Your saved plans</h2><div className="mt-5 space-y-3">{plansQuery.data?.length ? plansQuery.data.map(plan => <article key={plan.id} className="rounded-2xl border border-[#e5dac2] bg-[#fffaf0] p-4"><div className="flex items-start justify-between gap-3"><p className="text-sm font-semibold">{plan.title}</p><span className="rounded-full bg-[#e7f0e3] px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#47795e]">{plan.status}</span></div>{plan.situation && <p className="mt-2 text-xs leading-5 text-[#6e806f]">{plan.situation}</p>}<p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[#486050]">{plan.plan}</p></article>) : <EmptyState icon={Target} title="No saved plans yet." detail="Create a plan here or save the steps you develop with the guide." />}</div></section></div>;

  const renderResources = () => <div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8e7041]">Steady Ground support</p><h1 className="mt-2 font-serif text-4xl font-semibold">Resources for the work between conversations.</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#5b6d62]">These resources are here to supplement personal reflection—not replace professional or emergency support.</p><div className="mt-7 grid gap-4 md:grid-cols-2 xl:grid-cols-3"><ResourceCard kind="Immediate support" title="Crisis support comes first" description="If you are in immediate danger, call 911/112. In the U.S., call or text 988 to connect with a trained crisis counselor." action="Visit 988 Lifeline" url="https://988lifeline.org/" icon={ShieldAlert} /> <ResourceCard kind="Grounding" title="A one-minute reset" description="Name five things you can see, four you can feel, three you can hear, two you can smell, and one thing you appreciate." action="Start a check-in" onClick={() => setPanel("checkin")} icon={Pause} /> <ResourceCard kind="Steady Ground" title="Community wellness programs" description="Explore community-centered wellness, conflict navigation, and self-mastery opportunities through the Steady Ground Foundation." action="About Steady Ground" icon={HeartHandshake} />{resourcesQuery.data?.map(item => <ResourceCard key={item.id} kind={item.kind} title={item.title} description={item.description} action={item.actionLabel} url={item.actionUrl || undefined} icon={BookHeart} />)}</div></div>;

  const renderProgress = () => <div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8e7041]">Progress dashboard</p><h1 className="mt-2 font-serif text-4xl font-semibold">Patterns, not perfection.</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#5b6d62]">Your dashboard reflects only what you choose to save. It is a private record of awareness and practice—not a scorecard.</p><div className="mt-7 grid gap-4 md:grid-cols-3"><MetricCard label="Average recent mood" value={weeklyAverage ? `${weeklyAverage}/10` : "—"} detail="Based on up to seven saved check-ins." icon={Leaf} /><MetricCard label="Check-ins completed" value={`${checkinsQuery.data?.length ?? 0}`} detail="Every check-in is a small act of self-awareness." icon={CalendarDays} /><MetricCard label="Private reflections" value={`${(journalQuery.data?.length ?? 0) + (sessionsQuery.data?.length ?? 0)}`} detail="Journal entries and guided sessions combined." icon={BookHeart} /></div><section className="mt-7 rounded-[2rem] border border-[#d7c49d]/70 bg-[#fffaf0] p-6"><div className="flex items-center justify-between"><h2 className="font-serif text-2xl font-semibold">Recent check-ins</h2><Button onClick={() => setPanel("checkin")} variant="outline" className="rounded-full border-[#cdbb96] text-[#47795e]">Add today’s</Button></div><div className="mt-6 grid grid-cols-7 gap-2">{Array.from({ length: 7 }).map((_, index) => { const record = checkinsQuery.data?.[6 - index]; return <div key={index} className="rounded-2xl border border-[#e5dac2] bg-white p-3 text-center"><p className="text-[10px] font-semibold uppercase text-[#788579]">{record ? formatDate(record.checkinDate) : "—"}</p><p className="mt-3 font-serif text-2xl text-[#2f6751]">{record?.mood ?? "·"}</p><p className="mt-1 text-[10px] text-[#788579]">mood</p></div>; })}</div></section></div>;

  const renderPrivacy = () => <div className="max-w-3xl"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8e7041]">Privacy & settings</p><h1 className="mt-2 font-serif text-4xl font-semibold">You control what you keep.</h1><div className="mt-7 space-y-4"><section className="rounded-[2rem] border border-[#d7c49d]/70 bg-[#fffaf0] p-6"><div className="flex gap-4"><LockKeyhole className="mt-1 size-5 shrink-0 text-[#47795e]" /><div><h2 className="font-serif text-2xl font-semibold">Your private wellness records</h2><p className="mt-2 text-sm leading-6 text-[#5b6d62]">Sessions, check-ins, journal entries, and saved plans are scoped to your account. The platform does not promise confidentiality beyond its technical safeguards and account controls.</p></div></div></section><section className="rounded-[2rem] border border-[#d7c49d]/70 bg-[#fffaf0] p-6"><h2 className="font-serif text-2xl font-semibold">Guidance preferences</h2><p className="mt-2 text-sm text-[#5b6d62]">Adjust how the guide responds at any time.</p><div className="mt-5 grid gap-4 sm:grid-cols-2"><PreferenceSelect label="Response tone" value={profileQuery.data?.responseTone || "balanced"} options={["gentle", "balanced", "direct", "structured"]} onChange={value => saveProfile.mutate({ supportNeed: profileQuery.data?.supportNeed, situationIntensity: profileQuery.data?.situationIntensity, responseTone: value as "gentle" | "balanced" | "direct" | "structured", responseGoal: (profileQuery.data?.responseGoal || "reflect") as "listen" | "reflect" | "solution", spiritualPrinciples: profileQuery.data?.spiritualPrinciples || false, personalGoals: profileQuery.data?.personalGoals, onboardingComplete: true })} /><PreferenceSelect label="Guide’s focus" value={profileQuery.data?.responseGoal || "reflect"} options={["listen", "reflect", "solution"]} onChange={value => saveProfile.mutate({ supportNeed: profileQuery.data?.supportNeed, situationIntensity: profileQuery.data?.situationIntensity, responseTone: (profileQuery.data?.responseTone || "balanced") as "gentle" | "balanced" | "direct" | "structured", responseGoal: value as "listen" | "reflect" | "solution", spiritualPrinciples: profileQuery.data?.spiritualPrinciples || false, personalGoals: profileQuery.data?.personalGoals, onboardingComplete: true })} /></div></section><section className="rounded-[2rem] border border-[#d7c49d]/70 bg-[#edf3e8] p-6"><h2 className="font-serif text-2xl font-semibold">What we store—and why</h2><div className="mt-4 grid gap-4 text-sm leading-6 text-[#466558] sm:grid-cols-3"><div><strong className="block text-[#25473b]">What you choose to save</strong>Profile preferences, check-ins, journal entries, plans, and conversation records are stored to personalize guidance and let you return to your own work.</div><div><strong className="block text-[#25473b]">How it is used</strong>Your information supports your account experience and private continuity. The admin view is limited to aggregate engagement counts, not your private content.</div><div><strong className="block text-[#25473b]">What you can remove</strong>The control below permanently deletes your wellness records. This MVP does not delete the separate sign-in account that provides secure access.</div></div></section><section className="rounded-[2rem] border border-red-200 bg-red-50 p-6"><div className="flex gap-4"><CircleAlert className="mt-1 size-5 shrink-0 text-red-700" /><div className="flex-1"><h2 className="font-serif text-2xl font-semibold text-red-950">Delete my wellness data</h2><p className="mt-2 text-sm leading-6 text-red-900/75">This removes your saved sessions, messages, check-ins, journal entries, plans, and preferences. It does not delete your separate sign-in account, which is managed outside this wellness space.</p><label className="mt-4 flex items-center gap-2 text-sm text-red-950"><input type="checkbox" checked={deleteConfirm} onChange={event => setDeleteConfirm(event.target.checked)} />I understand this cannot be undone.</label><Button onClick={() => deleteData.mutate({ confirm: true })} disabled={!deleteConfirm || deleteData.isPending} className="mt-4 rounded-full bg-red-800 text-white hover:bg-red-900">Delete my wellness data</Button></div></div></section></div></div>;

  const renderAdmin = () => <div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8e7041]">Steady Ground Foundation administration</p><h1 className="mt-2 font-serif text-4xl font-semibold">Curate support. Respect privacy.</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#5b6d62]">This role-gated foundation intentionally shows only aggregate engagement counts—never private conversation content.</p><div className="mt-7 grid gap-4 md:grid-cols-3"><MetricCard label="Guided sessions" value={`${adminOverview.data?.totalSessions ?? 0}`} detail="Aggregate count only." icon={Sparkles} /><MetricCard label="Peace check-ins" value={`${adminOverview.data?.totalCheckins ?? 0}`} detail="Aggregate count only." icon={CalendarDays} /><MetricCard label="Published resources" value={`${adminOverview.data?.publishedResources ?? 0}`} detail="Visible in the support library." icon={BookHeart} /></div><div className="mt-7 grid gap-7 lg:grid-cols-[.9fr_1.1fr]"><section className="rounded-[2rem] border border-[#d7c49d]/70 bg-[#fffaf0] p-5"><h2 className="font-serif text-2xl font-semibold">Publish a resource</h2><div className="mt-4 space-y-3"><select value={adminResource.kind} onChange={event => setAdminResource(current => ({ ...current, kind: event.target.value as typeof current.kind }))} className="h-10 w-full rounded-md border border-[#d7c49d] bg-white px-3 text-sm"><option value="exercise">Exercise</option><option value="article">Article</option><option value="program">Program</option><option value="support">Support</option></select><Input value={adminResource.title} onChange={event => setAdminResource(current => ({ ...current, title: event.target.value }))} placeholder="Resource title" className="border-[#d7c49d] bg-white" /><Textarea value={adminResource.description} onChange={event => setAdminResource(current => ({ ...current, description: event.target.value }))} placeholder="Description" className="min-h-28 resize-none border-[#d7c49d] bg-white" /><div className="grid grid-cols-2 gap-3"><Input value={adminResource.actionLabel} onChange={event => setAdminResource(current => ({ ...current, actionLabel: event.target.value }))} placeholder="Button label" className="border-[#d7c49d] bg-white" /><Input value={adminResource.actionUrl} onChange={event => setAdminResource(current => ({ ...current, actionUrl: event.target.value }))} placeholder="https://… (optional)" className="border-[#d7c49d] bg-white" /></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={adminResource.published} onChange={event => setAdminResource(current => ({ ...current, published: event.target.checked }))} />Publish in the public library</label><Button onClick={() => createResource.mutate({ ...adminResource, actionUrl: adminResource.actionUrl || null })} disabled={!adminResource.title.trim() || !adminResource.description.trim() || createResource.isPending} className="rounded-full bg-[#2f6751] text-white hover:bg-[#1f4939]">Publish resource</Button></div></section><section className="rounded-[2rem] border border-[#d7c49d]/70 bg-white/70 p-5"><h2 className="font-serif text-2xl font-semibold">Resource library</h2><div className="mt-4 space-y-3">{adminResources.data?.length ? adminResources.data.map(resource => <div key={resource.id} className="rounded-2xl border border-[#e5dac2] bg-[#fffaf0] p-4"><div className="flex items-center justify-between gap-3"><p className="text-sm font-semibold">{resource.title}</p><span className={cn("rounded-full px-2 py-1 text-[10px] font-bold uppercase", resource.published ? "bg-[#e7f0e3] text-[#47795e]" : "bg-[#f3ead9] text-[#8e7041]")}>{resource.published ? "Published" : "Draft"}</span></div><p className="mt-2 text-xs leading-5 text-[#66766b]">{resource.description}</p></div>) : <EmptyState icon={BookHeart} title="No curated resources yet." detail="Publish an exercise, article, program, or support link from the panel beside it." />}</div></section></div></div>;

  const content: Record<Panel, ReactNode> = { today: renderToday(), chat: renderChat(), checkin: renderCheckin(), journal: renderJournal(), plans: renderPlans(), resources: renderResources(), progress: renderProgress(), privacy: renderPrivacy(), admin: renderAdmin() };
  const qaSuccessMessage = qaSuccessState === "deleted" && panel === "privacy"
    ? "Wellness data deleted. New check-ins, reflections, plans, and guided sessions will begin from a clean private record."
    : qaSuccessState === "published" && panel === "admin"
      ? "Resource published. It is now available in the curated Steady Ground support library."
      : null;

  return <main data-testid={qaPreviewWithoutAccount ? "qa-protected-workspace-shell" : "authenticated-wellness-shell"} className="min-h-screen bg-[#f7f0e3] text-[#1c2d26]"><div className="flex min-h-screen"><div className="hidden lg:block">{sidebar}</div>{menuOpen && <div className="fixed inset-0 z-50 flex lg:hidden"><button onClick={() => setMenuOpen(false)} aria-label="Close navigation" className="absolute inset-0 bg-[#102622]/60 backdrop-blur-sm" /><div className="relative h-full">{sidebar}</div></div>}<section className="min-w-0 flex-1"><header className="flex items-center justify-between border-b border-[#d7c49d]/70 bg-[#fffaf0]/90 px-5 py-4 backdrop-blur sm:px-8"><div className="flex items-center gap-3"><button onClick={() => setMenuOpen(true)} className="rounded-full p-2 text-[#2f6751] hover:bg-[#e7f0e3] lg:hidden" aria-label="Open navigation"><Menu className="size-5" /></button><div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8e7041]">Peace With Prince</p><p className="mt-0.5 text-sm text-[#587061]">Your private wellness space</p></div></div><div data-testid="authenticated-session-indicator" className="flex items-center gap-1.5 text-[9px] text-[#587061] sm:gap-2 sm:text-xs"><span className="size-2 rounded-full bg-[#6e9874]" />{qaPreviewWithoutAccount ? "QA protected preview — no data access" : "Private account connected"}</div></header><div className="mx-auto max-w-6xl p-5 sm:p-8">{qaSuccessMessage && <div role="status" className="mb-5 flex items-start gap-2 rounded-2xl border border-[#bcd5bd] bg-[#e7f0e3] p-4 text-sm leading-6 text-[#25473b]"><Check className="mt-0.5 size-4 shrink-0 text-[#2f6751]" />{qaSuccessMessage}</div>}{content[panel]}</div></section></div>{isOnboarding && <OnboardingOverlay saving={saveProfile.isPending} onComplete={values => saveProfile.mutate({ ...values, onboardingComplete: true, consented: true })} />}</main>;
}

function OnboardingOverlay({ saving, onComplete }: { saving: boolean; onComplete: (values: { supportNeed: string; situationIntensity: number; responseTone: "gentle" | "balanced" | "direct" | "structured"; responseGoal: "listen" | "reflect" | "solution"; spiritualPrinciples: boolean; personalGoals: string }) => void }) {
  const [step, setStep] = useState(0); const [danger, setDanger] = useState(false); const [values, setValues] = useState<{ supportNeed: string; situationIntensity: number; responseTone: "gentle" | "balanced" | "direct" | "structured"; responseGoal: "listen" | "reflect" | "solution"; spiritualPrinciples: boolean; personalGoals: string }>({ supportNeed: "decompress", situationIntensity: 5, responseTone: "balanced", responseGoal: "reflect", spiritualPrinciples: false, personalGoals: "" });
  const submit = () => onComplete(values);
  return <div className="fixed inset-0 z-[70] overflow-y-auto bg-[#17342d]/85 p-4 backdrop-blur-sm"><div className="mx-auto my-6 max-w-2xl rounded-[2rem] bg-[#fffaf0] p-6 shadow-2xl sm:my-12 sm:p-9"><div className="flex items-center justify-between"><div className="flex items-center gap-3"><img src={STEADY_GROUND_LOGO} alt="Steady Ground Foundation" className="size-10 rounded-full object-cover" /><div><p className="font-serif text-xl font-semibold">Welcome to Peace With Prince</p><p className="text-xs text-[#6e806f]">A private, grounded starting point.</p></div></div><span className="text-xs font-semibold text-[#8e7041]">{step + 1} / 3</span></div>{step === 0 && <div className="mt-8"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8e7041]">Start with safety</p><h2 className="mt-2 font-serif text-3xl font-semibold">What brought you here today?</h2><p className="mt-3 text-sm leading-6 text-[#5b6d62]">This is a wellness and self-reflection tool. It is not therapy, diagnosis, emergency support, or a replacement for professional care.</p><div className="mt-6 grid gap-3 sm:grid-cols-2">{MODES.slice(0, 6).map(mode => <button key={mode.id} onClick={() => setValues(current => ({ ...current, supportNeed: mode.id }))} className={cn("rounded-2xl border p-4 text-left", values.supportNeed === mode.id ? "border-[#47795e] bg-[#e7f0e3]" : "border-[#d7c49d] bg-white hover:bg-[#f7f0e3]")}><p className="text-sm font-semibold">{mode.title}</p><p className="mt-1 text-xs leading-5 text-[#66766b]">{mode.description}</p></button>)}</div><div className="mt-6 rounded-2xl border border-[#d7c49d]/80 bg-white p-4"><SliderField label="How intense does this situation feel right now?" value={values.situationIntensity} onChange={value => setValues(current => ({ ...current, situationIntensity: value }))} low="1 — manageable" high="10 — overwhelming" /></div><label className="mt-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-950"><input type="checkbox" checked={danger} onChange={event => setDanger(event.target.checked)} className="mt-1" /><span><strong>Is anyone in immediate danger?</strong><br />If yes, call 911/112 now. In the U.S., call or text 988 for the Suicide & Crisis Lifeline.</span></label>{danger && <a href="https://988lifeline.org/" target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-red-800 underline">Open 988 Lifeline <ArrowRight className="size-3.5" /></a>}</div>}{step === 1 && <div className="mt-8"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8e7041]">Set your pace</p><h2 className="mt-2 font-serif text-3xl font-semibold">How would you like the guide to show up?</h2><div className="mt-6 grid gap-3 sm:grid-cols-2">{(["gentle", "balanced", "direct", "structured"] as const).map(tone => <button key={tone} onClick={() => setValues(current => ({ ...current, responseTone: tone }))} className={cn("rounded-2xl border p-4 text-left capitalize", values.responseTone === tone ? "border-[#47795e] bg-[#e7f0e3]" : "border-[#d7c49d] bg-white")}>{tone}</button>)}</div><p className="mt-7 text-sm font-semibold">What do you need most right now?</p><div className="mt-3 grid gap-3 sm:grid-cols-3">{(["listen", "reflect", "solution"] as const).map(goal => <button key={goal} onClick={() => setValues(current => ({ ...current, responseGoal: goal }))} className={cn("rounded-2xl border p-4 text-left capitalize", values.responseGoal === goal ? "border-[#47795e] bg-[#e7f0e3]" : "border-[#d7c49d] bg-white")}>{goal}</button>)}</div><label className="mt-6 flex items-start gap-3 text-sm text-[#40584b]"><input type="checkbox" checked={values.spiritualPrinciples} onChange={event => setValues(current => ({ ...current, spiritualPrinciples: event.target.checked }))} className="mt-1" />You may include non-denominational spiritual principles when they are relevant.</label></div>}{step === 2 && <div className="mt-8"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8e7041]">A private intention</p><h2 className="mt-2 font-serif text-3xl font-semibold">What would you like to strengthen?</h2><p className="mt-3 text-sm leading-6 text-[#5b6d62]">You can change this at any time. Share only what feels useful.</p><Textarea value={values.personalGoals} onChange={event => setValues(current => ({ ...current, personalGoals: event.target.value }))} placeholder="For example: self-control in conflict, confidence, patience, better boundaries, a calmer daily routine…" className="mt-6 min-h-36 resize-none border-[#d7c49d] bg-white" /><div className="mt-5 rounded-2xl bg-[#e7f0e3] p-4 text-sm leading-6 text-[#365645]"><ShieldCheck className="mr-2 inline size-4" />By continuing, you understand this is a wellness and self-reflection experience—not clinical, emergency, legal, or medical care.</div></div>}<div className="mt-8 flex items-center justify-between"><Button onClick={() => setStep(Math.max(0, step - 1))} variant="ghost" disabled={step === 0} className="rounded-full">Back</Button>{step < 2 ? <Button onClick={() => setStep(step + 1)} className="rounded-full bg-[#2f6751] text-white hover:bg-[#1f4939]">Continue <ChevronRight className="ml-1 size-4" /></Button> : <Button onClick={submit} disabled={saving} className="rounded-full bg-[#2f6751] text-white hover:bg-[#1f4939]">{saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Check className="mr-2 size-4" />}Enter my wellness space</Button>}</div></div></div>;
}

function MetricCard({ label, value, detail, action, onClick, icon: Icon }: { label: string; value: string; detail: string; action?: string; onClick?: () => void; icon: React.ElementType }) { return <section className="rounded-3xl border border-[#d7c49d]/70 bg-[#fffaf0] p-5"><Icon className="size-5 text-[#47795e]" /><p className="mt-5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7a8a7a]">{label}</p><p className="mt-2 font-serif text-3xl font-semibold">{value}</p><p className="mt-2 min-h-10 text-xs leading-5 text-[#66766b]">{detail}</p>{action && onClick && <button onClick={onClick} className="mt-4 text-xs font-bold text-[#47795e] hover:text-[#1f4939]">{action} <ArrowRight className="inline size-3" /></button>}</section>; }
function SliderField({ label, value, onChange, low, high }: { label: string; value: number; onChange: (value: number) => void; low: string; high: string }) { return <div><div className="flex items-baseline justify-between"><label className="text-sm font-semibold">{label}</label><span className="font-serif text-3xl text-[#2f6751]">{value}</span></div><input type="range" min="1" max="10" value={value} onChange={event => onChange(Number(event.target.value))} className="mt-4 w-full accent-[#47795e]" /><div className="flex justify-between text-[11px] text-[#788579]"><span>{low}</span><span>{high}</span></div></div>; }
function Field({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder: string }) { return <label className="block"><span className="text-sm font-semibold">{label}</span><Textarea value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder} className="mt-2 min-h-24 resize-none border-[#d7c49d] bg-white" /></label>; }
function PreferenceSelect({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) { return <label><span className="text-xs font-bold uppercase tracking-[0.12em] text-[#758277]">{label}</span><select value={value} onChange={event => onChange(event.target.value)} className="mt-2 h-10 w-full rounded-md border border-[#d7c49d] bg-white px-3 text-sm capitalize"><>{options.map(option => <option key={option} value={option}>{option}</option>)}</></select></label>; }
function EmptyState({ icon: Icon, title, detail }: { icon: React.ElementType; title: string; detail: string }) { return <div className="rounded-2xl border border-dashed border-[#d7c49d] p-7 text-center"><Icon className="mx-auto size-6 text-[#7f9b85]" /><p className="mt-3 text-sm font-semibold">{title}</p><p className="mt-2 text-xs leading-5 text-[#6e806f]">{detail}</p></div>; }
function ResourceCard({ kind, title, description, action, url, onClick, icon: Icon }: { kind: string; title: string; description: string; action: string; url?: string; onClick?: () => void; icon: React.ElementType }) { const body = <><div className="flex items-center justify-between"><Icon className="size-5 text-[#47795e]" /><span className="rounded-full bg-[#e7f0e3] px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-[#47795e]">{kind}</span></div><h2 className="mt-6 font-serif text-2xl font-semibold">{title}</h2><p className="mt-3 text-sm leading-6 text-[#5b6d62]">{description}</p><span className="mt-6 inline-flex items-center gap-1 text-sm font-bold text-[#2f6751]">{action} <ArrowRight className="size-4" /></span></>; return url ? <a href={url} target="_blank" rel="noreferrer" className="rounded-[2rem] border border-[#d7c49d]/70 bg-[#fffaf0] p-6 transition hover:-translate-y-0.5 hover:border-[#7f9b85]">{body}</a> : <button onClick={onClick} className="rounded-[2rem] border border-[#d7c49d]/70 bg-[#fffaf0] p-6 text-left transition hover:-translate-y-0.5 hover:border-[#7f9b85]">{body}</button>; }
