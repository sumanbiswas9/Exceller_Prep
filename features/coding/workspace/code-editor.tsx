"use client";

import { useEffect, useRef } from "react";
import { EditorState, Compartment, Prec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { indentWithTab } from "@codemirror/commands";
import { indentUnit } from "@codemirror/language";
import { basicSetup } from "codemirror";
import { java } from "@codemirror/lang-java";
import { cpp } from "@codemirror/lang-cpp";
import { oneDark } from "@codemirror/theme-one-dark";
import { useTheme } from "next-themes";
import { CODING_CONFIG, type CodingLanguage } from "@/lib/coding/config";

export interface CodeEditorProps {
  value: string;
  language: CodingLanguage;
  fontSize?: number;
  readOnly?: boolean;
  onChange: (nextCode: string) => void;
  onRunShortcut?: () => void;
  onSubmitShortcut?: () => void;
  onFormatShortcut?: () => void;
  onLargePaste?: (chars: number) => void;
  insertSignal?: { text: string; seq: number } | null;
}

export function CodeEditor({
  value,
  language,
  fontSize = 14,
  readOnly = false,
  onChange,
  onRunShortcut,
  onSubmitShortcut,
  onFormatShortcut,
  onLargePaste,
  insertSignal,
}: CodeEditorProps) {
  const { resolvedTheme } = useTheme();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const langCompartment = useRef(new Compartment());
  const themeCompartment = useRef(new Compartment());
  const readOnlyCompartment = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRunShortcut);
  const onSubmitRef = useRef(onSubmitShortcut);
  const onFormatRef = useRef(onFormatShortcut);
  const onLargePasteRef = useRef(onLargePaste);
  const lastSeqRef = useRef(0);
  const internalUpdateRef = useRef(false);

  onChangeRef.current = onChange;
  onRunRef.current = onRunShortcut;
  onSubmitRef.current = onSubmitShortcut;
  onFormatRef.current = onFormatShortcut;
  onLargePasteRef.current = onLargePaste;

  const getLangExtension = (lang: CodingLanguage) =>
    lang === "java" ? java() : cpp();

  useEffect(() => {
    if (!hostRef.current) return;

    const shortcuts = Prec.highest(
      keymap.of([
        {
          key: "Mod-Enter",
          run: () => {
            onRunRef.current?.();
            return true;
          },
        },
        {
          key: "Mod-Shift-Enter",
          run: () => {
            onSubmitRef.current?.();
            return true;
          },
        },
        {
          key: "Alt-Shift-f",
          run: () => {
            onFormatRef.current?.();
            return true;
          },
        },
        indentWithTab,
      ])
    );

    const domHandlers = EditorView.domEventHandlers({
      keydown(event) {
        if (event.repeat) return false;
        // macOS Option+Shift+F emits a composed char (e.g. "Ï") in event.key, so match event.code too.
        if (
          event.altKey &&
          event.shiftKey &&
          !event.metaKey &&
          !event.ctrlKey &&
          (event.code === "KeyF" || event.key.toLowerCase() === "f")
        ) {
          event.preventDefault();
          onFormatRef.current?.();
          return true;
        }
        return false;
      },
      paste(event) {
        const text = event.clipboardData?.getData("text/plain") ?? "";
        if (text.length > CODING_CONFIG.pasteIntegrityThresholdChars) {
          onLargePasteRef.current?.(text.length);
        }
        return false;
      },
    });

    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        indentUnit.of("    "),
        EditorState.tabSize.of(4),
        shortcuts,
        domHandlers,
        langCompartment.current.of(getLangExtension(language)),
        themeCompartment.current.of(resolvedTheme === "dark" ? oneDark : []),
        readOnlyCompartment.current.of(EditorState.readOnly.of(readOnly)),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            internalUpdateRef.current = true;
            onChangeRef.current(update.state.doc.toString());
            internalUpdateRef.current = false;
          }
        }),
        EditorView.theme({
          "&": {
            height: "100%",
            fontSize: `${fontSize}px`,
            fontFamily: "var(--font-jetbrains-mono), ui-monospace, monospace",
          },
          ".cm-scroller": { overflow: "auto" },
        }),
      ],
    });

    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Mount once; incremental updates handled by reconfigure effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external document replacements (problem switch / reset / assistant insert)
  useEffect(() => {
    const view = viewRef.current;
    if (!view || internalUpdateRef.current) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  // Apply assistant insertions reactively (zero idle setInterval polling)
  useEffect(() => {
    const view = viewRef.current;
    if (!insertSignal || !view || insertSignal.seq === lastSeqRef.current) return;
    lastSeqRef.current = insertSignal.seq;
    const current = view.state.doc.toString();
    if (current === insertSignal.text) return;
    view.dispatch({
      changes: { from: 0, to: current.length, insert: insertSignal.text },
    });
  }, [insertSignal]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: langCompartment.current.reconfigure(getLangExtension(language)),
    });
  }, [language]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: themeCompartment.current.reconfigure(
        resolvedTheme === "dark" ? oneDark : []
      ),
    });
  }, [resolvedTheme]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: readOnlyCompartment.current.reconfigure(
        EditorState.readOnly.of(readOnly)
      ),
    });
  }, [readOnly]);

  return (
    <div
      ref={hostRef}
      style={{ fontSize: `${fontSize}px` }}
      className="h-full min-h-[180px] w-full flex-1 overflow-hidden rounded-[6px] border bg-background md:min-h-0"
    />
  );
}
