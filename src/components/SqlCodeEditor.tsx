'use client';

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import { Compartment, EditorState, Prec } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  placeholder as cmPlaceholder,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import {
  syntaxHighlighting,
  HighlightStyle,
  bracketMatching,
} from '@codemirror/language';
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from '@codemirror/autocomplete';
import { sql, MySQL } from '@codemirror/lang-sql';
import { tags } from '@lezer/highlight';

export interface SqlCodeEditorHandle {
  insertSnippetAtCursor: (snippet: string) => void;
  focus: () => void;
}

interface SqlCodeEditorProps {
  value: string;
  onChange: (val: string) => void;
  onRun: () => void;
  onSubmitGrade?: () => void;
  autocompleteEnabled: boolean;
  schemaCompletion: Record<string, string[]>;
  theme: 'light' | 'dark';
  placeholder?: string;
  readOnly?: boolean;
}

function buildEditorTheme(isDark: boolean) {
  const editorTheme = EditorView.theme(
    {
      '&': {
        color: isDark ? '#ededed' : '#171717',
        backgroundColor: 'transparent',
      },
      '.cm-content': {
        caretColor: isDark ? '#f59e0b' : '#b45309',
        padding: '12px 0',
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: isDark ? '#f59e0b' : '#b45309',
        borderLeftWidth: '2px',
      },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: isDark ? 'rgba(245, 158, 11, 0.18)' : 'rgba(180, 83, 9, 0.14)',
      },
      '.cm-gutters': {
        backgroundColor: isDark ? '#0f0f10' : '#f2f2f3',
        color: isDark ? '#85858b' : '#737373',
        borderRight: isDark ? '1px solid #252528' : '1px solid #e4e4e7',
        minWidth: '44px',
      },
      '.cm-activeLineGutter': {
        backgroundColor: 'transparent',
        color: isDark ? '#ededed' : '#171717',
        fontWeight: '500',
      },
      '.cm-activeLine': {
        backgroundColor: isDark ? 'rgba(255, 255, 255, 0.025)' : 'rgba(23, 23, 23, 0.025)',
      },
      '.cm-matchingBracket': {
        backgroundColor: isDark ? 'rgba(245, 158, 11, 0.2)' : 'rgba(180, 83, 9, 0.15)',
        outline: 'none',
      },
      '.cm-tooltip': {
        backgroundColor: isDark ? '#19191b' : '#ffffff',
        border: isDark ? '1px solid #343438' : '1px solid #d1d1d6',
        borderRadius: '8px',
        boxShadow: isDark
          ? '0 8px 24px rgba(0, 0, 0, 0.4)'
          : '0 8px 24px rgba(0, 0, 0, 0.06)',
        overflow: 'hidden',
      },
      '.cm-tooltip-autocomplete > ul > li': {
        padding: '4px 12px',
        fontSize: '12px',
      },
      '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
        backgroundColor: isDark ? '#232325' : '#f4f4f5',
        color: isDark ? '#fbbf24' : '#92400e',
      },
      '.cm-placeholder': {
        color: isDark ? '#85858b' : '#737373',
        fontStyle: 'normal',
      },
    },
    { dark: isDark }
  );

  const highlight = HighlightStyle.define([
    {
      tag: [tags.keyword, tags.operatorKeyword, tags.modifier],
      color: isDark ? '#fbbf24' : '#b45309',
      fontWeight: '500',
    },
    {
      tag: [tags.typeName, tags.standard(tags.name), tags.function(tags.variableName)],
      color: isDark ? '#d4d4d8' : '#3f3f46',
      fontWeight: '500',
    },
    {
      tag: [tags.string, tags.special(tags.string)],
      color: isDark ? '#4cc38a' : '#15803d',
    },
    {
      tag: [tags.number, tags.bool, tags.null],
      color: isDark ? '#ededed' : '#171717',
    },
    {
      tag: [tags.comment, tags.lineComment, tags.blockComment],
      color: isDark ? '#85858b' : '#737373',
      fontStyle: 'normal',
    },
    {
      tag: [tags.operator, tags.punctuation],
      color: isDark ? '#a1a1a6' : '#525252',
    },
  ]);

  return [editorTheme, syntaxHighlighting(highlight)];
}

export const SqlCodeEditor = forwardRef<SqlCodeEditorHandle, SqlCodeEditorProps>(
  function SqlCodeEditor(
    {
      value,
      onChange,
      onRun,
      onSubmitGrade,
      autocompleteEnabled,
      schemaCompletion,
      theme,
      placeholder = '-- Tulis query MySQL di sini',
      readOnly = false,
    },
    ref
  ) {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const viewRef = useRef<EditorView | null>(null);
    const onRunRef = useRef(onRun);
    const onSubmitRef = useRef(onSubmitGrade);
    const onChangeRef = useRef(onChange);

    const sqlCompRef = useRef(new Compartment());
    const autoCompRef = useRef(new Compartment());
    const themeCompRef = useRef(new Compartment());
    const readOnlyCompRef = useRef(new Compartment());

    onRunRef.current = onRun;
    onSubmitRef.current = onSubmitGrade;
    onChangeRef.current = onChange;

    useImperativeHandle(ref, () => ({
      insertSnippetAtCursor(snippet: string) {
        const view = viewRef.current;
        if (!view) return;
        const { from, to } = view.state.selection.main;
        view.dispatch({
          changes: { from, to, insert: snippet },
          selection: { anchor: from + snippet.length },
        });
        view.focus();
      },
      focus() {
        viewRef.current?.focus();
      },
    }));

    useEffect(() => {
      if (!hostRef.current) return;

      const shortcutKeymap = Prec.highest(
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              onRunRef.current();
              return true;
            },
          },
          {
            key: 'Mod-Shift-Enter',
            run: () => {
              if (onSubmitRef.current) {
                onSubmitRef.current();
              } else {
                onRunRef.current();
              }
              return true;
            },
          },
        ])
      );

      const state = EditorState.create({
        doc: value,
        extensions: [
          shortcutKeymap,
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          history(),
          bracketMatching(),
          closeBrackets(),
          EditorView.lineWrapping,
          cmPlaceholder(placeholder),
          sqlCompRef.current.of(
            sql({
              dialect: MySQL,
              schema: schemaCompletion,
              upperCaseKeywords: true,
            })
          ),
          autoCompRef.current.of(
            autocompleteEnabled ? autocompletion({ activateOnTyping: true }) : []
          ),
          themeCompRef.current.of(buildEditorTheme(theme === 'dark')),
          readOnlyCompRef.current.of(EditorState.readOnly.of(readOnly)),
          keymap.of([
            ...closeBracketsKeymap,
            ...completionKeymap,
            ...defaultKeymap,
            ...historyKeymap,
            indentWithTab,
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              onChangeRef.current(update.state.doc.toString());
            }
          }),
        ],
      });

      const view = new EditorView({
        state,
        parent: hostRef.current,
      });

      viewRef.current = view;
      return () => {
        view.destroy();
        viewRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const currentDoc = view.state.doc.toString();
      if (currentDoc !== value) {
        view.dispatch({
          changes: { from: 0, to: currentDoc.length, insert: value },
        });
      }
    }, [value]);

    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({
        effects: sqlCompRef.current.reconfigure(
          sql({
            dialect: MySQL,
            schema: schemaCompletion,
            upperCaseKeywords: true,
          })
        ),
      });
    }, [schemaCompletion]);

    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({
        effects: autoCompRef.current.reconfigure(
          autocompleteEnabled ? autocompletion({ activateOnTyping: true }) : []
        ),
      });
    }, [autocompleteEnabled]);

    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({
        effects: themeCompRef.current.reconfigure(buildEditorTheme(theme === 'dark')),
      });
    }, [theme]);

    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({
        effects: readOnlyCompRef.current.reconfigure(EditorState.readOnly.of(readOnly)),
      });
    }, [readOnly]);

    return <div ref={hostRef} className="h-full w-full overflow-hidden" />;
  }
);
