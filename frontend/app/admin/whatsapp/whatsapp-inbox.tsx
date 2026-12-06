"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

type Mode = "cloud" | "demo" | "disabled";
type Message = { id: string; direction: "INBOUND" | "OUTBOUND"; text: string; happenedAt: string; status?: string };
type Conversation = { phone: string; name?: string | null; order?: string; replyUntil: string | null; latest: Message | null };
type Thread = { messages: Message[]; older: string | null };

const base = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api").replace(/\/$/, "") + "/whatsapp";
const emptyThread: Thread = { messages: [], older: null };
const demoEvents = {
  confirm: "Confirm order",
  prepare: "Start preparation",
  cancel: "Cancel order",
  quote: "Publish quotation",
  track: "Save PickMe tracking link",
};
const messageStatuses: Record<string, string> = {
  preview: "Preview", sending: "Sending", accepted: "Accepted by WhatsApp",
  sent: "Sent", delivered: "Delivered", read: "Read", failed: "Send not confirmed",
};

class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function api<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(base + path, {
    ...options,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
    cache: "no-store",
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null) as { message?: string } | null;
    throw new ApiError(data?.message ?? "The WhatsApp service could not complete the request.", response.status);
  }
  return response.status === 204 ? undefined as T : response.json();
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-LK", {
    dateStyle: "short", timeStyle: "short", timeZone: "Asia/Colombo",
  }).format(new Date(value));
}

function conversationPath(phone: string) {
  return `/conversations/${encodeURIComponent(phone)}`;
}

async function authenticate(email: string, password: string): Promise<string> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Configure Supabase in frontend/.env.local before signing in.");
  const response = await fetch(new URL("/auth/v1/token?grant_type=password", url), {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: key },
    body: JSON.stringify({ email, password }),
  });
  const data = await response.json() as { access_token?: string };
  if (!response.ok || !data.access_token) throw new Error("Could not sign in. Check your owner account details.");
  return data.access_token;
}

export default function WhatsAppInbox() {
  const [mode, setMode] = useState<Mode>();
  const [token, setToken] = useState("");
  const [query, setQuery] = useState("");
  const [chats, setChats] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [thread, setThread] = useState<Thread>(emptyThread);
  const [draft, setDraft] = useState("");
  const [event, setEvent] = useState<keyof typeof demoEvents>("confirm");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingChats, setLoadingChats] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [livePage, setLivePage] = useState(true);
  const search = useRef<HTMLInputElement>(null);
  const threadPane = useRef<HTMLDivElement>(null);
  const phone = selected?.phone;
  const canRead = mode === "demo" || (mode === "cloud" && Boolean(token));
  const replyUntil = chats.find((chat) => chat.phone === phone)?.replyUntil ?? selected?.replyUntil;
  const canReply = Boolean(replyUntil && Date.parse(replyUntil) > now);

  useEffect(() => {
    const controller = new AbortController();
    api<{ mode: Mode }>("/mode", "", { signal: controller.signal })
      .then((data) => setMode(data.mode))
      .catch(() => {
        if (!controller.signal.aborted) setError("Could not connect to the backend. Start the server and reload this page.");
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();
    const update = () => {
      api<{ conversations: Conversation[] }>(`/conversations?q=${encodeURIComponent(query)}`, token, { signal: controller.signal })
        .then((result) => setChats(result.conversations))
        .catch((issue: unknown) => {
          if (!controller.signal.aborted) {
            if (issue instanceof ApiError && issue.status === 401) setToken("");
            setError(issue instanceof Error ? issue.message : "Could not load conversations.");
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingChats(false);
        });
    };
    const timeout = setTimeout(update, 160);
    const interval = setInterval(() => {
      setNow(Date.now());
      update();
    }, 8_000);
    return () => {
      controller.abort();
      clearTimeout(timeout);
      clearInterval(interval);
    };
  }, [canRead, query, refresh, token]);

  useEffect(() => {
    if (!phone || !canRead || !livePage) return;
    const controller = new AbortController();
    const update = () => {
      api<Thread>(`${conversationPath(phone)}/messages`, token, { signal: controller.signal })
        .then(setThread)
        .catch((issue: unknown) => {
          if (!controller.signal.aborted) setError(issue instanceof Error ? issue.message : "Could not load messages.");
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingThread(false);
        });
    };
    update();
    const interval = setInterval(update, 8_000);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [phone, canRead, livePage, refresh, token]);

  useEffect(() => {
    const pane = threadPane.current;
    if (livePage && pane) pane.scrollTop = pane.scrollHeight;
  }, [thread.messages.length, phone, livePage]);

  function openChat(chat: Conversation | null) {
    if (chat && chat.phone === phone) return;
    setSelected(chat);
    setThread(emptyThread);
    setLoadingThread(Boolean(chat));
    setDraft("");
    setError("");
    setLivePage(true);
  }

  async function submitLogin(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    const form = formEvent.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError("");
    try {
      setToken(await authenticate(String(data.get("email")), String(data.get("password"))));
      setLoadingChats(true);
      form.reset();
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  async function runAction(path: string, body: object) {
    setBusy(true);
    setError("");
    try {
      await api(path, token, { method: "POST", body: JSON.stringify(body) });
      setLivePage(true);
      return true;
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Could not update the conversation.");
      return false;
    } finally {
      setBusy(false);
      setRefresh((value) => value + 1);
    }
  }

  async function sendReply(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!phone || !draft.trim() || !canReply || busy) return;
    if (await runAction(`${conversationPath(phone)}/replies`, { id: crypto.randomUUID(), text: draft.trim() })) setDraft("");
  }

  async function loadOlder() {
    if (!phone || !thread.older) return;
    setBusy(true);
    setLivePage(false);
    setError("");
    try {
      const older = await api<Thread>(`${conversationPath(phone)}/messages?before=${encodeURIComponent(thread.older)}`, token);
      setThread((current) => ({ messages: [...older.messages, ...current.messages], older: older.older }));
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Could not load earlier messages.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-[1600px] flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/35 px-4 py-3 sm:px-7">
        <h1 className="font-headline text-[1.65rem] leading-tight font-bold">WhatsApp Cloud API Inbox</h1>
        <div className="flex items-center gap-3">
          {mode && <span className="rounded-full bg-secondary-container px-3 py-1 text-xs font-bold text-secondary">
            {mode === "cloud" ? "Cloud API configured" : mode === "demo" ? "Demo mode" : "Disabled"}
          </span>}
          {token && <button type="button" className="text-sm font-bold text-primary underline" onClick={() => {
            openChat(null); setChats([]); setToken("");
          }}>Sign out of inbox</button>}
        </div>
      </header>

      {error && <p role="alert" className="border-b border-outline-variant/35 px-4 py-2 text-sm text-error sm:px-7">{error}</p>}
      {!mode && !error && <p className="p-6">Connecting to the backend…</p>}
      {mode === "disabled" && <p className="p-6">The WhatsApp inbox is disabled on this server.</p>}
      {mode === "cloud" && !token && (
        <form onSubmit={submitLogin} className="mx-4 mt-6 grid max-w-sm gap-3 rounded-2xl border border-outline-variant/45 bg-surface-container-lowest p-5 sm:mx-7">
          <h2 className="text-lg font-bold">Owner sign-in</h2>
          <label className="grid gap-1 text-sm">Email<input name="email" type="email" autoComplete="username" required className="rounded-lg border border-outline-variant px-3 py-2" /></label>
          <label className="grid gap-1 text-sm">Password<input name="password" type="password" autoComplete="current-password" required className="rounded-lg border border-outline-variant px-3 py-2" /></label>
          <button disabled={busy} className="rounded-full bg-primary px-4 py-2 text-sm font-bold text-white">{busy ? "Signing in…" : "Sign in"}</button>
        </form>
      )}

      {canRead && <div className="grid min-w-0 gap-4 p-4 sm:p-6 md:h-[calc(100dvh-4rem)] md:min-h-[36rem] md:grid-cols-[minmax(12rem,30%)_minmax(0,1fr)]">
        <section aria-label="Customer conversations" className={`${selected ? "hidden" : "flex"} min-h-0 min-w-0 flex-col overflow-hidden rounded-3xl border border-outline-variant/45 bg-surface-container-lowest md:flex`}>
          <div className="border-b border-outline-variant/35 p-3.5">
            <label htmlFor="chat-search" className="sr-only">Search customer chats</label>
            <input id="chat-search" ref={search} type="search" placeholder="Search customer chats…" value={query} onChange={(change) => setQuery(change.target.value)} className="w-full rounded-full border border-outline-variant bg-surface-container-low px-4 py-2 text-sm focus:border-primary" />
          </div>
          <ul className="overflow-y-auto">
            {chats.map((chat) => (
              <li key={chat.phone} className="border-b border-outline-variant/25 last:border-b-0">
                <button type="button" disabled={busy} aria-pressed={phone === chat.phone} onClick={() => openChat(chat)} className={`w-full min-w-0 border-l-4 px-3.5 py-4 text-left hover:bg-surface-container-low ${phone === chat.phone ? "border-primary bg-surface-container-low" : "border-transparent"}`}>
                  <span className="block truncate font-bold">{chat.name || `+${chat.phone}`}</span>
                  <span className="block truncate text-sm text-on-surface-variant">{chat.latest?.text ?? "No messages yet"}</span>
                </button>
              </li>
            ))}
          </ul>
          {!chats.length && <p className="px-4 py-5 text-sm text-on-surface-variant">{loadingChats ? "Loading chats…" : "No matching chats."}</p>}
        </section>

        {selected ? (
          <section aria-label={`Conversation with ${selected.name || selected.phone}`} className="flex min-h-[70dvh] min-w-0 flex-col overflow-hidden rounded-3xl border border-outline-variant/35 bg-surface md:min-h-0">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/30 bg-surface-container-low px-4 py-3.5">
              <div>
                <button type="button" disabled={busy} onClick={() => { openChat(null); requestAnimationFrame(() => search.current?.focus()); }} className="mb-2 text-sm font-bold text-primary md:hidden">← All chats</button>
                <h2 className="font-bold">{selected.name || `+${selected.phone}`}</h2>
                <p className="text-sm text-on-surface-variant">{mode === "demo" ? selected.order : `+${selected.phone}`}</p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${canReply ? "bg-secondary-container text-secondary" : "bg-surface-container-high text-on-surface-variant"}`}>
                {canReply ? "24h reply window open" : "Reply window closed"}
              </span>
            </header>

            {mode === "demo" && <details className="border-b border-outline-variant/35 px-4 py-2 text-sm">
              <summary className="cursor-pointer font-bold text-primary">Demo order actions</summary>
              <form onSubmit={(formEvent) => {
                formEvent.preventDefault();
                if (phone && !busy) void runAction(`/demo/${phone}/events`, { id: crypto.randomUUID(), kind: event });
              }} className="mt-2 flex flex-wrap gap-2">
                <label htmlFor="demo-event" className="sr-only">Order event</label>
                <select id="demo-event" value={event} onChange={(change) => setEvent(change.target.value as keyof typeof demoEvents)} className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2 py-1">
                  {Object.entries(demoEvents).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                <button disabled={busy} className="rounded-full border border-outline-variant px-3 py-1 font-bold text-primary">Run action</button>
              </form>
            </details>}

            <div ref={threadPane} className="max-h-[56dvh] min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6 md:max-h-none">
              {loadingThread && <p className="text-sm">Loading messages…</p>}
              <div className="mb-3 flex justify-center gap-4 text-sm">
                {thread.older && <button type="button" disabled={busy} onClick={() => void loadOlder()} className="font-bold text-primary underline">Load earlier messages</button>}
                {!livePage && <button type="button" onClick={() => setLivePage(true)} className="font-bold text-primary underline">Back to latest</button>}
              </div>
              <ol aria-label="Messages" className="flex flex-col gap-3">
                {thread.messages.map((message) => (
                  <li key={message.id} className={`max-w-[88%] min-w-0 rounded-2xl border px-4 py-3 text-sm sm:max-w-[74%] ${message.direction === "OUTBOUND" ? "self-end rounded-tr-sm border-secondary-container bg-secondary-container" : "self-start rounded-tl-sm border-outline-variant/35 bg-surface-container-lowest"}`}>
                    <p className="whitespace-pre-wrap break-words">{message.text}</p>
                    <p className="mt-1.5 text-xs font-bold text-on-surface-variant">
                      {formatTime(message.happenedAt)}{message.status && messageStatuses[message.status] ? ` · ${messageStatuses[message.status]}` : ""}
                    </p>
                  </li>
                ))}
              </ol>
            </div>

            <div className="border-t border-outline-variant/35 bg-surface-container-low p-3.5">
              {canReply ? <form onSubmit={sendReply} className="flex gap-2">
                <label htmlFor="whatsapp-reply" className="sr-only">Message</label>
                <input id="whatsapp-reply" value={draft} onChange={(change) => setDraft(change.target.value)} maxLength={4096} placeholder="Type a message…" className="min-w-0 flex-1 rounded-full border border-outline-variant bg-surface-container-lowest px-4 py-2 text-sm" />
                <button disabled={busy || !draft.trim()} className="shrink-0 rounded-full bg-primary px-4 py-2 text-sm font-bold text-white disabled:opacity-60">{mode === "demo" ? "Preview reply" : "Send reply"}</button>
              </form> : <p className="text-sm text-on-surface-variant">The customer needs to message again before you can send a free-text reply.</p>}
            </div>
          </section>
        ) : <div className="hidden place-items-center rounded-3xl border border-outline-variant/35 bg-surface-container-low p-6 text-center text-sm text-on-surface-variant md:grid"><p>Select a chat to view the conversation.</p></div>}
      </div>}
    </main>
  );
}
