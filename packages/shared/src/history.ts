/**
 * Pure browser-history engine. No React, no I/O.
 * Everything about back/forward correctness lives in this one function.
 */
export type Entry = { address: string; scrollY: number; searchQuery?: string };
/** index = current entry; -1 when empty */
export type NavState = { entries: Entry[]; index: number };
export type Action =
  | { type: 'navigate'; address: string; searchQuery?: string } // typed, link, search result, history jump
  | { type: 'back' }
  | { type: 'forward' }
  | { type: 'saveScroll'; scrollY: number }; // dispatched before leaving a page

export const emptyNav: NavState = { entries: [], index: -1 };

export const canBack = (s: NavState) => s.index > 0;
export const canForward = (s: NavState) => s.index < s.entries.length - 1;
export const current = (s: NavState): Entry | undefined => s.entries[s.index];

export function navReducer(state: NavState, action: Action): NavState {
  switch (action.type) {
    case 'navigate': {
      const cur = current(state);
      // Same address (and same query) behaves like reload: nothing pushed.
      if (cur && cur.address === action.address && cur.searchQuery === action.searchQuery) return state;
      // Drop everything after the cursor: this is what makes Forward disappear.
      const kept = state.entries.slice(0, state.index + 1);
      const entry: Entry = { address: action.address, scrollY: 0 };
      if (action.searchQuery !== undefined) entry.searchQuery = action.searchQuery;
      kept.push(entry);
      return { entries: kept, index: kept.length - 1 };
    }
    case 'back':
      return canBack(state) ? { ...state, index: state.index - 1 } : state;
    case 'forward':
      return canForward(state) ? { ...state, index: state.index + 1 } : state;
    case 'saveScroll': {
      if (state.index < 0) return state;
      const entries = state.entries.map((e, i) => (i === state.index ? { ...e, scrollY: action.scrollY } : e));
      return { ...state, entries };
    }
  }
}
