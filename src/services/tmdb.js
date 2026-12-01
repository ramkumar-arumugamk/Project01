const TMDB_BASE = 'https://api.themoviedb.org/3';
const IMAGE_BASE = 'https://image.tmdb.org/t/p/';
const apiKey = import.meta.env.VITE_TMDB_API_KEY;

export function imageUrl(path, size = 'w500') {
  return path ? `${IMAGE_BASE}${size}${path}` : '';
}

async function request(path, params = {}) {
  if (!apiKey) throw new Error('TMDB API key is missing. Add VITE_TMDB_API_KEY to your .env file.');
  const url = new URL(`${TMDB_BASE}${path}`);
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('language', 'en-US');
  Object.entries(params).forEach(([key, value]) => {
    if (value !== '' && value !== undefined && value !== null) url.searchParams.set(key, value);
  });
  const response = await fetch(url);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.status_message || `TMDB request failed (${response.status}).`);
  }
  return response.json();
}

export async function getMovieList(category, params = {}) {
  return request(`/movie/${category}`, params);
}

export async function getMovie(id) {
  return request(`/movie/${id}`);
}

export async function discoverMovies(filters = {}, page = 1) {
  const params = { page, sort_by: filters.sortBy || 'popularity.desc' };
  if (filters.genre && Number(filters.genre) !== 0) params.with_genres = filters.genre;
  if (filters.genre === '0') params.with_keywords = '6075';
  if (filters.language) params.with_original_language = filters.language;
  if (filters.year) params.primary_release_year = filters.year;
  if (filters.minRating) params['vote_average.gte'] = filters.minRating;
  if (filters.minRuntime) params['with_runtime.gte'] = filters.minRuntime;
  if (filters.maxRuntime) params['with_runtime.lte'] = filters.maxRuntime;
  if (filters.country) params.region = filters.country;
  if (filters.provider) {
    params.with_watch_providers = filters.provider;
    params.watch_region = filters.country || 'US';
  }
  if (filters.familyFriendly) params.certification_country = filters.country || 'US';
  if (filters.familyFriendly) params['certification.lte'] = 'PG';
  if (filters.sortBy === 'release_date.desc') params['release_date.lte'] = new Date().toISOString().slice(0, 10);
  return request('/discover/movie', params);
}

export async function searchMovies(query, type = 'movie') {
  const endpoint = type === 'person' ? '/search/person' : type === 'keyword' ? '/search/keyword' : '/search/movie';
  return request(endpoint, { query, include_adult: false });
}

export async function getPersonMovies(personId) {
  const result = await request(`/person/${personId}/movie_credits`);
  return [...(result.cast || []), ...(result.crew || [])];
}

export async function getKeywordMovies(keywordId) {
  return request('/discover/movie', { with_keywords: keywordId, sort_by: 'popularity.desc' });
}

export async function getMovieDetails(id, region = 'US') {
  const [movie, credits, videos, providers, recommendations] = await Promise.all([
    request(`/movie/${id}`),
    request(`/movie/${id}/credits`),
    request(`/movie/${id}/videos`),
    request(`/movie/${id}/watch/providers`),
    request(`/movie/${id}/recommendations`),
  ]);
  const regionProviders = providers.results?.[region] || providers.results?.US;
  const omdbKey = import.meta.env.VITE_OMDB_API_KEY;
  let omdb = null;
  let imdbId = '';
  let omdbError = '';
  if (omdbKey) {
    try {
      const externalIds = await request(`/movie/${id}/external_ids`);
      imdbId = externalIds.imdb_id || '';
      if (imdbId) {
        const response = await fetch(`https://www.omdbapi.com/?i=${encodeURIComponent(imdbId)}&apikey=${encodeURIComponent(omdbKey)}`);
        if (!response.ok) throw new Error(`OMDb request failed (${response.status}).`);
        const result = await response.json();
        if (result.Response === 'True') omdb = result;
        else throw new Error(result.Error || 'OMDb has no record for this title.');
      }
    } catch (error) {
      omdbError = error.message || 'OMDb metadata could not be loaded.';
    }
  }
  return {
    ...movie,
    credits,
    videos: videos.results || [],
    providers: regionProviders || {},
    imdbId,
    omdbError,
    omdb,
    recommendations: recommendations.results || [],
  };
}

export async function getOmdbMetadata(id) {
  const omdbKey = import.meta.env.VITE_OMDB_API_KEY;
  if (!omdbKey) return null;
  const externalIds = await request(`/movie/${id}/external_ids`);
  if (!externalIds.imdb_id) return null;
  const response = await fetch(`https://www.omdbapi.com/?i=${encodeURIComponent(externalIds.imdb_id)}&apikey=${encodeURIComponent(omdbKey)}`);
  if (!response.ok) throw new Error(`OMDb request failed (${response.status}).`);
  const result = await response.json();
  return result.Response === 'True' ? result : null;
}

export async function getTrendingMovies() {
  return request('/trending/movie/week');
}

export const tmdbConfigured = Boolean(apiKey);
