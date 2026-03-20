/**
 * User Service - API calls for user management
 */
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

class UserService {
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



  // Get all users
  async getUsers() {
    const json = await this.#request(`/api/users`, { method: 'GET' });
    // Backend may return either an array or { success, data }
    if (Array.isArray(json)) return { data: json };
    return json || { data: [] };
  }

  // Create new user
  async createUser(userData) {
    return await this.#request(`/api/users`, { method: 'POST', body: JSON.stringify(userData) });
  }

  // Update user
  async updateUser(userId, userData) {
    return await this.#request(`/api/users/${userId}`, { method: 'PUT', body: JSON.stringify(userData) });
  }

  // Delete user
  async deleteUser(userId) {
    return await this.#request(`/api/users/${userId}`, { method: 'DELETE' });
  }

  // Assign RFID to user
  async assignRfid(userId, rfidData) {
    return await this.#request(`/api/users/${userId}/assign-rfid`, { method: 'POST', body: JSON.stringify(rfidData) });
  }

  // Grant membership to user
  async grantMembership(userId, membershipData) {
    return await this.#request(`/api/users/${userId}/grant-membership`, { method: 'POST', body: JSON.stringify(membershipData) });
  }
}

export default new UserService();
