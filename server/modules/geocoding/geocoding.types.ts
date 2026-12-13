// ─────────────────────────────────────────────────────────────────────────────
// server/modules/geocoding/geocoding.types.ts
// Provider-Independent International Geocoding Contracts
// ─────────────────────────────────────────────────────────────────────────────

import type { AdminHierarchyNode } from '../../../src/db/schema';

export type GeocodingProviderName =
  | 'local-authoritative'
  | 'mapbox'
  | 'google'
  | 'opencage'
  | 'photon'
  | 'self-hosted-nominatim'
  | 'manual';

export interface GeocodingCandidate {
  id: string;
  formattedPlace: string;
  countryCode: string | null;
  countryName?: string | null;
  latitude: number;
  longitude: number;
  adminHierarchy: AdminHierarchyNode[];
  localityLabel?: string | null;
  confidence: number; // 0..1
  isSuggestion: true;
  isAuthoritative: false;
  provider: GeocodingProviderName;
}

export interface ForwardGeocodeResponse {
  query: string;
  provider: GeocodingProviderName;
  providerFallback?: boolean;
  networkWarning?: string;
  attribution: string;
  license: string;
  results: GeocodingCandidate[];
}

export interface ReverseGeocodeResponse {
  latitude: number;
  longitude: number;
  provider: GeocodingProviderName;
  providerFallback?: boolean;
  networkWarning?: string;
  isSuggestion: true;
  isAuthoritative: false;
  disclaimer: string;
  attribution: string;
  license: string;
  suggestion: GeocodingCandidate | null;
}

export interface IGeocodingProvider {
  readonly name: GeocodingProviderName;
  readonly attribution: string;
  readonly license: string;
  forwardGeocode(
    query: string,
    opts?: { countryCode?: string; language?: string; limit?: number }
  ): Promise<GeocodingCandidate[]>;
  reverseGeocode(
    latitude: number,
    longitude: number,
    opts?: { language?: string }
  ): Promise<GeocodingCandidate | null>;
}
