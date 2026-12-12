/**
 * React hook for the image tools: tracked file picks with object-URL
 * lifecycle management.
 */
import { useCallback, useEffect, useRef, useState } from "react";

export interface PickedFile {
  id: string;
  file: File;
  /** Object URL for preview — revoked when the file is removed or on unmount. */
  url: string;
}

/** Track picked files with preview URLs; all URLs are revoked on cleanup. */
export function usePickedFiles() {
  const [picked, setPicked] = useState<PickedFile[]>([]);
  const urlsRef = useRef<Set<string>>(new Set());

  const add = useCallback((files: File[]) => {
    const added: PickedFile[] = files.map((file) => ({
      id: crypto.randomUUID(),
      file,
      url: URL.createObjectURL(file),
    }));
    added.forEach((p) => urlsRef.current.add(p.url));
    setPicked((prev) => [...prev, ...added]);
    return added;
  }, []);

  const remove = useCallback((id: string) => {
    setPicked((prev) => {
      const gone = prev.find((p) => p.id === id);
      if (gone) {
        URL.revokeObjectURL(gone.url);
        urlsRef.current.delete(gone.url);
      }
      return prev.filter((p) => p.id !== id);
    });
  }, []);

  const clear = useCallback(() => {
    setPicked((prev) => {
      prev.forEach((p) => {
        URL.revokeObjectURL(p.url);
        urlsRef.current.delete(p.url);
      });
      return [];
    });
  }, []);

  useEffect(
    () => () => {
      urlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      urlsRef.current.clear();
    },
    [],
  );

  return { picked, add, remove, clear };
}
