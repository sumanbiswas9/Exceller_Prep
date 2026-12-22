"use client";

import { useState } from "react";
import { MODULES, SECTIONS, type SectionId } from "@/lib/constants";
import { useProgressStore } from "@/store/progress-store";
import {
  SolutionsDrawer,
  type SolutionReviewItem,
} from "@/components/assessment/solutions-drawer";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { PageHeader } from "@/components/ui/page-header";
import { EnglishSectionCard } from "@/features/english/section-card";

const ENGLISH_SECTIONS = MODULES.find((m) => m.id === "english")?.sections ?? [];

export default function EnglishHubPage() {
  const sections = useProgressStore((s) => s.sections);
  const [selectedSolutionId, setSelectedSolutionId] = useState<SectionId | null>(
    null
  );

  const selectedData = selectedSolutionId
    ? sections[selectedSolutionId]?.lastReviewData
    : null;
  const isMcqReviewList = Array.isArray(selectedData);

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Module A"
        title="English Communication"
        description="Six sections covering workplace judgment, reading, listening, speaking, writing, and grammar."
      />

      <div className="overflow-hidden rounded-[8px] border bg-card">
        <div className="hidden border-b bg-muted/40 px-4 py-2.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground md:grid md:grid-cols-[minmax(0,1fr)_120px_96px_260px] md:gap-4">
          <span>Section</span>
          <span>Status</span>
          <span>Best score</span>
          <span>Actions</span>
        </div>
        {ENGLISH_SECTIONS.map((id) => (
          <EnglishSectionCard
            key={id}
            sectionId={id}
            onViewSolutions={(secId) => setSelectedSolutionId(secId)}
          />
        ))}
      </div>

      <BottomSheet
        open={Boolean(selectedSolutionId)}
        title={
          selectedSolutionId
            ? `${SECTIONS[selectedSolutionId].title} — Solutions`
            : "Solutions"
        }
        subtitle="Latest completed attempt"
        onClose={() => setSelectedSolutionId(null)}
      >
        {isMcqReviewList ? (
          <SolutionsDrawer items={selectedData as SolutionReviewItem[]} />
        ) : selectedData && typeof selectedData === "object" ? (
          <pre className="overflow-x-auto whitespace-pre-wrap rounded-[8px] border bg-muted/30 p-3 text-xs leading-relaxed">
            {JSON.stringify(selectedData, null, 2)}
          </pre>
        ) : (
          <p className="text-sm text-muted-foreground">
            No saved answers yet for this section.
          </p>
        )}
      </BottomSheet>
    </div>
  );
}
