export type LibraryCell = string | number;

export interface LibraryGradeColumn {
  index: number;
  label: string;
}

export interface LibraryTab {
  name: string;
  row_count: number;
  headers: string[];
  grade_column: LibraryGradeColumn | null;
  grade_values: string[];
  level_values?: string[];
  course_values?: string[];
}

export interface LibraryRows {
  tab: string;
  headers: string[];
  rows: LibraryCell[][];
  row_numbers: number[];
  links: (string | null)[][];
  row_count: number;
  truncated: boolean;
  has_more?: boolean;
  filtered_count?: number;
}

export interface LibraryCountResult {
  tab: string;
  total_count: number;
  filtered_count: number;
}

export interface LibraryMatch {
  tab: string;
  row: LibraryCell[];
  row_number?: number;
  links?: (string | null)[];
}

export interface LibraryCatalog {
  tabs: LibraryTab[];
  initial_rows?: LibraryRows;
}

export interface LibrarySearchFilters {
  grade?: string;
  level?: string;
  course?: string;
  has_deck?: boolean;
  exclude_tabs?: string[];
}

export interface LibrarySearchResult {
  query: string;
  offset?: number;
  matches: LibraryMatch[];
  total_matches: number;
  tab_counts?: Record<string, number>;
}

export interface LibraryAddRowPayload {
  tab: string;
  values: Record<string, string>;
  lesson_link?: string;
}

export interface LibraryUpdateRowPayload {
  tab: string;
  row_number: number;
  values: Record<string, string>;
  lesson_link?: string;
}

export interface LibraryRowWriteResult {
  row_number: number;
  row: LibraryCell[];
  links: (string | null)[];
}

export interface LibraryAddTabPayload {
  name: string;
  headers: string[];
}
