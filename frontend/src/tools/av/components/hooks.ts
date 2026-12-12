/**
 * React hooks for the AV workspaces: a live view of the shared job queue
 * and object-URL previews for local blobs.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { subscribeJobs, getJobs } from "../../../lib/jobs";
import type { ProcessingJob } from "../../../types";

/** Live view of the shared job queue. */
export function useAvJobs(): ProcessingJob[] {
  return useSyncExternalStore(subscribeJobs, getJobs);
}

/** Object URL for a local blob preview; revoked on change/unmount. */
export function useObjectUrl(data: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!data) {
      setUrl(null);
      return;
    }
    const u = URL.createObjectURL(data);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [data]);
  return url;
}
