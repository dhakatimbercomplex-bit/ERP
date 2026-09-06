import axios from 'axios';

export const API_BASE_URL = process.env.REACT_APP_API_URL || (process.env.NODE_ENV === 'production' ? '/api' : 'http://localhost:5000/api');

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
      return Promise.reject(error);
    }
    // Log 500 errors to console instead of letting them bubble as uncaught
    if (error.response?.status === 500) {
      console.error(
        `[API 500] ${error.config?.method?.toUpperCase()} ${error.config?.url}`,
        error.response?.data
      );
    }
    return Promise.reject(error);
  }
);

export default api;
