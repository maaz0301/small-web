export type Via = 'typed' | 'link' | 'back' | 'forward' | 'history' | 'search';
export const VIAS: Via[] = ['typed', 'link', 'back', 'forward', 'history', 'search'];
export type Role = 'browser' | 'publisher' | 'both';

export interface Person { id: string; name: string; role: Role; /** small square picture as a data URL */ avatar?: string }
export interface Site { address: string; title: string; html: string; authorName: string; version: number; /** one emoji chosen by the author */ icon?: string }
export interface SearchHit { address: string; title: string; snippet: string; score: number; icon?: string }
export interface Visit { address: string; at: string; via: Via; found: boolean }
export interface VisitPage { items: Visit[]; nextBefore: string | null }
