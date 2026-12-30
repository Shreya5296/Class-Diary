import { useCallback } from 'react';
import { addLibraryRow, addLibraryTab, updateLibraryRow } from './libraryApi';
import { applyFilters, EMPTY_LIBRARY_FILTERS, LibraryFilters } from './libraryFilters';
import { LibraryRows } from './libraryTypes';

interface UseLibraryMutationsArgs {
  token: string | null;
  activeTab: string;
  activeRows: LibraryRows | null;
  filters: LibraryFilters;
  setFilters: React.Dispatch<React.SetStateAction<LibraryFilters>>;
  setActiveTab: React.Dispatch<React.SetStateAction<string>>;
  setPage: React.Dispatch<React.SetStateAction<number>>;
  invalidateAndReload: (tabToClear?: string) => void;
}

export function useLibraryMutations({
  token,
  activeTab,
  activeRows,
  filters,
  setFilters,
  setActiveTab,
  setPage,
  invalidateAndReload,
}: UseLibraryMutationsArgs) {
  const handleWriteError = useCallback((err: unknown) => {
    const msg = (err as Error)?.message || '';
    if ((err as Error)?.name === 'AbortError' || /timeout|timed out/i.test(msg)) {
      invalidateAndReload(activeTab);
    }
    throw err;
  }, [activeTab, invalidateAndReload]);

  const saveNewRow = useCallback(async (values: Record<string, string>, lessonLink?: string) => {
    try {
      const res = await addLibraryRow({ tab: activeTab, values, lesson_link: lessonLink }, token);
      if (activeRows && applyFilters([res.row], [res.links], activeRows.headers, filters).length === 0) {
        setFilters((prev) => ({ ...prev, grade: '', course: '' }));
      }
      invalidateAndReload(activeTab);
    } catch (err) {
      handleWriteError(err);
    }
  }, [activeTab, token, activeRows, filters, setFilters, invalidateAndReload, handleWriteError]);

  const saveUpdatedRow = useCallback(async (
    rowNumber: number,
    values: Record<string, string>,
    lessonLink?: string,
    targetTab?: string
  ) => {
    const tab = targetTab || activeTab;
    try {
      await updateLibraryRow({ tab, row_number: rowNumber, values, lesson_link: lessonLink }, token);
      invalidateAndReload(tab);
    } catch (err) {
      handleWriteError(err);
    }
  }, [activeTab, token, invalidateAndReload, handleWriteError]);

  const saveNewTab = useCallback(async (name: string, headers: string[]) => {
    const created = await addLibraryTab({ name, headers }, token);
    setActiveTab(created.name);
    setFilters(EMPTY_LIBRARY_FILTERS);
    setPage(1);
    invalidateAndReload();
  }, [token, setActiveTab, setFilters, setPage, invalidateAndReload]);

  return { saveNewRow, saveUpdatedRow, saveNewTab };
}
