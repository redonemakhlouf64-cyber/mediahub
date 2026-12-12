/**
 * React binding for the shared processing-job queue via useSyncExternalStore:
 * re-renders whenever the store emits, with a stable snapshot reference
 * (the store replaces its array immutably, so getSnapshot is referentially
 * stable between changes).
 */
import { useSyncExternalStore } from "react";
import { subscribeJobs, getJobs } from "./jobs";
import type { ProcessingJob } from "../types";

export function useJobs(): ProcessingJob[] {
  return useSyncExternalStore(subscribeJobs, getJobs);
}
