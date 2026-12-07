"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  getTemplateBody,
  notificationTemplates,
  previewConversations,
  type Conversation,
  type Message,
  type Template,
} from "./inbox-preview";

function Icon({ name, className = "" }: { name: string; className?: string }) {
  return <span aria-hidden="true" className={`material-symbols-outlined ${className}`}>{name}</span>;
}

function ConversationPanel({
  conversation,
  onBack,
  onAdd,
}: {
  conversation: Conversation;
  onBack: () => void;
  onAdd: (id: string, body: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const [template, setTemplate] = useState<Template | null>(null);
  const messageLog = useRef<HTMLDivElement>(null);
  const templateBody = template ? getTemplateBody(template, conversation) : undefined;
  const body = (template ? templateBody ?? "" : draft).trim();
  const canReply = conversation.openWindow && conversation.notificationsAllowed;
  const canAdd = conversation.notificationsAllowed && Boolean(body) && (template !== null || canReply);

  useEffect(() => {
    const log = messageLog.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [conversation.messages.length]);

  function addPreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canAdd) return;
    onAdd(conversation.id, body);
    setTemplate(null);
    if (!template) setDraft("");
  }

  return (
    <section aria-label={`Conversation with ${conversation.name}`} className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-outline-variant/45 bg-surface">
      <header className="flex flex-wrap items-center gap-3 border-b border-outline-variant/40 bg-surface-container-low px-4 py-4 sm:px-5">
        <button type="button" aria-label="Back to conversations" onClick={onBack} className="grid min-h-11 min-w-11 place-items-center rounded-lg text-primary hover:bg-surface-container">
          <Icon name="arrow_back" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold">{conversation.name}</h2>
          <p className="break-words text-xs text-on-surface-variant sm:text-sm">{conversation.phone} · {conversation.reference}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${canReply ? "bg-secondary-container text-secondary" : "bg-surface-container-high text-on-surface-variant"}`}>
          {!conversation.notificationsAllowed ? "Opted out" : conversation.openWindow ? "24-hour window open" : "24-hour window closed"}
        </span>
      </header>

      <div ref={messageLog} role="log" aria-label="Messages" className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
        {conversation.messages.map((message) => (
          <div key={message.id} className={`flex ${message.direction === "outgoing" ? "justify-end" : "justify-start"}`}>
            <article className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm shadow-sm sm:max-w-[75%] ${message.direction === "outgoing" ? "rounded-tr-sm bg-secondary-container" : "rounded-tl-sm border border-outline-variant/30 bg-white"}`}>
              <span className="sr-only">{message.direction === "incoming" ? conversation.name : "Kitchen"}: </span>
              <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{message.body}</p>
              <p className="mt-1.5 text-right text-xs text-on-surface-variant">{message.time}</p>
            </article>
          </div>
        ))}
      </div>

      <form onSubmit={addPreview} className="space-y-3 border-t border-outline-variant/40 bg-surface-container-low px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Notification templates">
          <span className="mr-1 text-xs font-bold text-on-surface-variant">Templates</span>
          {notificationTemplates.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={template === id}
              disabled={!getTemplateBody(id, conversation)}
              onClick={() => setTemplate(template === id ? null : id)}
              className="rounded-full border border-outline-variant bg-white px-3 py-1.5 text-xs font-bold text-on-surface-variant enabled:hover:border-primary aria-pressed:border-primary aria-pressed:bg-surface-variant aria-pressed:text-primary disabled:opacity-50"
            >
              {label}
            </button>
          ))}
        </div>
        {templateBody && (
          <div className="rounded-xl border border-outline-variant/60 bg-white p-3 text-sm">
            <p className="mb-1 font-bold text-primary">Template preview</p>
            <p className="[overflow-wrap:anywhere]">{templateBody}</p>
          </div>
        )}
        <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-end">
          {!template && (
            <textarea
              aria-label="WhatsApp reply"
              rows={2}
              maxLength={4096}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              disabled={!canReply}
              placeholder="Write a reply…"
              className="min-h-12 flex-1 resize-y rounded-xl border border-outline-variant bg-white px-3 py-2.5 text-sm outline-primary disabled:bg-surface-container disabled:opacity-75"
            />
          )}
          <button type="submit" disabled={!canAdd} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white enabled:hover:bg-primary-container disabled:opacity-50 sm:ml-auto">
            Add to preview <Icon name="send" className="text-lg" />
          </button>
        </div>
        {!conversation.notificationsAllowed ? (
          <p className="text-xs text-on-surface-variant">This customer opted out of WhatsApp notifications.</p>
        ) : !conversation.openWindow ? (
          <p className="text-xs text-on-surface-variant">Choose a template when the reply window is closed. Live delivery requires Meta approval of that template.</p>
        ) : null}
      </form>
    </section>
  );
}

export default function WhatsAppPage() {
  const [conversations, setConversations] = useState(previewConversations);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const showThread = selectedId !== null;
  const selection = conversations.find((conversation) => conversation.id === selectedId);
  const search = query.trim().toLowerCase();
  const results = conversations.filter(({ name, phone, reference }) =>
    `${name} ${phone} ${reference}`.toLowerCase().includes(search),
  );

  function addMessage(id: string, body: string) {
    const message: Message = { id: crypto.randomUUID(), direction: "outgoing", body, time: "Just now · Preview" };
    setConversations((current) => current.map((conversation) =>
      conversation.id === id
        ? { ...conversation, messages: [...conversation.messages, message] }
        : conversation,
    ));
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-[100rem] flex-col px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/45 pb-4">
        <div>
          <Link href="/admin" className="mb-2 inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline">
            <Icon name="arrow_back" className="text-lg" /> Back to dashboard
          </Link>
          <h1 className="font-headline text-3xl font-bold sm:text-4xl">WhatsApp</h1>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-outline-variant bg-surface-container-low px-3 py-1.5 text-xs font-bold text-on-surface-variant">
          <span aria-hidden="true" className="size-2 rounded-full bg-tertiary" />
          Preview mode
        </span>
      </header>

      <section aria-labelledby="customer-messages-heading" className="mb-5">
        <h2 id="customer-messages-heading" className="font-headline text-2xl font-bold">Customer messages</h2>
        <p className="mt-1 text-sm text-on-surface-variant">Open a customer record to prepare a WhatsApp message.</p>
        <ul className="mt-3 grid gap-3 sm:grid-cols-3">
          <li><Link href="/admin/orders" className="block rounded-xl border border-outline-variant/50 bg-white p-4 font-bold text-primary hover:underline">Standard Orders</Link></li>
          <li><Link href="/admin/delivery" className="block rounded-xl border border-outline-variant/50 bg-white p-4 font-bold text-primary hover:underline">Delivery</Link></li>
          <li><Link href="/admin/quotations" className="block rounded-xl border border-outline-variant/50 bg-white p-4 font-bold text-primary hover:underline">Quotations</Link></li>
        </ul>
      </section>

      <h2 className="mb-3 font-headline text-2xl font-bold">Inbox preview</h2>

      <div className="grid flex-1 gap-4 md:min-h-[38rem] md:grid-cols-[minmax(13rem,0.85fr)_minmax(0,2fr)] lg:min-h-0">
        <aside aria-label="Conversations" className={`overflow-hidden rounded-2xl border border-outline-variant/45 bg-white ${showThread ? "hidden md:flex" : "flex"} flex-col`}>
          <div className="border-b border-outline-variant/40 p-3 sm:p-4">
            <label className="flex items-center gap-2 rounded-xl border border-outline-variant/70 bg-surface-container-low px-3 text-on-surface-variant">
              <Icon name="search" className="text-xl" />
              <span className="sr-only">Search conversations</span>
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search conversations" className="min-h-11 min-w-0 flex-1 bg-transparent text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary" />
            </label>
          </div>
          <ul className="flex-1 divide-y divide-outline-variant/30 overflow-y-auto">
            {results.map((conversation) => {
              const lastMessage = conversation.messages.at(-1);
              const active = selectedId === conversation.id;
              return (
                <li key={conversation.id}>
                  <button type="button" aria-pressed={active} onClick={() => setSelectedId(conversation.id)} className={`w-full border-l-4 px-3 py-4 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary ${active ? "border-primary bg-surface-container-low" : "border-transparent hover:bg-surface-container-low/60"}`}>
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-bold">{conversation.name}</span>
                      <span className="shrink-0 text-xs text-tertiary">{lastMessage?.time.split(" · ")[0]}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-sm text-on-surface-variant">{lastMessage?.body}</span>
                  </button>
                </li>
              );
            })}
            {results.length === 0 && <li className="px-4 py-6 text-sm text-on-surface-variant">No matching conversations.</li>}
          </ul>
        </aside>
        <div className={`min-w-0 ${showThread ? "flex" : "hidden md:flex"} min-h-[35rem] lg:min-h-0`}>
          {selection ? (
            <ConversationPanel key={selection.id} conversation={selection} onBack={() => setSelectedId(null)} onAdd={addMessage} />
          ) : (
            <div className="flex flex-1 items-center justify-center rounded-2xl border border-outline-variant/45 bg-surface-container-low bg-[radial-gradient(circle,var(--color-outline-variant)_1px,transparent_1px)] bg-[length:24px_24px] px-6 py-12 text-center">
              <div className="max-w-sm rounded-3xl border border-outline-variant/45 bg-surface px-8 py-9">
                <span className="mx-auto mb-4 grid size-16 place-items-center rounded-full bg-secondary-container text-secondary">
                  <Icon name="forum" className="text-3xl" />
                </span>
                <h2 className="font-headline text-3xl font-bold">Select a conversation</h2>
                <p className="mt-2 text-sm text-on-surface-variant">Choose a chat from the list to view messages and reply.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
