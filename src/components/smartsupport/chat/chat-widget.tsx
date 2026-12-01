"use client";

/**
 * SmartSupport AI - customer chat widget.
 *
 * Professional floating chat window with welcome message, persisted
 * history (restored from the server), typing indicator, timestamps,
 * source-labelled bot replies (AI / FAQ / mock provider), error handling,
 * clear-conversation and a human support request dialog.
 *
 * It never pretends AI is connected: the header shows the real AI
 * status and replies carry their true source.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api-client";
import type { MessageDTO } from "@/lib/dto";
import { Bot, Headset, MessageCircle, Send, Trash2, X } from "lucide-react";

const STORAGE_KEY = "smartsupport:conversation-id";
const MAX_LENGTH = 2000;

interface ChatConfig {
  business: {
    name: string;
    description: string | null;
    email: string | null;
    phone: string | null;
    timezone: string;
  };
  ai: { configured: boolean; provider: string; label: string };
}

interface SendMessageResponse {
  customerMessage: MessageDTO;
  reply: {
    message: MessageDTO;
    source: "ai" | "faq" | "mock";
    provider: string;
    configured: boolean;
  };
}

interface HandoffResponse {
  message: MessageDTO;
}

function timeLabel(iso: string): string {
  try {
    return format(new Date(iso), "HH:mm");
  } catch {
    return "";
  }
}

function sourceBadge(source: string | null): string | null {
  if (source === "ai") return "AI answer";
  if (source === "faq") return "From FAQ";
  if (source === "mock") return "Mock provider";
  return null;
}

export function ChatWidget({ config }: { config: ChatConfig | null }) {
  const { toast } = useToast();

  const [open, setOpen] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [failedMessageIds, setFailedMessageIds] = useState<Set<string>>(new Set());
  const [handoffOpen, setHandoffOpen] = useState(false);
  const [handoffName, setHandoffName] = useState("");
  const [handoffEmail, setHandoffEmail] = useState("");
  const [handoffReason, setHandoffReason] = useState("");
  const [handoffSubmitting, setHandoffSubmitting] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      const node = scrollRef.current;
      if (node) node.scrollTop = node.scrollHeight;
    });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, sending, scrollToBottom]);

  // Restore a previous conversation from the server.
  useEffect(() => {
    if (!open || conversationId) return;
    const stored = typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    if (!stored) return;

    let cancelled = false;
    (async () => {
      setLoadingHistory(true);
      try {
        const data = await api<{ conversation: unknown; messages: MessageDTO[] }>(
          `/api/chat/conversations/${stored}`
        );
        if (!cancelled) {
          setConversationId(stored);
          setMessages(data.messages);
        }
      } catch {
        // Stored id is stale or no longer owned by this browser: start fresh.
        localStorage.removeItem(STORAGE_KEY);
        if (!cancelled) {
          setConversationId(null);
          setMessages([]);
          void startConversation();
        }
      } finally {
        if (!cancelled) setLoadingHistory(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, conversationId]);

  async function startConversation(): Promise<string | null> {
    try {
      const data = await api<{ conversation: { id: string }; messages: MessageDTO[] }>(
        "/api/chat/conversations",
        { method: "POST", body: JSON.stringify({}) }
      );
      setConversationId(data.conversation.id);
      setMessages(data.messages);
      localStorage.setItem(STORAGE_KEY, data.conversation.id);
      return data.conversation.id;
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Could not start the chat",
        description: error instanceof ApiError ? error.message : "Please try again.",
      });
      return null;
    }
  }

  async function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next && !conversationId && messages.length === 0 && !loadingHistory) {
      const stored = typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
      if (!stored) await startConversation();
    }
  }

  async function sendMessage() {
    const content = input.trim();
    if (!content || sending) return;

    let activeId = conversationId;
    if (!activeId) {
      activeId = await startConversation();
      if (!activeId) return;
    }

    const optimistic: MessageDTO = {
      id: `temp-${Date.now()}`,
      conversationId: activeId,
      role: "customer",
      content,
      source: null,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);
    setInput("");
    setSending(true);

    try {
      const data = await api<SendMessageResponse>(
        `/api/chat/conversations/${activeId}/messages`,
        { method: "POST", body: JSON.stringify({ content }) }
      );
      setMessages((prev) => {
        const withoutTemp = prev.filter((message) => message.id !== optimistic.id);
        return [...withoutTemp, data.customerMessage, data.reply.message];
      });
      setFailedMessageIds((prev) => {
        if (!prev.has(optimistic.id)) return prev;
        const next = new Set(prev);
        next.delete(optimistic.id);
        return next;
      });
    } catch (error) {
      // Nothing was persisted by the server, so keep the bubble marked as
      // failed instead of rolling back and risking a duplicate on retry.
      setFailedMessageIds((prev) => new Set(prev).add(optimistic.id));
      toast({
        variant: "destructive",
        title: "Message not delivered",
        description: error instanceof ApiError ? error.message : "Please try again.",
      });
    } finally {
      setSending(false);
    }
  }

  async function clearConversation() {
    if (!conversationId) {
      setMessages([]);
      setFailedMessageIds(new Set());
      localStorage.removeItem(STORAGE_KEY);
      setOpen(false);
      return;
    }
    try {
      await api(`/api/chat/conversations/${conversationId}`, { method: "DELETE" });
    } catch {
      // Still reset locally; server copy is best-effort.
    }
    localStorage.removeItem(STORAGE_KEY);
    setConversationId(null);
    setMessages([]);
    setFailedMessageIds(new Set());
    setOpen(false);
    toast({ title: "Conversation cleared", description: "A fresh chat will start next time." });
  }

  async function requestHumanSupport() {
    if (!conversationId) {
      toast({
        variant: "destructive",
        title: "Start the chat first",
        description: "Send a message before requesting human support.",
      });
      return;
    }
    setHandoffSubmitting(true);
    try {
      const data = await api<HandoffResponse>(
        `/api/chat/conversations/${conversationId}/handoff`,
        {
          method: "POST",
          body: JSON.stringify({
            customerName: handoffName || undefined,
            customerEmail: handoffEmail || undefined,
            reason: handoffReason || undefined,
          }),
        }
      );
      setMessages((prev) => [...prev, data.message]);
      setHandoffOpen(false);
      setHandoffName("");
      setHandoffEmail("");
      setHandoffReason("");
      toast({
        title: "Human support requested",
        description: "The team has been notified and will follow up.",
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Could not request human support",
        description: error instanceof ApiError ? error.message : "Please try again.",
      });
    } finally {
      setHandoffSubmitting(false);
    }
  }

  const businessName = config?.business.name ?? "Support";
  const aiConfigured = config?.ai.configured ?? false;

  return (
    <>
      {/* Launcher */}
      <motion.button
        aria-label={open ? "Close chat" : "Open support chat"}
        onClick={() => handleOpenChange(!open)}
        whileTap={{ scale: 0.94 }}
        className="fixed bottom-5 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/25 transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        {open ? (
          <X className="h-6 w-6" />
        ) : (
          <MessageCircle className="h-6 w-6" />
        )}
      </motion.button>

      {/* Chat panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="fixed bottom-[5.5rem] right-5 z-50 flex h-[min(78vh,600px)] w-[calc(100vw-2.5rem)] max-w-[400px] flex-col overflow-hidden rounded-2xl border bg-card shadow-xl"
            role="dialog"
            aria-label={`${businessName} support chat`}
          >
            {/* Header */}
            <div className="flex items-center gap-3 border-b bg-muted/40 px-4 py-3">
              <div className="relative flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Bot className="h-5 w-5" />
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card ${
                    aiConfigured ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold leading-tight">{businessName} Assistant</p>
                <p className="text-[11px] leading-tight text-muted-foreground">
                  {aiConfigured ? "AI connected" : "Mock provider - FAQ matching only"}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground"
                onClick={() => setHandoffOpen(true)}
                title="Request human support"
                aria-label="Request human support"
              >
                <Headset className="h-4 w-4" />
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground"
                    title="Clear conversation"
                    aria-label="Clear conversation"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Clear this conversation?</AlertDialogTitle>
                    <AlertDialogDescription>
                      The full message history will be deleted from the server. This cannot be
                      undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep chatting</AlertDialogCancel>
                    <AlertDialogAction onClick={clearConversation}>
                      Clear conversation
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>

            {/* Messages */}
            <div ref={scrollRef} className="chat-scroll flex-1 space-y-4 overflow-y-auto px-4 py-4">
              {loadingHistory && (
                <p className="text-center text-xs text-muted-foreground">Loading conversation...</p>
              )}
              {!loadingHistory && messages.length === 0 && (
                <p className="text-center text-xs text-muted-foreground">
                  Starting a new conversation...
                </p>
              )}

              {messages.map((message) => {
                if (message.role === "system") {
                  return (
                    <div key={message.id} className="flex justify-center px-6">
                      <p className="rounded-full bg-muted px-3 py-1.5 text-center text-[11px] leading-relaxed text-muted-foreground">
                        {message.content}
                      </p>
                    </div>
                  );
                }

                const isCustomer = message.role === "customer";
                const badge = !isCustomer ? sourceBadge(message.source) : null;

                return (
                  <div
                    key={message.id}
                    className={`flex flex-col ${isCustomer ? "items-end" : "items-start"}`}
                  >
                    {badge && (
                      <span className="mb-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {badge}
                      </span>
                    )}
                    <div
                      className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                        isCustomer
                          ? "rounded-br-md bg-primary text-primary-foreground"
                          : "rounded-bl-md bg-muted text-foreground"
                      }`}
                    >
                      {message.content}
                      {failedMessageIds.has(message.id) && (
                        <span className="mt-1 block text-[10px] font-medium text-destructive-foreground/80">
                          Not delivered - please try again
                        </span>
                      )}
                    </div>
                    <span
                      className={`mt-1 text-[10px] text-muted-foreground/70 ${
                        isCustomer ? "pr-1" : "pl-1"
                      }`}
                    >
                      {timeLabel(message.createdAt)}
                    </span>
                  </div>
                );
              })}

              {sending && (
                <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md bg-muted px-4 py-3 w-fit">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:-0.3s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:-0.15s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60" />
                </div>
              )}
            </div>

            {/* Input */}
            <div className="border-t p-3">
              <form
                className="flex items-end gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void sendMessage();
                }}
              >
                <Textarea
                  value={input}
                  onChange={(event) => setInput(event.target.value.slice(0, MAX_LENGTH))}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void sendMessage();
                    }
                  }}
                  rows={1}
                  placeholder="Type your message..."
                  className="max-h-28 min-h-[40px] flex-1 resize-none text-sm"
                  aria-label="Message"
                  disabled={sending}
                />
                <Button
                  type="submit"
                  size="icon"
                  className="h-10 w-10 shrink-0"
                  disabled={!input.trim() || sending}
                  aria-label="Send message"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </form>
              <p className="mt-2 text-center text-[10px] text-muted-foreground/70">
                Powered by SmartSupport AI - messages are stored to help our team assist you.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Human support dialog */}
      <Dialog open={handoffOpen} onOpenChange={setHandoffOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Request human support</DialogTitle>
            <DialogDescription>
              Leave your details and we will get back to you. Your chat history is shared with the
              team.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-1.5">
              <Label htmlFor="handoff-name">Name (optional)</Label>
              <Input
                id="handoff-name"
                value={handoffName}
                onChange={(event) => setHandoffName(event.target.value)}
                maxLength={80}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="handoff-email">Email (optional)</Label>
              <Input
                id="handoff-email"
                type="email"
                value={handoffEmail}
                onChange={(event) => setHandoffEmail(event.target.value)}
                maxLength={120}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="handoff-reason">How can we help? (optional)</Label>
              <Textarea
                id="handoff-reason"
                value={handoffReason}
                onChange={(event) => setHandoffReason(event.target.value)}
                maxLength={1000}
                rows={3}
                placeholder="Describe your question..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setHandoffOpen(false)}>
              Cancel
            </Button>
            <Button onClick={requestHumanSupport} disabled={handoffSubmitting}>
              {handoffSubmitting ? "Sending..." : "Request support"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
