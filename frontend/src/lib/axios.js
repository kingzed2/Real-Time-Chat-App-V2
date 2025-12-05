import axios from "axios";

const backendUrl = import.meta.env.VITE_BACKEND_URL || "http://localhost:5001";

export const axiosInstance = axios.create({
    baseURL: `${backendUrl.replace(/\/$/, "")}/api/`,
    withCredentials: true,
});


axiosInstance.interceptors.request.use((config) => {

    console.debug("API Request:", config.method?.toUpperCase(), config.url, config);
    return config;
});

axiosInstance.interceptors.response.use(
    (res) => res,
    (err) => {
    
        const status = err?.response?.status;
        const url = err?.config?.url;
        if (status === 401 && url && url.includes('/auth/me')) {
      
            console.debug('API unauthenticated (expected for anonymous users):', url);
        }
        else {
         
            console.error("API Error:", err && err.message ? err.message : err, url);
        }
        return Promise.reject(err);
    }
);