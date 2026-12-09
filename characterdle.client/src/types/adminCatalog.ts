export interface AdminCharacter {
  id: number;
  version: string;
  displayName: string;
  aliases: string[];
  gender: string;
  species: string;
  house: string[];
  occupation: string[];
  debutSeason: number;
  lastSeason: number;
  alive: boolean;
  isActive: boolean;
  portraitUrl: string | null;
}
export interface AdminQuote {
  show: CatalogShow;
  id: number;
  version: string;
  characterId: number;
  quoteText: string;
  seasonNumber: number;
  episodeNumber: number;
  episodeTitleId: number | null;
}
export interface AdminCatalogOptions {
  characters: { id: number; displayName: string; show: CatalogShow }[];
  episodes: { id: number; seasonNumber: number; episodeNumber: number; title: string; show: CatalogShow }[];
}
export type CatalogShow = 'got' | 'hotd' | 'akotsk';
