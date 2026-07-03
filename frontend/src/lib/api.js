import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('admin_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Jika server merespons dengan 401 Unauthorized (token kedaluwarsa atau tidak valid)
    if (error.response && error.response.status === 401) {
      // Pastikan bukan saat proses login (biarkan AuthContext menangani error login)
      if (error.config.url !== '/login') {
        localStorage.removeItem('admin_token');
        window.location.href = '/';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
