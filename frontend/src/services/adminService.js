/**
 * Admin Service - API calls for admin management
 */
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

class AdminService {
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

  // Get Dashboard statistics
  async getDashboardStats() {
    return await this.#request(`/api/admins/stats`, { method: 'GET' });
  }
}

export default new AdminService();
