export type LibraryCell = string | number;

export interface LibraryTab {
  name: string;
  row_count: number;
  headers: string[];
}

export interface LibraryRows {
  tab: string;
  headers: string[];
  rows: LibraryCell[][];
  row_count: number;
  truncated: boolean;
}

export interface LibraryMatch {
  tab: string;
  row: LibraryCell[];
}

export interface LibraryCatalog {
  tabs: LibraryTab[];
}

export interface LibrarySearchResult {
  query: string;
  offset?: number;
  matches: LibraryMatch[];
  total_matches: number;
}
