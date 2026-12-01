"use client";

/**
 * SmartSupport AI - admin Knowledge Base manager.
 * Free-form articles that become part of the AI's business context.
 */

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, PencilLine, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api-client";
import type { ArticleDTO } from "@/lib/dto";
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

interface ArticleForm {
  title: string;
  content: string;
  category: string;
}

const EMPTY: ArticleForm = { title: "", content: "", category: "" };

export function KnowledgeView() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<ArticleDTO | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<ArticleForm>(EMPTY);
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-knowledge"],
    queryFn: () => api<{ articles: ArticleDTO[] }>("/api/admin/knowledge"),
  });

  const saveMutation = useMutation({
    mutationFn: (variables: { id?: string; form: ArticleForm }) =>
      api(variables.id ? `/api/admin/knowledge/${variables.id}` : "/api/admin/knowledge", {
        method: variables.id ? "PUT" : "POST",
        body: JSON.stringify({
          title: variables.form.title,
          content: variables.form.content,
          category: variables.form.category || undefined,
        }),
      }),
    onSuccess: () => {
      toast({ title: editing ? "Article updated" : "Article created" });
      setDialogOpen(false);
      setEditing(null);
      void queryClient.invalidateQueries({ queryKey: ["admin-knowledge"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api(`/api/admin/knowledge/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast({ title: "Article deleted" });
      void queryClient.invalidateQueries({ queryKey: ["admin-knowledge"] });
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

  function openEdit(article: ArticleDTO) {
    setEditing(article);
    setForm({ title: article.title, content: article.content, category: article.category ?? "" });
    setError(null);
    setDialogOpen(true);
  }

  function submit() {
    if (form.title.trim().length < 3 || form.content.trim().length < 1) {
      setError("Enter a title (3+ characters) and the article content.");
      return;
    }
    setError(null);
    saveMutation.mutate({ id: editing?.id, form });
  }

  const articles = data?.articles ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {articles.length} saved {articles.length === 1 ? "article" : "articles"}
        </p>
        <Button onClick={openCreate} size="sm">
          <Plus className="h-4 w-4" /> Add article
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-28 w-full" />
          ))}
        </div>
      ) : isError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <p className="text-sm text-muted-foreground">Could not load knowledge articles.</p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : articles.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <BookOpen className="h-10 w-10 text-muted-foreground/40" />
            <p className="max-w-sm text-sm text-muted-foreground">
              No knowledge articles yet. Articles you add here are sent to the AI as context so it
              can answer accurately about your business.
            </p>
            <Button variant="outline" size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add the first article
            </Button>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {articles.map((article) => (
            <li key={article.id}>
              <Card className="h-full shadow-sm">
                <CardContent className="flex h-full flex-col p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      {article.category && (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          {article.category}
                        </span>
                      )}
                      <p className="mt-1.5 font-medium leading-snug">{article.title}</p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label="Edit article"
                        onClick={() => openEdit(article)}
                      >
                        <PencilLine className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive"
                        aria-label="Delete article"
                        onClick={() => deleteMutation.mutate(article.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-sm text-muted-foreground">
                    {article.content}
                  </p>
                  <p className="mt-auto pt-3 text-[11px] text-muted-foreground/70">
                    updated {formatDateTime(article.updatedAt)}
                  </p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {/* Editor dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit article" : "New knowledge article"}</DialogTitle>
            <DialogDescription>
              Everything here is sent to the AI as business context. Keep facts precise - the AI is
              instructed to never answer beyond this knowledge.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-1.5">
              <Label htmlFor="article-title">Title</Label>
              <Input
                id="article-title"
                value={form.title}
                onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
                placeholder="e.g. Shipping details"
                maxLength={200}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="article-category">Category (optional)</Label>
              <Input
                id="article-category"
                value={form.category}
                onChange={(event) => setForm((prev) => ({ ...prev, category: event.target.value }))}
                placeholder="Shipping, Returns, Products, ..."
                maxLength={60}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="article-content">Content</Label>
              <Textarea
                id="article-content"
                value={form.content}
                onChange={(event) => setForm((prev) => ({ ...prev, content: event.target.value }))}
                placeholder="Facts, rules and details the AI may use..."
                rows={8}
                maxLength={20000}
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Saving..." : editing ? "Save changes" : "Create article"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
