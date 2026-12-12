import axios, { AxiosResponse, AxiosRequestConfig } from "axios";
import { ElMessage } from "element-plus";
import { RequestResult } from "../types/response";
import { STORAGE_KEYS } from "@/constants/storage";

const errorMessage = (message: string) => {
  ElMessage.error(message || "请求失败");
};

const axiosInstance = axios.create({
  baseURL: (import.meta.env.VITE_API_BASE_URL as string) || "",
  timeout: 45000,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

function isAuthFreeUrl(url: string) {
  return url.includes("/api/user/login") || url.includes("/api/user/register");
}

axiosInstance.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    } else if (!isAuthFreeUrl(config.url || "")) {
      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

axiosInstance.interceptors.response.use(
  (response: AxiosResponse) => response.data,
  (error) => {
    const status = error?.response?.status;
    const msg =
      error?.response?.data?.message ||
      error?.response?.statusText ||
      error?.message ||
      "网络请求失败";
    if (status === 401) {
      localStorage.removeItem(STORAGE_KEYS.TOKEN);
      if (window.location.pathname !== "/login") {
        errorMessage("登录已过期，请重新登录");
        window.location.href = "/login";
      }
      return Promise.reject(new Error("登录已过期，请重新登录"));
    }
    errorMessage(msg);
    return Promise.reject(new Error(msg));
  }
);

const request = {
  get: <T>(url: string, config?: AxiosRequestConfig): Promise<RequestResult<T>> =>
    axiosInstance.get(url, { ...config }),
  post: <T, D = any>(
    url: string,
    data?: D,
    config?: AxiosRequestConfig
  ): Promise<RequestResult<T>> => axiosInstance.post(url, data, { ...config }),
  put: <T, D = any>(
    url: string,
    data?: D,
    config?: AxiosRequestConfig
  ): Promise<RequestResult<T>> => axiosInstance.put(url, data, { ...config }),
  delete: <T = any>(url: string, config?: AxiosRequestConfig): Promise<RequestResult<T>> =>
    axiosInstance.delete(url, { ...config }),
};

export default request;
