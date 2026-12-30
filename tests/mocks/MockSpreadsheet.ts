/**
 * MockSpreadsheet: In-memory simulation of Google Apps Script SpreadsheetApp.
 */

export class MockRichTextValue {
  private text: string;
  private linkUrl: string | null;

  constructor(text: string = '', linkUrl: string | null = null) {
    this.text = text;
    this.linkUrl = linkUrl;
  }

  getText(): string {
    return this.text;
  }

  getLinkUrl(): string | null {
    return this.linkUrl;
  }
}

export class MockSheet {
  name: string;
  rows: any[][];
  richText: Record<string, MockRichTextValue>;
  spreadsheet?: MockSpreadsheet;

  constructor(name: string, initialRows: any[][] = [], spreadsheet?: MockSpreadsheet) {
    this.name = name;
    this.rows = initialRows.map((r) => [...r]);
    this.richText = {};
    this.spreadsheet = spreadsheet;
  }

  getName(): string {
    return this.name;
  }

  setName(newName: string): void {
    const oldName = this.name;
    this.name = newName;
    if (this.spreadsheet) {
      this.spreadsheet.sheets.delete(oldName);
      this.spreadsheet.sheets.set(newName, this);
    }
  }

  clear(): void {
    delete (this as any)._cachedRows;
    this.rows = [];
    this.richText = {};
  }

  copyTo(ss: MockSpreadsheet): MockSheet {
    const copyName = 'Copy of ' + this.name;
    const copied = ss.insertSheet(copyName);
    copied.rows = this.rows.map((r) => [...r]);
    return copied;
  }

  getHeaders(): string[] {
    return this.rows.length > 0 ? [...this.rows[0]] : [];
  }

  getLastRowNum(): number {
    return this.rows.length;
  }

  getLastRow(): number {
    return this.rows.length;
  }

  getLastColumn(): number {
    return this.rows.length > 0 ? this.rows[0].length : 0;
  }

  getDataRange() {
    return {
      getValues: () => this.rows.map((r) => [...r]),
    };
  }

  getRange(row: number, col: number, numRows: number = 1, numCols: number = 1) {
    return {
      getValues: () => {
        const result: any[][] = [];
        for (let r = 0; r < numRows; r++) {
          const rowIdx = row - 1 + r;
          const rowData = this.rows[rowIdx] || [];
          const rowSlice: any[] = [];
          for (let c = 0; c < numCols; c++) {
            const colIdx = col - 1 + c;
            rowSlice.push(rowData[colIdx] !== undefined ? rowData[colIdx] : '');
          }
          result.push(rowSlice);
        }
        return result;
      },
      setValue: (val: any) => {
        delete (this as any)._cachedRows;
        const rowIdx = row - 1;
        const colIdx = col - 1;
        while (this.rows.length <= rowIdx) {
          this.rows.push([]);
        }
        this.rows[rowIdx][colIdx] = val;
        delete this.richText[`${rowIdx}:${colIdx}`];
      },
      setValues: (values: any[][]) => {
        delete (this as any)._cachedRows;
        for (let r = 0; r < numRows; r++) {
          const rowIdx = row - 1 + r;
          while (this.rows.length <= rowIdx) {
            this.rows.push([]);
          }
          for (let c = 0; c < numCols; c++) {
            const colIdx = col - 1 + c;
            this.rows[rowIdx][colIdx] = values[r][c];
            delete this.richText[`${rowIdx}:${colIdx}`];
          }
        }
      },
      getRichTextValues: () => {
        const result: MockRichTextValue[][] = [];
        for (let r = 0; r < numRows; r++) {
          const rowIdx = row - 1 + r;
          const rowData = this.rows[rowIdx] || [];
          const rowSlice: MockRichTextValue[] = [];
          for (let c = 0; c < numCols; c++) {
            const colIdx = col - 1 + c;
            const existing = this.richText[`${rowIdx}:${colIdx}`];
            if (existing) {
              rowSlice.push(existing);
            } else {
              const rawVal = rowData[colIdx] !== undefined ? String(rowData[colIdx]) : '';
              rowSlice.push(new MockRichTextValue(rawVal, null));
            }
          }
          result.push(rowSlice);
        }
        return result;
      },
      setRichTextValues: (values: MockRichTextValue[][]) => {
        delete (this as any)._cachedRows;
        for (let r = 0; r < numRows; r++) {
          const rowIdx = row - 1 + r;
          while (this.rows.length <= rowIdx) {
            this.rows.push([]);
          }
          for (let c = 0; c < numCols; c++) {
            const colIdx = col - 1 + c;
            const rt = values[r][c];
            this.richText[`${rowIdx}:${colIdx}`] = rt;
            this.rows[rowIdx][colIdx] = rt && typeof rt.getText === 'function' ? rt.getText() : '';
          }
        }
      },
      setFontWeight: () => {},
      setNumberFormat: () => {},
      setNumberFormats: () => {},
      setBackground: (color: string) => {
        if (!(this as any).backgrounds) (this as any).backgrounds = {};
        for (let r = 0; r < numRows; r++) {
          for (let c = 0; c < numCols; c++) {
            (this as any).backgrounds[`${row + r}:${col + c}`] = color;
          }
        }
      },
      setBackgrounds: (colors: string[][]) => {
        if (!(this as any).backgrounds) (this as any).backgrounds = {};
        for (let r = 0; r < numRows; r++) {
          for (let c = 0; c < numCols; c++) {
            (this as any).backgrounds[`${row + r}:${col + c}`] = colors[r][c];
          }
        }
      },
      getBackgrounds: () => {
        const result: string[][] = [];
        const bgMap = (this as any).backgrounds || {};
        for (let r = 0; r < numRows; r++) {
          const rowSlice: string[] = [];
          for (let c = 0; c < numCols; c++) {
            rowSlice.push(bgMap[`${row + r}:${col + c}`] || '#ffffff');
          }
          result.push(rowSlice);
        }
        return result;
      },
    };
  }

  appendRow(row: any[]): void {
    delete (this as any)._cachedRows;
    this.rows.push([...row]);
  }

  insertRowBefore(rowPosition: number): void {
    delete (this as any)._cachedRows;
    const idx = Math.max(0, Math.min(this.rows.length, rowPosition - 1));
    this.rows.splice(idx, 0, []);
    const bgMap = (this as any).backgrounds as Record<string, string> | undefined;
    if (bgMap) {
      const shifted: Record<string, string> = {};
      for (const [key, val] of Object.entries(bgMap)) {
        const [rStr, cStr] = key.split(':');
        const rNum = Number(rStr);
        shifted[rNum >= rowPosition ? `${rNum + 1}:${cStr}` : key] = val;
      }
      (this as any).backgrounds = shifted;
    }
  }

  getData(): any[][] {
    return this.rows.map((r) => [...r]);
  }

  setRow(index: number, row: any[]): void {
    delete (this as any)._cachedRows;
    if (index >= 0 && index < this.rows.length) {
      this.rows[index] = [...row];
    }
  }

  deleteRow(rowPosition: number): void {
    delete (this as any)._cachedRows;
    // In Google Apps Script, rowPosition is 1-based: row 1 is header (index 0).
    // Safety guard: rowPosition must be > 1 to avoid deleting the header.
    if (rowPosition > 1 && rowPosition <= this.rows.length) {
      this.rows.splice(rowPosition - 1, 1);
    }
  }

  deleteRows(rowPosition: number, howMany: number): void {
    delete (this as any)._cachedRows;
    if (rowPosition > 1 && howMany > 0 && rowPosition <= this.rows.length) {
      this.rows.splice(rowPosition - 1, howMany);
    }
  }

  getMaxColumns(): number {
    let max = 0;
    for (const r of this.rows) {
      if (r.length > max) max = r.length;
    }
    return max;
  }

  deleteColumns(startCol: number, numCols: number): void {
    const startIdx = startCol - 1;
    for (const r of this.rows) {
      if (r.length > startIdx) {
        r.splice(startIdx, numCols);
      }
    }
  }

  insertColumnsAfter(afterCol: number, numCols: number): void {
    for (const r of this.rows) {
      while (r.length < afterCol) {
        r.push('');
      }
      for (let i = 0; i < numCols; i++) {
        r.splice(afterCol, 0, '');
      }
    }
  }
}

export class MockSpreadsheet {
  sheets: Map<string, MockSheet>;

  constructor() {
    this.sheets = new Map();
  }

  getId(): string {
    return '1cVQknq_Ix-T6igp7c-DwwuYHvgn60fVGbwTGZfGSii8';
  }

  deleteSheet(sheet: MockSheet): void {
    this.sheets.delete(sheet.name);
  }

  getSheetByName(name: string): MockSheet | null {
    return this.sheets.get(name) || null;
  }

  insertSheet(name: string): MockSheet {
    if (this.sheets.has(name)) {
      throw new Error(`Sheet already exists: ${name}`);
    }
    const sheet = new MockSheet(name, [], this);
    this.sheets.set(name, sheet);
    return sheet;
  }

  getSheets(): MockSheet[] {
    return Array.from(this.sheets.values());
  }
}
