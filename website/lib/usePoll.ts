"use client";

import { useEffect, useRef, useState } from "react";

/** what usePoll hands back. */
export type Poll<T> = {
  /** the latest answer, null until the first one arrives. */
  data: T | null;
  /** what last went wrong, null when the last fetch worked. */
  error: string | null;
  /** replaces the data locally, like adding a message you just sent before the next poll. */
  setData: (update: (current: T | null) => T | null) => void;
};

/** extra knobs for usePoll. */
export type PollOptions = {
  /** restarts the schedule (and fetches right away) when it changes, like a different camera id. */
  restartKey?: unknown;
  /** asked before each answer is used. true throws that answer away, like while local edits are still in flight. */
  ignoreResult?: () => boolean;
};

/**
 * fetches something now and then every so often while the tab's visible. a failed fetch
 * keeps the last good data and reports why; the next tick tries again.
 *
 * @param {() => Promise<T>} fetcher - gets the data. throws with a readable message on failure.
 * @param {number} intervalMs - time between fetches.
 * @param {PollOptions} [options] - restart key and answer filter.
 * @returns {Poll<T>} the data, the last error, and a way to patch the data locally.
 */
export function usePoll<T>(fetcher: () => Promise<T>, intervalMs: number, options: PollOptions = {}): Poll<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  // the interval shouldn't restart just because the caller passed a new arrow function
  const fetcherRef = useRef(fetcher);
  const ignoreResultRef = useRef(options.ignoreResult);
  useEffect(() => {
    fetcherRef.current = fetcher;
    ignoreResultRef.current = options.ignoreResult;
  }, [fetcher, options.ignoreResult]);

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const latest = await fetcherRef.current();
        if (cancelled) return;
        if (!ignoreResultRef.current?.()) setData(latest);
        setError(null);
      } catch (err) {
        if (!cancelled) setError(`${(err as Error).message}. it'll keep trying.`);
      }
    };
    tick();
    const timer = setInterval(() => {
      if (!document.hidden) tick();
    }, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [intervalMs, options.restartKey]);

  return { data, error, setData };
}

/**
 * runs a task on an interval while the tab's visible, for callers that keep their own
 * data (like a reload function) instead of wanting usePoll to hold it.
 *
 * @param {() => void} task - what to run.
 * @param {number} intervalMs - how often.
 * @param {unknown} key - restarts the schedule when it changes.
 * @param {boolean} [immediate] - whether to also run it right away (and on each restart). default true.
 */
export function usePollTask(task: () => void, intervalMs: number, key: unknown, immediate = true): void {
  const taskRef = useRef(task);
  useEffect(() => {
    taskRef.current = task;
  }, [task]);

  useEffect(() => {
    if (immediate) taskRef.current();
    const timer = setInterval(() => {
      if (!document.hidden) taskRef.current();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs, key, immediate]);
}
