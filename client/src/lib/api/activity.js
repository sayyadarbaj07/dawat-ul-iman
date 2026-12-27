import { request } from "./request";

export const activityLogApi = {
  list: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/activities${query ? `?${query}` : ""}`);
  },
};
