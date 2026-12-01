"use client";

/**
 * SmartSupport AI - admin FAQ manager.
 * These FAQs power the chatbot's instant (deterministic) answers and
 * are included in the AI knowledge context.
 */

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { HelpCircle, PencilLine, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api-client";
import type { FAQDTO } from "@/lib/dto";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "../shared/format";

interface FaqForm {
  question: string;
  answer: string;
  category: string;
}

const EMPTY: FaqForm = { question: "", answer: "", category: "" };

export function FaqView() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<FAQDTO | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<FaqForm>(EMPTY);
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-faqs"],
    queryFn: () => api<{ faqs: FAQDTO[] }>("/api/admin/faqs"),
  });

  const saveMutation = useMutation({
    mutationFn: (variables: { id?: string; form: FaqForm }) =>
      api(variables.id ? `/api/admin/faqs/${variables.id}` : "/api/admin/faqs", {
        method: variables.id ? "PUT" : "POST",
        body: JSON.stringify({
          question: variables.form.question,
          answer: variables.form.answer,
          category: variables.form.category || undefined,
        }),
      }),
    onSuccess: () => {
      toast({ title: editing ? "FAQ updated" : "FAQ created" });
      setDialogOpen(false);
      setEditing(null);
      void queryClient.invalidateQueries({ queryKey: ["admin-faqs"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
    },
    onError: (mutationError: Error) => {
      setError(mutationError.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api(`/api/admin/faqs/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast({ title: "FAQ deleted" });
      void queryClient.invalidateQueries({ queryKey: ["admin-faqs"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
    },
    onError: (mutationError: Error) => {
      toast({ variant: "destructive", title: "Delete failed", description: mutationError.message });
    },
  });

  function openCreate() {
    setEditing(null);
    setForm(EMPTY);
    setError(null);
    setDialogOpen(true);
  }

  function openEdit(faq: FAQDTO) {
    setEditing(faq);
    setForm({ question: faq.question, answer: faq.answer, category: faq.category ?? "" });
    setError(null);
    setDialogOpen(true);
  }

  function submit() {
    if (form.question.trim().length < 3 || form.answer.trim().length < 1) {
      setError("Enter a question (3+ characters) and an answer.");
      return;
    }
    setError(null);
    saveMutation.mutate({ id: editing?.id, form });
  }

  const faqs = data?.faqs ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {faqs.length} saved {faqs.length === 1 ? "entry" : "entries"}
        </p>
        <Button onClick={openCreate} size="sm">
          <Plus className="h-4 w-4" /> Add FAQ
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full" />
          ))}
        </div>
      ) : isError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <p className="text-sm text-muted-foreground">Could not load FAQs.</p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : faqs.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <HelpCircle className="h-10 w-10 text-muted-foreground/40" />
            <p className="max-w-sm text-sm text-muted-foreground">
              No FAQs yet. Add common questions so the chatbot can answer them instantly - even
              before an AI provider is connected.
            </p>
            <Button variant="outline" size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add the first FAQ
            </Button>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-3">
          {faqs.map((faq) => (
            <li key={faq.id}>
              <Card className="shadow-sm">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {faq.category && (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                            {faq.category}
                          </span>
                        )}
                        <span className="text-[11px] text-muted-foreground/70">
                          updated {formatDateTime(faq.updatedAt)}
                        </span>
                      </div>
                      <p className="mt-1.5 font-medium leading-snug">{faq.question}</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                        {faq.answer}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label="Edit FAQ"
                        onClick={() => openEdit(faq)}
                      >
                        <PencilLine className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive"
                        aria-label="Delete FAQ"
                        onClick={() => deleteMutation.mutate(faq.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {/* Editor dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit FAQ" : "New FAQ"}</DialogTitle>
            <DialogDescription>
              This answer will be matched deterministically in the chat and included in the AI
              knowledge context.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-1.5">
              <Label htmlFor="faq-question">Question</Label>
              <Input
                id="faq-question"
                value={form.question}
                onChange={(event) => setForm((prev) => ({ ...prev, question: event.target.value }))}
                placeholder="e.g. How long does shipping take?"
                maxLength={300}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="faq-answer">Answer</Label>
              <Textarea
                id="faq-answer"
                value={form.answer}
                onChange={(event) => setForm((prev) => ({ ...prev, answer: event.target.value }))}
                placeholder="The exact answer customers will see."
                rows={4}
                maxLength={4000}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="faq-category">Category (optional)</Label>
              <Input
                id="faq-category"
                value={form.category}
                onChange={(event) => setForm((prev) => ({ ...prev, category: event.target.value }))}
                placeholder="Shipping, Returns, ..."
                maxLength={60}
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Saving..." : editing ? "Save changes" : "Create FAQ"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
