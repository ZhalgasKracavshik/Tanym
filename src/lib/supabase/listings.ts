'use client';

/**
 * Объявления «Возможностей» из базы: строка, разбор и общий снимок ленты.
 *
 * Снимок нужен странице объявления: пока её строка едет, обложка и
 * заголовок уже известны из ленты, и карточка перетекает в страницу.
 */

import { useCallback, useEffect, useState } from 'react';
import type { Listing, ListingType } from '@/lib/listings';
import { createClient } from './client';

export interface ListingRow {
  id: string;
  admin_id: string;
  status: 'pending' | 'approved';
  type: ListingType;
  title: string;
  author_name: string;
  author_role: string;
  description: string;
  category: string;
  format: 'online' | 'offline' | 'both';
  price: number | null;
  price_note: string | null;
  spots: number | null;
  schedule: string;
  location: string | null;
  registration_url: string | null;
  contact: string;
  verified: boolean;
  cover_path: string | null;
}

export function rowToListing(row: ListingRow): Listing {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    authorName: row.author_name,
    authorRole: row.author_role,
    description: row.description,
    category: row.category,
    price: row.price,
    priceNote: row.price_note ?? undefined,
    format: row.format,
    schedule: row.schedule,
    location: row.location,
    contact: row.contact,
    spots: row.spots ?? undefined,
    verified: row.verified,
    coverUrl: row.cover_path ? createClient().storage.from('card-covers').getPublicUrl(row.cover_path).data.publicUrl : null,
  };
}

let snapshot: Listing[] | null = null;

/** Одобренные объявления. `error` отличает пустую ленту от пропавшей связи. */
export function usePublishedListings() {
  const [listings, setListings] = useState<Listing[] | null>(() => snapshot);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    createClient()
      .from('published_listings')
      .select('*')
      // Явный фильтр, а не только RLS: автору и модератору база отдаёт и заявки.
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .then(({ data, error: failure }) => {
        if (failure) console.error('Возможности не загрузились:', failure.message);
        else snapshot = ((data ?? []) as ListingRow[]).map(rowToListing);
        if (cancelled) return;
        setListings(snapshot ?? []);
        // Старая лента полезнее экрана ошибки.
        setError(Boolean(failure) && !snapshot);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setListings(null);
    setError(false);
    setAttempt((value) => value + 1);
  }, []);

  return { listings, error, retry };
}

/** Удалённое объявление не мелькает в ленте, пока загружается новая. */
export function forgetListing(id: string) {
  snapshot = snapshot?.filter((listing) => listing.id !== id) ?? null;
}

/** Что уже известно об объявлении из ленты. */
export const knownListing = (id: string): Listing | null => snapshot?.find((listing) => listing.id === id) ?? null;
