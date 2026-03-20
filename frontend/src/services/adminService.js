/**
 * Admin Service - API calls for admin management
 */
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

class AdminService {
  async #request(path, options = {}) {
    const token = localStorage.getItem('token');

    // --- MOCK MODE: Nếu là token giả nãy mình đặt, trả về dữ liệu mẫu luôn ---
    if (token === 'mock_token_for_dev') {
      console.warn("Service running in MOCK MODE (No real Backend needed)");
      return this.#getMockResponse(path, options);
    }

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

  // Hàm trả về dữ liệu giả lập cho từng API
  #getMockResponse(path, options) {
    if (path.includes('/api/admins') && options.method === 'GET') {
      return { 
        data: [
          { admin_id: 'mock_admin_1', user_name: 'admin_mock', profile: { full_name: 'Quản trị viên 1', email: 'admin1@gmail.com', phone: '0901234567' }, super_admin: false },
          { admin_id: 'mock_admin_2', user_name: 'admin_test', profile: { full_name: 'Quản trị viên 2', email: 'admin2@gmail.com', phone: '0907654321' }, super_admin: false }
        ]
      };
    }
    // Trả về mặc định cho các lệnh POST/PUT/DELETE
    return { success: true, message: 'Mock action success', data: {} };
  }

  // Get all admins
  async getAdmins() {
    const json = await this.#request(`/api/admins`, { method: 'GET' });
    if (Array.isArray(json)) return { data: json };
    return json || { data: [] };
  }

  // Get admin by id
  async getAdminById(adminId) {
    return await this.#request(`/api/admins/${adminId}`, { method: 'GET' });
  }

  // Create new admin
  async createAdmin(adminData) {
    return await this.#request(`/api/admins`, { method: 'POST', body: JSON.stringify(adminData) });
  }

  // Update admin
  async updateAdmin(adminId, adminData) {
    return await this.#request(`/api/admins/${adminId}`, { method: 'PUT', body: JSON.stringify(adminData) });
  }

  // Delete admin
  async deleteAdmin(adminId) {
    return await this.#request(`/api/admins/${adminId}`, { method: 'DELETE' });
  }
}

export default new AdminService();
