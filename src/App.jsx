import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, AppBar, Avatar, Box, Button, Chip, CircularProgress, Dialog, DialogContent,
  Drawer, FormControl, IconButton, InputAdornment, InputLabel, MenuItem, Select,
  Snackbar, Stack, TextField, Toolbar, Tooltip, Typography,
} from '@mui/material';
import {
  Add, ArrowBack, AutoAwesome, Bookmark, BookmarkAdded, Close, Favorite, FavoriteBorder,
  FilterAlt, LocalMovies, Login, Movie, PlayArrow, Search, Star, Tune,
} from '@mui/icons-material';
import { useApp } from './context/AppContext.jsx';
import { COUNTRIES, GENRES, LANGUAGES, PROVIDERS } from './data.js';
import {
  discoverMovies, getKeywordMovies, getMovie, getMovieDetails, getMovieList, getPersonMovies,
  getOmdbMetadata, getTrendingMovies, imageUrl, searchMovies, tmdbConfigured,
} from './services/tmdb.js';
import { addDoc, collection, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './services/firebase.js';

const EMPTY_FILTERS = {
  genre: '', language: '', year: '', minRating: '', minRuntime: '', maxRuntime: '',
  minImdbRating: '', minCriticScore: '', country: 'US', provider: '', sortBy: 'popularity.desc',
  familyFriendly: false, awardWinning: false,
};

function MovieCard({ movie, onOpen, compact = false }) {
  const { library, toggleItem } = useApp();
  const favorite = library.favorites.some((item) => item.id === movie.id);
  const saved = library.watchLater.some((item) => item.id === movie.id);
  return (
    <Box className={`movie-card${compact ? ' compact' : ''}`}>
      <button className="poster-button" onClick={() => onOpen(movie)} aria-label={`View ${movie.title || movie.name}`}>
        {movie.poster_path
          ? <img src={imageUrl(movie.poster_path, 'w342')} alt={`${movie.title || movie.name} poster`} loading="lazy" />
          : <div className="poster-fallback"><Movie fontSize="large" /><span>Poster unavailable</span></div>}
        <span className="poster-play"><PlayArrow /></span>
      </button>
      <div className="movie-card-info">
        <div className="card-title-row">
          <Typography className="card-title" title={movie.title}>{movie.title || movie.name}</Typography>
          <span className="card-rating"><Star sx={{ fontSize: 14 }} />{movie.vote_average ? movie.vote_average.toFixed(1) : '—'}</span>
        </div>
        <Typography variant="caption" color="text.secondary">
          {(movie.release_date || movie.first_air_date || '').slice(0, 4) || 'Release date TBA'}
        </Typography>
      </div>
      <div className="card-actions">
        <Tooltip title={favorite ? 'Remove favorite' : 'Add to favorites'}>
          <IconButton size="small" onClick={() => toggleItem('favorites', movie)} aria-label="Toggle favorite">
            {favorite ? <Favorite color="primary" fontSize="small" /> : <FavoriteBorder fontSize="small" />}
          </IconButton>
        </Tooltip>
        <Tooltip title={saved ? 'Remove from watch later' : 'Add to watch later'}>
          <IconButton size="small" onClick={() => toggleItem('watchLater', movie)} aria-label="Toggle watch later">
            {saved ? <BookmarkAdded color="secondary" fontSize="small" /> : <Bookmark fontSize="small" />}
          </IconButton>
        </Tooltip>
      </div>
    </Box>
  );
}

function MovieRow({ title, movies, onOpen, loading = false }) {
  if (!loading && !movies.length) return null;
  return (
    <section className="movie-row">
      <div className="section-heading">
        <Typography variant="h5">{title}</Typography>
        {loading && <CircularProgress size={18} />}
      </div>
      <div className="movie-strip">
        {movies.map((movie) => <MovieCard key={movie.id} movie={movie} onOpen={onOpen} compact />)}
      </div>
    </section>
  );
}

function MovieDetails({ movie, open, onClose, onSelectMovie, region, notify }) {
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { library, toggleItem, addHistory, updateLibrary, user } = useApp();
  const [collectionName, setCollectionName] = useState('');
  const favorite = library.favorites.some((item) => item.id === movie?.id);
  const saved = library.watchLater.some((item) => item.id === movie?.id);

  useEffect(() => {
    if (!open || !movie?.id) return undefined;
    let active = true;
    setDetails(null);
    setLoading(true);
    setError('');
    addHistory(movie);
    if (db && user) {
      addDoc(collection(db, 'analytics'), { type: 'movie_view', movieId: movie.id, createdAt: serverTimestamp() })
        .catch((eventError) => console.error('Movie analytics event was not recorded.', eventError));
    }
    getMovieDetails(movie.id, region).then((result) => {
      if (active) setDetails(result);
    }).catch((loadError) => {
      if (active) setError(loadError.message || 'Movie details could not be loaded.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [open, movie?.id, region, addHistory, user]);

  const director = details?.credits?.crew?.find((person) => person.job === 'Director');
  const trailer = details?.videos?.find((video) => video.site === 'YouTube' && video.type === 'Trailer');
  const providerGroups = ['flatrate', 'rent', 'buy'];
  const providerItems = providerGroups.flatMap((group) => (details?.providers?.[group] || []).map((provider) => ({ ...provider, group })));

  const likeMovie = () => {
    toggleItem('favorites', movie);
    if (!favorite && movie.genre_ids?.length) {
      updateLibrary((current) => ({ ...current, likedGenres: [...new Set([...current.likedGenres, ...movie.genre_ids])] }));
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md" scroll="paper" className="details-dialog">
      <DialogContent className="details-content">
        <IconButton className="dialog-close" onClick={onClose} aria-label="Close details"><Close /></IconButton>
        <div className="details-hero" style={{ backgroundImage: movie?.backdrop_path ? `linear-gradient(90deg, #121217 4%, rgba(18,18,23,.82) 52%, rgba(18,18,23,.25)), url(${imageUrl(movie.backdrop_path, 'w1280')})` : undefined }}>
          <div className="details-copy">
            <Typography variant="overline" color="primary">MOVIEVERSE PICK</Typography>
            <Typography variant="h3" className="details-title">{movie?.title || movie?.name}</Typography>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
              <span className="rating-badge"><Star fontSize="small" /> {movie?.vote_average?.toFixed(1) || '—'} <small>TMDB</small></span>
              <Typography color="text.secondary">{(movie?.release_date || '').slice(0, 4)} · {details?.runtime ? `${details.runtime} min` : 'Runtime unavailable'}</Typography>
              {details?.omdb?.imdbRating && <Chip size="small" label={`IMDb ${details.omdb.imdbRating}`} />}
              {details?.omdb?.Ratings?.find((score) => score.Source === 'Rotten Tomatoes') && <Chip size="small" label={`Rotten Tomatoes ${details.omdb.Ratings.find((score) => score.Source === 'Rotten Tomatoes').Value}`} />}
            </Stack>
            <Typography className="details-overview">{details?.overview || movie?.overview || 'No synopsis is available yet.'}</Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Button variant="contained" startIcon={favorite ? <Favorite /> : <FavoriteBorder />} onClick={likeMovie}>{favorite ? 'Favorited' : 'Favorite'}</Button>
              <Button variant="outlined" startIcon={saved ? <BookmarkAdded /> : <Bookmark />} onClick={() => toggleItem('watchLater', movie)}>{saved ? 'In Watch Later' : 'Watch Later'}</Button>
              {trailer && <Button component="a" href={`https://www.youtube.com/watch?v=${encodeURIComponent(trailer.key)}`} target="_blank" rel="noreferrer" variant="text" startIcon={<PlayArrow />}>Official trailer</Button>}
              {library.collections.length > 0 && (
                <>
                  <FormControl size="small" sx={{ minWidth: 150 }}>
                    <InputLabel id="collection-select-label">Collection</InputLabel>
                    <Select labelId="collection-select-label" label="Collection" value={collectionName} onChange={(event) => setCollectionName(event.target.value)}>
                      {library.collections.map((collection) => <MenuItem key={collection.name} value={collection.name}>{collection.name}</MenuItem>)}
                    </Select>
                  </FormControl>
                  <Button variant="outlined" startIcon={<Add />} onClick={() => {
                    if (!collectionName) return notify('Choose a collection first.');
                    updateLibrary((current) => ({
                      ...current,
                      collections: current.collections.map((collection) => collection.name === collectionName
                        ? { ...collection, movies: collection.movies.some((item) => item.id === movie.id) ? collection.movies : [movie, ...collection.movies] }
                        : collection),
                    }));
                    notify(`Added to ${collectionName}.`);
                  }}>Add to collection</Button>
                </>
              )}
            </Stack>
          </div>
          {movie?.poster_path && <img className="details-poster" src={imageUrl(movie.poster_path, 'w342')} alt={`${movie.title} poster`} />}
        </div>
        {loading && <div className="details-loading"><CircularProgress /><Typography>Loading cast, ratings, and legal availability…</Typography></div>}
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        {details?.omdbError && <Alert severity="warning" sx={{ mt: 2 }}>Additional IMDb / critic data unavailable: {details.omdbError}</Alert>}
        {details && (
          <div className="details-sections">
            <div className="detail-block">
              <Typography variant="h6">Movie information</Typography>
              <Typography color="text.secondary">
                {details.genres?.map((genre) => genre.name).join(' · ') || 'Genres unavailable'}
                {director ? `  ·  Directed by ${director.name}` : ''}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                {details.production_countries?.map((country) => country.name).join(', ') || 'Country unavailable'}
                {' · '}{details.spoken_languages?.map((language) => language.english_name || language.name).join(', ') || 'Language unavailable'}
                {details.budget > 0 ? ` · Budget $${details.budget.toLocaleString()}` : ''}
              </Typography>
              {details.omdb?.Awards && details.omdb.Awards !== 'N/A' && <Typography variant="body2" sx={{ mt: 1 }}>Awards: {details.omdb.Awards}</Typography>}
            </div>
            <div className="detail-block">
              <Typography variant="h6">Cast</Typography>
              <div className="cast-list">
                {details.credits?.cast?.slice(0, 12).map((person) => (
                  <div className="cast-person" key={person.credit_id}>
                    <Avatar src={imageUrl(person.profile_path, 'w185')}>{person.name?.[0]}</Avatar>
                    <span>{person.name}</span><small>{person.character}</small>
                  </div>
                ))}
              </div>
            </div>
            <div className="detail-block">
              <Typography variant="h6">Where to watch</Typography>
              {providerItems.length ? (
                <>
                  <Typography variant="caption" color="text.secondary">Availability for {region}. Check the provider for current terms.</Typography>
                  <div className="provider-list">
                    {providerItems.map((provider, index) => (
                      <Chip key={`${provider.provider_id}-${provider.group}-${index}`} avatar={<Avatar src={imageUrl(provider.logo_path, 'w92')} />} label={`${provider.provider_name} · ${provider.group}`} />
                    ))}
                  </div>
                  {details.providers.link && <Button component="a" href={details.providers.link} target="_blank" rel="noreferrer" size="small">Check official availability</Button>}
                </>
              ) : <Typography color="text.secondary">No legal streaming listings are available for this region.</Typography>}
              <Typography variant="caption" display="block" color="text.secondary" sx={{ mt: 1 }}>Availability is supplied by TMDB and may change. MovieVerse does not host or link to unauthorized streams.</Typography>
            </div>
            {details.recommendations?.length > 0 && (
              <div className="detail-block">
                <Typography variant="h6">You might also like</Typography>
                <div className="movie-strip mini-strip">
                  {details.recommendations.slice(0, 8).map((item) => <MovieCard key={item.id} movie={item} onOpen={() => onSelectMovie(item)} compact />)}
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function FiltersPanel({ filters, setFilters, onApply, onClose }) {
  const set = (key, value) => setFilters((current) => ({ ...current, [key]: value }));
  return (
    <div className="filter-panel">
      <div className="filter-heading"><Typography variant="h6">Find your kind of movie</Typography><IconButton onClick={onClose}><Close /></IconButton></div>
      <div className="filter-grid">
        <FormControl size="small"><InputLabel>Genre</InputLabel><Select label="Genre" value={filters.genre} onChange={(event) => set('genre', event.target.value)}><MenuItem value="">Any genre</MenuItem>{GENRES.map((genre) => <MenuItem key={genre.name} value={String(genre.id)}>{genre.name}</MenuItem>)}</Select></FormControl>
        <FormControl size="small"><InputLabel>Language</InputLabel><Select label="Language" value={filters.language} onChange={(event) => set('language', event.target.value)}><MenuItem value="">Any language</MenuItem>{LANGUAGES.map((language) => <MenuItem key={language.code} value={language.code}>{language.name}</MenuItem>)}</Select></FormControl>
        <TextField size="small" label="Release year" type="number" inputProps={{ min: 1895, max: new Date().getFullYear() + 2 }} value={filters.year} onChange={(event) => set('year', event.target.value)} />
        <TextField size="small" label="Minimum TMDB score" type="number" inputProps={{ min: 0, max: 10, step: 0.5 }} value={filters.minRating} onChange={(event) => set('minRating', event.target.value)} />
        <TextField size="small" label="Minimum IMDb rating" type="number" inputProps={{ min: 0, max: 10, step: 0.1 }} value={filters.minImdbRating || ''} onChange={(event) => set('minImdbRating', event.target.value)} />
        <TextField size="small" label="Minimum critic score (%)" type="number" inputProps={{ min: 0, max: 100 }} value={filters.minCriticScore || ''} onChange={(event) => set('minCriticScore', event.target.value)} />
        <TextField size="small" label="Min runtime (min)" type="number" inputProps={{ min: 0 }} value={filters.minRuntime} onChange={(event) => set('minRuntime', event.target.value)} />
        <TextField size="small" label="Max runtime (min)" type="number" inputProps={{ min: 0 }} value={filters.maxRuntime} onChange={(event) => set('maxRuntime', event.target.value)} />
        <FormControl size="small"><InputLabel>Country / region</InputLabel><Select label="Country / region" value={filters.country} onChange={(event) => set('country', event.target.value)}>{COUNTRIES.map((country) => <MenuItem key={country.code} value={country.code}>{country.name}</MenuItem>)}</Select></FormControl>
        <FormControl size="small"><InputLabel>OTT platform</InputLabel><Select label="OTT platform" value={filters.provider} onChange={(event) => set('provider', event.target.value)}><MenuItem value="">Any platform</MenuItem>{PROVIDERS.map((provider) => <MenuItem key={provider.id} value={String(provider.id)}>{provider.name}</MenuItem>)}</Select></FormControl>
        <FormControl size="small"><InputLabel>Sort by</InputLabel><Select label="Sort by" value={filters.sortBy} onChange={(event) => set('sortBy', event.target.value)}><MenuItem value="popularity.desc">Popularity</MenuItem><MenuItem value="vote_average.desc">Top rated</MenuItem><MenuItem value="release_date.desc">Newest</MenuItem></Select></FormControl>
        <FormControl size="small"><InputLabel>Family friendly</InputLabel><Select label="Family friendly" value={filters.familyFriendly ? 'yes' : 'any'} onChange={(event) => set('familyFriendly', event.target.value === 'yes')}><MenuItem value="any">Any rating</MenuItem><MenuItem value="yes">G / PG only</MenuItem></Select></FormControl>
        <FormControl size="small"><InputLabel>Awards</InputLabel><Select label="Awards" value={filters.awardWinning ? 'yes' : 'any'} onChange={(event) => set('awardWinning', event.target.value === 'yes')}><MenuItem value="any">Any awards</MenuItem><MenuItem value="yes">Award-winning (OMDb)</MenuItem></Select></FormControl>
      </div>
      <div className="filter-footnote">
        <Typography variant="caption" color="text.secondary">IMDb, critic, and award filters require an OMDb API key and check only the first 20 results. TMDB score and IMDb rating are distinct measures.</Typography>
        <Button onClick={() => setFilters({ ...EMPTY_FILTERS })}>Reset</Button>
        <Button variant="contained" onClick={onApply}>Apply filters</Button>
      </div>
    </div>
  );
}

function AdminPanel({ onClose, notify, onCatalogChanged }) {
  const [featuredIds, setFeaturedIds] = useState('');
  const [customGenres, setCustomGenres] = useState('');
  const [analytics, setAnalytics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [catalog, events] = await Promise.all([
          getDoc(doc(db, 'appConfig', 'catalog')),
          getDocs(query(collection(db, 'analytics'), orderBy('createdAt', 'desc'), limit(200))),
        ]);
        if (!active) return;
        const config = catalog.exists() ? catalog.data() : {};
        setFeaturedIds((config.featuredMovieIds || []).join(', '));
        setCustomGenres((config.customGenres || []).join(', '));
        setAnalytics(events.docs.map((event) => event.data()));
      } catch (loadError) {
        if (active) setError(loadError.message || 'Admin dashboard data could not be loaded.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  const saveCatalog = async () => {
    try {
      const ids = featuredIds.split(',').map((id) => Number(id.trim())).filter(Number.isInteger);
      const genres = customGenres.split(',').map((genre) => genre.trim()).filter(Boolean);
      await setDoc(doc(db, 'appConfig', 'catalog'), { featuredMovieIds: ids, customGenres: genres }, { merge: true });
      onCatalogChanged({ featuredMovieIds: ids, customGenres: genres });
      notify('Catalog settings saved.');
    } catch (saveError) {
      setError(saveError.message || 'Catalog settings could not be saved.');
    }
  };

  const viewedCount = analytics.filter((event) => event.type === 'movie_view').length;
  return (
    <div className="admin-panel">
      <div className="section-heading"><div><Typography variant="h5">Admin dashboard</Typography><Typography color="text.secondary">Manage catalog highlights and review basic usage totals.</Typography></div><IconButton onClick={onClose}><Close /></IconButton></div>
      {error && <Alert severity="error">{error}</Alert>}
      {loading ? <CircularProgress /> : (
        <>
          <div className="admin-metrics">
            <div><strong>{viewedCount}</strong><span>movie detail views in the latest 200 events</span></div>
            <div><strong>{analytics.length}</strong><span>recent anonymous activity events loaded</span></div>
          </div>
          <TextField fullWidth label="Featured TMDB movie IDs (comma separated)" value={featuredIds} onChange={(event) => setFeaturedIds(event.target.value)} helperText="Use numeric TMDB IDs. This writes to Firestore appConfig/catalog." />
          <TextField fullWidth label="Additional genre labels (comma separated)" value={customGenres} onChange={(event) => setCustomGenres(event.target.value)} />
          <Button variant="contained" onClick={saveCatalog}>Save catalog settings</Button>
          <Typography variant="caption" color="text.secondary">Admin access requires the Firebase custom claim admin=true. Firestore rules enforce it; hiding this panel alone is not security.</Typography>
        </>
      )}
    </div>
  );
}

export default function App() {
  const { user, library, login, logout, firebaseEnabled, libraryError, isAdmin, updateLibrary } = useApp();
  const [trending, setTrending] = useState([]);
  const [popular, setPopular] = useState([]);
  const [topRated, setTopRated] = useState([]);
  const [newReleases, setNewReleases] = useState([]);
  const [loadingHome, setLoadingHome] = useState(true);
  const [homeError, setHomeError] = useState('');
  const [currentTab, setCurrentTab] = useState('Home');
  const [searchText, setSearchText] = useState('');
  const [searchMode, setSearchMode] = useState('movie');
  const [results, setResults] = useState([]);
  const [resultsTitle, setResultsTitle] = useState('');
  const [loadingResults, setLoadingResults] = useState(false);
  const [filters, setFilters] = useState({ ...EMPTY_FILTERS });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [notice, setNotice] = useState('');
  const [showAdmin, setShowAdmin] = useState(false);
  const [customGenres, setCustomGenres] = useState([]);
  const [featuredMovies, setFeaturedMovies] = useState([]);

  useEffect(() => {
    if (!db) return undefined;
    let active = true;
    getDoc(doc(db, 'appConfig', 'catalog')).then(async (snapshot) => {
      if (!snapshot.exists()) return;
      const config = snapshot.data();
      if (active) setCustomGenres(config.customGenres || []);
      if (tmdbConfigured && config.featuredMovieIds?.length) {
        const movies = await Promise.all(config.featuredMovieIds.slice(0, 8).map((id) => getMovie(id).catch((error) => {
          console.error(`Featured movie ${id} could not be loaded.`, error);
          return null;
        })));
        if (active) setFeaturedMovies(movies.filter(Boolean));
      }
    }).catch((error) => console.error('Public MovieVerse catalog settings could not be loaded.', error));
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadHome() {
      if (!tmdbConfigured) {
        setHomeError('Add a TMDB API key in .env to load movie discovery.');
        setLoadingHome(false);
        return;
      }
      setLoadingHome(true);
      setHomeError('');
      const requests = [
        getTrendingMovies(),
        getMovieList('popular'),
        getMovieList('top_rated'),
        getMovieList('now_playing'),
      ];
      const settled = await Promise.allSettled(requests);
      if (!active) return;
      const [trend, pop, rated, releases] = settled;
      setTrending(trend.status === 'fulfilled' ? trend.value.results || [] : []);
      setPopular(pop.status === 'fulfilled' ? pop.value.results || [] : []);
      setTopRated(rated.status === 'fulfilled' ? rated.value.results || [] : []);
      setNewReleases(releases.status === 'fulfilled' ? releases.value.results || [] : []);
      const failed = settled.find((result) => result.status === 'rejected');
      if (failed) setHomeError(failed.reason?.message || 'Some movie lists could not be loaded.');
      setLoadingHome(false);
    }
    loadHome();
    return () => { active = false; };
  }, []);

  const runSearch = useCallback(async (queryText = searchText, mode = searchMode) => {
    const queryValue = queryText.trim();
    if (!queryValue) return;
    setCurrentTab('Explore');
    setLoadingResults(true);
    setHomeError('');
    setResultsTitle(`Results for “${queryValue}”`);
    try {
      if (mode === 'person') {
        const people = await searchMovies(queryValue, 'person');
        const credits = await Promise.all((people.results || []).slice(0, 4).map((person) => getPersonMovies(person.id)));
        const unique = new Map(credits.flat().map((movie) => [movie.id, movie]));
        setResults([...unique.values()].sort((a, b) => (b.popularity || 0) - (a.popularity || 0)));
      } else if (mode === 'keyword') {
        const keywords = await searchMovies(queryValue, 'keyword');
        const movies = await Promise.all((keywords.results || []).slice(0, 3).map((keyword) => getKeywordMovies(keyword.id)));
        const unique = new Map(movies.flatMap((result) => result.results || []).map((movie) => [movie.id, movie]));
        setResults([...unique.values()].sort((a, b) => (b.popularity || 0) - (a.popularity || 0)));
      } else {
        const found = await searchMovies(queryValue);
        setResults(found.results || []);
      }
    } catch (error) {
      setResults([]);
      setHomeError(error.message || 'Search could not be completed.');
    } finally {
      setLoadingResults(false);
    }
  }, [searchText, searchMode]);

  const applyFilters = async () => {
    setFiltersOpen(false);
    setCurrentTab('Explore');
    setResultsTitle('Discover movies');
    setLoadingResults(true);
    try {
      const response = await discoverMovies(filters);
      let movies = response.results || [];
      if (filters.awardWinning || filters.minImdbRating || filters.minCriticScore) {
        if (!import.meta.env.VITE_OMDB_API_KEY) {
          setNotice('Add an OMDb API key to use IMDb, critic, and award filters.');
          movies = [];
        } else {
          let metadataFailures = 0;
          const enriched = await Promise.all(movies.slice(0, 20).map(async (movie) => {
            try {
              return { movie, omdb: await getOmdbMetadata(movie.id) };
            } catch (error) {
              metadataFailures += 1;
              console.error(`OMDb metadata unavailable for movie ${movie.id}.`, error);
              return { movie, omdb: null };
            }
          }));
          if (metadataFailures > 0) setNotice(`OMDb enrichment failed for ${metadataFailures} title(s); those titles were excluded from the selected filters.`);
          const minImdb = Number(filters.minImdbRating) || 0;
          const minCritic = Number(filters.minCriticScore) || 0;
          movies = enriched.filter(({ omdb }) => {
            if (!omdb) return false;
            const imdb = Number(omdb.imdbRating) || 0;
            const critic = Number(omdb.Ratings?.find((score) => score.Source === 'Rotten Tomatoes')?.Value?.replace('%', '')) || 0;
            const awarded = omdb.Awards && /\b\d+\s+wins?\b|won|winner/i.test(omdb.Awards);
            return imdb >= minImdb && critic >= minCritic && (!filters.awardWinning || awarded);
          }).map(({ movie }) => movie);
        }
      }
      setResults(movies);
    } catch (error) {
      setHomeError(error.message || 'Filters could not be applied.');
      setResults([]);
    } finally {
      setLoadingResults(false);
    }
  };

  const selectGenre = (genre) => {
    const next = { ...filters, genre: String(genre.id) };
    setFilters(next);
    setCurrentTab('Explore');
    setResultsTitle(`${genre.name} movies`);
    setLoadingResults(true);
    discoverMovies(next).then((response) => setResults(response.results || []))
      .catch((error) => { setHomeError(error.message || 'Genre results could not be loaded.'); setResults([]); })
      .finally(() => setLoadingResults(false));
  };

  const recommendationMovies = useMemo(() => {
    const source = [...library.history, ...library.favorites, ...library.watchLater];
    const seen = new Set(source.map((movie) => movie.id));
    const liked = new Set(library.likedGenres);
    const candidates = [...trending, ...popular, ...topRated].filter((movie) => !seen.has(movie.id));
    return candidates.sort((a, b) => {
      const aMatch = (a.genre_ids || []).filter((id) => liked.has(id)).length;
      const bMatch = (b.genre_ids || []).filter((id) => liked.has(id)).length;
      const aLanguage = library.likedLanguages.includes(a.original_language) ? 1 : 0;
      const bLanguage = library.likedLanguages.includes(b.original_language) ? 1 : 0;
      return (bMatch + bLanguage) - (aMatch + aLanguage) || (b.vote_average || 0) - (a.vote_average || 0);
    }).slice(0, 14);
  }, [library.history, library.favorites, library.watchLater, library.likedGenres, library.likedLanguages, trending, popular, topRated]);

  const openMovie = (movie) => setSelectedMovie(movie);
  const activeList = currentTab === 'My List' ? library.favorites : currentTab === 'Watch Later' ? library.watchLater : currentTab === 'Recently Viewed' ? library.history : [];
  const exploreMode = currentTab === 'Explore' || ['My List', 'Watch Later', 'Recently Viewed'].includes(currentTab);

  const renderResults = () => {
    if (loadingResults) return <div className="loading-state"><CircularProgress /><Typography color="text.secondary">Finding your next favorite…</Typography></div>;
    const shown = ['My List', 'Watch Later', 'Recently Viewed'].includes(currentTab) ? activeList : results;
    const title = currentTab === 'My List' ? 'Your favorites' : currentTab === 'Watch Later' ? 'Your Watch Later list' : currentTab === 'Recently Viewed' ? 'Recently viewed' : resultsTitle;
    return (
      <>
        <Typography variant="h4" className="results-title">{title}</Typography>
        {shown.length ? <div className="movie-grid">{shown.map((movie) => <MovieCard key={movie.id} movie={movie} onOpen={openMovie} />)}</div>
          : <div className="empty-state"><LocalMovies /><Typography variant="h6">Nothing here yet</Typography><Typography color="text.secondary">Search for a title or explore the movie collections above.</Typography></div>}
      </>
    );
  };

  return (
    <div className="app-shell">
      <AppBar position="sticky" elevation={0} className="topbar">
        <Toolbar className="topbar-inner">
          <button className="brand" onClick={() => setCurrentTab('Home')}><span className="brand-mark"><Movie /></span><span>Movie<span>Verse</span></span></button>
          <nav className="desktop-nav">
            {['Home', 'Explore', 'My List', 'Watch Later'].map((tab) => <button key={tab} className={currentTab === tab ? 'active' : ''} onClick={() => { setCurrentTab(tab); if (tab === 'Explore') setResults([]); }}>{tab}</button>)}
          </nav>
          <div className="topbar-search">
            <TextField value={searchText} onChange={(event) => setSearchText(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && runSearch()} size="small" placeholder="Movies, people, keywords…" InputProps={{ startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> }} />
            <FormControl size="small" className="search-mode"><Select value={searchMode} onChange={(event) => setSearchMode(event.target.value)} inputProps={{ 'aria-label': 'Search type' }}><MenuItem value="movie">Title</MenuItem><MenuItem value="person">Actor / director</MenuItem><MenuItem value="keyword">Keyword</MenuItem></Select></FormControl>
            <IconButton onClick={() => runSearch()} aria-label="Search"><Search /></IconButton>
          </div>
          {firebaseEnabled ? (
            <Tooltip title={user ? `Signed in as ${user.displayName || user.email}` : 'Sign in with Google'}>
              {user ? <IconButton onClick={logout} className="user-avatar"><Avatar src={user.photoURL}>{user.displayName?.[0]}</Avatar></IconButton>
                : <Button onClick={() => login().catch((error) => setNotice(error.message))} startIcon={<Login />} className="login-button">Sign in</Button>}
            </Tooltip>
          ) : <Tooltip title="Configure Firebase to enable Google sign-in"><IconButton disabled><Login /></IconButton></Tooltip>}
        </Toolbar>
      </AppBar>

      <main>
        {libraryError && <Alert severity="warning" className="status-alert">{libraryError}</Alert>}
        {exploreMode ? (
          <div className="content-page">
            <div className="explore-toolbar">
              <div><Typography variant="overline" color="primary">YOUR NEXT MOVIE NIGHT</Typography><Typography variant="h3">Explore</Typography></div>
              <Button variant="outlined" startIcon={<FilterAlt />} onClick={() => setFiltersOpen((open) => !open)}>Filters</Button>
            </div>
            {filtersOpen && <FiltersPanel filters={filters} setFilters={setFilters} onApply={applyFilters} onClose={() => setFiltersOpen(false)} />}
            {currentTab === 'Explore' && !results.length && !loadingResults && (
              <div className="genre-browser">
                <Typography variant="h6">Browse genres</Typography>
                <div className="genre-chips">{GENRES.map((genre) => <Chip key={genre.name} label={genre.name} onClick={() => selectGenre(genre)} />)}</div>
                {customGenres.length > 0 && <div className="genre-chips custom-genre-chips">{customGenres.map((genre) => <Chip key={genre} label={genre} />)}</div>}
                <Typography variant="h6" sx={{ mt: 4 }}>Choose a language</Typography>
                <div className="genre-chips">{LANGUAGES.map((language) => <Chip key={language.code} label={language.name} onClick={() => { const next = { ...filters, language: language.code }; setFilters(next); updateLibrary((current) => ({ ...current, likedLanguages: [...new Set([...current.likedLanguages, language.code])] })); setCurrentTab('Explore'); setResultsTitle(`${language.name} movies`); setLoadingResults(true); discoverMovies(next).then((data) => setResults(data.results || [])).catch((error) => setHomeError(error.message)).finally(() => setLoadingResults(false)); }} />)}</div>
              </div>
            )}
            {renderResults()}
            {homeError && <Alert severity="error" className="status-alert">{homeError}</Alert>}
          </div>
        ) : currentTab === 'Collections' ? (
          <div className="content-page">
            <Typography variant="overline" color="primary">SAVE YOUR OWN LINEUP</Typography><Typography variant="h3">Collections</Typography>
            <div className="collection-box">
              <Typography variant="h6">Create a collection</Typography>
              <div className="collection-create">
                <TextField id="collection-name" label="Collection name" size="small" />
                <Button variant="contained" startIcon={<Add />} onClick={() => {
                  const name = document.getElementById('collection-name')?.value.trim();
                  if (!name) return setNotice('Enter a collection name first.');
                  if (library.collections.some((collection) => collection.name.toLowerCase() === name.toLowerCase())) return setNotice('A collection with that name already exists.');
                  updateLibrary((current) => ({ ...current, collections: [...current.collections, { name, movies: [] }] }));
                  setNotice('Collection created.');
                }}>Create</Button>
              </div>
            </div>
            {library.collections.length ? library.collections.map((collection) => (
              <div className="collection-box" key={collection.name}>
                <div className="section-heading"><Typography variant="h6">{collection.name}</Typography><Button color="error" onClick={() => { updateLibrary((current) => ({ ...current, collections: current.collections.filter((item) => item.name !== collection.name) })); setNotice('Collection deleted.'); }}>Delete</Button></div>
                {collection.movies?.length ? <div className="movie-grid">{collection.movies.map((movie) => <MovieCard key={movie.id} movie={movie} onOpen={openMovie} />)}</div> : <Typography color="text.secondary">This collection is empty. Add movies from a movie’s details.</Typography>}
              </div>
            )) : <div className="empty-state"><Typography color="text.secondary">No collections yet. Create one to organize your movie night picks.</Typography></div>}
          </div>
        ) : showAdmin ? (
          <div className="content-page"><AdminPanel onClose={() => setShowAdmin(false)} notify={setNotice} onCatalogChanged={(catalog) => {
            setCustomGenres(catalog.customGenres);
            Promise.all(catalog.featuredMovieIds.slice(0, 8).map((id) => getMovie(id))).then(setFeaturedMovies).catch((error) => setNotice(error.message));
          }} /></div>
        ) : (
          <>
            <section className="hero">
              {trending[0]?.backdrop_path && <div className="hero-backdrop" style={{ backgroundImage: `url(${imageUrl(trending[0].backdrop_path, 'original')})` }} />}
              <div className="hero-content">
                <Chip icon={<AutoAwesome />} label="Your cinematic universe" className="hero-chip" />
                <Typography variant="h1">Find your<br /><span>next favorite.</span></Typography>
                <Typography className="hero-description">Discover great movies across genres, languages, and legal streaming services. Curated for your next perfect movie night.</Typography>
                <Stack direction="row" spacing={1.5} flexWrap="wrap">
                  <Button variant="contained" size="large" startIcon={<PlayArrow />} onClick={() => trending[0] && openMovie(trending[0])}>Explore the spotlight</Button>
                  <Button variant="outlined" size="large" startIcon={<Tune />} onClick={() => { setCurrentTab('Explore'); setFiltersOpen(true); }}>Browse with filters</Button>
                </Stack>
              </div>
              {trending[0] && <button className="hero-feature" onClick={() => openMovie(trending[0])}>
                <span>THIS WEEK’S SPOTLIGHT</span><strong>{trending[0].title}</strong><small><Star sx={{ fontSize: 15 }} /> {trending[0].vote_average?.toFixed(1)} TMDB</small>
              </button>}
              <div className="hero-gradient" />
            </section>
            <div className="home-content">
              {!tmdbConfigured && <Alert severity="info" className="status-alert">MovieVerse is ready. Add a TMDB API key to <code>.env</code> to load real movie listings.</Alert>}
              {homeError && tmdbConfigured && <Alert severity="warning" className="status-alert">{homeError}</Alert>}
              <div className="quick-genres"><Typography variant="subtitle1">Explore by mood</Typography><div className="genre-chips">{GENRES.slice(0, 9).map((genre) => <Chip key={genre.name} label={genre.name} onClick={() => selectGenre(genre)} />)}<Chip label="All genres" variant="outlined" onClick={() => setCurrentTab('Explore')} /></div></div>
              <MovieRow title="Featured by MovieVerse" movies={featuredMovies} onOpen={openMovie} />
              <MovieRow title="Trending this week" movies={trending} onOpen={openMovie} loading={loadingHome} />
              <MovieRow title="Popular right now" movies={popular} onOpen={openMovie} loading={loadingHome} />
              <MovieRow title="Top rated" movies={topRated} onOpen={openMovie} loading={loadingHome} />
              <MovieRow title="New releases" movies={newReleases} onOpen={openMovie} loading={loadingHome} />
              <MovieRow title="Picked for you" movies={recommendationMovies} onOpen={openMovie} />
              <MovieRow title="Recently viewed" movies={library.history.slice(0, 12)} onOpen={openMovie} />
              <div className="home-shortcuts">
                <Button startIcon={<Favorite />} onClick={() => setCurrentTab('My List')}>My favorites ({library.favorites.length})</Button>
                <Button startIcon={<Bookmark />} onClick={() => setCurrentTab('Watch Later')}>Watch later ({library.watchLater.length})</Button>
                <Button startIcon={<Movie />} onClick={() => setCurrentTab('Collections')}>Collections</Button>
                <Button startIcon={<ArrowBack />} onClick={() => setCurrentTab('Recently Viewed')}>Recently viewed</Button>
                {isAdmin && <Button onClick={() => { setShowAdmin(true); setCurrentTab('Admin'); }}>Admin dashboard</Button>}
              </div>
            </div>
          </>
        )}
      </main>
      <footer className="footer">
        <Typography variant="caption">MovieVerse is a discovery guide, not a streaming service. Metadata and legal availability via TMDB; availability varies by region. MovieVerse does not host films.</Typography>
        <Typography variant="caption">This product uses the TMDB API but is not endorsed or certified by TMDB.</Typography>
        {isAdmin && <Button size="small" onClick={() => { setShowAdmin(true); setCurrentTab('Admin'); }}>Admin</Button>}
      </footer>

      <Drawer anchor="right" open={filtersOpen && !exploreMode} onClose={() => setFiltersOpen(false)} PaperProps={{ className: 'filter-drawer' }}>
        <FiltersPanel filters={filters} setFilters={setFilters} onApply={applyFilters} onClose={() => setFiltersOpen(false)} />
      </Drawer>
      <MovieDetails movie={selectedMovie} open={Boolean(selectedMovie)} onClose={() => setSelectedMovie(null)} onSelectMovie={setSelectedMovie} region={filters.country || 'US'} notify={setNotice} />
      <Snackbar open={Boolean(notice)} autoHideDuration={4500} onClose={() => setNotice('')} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity="info" variant="filled" onClose={() => setNotice('')}>{notice}</Alert>
      </Snackbar>
      <nav className="mobile-bottom-nav">
        {[['Home', <Movie key="home" />], ['Explore', <Search key="explore" />], ['My List', <FavoriteBorder key="list" />], ['Watch Later', <Bookmark key="later" />]].map(([tab, icon]) => (
          <button key={tab} className={currentTab === tab ? 'active' : ''} onClick={() => setCurrentTab(tab)}>{icon}<span>{tab}</span></button>
        ))}
      </nav>
    </div>
  );
}
