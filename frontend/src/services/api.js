// Modified by the Folia project, 2026-12-31. See CHANGES.
/* Folia local edition · modified 2026-12-30 */
import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
    // Marks requests from Folia's own page; the server requires it for
    // actions that start programs (TeX and package installs).
    'X-TexOwl': '1',
  },
});

export default api;
