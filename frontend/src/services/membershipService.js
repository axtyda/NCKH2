/**
 * Membership Service - API calls for membership plan management
 */
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

class MembershipService {
  async #request(path, options = {}) {
    const token = localStorage.getItem('token');
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
      ...(token && {
        'Authorization': `Bearer ${token}`
      })
    };

    const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }

    if (!response.ok) {
      const message = (json && (json.message || json.error)) || `HTTP error! status: ${response.status}`;
      throw new Error(message);
    }
    return json;
  }

  // Lấy tất cả gói thành viên
  async getMemberships() {
    const json = await this.#request('/api/memberships', { method: 'GET' });
    if (Array.isArray(json)) return { data: json };
    return json || { data: [] };
  }

  // Tạo gói thành viên mới
  async createMembership(data) {
    return await this.#request('/api/memberships', { method: 'POST', body: JSON.stringify(data) });
  }

  // Cập nhật gói thành viên
  async updateMembership(id, data) {
    return await this.#request(`/api/memberships/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }

  // Xóa gói thành viên
  async deleteMembership(id) {
    return await this.#request(`/api/memberships/${id}`, { method: 'DELETE' });
  }

  // Cấp gói thành viên cho user (Admin thao tác thủ công)
  async grantMembership(userId, payload) {
    return await this.#request(`/api/users/${userId}/grant-membership`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  // Thu hồi/Hủy gói thành viên của user
  async revokeMembership(userId) {
    return await this.#request(`/api/users/${userId}/revoke-membership`, {
      method: 'POST'
    });
  }
}

export default new MembershipService();
