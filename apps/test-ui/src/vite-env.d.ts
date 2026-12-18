/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Where the API runs, from .env (default http://localhost:4000). */
  readonly VITE_API_URL?: string;
}
