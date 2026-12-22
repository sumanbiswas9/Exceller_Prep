"use client";

import { useMemo, useState } from "react";
import { ExternalLink, Search } from "lucide-react";
import type { ProblemMetadata } from "@/lib/coding/schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const PAGE_SIZE = 20;

export function ReferenceCatalog({ items }: { items: ProblemMetadata[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [company, setCompany] = useState("all");
  const [difficulty, setDifficulty] = useState("all");
  const [onlyExecutable, setOnlyExecutable] = useState(false);
  const [page, setPage] = useState(1);

  const categories = useMemo(
    () => Array.from(new Set(items.map((i) => i.category))).sort(),
    [items]
  );
  const companies = useMemo(
    () => Array.from(new Set(items.map((i) => i.company))).sort(),
    [items]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (onlyExecutable && !item.executable) return false;
      if (category !== "all" && item.category !== category) return false;
      if (company !== "all" && item.company !== company) return false;
      if (difficulty !== "all" && item.difficulty !== difficulty) return false;
      if (q) {
        return (
          item.title.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.company.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [category, company, difficulty, items, onlyExecutable, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const resetFilters = () => {
    setQuery("");
    setCategory("all");
    setCompany("all");
    setDifficulty("all");
    setOnlyExecutable(false);
    setPage(1);
  };

  return (
    <Card>
      <CardHeader className="space-y-2 text-left">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <CardTitle className="text-base">Reference Problem Catalog</CardTitle>
            <CardDescription className="text-xs">
              Browse all {items.length} CampusMonk topics. Runnable problems have verified server-side test suites; catalog-only items link out for self-study.
            </CardDescription>
          </div>
          <Badge variant="outline" className="w-fit tabular-nums">
            {filtered.length} matching
          </Badge>
        </div>

        <div className="grid gap-2 pt-2 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search title, category, or company"
              aria-label="Search problem catalog"
              className="h-11 w-full rounded-[8px] border bg-background pl-9 pr-3 text-base sm:h-10 sm:text-xs"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="h-11 rounded-[8px] border bg-background px-3 text-base sm:h-10 sm:text-xs"
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by difficulty"
            value={difficulty}
            onChange={(e) => {
              setDifficulty(e.target.value);
              setPage(1);
            }}
            className="h-11 rounded-[8px] border bg-background px-3 text-base sm:h-10 sm:text-xs"
          >
            <option value="all">All difficulties</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>

          <select
            aria-label="Filter by company"
            value={company}
            onChange={(e) => {
              setCompany(e.target.value);
              setPage(1);
            }}
            className="h-11 rounded-[8px] border bg-background px-3 text-base sm:h-10 sm:text-xs"
          >
            <option value="all">All companies</option>
            {companies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-muted-foreground">
            <input
              type="checkbox"
              checked={onlyExecutable}
              onChange={(e) => {
                setOnlyExecutable(e.target.checked);
                setPage(1);
              }}
              className="h-4 w-4 rounded border"
            />
            Show verified runnable problems only
          </label>
          {(query || category !== "all" || company !== "all" || difficulty !== "all" || onlyExecutable) ? (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              Clear filters
            </Button>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {pageItems.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No catalog problems match your filters.
          </p>
        ) : (
          <>
            {/* Mobile stacked rows */}
            <div className="space-y-2.5 md:hidden">
              {pageItems.map((item) => (
                <div
                  key={item.id}
                  className="space-y-2 rounded-[8px] border bg-background p-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">{item.title}</p>
                      <p className="text-muted-foreground">
                        {item.category} · {item.company}
                      </p>
                    </div>
                    <Badge
                      variant={
                        item.difficulty === "Easy"
                          ? "success"
                          : item.difficulty === "Medium"
                            ? "warning"
                            : "destructive"
                      }
                    >
                      {item.difficulty}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between border-t pt-2">
                    <Badge variant={item.executable ? "default" : "outline"}>
                      {item.executable ? "Runnable" : "Catalog only"}
                    </Badge>
                    {item.leetcodeUrl ? (
                      <a
                        href={item.leetcodeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                      >
                        Practice link
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b text-[11px] uppercase tracking-wide text-muted-foreground">
                    <th className="py-2 pr-4 font-medium">Title</th>
                    <th className="py-2 pr-4 font-medium">Category</th>
                    <th className="py-2 pr-4 font-medium">Company</th>
                    <th className="py-2 pr-4 font-medium">Difficulty</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 font-medium">Link</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {pageItems.map((item) => (
                    <tr key={item.id} className="hover:bg-muted/25">
                      <td className="py-2.5 pr-4 font-medium text-foreground">
                        {item.title}
                      </td>
                      <td className="py-2.5 pr-4 text-muted-foreground">{item.category}</td>
                      <td className="py-2.5 pr-4 text-muted-foreground">{item.company}</td>
                      <td className="py-2.5 pr-4">
                        <Badge
                          variant={
                            item.difficulty === "Easy"
                              ? "success"
                              : item.difficulty === "Medium"
                                ? "warning"
                                : "destructive"
                          }
                        >
                          {item.difficulty}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge variant={item.executable ? "default" : "outline"}>
                          {item.executable ? "Runnable" : "Catalog only"}
                        </Badge>
                      </td>
                      <td className="py-2.5">
                        {item.leetcodeUrl ? (
                          <a
                            href={item.leetcodeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            External
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {totalPages > 1 ? (
          <div className="flex items-center justify-between border-t pt-3 text-xs">
            <span className="tabular-nums text-muted-foreground">
              Page {safePage} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
