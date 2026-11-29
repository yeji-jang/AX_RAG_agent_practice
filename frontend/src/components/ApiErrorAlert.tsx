"use client";

import { AlertCircle, X } from "lucide-react";
import { ApiClientError } from "@/lib/api";

interface ApiErrorAlertProps {
  error: unknown;
  onDismiss?: () => void;
}

export function ApiErrorAlert({ error, onDismiss }: ApiErrorAlertProps) {
  if (!error) return null;

  const isApiErr = error instanceof ApiClientError;
  const title = isApiErr ? `${error.code}${error.status ? ` (HTTP ${error.status})` : ""}` : "요청 오류";
  const message = error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다.";
  const fieldErrors =
    isApiErr && error.errors && typeof error.errors === "object"
      ? (error.errors as Record<string, string[]>)
      : null;

  return (
    <div className="rounded-xl border border-red-200 bg-red-50/90 p-4 text-sm text-red-900 shadow-xs">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-md bg-red-100 px-2 py-0.5 font-mono text-xs font-semibold text-red-700">
              {title}
            </span>
          </div>
          <p className="font-medium text-red-800">{message}</p>
          {fieldErrors && Object.keys(fieldErrors).length > 0 && (
            <ul className="mt-2 space-y-1 rounded-lg bg-white/70 p-2.5 font-mono text-xs text-red-700">
              {Object.entries(fieldErrors).map(([field, msgs]) => (
                <li key={field}>
                  <span className="font-semibold">{field}</span>:{" "}
                  {Array.isArray(msgs) ? msgs.join(", ") : String(msgs)}
                </li>
              ))}
            </ul>
          )}
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-lg p-1 text-red-500 transition hover:bg-red-100 hover:text-red-700"
            aria-label="오류 닫기"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
